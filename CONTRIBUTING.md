# Contributing to This Project

nless is written in Rust. Install a stable toolchain with [rustup](https://rustup.rs/), then:

```bash
cargo run --release -- tests/golden/inputs/people-1000.csv
cargo test --release
```

[How nless works inside](https://mpryor.github.io/nless/internals/) is a short tour of the code.

## Semantic Commit Messages
Make sure to follow the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) specification when making commits.

## Tests

Some tests compare whole screens and batch output with saved files in `tests/golden/`. If you change what is shown on purpose, add the case's name and the reason to `tests/golden/divergences.txt`, rewrite its file, and check the diff:

```bash
NLESS_GOLDEN_BLESS=case_name cargo test --release golden
git diff tests/golden/expected
```

### Performance tests
These load a million rows and stream 50,000 lines a second, with a time limit on each step. They are skipped by default; run them on an idle machine:

```bash
cargo test --release --bin nless perf_tests -- --ignored --nocapture --test-threads=1
```

## Releasing
Pushing to `main` never releases.

1. Set the version in `Cargo.toml`, run `cargo build` to update `Cargo.lock`, and give the version a section in `CHANGELOG.md`.
2. Run the **Release** workflow. It tests, builds and tries out the packages for every platform. Tick "publish" to also upload them to PyPI, tag the commit, create the GitHub release and upload the crate to crates.io.

If publishing stops part-way, re-run the failed jobs of that run; files PyPI already has are passed over, and so is a version crates.io already has. PyPI never accepts a file name twice, even after the file is deleted, so a version it refuses has to be released under a new number.

The Homebrew formula is in [homebrew-core](https://github.com/Homebrew/homebrew-core/blob/HEAD/Formula/n/nless.rb) and builds from the tag. Homebrew's bot looks for new versions; if it misses one, run `brew bump-formula-pr --version=X.Y.Z nless`.

The crate holds only the files listed under `include` in `Cargo.toml`. A file the program embeds from outside `src/` and `assets/` has to be added there. The workflow logs in to crates.io as a [trusted publisher](https://crates.io/docs/trusted-publishing), set in the crate's settings there for `release.yml` and the `release-pipeline` environment.

A pre-release is written `2.0.0-rc.1` in `Cargo.toml`, and is `2.0.0rc1` on PyPI and as a tag.

## The Python version
nless was a Python app up to 1.18.0. That code is on the `python-1.x` branch.

## Website

`website/` is the page for nless.dev: plain HTML, CSS and JavaScript with no build step, except for its terminal, which is this program compiled to WebAssembly from `src/` and `web/`. The `.wasm` file is not in git.

```bash
rustup target add wasm32-wasip1
scripts/build-web.sh
python3 -m http.server --bind 127.0.0.1 -d website
```

`web/Cargo.toml` lists the dependencies again and has to carry the same version as `Cargo.toml`; the script and CI stop when they differ.

The **Website** workflow deploys it to Vercel. A release runs it after publishing, so the terminal has the released version. For a change to the page alone, run it by hand: from `main` it deploys to production, from another branch to a preview address. It needs the repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`; `vercel link` in `website/` writes the two ids to `website/.vercel/project.json`.
