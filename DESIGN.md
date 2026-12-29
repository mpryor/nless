---
name: nless website
description: One dark screen where raw text becomes ruled columns
colors:
  paper: "#181b1d"
  ink: "oklch(96% 0.008 150)"
  muted: "oklch(76% 0.012 200)"
  rule: "color-mix(in oklab, oklch(96% 0.008 150) 24%, #181b1d)"
  rule-strong: "color-mix(in oklab, oklch(96% 0.008 150) 34%, #181b1d)"
  mark: "#0bea1b"
  accent: "oklch(82% 0.135 78)"
  accent-2: "oklch(87% 0.12 82)"
  accent-ink: "oklch(19% 0.03 70)"
  focus: "oklch(97% 0 0)"
  ground: "oklch(16.5% 0.006 240)"
  ground-2: "oklch(26% 0.008 240)"
  ground-3: "oklch(30% 0.01 240)"
  on-ground: "oklch(96% 0.008 150)"
  on-ground-2: "oklch(83% 0.012 180)"
  on-ground-muted: "oklch(70% 0.012 200)"
  ground-rule: "oklch(38% 0.01 240)"
  ground-signal: "oklch(80% 0.115 150)"
typography:
  display:
    fontFamily: "Anek Latin, Arial Narrow, ui-sans-serif, sans-serif"
    fontSize: "clamp(2.5rem, 4svh + 1.5rem, 4rem)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.026em"
    fontVariation: "'wdth' 82"
  headline:
    fontFamily: "Anek Latin, Arial Narrow, ui-sans-serif, sans-serif"
    fontSize: "2.441rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.022em"
    fontVariation: "'wdth' 75"
  label:
    fontFamily: "Anek Latin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    fontVariation: "'wdth' 75"
  lead:
    fontFamily: "Anek Latin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.125rem, 0.35vw + 1rem, 1.375rem)"
    fontWeight: 400
    lineHeight: 1.3
  body:
    fontFamily: "Anek Latin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
  code:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "0.86em"
    fontWeight: 400
rounded:
  none: "0px"
spacing:
  2xs: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "40px"
components:
  button-copy:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.none}"
    padding: "0.1em 16px 0"
    height: "48px"
  button-copy-hover:
    backgroundColor: "{colors.accent-2}"
    textColor: "{colors.accent-ink}"
  button-copy-second:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.accent}"
    rounded: "{rounded.none}"
    height: "48px"
  terminal-panel:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.on-ground}"
    typography: "{typography.code}"
    rounded: "{rounded.none}"
    padding: "16px"
---

# Design System: nless website

**Scope: this file describes the marketing website in `website/` only. It does not govern the terminal app's themes. The documentation in `docs/` uses the same colors, typefaces and square corners, laid out for reading: its tokens and rules are in `docs/stylesheets/extra.css`.**

The token source is `website/tokens.css`; component rules are in `website/site.css`, and resets and the container are in `website/base.css`.

## Overview

**Creative North Star: "One Screen"**

Everything a visitor needs is on one screen, without scrolling: what nless is, a terminal to try it in, how to install it, what it reads and where to read more. A log arrives as a run of text and leaves as ruled columns; rules separate the rest.

Charcoal and amber. Green belongs to the logo and, softer, to the terminal, where it is the color a prompt is expected to be.

## Colors

- **Charcoal** (`paper`, `#181b1d`): the page.
- **Amber** (`accent`): what the page asks for or says: the button that starts the demo, a phone's Install button, the demo's caption, the cursor, the star, the drawings of the facts, and the border of the terminal while it has the keyboard.
- **Lifted Amber** (`accent-2`): hover on a solid button.
- **Near-black** (`accent-ink`): text on amber.
- **Logo Green** (`mark`, `#0bea1b`): the mark, and nothing else.
- **Terminal Green** (`ground-signal`): the prompt and commands in the terminal and the accents of the nless theme.
- **Off-white** (`ink`, `on-ground`): text.
- **Greys** (`muted`, `on-ground-2`, `on-ground-muted`): secondary text.
- **Terminal Black** (`ground`): the panel, darker than the page. `ground-3` is its hover and the notices nless shows.
- **Hairlines** (`rule-strong`, `ground-rule`): the install box and a phone's last buttons, and the panel.
- **White** (`focus`): the focus outline only.

