#![allow(dead_code)]
#[path = "../../src/actions.rs"]
mod actions;
#[path = "../../src/agents.rs"]
mod agents;
#[path = "../../src/aggregate.rs"]
mod aggregate;
#[path = "../../src/app.rs"]
mod app;
#[path = "../../src/batch.rs"]
mod batch;
#[path = "../../src/buffer.rs"]
mod buffer;
#[path = "../../src/cli.rs"]
mod cli;
#[path = "../../src/config.rs"]
mod config;
#[path = "../../src/control.rs"]
mod control;
#[path = "../../src/control_methods.rs"]
mod control_methods;
#[path = "../../src/control_server.rs"]
mod control_server;
#[path = "../../src/dec.rs"]
mod dec;
#[path = "../../src/delimiter.rs"]
mod delimiter;
#[path = "../../src/difflib.rs"]
mod difflib;
#[path = "../../src/examples.rs"]
mod examples;
#[path = "../../src/exmode.rs"]
mod exmode;
#[path = "../../src/expr.rs"]
mod expr;
#[path = "../../src/help.rs"]
mod help;
#[path = "../../src/ingest.rs"]
mod ingest;
#[path = "../../src/input.rs"]
mod input;
#[path = "../../src/jsonrow.rs"]
mod jsonrow;
#[path = "../../src/joined.rs"]
mod joined;
#[path = "../../src/keymap.rs"]
mod keymap;
#[path = "../../src/layout.rs"]
mod layout;
#[path = "../../src/limit.rs"]
mod limit;
#[path = "../../src/logformats.rs"]
mod logformats;
#[path = "../../src/markup.rs"]
mod markup;
#[path = "../../src/memory.rs"]
mod memory;
#[path = "../../src/output.rs"]
mod output;
#[path = "../../src/pattern.rs"]
mod pattern;
#[path = "../../src/prompt.rs"]
mod prompt;
mod procutil;
#[path = "../../src/prof.rs"]
mod prof;
#[path = "../../src/pyfmt.rs"]
mod pyfmt;
#[path = "../../src/screens.rs"]
mod screens;
#[path = "../../src/pyjson.rs"]
mod pyjson;
#[path = "../../src/recipe.rs"]
mod recipe;
#[path = "../../src/scan.rs"]
mod scan;
#[path = "../../src/sessions.rs"]
mod sessions;
#[path = "../../src/sortkeys.rs"]
mod sortkeys;
#[path = "../../src/stats.rs"]
mod stats;
#[path = "../../src/statusbar.rs"]
mod statusbar;
#[path = "../../src/store.rs"]
mod store;
#[path = "../../src/suggest.rs"]
mod suggest;
#[path = "../../src/textual.rs"]
mod textual;
#[path = "../../src/timebucket.rs"]
mod timebucket;
#[path = "../../src/timefmt.rs"]
mod timefmt;
#[path = "../../src/types.rs"]
mod types;
#[path = "../../src/ui.rs"]
mod ui;
#[path = "../../src/wrappers.rs"]
mod wrappers;
#[path = "../../src/yaml.rs"]
mod yaml;

use std::cell::RefCell;
use std::io::IsTerminal;

use clap::Parser;
use crossterm::event::{self as ev, KeyCode, KeyEvent, KeyModifiers, MouseButton, MouseEvent, MouseEventKind};
use ratatui::backend::{Backend, ClearType, WindowSize};
use ratatui::buffer::Cell;
use ratatui::layout::{Position, Size};
use ratatui::style::{Color, Modifier};

/// The screen: the cells ratatui drew, which the page reads as JSON.
struct Screen {
    size: Size,
    cells: Vec<Cell>,
    cursor: Option<Position>,
    at: Position,
    drawn: bool,
}

impl Screen {
    fn new(w: u16, h: u16) -> Self {
        let size = Size::new(w, h);
        Screen { size, cells: vec![Cell::default(); w as usize * h as usize], cursor: None, at: Position::ORIGIN, drawn: false }
    }

