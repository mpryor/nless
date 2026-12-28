// The terminal in the page: plays a short demo in the real nless, then is a shell.
import { Files } from './wasi.js';
import { questions } from './agent.js';
import { load, run } from './nless.js';
import { HELP, IDEAS, RATE, ROWS, command, complete, fill, isStream, needsLarge, parse, prepare } from './shell.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const BOLD = 1, DIM = 2, ITALIC = 4, UNDER = 8, REVERSE = 64;
const SHIFT = 1, CTRL = 2, ALT = 4;

const DEMO = [
  { type: 'kubectl logs -f pod1234 | nless', say: 'Pipe a log into nless' },
  { hold: 2800, say: `${RATE.toLocaleString('en')} lines a second, each field in a column` },
  { key: 'l', hold: 350 }, { key: 'l', hold: 900, say: 'Move to the path column' },
  { key: 'U', hold: 4200, say: 'U counts the rows of each path, live' },
  { quit: true },
  { type: () => (narrow() ? 'nless access.log -c "path|status"' : 'nless access.log'), say: 'Open a file the same way' },
  { hold: 2000, say: `${ROWS.toLocaleString('en')} requests, and the format was recognized` },
  { keys: ':filter status ^5', say: 'Keep only the server errors' },
  { key: 'Enter', hold: 3000, say: 'The errors open in a tab of their own' },
  { quit: true },
  { type: 'kubectl get pods | nless --listen', say: 'Let an AI agent work beside you' },
  { hold: 1500, say: 'It sees the table that you see' },
  { ask: 0, hold: 3600, say: 'Its answer is a view, in a tab you can check' },
  { ask: 1, hold: 4000, say: 'And it can point at the row it means' },
];
// Colours nless takes from no theme: its background, its active tab, and its notices
const PALETTE = { '#121212': '', '#0178d4': 'var(--color-accent)', '#343f49': 'var(--color-ground-3)' };
const colour = (c) => PALETTE[c?.toLowerCase()] ?? c;
const narrow = () => innerWidth < 640;
const HINTS = [['s', 'sort'], ['f', 'filter'], ['U', 'count'], ['?', 'help'], ['q', 'close']];

