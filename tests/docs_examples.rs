//! The commands in the documentation, run as they are written there.
//!
//! `<!-- check -->` above a `bash` block says that the next block is what
//! the command prints: stdout, then stderr. The commands run in a copy of
//! `docs/samples`. After a change that is meant to alter an output, write the
//! new one into the pages with
//! `NLESS_DOCS_BLESS=1 cargo test --release --test docs_examples` and read
//! the diff.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

const MARK: &str = "<!-- check -->";

fn pages(dir: &Path, out: &mut Vec<PathBuf>) {
    for e in std::fs::read_dir(dir).unwrap() {
        let p = e.unwrap().path();
        if p.is_dir() {
            pages(&p, out);
        } else if p.extension().is_some_and(|x| x == "md") {
            out.push(p);
        }
    }
    out.sort();
}

/// What `command` prints in `dir`, line ends as in the page.
fn output_of(command: &str, dir: &Path, home: &Path) -> String {
    let bin = Path::new(env!("CARGO_BIN_EXE_nless")).parent().unwrap();
    let o = Command::new("sh")
        .args(["-c", command])
        .current_dir(dir)
        .env("PATH", format!("{}:{}", bin.display(), std::env::var("PATH").unwrap()))
        .env("HOME", home)
        .stdin(Stdio::null())
        .output()
        .unwrap();
    let text = |b: &[u8]| String::from_utf8_lossy(b).replace("\r\n", "\n");
    text(&o.stdout) + &text(&o.stderr)
}

/// Without the blanks before each line: `uniq -c` pads its counts to another
/// width on macOS.
fn unpadded(s: &str) -> Vec<&str> {
    s.lines().map(str::trim_start).collect()
}

/// The lines from the fence at or after `at` to its end: (first line inside,
/// line of the closing fence).
fn block(lines: &[String], at: usize) -> Option<(usize, usize)> {
    let open = (at..lines.len()).find(|&i| lines[i].trim_start().starts_with("```"))?;
    let close = (open + 1..lines.len()).find(|&i| lines[i].trim() == "```")?;
    Some((open + 1, close))
}

#[test]
fn examples_print_what_the_pages_say() {
    let docs = Path::new(env!("CARGO_MANIFEST_DIR")).join("docs");
    let bless = std::env::var_os("NLESS_DOCS_BLESS").is_some();
    let (mut files, mut ran, mut wrong) = (vec![], 0, vec![]);
    pages(&docs, &mut files);
    for page in files {
        // a copy of the samples for each page: its examples may write files
        let (dir, home) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        for e in std::fs::read_dir(docs.join("samples")).unwrap() {
            let p = e.unwrap().path();
            std::fs::copy(&p, dir.path().join(p.file_name().unwrap())).unwrap();
        }
        let text = std::fs::read_to_string(&page).unwrap();
        let mut lines: Vec<String> = text.lines().map(String::from).collect();
        let mut at = 0;
        while let Some(mark) = (at..lines.len()).find(|&i| lines[i].trim() == MARK) {
            let name = format!("{}:{}", page.strip_prefix(&docs).unwrap().display(), mark + 1);
            let (from, to) = block(&lines, mark).unwrap_or_else(|| panic!("{name}: no command"));
            assert_eq!(lines[from - 1].trim(), "```bash", "{name}: the command comes first");
            let indent = lines[from - 1].len() - lines[from - 1].trim_start().len();
            let inside = |a: usize, b: usize| -> String {
                lines[a..b].iter().map(|l| format!("{}\n", l.get(indent..).unwrap_or(""))).collect()
            };
            let command = inside(from, to);
            let (a, b) = block(&lines, to + 1).unwrap_or_else(|| panic!("{name}: no output"));
            let (said, got) = (inside(a, b), output_of(&command, dir.path(), home.path()));
            ran += 1;
            at = b + 1;
            let same = said == got || command.contains("uniq -c") && unpadded(&said) == unpadded(&got);
            if !same && bless {
                let new: Vec<String> = got.lines().map(|l| format!("{}{l}", " ".repeat(indent))).collect();
                at = a + new.len() + 1;
                lines.splice(a..b, new);
            } else if !same {
                wrong.push(format!("{name}\n$ {command}--- the page says\n{said}--- it prints\n{got}"));
            }
        }
        if bless {
            let new = lines.join("\n") + "\n";
            if new != text {
                std::fs::write(&page, new).unwrap();
            }
        }
    }
    assert!(ran > 0, "no examples were found");
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}
