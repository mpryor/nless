//! Headless batch mode: `nless --no-tui` or piped stdout with transforms
//! (nless/batch.py, spec/config-cli.md §3).

use std::borrow::Cow;
use std::io::{self, Read, Write};

use fancy_regex::Regex;
use rayon::prelude::*;

use crate::cli::Options;
use crate::delimiter::{
    Delimiter, Splitter, aligned_columns, detect_space_splitting_strategy, find_header_index, find_preamble_end,
    infer_delimiter, split_aligned_row, split_by_positions, split_double_space,
};
use crate::output::{self, Format};
use crate::pyfmt::py_strip;
use crate::sortkeys::Keys;
use crate::types::{
    ColumnType, DateHint, detect_datetime_format, infer_column_type, match_column_name, sort_key,
};

/// Column names with repeats renamed `name_2`, `name_3`, … (`_make_columns`).
pub fn dedup_names(names: impl IntoIterator<Item = String>) -> Vec<String> {
    let mut seen: ahash::AHashMap<String, usize> = Default::default();
    names
        .into_iter()
        .map(|n| {
            let c = seen.entry(n.clone()).or_insert(0);
            *c += 1;
            if *c > 1 { format!("{n}_{c}") } else { n }
        })
        .collect()
}

/// A file is read, checked and cut into lines this many bytes to a core.
const READ_PIECE: usize = 4 << 20;

/// The whole of a file.  One that says how long it is is read by every
/// core, a piece each.
fn read_file(path: &str) -> io::Result<Vec<u8>> {
    let mut f = std::fs::File::open(path)?;
    let mut data = Vec::new();
    #[cfg(unix)]
    {
        use std::io::Seek;
        use std::os::unix::fs::FileExt;
        let meta = f.metadata()?;
        let len = usize::try_from(meta.len()).unwrap_or(0);
        if meta.is_file() && len > READ_PIECE {
            data = vec![0; len];
            let read = data
                .par_chunks_mut(READ_PIECE)
                .enumerate()
                .try_for_each(|(k, piece)| f.read_exact_at(piece, (k * READ_PIECE) as u64));
            // (shorter than it said: read as any other.  Longer: the rest
            // is read below.)
            let at = if read.is_ok() { len } else { 0 };
            data.truncate(at);
            f.seek(io::SeekFrom::Start(at as u64))?;
        }
    }
    f.read_to_end(&mut data)?;
    Ok(data)
}

/// `data` in pieces of about `size` bytes, each ending after a "\n":
/// no character and no line end is in two of them.
fn pieces(data: &[u8], size: usize) -> Vec<std::ops::Range<usize>> {
    let mut out = Vec::with_capacity(data.len() / size + 1);
    let mut start = 0;
    while start < data.len() {
        let from = (start + size).min(data.len());
        let end = memchr::memchr(b'\n', &data[from..]).map_or(data.len(), |i| from + i + 1);
        out.push(start..end);
        start = end;
    }
    out
}

/// Everything read, as text its lines are cut from where it lies.
pub(crate) struct Text {
    text: String,
    /// Where the first line starts: after a byte order mark.
    from: usize,
    /// Whether it is a file's (a pipe's lines end otherwise).
    file: bool,
}

pub(crate) fn read_text(opts: &Options) -> io::Result<Text> {
    read_input(opts.filename.as_deref().filter(|f| *f != "-"))
}

/// A file, or standard input.
fn read_input(file: Option<&str>) -> io::Result<Text> {
    let data = match file {
        Some(f) => read_file(f)?,
        None => {
            let mut data = Vec::new();
            io::stdin().lock().read_to_end(&mut data)?;
            data
        }
    };
    Ok(Text::of(data, file.is_some(), READ_PIECE))
}

impl Text {
    /// `data` read `piece` bytes to a core.  Bytes that are not UTF-8 are
    /// left out.
    fn of(data: Vec<u8>, file: bool, piece: usize) -> Text {
        const MARK: &str = "\u{feff}";
        let text = if pieces(&data, piece).into_par_iter().all(|p| std::str::from_utf8(&data[p]).is_ok()) {
            // SAFETY: each piece is UTF-8, and so are they end to end.
            // (The text is kept where it was read.)
            unsafe { String::from_utf8_unchecked(data) }
        } else if file {
            // the lines end where the bytes say, also bytes that are left
            // out: they are cut as the TUI's reader cuts them, a "\n" after each
            let mut lines: Vec<String> = vec![];
            let mut reader = crate::input::LineSplitter::new();
            reader.feed(&data, &mut lines);
            reader.finish(&mut lines);
            drop(data);
            let mut text = String::with_capacity(lines.iter().map(|l| l.len() + 1).sum());
            for l in lines {
                text.push_str(&l);
                text.push('\n');
            }
            return Text { text, from: 0, file };
        } else {
            crate::input::decode_ignore(&data)
        };
        let from = if text.starts_with(MARK) { MARK.len() } else { 0 };
        Text { text, from, file }
    }

    /// The lines, as Python's `readlines()` gives them (newline left off).
    pub(crate) fn lines(&self) -> Vec<&str> {
        self.lines_by(READ_PIECE)
    }

    fn lines_by(&self, piece: usize) -> Vec<&str> {
        let text = &self.text[self.from..];
        if self.file && self.from > 0 && matches!(text, "" | "\r") {
            // (a file of a byte order mark has a line: the mark was on it)
            return vec![""];
        }
        let cut: Vec<Vec<&str>> = pieces(text.as_bytes(), piece)
            .into_par_iter()
            .map(|p| {
                let piece = &text[p];
                let mut out = Vec::with_capacity(piece.len() / 64);
                cut_piece(piece, self.file, &mut out);
                out
            })
            .collect();
        let mut lines = Vec::with_capacity(cut.iter().map(Vec::len).sum());
        for c in cut {
            lines.extend_from_slice(&c);
        }
        lines
    }
}