    /// Every row as its runs of one style: `[text, fg, bg, modifiers, width]`.
    fn json(&self) -> String {
        use unicode_width::UnicodeWidthStr;
        let w = self.size.width as usize;
        let mut rows = Vec::with_capacity(self.size.height as usize);
        for (y, row) in self.cells.chunks(w.max(1)).enumerate() {
            let mut runs: Vec<(String, String, String, u16, usize)> = vec![];
            let mut x = 0;
            while x < row.len() {
                let c = &row[x];
                let mut m = c.modifier;
                if self.cursor == Some(Position::new(x as u16, y as u16)) {
                    m.toggle(Modifier::REVERSED);
                }
                let (fg, bg, m) = (css(c.fg), css(c.bg), m.bits());
                let s = c.symbol();
                let sw = s.width().max(1);
                // a glyph the font may draw at another width stands alone
                let alone = !s.is_ascii();
                match runs.last_mut() {
                    Some(r) if !alone && r.0.is_ascii() && r.1 == fg && r.2 == bg && r.3 == m => {
                        r.0.push_str(s);
                        r.4 += sw;
                    }
                    // (a rule: the same glyph over and over)
                    Some(r) if alone && sw == 1 && r.0.ends_with(s) && r.0.starts_with(s) && r.1 == fg && r.2 == bg && r.3 == m => {
                        r.0.push_str(s);
                        r.4 += 1;
                    }
                    _ => runs.push((s.to_string(), fg, bg, m, sw)),
                }
                x += sw;
            }
            rows.push(runs);
        }
        serde_json::to_string(&rows).unwrap_or_default()
    }
}

/// A colour as CSS has it; empty for the terminal's own.
fn css(c: Color) -> String {
    let hex = |r: u8, g: u8, b: u8| format!("#{r:02x}{g:02x}{b:02x}");
    let i = match c {
        Color::Reset => return String::new(),
        Color::Rgb(r, g, b) => return hex(r, g, b),
        Color::Black => 0,
        Color::Red => 1,
        Color::Green => 2,
        Color::Yellow => 3,
        Color::Blue => 4,
        Color::Magenta => 5,
        Color::Cyan => 6,
        Color::Gray => 7,
        Color::DarkGray => 8,
        Color::LightRed => 9,
        Color::LightGreen => 10,
        Color::LightYellow => 11,
        Color::LightBlue => 12,
        Color::LightMagenta => 13,
        Color::LightCyan => 14,
        Color::White => 15,
        Color::Indexed(i) => i,
    };
    const FIRST: [&str; 16] = [
        "#000000", "#cd3131", "#0dbc79", "#e5e510", "#2472c8", "#bc3fbc", "#11a8cd", "#e5e5e5", "#666666", "#f14c4c", "#23d18b",
        "#f5f543", "#3b8eea", "#d670d6", "#29b8db", "#ffffff",
    ];
    match i {
        0..=15 => FIRST[i as usize].to_string(),
        16..=231 => {
            let i = i - 16;
            let v = |n: u8| if n == 0 { 0 } else { 55 + n * 40 };
            hex(v(i / 36), v(i / 6 % 6), v(i % 6))
        }
        _ => {
            let g = 8 + (i - 232) * 10;
            hex(g, g, g)
        }
    }
}

impl Backend for Screen {
    type Error = std::io::Error;