**The Solid Amber Rule.** Amber is a flat fill with dark text on it. It never glows or fades, and headings are not amber. Green never fills anything.

## Typography

Anek Latin at 82% width and bold for the headline, and for the labels of the facts; at normal width for everything else. JetBrains Mono, without ligatures, for what is typed or printed in a terminal. Both are self-hosted, with their OFL licences beside them.

The headline is "Wrangle any text into columns", on one line, with "any" slanted at the author's request. The face has no italic, so the slant is an 11 degree skew. With the sentence under it, it is as tall as the install box beside it.

## Layout

- **The container** follows the window's height as well as its width: `clamp(60rem, 170svh, 95rem)`. The page starts at the top of the window; on a large one the spare room is below.
- **Order:** the headline and its sentence on the left with the install box on the right, the terminal at the full width, then five facts as a ruled strip joined to the bottom of the terminal. At 60rem and below the install box goes under the headline, its two commands side by side, and the facts are five ruled rows, each sentence beside its label. The order is the same at every size: headline, install, demo, facts. Only a phone on its side has the demo before the commands, or its button would be below the first screen. A phone has two screens: the headline, the commands and the demo fill the first, the demo's still taking the room that is left, and the facts fill the second, as five ruled rows, with three buttons under them for where to go next. There the headline takes two lines, and the demo runs from edge to edge.
- **The terminal** takes the height that is left. Its columns and rows are counted from its size, and nless redraws when that changes.
- **Fit:** no scrolling from 360 by 640 up. At 320 by 568 the page scrolls 78px.

**The One Screen Rule.** Something new on the page replaces something. Longer explanations belong in the docs.

**The Real Program Rule.** What the terminal shows comes from nless running in the page. No nless screen is drawn by hand; the commands piped into it are simulated and the shell says they are made up. A command that is not simulated says so, and a narrow panel gets fewer columns, not smaller type.

## Elevation & Shapes

Flat: no shadows, gradients or blur. All corners are square. Rules are 1px.

## Components

