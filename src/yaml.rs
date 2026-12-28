//! YAML, read as rows.
//!
//! One document (`kubectl get pod NAME -o yaml`) is a row for each value,
//! with its full path: `spec.containers[0].image`.  A Kubernetes list is a
//! row for each item, a sequence of mappings a row for each of them, and
//! several documents are a row each.  The rows are JSON lines, as the lines
//! of a JSON document are ([`crate::input::json_batch`]).
//!
//! Much text is valid YAML and is not meant as it (`key: value` lines, the
//! output of `kubectl describe`): it is left as it came, and so is a
//! document that does not parse.

use std::collections::HashMap;

use saphyr_parser::{Event, Parser, ScalarStyle, Tag};
use serde_json::{Map, Value, json};

use crate::pyfmt::py_json_dumps;

/// How deep a document may go: `json_loads` reads 128 levels of a row.
const DEEPEST: usize = 100;
/// The most values that aliases may add to a document.
const MOST_COPIED: usize = 1_000_000;
/// Text without nesting that is longer than this is no document.
const FLAT: usize = 64 << 10;
/// What wraps long text over lines does so at 80 columns or so; shorter
/// lines that run on are a table or prose under a title.
const WRAPPED: usize = 60;

/// The items of a Kubernetes list (`kubectl get pods -o json`); anything
/// else as it is, a list with no items too.
pub fn open_list(v: Value) -> Vec<Value> {
    if !is_list(&v) {
        return vec![v];
    }
    match v {
        Value::Object(mut o) => match o.remove("items") {
            Some(Value::Array(items)) => items,
            _ => vec![],
        },
        _ => vec![],
    }
}

pub fn is_list(v: &Value) -> bool {
    v["apiVersion"].is_string()
        && v["kind"].as_str().is_some_and(|k| k.ends_with("List"))
        && v["items"].as_array().is_some_and(|i| !i.is_empty() && i.iter().all(Value::is_object))
}

/// Whether a line of JSON is a Kubernetes list.
pub fn is_list_line(line: &str) -> bool {
    line.contains("\"items\"") && crate::pyfmt::json_loads(line).is_ok_and(|v| is_list(&v))
}

/// Whether the first line that says anything could start a YAML document.
pub fn may_start<'a>(lines: impl IntoIterator<Item = &'a str>) -> bool {
    let Some(first) = lines.into_iter().map(str::trim_end).find(|l| !l.is_empty() && !l.starts_with('#')) else {
        return false;
    };
    if marks_document(first) || first.starts_with("%YAML ") {
        return true;
    }
    let entry = first.strip_prefix("- ").unwrap_or(first);
    let Some((key, value)) = entry.split_once(':') else { return false };
    let bare = key.trim_matches(['"', '\'']);
    // (one space before the value: more line the values up, as the output
    // of a command does)
    bare.starts_with(|c: char| c.is_ascii_alphabetic() || matches!(c, '_' | '$' | '.' | '/'))
        && bare.chars().all(|c| c.is_alphanumeric() || matches!(c, '_' | '$' | '.' | '/' | '-'))
        && (value.is_empty() || value.strip_prefix(' ').is_some_and(|v| !v.starts_with(char::is_whitespace)))
}

/// `---`, which starts a document wherever it stands.
fn marks_document(line: &str) -> bool {
    line.strip_prefix("---").is_some_and(|r| r.is_empty() || r.starts_with([' ', '\t']))
}