    fn draw<'a, I: Iterator<Item = (u16, u16, &'a Cell)>>(&mut self, content: I) -> std::io::Result<()> {
        for (x, y, c) in content {
            if let Some(at) = self.cells.get_mut(y as usize * self.size.width as usize + x as usize) {
                *at = c.clone();
            }
        }
        self.drawn = true;
        Ok(())
    }
    fn hide_cursor(&mut self) -> std::io::Result<()> {
        self.cursor = None;
        Ok(())
    }
    fn show_cursor(&mut self) -> std::io::Result<()> {
        self.cursor = Some(self.at);
        Ok(())
    }
    fn get_cursor_position(&mut self) -> std::io::Result<Position> {
        Ok(self.at)
    }
    fn set_cursor_position<P: Into<Position>>(&mut self, p: P) -> std::io::Result<()> {
        self.at = p.into();
        if self.cursor.is_some() {
            self.cursor = Some(self.at);
        }
        Ok(())
    }
    fn clear(&mut self) -> std::io::Result<()> {
        self.cells.fill(Cell::default());
        Ok(())
    }
    fn clear_region(&mut self, _: ClearType) -> std::io::Result<()> {
        self.clear()
    }
    fn size(&self) -> std::io::Result<Size> {
        Ok(self.size)
    }
    fn window_size(&mut self) -> std::io::Result<WindowSize> {
        Ok(WindowSize { columns_rows: self.size, pixels: Size::default() })
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

struct Running {
    app: app::App,
    term: ratatui::Terminal<Screen>,
    beat: app::Beat,
    out: String,
}

thread_local! {
    static RUNNING: RefCell<Option<Running>> = const { RefCell::new(None) };
}

fn with<T>(f: impl FnOnce(&mut Running) -> T) -> Option<T> {
    RUNNING.with(|r| r.borrow_mut().as_mut().map(f))
}

/// What `main` does, up to the event loop.  A command line that has its
/// answer at once (`--help`, `--no-tui`, a wrong option) writes it and leaves
/// through `exit`.
#[unsafe(no_mangle)]
pub extern "C" fn start(w: u32, h: u32) {
    if std::env::args().skip(1).take_while(|a| a != "--").any(|a| a == "--version") {
        println!("{}", env!("CARGO_PKG_VERSION"));
        std::process::exit(0);
    }
    let opts = match cli::validate(cli::Args::parse()) {
        Ok(o) => o,
        Err((msg, to_stderr, code)) => {
            if to_stderr { eprintln!("{msg}") } else { println!("{msg}") }
            std::process::exit(code);
        }
    };
    if let Some(r) = opts.args.replay.clone() {
        std::process::exit(recipe::run_replay(&r, opts.args.filename.first().map(String::as_str), &opts.args.output_format));
    }
    for f in opts.filename.iter().chain(&opts.filenames).filter(|f| *f != "-") {
        if let Err(e) = std::fs::File::open(f) {
            eprintln!("nless: {}", pyfmt::os_error(&e, f));
            std::process::exit(1);
        }
    }
    if opts.batch(std::io::stdout().is_terminal()) {
        if let Err(batch::Fatal(m)) = batch::run(&opts) {
            eprintln!("{m}");
            std::process::exit(1);
        }
        std::process::exit(0);
    }
    let mut app = app::App::new(opts, false);
    app.size = (w as u16, h as u16);
    // (--listen needs no socket here: the page hands the requests to `agent`)
    app.open_initial();
    let term = ratatui::Terminal::new(Screen::new(w as u16, h as u16)).expect("a screen");
    RUNNING.set(Some(Running { app, term, beat: app::Beat::new(), out: String::new() }));
}

/// One turn of the loop: 0 nothing drawn, 1 a new frame, 2 it has quit.
#[unsafe(no_mangle)]
pub extern "C" fn turn() -> u32 {
    with(|r| {
        r.term.backend_mut().drawn = false;
        let _ = r.app.turn(&mut r.term, &mut r.beat);
        if r.app.quit { 2 } else { r.term.backend().drawn as u32 }
    })
    .unwrap_or(2)
}

/// The screen as JSON; its length is `frame_len`.
#[unsafe(no_mangle)]
pub extern "C" fn frame() -> *const u8 {
    with(|r| {
        r.out = r.term.backend().json();
        r.out.as_ptr()
    })
    .unwrap_or(std::ptr::null())
}

#[unsafe(no_mangle)]
pub extern "C" fn frame_len() -> usize {
    with(|r| r.out.len()).unwrap_or(0)
}

#[unsafe(no_mangle)]
pub extern "C" fn resize(w: u32, h: u32) {
    with(|r| {
        let (w, h) = (w as u16, h as u16);
        *r.term.backend_mut() = Screen::new(w, h);
        let _ = r.term.resize(ratatui::layout::Rect::new(0, 0, w, h));
        ev::push(ev::Event::Resize(w, h));
    });
}

/// A key: `code` is a character, or one of the named keys from 0x110000 up.
#[unsafe(no_mangle)]
pub extern "C" fn key(code: u32, mods: u32) {
    use KeyCode::*;
    const NAMED: [KeyCode; 14] =
        [Enter, Esc, Backspace, Tab, BackTab, Up, Down, Left, Right, Home, End, PageUp, PageDown, Delete];
    let code = match char::from_u32(code) {
        Some(c) => Char(c),
        None => match code.wrapping_sub(0x110000) {
            i if (i as usize) < NAMED.len() => NAMED[i as usize],
            i @ 101..=112 => F((i - 100) as u8),
            _ => return,
        },
    };
    ev::push(ev::Event::Key(KeyEvent::new(code, KeyModifiers::from_bits_truncate(mods as u8))));
}

/// The mouse: 0 pressed, 1 let go, 2 dragged, 3 moved, 4 wheel up, 5 wheel down.
#[unsafe(no_mangle)]
pub extern "C" fn mouse(what: u32, x: u32, y: u32, mods: u32) {
    let kind = match what {
        0 => MouseEventKind::Down(MouseButton::Left),
        1 => MouseEventKind::Up(MouseButton::Left),
        2 => MouseEventKind::Drag(MouseButton::Left),
        3 => MouseEventKind::Moved,
        4 => MouseEventKind::ScrollUp,
        _ => MouseEventKind::ScrollDown,
    };
    let modifiers = KeyModifiers::from_bits_truncate(mods as u8);
    ev::push(ev::Event::Mouse(MouseEvent { kind, column: x as u16, row: y as u16, modifiers }));
}

/// Room for `len` bytes from the page, which `paste` and `feed` take back.
#[unsafe(no_mangle)]
pub extern "C" fn room(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()).cast()
}

