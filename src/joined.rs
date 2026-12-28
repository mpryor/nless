//! JSON spread over many lines, read after the fact.
//!
//! The reader joins a pretty-printed document into a line per object as it
//! arrives, unless the input was opened with another delimiter (`--raw`).
//! When such a tab is then switched to JSON, it moves to a stream of its own
//! that holds the joined objects and is fed from the lines of the first, so
//! every count is in objects, as if the input had been opened as JSON.
//! Switching to any other delimiter goes back to the lines as they came.
//!
//! Where the reader did make rows of a document, it sends the text too, which
//! is kept in a second stream ([`Written`]).  A tab that is switched from JSON
//! to anything else moves to that text, and back to the rows for JSON.

use serde_json::Value;

use crate::app::{App, Tab};
use crate::buffer::{Buffer, Data, make_columns};
use crate::delimiter::{Delimiter, Splitter};
use crate::ingest::Parse;
use crate::pyfmt::{json_loads, py_json_dumps, py_strip};
use crate::store::{Lines, Table};

/// How a stream of joined objects is fed.
pub struct Feed {
    parent: usize,
    /// Lines of the parent that have been read.
    read_to: usize,
    joiner: Joiner,
}

/// Where a tab on joined objects came from.
#[derive(Clone, Debug)]
pub struct Origin {
    pub stream: usize,
    pub parse: Parse,
    table: usize,
}

/// The text that the lines of a stream were made from.
pub struct Written {
    /// The stream it is in, whose `input` is the stream of the rows.
    pub stream: usize,
    /// As a raw tab over it.
    pub parse: Parse,
    table: usize,
    /// The inputs that send their text; the lines of others are their text.
    inputs: Vec<usize>,
}

/// What a switch of a tab starts from: the lines, how they are read, their
/// table, and the rows that JSON has where the lines are a document.
pub type Source<'a> = (&'a Data, &'a Parse, usize, Option<&'a Data>);

/// Text not joined yet: the start of an object, for each source.
#[derive(Default)]
struct Joiner {
    held: Vec<String>,
}

impl Feed {
    /// The stream it reads, and the lines of it that it has read.
    pub fn reads(&self) -> (usize, usize) {
        (self.parent, self.read_to)
    }

    /// Lines `lo..hi` were taken out of the stream it reads.
    pub fn lines_dropped(&mut self, lo: usize, hi: usize) {
        self.read_to = crate::store::moved_to(self.read_to, lo, hi);
    }
}

impl Origin {
    /// The first line of its stream that may be taken out ([`Parse::head`]).
    pub fn head(&self) -> usize {
        self.parse.head()
    }

    /// Lines `lo..hi` were taken out of its stream.
    pub fn lines_dropped(&mut self, lo: usize, hi: usize) {
        self.parse.lines_dropped(lo, hi);
    }
}

impl Joiner {
    fn add(&mut self, line: &str, source: u16) {
        let k = source as usize;
        if self.held.len() <= k {
            self.held.resize(k + 1, String::new());
        }
        self.held[k].push_str(line);
        self.held[k].push('\n');
    }

    /// Put the complete objects in `out`; how many there were.
    fn join(&mut self, finish: bool, at: f64, out: &mut Lines) -> usize {
        let mut n = 0;
        for (k, text) in self.held.iter_mut().enumerate() {
            let mut lines = vec![];
            n += take_objects(text, finish, &mut lines);
            out.extend(lines.iter().map(String::as_str), at, k as u16);
        }
        n
    }
}