/// The lines of text that starts at the start of one.
fn cut_piece<'a>(text: &'a str, file: bool, out: &mut Vec<&'a str>) {
    if !file {
        // sys.stdin ends lines at \n only and keeps any \r
        out.extend(text.split_inclusive('\n').map(|l| l.strip_suffix('\n').unwrap_or(l)));
        return;
    }
    // open() reads with universal newlines: \n, \r\n and \r end lines
    let b = text.as_bytes();
    let mut start = 0;
    for i in memchr::memchr2_iter(b'\n', b'\r', b) {
        if i < start {
            // the "\n" of a "\r\n"
            continue;
        }
        if b[i] == b'\r' && i + 1 == b.len() {
            // a last "\r" ends the last line, when it has one
            break;
        }
        out.push(&text[start..i]);
        start = i + if b[i] == b'\r' && b[i + 1] == b'\n' { 2 } else { 1 };
    }
    let rest = &text[start..];
    let rest = rest.strip_suffix('\r').unwrap_or(rest);
    if !rest.is_empty() {
        out.push(rest);
    }
}

/// [`read_text`], each line its own string.
pub(crate) fn read_lines(opts: &Options) -> io::Result<Vec<String>> {
    Ok(read_text(opts)?.lines().into_iter().map(str::to_string).collect())
}

/// A fatal batch error: the message goes to stderr, exit code 1.
pub struct Fatal(pub String);

/// What was asked for that batch mode does not do, as an error: nothing asked
/// for is left out without a word.
pub fn refused(opts: &Options) -> Option<String> {
    let a = &opts.args;
    // the limit is on what the TUI holds; batch output is of the whole input
    let limit = "without it the whole input is read. For the last lines of a file: tail -n N file | nless ...";
    let app = "it does nothing with --no-tui, or with stdout piped and -f, -x, -u, -s, -c or -F (--tui opens the app there)";
    let for_the_app = [
        (a.max_lines.is_some_and(|n| n > 0), "--max-lines", limit),
        (a.max_memory.is_some_and(|n| n > 0), "--max-memory", limit),
        (a.time_window.is_some(), "--time-window", app),
        (a.session.is_some(), "--session", app),
    ];
    if let Some((_, flag, why)) = for_the_app.iter().find(|f| f.0) {
        return Some(format!("nless: {flag} is for the TUI; {why}"));
    }
    if !opts.merge && !opts.filenames.is_empty() {
        return Some(format!(
            "nless: {} files given: --no-tui reads one, or several as one table with --merge",
            opts.filenames.len() + 1
        ));
    }
    if a.output_format == "raw" {
        let flag = if a.columns.is_some() { "--columns" } else { "--format-timestamp" };
        if a.columns.is_some() || a.format_timestamp.is_some() {
            return Some(format!("nless: {flag} does nothing with -o raw, which writes lines as they were read"));
        }
    }
    None
}

pub fn run(opts: &Options) -> Result<(), Fatal> {
    let stdout = io::stdout();
    let mut out = io::BufWriter::new(stdout.lock());
    let r = if opts.merge {
        let read = |f: &String| read_input(Some(f)).map_err(|e| Fatal(format!("nless: {f}: {e}")));
        let texts = opts.filenames.iter().map(read).collect::<Result<Vec<_>, _>>()?;
        let files: Vec<Vec<&str>> = texts.iter().map(Text::lines).collect();
        run_merged(opts, &files, &mut out)
    } else {
        let text = read_text(opts).map_err(|e| Fatal(format!("nless: {e}")))?;
        run_lines(opts, &text.lines(), &mut out)
    };
    match r {
        Err(Fatal(m)) if m == "broken pipe" => Ok(()),
        r => r,
    }
}

/// The lines the TUI has when it tells how a file is laid out: its first
/// batch, which is what one read of a file holds.
fn first_read<'s, 'a>(lines: &'s [&'a str]) -> &'s [&'a str] {
    let mut bytes = 0;
    let read = lines.iter().take_while(|l| {
        bytes += l.len() + 1;
        bytes <= 1 << 20
    });
    &lines[..read.count().max(1).min(lines.len())]
}

/// The lines the TUI looks at of those: some from the start, the middle and
/// the end.
fn first_lines<'a>(read: &[&'a str]) -> Vec<&'a str> {
    crate::ingest::sample_lines(read, crate::ingest::FIRST_BATCH_LINES)
}

/// The log format the TUI reads these lines by when it opens them
/// (`ingest::setup`, step 2), and its name.
fn log_format(inferred: &Delimiter, sample: &[&str]) -> Option<(Delimiter, Option<String>)> {
    use crate::ingest::LogDetection;
    let named = crate::delimiter::named_by_header(sample, inferred.clone());
    if !crate::ingest::may_be_a_log(&named) {
        return None;
    }
    match crate::logformats::on_load_detector(sample, &named) {
        LogDetection::Apply { pattern, name } => Delimiter::regex(&pattern).ok().map(|d| (d, name)),
        _ => None,
    }
}

fn echo(lines: &[&str], w: &mut impl Write) -> Result<(), Fatal> {
    for l in lines {
        writeln!(w, "{l}").map_err(|_| Fatal("broken pipe".into()))?;
    }
    w.flush().map_err(|_| Fatal("broken pipe".into()))
}

