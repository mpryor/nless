#!/bin/sh
# Build nless for the terminal on the website: website/term/nless.wasm
# Needs: rustup target add wasm32-wasip1
set -eu
cd "$(dirname "$0")/../web"
version() { sed -n 's/^version = "\(.*\)"/\1/p' "$1" | head -1; }
if [ "$(version Cargo.toml)" != "$(version ../Cargo.toml)" ]; then
  echo "web/Cargo.toml has version $(version Cargo.toml), Cargo.toml has $(version ../Cargo.toml): make them the same" >&2
  exit 1
fi
cargo build --release --target wasm32-wasip1
out="${CARGO_TARGET_DIR:-target}/wasm32-wasip1/release/nless_web.wasm"
if command -v wasm-opt >/dev/null; then
  wasm-opt -Oz --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals "$out" -o ../website/term/nless.wasm
else
  install -m 644 "$out" ../website/term/nless.wasm
fi
ls -l ../website/term/nless.wasm