/// Move the complete objects at the front of `text` to `out`, one per line,
/// without the brackets and commas of an array around them.  Lines that are
/// not JSON are passed on as they are, to be counted as skipped.  An
/// unfinished object stays in `text`, unless `finish`.
fn take_objects(text: &mut String, finish: bool, out: &mut Vec<String>) -> usize {
    let (mut at, mut n) = (0, 0);
    loop {
        let rest = &text[at..];
        let body = rest.trim_start_matches(|c: char| c.is_whitespace() || matches!(c, '[' | ']' | ','));
        if body.is_empty() {
            at = text.len();
            break;
        }
        let start = text.len() - body.len();
        if body.starts_with('{') {
            let mut it = serde_json::Deserializer::from_str(body).into_iter::<Value>();
            match it.next() {
                Some(Ok(v)) => {
                    let objects = crate::yaml::open_list(v);
                    n += objects.len();
                    out.extend(objects.iter().map(py_json_dumps));
                    at = start + it.byte_offset();
                    continue;
                }
                Some(Err(e)) if e.is_eof() && !finish => {
                    at = start;
                    break;
                }
                _ => {}
            }
        }
        let from = text[at..start].rfind('\n').map_or(at, |i| at + i + 1);
        let end = text[start..].find('\n').map_or(text.len(), |i| start + i);
        out.push(text[from..end].to_string());
        at = (end + 1).min(text.len());
    }
    text.drain(..at);
    n
}

/// Whether JSON starts in these lines before any line that is a whole object
/// (a Kubernetes list is not one: it is a row for each item).
fn spread<'a>(lines: impl Iterator<Item = &'a str>) -> bool {
    for l in lines {
        let l = py_strip(l);
        if l.starts_with('{') || l == "[" || l.strip_prefix('[').is_some_and(|r| r.trim_start().starts_with('{')) {
            return !matches!(json_loads(l), Ok(v @ Value::Object(_)) if !crate::yaml::is_list(&v));
        }
    }
    false
}

/// The lines of a tab in order: before the header, the header, the rest.
fn line_ids<'a>(p: &'a Parse, table: &'a Table) -> impl Iterator<Item = u32> + 'a {
    let lead = p.header.filter(|h| table.plan.first() != Some(h));
    p.preamble.iter().copied().chain(lead).chain(table.plan.iter().copied())
}

/// The objects in the first `limit` lines, as a raw tab over them: what to
/// switch to JSON, or with `yaml` the rows of lines that were said to be that.
/// None when the lines can be read as they are.
fn join(p: &Parse, table: &Table, lines: &Lines, limit: usize, finish: bool, yaml: bool) -> Option<(Data, Parse, Buffer, Joiner)> {
    let taken = || line_ids(p, table).take(limit).map(|i| lines.get(i as usize));
    if yaml || !spread(taken()) {
        // (YAML does not say where it ends)
        let read = if yaml { crate::yaml::read_as_asked } else { crate::yaml::read };
        let rows = finish.then(|| read(&taken().collect::<Vec<_>>())).flatten()?;
        let first = line_ids(p, table).next()? as usize;
        let mut d = Data { yaml: true, ..Default::default() };
        d.lines.sources = lines.sources.clone();
        d.lines.extend(rows.iter().map(String::as_str), lines.arrival[first], lines.source[first]);
        let (parse, _) = as_raw(&mut d, p);
        return Some((d, parse, Buffer::new(0, make_columns(&["log".to_string()])), Joiner::default()));
    }
    let mut joiner = Joiner::default();
    let mut at = 0.0;
    for i in line_ids(p, table).take(limit) {
        joiner.add(lines.get(i as usize), lines.source[i as usize]);
        at = lines.arrival[i as usize];
    }
    let mut d = Data::default();
    d.lines.sources = lines.sources.clone();
    if joiner.join(finish, at, &mut d.lines) == 0 {
        return None;
    }
    let (parse, _) = as_raw(&mut d, p);
    Some((d, parse, Buffer::new(0, make_columns(&["log".to_string()])), joiner))
}