pub fn run_inner(opts: &Options, lines: &[String], w: &mut impl Write) -> Result<(), Fatal> {
    let lines: Vec<&str> = lines.iter().map(String::as_str).collect();
    run_lines(opts, &lines, w)
}

/// Whether the flags choose rows, or their order.
fn chooses_rows(opts: &Options) -> bool {
    !opts.filters.is_empty() || !opts.unique_keys.is_empty() || opts.sort_by.is_some()
}

fn run_lines(opts: &Options, lines: &[&str], w: &mut impl Write) -> Result<(), Fatal> {
    if lines.is_empty() {
        return Ok(());
    }
    if opts.args.output_format == "raw" && !chooses_rows(opts) {
        return echo(lines, w);
    }
    match document(opts, lines)? {
        Some(d) => run_table(opts, &d.iter().map(String::as_str).collect::<Vec<_>>(), None, w),
        None => run_table(opts, lines, None, w),
    }
}

/// `--merge`: the lines of the files `opts` names as one table, each row with
/// the name of its file (`App::open_initial`).
pub fn run_merged(opts: &Options, files: &[Vec<&str>], w: &mut impl Write) -> Result<(), Fatal> {
    if opts.args.output_format == "raw" && !chooses_rows(opts) {
        return files.iter().try_for_each(|lines| echo(lines, w));
    }
    let mut opts = opts.clone();
    if opts.delimiter.is_none() && crate::ingest::read_apart(files.iter().map(|f| &f[..])) {
        eprintln!("nless: the files are not split the same way: their lines are read whole (-d sets one delimiter for all)");
        opts.delimiter = Some("raw".into());
    }
    let documents = files.iter().map(|f| if f.is_empty() { Ok(None) } else { document(&opts, f) }).collect::<Result<Vec<_>, _>>()?;
    let (mut lines, mut starts) = (vec![], vec![]);
    for (f, d) in files.iter().zip(&documents) {
        starts.push(lines.len());
        match d {
            Some(d) => lines.extend(d.iter().map(String::as_str)),
            None => lines.extend_from_slice(f),
        }
    }
    if lines.is_empty() {
        return Ok(());
    }
    let names: Vec<String> = opts.filenames.iter().map(|f| crate::app::basename(f)).collect();
    let files = Files { names: names.iter().map(String::as_str).collect(), starts, header: None };
    run_table(&opts, &lines, Some(files), w)
}

/// The files whose lines are read as one table.
struct Files<'a> {
    names: Vec<&'a str>,
    /// The first line of each.
    starts: Vec<usize>,
    /// The header, which the later ones may repeat as their first line.
    header: Option<&'a str>,
}

impl<'a> Files<'a> {
    fn of(&self, line: usize) -> usize {
        self.starts.partition_point(|&s| s <= line) - 1
    }

    fn repeats_header(&self, i: usize, line: &str) -> bool {
        i > 0 && self.header.is_some_and(|h| crate::store::same_header(line, h)) && self.starts.contains(&i)
    }
}

/// A JSON document over many lines (an array, pretty-printed objects)
/// becomes a line per object, as the TUI's reader regroups it, and so
/// does YAML.
fn document(opts: &Options, lines: &[&str]) -> Result<Option<Vec<String>>, Fatal> {
    let json = matches!(opts.delimiter.as_deref(), None | Some("json"));
    Ok(if opts.delimiter.as_deref() == Some("yaml") {
        Some(crate::yaml::read_as_asked(lines).ok_or_else(|| Fatal("nless: the input is not a YAML document".into()))?)
    } else if json && crate::input::looks_like_json(lines.iter().copied()) {
        (crate::pyfmt::json_loads(lines[0]).is_err() || crate::yaml::is_list_line(lines[0])).then(|| {
            let own = || lines.iter().map(|l| l.to_string()).collect::<Vec<_>>();
            crate::input::json_batch(&mut own(), true).unwrap_or_else(own)
        })
    } else if json {
        crate::yaml::read(lines)
    } else {
        None
    })
}

