pub fn stdin_source() -> Option<String> {
    std::env::var("NLESS_STDIN").ok()
}
