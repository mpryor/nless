// The terminal in the page: a still until it is asked to play a short demo in the real nless, then a shell.
import { Files } from './wasi.js';
import { questions } from './agent.js';
import { settle } from './cluster.js';
import { podLog } from './data.js';
import { load, run } from './nless.js';
import { HELP, IDEAS, RATE, ROWS, command, complete, fill, isStream, needsLarge, parse, prepare } from './shell.js';
import { vi } from './vi.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const BOLD = 1, DIM = 2, ITALIC = 4, UNDER = 8, REVERSE = 64;
const SHIFT = 1, CTRL = 2, ALT = 4;

// `say` is typed out, as someone beside you would say it, and with `read` nothing moves until it is read; `hold` is time to look at the result;
// `raw` is a command without nless, for what it is like before; `wide` is a step a phone has no need of, as it shows fewer columns
const DEMO = [
  { type: 'kubectl logs -f pod1234', raw: true, hold: 3200, say: 'Let’s say you have a log.', read: true },
  { stop: true, hold: 300 },
  { say: 'But what if you want to analyze it?', read: true, hold: 500 },
  { type: `kubectl logs pod1234 | grep error | awk -F'"' '{print $12}' | sort | uniq -c | sort -rn`, raw: true, quick: true, hold: 4200, say: 'You could combine grep, awk, sort and uniq.', read: true },
  { type: () => (narrow() ? 'kubectl logs -f pod1234 | nless -c "path|status|level|ms"' : 'kubectl logs -f pod1234 | nless'), say: 'Or you could just use nless.', read: true },
  { hold: 4800, say: () => {
    const all = `nless turns ${RATE.toLocaleString('en')} logs a second into a table`, able = 'can be sorted, filtered, searched, and more';
    return tight() ? [`${all}.`, `It ${able}.`] : [`${all} that ${able}.`];
  } },
  // most errors of this log are one thing (podLog in data.js): count, narrow it down, open the rows, and there it is.
  // At full speed it would fill a phone's memory before that is found.
  { ease: 5000, say: 'So what’s going wrong here? Press U to count each path.', read: true }, { key: 'l', hold: 450, wide: true }, { key: 'l', hold: 700, wide: true },
  { key: 'U', hold: 2600 },
  { say: 'Press it on status too, to count each pair.', read: true }, { key: 'l', hold: 450, wide: true }, { key: 'l', hold: 450, wide: true }, { key: 'l', hold: 700 },
  { key: 'U', hold: 3200 },
  { keys: ':filter level error', hold: 700, say: 'Now keep only the errors.', read: true },
  { key: 'Enter', hold: 1200 },
  { hold: 3400, say: 'Most of them are one thing: checkout, with a 504.' },
  { key: 'Enter', hold: 2600, say: 'Press Enter to see the requests behind that count.', read: true },
  { say: 'And sort them by how long they took.', read: true }, { key: 'l', hold: 450 }, { key: 'l', hold: 700 },
  { key: 's', hold: 1200 },
  { hold: 5200, say: 'Even the fastest took five seconds. It’s a timeout.' },
  { quit: true },
  { type: 'tail access.log', raw: true, hold: 2400, say: 'Files work too. Here’s the end of an access log.', read: true },
  { type: () => (narrow() ? 'nless access.log -c "path|status"' : 'nless access.log'), say: 'Now open all of it in nless.', read: true },
  { hold: 4200, say: () => {
    const all = `${ROWS.toLocaleString('en')} requests.`;
    return tight() ? [all, 'nless inferred the format and made columns, again.'] : [`${all} nless inferred the format and turned them into columns, again.`];
  } },
  { quit: true },
  { type: 'kubectl get pods | nless --listen', settle: true, say: 'You can bring an AI agent along, too.', read: true },
  { hold: 3400, say: 'It sees the same table you do.' },
  { ask: 0, say: 'Ask it what’s broken.', read: true },
  { hold: 5200, say: 'It answers with a view, so you can check it.' },
  { ask: 1, say: 'Now ask which pod restarts the most.', read: true },
  { hold: 5200, say: 'It even puts your cursor on the row.' },
];
// after the last letter of a caption, before the eye is sent to the terminal
const READ = 800;
// Colours nless takes from no theme: its background, its active tab, and its notices
const PALETTE = { '#121212': '', '#0178d4': 'var(--color-accent)', '#343f49': 'var(--color-ground-3)' };
const colour = (c) => PALETTE[c?.toLowerCase()] ?? c;
const narrow = () => innerWidth < 640;
// a phone, held either way
const phone = () => matchMedia('(max-width: 40rem), (max-width: 60rem) and (max-height: 30rem)').matches;
// Where a long caption takes more than the two lines its band has room for, and is said in two parts
const tight = () => innerWidth < 1000;
// An icon, drawn in the lines of those on the rest of the page
const icon = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); for (const [k, v] of Object.entries({ viewBox: '0 0 20 20', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'aria-hidden': 'true' })) s.setAttribute(k, v); s.append(...d.split('|').map((one) => { const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', one); return p; })); return s; };
const ICONS = { close: 'M4 4l12 12M16 4L4 16', play: 'M5.5 3.5v13l11-6.5z', you: 'M10 10a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2z|M3 17.5c0-3.3 3-5 7-5s7 1.7 7 5', agent: 'M8.5 3.5l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z|M15.5 12.5v5|M13 15h5', larger: 'M12 3h5v5M17 3l-5.5 5.5M8 17H3v-5M3 17l5.5-5.5', smaller: 'M17 8.5h-5.5V3M11.5 8.5L17 3M3 11.5h5.5V17M8.5 11.5L3 17' };
// What a double click takes: a name, a path, an address or a time, without the punctuation after it
const WORD = /[\p{L}\p{N}_./:@%+~#?&*-]/u;
const wordAt = (chars, i) => {
  if (!WORD.test(chars[i] ?? ' ')) return undefined;
  let from = i, to = i + 1;
  while (from && WORD.test(chars[from - 1])) from--;
  while (to < chars.length && WORD.test(chars[to])) to++;
  while (to > i + 1 && /[.:?&]/.test(chars[to - 1])) to--;
  return [from, to];
};
const HINTS = [['s', 'sort'], ['f', 'filter'], ['U', 'count'], ['?', 'help'], ['q', 'close']];

export function terminal(root) {
  const files = new Files();
  fill(files);
  const screen = root.querySelector('[data-screen]'), foot = root.querySelector('[data-foot]');
  // the table that is in the page without scripts: seen, dimmed and at its full size, until the demo or the shell is asked for
  const sample = screen.querySelector('pre');
  const log = el('div', 'sh'), tui = el('div', 'tui'), past = el('div', 'sh__past'), now = el('div', 'sh__now');
  past.setAttribute('role', 'log');
  tui.hidden = true;
  const typed = el('span', 'sh__typed'), caret = el('span', 'sh__caret', ' '), after = el('span', 'sh__typed');
  const ps = el('span', 'sh__ps', '$ ');
  now.append(ps, typed, caret, after);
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

  let app, asking = false, playing = false, stream, feed, line = '', at = 0, turn = 0;
  const history = [];
  let back = 0, kept = '';
  // the keys of the line: vi's, or with `set -o emacs` those of most shells
  const lineKeys = vi();
  let viKeys = true;
  try { viKeys = localStorage.getItem('nless-line-keys') !== 'emacs'; } catch { /* not kept, then */ }

  // ---- the shell's text
  let told = false;
  const down = () => { log.scrollTop = log.scrollHeight; };
  const show = () => {
    const looking = lineKeys.pattern;
    ps.textContent = looking === undefined ? '$ ' : '/';
    typed.textContent = looking ?? line.slice(0, at); caret.textContent = (looking === undefined && line[at]) || ' '; after.textContent = looking === undefined ? line.slice(at + 1) : '';
    if (now.classList.toggle('sh__now--normal', lineKeys.normal) !== told) { told = lineKeys.normal; if (!playing) chrome(); }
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

  const tell = (text, cls, into = talk) => { const e = el('div', cls, text); into.append(e); follow(); return e; };
  // the end of the talk, but never past the last question, so that a long answer is read from its start
  const follow = () => { const q = [...talk.querySelectorAll('.agent__msg--you')].at(-1); talk.scrollTop = q ? Math.min(talk.scrollHeight, q.offsetTop - talk.offsetTop - 8) : talk.scrollHeight; };
  /** A message of one of the two, which `tell` then writes in. */
  const message = (who, name) => {
    const m = el('div', `agent__msg agent__msg--${who}`), body = el('div', 'agent__body');
    m.append(icon(ICONS[who]), body);
    body.append(el('span', 'agent__who', name));
    talk.append(m);
    return body;
  };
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
    if (!playing && narrow() && !root.hasAttribute('data-full')) root.scrollIntoView({ block: 'end', behavior: still() ? 'auto' : 'smooth' });
  }
  async function question([text, answer], slowly) {
    if (asking || !app) return;
    const mine = app, on = () => { if (app !== mine) throw new Error('gone'); };
    asking = true; pane.dataset.busy = ''; root.toggleAttribute('data-ask', !!slowly);
    let reply;
    try {
      const line = tell('', 'agent__q', message('you', 'You'));
      if (slowly) for (const c of text) { line.textContent += c; await wait(45); on(); } else line.textContent = text;
      reply = message('agent', 'Agent');
      const said = await answer(async (method, params) => {
        const what = params?.spec?.name;
        tell(`${method}${what ? ` "${what}"` : ''}`, 'agent__call', reply);
        // painted before nless is asked, as a recount of a million lines takes seconds
        await wait(slowly ? 1100 : 250); on();
        root.removeAttribute('data-ask');
        const r = mine.agent(method, params);
        step(); on();
        return r;
      });
      await wait(slowly ? 900 : 150); on();
      tell(said, 'agent__said', reply);
    } catch (e) { if (app === mine) tell(e.message, 'agent__err', reply); }
    root.removeAttribute('data-ask');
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
  /** `set -o vi`, `set -o emacs`, and `set -o` for which it is. */
  function option([how, name, ...more]) {
    if (how !== '-o' && how !== '+o') { print('usage: set -o vi, or set -o emacs', 'sh__err'); return; }
    if (!name) { print(`emacs   ${viKeys ? 'off' : 'on'}\nvi      ${viKeys ? 'on' : 'off'}`); return; }
    if (more.length || !['vi', 'emacs'].includes(name)) { print(`set: ${[name, ...more].join(' ')}: this small shell has vi and emacs`, 'sh__err'); return; }
    viKeys = (name === 'vi') === (how === '-o');
    try { localStorage.setItem('nless-line-keys', viKeys ? 'vi' : 'emacs'); } catch { /* not kept, then */ }
  }
  async function execute(text) {
    const mine = ++turn;
    const stages = parse(text, files);
    if (!stages[0].length) return;
    if (stages.length === 1 && stages[0][0] === 'clear') { past.textContent = ''; return; }
    if (stages.length === 1 && stages[0][0] === 'help') { help(); return; }
    if (stages.length === 1 && stages[0][0] === 'set') { option(stages[0].slice(1)); return; }
    if (needsLarge(stages)) { const slow = setTimeout(() => print(`making ${ROWS.toLocaleString('en')} lines (once)`, 'sh__quiet'), 250); await prepare(files); clearTimeout(slow); if (mine !== turn) return; }
    let out;
    for (let i = 0; i < stages.length; i++) {
      const [name, ...args] = stages[i], tty = i === stages.length - 1;
      if (name !== 'nless') { out = command(stages[i], out, files); continue; }
      if (out === undefined && !args.length) { print('usage: nless [file], or pipe something in: cat users.csv | nless', 'sh__err'); return; }
      measure();
      const slow = setTimeout(() => print('loading nless (about 1 MB, once)', 'sh__quiet'), 250);
      let r;
      feed = out;
      try { r = await run({ args, files, cols: size[0], rows: size[1], stdin: out, stdinName: out === undefined ? undefined : text.slice(0, stages.pipes[i - 1]).trim(), ttyOut: tty, copied }); } finally { clearTimeout(slow); }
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
    back = 0; lineKeys.fresh(); set('');
    busy = true; now.hidden = true;
    try { await execute(text); } catch (e) { print(e.message.includes('nless.wasm') || e instanceof TypeError ? 'nless could not be loaded. Check the connection and try again.' : e.message, 'sh__err'); }
    busy = false; show();
  }

  // ---- keys
  /** Another line of the history: some lines back, the one at a number, or the next that has some text in it. */
  function recall({ history: by, entry, seek, newer }) {
    let to = entry ? history.length + 1 - entry : by === undefined ? undefined : Math.max(0, Math.min(history.length, back + by));
    if (seek) { to = back; do to += newer ? -1 : 1; while (to > 0 && to <= history.length && !history.at(-to).includes(seek)); }
    if (to === undefined || to === back || to < 0 || to > history.length || (seek && !to)) return false;
    if (!back) kept = line;
    back = to;
    const text = back ? history.at(-back) : kept;
    set(text, lineKeys.normal ? 0 : text.length);
    return true;
  }
  function shellKey(key, mods) {
    if (stream) { if (key === 'c' && mods & CTRL) stop(); return true; }
    if (busy) return true;
    if (mods & CTRL) {
      if (key === 'c') { print(`$ ${line}^C`, 'sh__line'); lineKeys.fresh(); back = 0; set(''); }
      else if (key === '[' && viKeys) return shellKey('Escape', 0);
      else if (key === 'u') set(line.slice(at), 0);
      else if (key === 'k') set(line.slice(0, at));
      else if (key === 'a') set(line, 0);
      else if (key === 'e') set(line);
      else return false;
      return true;
    }
    if (viKeys && !(mods & ALT)) {
      const did = lineKeys.key(key, line, at);
      if (did) { if (did.line !== undefined) set(did.line, did.at); else if (!recall(did)) show(); return true; }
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
      case 'ArrowUp': recall({ history: 1 }); return true;
      case 'ArrowDown': recall({ history: -1 }); return true;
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
    lift(); globalThis.CSS?.highlights?.delete('copied');
    if (!app) return shellKey(key, mods);
    if (key === 'Tab' && !app.typing()) return false;
    const took = app.key(key, mods);
    if (took) step();
    return took;
  }
  const browsers = (e) => e.metaKey || (e.altKey && e.key === 'Enter') || (e.ctrlKey && e.key === '[' ? false : e.key === 'F5' || e.key === 'F11' || e.key === 'F12' || (e.ctrlKey && (e.shiftKey || !/^[a-z]$/.test(e.key) || 'rtnwvlp'.includes(e.key) || (e.key === 'c' && String(getSelection())))));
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
  const paste = (text) => {
    if (playing || !text) return;
    if (app) { app.paste(text); step(); } else if (!busy && !stream) { const one = text.replace(/\s*\n\s*/g, ' ').trim(), to = at + (lineKeys.normal && line ? 1 : 0); set(line.slice(0, to) + one + line.slice(to), to + one.length - (lineKeys.normal ? 1 : 0)); }
  };
  // (with nothing in focus it is meant for the terminal, as typing is)
  document.addEventListener('paste', (e) => {
    if (e.target !== input && document.activeElement !== document.body) return;
    e.preventDefault(); paste(e.clipboardData.getData('text')); input.focus({ preventScroll: true });
  });
  rest();
  // Typing with nothing in focus is meant for the terminal
  document.addEventListener('keydown', (e) => {
    if (document.activeElement !== document.body || e.defaultPrevented || e.ctrlKey || e.altKey || browsers(e) || playing) return;
    if ([...e.key].length !== 1 || (e.key === ' ' && !app)) return;
    input.focus({ preventScroll: true }); onKey(e);
  });

  // ---- copying
  const toast = el('p', 'copied');
  toast.setAttribute('role', 'status');
  root.append(toast);
  let clip = '';
  const notice = (text) => { toast.textContent = text; clearTimeout(toast.timer); toast.timer = setTimeout(() => { toast.textContent = ''; }, 2200); };
  /** Whether the clipboard took it. The middle button and Paste have it either way. */
  async function copy(text, quiet) {
    if (!text) return false;
    clip = text; if (!app && !playing) chrome();
    try { await navigator.clipboard.writeText(text); } catch { notice('The browser did not allow copying. Paste works in this terminal only'); return false; }
    const [first, ...more] = text.split('\n');
    if (!quiet) notice(`Copied ${first}${more.length ? `, and ${more.length} more ${more.length > 1 ? 'lines' : 'line'}` : ''}`);
    return true;
  }
  // clicks in quick succession on one spot: 2 is a word, 3 a line. The browser's own count goes by the settings of the system, but there is none for taps, nor in nless, where a press is not a click
  const clicks = { n: 0, t: 0, x: 0, y: 0 };
  const nth = (e) => {
    const near = e.timeStamp - clicks.t < 500 && Math.hypot(e.clientX - clicks.x, e.clientY - clicks.y) < (e.pointerType === 'touch' ? 24 : 6);
    Object.assign(clicks, { n: e.pointerType === 'touch' || !e.detail ? (near ? clicks.n + 1 : 1) : e.detail, t: e.timeStamp, x: e.clientX, y: e.clientY });
    return clicks.n;
  };
  /** In the shell: what was dragged over, the word of a double click, the line of a triple one. */
  function take(e) {
    const n = nth(e), chosen = getSelection();
    let range;
    if (n > 1) {
      const p = document.caretPositionFromPoint?.(e.clientX, e.clientY), r = p ? undefined : document.caretRangeFromPoint?.(e.clientX, e.clientY);
      const node = p?.offsetNode ?? r?.startContainer, i = p?.offset ?? r?.startOffset;
      if (node?.nodeType !== 3 || !past.contains(node)) return false;
      const text = node.data;
      let ends;
      // the offset is the nearest gap between two letters, so the letter may be the one before it
      if (n === 2) ends = wordAt(text, i) ?? (i ? wordAt(text, i - 1) : undefined);
      else {
        const from = text.lastIndexOf('\n', i - 1) + 1, end = text.indexOf('\n', i);
        ends = [from + (node.parentElement.matches('.sh__line') && text.startsWith('$ ') && !from ? 2 : 0), end < 0 ? text.length : end];
      }
      if (!ends || ends[0] >= ends[1]) return false;
      range = new Range(); range.setStart(node, ends[0]); range.setEnd(node, ends[1]);
    } else if (!chosen.isCollapsed && past.contains(chosen.anchorNode) && log.contains(chosen.focusNode)) range = chosen.getRangeAt(0).cloneRange();
    const text = range && (n > 1 ? String(range) : String(chosen));
    if (!text?.trim()) return false;
    copy(text).then((done) => { if (!done) { input.blur(); chosen.removeAllRanges(); chosen.addRange(range); } });
    // marked without being selected, so that the next key goes to the line
    if (globalThis.CSS?.highlights) CSS.highlights.set('copied', new Highlight(range));
    chosen.removeAllRanges();
    if (e.pointerType !== 'touch') input.focus({ preventScroll: true });
    return true;
  }
  /** The word nless shows at a cell of the screen. */
  const seen = ([x, y]) => {
    const cells = [];
    for (const [text, , , , width] of drawn[y] ? JSON.parse(drawn[y]) : []) { const all = [...text]; if (all.length === width) cells.push(...all); else { cells.push(text); for (let i = 1; i < width; i++) cells.push(' '); } }
    const ends = wordAt(cells, x);
    // cut off by nless, or perhaps by an edge of the screen
    return ends && { text: cells.slice(...ends).join(''), cut: cells[ends[1]] === '…' || !ends[0] || ends[1] >= size[0] - 2 };
  };
  let under;
  /** In nless: a double click on a pivoted row opens it, and anywhere else copies the word. */
  function takeSeen(e) {
    const n = nth(e), before = under;
    if (n > 1) clicks.n = 0;
    const word = under = app.typing() || !where(e)[1] ? undefined : seen(where(e));
    // (the first row is the menu, and when the first click has changed what is there, it was not this word that was meant)
    if (n !== 2 || !word || word.text !== before?.text) return;
    const whole = app.cell();
    if (whole === null) return;
    if (!word.cut) { copy(word.text); return; }
    // the click has put the cursor on the cell, and nless has the whole of it
    const i = whole.indexOf(word.text);
    if (i < 0) return;
    copy(i === whole.lastIndexOf(word.text) ? [...whole].slice(...wordAt([...whole], [...whole.slice(0, i)].length)).join('') : whole);
  }
  // what nless itself copies, with y, and says so
  const copied = (text) => copy(text, true);
  screen.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
  screen.addEventListener('auxclick', (e) => { if (e.button === 1 && !playing) { e.preventDefault(); paste(clip); input.focus({ preventScroll: true }); } });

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
    if (app && (!tap || !tap.moved)) { app.mouse(1, ...where(e)); step(); if (app) takeSeen(e); }
    if (tap && app?.typing()) input.focus({ preventScroll: true });
  });
  tui.addEventListener('pointercancel', () => { touch = undefined; });
  screen.addEventListener('wheel', (e) => { if (!app || playing || e.ctrlKey) return; e.preventDefault(); app.mouse(e.deltaY > 0 ? 5 : 4, ...where(e)); }, { passive: false });
  screen.addEventListener('click', (e) => { if (playing) { skip(); return; } if (app || e.target.closest('button') || take(e)) return; if (!String(getSelection())) input.focus({ preventScroll: true }); });

  // ---- the row under the screen
  const say = el('p', 'foot__say'), acts = el('div', 'foot__acts');
  say.setAttribute('aria-live', 'polite');
  foot.append(say, acts);
  const larger = el('button', 'foot__full');
  larger.type = 'button';
  foot.append(larger);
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
      acts.replaceChildren(...HINTS.map(([k, what]) => act(sheet && k === 'q' ? 'quit' : what, (e) => { if (!app) return; press(k); if (e.pointerType !== 'touch' || app?.typing()) input.focus({ preventScroll: true }); }, k)));
    } else if (stream) { say.textContent = ''; acts.replaceChildren(act('stop', stop, 'Ctrl+C')); } else { say.textContent = lineKeys.normal ? 'vi commands. Press i to type again, or run set -o emacs' : 'The real nless binary runs here as Wasm'; acts.replaceChildren(...(clip ? [act('Paste', (e) => { paste(clip); if (e.pointerType !== 'touch') input.focus({ preventScroll: true }); })] : []), act(narrow() ? 'Replay' : 'Replay the demo', play)); }
  }

  // ---- the whole window. It is not the browser's own full screen, where Escape would leave it and never reach nless or the line
  const page = document.documentElement;
  const fit = () => {
    const v = root.hasAttribute('data-full') ? globalThis.visualViewport : undefined;
    // above the keyboard of a phone
    root.style.height = v ? `${v.height}px` : ''; root.style.top = v ? `${v.offsetTop}px` : '';
  };
  // on a phone the demo and the shell are always so: opened from the page, and closed to come back to it
  let sheet = false, was = 0;
  function enlarge(on, focus = true) {
    root.toggleAttribute('data-full', on); page.toggleAttribute('data-full', on);
    // the rest of the page is behind it, for the keyboard too
    for (let n = root; n !== document.body; n = n.parentElement) for (const s of n.parentElement.children) if (s !== n && s.localName !== 'script') s.inert = on;
    const label = sheet ? 'Close' : on ? 'Exit full screen' : 'Full screen';
    larger.replaceChildren(icon(sheet ? ICONS.close : on ? ICONS.smaller : ICONS.larger), el('span', '', label));
    larger.setAttribute('aria-label', label); larger.title = sheet ? label : `${label} (Alt+Enter)`;
    fit();
    if (focus) input.focus({ preventScroll: true });
  }
  larger.addEventListener('click', (e) => (sheet ? globalThis.history.back() : enlarge(!root.hasAttribute('data-full'), !playing && e.pointerType !== 'touch')));
  for (const what of ['resize', 'scroll']) globalThis.visualViewport?.addEventListener(what, fit);
  document.addEventListener('keydown', (e) => {
    if (invite.isConnected || sheet || !e.altKey || e.key !== 'Enter' || (document.activeElement !== document.body && !root.contains(document.activeElement))) return;
    e.preventDefault(); enlarge(!root.hasAttribute('data-full'));
  });

  // ---- the demo: the same program, with someone else at the keys
  let round = 0;

  // ---- the hand-over: the caption grows over the terminal, says whose turn it is, and shrinks into the cursor
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  // where the caption is: on a phone the band is the caption alone
  const band = () => boxOf(foot.offsetHeight ? foot : say);
  function clear() {
    round++; turn++; playing = false; root.removeAttribute('data-read');
    if (app) close();
    clearInterval(stream); stream = undefined; busy = false;
    past.textContent = ''; history.length = 0; back = 0; lineKeys.fresh(); set('');
  }
  function skip() {
    if (!playing) return;
    const from = band(), leading = cover.isConnected;
    clear();
    ready(); chrome();
    if (!matchMedia('(pointer: coarse)').matches) input.focus({ preventScroll: true });
    if (leading) lift(); else lead(from, 350);
  }
  // the rest of the sentence is there but unseen, so that no word jumps to the next line while it is typed
  const caption = async (text, on) => {
    const told = el('span'), rest = el('span', 'foot__rest', text);
    const mark = el('span', 'foot__caret');
    say.replaceChildren(told, rest, mark);
    root.removeAttribute('data-watch');
    for (let i = 1; i <= text.length; i++) {
      told.textContent = text.slice(0, i); rest.textContent = text.slice(i);
      // after the last letter, wherever its line is
      const box = say.getBoundingClientRect(), end = [...told.getClientRects()].at(-1);
      if (end) mark.style.transform = `translate(${end.right - box.left}px, ${end.top - box.top}px)`;
      await wait(/[.,]/.test(text[i - 1]) && text[i] === ' ' ? 260 : 24 + Math.random() * 22);
      if (!on()) return;
    }
  };
  async function play() {
    if (app || stream || busy || playing) return;
    lift();
    const mine = ++round, on = () => mine === round;
    playing = true; root.dataset.state = 'demo'; past.textContent = ''; back = 0; lineKeys.fresh(); set(''); chrome();
    try {
      prepare(files);
      // it is needed only when the log has been seen as it is
      load().catch(() => {});
      await wait(300);
      for (const s of DEMO) {
        if (!on()) return;
        if (s.wide && narrow()) continue;
        if (s.ease) feed?.ease?.(s.ease);
        // what a caption says about a result is read with the result in view
        root.toggleAttribute('data-read', !!s.read);
        for (const text of typeof s.say === 'function' ? s.say() : s.say ? [s.say] : []) { await caption(text, on); if (!on()) return; await wait(READ); if (!on()) return; }
        root.removeAttribute('data-read');
        root.toggleAttribute('data-watch', true);
        if (s.stop && stream) stop();
        if (s.type) {
          for (const c of typeof s.type === 'function' ? s.type() : s.type) { set(line + c); await wait((45 + Math.random() * 50) * (s.quick ? 0.6 : 1)); if (!on()) return; }
          await wait(800); if (!on()) return;
          if (s.settle) settle();
          await submit(); if (!on()) return;
          if (!app && !s.raw) throw new Error('nless.wasm');
        }
        if (s.keys) for (const c of s.keys) { app.key(c); step(); await wait(130); if (!on()) return; }
        if (s.key) { app.key(s.key); step(); }
        if (s.ask !== undefined && app.questions) { await question(app.questions[s.ask], true); if (!on()) return; }
        if (s.quit) for (let i = 0; app && i < 8; i++) { app.key('q'); step(); await wait(450); if (!on()) return; }
        if (s.quit) past.textContent = '';
        if (s.hold) await wait(s.say && !s.read ? s.hold - 1500 : s.hold);
      }
      if (!on()) return;
      await lead(band(), 700, () => { if (app) close(); playing = false; history.length = 0; past.textContent = ''; chrome(); ready(); });
      return;
    } catch { if (!on()) return; root.removeAttribute('data-read'); print('The demo could not be loaded. The shell still works, and nless will be tried again.', 'sh__err'); }
    if (!on()) return;
    playing = false; history.length = 0; ready(); chrome();
  }

  // ---- before all that: nothing moves, and nothing is loaded, until someone asks for it
  const invite = el('div', 'invite'), see = el('button', 'invite__play'), own = el('button', 'invite__own', 'Or try it out here');
  see.type = own.type = 'button';
  see.append(icon(ICONS.play), el('span', '', 'See how it works'));
  invite.append(see, own);
  // the lines of the demo's log, in as many columns as there is room for, spread over the width
  const lines = podLog()(80).trim().split('\n').map(JSON.parse), from = Date.now() - 80 * 340;
  lines.forEach((l, i) => { l.time = `${new Date(from + i * 340).toISOString().slice(0, 19)}Z`; });
  const table = [Object.keys(lines[0]), ...lines.map((l) => Object.values(l).map(String))];
  // on a phone it is short and lit, and the button is under it
  const fillStill = () => {
    if (!sample || !invite.isConnected) return;
    measure();
    const wide = table[0].map((_, x) => Math.max(...table.map((row) => row[x].length)));
    let n = 0, used = 0;
    while (n < wide.length && used + wide[n] + 2 * n <= size[0]) used += wide[n++];
    const gap = Math.max(2, Math.floor((size[0] - used) / Math.max(1, n - 1)));
    const rows = table.slice(0, narrow() ? Math.max(4, Math.floor((screen.clientHeight - 2 * parseFloat(getComputedStyle(screen).paddingTop)) / cell[1]) - 2) : size[1]).map((row) => row.slice(0, n).map((c, x) => c.padEnd(wide[x] + gap)).join('').trimEnd());
    const ps = () => el('span', 'sh__ps', '$ '), what = 'kubectl logs -f pod1234';
    if (narrow()) sample.replaceChildren(ps(), `${what} `, el('span', 'still__pipe', '| nless'), '\n\n', el('b', '', rows[0]), `\n${rows.slice(1).join('\n')}`);
    else sample.replaceChildren(ps(), `${what} | nless\n\n${rows.join('\n')}`);
  };
  const start = (e, demo) => {
    e.stopPropagation();
    removeEventListener('resize', fillStill);
    was = scrollY;
    invite.remove(); sample?.remove(); screen.inert = false; foot.hidden = false;
    if (phone()) {
      sheet = true; enlarge(true, false);
      // so that Back closes it, and does not leave the site
      globalThis.history.scrollRestoration = 'manual'; globalThis.history.pushState({ nless: true }, '');
      if (!still()) root.animate([{ opacity: 0, transform: 'translateY(32px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    }
    if (demo) play(); else { ready(); chrome(); }
    // the button that had the keyboard is gone
    if (!demo) { if (e.pointerType !== 'touch') input.focus({ preventScroll: true }); } else if (!e.detail) acts.querySelector('button')?.focus({ preventScroll: true });
  };
  own.addEventListener('click', (e) => start(e, false));
  root.addEventListener('click', (e) => { if (invite.isConnected) start(e, true); });
  // most who point at the button press it, and by then nless is there
  if (!navigator.connection?.saveData) see.addEventListener('pointerenter', () => { load().catch(() => {}); }, { once: true });

  const atRest = () => {
    sheet = false; enlarge(false, false);
    root.dataset.state = 'invite'; screen.inert = true; foot.hidden = true;
    if (sample) screen.prepend(sample);
    root.append(invite);
    fillStill();
    addEventListener('resize', fillStill);
  };
  addEventListener('popstate', () => { if (!sheet) return; lift(); clear(); atRest(); scrollTo({ top: was, behavior: 'instant' }); see.focus({ preventScroll: true }); setTimeout(() => { globalThis.history.scrollRestoration = 'auto'; }, 100); });
  atRest();
}