/// # Safety
/// `ptr` is from `room(len)`, and is given back once.
unsafe fn taken(ptr: *mut u8, len: usize) -> Vec<u8> {
    unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) }.into_vec()
}

/// # Safety
/// As for `taken`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn paste(ptr: *mut u8, len: usize) {
    let text = unsafe { taken(ptr, len) };
    ev::push(ev::Event::Paste(String::from_utf8_lossy(&text).into_owned()));
}

/// One request of an agent, the line the MCP bridge would write to the socket.
/// The answer is JSON; its length is `frame_len`.
///
/// # Safety
/// As for `taken`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn agent(ptr: *mut u8, len: usize) -> *const u8 {
    let line = unsafe { taken(ptr, len) };
    with(|r| {
        r.out = r.app.handle_control(&line);
        r.out.as_ptr()
    })
    .unwrap_or(std::ptr::null())
}

/// Whole lines that were piped in: 0 taken, 1 paused (offer them again),
/// 2 the input is closed.
///
/// # Safety
/// As for `taken`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn feed(ptr: *mut u8, len: usize) -> u32 {
    let text = unsafe { taken(ptr, len) };
    input::FED.with(|f| {
        let mut f = f.borrow_mut();
        let Some(fed) = f.as_mut() else { return 2 };
        if fed.is_closed() {
            if let Some(fed) = f.take() {
                fed.end();
            }
            return 2;
        }
        !fed.feed(&text) as u32
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn feed_end() {
    if let Some(f) = input::FED.take() {
        f.end();
    }
}

/// Whether what is typed goes into a prompt or a list, so that a phone needs
/// its keyboard and Tab is a key of nless.
#[unsafe(no_mangle)]
pub extern "C" fn typing() -> u32 {
    with(|r| (r.app.prompt.is_some() || r.app.select.is_some()) as u32).unwrap_or(0)
}

/// The whole of the cell that the cursor is on, which the screen may show only a
/// part of. Nothing when a double click on it does something else: a row of a
/// pivot opens, and a prompt or a list is in front of the table.
#[unsafe(no_mangle)]
pub extern "C" fn cell() -> *const u8 {
    with(|r| {
        let app = &r.app;
        let taken = app.prompt.is_some() || app.select.is_some();
        let pivot = app.cur_tab().and_then(|t| t.buf.as_ref()).is_none_or(|b| !b.unique.is_empty());
        let cell = if taken || pivot { None } else { app.cell_at_cursor() };
        r.out = serde_json::to_string(&cell).unwrap_or_default();
        r.out.as_ptr()
    })
    .unwrap_or(std::ptr::null())
}

/// memory.rs asks mimalloc for its free pages back; the allocator here has none to give.
#[unsafe(no_mangle)]
pub extern "C" fn mi_collect(_force: bool) {}
