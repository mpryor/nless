---
name: nless website
description: One dark screen where raw text becomes green-marked columns
colors:
  paper: "#101719"
  ink: "oklch(96% 0.008 150)"
  muted: "oklch(76% 0.012 200)"
  rule: "color-mix(in oklab, oklch(96% 0.008 150) 24%, #101719)"
  rule-strong: "color-mix(in oklab, oklch(96% 0.008 150) 34%, #101719)"
  accent: "#0bea1b"
  accent-2: "oklch(88% 0.2 143)"
  accent-ink: "oklch(17% 0.02 160)"
  focus: "oklch(90% 0.17 100)"
  ground: "oklch(15.5% 0.008 215)"
  ground-2: "oklch(20% 0.01 215)"
  ground-3: "oklch(28% 0.014 215)"
  on-ground: "oklch(96% 0.008 150)"
  on-ground-2: "oklch(83% 0.012 180)"
  on-ground-muted: "oklch(70% 0.012 200)"
  ground-rule: "oklch(36% 0.014 215)"
  ground-signal: "#0bea1b"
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

Black and the logo's green. The page is a black of the same hue as the logo's charcoal.

## Colors

- **Black** (`paper`, `#101719`): the page.
- **Logo Green** (`accent`, `ground-signal`, `#0bea1b`): the mark, the first Copy button (the page's one solid button), the text of the second, the demo's caption, the prompt and commands in the terminal, and its border while it has the keyboard.
- **Lifted Green** (`accent-2`): hover on the solid Copy button.
- **Near-black** (`accent-ink`): text on green.
- **Off-white** (`ink`, `on-ground`): text.
- **Greys** (`muted`, `on-ground-2`, `on-ground-muted`): secondary text.
- **Terminal Black** (`ground`): the panel, darker than the page. `ground-3` is its hover and the notices nless shows.
- **Hairlines** (`rule-strong`, `ground-rule`): the install box and the facts, and the panel.
- **Yellow** (`focus`): the focus outline only.

**The Solid Green Rule.** Green is a flat fill or the color of a typed command. It never glows, fades or tints a background, and headings are not green.

## Typography

Anek Latin at 82% width and bold for the headline only; at normal width for everything else. JetBrains Mono, without ligatures, for what is typed or printed in a terminal. Both are self-hosted, with their OFL licences beside them.

The headline is "Wrangle any text into columns", on one line, with "any" slanted at the author's request. The face has no italic, so the slant is an 11 degree skew. With the sentence under it, it is as tall as the install box beside it.

## Layout

- **The container** follows the window's height as well as its width: `clamp(60rem, 170svh, 95rem)`. The page starts at the top of the window; on a large one the spare room is below.
- **Order:** the headline and its sentence on the left with the install box on the right, the terminal at the full width, then five facts as one row of columns. At 60rem and below the install box goes under the headline; at 40rem and below the facts are lines.
- **The terminal** takes the height that is left. Its columns and rows are counted from its size, and nless redraws when that changes.
- **Fit:** no scrolling from 360 by 640 up. At 320 by 568 the page scrolls 78px.

**The One Screen Rule.** Something new on the page replaces something. Longer explanations belong in the docs.

**The Real Program Rule.** What the terminal shows comes from nless running in the page. No nless screen is drawn by hand; the commands piped into it are simulated and the shell says they are made up. A command that is not simulated says so, and a narrow panel gets fewer columns, not smaller type.

## Elevation & Shapes

Flat: no shadows, gradients or blur. All corners are square. Rules are 1px.

## Components

- **Navigation:** mark and name on the left, four text links on the right, at least 44px tall. No footer.
- **Install box:** two commands in one ruled box, each with a Copy button at its end, at least 44px tall. The first button is solid green, the second green text. Shown only when the browser can copy; says "Copied" or "Failed" for 1.8 seconds.
- **Stars:** the GitHub link carries the repository's star count. The page holds a count and asks api.github.com for today's on load, the only request that leaves the site. Phones drop the Compare link to make room.
- **Demo:** on load the terminal shows a log and a file as they are without nless, then opens each in nless, and ends with an agent, about 100 seconds in all, each step long enough to read, with someone talking you through it on a green band above: full sentences in the body face, typed out, to the viewer ("Let's keep only the server errors."). Not in the display face, which reads as a title, nor as a small label, which reads as a tab of the terminal. While a caption that announces a step is read, the terminal is dimmed to 35%; it lights up when the step begins, and the band sinks to a dark green until the next caption, so that one of the two is lit at a time. At the end the caption grows over the terminal, says "Your turn", and shrinks into the cursor; any key or click ends that at once, and with reduced motion it does not play. The terminal is then a shell with six commands to try (three on a narrow panel) and the bar goes under it. A click, a key or "Skip to the shell" ends it. With reduced motion or data saving on, the page starts at the shell.
- **Terminal:** `website/term/`. `nless.wasm` is the program itself, built by `scripts/build-web.sh`; `wasi.js` gives it files and a clock, `shell.js` is a small shell over made-up files, `system.js` a made-up machine (processes and connections that agree with each other), `cluster.js` a made-up Kubernetes cluster that reacts to `scale`, `delete` and `rollout`, `logs.js` the log lines, `jq.js` a small jq, `terminal.js` draws it and takes keys, mouse and touch. The nless theme is "nless.dev", in `shell.js`. Tab leaves an empty prompt, so the keyboard is never trapped.
- **Copying:** a double click copies the word (a pod name whole), in the shell and in nless; a triple click the line; dragging what was dragged over. A notice in black on Logo Green, bottom right, says what was copied. The middle button and a Paste button put it on the line.
- **Line keys:** `term/vi.js`, on by default and remembered; `set -o emacs` turns them off. In vi's command mode the cursor is `ground-warn` and the row under the screen says how to type again.
- **Full screen:** the last button of the row under the screen, and Alt+Enter. The terminal fills the window; it is not the browser's full screen, where Escape would leave it before nless or vi saw the key.
- **The agent pane:** a question has the person icon and "You" on a `ground-3` block; an answer has the spark icon and "Agent" in green, on the pane itself, with the requests it made in small code. On a phone the icons stand alone, and the requests go once the answer is there, so that the question stays in view.
- **Without JavaScript** the panel shows a few lines of the log as text.
- **Facts:** a bold label over a few words, with a hairline before each column.
- **Focus:** a 2px outline that appears at once: yellow on the page, the terminal shows it as a green border.

`website/og.png` is a 1200 by 630 screenshot of the page with its navigation, install box, lead and facts hidden. Take it again when the headline or panel changes.

## Do's and Don'ts

- **Do** run `scripts/build-web.sh` after a release, so the page has the current nless.
- **Do** keep targets at least 44px tall.
- **Do** check the page at 1280 by 650 and 375 by 635 after any change to its text.
- **Don't** add a section below the screen.
- **Don't** add another accent color, a glow, a scanline or a fake terminal window.
- **Don't** round corners or add shadows.
- **Don't** set running text in JetBrains Mono, or in condensed Anek Latin.
