# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Marketing site: delegated, static HTML/CSS with a little plain JavaScript in `website/`, no build step except the nless WebAssembly (`scripts/build-web.sh`), hosted on its own domain at nless.dev. The documentation stays on MkDocs at https://mpryor.github.io/nless/.

## Users
People who work in a terminal and need to explore tabular data there: server logs, `kubectl` output, CSV exports, CI output, API responses. Often the data is still arriving. (Inferred from the README.)

## Product Purpose
nless is a terminal pager for tabular data. Pipe in text and it infers the columns, so the user can filter, sort, group and reshape it with keys, without configuring anything.

## Positioning
Wrangle any text into columns (lead claim, worded by the author). Behind it: views stay live as lines arrive, and `=` recounts a view from its source lines and shows where every line went.

## Operating Context
Used beside less, grep, awk, kubectl, stern and jq. Compared with lnav, VisiData, csvlens and Toolong; see `docs/comparisons.md`.

## Capabilities and Constraints
- Linux and macOS, x86-64 and ARM. No Windows build.
- Install: `brew install nless`, `cargo install nless`. `pipx install nothing-less` is temporary.
- Agent control is experimental.
- MIT licensed, written in Rust.

## Brand Commitments
The name is lowercase: nless. The n< mark is kept; its color is free (confirmed by the author).

## Evidence on Hand
- The program itself, `target/release/nless`, for real captures. Sample data in `example_data/`.
- Measurements in `docs/rust-rewrite.md` (million-row CSV, version 2.0.2).
- No testimonials, user counts or customer logos. Do not invent any.

## Product Principles
1. Show real output of the program, never a mock.
2. Every number on a page can be traced to the docs.
3. Say when another tool is the better choice.