/// The documents of `text`, and whether one has text that runs on over
/// short lines.  None: it is not YAML.
fn parse(text: &str) -> Option<(Vec<Value>, bool)> {
    enum Open {
        Seq(Vec<Value>),
        Map(Map<String, Value>, Option<String>),
    }
    fn named(tag: &Option<std::borrow::Cow<'_, Tag>>) -> Option<String> {
        tag.as_ref().filter(|t| !t.is_yaml_core_schema() && !t.suffix.is_empty() && t.suffix != "!").map(|t| t.to_string())
    }
    let (mut docs, mut stack) = (vec![], Vec::<(Open, usize, Option<String>)>::new());
    let mut anchors: HashMap<usize, Value> = HashMap::new();
    let (mut copied, mut runs_on) = (0, false);
    let lines: Vec<&str> = text.lines().collect();
    for event in Parser::new_from_str(text) {
        let (event, span) = event.ok()?;
        // a value that is whole, and its anchor
        let (value, anchor) = match event {
            Event::Scalar(s, style, anchor, tag) => {
                if let Some((Open::Map(_, key @ None), ..)) = stack.last_mut() {
                    if anchor > 0 {
                        anchors.insert(anchor, Value::String(s.to_string()));
                    }
                    *key = Some(s.into_owned());
                    continue;
                }
                let plain = style == ScalarStyle::Plain;
                let first = lines.get(span.start.line().saturating_sub(1)).map_or(0, |l| l.chars().count());
                runs_on |= plain && span.end.line() > span.start.line() && s.contains(char::is_whitespace) && first < WRAPPED;
                let value = match named(&tag) {
                    Some(t) => Value::String(format!("{t} {s}").trim_end().to_string()),
                    None if plain && tag.is_none() => plain_value(&s),
                    None => Value::String(s.into_owned()),
                };
                (value, anchor)
            }
            Event::Alias(id) => {
                let v = anchors.get(&id)?;
                let (values, deep) = size(v);
                copied += values;
                if copied > MOST_COPIED || stack.len() + deep > DEEPEST {
                    return None;
                }
                let v = v.clone();
                if let Some((Open::Map(_, key @ None), ..)) = stack.last_mut() {
                    *key = Some(v.as_str()?.to_string());
                    continue;
                }
                (v, 0)
            }
            Event::SequenceStart(anchor, tag) => {
                stack.push((Open::Seq(vec![]), anchor, named(&tag)));
                // (a key that is itself a list has no path)
                if stack.len() > DEEPEST || matches!(stack.iter().rev().nth(1), Some((Open::Map(_, None), ..))) {
                    return None;
                }
                continue;
            }
            Event::MappingStart(anchor, tag) => {
                if stack.len() >= DEEPEST || matches!(stack.last(), Some((Open::Map(_, None), ..))) {
                    return None;
                }
                stack.push((Open::Map(Map::new(), None), anchor, named(&tag)));
                continue;
            }
            Event::SequenceEnd | Event::MappingEnd => {
                let (open, anchor, tag) = stack.pop()?;
                let v = match open {
                    Open::Seq(a) => Value::Array(a),
                    Open::Map(m, _) => Value::Object(m),
                };
                // `!Join [a, b]`: the tag is kept as a key over the value
                (match tag { Some(t) => json!({ t: v }), None => v }, anchor)
            }
            _ => continue,
        };
        if anchor > 0 {
            anchors.insert(anchor, value.clone());
        }
        match stack.last_mut() {
            None => docs.push(value),
            Some((Open::Seq(a), ..)) => a.push(value),
            // a key that is there twice is an error in YAML, and one of the
            // values would be lost
            Some((Open::Map(m, key), ..)) => {
                if m.insert(key.take()?, value).is_some() {
                    return None;
                }
            }
        }
    }
    docs.retain(|d| !d.is_null());
    Some((docs, runs_on))
}

/// How many values there are in `v`, and how deep it goes.
fn size(v: &Value) -> (usize, usize) {
    let add = |(n, d): (usize, usize), v| {
        let (m, e) = size(v);
        (n + m, d.max(e + 1))
    };
    match v {
        Value::Array(a) => a.iter().fold((1, 1), add),
        Value::Object(o) => o.values().fold((1, 1), add),
        _ => (1, 0),
    }
}

/// A value without quotes.  A number that JSON would write another way
/// (`1.10`, `0x1F`, `017`) is kept as the text it is.
fn plain_value(s: &str) -> Value {
    match s {
        "" | "~" | "null" => Value::Null,
        "true" => Value::Bool(true),
        "false" => Value::Bool(false),
        _ => {
            let same = s.parse::<i64>().is_ok_and(|n| n.to_string() == s)
                || (s.contains('.') && s.len() < 16 && s.parse::<f64>().is_ok_and(|n| n.is_finite() && n.to_string() == s));
            match serde_json::from_str::<serde_json::Number>(s) {
                Ok(n) if same => Value::Number(n),
                _ => Value::String(s.to_string()),
            }
        }
    }
}

