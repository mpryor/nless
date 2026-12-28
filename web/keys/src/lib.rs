//! The part of crossterm's `event` module that nless uses.  crossterm itself
//! does not compile for WebAssembly: there is no terminal under it.

pub mod event {
    use std::collections::VecDeque;
    use std::ops::{BitOr, BitOrAssign};
    use std::time::Duration;

    #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, PartialOrd)]
    pub struct KeyModifiers(u8);

    #[allow(non_upper_case_globals)]
    impl KeyModifiers {
        pub const NONE: Self = Self(0);
        pub const SHIFT: Self = Self(1);
        pub const CONTROL: Self = Self(2);
        pub const ALT: Self = Self(4);
        pub const SUPER: Self = Self(8);
        pub const HYPER: Self = Self(16);
        pub const META: Self = Self(32);

        pub const fn from_bits_truncate(b: u8) -> Self {
            Self(b & 63)
        }
        pub const fn empty() -> Self {
            Self(0)
        }
        pub const fn is_empty(self) -> bool {
            self.0 == 0
        }
        pub const fn contains(self, o: Self) -> bool {
            self.0 & o.0 == o.0
        }
        pub const fn intersects(self, o: Self) -> bool {
            self.0 & o.0 != 0
        }
        pub fn remove(&mut self, o: Self) {
            self.0 &= !o.0;
        }
        pub fn insert(&mut self, o: Self) {
            self.0 |= o.0;
        }
        pub const fn difference(self, o: Self) -> Self {
            Self(self.0 & !o.0)
        }
    }

    impl BitOr for KeyModifiers {
        type Output = Self;
        fn bitor(self, o: Self) -> Self {
            Self(self.0 | o.0)
        }
    }

    impl BitOrAssign for KeyModifiers {
        fn bitor_assign(&mut self, o: Self) {
            self.0 |= o.0;
        }
    }

    impl std::ops::Sub for KeyModifiers {
        type Output = Self;
        fn sub(self, o: Self) -> Self {
            self.difference(o)
        }
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
    pub enum KeyCode {
        Backspace,
        Enter,
        Left,
        Right,
        Up,
        Down,
        Home,
        End,
        PageUp,
        PageDown,
        Tab,
        BackTab,
        Delete,
        Insert,
        F(u8),
        Char(char),
        Null,
        Esc,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
    pub enum KeyEventKind {
        Press,
        Repeat,
        Release,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
    pub struct KeyEvent {
        pub code: KeyCode,
        pub modifiers: KeyModifiers,
        pub kind: KeyEventKind,
    }

    impl KeyEvent {
        pub const fn new(code: KeyCode, modifiers: KeyModifiers) -> Self {
            Self { code, modifiers, kind: KeyEventKind::Press }
        }
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
    pub enum MouseButton {
        Left,
        Right,
        Middle,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
    pub enum MouseEventKind {
        Down(MouseButton),
        Up(MouseButton),
        Drag(MouseButton),
        Moved,
        ScrollDown,
        ScrollUp,
        ScrollLeft,
        ScrollRight,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
    pub struct MouseEvent {
        pub kind: MouseEventKind,
        pub column: u16,
        pub row: u16,
        pub modifiers: KeyModifiers,
    }

    #[derive(Debug, Clone, PartialEq, Eq, Hash)]
    pub enum Event {
        FocusGained,
        FocusLost,
        Key(KeyEvent),
        Mouse(MouseEvent),
        Paste(String),
        Resize(u16, u16),
    }

    thread_local! {
        static WAITING: std::cell::RefCell<VecDeque<Event>> = const { std::cell::RefCell::new(VecDeque::new()) };
    }

    /// An event from the page, for the next `read`.
    pub fn push(e: Event) {
        WAITING.with(|w| w.borrow_mut().push_back(e));
    }

    /// Whether an event waits.  Never blocks: the page has the only thread.
    pub fn poll(_: Duration) -> std::io::Result<bool> {
        Ok(WAITING.with(|w| !w.borrow().is_empty()))
    }

    pub fn read() -> std::io::Result<Event> {
        WAITING.with(|w| w.borrow_mut().pop_front()).ok_or_else(|| std::io::ErrorKind::WouldBlock.into())
    }
}