/// A table with every line of `d` as it is, for a tab that was read as `p`.
fn as_raw(d: &mut Data, p: &Parse) -> (Parse, usize) {
    let sp = Splitter::new(Delimiter::Raw);
    let n = d.lines.len();
    d.tables.push(Table::with_plan(sp.clone(), 1, (0..n as u32).collect(), n));
    let parse = Parse {
        splitter: Some(sp),
        header: Some(0),
        merged: p.merged,
        log_checked: true,
        initial_load_done: p.initial_load_done,
        ..Default::default()
    };
    (parse, d.tables.len() - 1)
}

/// Lines looked at for a preview: an object can take many.
pub const PREVIEW: usize = 20_000;

/// For the previews: the first objects of the lines, or with `yaml` the
/// first rows of them as that.
pub fn preview((d, p, table, rows): Source, yaml: bool) -> Option<(Data, Parse)> {
    if let Some(rows) = rows.filter(|r| r.yaml || !yaml) {
        let mut d = Data { yaml: rows.yaml, ..Default::default() };
        let rows = &rows.lines;
        d.lines.sources = rows.sources.clone();
        for i in 0..rows.len().min(PREVIEW) {
            d.lines.push(rows.get(i), rows.arrival[i], rows.source[i]);
        }
        let (parse, _) = as_raw(&mut d, p);
        return Some((d, parse));
    }
    let (table, lines) = (&d.tables[table], &d.lines);
    let finish = p.preamble.len() + 1 + table.plan.len() <= PREVIEW;
    join(p, table, lines, PREVIEW, finish, yaml).map(|(d, p, ..)| (d, p))
}

/// What a switch of the tab starts from: its lines as they came.
pub fn source<'a>(app: &'a App, t: &'a Tab) -> Option<Source<'a>> {
    if let Some(o) = &t.origin {
        return Some((&app.streams[o.stream].data, &o.parse, o.table, None));
    }
    let table = t.buf.as_ref()?.table;
    let st = &app.streams[t.stream];
    Some(match text_of(app, t) {
        Some(w) => (&app.streams[w.stream].data, &w.parse, w.table, Some(&st.data)),
        None => (&st.data, &t.parse, table, rows_of(app, t.stream).map(|s| &app.streams[s].data)),
    })
}

/// The text of the rows a tab shows, when it is on all of them as JSON.
fn text_of<'a>(app: &'a App, t: &Tab) -> Option<&'a Written> {
    let st = &app.streams[t.stream];
    let table = &st.data.tables[t.buf.as_ref()?.table];
    st.written.as_ref().filter(|_| table.follow && t.parse.delimiter().is_some_and(Delimiter::of_objects))
}

/// The stream of the rows that were made from the text in stream `s`.
fn rows_of(app: &App, s: usize) -> Option<usize> {
    app.streams[s].input.filter(|&r| app.streams[r].written.as_ref().is_some_and(|w| w.stream == s))
}

/// The text of the rows that input `source` sends next.
pub fn written(app: &mut App, source: usize, text: &crate::input::Block, yaml: bool, at: f64) {
    let (s, si) = app.inputs[source];
    let first = app.streams[s].written.is_none();
    app.streams[s].data.yaml |= yaml;
    let w = match &app.streams[s].written {
        Some(w) => w.stream,
        None => app.new_stream(app.streams[s].merged),
    };
    let [st, to] = app.streams.get_disjoint_mut([s, w]).unwrap();
    to.data.lines.sources = st.data.lines.sources.clone();
    if first {
        // what other inputs sent before
        for i in 0..st.data.lines.len() {
            to.data.lines.push(st.data.lines.get(i), st.data.lines.arrival[i], st.data.lines.source[i]);
        }
    }
    to.data.lines.append(text, at, si);
    to.arrived += text.len();
    to.first_at.get_or_insert(at);
    if first {
        to.input = Some(s);
        let p = Parse { merged: st.merged, initial_load_done: true, ..Default::default() };
        let (parse, table) = as_raw(&mut to.data, &p);
        st.written = Some(Written { stream: w, parse, table, inputs: vec![] });
    }
    let inputs = &mut st.written.as_mut().unwrap().inputs;
    if !inputs.contains(&source) {
        inputs.push(source);
    }
}