fn holds_more(v: &Value) -> bool {
    match v {
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
        _ => false,
    }
}

fn is_sequence_of_mappings(v: &Value) -> bool {
    v.as_array().is_some_and(|a| !a.is_empty() && a.iter().all(|v| v.is_object() && holds_more(v)))
}

/// Whether the first document is meant as YAML, and not text that happens
/// to be valid as it.
fn is_meant(text: &str, doc: &Value, runs_on: bool) -> bool {
    let first = text.lines().map(str::trim_end).find(|l| !l.is_empty() && !l.starts_with('#')).unwrap_or("");
    let said = marks_document(first) || first.starts_with('%') || (doc["apiVersion"].is_string() && doc["kind"].is_string());
    match doc {
        Value::Object(o) if !o.is_empty() => said || (!runs_on && nests(text, doc)),
        Value::Array(a) => is_sequence_of_mappings(doc) && (said || (!runs_on && a.iter().any(|v| v.as_object().is_some_and(|o| o.len() > 1)))),
        _ => false,
    }
}

/// Whether a mapping has more under one of its keys, on lines of its own.
fn nests(text: &str, doc: &Value) -> bool {
    let opens = |l: &str| l.split(" #").next().unwrap_or(l).trim_end().ends_with(':');
    doc.as_object().is_some_and(|o| o.values().any(holds_more)) && text.lines().any(opens)
}

/// A row for each value of `v`, with its path.
fn paths(v: &Value, at: &mut String, out: &mut Vec<String>) {
    let len = at.len();
    let text = match v {
        Value::Object(o) if !o.is_empty() => {
            for (k, v) in o {
                if k.is_empty() || k.contains(|c: char| c.is_whitespace() || matches!(c, '.' | '[' | ']' | '"')) {
                    // (`metadata.labels["app.kubernetes.io/name"]`)
                    at.push('[');
                    at.push_str(&Value::String(k.clone()).to_string());
                    at.push(']');
                } else {
                    if len > 0 {
                        at.push('.');
                    }
                    at.push_str(k);
                }
                paths(v, at, out);
                at.truncate(len);
            }
            return;
        }
        Value::Array(a) if !a.is_empty() => {
            for (i, v) in a.iter().enumerate() {
                at.push_str(&format!("[{i}]"));
                paths(v, at, out);
                at.truncate(len);
            }
            return;
        }
        Value::String(s) => s.clone(),
        v => v.to_string(),
    };
    out.push(py_json_dumps(&json!({ "path": at, "value": text })));
}

/// What became of the lines given to a [`Reader`].
#[derive(Debug, PartialEq)]
pub enum Taken {
    /// They are kept until there is more to go by.
    Held,
    Rows(Vec<String>),
    /// It is not YAML: all the lines so far, as they came.
    Not(Vec<String>),
}

#[derive(Clone, Copy, PartialEq)]
enum Style {
    /// One document: a row for each value.
    Values,
    /// A row for each document, or for each item of one.
    Items,
}

/// Reads YAML that comes in parts.
#[derive(Default)]
pub struct Reader {
    /// From the start of the last document that may go on.
    text: String,
    /// Where documents after the first start in it.
    marks: Vec<usize>,
    style: Option<Style>,
    /// How much of `text` has been given out as rows.
    given: usize,
    /// How much there was when it was last looked at.
    looked: usize,
    /// It was said to be YAML: anything valid that has rows is taken.
    asked: bool,
}

impl Reader {
    /// For lines that were said to be YAML.
    pub fn asked() -> Reader {
        Reader { asked: true, ..Default::default() }
    }

    /// Whether there are lines that were not given out.
    pub fn holds(&self) -> bool {
        self.given < self.text.len()
    }

