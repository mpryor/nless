---
title: "Install nless with Homebrew or Cargo"
description: "Install nless, a terminal pager for CSV, JSON and logs, on Linux or macOS, with Homebrew, Cargo and other ways."
---

# Install

nless is one program with no dependencies, for Linux and macOS on x86-64 and ARM. To try it without installing, open [nless.dev](https://nless.dev/), where it runs in the page.

=== "brew"

    ```bash
    brew install nless
    ```

=== "cargo"

    ```bash
    cargo install nless
    ```

    This compiles nless, so it needs a current [Rust toolchain](https://rustup.rs/).

=== "source"

    ```bash
    git clone https://github.com/mpryor/nless
    cargo install --locked --path nless
    ```

=== "pipx"

    ```bash
    pipx install nothing-less
    ```

    The `nothing-less` package on PyPI is from when nless was a Python app. It installs the same program as the others, and is supported temporarily while people migrate to Homebrew or cargo.

Check that it works:

```bash
nless --version
```

Each of these also installs `nless-mcp`, the program an [AI agent](agents.md) uses to talk to nless. It does nothing until you set it up.

There is no Windows build. nless runs in WSL, where copying a cell goes to the Windows clipboard.

## Upgrade

| Installed with | Command |
|----------------|---------|
| brew | `brew upgrade nless` |
| cargo | `cargo install nless` |
| pipx | `pipx upgrade nothing-less` |

Homebrew can be a few days behind a release. After an upgrade nless shows what is new the first time it opens. The [changelog](changelog.md) has every version.

## Uninstall

| Installed with | Command |
|----------------|---------|
| brew | `brew uninstall nless` |
| cargo | `cargo uninstall nless` |
| pipx | `pipx uninstall nothing-less` |

Your settings stay in `~/.config/nless`. Delete that folder to remove them.

## What nless writes and sends

- **Settings, saved sessions and what you typed in prompts** are kept in `~/.config/nless`. [Configuration](configuration.md) lists the files.
- **With `--listen`**, a socket for agents is open while nless runs, in `$XDG_RUNTIME_DIR` or the temporary folder. Only your user can reach it.
- **Once a day at most**, the app asks crates.io which version is the newest, with `curl`. Nothing about you or your data is in the request. `--no-tui` never does this, and there is no setting to turn it off.