/// Input `source` sent the last `n` lines of its stream: they are the text
/// too, unless it sends that by itself.
pub fn also_written(app: &mut App, source: usize, n: usize) {
    let (s, _) = app.inputs[source];
    let Some(w) = app.streams[s].written.as_ref().filter(|w| !w.inputs.contains(&source)).map(|w| w.stream) else { return };
    let [st, to] = app.streams.get_disjoint_mut([s, w]).unwrap();
    let from = &st.data.lines;
    to.data.lines.sources = from.sources.clone();
    for i in from.len() - n..from.len() {
        to.data.lines.push(from.get(i), from.arrival[i], from.source[i]);
    }
    to.arrived += n;
}

/// Split the lines of a tab at `value`.  Where they cannot be, the tab stays
/// as it was.
pub fn switch(app: &mut App, gi: usize, ti: usize, value: &str, notes: &mut crate::ingest::Notes) -> bool {
    let t = &app.groups[gi].tabs[ti];
    let Some(table) = t.buf.as_ref().map(|b| b.table) else { return false };
    let was = (t.stream, t.parse.clone(), t.skip, t.fresh_since, t.origin.clone());
    prepare(app, gi, ti, value);
    let App { groups, streams, .. } = app;
    let t = &mut groups[gi].tabs[ti];
    let d = &mut streams[t.stream].data;
    let b = t.buf.as_mut().unwrap();
    if let Some(mut nb) = crate::ingest::switch_delimiter(d, &mut t.parse, b, value, notes) {
        d.catch_up();
        nb.rebuild(d);
        t.buf = Some(nb);
        return true;
    }
    b.table = table;
    (t.stream, t.parse, t.skip, t.fresh_since, t.origin) = was;
    false
}

/// Before a tab switches to `value`: move it to the joined objects for JSON
/// or the rows for YAML, and back to its lines for anything else.
///
/// The columns are still those of before, so a split has to follow.
pub fn prepare(app: &mut App, gi: usize, ti: usize, value: &str) {
    let yaml = value == "yaml";
    let objects = yaml || value == "json";
    // (`json` on the rows of YAML reads them as what they are)
    let fits = |d: &Data| d.yaml || !yaml;
    let t = &app.groups[gi].tabs[ti];
    let text = text_of(app, t).map(|w| (w.stream, w.parse.clone(), w.table));
    if t.origin.is_some() || text.is_some() {
        // (JSON over several lines that was asked to be YAML goes back to it)
        let d = &app.streams[t.stream].data;
        if objects && fits(d) && (yaml || !d.yaml || t.origin.is_none()) {
            return;
        }
        let t = &mut app.groups[gi].tabs[ti];
        let back = t.origin.take().map(|o| (o.stream, o.parse, o.table)).or(text);
        move_to(t, back.unwrap());
    }
    if !objects {
        return;
    }
    let t = &app.groups[gi].tabs[ti];
    if let Some(s) = rows_of(app, t.stream).filter(|&s| app.streams[s].data.lines.len() > 0 && fits(&app.streams[s].data)) {
        let (parse, table) = as_raw(&mut app.streams[s].data, &t.parse);
        move_to(&mut app.groups[gi].tabs[ti], (s, parse, table));
        return;
    }
    let t = &mut app.groups[gi].tabs[ti];
    let Some(b) = t.buf.as_mut() else { return };
    let st = &app.streams[t.stream];
    let table = &st.data.tables[b.table];
    // a view of chosen lines gets no new ones
    let follow = table.follow;
    let done = st.done || !follow;
    let Some((data, parse, _, joiner)) = join(&t.parse, table, &st.data.lines, usize::MAX, done, yaml) else { return };
    let origin = Origin { stream: t.stream, parse: t.parse.clone(), table: b.table };
    let (merged, first_at, read_to) = (st.merged, st.first_at, table.follow_from);
    t.parse = parse;
    t.origin = Some(Box::new(origin));
    b.table = 0;
    t.skip = None;
    t.fresh_since = None;
    let parent = t.stream;
    let s = app.new_stream(merged);
    app.groups[gi].tabs[ti].stream = s;
    let st = &mut app.streams[s];
    st.data = data;
    st.first_at = first_at;
    st.done = done;
    st.input = Some(parent);
    st.joined = (!done).then_some(Feed { parent, read_to, joiner });
}