/// The rows are not held: a line is cut into its cells where it is tested,
/// sorted by and written, on every core, so a file takes its own size in
/// memory and little more.
fn run_table<'a>(opts: &Options, raw_lines: &[&'a str], mut files: Option<Files<'a>>, w: &mut impl Write) -> Result<(), Fatal> {
    let lines: Vec<&'a str> = raw_lines.par_iter().map(|l| crate::pyfmt::py_rstrip_chars(l, &['\n', '\r'])).collect();
    let lines = &lines[..];
    // --table: the lines from that table on, numbered as in the input
    let nth = opts.args.table.map_or(1, |n| n as usize);
    let (lines, above) = crate::ingest::nth_table(lines, nth).map_err(|has| {
        Fatal(format!("nless: --table {nth}: the input has {has} table{}", if has == 1 { "" } else { "s" }))
    })?;
    if let Some(f) = files.as_mut().filter(|_| above > 0) {
        // (the files before the one that table is in are done with)
        let first = f.of(above);
        f.names.drain(..first);
        f.starts.drain(..first);
        f.starts.iter_mut().for_each(|s| *s = s.saturating_sub(above));
    }
    let read = first_read(lines);
    // (the lines of the first table, as the TUI tells its layout)
    let spaces = opts.delimiter.as_deref().is_none_or(|f| crate::ingest::parse_delimiter_input(f).is_ok_and(|d| d.is_space()));
    let read = if spaces { crate::ingest::first_table(read) } else { read };
    let mut sample = first_lines(read);
    let mut title = 0;
    let delim = match &opts.delimiter {
        Some(d) => Delimiter::from_name(d).map_err(|e| Fatal(format!("nless: bad delimiter {d:?}: {e}")))?,
        None => {
            let inferred = infer_delimiter(&sample);
            let d = match crate::ingest::table_below_title(&inferred, read) {
                Some((d, k)) => {
                    title = k;
                    sample = first_lines(&read[k..]);
                    d
                }
                None => inferred,
            };
            match log_format(&d, &sample) {
                Some((format, name)) => {
                    eprintln!("nless: detected log format: {}", name.as_deref().unwrap_or("auto-detected"));
                    format
                }
                None => d,
            }
        }
    };
    let mut fmt = Format::from_name(&opts.args.output_format);
    let mut header_line = None;
    if matches!(delim, Delimiter::Raw) && files.is_none() && matches!(fmt, Format::Csv | Format::Tsv | Format::Raw) {
        // lines without columns are written as they are
        if !chooses_rows(opts) && opts.args.columns.is_none() && opts.args.format_timestamp.is_none() {
            return echo(&raw_lines[above..], w);
        }
        fmt = Format::Raw;
    }
    let (names, mut rows, start, table) = match &delim {
        Delimiter::Raw => {
            let sp = Splitter::new(Delimiter::Raw);
            (vec!["log".to_string()], Rows { lines, sp, width: Some(1), ended: None, files: None }, 0, None)
        }
        Delimiter::Json | Delimiter::Yaml => {
            let sp = Splitter::new(Delimiter::Json);
            // the first object names the columns
            let names = lines.iter().filter(|l| !l.is_empty() && sp.split(l).is_some()).find_map(|l| {
                crate::pyfmt::json_loads(l).ok()?.as_object().map(|o| o.keys().cloned().collect::<Vec<_>>())
            });
            let Some(names) = names else { return Ok(()) };
            (dedup_names(names), Rows { lines, sp, width: None, ended: None, files: None }, 0, None)
        }
        Delimiter::Kv => {
            // every key in the lines is a column
            let keys = crate::buffer::kv_keys(lines.iter().map(|l| &l[..]));
            if keys.is_empty() {
                return Ok(());
            }
            let mut sp = Splitter::new(Delimiter::Kv);
            sp.keys = std::sync::Arc::new(keys.clone());
            (keys, Rows { lines, sp, width: None, ended: None, files: None }, 0, None)
        }
        _ => {
            // A regex names its columns by its groups; every line is data.
            let mut aligned = None;
            let (header_idx, header) = if let Some(n) = delim.regex_names() {
                (None, n)
            } else {
                let (positions, max_fields) = detect_space_splitting_strategy(&sample, &delim);
                aligned = aligned_columns(&sample, &delim);
                let idx = title + if aligned.is_some() {
                    0
                } else if positions.is_some() {
                    find_preamble_end(&read[title..])
                } else {
                    find_header_index(&read[title..], &delim, max_fields)
                };
                if idx > 0 && opts.delimiter.is_none() {
                    eprintln!("nless: {idx} line{} above the table left out", if idx == 1 { "" } else { "s" });
                }
                let hl = lines[idx];
                let cells: Vec<String> = if let Some(p) = &positions {
                    let names = crate::delimiter::names_at(&sample, &delim);
                    split_by_positions(hl, names.as_ref().unwrap_or(p)).iter().map(|c| clean(c)).collect()
                } else if max_fields > 0 && delim.is_space() {
                    let parts = if matches!(delim, Delimiter::Space) {
                        split_aligned_row(hl, max_fields)
                    } else {
                        split_double_space(hl, max_fields)
                    };
                    parts.iter().map(|c| clean(c)).collect()
                } else {
                    let mut sp = Splitter::new(delim.clone());
                    sp.max_fields = 0;
                    sp.bordered = crate::delimiter::bordered(&sample, &delim);
                    sp.split(hl).unwrap_or_default().into_iter().map(Cow::into_owned).collect()
                };
                (Some((idx, positions)), cells)
            };
            let mut names = dedup_names(header.clone());
            let mut sp = Splitter::new(delim.clone());
            sp.max_fields = names.len();
            sp.aligned = aligned;
            sp.bordered = crate::delimiter::bordered(&sample, &delim);
            let mut start = match &header_idx {
                Some((idx, p)) => {
                    sp.column_positions = p.clone();
                    idx + 1
                }
                None => 0,
            };
            sp.measure(&sample);
            // a first line that is a row like the rest: the columns are numbered
            let row = |sp: &Splitter| match opts.header {
                Some(header) => !header,
                None => crate::delimiter::first_is_a_row(sp, &header, lines[start..].iter().copied()),
            };
            if header_idx.is_some() && row(&sp) {
                sp.headless = true;
                names = (1..=names.len()).map(|i| format!("col{i}")).collect();
                start -= 1;
            } else if let Some((idx, _)) = &header_idx {
                header_line = Some(lines[*idx]);
            }
            // a table read by its header ends at a blank line with something
            // under it that is not laid out as its rows are, or where
            // another table starts
            // (not in files read as one)
            let end = match (&sp.aligned, &header_idx) {
                (Some(columns), Some((idx, _))) if files.is_none() => crate::ingest::end_of_table(lines, *idx, columns),
                _ => None,
            };
            let width = names.len();
            (names, Rows { lines, sp, width: Some(width), ended: end.map(|e| e + 1), files: None }, start.min(lines.len()), Some(end))
        }
    };
    if let Some(f) = &mut files {
        f.header = header_line;
    }
    rows.files = files;
    let mut plan = Plan::of(opts, &names, rows.files.is_some());
    if let Ok(p) = &mut plan {
        p.first_line = header_line;
    }
    let (Tally { mut left_out, first }, written) = pour(&rows, start, &plan, fmt, w);
    if let Some(end) = table {
        let under = end.filter(|&e| matches!(crate::ingest::below(&|k| lines[k], lines.len(), e, true), crate::ingest::Below::Table(..)));
        if let Some(e) = under {
            let n = lines[e..].iter().filter(|l| !py_strip(l).is_empty()).count();
            left_out -= n.min(left_out);
            eprintln!(
                "nless: the table ends at line {}: the {n} line{} under it {} another table, left out (--table {} reads it)",
                above + crate::ingest::last_line(|k| lines[k], e),
                if n != 1 { "s" } else { "" },
                if n != 1 { "are" } else { "is" },
                nth + 1,
            );
        }
    }
    if left_out > 0 {
        let line = first + above;
        let at = match &rows.files {
            Some(f) => {
                let k = f.of(first - 1);
                // (the first of them may have lines above the table)
                let from = if k == 0 { 0 } else { f.starts[k] + above };
                format!("{} line {}", f.names[k], line - from)
            }
            None => format!("line {line}"),
        };
        let why = match &delim {
            Delimiter::Json | Delimiter::Yaml => "not a JSON object".to_string(),
            Delimiter::Kv => "no key=value in them".to_string(),
            _ => format!("not {} column{} like the header", names.len(), if names.len() != 1 { "s" } else { "" }),
        };
        eprintln!("nless: {left_out} line{} left out: {why} (first: {at})", if left_out != 1 { "s" } else { "" });
    }
    plan?;
    written.map_err(|_| Fatal("broken pipe".into()))
}