    /// Take in lines.  With `finish` nothing more is expected for now, and
    /// what there is is given out; a document that goes on after that
    /// gives the rows it did not have before.
    pub fn take<'a>(&mut self, lines: impl IntoIterator<Item = &'a str>, finish: bool) -> Taken {
        for l in lines {
            if marks_document(l) && !self.text.is_empty() {
                self.marks.push(self.text.len());
            }
            self.text.push_str(l);
            self.text.push('\n');
        }
        // each document that is whole, and the last if it is to be too
        let mut starts = vec![0];
        starts.extend(&self.marks);
        let ends = self.marks.iter().copied().chain(finish.then_some(self.text.len()));
        let whole: Vec<(usize, usize)> = starts.iter().copied().zip(ends).collect();
        if self.style.is_none() {
            match self.style_of(&whole, finish) {
                Some(Ok(s)) => self.style = Some(s),
                Some(Err(())) => {
                    let text = std::mem::take(self).text;
                    return Taken::Not(text.lines().map(str::to_string).collect());
                }
                None => return Taken::Held,
            }
        }
        if !self.holds() || whole.is_empty() {
            return Taken::Held;
        }
        let style = self.style.unwrap_or(Style::Items);
        let mut out = vec![];
        for &(from, to) in &whole {
            let given = self.given.clamp(from, to);
            if given == to {
                continue;
            }
            let before = if given > from { rows(&self.text[from..given], style).unwrap_or_default() } else { vec![] };
            match rows(&self.text[from..to], style) {
                Some(r) if r.starts_with(&before) => out.extend_from_slice(&r[before.len()..]),
                // not YAML, or not what its start was taken for: the lines
                // as they came, which count as lines that did not parse
                _ => out.extend(self.text[given..to].lines().map(str::to_string)),
            }
        }
        // the last document may go on
        let last = *starts.last().unwrap_or(&0);
        self.text.drain(..last);
        self.marks.clear();
        self.given = if finish { self.text.len() } else { self.given.saturating_sub(last) };
        if out.is_empty() { Taken::Held } else { Taken::Rows(out) }
    }

    /// How the documents are to be shown; an error when they are not YAML,
    /// None when it is too early to say.
    fn style_of(&mut self, whole: &[(usize, usize)], finish: bool) -> Option<Result<Style, ()>> {
        let mut docs = vec![];
        if finish || whole.len() > 1 {
            for &(from, to) in whole {
                let text = &self.text[from..to];
                // (what stands before the first `---` may be only directives)
                if text.lines().all(|l| l.trim().is_empty() || l.starts_with(['#', '%'])) {
                    continue;
                }
                let Some((d, runs_on)) = parse(text) else { return Some(Err(())) };
                if docs.is_empty() && !self.asked && d.first().is_some_and(|d| !is_meant(&self.text, d, runs_on)) {
                    return Some(Err(()));
                }
                docs.extend(d);
            }
            if docs.iter().any(|d| !d.is_object() && !is_sequence_of_mappings(d)) {
                return Some(Err(()));
            }
            match &docs[..] {
                [] if finish => return Some(Err(())),
                [d] if finish => return Some(Ok(if d.is_object() && !is_list(d) { Style::Values } else { Style::Items })),
                [_, _, ..] => return Some(Ok(Style::Items)),
                _ => {}
            }
        }
        // is it still valid, up to the last line that starts an entry?  It
        // is looked at again when there is twice as much
        if self.text.len() < 2 * self.looked {
            return None;
        }
        self.looked = self.text.len();
        let first = &self.text[..self.marks.first().copied().unwrap_or(self.text.len())];
        let entry = |l: &str| l.starts_with(|c: char| c.is_alphanumeric() || matches!(c, '"' | '\'' | '-' | '_' | '$')) && !marks_document(l);
        let (mut at, mut end) = (0, 0);
        for l in first.split_inclusive('\n') {
            if entry(l) {
                end = at;
            }
            at += l.len();
        }
        let start = &first[..end];
        let Some((docs, runs_on)) = parse(start) else { return Some(Err(())) };
        let wrong = !self.asked && docs.first().is_some_and(|d| !is_meant(start, d, runs_on) && (runs_on || end > FLAT));
        wrong.then_some(Err(()))
    }
}