- **Navigation:** mark and name on the left, four text links on the right, at least 44px tall. No footer.
- **Install box:** two commands in one ruled box, each at least 44px tall and a Copy button over its whole row, with a clipboard icon at its end. Before the command is a mark in its own colours, in a 36 by 24px box: Homebrew's mug (`img/homebrew.svg`, from brew.sh), and for Cargo Ferris, Rust's crab (`img/ferris.svg`, from rustacean.net, CC0, with the empty edges cut). Shown only when the browser can copy; says "Copied" or "Failed" for 1.8 seconds.
- **Stars:** the GitHub link carries the repository's star count. The page holds a count and asks api.github.com for today's on load, the only request that leaves the site. Phones drop the Compare link to make room.
- **Invitation:** nothing plays by itself. On load the terminal is a still, lines of the demo's log in columns over its full width, dimmed to 35%, with one large Amber button over it, "See how it works", and a quiet one under it, "Or try it out here". A click anywhere else on it plays too. On a phone the still is lit and short, with the buttons under it. nless itself (about 1 MB compressed) is fetched when the button is pointed at or pressed.
- **Demo:** once asked for, the terminal shows a log as it comes, a pipeline of grep, awk, sort and uniq that answers one question about it, and the log in nless, where it finds what is wrong: a count by path and status, only the errors, the rows behind the largest count, and those sorted by time, which shows a timeout; then a file, only to show that it opens at once and gets its columns; and ends with an agent, about two minutes in all, each step long enough to read, with someone talking you through it on an amber band above: full sentences in the body face, typed out, to the viewer ("Now keep only the errors."). What a caption says of the log must be true of the data it is made from. The log comes at 50,000 lines a second until that has been said, and then at 5,000, or it would fill a phone's memory. Not in the display face, which reads as a title, nor as a small label, which reads as a tab of the terminal. While a caption that announces a step is read, the terminal is dimmed to 35%; it lights up when the step begins, and the band sinks to a dark amber until the next caption, so that one of the two is lit at a time. At the end the caption grows over the terminal, says "Your turn", and shrinks into the cursor; any key or click ends that at once, and with reduced motion it does not play. The terminal is then a shell with six commands to try (three on a narrow panel) and the bar goes under it. A click, a key or "Skip to the shell" ends it.
- **Terminal:** `website/term/`. `nless.wasm` is the program itself, built by `scripts/build-web.sh`; `wasi.js` gives it files and a clock, `shell.js` is a small shell over made-up files, `system.js` a made-up machine (processes and connections that agree with each other), `cluster.js` a made-up Kubernetes cluster that reacts to `scale`, `delete` and `rollout`, `logs.js` the log lines, `jq.js` a small jq, `terminal.js` draws it and takes keys, mouse and touch. The nless theme is "nless.dev", in `shell.js`. Tab leaves an empty prompt, so the keyboard is never trapped.
- **Copying:** a double click copies the word (a pod name whole), in the shell and in nless; a triple click the line; dragging what was dragged over. A notice in black on Amber, bottom right, says what was copied. The middle button and a Paste button put it on the line.
- **Line keys:** `term/vi.js`, on by default and remembered; `set -o emacs` turns them off. In vi's command mode the cursor is `ground-warn` and the row under the screen says how to type again.
- **Full screen:** the last button of the row under the screen, and Alt+Enter. The terminal fills the window; it is not the browser's full screen, where Escape would leave it before nless or vi saw the key. On a phone, held either way, the demo and the shell are always full screen: the caption is at the top, and upright, Skip and Close are at the bottom near the thumb. Close and the browser's Back return to the same place on the page, with the still as it was.
- **The agent pane:** a question has the person icon and "You" on a `ground-3` block; an answer has the spark icon and "Agent" in Terminal Green, on the pane itself, with the requests it made in small code. Up to 60rem wide it shows one exchange at a time, "You" is only the icon, the agent is marked "(scripted)", and the requests go once the answer is there. In the demo at those widths it reads downwards: caption, conversation (from the first question on), then nless, which stays dimmed until the agent asks it for something. In the shell the pane is under nless, with its questions.
- **Without JavaScript** the panel shows a few lines of the log as text.
- **Facts:** made as the install box is: five ruled cells of one width, sharing the terminal's bottom border, each a label in the headline's face over a short grey sentence. Before the label is a line drawing, in amber, of what the fact says: cells in columns, a pulse, a stopwatch, the agent's own spark from the demo, and the j key; without them the cells look alike. The box and the strip are the page's only two ruled things, so they look alike. On a phone the strip is five rows that run from edge to edge, as the demo does, and share out the screen's height: a large drawing on the left, the label and its sentence beside it.
- **Next steps:** on a phone only, one row under the facts: Install (Amber, to the docs' install page), GitHub and Get started (outlined). Larger screens have the commands and the header's links in view.
- **Focus:** a 2px outline that appears at once: white on the page, the terminal shows it as an amber border.

`website/og.png` is a 1200 by 630 screenshot of the page with its navigation, install box, lead and facts hidden. Take it again when the headline or panel changes.

## Do's and Don'ts

- **Do** run `scripts/build-web.sh` after a release, so the page has the current nless.
- **Do** keep targets at least 44px tall.
- **Do** check the page at 1280 by 650 and 375 by 635 after any change to its text.
- **Don't** add a section below the screen.
- **Don't** add another accent color, a glow, a scanline or a fake terminal window.
- **Don't** round corners or add shadows.
- **Don't** set running text in JetBrains Mono, or in condensed Anek Latin.