/// Lines cut and written by one core at a time.
const PIECE: usize = 4096;

/// How a line becomes a row.
struct Rows<'l, 'a> {
    lines: &'l [&'a str],
    sp: Splitter,
    /// The cells of a row (None: as many as its line has, as JSON's rows).
    width: Option<usize>,
    /// The line, counted from 1, by which the table has ended.
    ended: Option<usize>,
    /// `--merge`: each row starts with the name of its file.
    files: Option<Files<'a>>,
}

enum Line<'a> {
    Row(Vec<Cow<'a, str>>),
    /// Nothing to read: no row, and not counted.
    Blank,
    /// Not a row of this table.
    LeftOut,
}

impl<'a> Rows<'_, 'a> {
    fn at(&self, i: usize) -> Line<'a> {
        let Some(f) = &self.files else { return self.split(i) };
        if f.repeats_header(i, self.lines[i]) {
            return Line::Blank;
        }
        match self.split(i) {
            Line::Row(mut c) => {
                c.insert(0, Cow::Borrowed(f.names[f.of(i)]));
                Line::Row(c)
            }
            l => l,
        }
    }

    fn split(&self, i: usize) -> Line<'a> {
        let l = self.lines[i];
        let Some(width) = self.width else {
            return match self.sp.split(l) {
                _ if py_strip(l).is_empty() => Line::Blank,
                Some(c) => Line::Row(c),
                None => Line::LeftOut,
            };
        };
        if py_strip(l).is_empty() {
            return Line::Blank;
        }
        match self.sp.split(l) {
            Some(c) if c.len() == width && self.ended.is_none_or(|e| i + 1 < e) => Line::Row(c),
            _ => Line::LeftOut,
        }
    }

    /// The cells of a line that is a row.
    fn cells(&self, i: usize) -> Vec<Cow<'a, str>> {
        match self.at(i) {
            Line::Row(c) => c,
            _ => vec![],
        }
    }

    /// The lines of `span` that are left out, counted on every core.
    fn left_out(&self, span: std::ops::Range<usize>) -> Tally {
        let base = span.start;
        self.lines[span]
            .par_chunks(PIECE)
            .enumerate()
            .map(|(k, c)| {
                let mut t = Tally::default();
                for l in base + k * PIECE..base + k * PIECE + c.len() {
                    if matches!(self.at(l), Line::LeftOut) {
                        t.add(l + 1);
                    }
                }
                t
            })
            .reduce(Tally::default, Tally::and)
    }
}

/// The lines left out, and the first of them (counted from 1; 0: none).
#[derive(Clone, Copy, Default)]
struct Tally {
    left_out: usize,
    first: usize,
}

impl Tally {
    fn add(&mut self, line: usize) {
        self.left_out += 1;
        if self.first == 0 {
            self.first = line;
        }
    }

    fn and(self, o: Tally) -> Tally {
        let first = match (self.first, o.first) {
            (0, f) | (f, 0) => f,
            (a, b) => a.min(b),
        };
        Tally { left_out: self.left_out + o.left_out, first }
    }
}

/// What the flags ask of the rows.
struct Plan<'n> {
    /// `-f` and `-x`: the column (None: any), the pattern, and whether rows
    /// that match are the ones left out.
    filters: Vec<(Option<usize>, Regex, bool)>,
    /// `-u`
    keys: Vec<usize>,
    /// `-s`: the column, and whether downwards.
    sort: Option<(usize, bool)>,
    /// `-F`: the column, and the format it is written in.
    stamp: Option<(usize, String)>,
    /// `-c`: the columns written, and their names.
    shown: Vec<usize>,
    headers: Vec<String>,
    /// The line that names the columns, for lines written as they were read.
    first_line: Option<&'n str>,
}