export function terminal(root) {
  const files = new Files();
  fill(files);
  const screen = root.querySelector('[data-screen]'), foot = root.querySelector('[data-foot]');
  screen.textContent = '';
  foot.hidden = false;
  const log = el('div', 'sh'), tui = el('div', 'tui'), past = el('div', 'sh__past'), now = el('div', 'sh__now');
  past.setAttribute('role', 'log');
  tui.hidden = true;
  const typed = el('span', 'sh__typed'), caret = el('span', 'sh__caret', ' '), after = el('span', 'sh__typed');
  now.append(el('span', 'sh__ps', '$ '), typed, caret, after);
  log.append(past, now);
  const input = el('textarea', 'term__input');
  for (const [k, v] of Object.entries({ 'aria-label': 'Terminal. Type a command, for example: cat users.csv | nless', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', rows: 1 })) input.setAttribute(k, v);
  screen.append(log, tui, input);

  // ---- the agent of --listen, in a pane of its own
  const pane = el('aside', 'agent'), talk = el('div', 'agent__log'), asks = el('div', 'agent__asks');
  pane.hidden = true;
  pane.setAttribute('aria-label', 'An agent');
  talk.setAttribute('role', 'log');
  const NOTE = 'Scripted questions, real requests to nless';
  pane.append(talk, asks, el('p', 'agent__note', NOTE));
  foot.before(pane);

  let app, asking = false, playing = false, stream, line = '', at = 0, turn = 0;
  const history = [];
  let back = 0, kept = '';

  // ---- the shell's text
  const down = () => { log.scrollTop = log.scrollHeight; };
  const show = () => {
    typed.textContent = line.slice(0, at); caret.textContent = line[at] ?? ' '; after.textContent = line.slice(at + 1);
    now.hidden = !!stream; down();
  };
  const print = (text, cls) => {
    if (!text) return;
    past.append(el('div', cls, text.replace(/\x1b\[[0-9;]*m/g, '').replace(/\n$/, '') || ' '));
    while (past.childElementCount > 300) past.firstChild.remove();
    down();
  };
  const set = (text, where = text.length) => { line = text; at = where; show(); };
  const ideas = () => {
    const list = el('div', 'sh__ideas');
    for (const [cmd, what] of IDEAS) {
      const b = el('button');
      b.type = 'button';
      b.append(el('code', '', cmd), el('span', '', what));
      b.addEventListener('click', (e) => { if (app || stream) return; if (e.pointerType !== 'touch') input.focus({ preventScroll: true }); set(cmd); submit(); });
      list.append(b);
    }
    past.append(list); down();
  };
  const help = () => {
    print(HELP);
    ideas();
  };

  // ---- nless on the screen
  let cell = [8, 16], size = [80, 24], drawn = [];
  const measure = () => {
    const probe = el('span', 'tui__probe', '0'.repeat(50));
    screen.append(probe);
    const box = probe.getBoundingClientRect(), pad = getComputedStyle(screen);
    probe.remove();
    cell = [box.width / 50, parseFloat(getComputedStyle(screen).lineHeight)];
    size = [Math.max(24, Math.floor((screen.clientWidth - 2 * parseFloat(pad.paddingLeft)) / cell[0])), Math.max(8, Math.floor((screen.clientHeight - 2 * parseFloat(pad.paddingTop)) / cell[1]))];
  };
  const draw = (rows) => {
    while (tui.childElementCount > rows.length) tui.lastChild.remove();
    rows.forEach((row, y) => {
      const key = JSON.stringify(row);
      if (drawn[y] === key && tui.children[y]) return;
      drawn[y] = key;
      const holder = tui.children[y] ?? tui.appendChild(el('div', 'tui__row'));
      holder.replaceChildren(...row.map(([text, front, behind, mods, width]) => {
        const fg = colour(front), bg = colour(behind);
        const s = el('span', '', text);
        s.style.width = `${width * cell[0]}px`;
        const [f, b] = mods & REVERSE ? [bg || 'var(--color-ground)', fg || 'currentColor'] : [fg, bg];
        if (f) s.style.color = f;
        if (b) s.style.background = b;
        if (mods & BOLD) s.style.fontWeight = 700;
        if (mods & DIM) s.style.opacity = 0.65;
        if (mods & ITALIC) s.style.fontStyle = 'italic';
        if (mods & UNDER) s.style.textDecoration = 'underline';
        return s;
      }));
    });
    drawn.length = rows.length;
  };
  const step = () => {
    if (!app) return;
    const r = app.turn();
    if (r.rows) draw(r.rows);
    if (r.quit) close(r.err);
  };
  const close = (err) => {
    app = undefined; asking = false; pane.hidden = true; tui.hidden = true; log.hidden = false; drawn = []; tui.textContent = '';
    print(err, 'sh__err'); show(); chrome();
  };
  let last = 0;
  const loop = (t) => {
    if (!app) return;
    if (t - last > 30) { last = t; step(); }
    requestAnimationFrame(loop);
  };
  new ResizeObserver(() => {
    measure();
    if (app) { app.resize(...size); drawn = []; step(); } else down();
  }).observe(screen);

  const tell = (text, cls) => { const e = el('div', cls, text); talk.append(e); talk.scrollTop = talk.scrollHeight; return e; };
  /** Open the pane. The questions wait for the columns, which wait for the first lines. */
  async function meet() {
    const mine = app;
    talk.textContent = ''; asks.textContent = ''; tell(NOTE, 'agent__first'); pane.hidden = false;
    measure(); app.resize(...size); drawn = []; step();
    let list;
    for (let i = 0; i < 100 && app === mine && !list; i++) {
      await wait(60);
      try { list = questions(mine.agent('get_view', { group: 0, tab: 0, accounting: false }).columns.map((c) => c.name)); } catch { /* still loading */ }
    }
    if (app !== mine || !list) return;
    asks.replaceChildren(...list.map((q) => {
      const b = el('button', '', q[0]);
      b.type = 'button';
      b.addEventListener('click', (e) => { if (playing) return; if (e.pointerType !== 'touch') input.focus({ preventScroll: true }); question(q); });
      return b;
    }));
    mine.questions = list;
    // on a phone the terminal has grown past the end of the screen
    if (!playing && narrow()) root.scrollIntoView({ block: 'end', behavior: still() ? 'auto' : 'smooth' });
  }
  async function question([text, answer], slowly) {
    if (asking || !app) return;
    const mine = app, on = () => { if (app !== mine) throw new Error('gone'); };
    asking = true; pane.dataset.busy = '';
    try {
      const line = tell('', 'agent__q');
      if (slowly) for (const c of text) { line.textContent += c; await wait(32); on(); } else line.textContent = text;
      const said = await answer(async (method, params) => {
        const what = params?.spec?.name;
        tell(`${method}${what ? ` "${what}"` : ''}`, 'agent__call');
        // painted before nless is asked, as a recount of a million lines takes seconds
        await wait(slowly ? 600 : 250); on();
        const r = mine.agent(method, params);
        step(); on();
        return r;
      });
      await wait(slowly ? 500 : 150); on();
      tell(said);
    } catch (e) { if (app === mine) tell(e.message, 'agent__err'); }
    if (app === mine) { asking = false; delete pane.dataset.busy; }
  }

  // ---- running a line
  const NL = 10;
  // the end of what may be a very large output, and how many lines were before it
  const print1 = (data) => {
    const out = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    let from = out.length - 1, n = 0, before = 0;
    while (from > 0 && !(out[from - 1] === NL && ++n === 400)) from--;
    for (let i = out.indexOf(NL); i >= 0 && i < from; i = out.indexOf(NL, i + 1)) before++;
    print((before ? `(${before.toLocaleString('en')} lines before these)\n` : '') + new TextDecoder().decode(out.subarray(Math.max(0, from))));
  };
  async function execute(text) {
    const mine = ++turn;
    const stages = parse(text, files);
    if (!stages[0].length) return;
    if (stages.length === 1 && stages[0][0] === 'clear') { past.textContent = ''; return; }
    if (stages.length === 1 && stages[0][0] === 'help') { help(); return; }
    if (needsLarge(stages)) { const slow = setTimeout(() => print(`making ${ROWS.toLocaleString('en')} lines (once)`, 'sh__quiet'), 250); await prepare(files); clearTimeout(slow); if (mine !== turn) return; }
    let out;
    for (let i = 0; i < stages.length; i++) {
      const [name, ...args] = stages[i], tty = i === stages.length - 1;
      if (name !== 'nless') { out = command(stages[i], out, files); continue; }
      if (out === undefined && !args.length) { print('usage: nless [file], or pipe something in: cat users.csv | nless', 'sh__err'); return; }
      measure();
      const slow = setTimeout(() => print('loading nless (about 1 MB, once)', 'sh__quiet'), 250);
      let r;
      try { r = await run({ args, files, cols: size[0], rows: size[1], stdin: out, stdinName: out === undefined ? undefined : text.slice(0, stages.pipes[i - 1]).trim(), ttyOut: tty }); } finally { clearTimeout(slow); }
      if (mine !== turn) return;
      if (r.code !== undefined) { print(r.err, 'sh__err'); if (r.code) return; out = r.out; continue; }
      app = r; log.hidden = true; tui.hidden = false; drawn = [];
      step(); chrome(); requestAnimationFrame(loop);
      const own = args.indexOf('--');
      if ((own < 0 ? args : args.slice(0, own)).includes('--listen')) meet();
      return;
    }
    if (isStream(out)) {
      const source = out;
      print1(source.next(20));
      // all of it is read, and as much is shown as an eye can take in
      let part = 0, held = '';
      stream = setInterval(() => { held += source.next(); if (++part % 5 || !held) return; print(held.split('\n').slice(-41).join('\n')); held = ''; while (past.childElementCount > 80) past.firstChild.remove(); }, 40);
      show(); chrome();
    } else print1(out ?? '');
  }
  const stop = () => { clearInterval(stream); stream = undefined; print('^C'); show(); chrome(); };
  let busy = false;
  async function submit() {
    const text = line;
    print(`$ ${text}`, 'sh__line');
    if (text.trim() && history.at(-1) !== text) history.push(text);
    back = 0; set('');
    busy = true; now.hidden = true;
    try { await execute(text); } catch (e) { print(e.message.includes('nless.wasm') || e instanceof TypeError ? 'nless could not be loaded. Check the connection and try again.' : e.message, 'sh__err'); }
    busy = false; show();
  }

  // ---- keys
  function shellKey(key, mods) {
    if (stream) { if (key === 'c' && mods & CTRL) stop(); return true; }
    if (busy) return true;
    if (mods & CTRL) {
      if (key === 'c') { print(`$ ${line}^C`, 'sh__line'); set(''); }
      else if (key === 'u') set(line.slice(at), 0);
      else if (key === 'k') set(line.slice(0, at));
      else if (key === 'a') set(line, 0);
      else if (key === 'e') set(line);
      else return false;
      return true;
    }
    if ([...key].length === 1 && !(mods & ALT)) { set(line.slice(0, at) + key + line.slice(at), at + key.length); return true; }
    switch (key) {
      case 'Enter': submit(); return true;
      case 'Backspace': if (at) set(line.slice(0, at - 1) + line.slice(at), at - 1); return true;
      case 'Delete': set(line.slice(0, at) + line.slice(at + 1), at); return true;
      case 'ArrowLeft': set(line, Math.max(0, at - 1)); return true;
      case 'ArrowRight': set(line, Math.min(line.length, at + 1)); return true;
      case 'Home': set(line, 0); return true;
      case 'End': set(line); return true;
      case 'ArrowUp': if (back < history.length) { if (!back) kept = line; back++; set(history.at(-back)); } return true;
      case 'ArrowDown': if (back) { back--; set(back ? history.at(-back) : kept); } return true;
      case 'Tab': {
        if (!line || mods & SHIFT) return false;
        const c = complete(line, files);
        if (c.hits && c.line === line) { print(`$ ${line}`, 'sh__line'); print(c.hits.join('  ')); }
        if (c.line) set(c.line);
        return true;
      }
      default: return false;
    }
  }
  function press(key, mods = 0) {
    lift();
    if (!app) return shellKey(key, mods);
    if (key === 'Tab' && !app.typing()) return false;
    const took = app.key(key, mods);
    if (took) step();
    return took;
  }
  const browsers = (e) => e.metaKey || e.key === 'F5' || e.key === 'F11' || e.key === 'F12' || (e.ctrlKey && (e.shiftKey || !/^[a-z]$/.test(e.key) || 'rtnwvlp'.includes(e.key) || (e.key === 'c' && String(getSelection()))));
  const onKey = (e) => {
    if (e.isComposing || e.keyCode === 229 || browsers(e)) return;
    if (playing) { if (['Tab', 'Shift', 'Control', 'Alt'].includes(e.key)) return; e.preventDefault(); skip(); return; }
    const alone = [...e.key].length === 1;
    const mods = (e.shiftKey && !alone ? SHIFT : 0) | (e.ctrlKey ? CTRL : 0) | (e.altKey ? ALT : 0);
    if (press(e.key, mods)) e.preventDefault();
  };
  // Phone keyboards report what they typed, not keys. One blank stays in the field, so that there is something to delete.
  const rest = () => { input.value = ' '; input.setSelectionRange(1, 1); };
  input.addEventListener('keydown', onKey);
  input.addEventListener('input', (e) => {
    if (e.isComposing) return;
    const text = input.value.replace(/^ /, '');
    if (playing) skip();
    else if (e.inputType?.startsWith('delete')) press('Backspace');
    else for (const c of text) press(c === '\n' ? 'Enter' : c);
    rest();
  });
  input.addEventListener('compositionend', () => { const text = input.value.replace(/^ /, ''); for (const c of text) press(c); rest(); });
  input.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text');
    if (app) { app.paste(text); step(); } else if (!busy && !stream && !playing) { const one = text.replace(/\s*\n\s*/g, ' ').trim(); set(line.slice(0, at) + one + line.slice(at), at + one.length); }
  });
  rest();
  // Typing with nothing in focus is meant for the terminal
  document.addEventListener('keydown', (e) => {
    if (document.activeElement !== document.body || e.defaultPrevented || e.ctrlKey || e.altKey || browsers(e) || playing) return;
    if ([...e.key].length !== 1 || (e.key === ' ' && !app)) return;
    input.focus({ preventScroll: true }); onKey(e);
  });

  // ---- mouse and touch
  const where = (e) => { const b = tui.getBoundingClientRect(); return [Math.max(0, Math.min(size[0] - 1, Math.floor((e.clientX - b.left) / cell[0]))), Math.max(0, Math.min(size[1] - 1, Math.floor((e.clientY - b.top) / cell[1])))]; };
  let touch;
  tui.addEventListener('pointerdown', (e) => {
    if (playing || !app || e.button) return;
    e.preventDefault();
    if (e.pointerType === 'touch') { touch = { x: e.clientX, y: e.clientY, moved: false }; tui.setPointerCapture(e.pointerId); return; }
    input.focus({ preventScroll: true }); tui.setPointerCapture(e.pointerId); app.mouse(0, ...where(e)); step();
  });
  // A swipe to the side goes from column to column, as a phone has no arrow keys
  const across = (e) => {
    const n = Math.trunc((touch.x - e.clientX) / 48);
    if (!n || app.typing()) return;
    touch.moved = touch.side = true; touch.x -= n * 48;
    for (let i = 0; i < Math.abs(n); i++) press(n > 0 ? 'l' : 'h');
  };
  tui.addEventListener('pointermove', (e) => {
    if (playing || !app) return;
    if (touch) { if (touch.side || !touch.moved) across(e); if (touch.side) return; const n = Math.trunc((touch.y - e.clientY) / cell[1]); if (n) { touch.moved = true; touch.y -= n * cell[1]; for (let i = 0; i < Math.abs(n); i++) app.mouse(n > 0 ? 5 : 4, ...where(e)); step(); } return; }
    app.mouse(e.buttons & 1 ? 2 : 3, ...where(e));
  });
  tui.addEventListener('pointerup', (e) => {
    if (playing || !app) { touch = undefined; return; }
    if (touch && !touch.moved) { app.mouse(0, ...where(e)); step(); }
    const tap = touch; touch = undefined;
    if (app && (!tap || !tap.moved)) { app.mouse(1, ...where(e)); step(); }
    if (tap && app?.typing()) input.focus({ preventScroll: true });
  });
  tui.addEventListener('pointercancel', () => { touch = undefined; });
  screen.addEventListener('wheel', (e) => { if (!app || playing || e.ctrlKey) return; e.preventDefault(); app.mouse(e.deltaY > 0 ? 5 : 4, ...where(e)); }, { passive: false });
  screen.addEventListener('click', (e) => { if (playing) { skip(); return; } if (!app && !e.target.closest('button') && !String(getSelection())) input.focus({ preventScroll: true }); });

  // ---- the row under the screen
  const say = el('p', 'foot__say'), acts = el('div', 'foot__acts');
  say.setAttribute('aria-live', 'polite');
  foot.append(say, acts);
  const act = (label, fn, key) => {
    const b = el('button');
    b.type = 'button';
    if (key) b.append(el('kbd', '', key), ' ');
    b.append(label);
    b.addEventListener('click', fn);
    return b;
  };
  function chrome() {
    if (playing) { acts.replaceChildren(act(narrow() ? 'Skip' : 'Skip to the shell', skip)); return; }
    root.dataset.state = app ? 'nless' : 'shell';
    if (app) {
      say.textContent = '';
      acts.replaceChildren(...HINTS.map(([k, what]) => act(what, (e) => { if (!app) return; press(k); if (e.pointerType !== 'touch' || app?.typing()) input.focus({ preventScroll: true }); }, k)));
    } else if (stream) { say.textContent = ''; acts.replaceChildren(act('stop', stop, 'Ctrl+C')); } else { say.textContent = 'The real nless binary runs here as Wasm'; acts.replaceChildren(act(narrow() ? 'Replay' : 'Replay the demo', play)); }
  }

  // ---- the demo: the same program, with someone else at the keys
  let round = 0;

  // ---- the hand-over: the caption grows over the terminal, says whose turn it is, and shrinks into the cursor
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shown = (node) => node.offsetWidth > 0;
  const cover = el('div', 'turn'), words = el('p', 'turn__say', 'Your turn');
  cover.setAttribute('aria-hidden', 'true');
  cover.append(words);
  // a part of the terminal, as the clip that leaves only it
  const boxOf = (node) => {
    const a = root.getBoundingClientRect(), b = node.getBoundingClientRect(), edge = root.clientLeft;
    return `inset(${[b.top - a.top, a.right - b.right, a.bottom - b.bottom, b.left - a.left].map((n) => `${Math.max(0, n - edge)}px`).join(' ')})`;
  };
  let leads = 0;
  function lift() { leads++; cover.remove(); }
  async function lead(from, hold, covered) {
    if (still()) { covered?.(); return; }
    const mine = ++leads, on = () => mine === leads;
    const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)', OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
    root.append(cover);
    cover.animate([{ clipPath: from }, { clipPath: 'inset(0px 0px 0px 0px)' }], { duration: 520, easing: EASE, fill: 'both' });
    words.animate([{ opacity: 0, transform: 'translateY(35%)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 260, easing: OUT, fill: 'both' });
    await wait(540); if (!on()) return;
    covered?.();
    await wait(240 + hold); if (!on()) return;
    words.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'both' });
    cover.animate([{ clipPath: 'inset(0px 0px 0px 0px)' }, { clipPath: boxOf(caret) }], { duration: 620, easing: EASE, fill: 'both' });
    past.querySelectorAll('.sh__ideas button').forEach((b, i) => b.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 260 + i * 80, easing: OUT, fill: 'backwards' }));
    await wait(620); if (!on()) return;
    lift();
    const green = { background: 'var(--color-accent)' };
    caret.animate([green, { ...green, offset: 0.55 }, { background: 'transparent', offset: 0.55 }, { background: 'transparent' }], { duration: 900, iterations: 4 });
  }
  cover.addEventListener('click', () => { if (playing) skip(); else input.focus({ preventScroll: true }); });
  root.addEventListener('click', () => { if (!playing) lift(); }, true);
  const ready = () => { print('Your turn. This is nless itself, with made-up files, a machine and a cluster to look into. Try one, or type "help":', 'sh__say'); ideas(); show(); };
  function skip() {
    if (!playing) return;
    const from = boxOf(shown(say) ? say : foot), leading = cover.isConnected;
    round++; turn++; playing = false;
    if (app) close();
    clearInterval(stream); stream = undefined; busy = false;
    past.textContent = ''; history.length = 0; set('');
    ready(); chrome();
    if (!matchMedia('(pointer: coarse)').matches) input.focus({ preventScroll: true });
    if (leading) lift(); else lead(from, 350);
  }
  // each caption is wiped in from the left, so that a new one is seen
  const caption = (text) => {
    say.textContent = text;
    if (!still()) say.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }], { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  };
  async function play() {
    if (app || stream || busy || playing) return;
    lift();
    const mine = ++round, on = () => mine === round;
    playing = true; root.dataset.state = 'demo'; past.textContent = ''; set(''); chrome();
    try {
      prepare(files);
      await Promise.all([load(), wait(500)]);
      for (const s of DEMO) {
        if (!on()) return;
        if (s.say) caption(s.say);
        if (s.type) {
          for (const c of typeof s.type === 'function' ? s.type() : s.type) { set(line + c); await wait(38 + Math.random() * 45); if (!on()) return; }
          await wait(420); if (!on()) return;
          await submit(); if (!on()) return;
          if (!app) throw new Error('nless.wasm');
        }
        if (s.keys) for (const c of s.keys) { app.key(c); step(); await wait(75); if (!on()) return; }
        if (s.key) { app.key(s.key); step(); }
        if (s.ask !== undefined && app.questions) { await question(app.questions[s.ask], true); if (!on()) return; }
        if (s.quit) for (let i = 0; app && i < 5; i++) { app.key('q'); step(); await wait(260); if (!on()) return; }
        if (s.hold) await wait(s.hold);
      }
      if (!on()) return;
      await lead(boxOf(shown(say) ? say : foot), 700, () => { if (app) close(); playing = false; history.length = 0; past.textContent = ''; chrome(); ready(); });
      return;
    } catch { if (!on()) return; print('The demo could not be loaded. The shell still works, and nless will be tried again.', 'sh__err'); }
    if (!on()) return;
    playing = false; history.length = 0; ready(); chrome();
  }

  measure();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) { ready(); chrome(); } else play();
}