fn move_to(t: &mut Tab, (stream, parse, table): (usize, Parse, usize)) {
    t.stream = stream;
    t.parse = Parse { initial_load_done: t.parse.initial_load_done, ..parse };
    if let Some(b) = t.buf.as_mut() {
        b.table = table;
    }
    t.skip = None;
    t.fresh_since = None;
}

/// Give the streams of joined objects what their parents received.
pub fn feed(app: &mut App) {
    for s in 0..app.streams.len() {
        if let Some(w) = app.streams[s].written.as_ref().map(|w| w.stream) {
            app.streams[w].done = app.streams[s].done;
        }
    }
    for s in 0..app.streams.len() {
        let Some(mut f) = app.streams[s].joined.take() else { continue };
        let p = &app.streams[f.parent];
        let n = p.data.lines.len();
        let finish = p.done;
        if n == f.read_to && !finish {
            app.streams[s].joined = Some(f);
            continue;
        }
        for i in f.read_to..n {
            f.joiner.add(p.data.lines.get(i), p.data.lines.source[i]);
        }
        let at = p.data.lines.arrival.last().copied().unwrap_or_default();
        f.read_to = n;
        let sources = p.data.lines.sources.clone();
        let st = &mut app.streams[s];
        st.data.lines.sources = sources;
        let before = st.data.lines.len();
        f.joiner.join(finish, at, &mut st.data.lines);
        st.arrived += st.data.lines.len() - before;
        st.done = finish;
        st.joined = (!finish).then_some(f);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn take(text: &str, finish: bool) -> (Vec<String>, String) {
        let (mut t, mut out) = (text.to_string(), vec![]);
        take_objects(&mut t, finish, &mut out);
        (out, t)
    }

    #[test]
    fn objects_are_taken_one_by_one() {
        let (out, left) = take("[\n {\"a\": 1},\n {\n \"a\": [1,\n 2]\n }, {\"a\": 3}\n]\n", false);
        assert_eq!(out, [r#"{"a": 1}"#, r#"{"a": [1, 2]}"#, r#"{"a": 3}"#]);
        assert_eq!(left, "");
        // an unfinished one waits
        let (out, left) = take("{\"a\": 1}\n{\n \"a\":\n", false);
        assert_eq!((out.len(), left.as_str()), (1, "{\n \"a\":\n"));
        // unless nothing more comes: then its lines are passed on
        assert_eq!(take("{\"a\": 1}\n{\n \"a\":\n", true).0, [r#"{"a": 1}"#, "{", " \"a\":"]);
        // text around the objects is kept, whole
        let (out, _) = take("[2024] start\n{\n\"a\": 1\n}\nbye\n", false);
        assert_eq!(out, ["[2024] start", r#"{"a": 1}"#, "bye"]);
    }

    #[test]
    fn only_spread_json_is_joined() {
        assert!(spread(["[", "{\"a\":1},"].into_iter()));
        assert!(spread(["hello", "{", "\"a\":1}"].into_iter()));
        assert!(spread(["[{\"a\":1},", "{\"a\":2}]"].into_iter()));
        assert!(!spread(["hello", "{\"a\":1}", "{"].into_iter()));
        assert!(!spread(["[INFO] a", "b"].into_iter()));
    }
}