impl<'n> Plan<'n> {
    /// `merged`: the first cell of a row is the name of its file.
    fn of(opts: &Options, names: &[String], merged: bool) -> Result<Plan<'n>, Fatal> {
        let first = merged as usize;
        let names: &[String] = &[&vec![crate::buffer::SOURCE.to_string()][..first], names].concat();
        let col = |name: &str| -> Result<usize, Fatal> {
            match match_column_name(name, names) {
                Some(m) => Ok(names.iter().position(|n| n == m).unwrap()),
                None => Err(Fatal(format!(
                    "nless: no column named {} (columns: {})",
                    py_repr(name),
                    names.join(", ")
                ))),
            }
        };
        let mut filters = vec![];
        for f in &opts.filters {
            let idx = f.column.as_deref().map(col).transpose()?;
            let re = Regex::new(&format!("(?i){}", crate::delimiter::py_regex(&f.pattern)))
                .map_err(|e| Fatal(format!("nless: bad pattern {}: {e}", py_repr(&f.pattern))))?;
            filters.push((idx, re, f.exclude));
        }
        let keys: Vec<usize> = opts.unique_keys.iter().map(|k| col(k)).collect::<Result<_, _>>()?;
        let sort = opts.sort_by.as_ref().map(|(n, d)| col(n).map(|i| (i, *d))).transpose()?;
        let stamp = match opts.args.format_timestamp.as_deref().and_then(|ft| ft.split_once(" -> ")) {
            Some((c, target)) => Some((col(py_strip(c))?, py_strip(target).to_string())),
            None => None,
        };
        let shown: Vec<usize> = match &opts.args.columns {
            Some(pat) => {
                // (the file's name is there whatever is chosen, as in the app)
                let all: Vec<&str> = names[first..].iter().map(String::as_str).collect();
                let part = crate::ingest::choose_columns(&all, pat).map_err(|e| Fatal(format!("nless: {e}")))?;
                let mut shown: Vec<usize> = (0..all.len()).filter(|&i| part[i].is_some()).collect();
                // in the order of the parts, and those of one part as in the input
                shown.sort_by_key(|&i| part[i]);
                (0..first).chain(shown.into_iter().map(|i| i + first)).collect()
            }
            None => (0..names.len()).collect(),
        };
        let headers = shown.iter().map(|&i| names[i].clone()).collect();
        Ok(Plan { filters, keys, sort, stamp, shown, headers, first_line: None })
    }

    /// Whether the filters keep this row.
    fn keeps(&self, r: &[Cow<str>]) -> bool {
        self.filters.iter().all(|(idx, re, exclude)| {
            let hit = |c: &Cow<str>| re.is_match(&**c).unwrap_or(false);
            let m = match idx {
                Some(i) => r.get(*i).is_some_and(hit),
                None => r.iter().any(hit),
            };
            m != *exclude
        })
    }

    /// How `-F`'s column is written in the first hundred of these rows.
    fn stamp_hint<'r>(&self, first: impl Iterator<Item = Option<&'r str>>) -> Option<DateHint> {
        self.stamp.as_ref()?;
        let sample: Vec<&str> = first.take(100).flatten().collect();
        detect_datetime_format(&sample, 0.7)
    }
}

/// Writes a row as the flags ask.
struct Pen<'p> {
    plan: &'p Plan<'p>,
    hint: Option<DateHint>,
    fmt: Format,
}

impl Pen<'_> {
    /// The cells written of a row.
    fn shown<'r>(&self, r: &'r [Cow<str>]) -> Vec<Cow<'r, str>> {
        let shown = self.plan.shown.iter().map(|&i| match (r.get(i), &self.plan.stamp) {
            (Some(v), Some((c, target))) if *c == i => {
                Cow::Owned(crate::timefmt::format_datetime_value(v, self.hint.as_ref(), target))
            }
            (Some(v), _) => Cow::Borrowed(&**v),
            (None, _) => Cow::Borrowed(""),
        });
        shown.collect()
    }

    /// What comes before the rows.
    fn head(&self, out: &mut String) {
        if let (Format::Raw, Some(l)) = (self.fmt, self.plan.first_line) {
            out.push_str(l);
            out.push('\n');
        }
        output::head(&self.plan.headers, self.fmt, out);
    }

    /// The row `r`, read from `line`.
    fn row(&self, line: &str, r: &[Cow<str>], out: &mut String) {
        if self.fmt == Format::Raw {
            out.push_str(line);
            out.push('\n');
            return;
        }
        output::row(&self.plan.headers, &self.shown(r), self.fmt, out);
    }
}