/// The rows of one document.  None: it is not YAML that has any.
fn rows(text: &str, style: Style) -> Option<Vec<String>> {
    if text.lines().all(|l| l.trim().is_empty() || l.starts_with(['#', '%'])) {
        return Some(vec![]);
    }
    let mut out = vec![];
    for d in parse(text)?.0 {
        match d {
            Value::Object(_) if style == Style::Values => paths(&d, &mut String::new(), &mut out),
            Value::Object(_) => out.extend(open_list(d).iter().map(py_json_dumps)),
            Value::Array(ref a) if is_sequence_of_mappings(&d) => out.extend(a.iter().map(py_json_dumps)),
            _ => return None,
        }
    }
    Some(out)
}

/// Lines that are all there: their rows, when they are YAML.
pub fn read(lines: &[&str]) -> Option<Vec<String>> {
    if !may_start(lines.iter().copied()) {
        return None;
    }
    all_rows(Reader::default(), lines)
}

/// The same for lines that were said to be YAML.
pub fn read_as_asked(lines: &[&str]) -> Option<Vec<String>> {
    all_rows(Reader::asked(), lines)
}

fn all_rows(mut r: Reader, lines: &[&str]) -> Option<Vec<String>> {
    match r.take(lines.iter().copied(), true) {
        Taken::Rows(r) => Some(r),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(text: &str) -> Option<Vec<String>> {
        super::read(&text.lines().collect::<Vec<_>>())
    }

    /// The rows of one document, as path and value.
    fn values(text: &str) -> Vec<(String, String)> {
        let row = |l: &String| {
            let v: Value = serde_json::from_str(l).unwrap();
            (v["path"].as_str().unwrap().to_string(), v["value"].as_str().unwrap().to_string())
        };
        read(text).unwrap().iter().map(row).collect()
    }

    const POD: &str = "\
apiVersion: v1
kind: Pod
metadata:
  name: postgres-0
  creationTimestamp: \"2026-11-27T20:37:44Z\"
  labels:
    app.kubernetes.io/name: postgres
  annotations: {}
spec:
  containers:
  - name: postgres
    image: postgres:17.2
    args: [\"-c\", 'max_connections=200']
    command:
    - sh
    - |
      set -e
      run
    ports:
    - containerPort: 5432
  - name: metrics
    image: exporter:1.10
status:
  ready: true
  nominatedNodeName:
";

    #[test]
    fn one_document_is_a_row_for_each_value_with_its_path() {
        let want = [
            ("apiVersion", "v1"),
            ("kind", "Pod"),
            ("metadata.name", "postgres-0"),
            ("metadata.creationTimestamp", "2026-11-27T20:37:44Z"),
            (r#"metadata.labels["app.kubernetes.io/name"]"#, "postgres"),
            ("metadata.annotations", "{}"),
            ("spec.containers[0].name", "postgres"),
            ("spec.containers[0].image", "postgres:17.2"),
            ("spec.containers[0].args[0]", "-c"),
            ("spec.containers[0].args[1]", "max_connections=200"),
            ("spec.containers[0].command[0]", "sh"),
            ("spec.containers[0].command[1]", "set -e\nrun\n"),
            ("spec.containers[0].ports[0].containerPort", "5432"),
            ("spec.containers[1].name", "metrics"),
            ("spec.containers[1].image", "exporter:1.10"),
            ("status.ready", "true"),
            ("status.nominatedNodeName", "null"),
        ];
        assert_eq!(values(POD), want.map(|(p, v)| (p.to_string(), v.to_string())));
    }

    #[test]
    fn values_keep_the_text_they_have() {
        let got = values("---\nport: 08\nversion: 1.10\nmask: 0x1F\nbig: 12345678901234567890123\nexp: 1e3\nhalf: 0.5\nyes: no\nup: True\nref: !Ref Bucket\nall: !Join [a, b]\ntext: !!str 5\n");
        let want = ["08", "1.10", "0x1F", "12345678901234567890123", "1e3", "0.5", "no", "True", "!Ref Bucket", "a", "b", "5"];
        assert_eq!(got.iter().map(|g| g.1.as_str()).collect::<Vec<_>>(), want);
        assert_eq!(got[9].0, "all.!Join[0]");
        // and in the cells of rows
        let rows = read("- v: 1.10\n  n: 3\n- v: 0.5\n  n: 1e3\n").unwrap();
        assert_eq!(rows, [r#"{"v": "1.10", "n": 3}"#, r#"{"v": 0.5, "n": "1e3"}"#]);
    }

    #[test]
    fn a_kubernetes_list_is_a_row_for_each_item() {
        let list = "apiVersion: v1\nitems:\n- kind: Pod\n  metadata:\n    name: a\n- kind: Pod\n  metadata:\n    name: b\nkind: List\nmetadata:\n  resourceVersion: \"\"\n";
        let rows = [r#"{"kind": "Pod", "metadata": {"name": "a"}}"#, r#"{"kind": "Pod", "metadata": {"name": "b"}}"#];
        assert_eq!(read(list).unwrap(), rows);
        // one with no items is shown as it is
        assert_eq!(values("apiVersion: v1\nitems: []\nkind: List\n")[1], ("items".to_string(), "[]".to_string()));
        // an object that only looks like one is not opened
        for v in [json!({"kind": "List", "items": [{}]}), json!({"apiVersion": "v1", "kind": "Pod", "items": [{}]}), json!({"apiVersion": "v1", "kind": "List", "items": [1]})] {
            assert_eq!(open_list(v.clone()), [v]);
        }
    }

    #[test]
    fn several_documents_are_a_row_each() {
        let rows = [r#"{"kind": "A", "n": 1}"#, r#"{"kind": "B", "n": 2}"#];
        assert_eq!(read("---\n# Source: a.yaml\nkind: A\nn: 1\n---\n# nothing\n---\nkind: B\nn: 2\n").unwrap(), rows);
        assert_eq!(read("%YAML 1.2\n---\nkind: A\nn: 1\n---\nkind: B\nn: 2\n---\n").unwrap(), rows);
        // one document with a mark at its end is still one
        assert_eq!(values("---\na:\n  b: 1\n---\n"), [("a.b".to_string(), "1".to_string())]);
    }

    #[test]
    fn aliases_are_filled_in_and_cannot_fill_the_memory() {
        let got = values("base: &b\n  image: x\nweb:\n  <<: *b\n  port: 1\n");
        assert_eq!(got.iter().map(|g| g.0.as_str()).collect::<Vec<_>>(), ["base.image", "web.<<.image", "web.port"]);
        let mut bomb = "---\na0: &a0 [x, x, x, x, x, x, x, x, x, x]\n".to_string();
        for i in 1..12 {
            let refs = vec![format!("*a{}", i - 1); 10].join(", ");
            bomb.push_str(&format!("a{i}: &a{i} [{refs}]\n"));
        }
        assert_eq!(read(&bomb), None);
        // each a level deeper than the one before
        let mut deep = "---\na0: &a0 [x]\n".to_string();
        for i in 1..5000 {
            deep.push_str(&format!("a{i}: &a{i} [*a{}]\n", i - 1));
        }
        assert_eq!(read(&deep), None);
        assert_eq!(read(&format!("---\na: {}\n", "[".repeat(100_000))), None);
    }

    /// Text that is valid YAML, or starts as it does, and is not meant so.
    #[test]
    fn text_that_looks_like_yaml_is_left_alone() {
        for text in [
            // flat pairs
            "name: alice\nage: 30\ncity: Paris\n",
            "HTTP/1.1 200 OK\nContent-Type: text/html\n",
            "Content-Type: text/html\nServer: nginx\n",
            "MemTotal:       16314520 kB\nMemFree:         1203644 kB\n",
            "error: the server doesn't have a resource type \"pod\"\n",
            // logs
            "INFO: started\nINFO: ready\n",
            "INFO: started\nWARN: slow\n  at a.b(c)\n",
            "ERROR: failed\nTraceback:\n  File \"a.py\", line 1\nValueError: x\n",
            "web: started\nworker: job 1: done\n",
            // `kubectl describe`
            "Name:             postgres-0\nNamespace:        default\nContainers:\n  postgres:\n    Port:  5432/TCP\n",
            "Name: postgres-0\nLabels: app=x\nConditions:\n  Type    Status\n  Ready   True\nIPs:\n  IP: 10.0.0.1\n",
            // help, prose, Markdown
            "Usage:\n  tool [options]\n\nOptions:\n  -h  help\n  -v  verbose\n",
            "---\ntitle: Notes\n---\n# Notes\nSome text.\n",
            "- one\n- two: 2\n- three\n",
            "- Added: a thing\n- Fixed: another\n",
            // tables and diffs
            "--- a/file\n+++ b/file\n@@ -1 +1 @@\n",
            "a:b:c\n1:2:3\n",
            "root:x:0:0:root:/root:/bin/bash\n",
            "id,name\n1,x\n",
            // broken YAML
            "apiVersion: v1\nkind: Pod\nmetadata:\n  name: a\n bad\n",
            "apiVersion: v1\nkind: Pod\nmetadata:\n  name: a\n  name: b\n",
            "",
            "# only a comment\n",
        ] {
            assert_eq!(read(text), None, "{text}");
        }
    }

    /// However the lines are dealt out, the rows are those of the whole
    /// document, and nothing is given out before it is.
    #[test]
    fn a_document_in_parts_is_the_same_document() {
        let several = "---\nkind: A\nn: 1\n---\nkind: B\nn: 2\n---\nkind: C\nn: 3\n";
        for text in [POD, several] {
            let lines: Vec<&str> = text.lines().collect();
            for size in 1..=lines.len() {
                let mut r = Reader::default();
                let mut got = vec![];
                for part in lines.chunks(size) {
                    match r.take(part.iter().copied(), false) {
                        Taken::Held => {}
                        Taken::Rows(l) => got.extend(l),
                        Taken::Not(_) => panic!("in parts of {size}"),
                    }
                    assert!(text != POD || got.is_empty());
                }
                if let Taken::Rows(l) = r.take([], true) {
                    got.extend(l);
                }
                assert_eq!(got, read(text).unwrap(), "in parts of {size}");
                assert!(!r.holds());
            }
        }
    }

    /// A pause in the middle of a document, or a file that is added to.
    #[test]
    fn a_document_that_goes_on_after_its_end_gives_only_what_is_new() {
        let lines: Vec<&str> = POD.lines().collect();
        let mut r = Reader::default();
        let Taken::Rows(mut got) = r.take(lines[..12].iter().copied(), true) else { panic!() };
        assert_eq!(got.len(), 8);
        assert_eq!(r.take([], true), Taken::Held);
        let Taken::Rows(more) = r.take(lines[12..].iter().copied(), true) else { panic!() };
        got.extend(more);
        assert_eq!(got, read(POD).unwrap());
        // what changes a row that was given out cannot be taken back: the
        // lines are passed on, to be counted as not parsed
        let mut r = Reader::default();
        assert!(matches!(r.take(["a:", "  b: one"], true), Taken::Rows(_)));
        assert_eq!(r.take(["    two"], true), Taken::Rows(vec!["    two".to_string()]));
        // and the next document is read again
        let Taken::Rows(next) = r.take(["---", "c: 3"], true) else { panic!() };
        assert_eq!(next, [r#"{"path": "c", "value": "3"}"#]);
    }

    /// Lines that go on without an end are not held for one.
    #[test]
    fn a_log_that_starts_like_yaml_is_let_go() {
        let mut r = Reader::default();
        assert_eq!(r.take(["app: started"], false), Taken::Held);
        let all = ["app: started", "app: ready", "app: done"].map(str::to_string).to_vec();
        assert_eq!(r.take(["app: ready", "app: done"], false), Taken::Not(all));
        let flat: Vec<String> = (0..20_000).map(|i| format!("key{i}: value")).collect();
        assert_eq!(Reader::default().take(flat.iter().map(String::as_str), false), Taken::Not(flat.clone()));
    }
}