/// The rows from line `start` on, written as `plan` asks, and the lines
/// left out.  With no plan nothing is written: the lines are only counted.
fn pour(rows: &Rows, start: usize, plan: &Result<Plan, Fatal>, fmt: Format, w: &mut impl Write) -> (Tally, io::Result<()>) {
    let n = rows.lines.len();
    let Ok(plan) = plan else { return (rows.left_out(start..n), Ok(())) };
    // (some pieces for each core, so that none waits for a long one)
    let window = PIECE * 8 * rayon::current_num_threads();
    if plan.keys.is_empty() && plan.sort.is_none() && fmt != Format::Markdown {
        return pour_as_read(rows, start, plan, fmt, window, w);
    }
    // the rows kept, by their lines, and what `-u` tells them apart by
    let found: Vec<(Vec<usize>, Vec<String>, Tally)> = rows.lines[start..]
        .par_chunks(PIECE)
        .enumerate()
        .map(|(k, c)| {
            let (mut kept, mut keys, mut t) = (vec![], vec![], Tally::default());
            for l in start + k * PIECE..start + k * PIECE + c.len() {
                match rows.at(l) {
                    Line::Row(r) if plan.keeps(&r) => {
                        kept.push(l);
                        if !plan.keys.is_empty() {
                            let k: Vec<&str> = plan.keys.iter().filter_map(|&i| r.get(i).map(|c| &**c)).collect();
                            keys.push(k.join("\u{0}"));
                        }
                    }
                    Line::LeftOut => t.add(l + 1),
                    _ => {}
                }
            }
            (kept, keys, t)
        })
        .collect();
    let mut tally = Tally::default();
    let mut order: Vec<usize> = vec![];
    let mut seen = ahash::AHashSet::new();
    for (kept, keys, t) in found {
        tally = tally.and(t);
        if plan.keys.is_empty() {
            order.extend(kept);
        } else {
            // the first row of each key, as they come
            order.extend(kept.into_iter().zip(keys).filter_map(|(l, k)| seen.insert(k).then_some(l)));
        }
    }
    drop(seen);
    if let Some((i, desc)) = plan.sort {
        let first: Vec<_> = order.iter().take(100).map(|&l| rows.cells(l)).collect();
        let sample: Vec<&str> = first.iter().filter_map(|r| r.get(i).map(|c| &**c)).collect();
        let ty = infer_column_type(&sample, 0.8);
        let hint = if ty == ColumnType::Datetime { detect_datetime_format(&sample, 0.7) } else { None };
        // (the keys a view of the table is sorted by: they order the rows
        // as `sort_key`'s do, and equal keys stay as they came, also
        // downwards, as sorted(reverse=True) leaves them)
        let cell = |k: usize| rows.cells(order[k]).into_iter().nth(i).unwrap_or_default();
        let keys = match ty {
            ColumnType::String => Keys::natural(order.len(), cell),
            _ => Keys::typed(order.len(), |k| sort_key(&cell(k), Some(ty), hint.as_ref())),
        };
        order = keys.order(desc).into_iter().map(|k| order[k as usize]).collect();
    }
    let hint = plan.stamp.as_ref().and_then(|&(i, _)| {
        let first: Vec<_> = order.iter().take(100).map(|&l| rows.cells(l)).collect();
        plan.stamp_hint(first.iter().map(|r| r.get(i).map(|c| &**c)))
    });
    let pen = Pen { plan, hint, fmt };
    if fmt == Format::Markdown {
        // (a row is as wide as the widest: they are all held)
        let all: Vec<Vec<String>> = order
            .par_iter()
            .map(|&l| pen.shown(&rows.cells(l)).into_iter().map(Cow::into_owned).collect())
            .collect();
        return (tally, output::write(w, &plan.headers, &all, fmt));
    }
    let write = |w: &mut dyn Write| -> io::Result<()> {
        let mut s = String::new();
        pen.head(&mut s);
        w.write_all(s.as_bytes())?;
        for some in order.chunks(window) {
            let pieces: Vec<String> = some
                .par_chunks(PIECE)
                .map(|c| {
                    let mut s = String::new();
                    for &l in c {
                        pen.row(rows.lines[l], &rows.cells(l), &mut s);
                    }
                    s
                })
                .collect();
            for p in pieces {
                w.write_all(p.as_bytes())?;
            }
        }
        s.clear();
        output::foot(fmt, &mut s);
        w.write_all(s.as_bytes())?;
        w.flush()
    };
    (tally, write(w))
}

/// [`pour`] for rows that are written in the order they are read, each
/// alone: they are cut, tested and written a window at a time.
fn pour_as_read(rows: &Rows, start: usize, plan: &Plan, fmt: Format, window: usize, w: &mut impl Write) -> (Tally, io::Result<()>) {
    let n = rows.lines.len();
    // the lines of `a..b`, a piece to a core
    let pieces = |a: usize, b: usize| rows.lines[a..b].par_chunks(PIECE).enumerate().map(move |(k, c)| a + k * PIECE..a + k * PIECE + c.len());
    let kept = |l: usize| match rows.at(l) {
        Line::Row(r) if plan.keeps(&r) => Some(r),
        _ => None,
    };
    let hint = plan.stamp.as_ref().and_then(|&(i, _)| {
        // `-F`'s column in the first hundred rows kept
        let mut first: Vec<Option<String>> = vec![];
        let mut a = start;
        while a < n && first.len() < 100 {
            let b = (a + window).min(n);
            let found: Vec<Vec<Option<String>>> = pieces(a, b)
                .map(|span| span.filter_map(kept).take(100).map(|r| r.get(i).map(|c| c.to_string())).collect())
                .collect();
            first.extend(found.into_iter().flatten());
            a = b;
        }
        plan.stamp_hint(first.iter().map(|c| c.as_deref()))
    });
    let pen = Pen { plan, hint, fmt };
    let mut s = String::new();
    pen.head(&mut s);
    let mut written = w.write_all(s.as_bytes());
    let mut tally = Tally::default();
    let mut a = start;
    while a < n {
        if written.is_err() {
            // nobody reads any more: the lines left out are still told
            tally = tally.and(rows.left_out(a..n));
            break;
        }
        let b = (a + window).min(n);
        let done: Vec<(String, Tally)> = pieces(a, b)
            .map(|span| {
                let size: usize = rows.lines[span.clone()].iter().map(|l| l.len() + 2).sum();
                let (mut s, mut t) = (String::with_capacity(size), Tally::default());
                for l in span {
                    match rows.at(l) {
                        Line::Row(r) if plan.keeps(&r) => pen.row(rows.lines[l], &r, &mut s),
                        Line::LeftOut => t.add(l + 1),
                        _ => {}
                    }
                }
                (s, t)
            })
            .collect();
        for (s, t) in done {
            tally = tally.and(t);
            if written.is_ok() {
                written = w.write_all(s.as_bytes());
            }
        }
        a = b;
    }
    if written.is_ok() {
        s.clear();
        output::foot(fmt, &mut s);
        written = w.write_all(s.as_bytes()).and_then(|_| w.flush());
    }
    (tally, written)
}

fn clean(c: &str) -> String {
    py_strip(&c.replace('\t', "  ")).to_string()
}

/// Python's `repr()` of a string, for error messages.
pub fn py_repr(s: &str) -> String {
    let q = if s.contains('\'') && !s.contains('"') { '"' } else { '\'' };
    let mut out = String::from(q);
    for c in s.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if c == q => {
                out.push('\\');
                out.push(c);
            }
            c if (c as u32) < 0x20 || c as u32 == 0x7f => out.push_str(&format!("\\x{:02x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push(q);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A file's lines are the ones the TUI's reader cuts, whatever the
    /// pieces they are cut in; a pipe's end at "\n" only.
    #[test]
    fn lines_are_cut_as_the_reader_cuts_them() {
        const BITS: &[&[u8]] = &[b"a", b"bc", b"\n", b"\n", b"\r", b"\r\n", b"\xef\xbb\xbf", b"\xff", "\u{e9}".as_bytes(), b"\xe2\x82", b" "];
        let mut seed = 0x9E37_79B9_7F4A_7C15u64;
        let mut roll = |n: usize| {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            (seed % n as u64) as usize
        };
        for round in 0..10_000 {
            let data: Vec<u8> = (0..roll(24)).flat_map(|_| BITS[roll(BITS.len())].to_vec()).collect();
            let piece = 1 + roll(9);
            let mut read: Vec<String> = vec![];
            let mut reader = crate::input::LineSplitter::new();
            reader.feed(&data, &mut read);
            reader.finish(&mut read);
            assert_eq!(Text::of(data.clone(), true, piece).lines_by(piece), read, "round {round}: {data:?} by {piece}");
            // as it was read from a pipe: the text, cut after each "\n"
            let whole = crate::input::decode_ignore(&data);
            let whole = whole.strip_prefix('\u{feff}').unwrap_or(&whole);
            let piped: Vec<&str> = whole.split_inclusive('\n').map(|l| l.strip_suffix('\n').unwrap_or(l)).collect();
            assert_eq!(Text::of(data.clone(), false, piece).lines_by(piece), piped, "round {round}: {data:?} by {piece}");
        }
    }

    fn out(flags: &[&str], lines: &[String]) -> String {
        let mut args = vec!["nless", "--no-tui"];
        args.extend_from_slice(flags);
        let opts = crate::cli::validate(<crate::cli::Args as clap::Parser>::parse_from(args)).ok().unwrap();
        let mut out = vec![];
        run_inner(&opts, lines, &mut out).ok().unwrap();
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn yaml_is_read_when_it_is_asked_for() {
        let lines = |t: &str| t.lines().map(str::to_string).collect::<Vec<_>>();
        assert_eq!(out(&["-d", "yaml"], &lines("a: 1\nb: 2")), "path,value\r\na,1\r\nb,2\r\n");
        let pod = lines("kind: Pod\nmeta:\n  name: a");
        for flags in [&["-d", "yaml"][..], &["-d", "json"], &[]] {
            assert_eq!(out(flags, &pod), "path,value\r\nkind,Pod\r\nmeta.name,a\r\n");
        }
        let opts = crate::cli::validate(<crate::cli::Args as clap::Parser>::parse_from(["nless", "--no-tui", "-d", "yaml"])).ok().unwrap();
        assert!(run_inner(&opts, &lines("a,b\n1,2"), &mut vec![]).is_err());
    }

    /// Rows are cut and written by many cores, a window at a time: they
    /// come out in the order of the file, each once.
    #[test]
    fn many_rows_are_written_in_order() {
        let n = PIECE * 8 * rayon::current_num_threads() * 2 + 1234;
        let name = |i: usize| ["ann", "bob", "cy", "di"][i % 4];
        let mut lines = vec!["id,name,note".to_string()];
        lines.extend((0..n).map(|i| format!("{i},{},\"n, {i}\"", name(i))));
        let row = |i: usize| format!("{i},{},\"n, {i}\"\r\n", name(i));
        let all: String = (0..n).map(row).collect();
        assert!(out(&[], &lines) == format!("id,name,note\r\n{all}"));
        let bobs: String = (0..n).filter(|i| i % 4 == 1).map(row).collect();
        assert!(out(&["-f", "name=bob"], &lines) == format!("id,name,note\r\n{bobs}"));
        // sorted: downwards by number, and rows with one name as they came
        let down: String = (0..n).rev().map(row).collect();
        assert!(out(&["-s", "id=desc"], &lines) == format!("id,name,note\r\n{down}"));
        let by_name: String = (0..4).flat_map(|k| (0..n).filter(move |i| i % 4 == k)).map(row).collect();
        assert!(out(&["-s", "name=asc"], &lines) == format!("id,name,note\r\n{by_name}"));
        let first: String = (0..4).map(row).collect();
        assert!(out(&["-u", "name"], &lines) == format!("id,name,note\r\n{first}"));
        let json = out(&["-o", "json", "-c", "id"], &lines);
        assert!(json.lines().enumerate().all(|(i, l)| l == format!("{{\"id\": \"{i}\"}}")));
        assert_eq!(json.lines().count(), n);
    }
}
