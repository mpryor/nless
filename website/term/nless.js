// Runs nless.wasm: one instance for each run, as a process would be.
import { Exit, wasi } from './wasi.js';

const NAMED = ['Enter', 'Escape', 'Backspace', 'Tab', 'BackTab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Delete'];
let loading;
export function load() {
  loading ??= fetch(new URL('nless.wasm', import.meta.url)).then(async (r) => {
    if (!r.ok) throw new Error(`nless.wasm: ${r.status}`);
    return WebAssembly.compile(await r.arrayBuffer());
  });
  loading.catch(() => { loading = undefined; });
  return loading;
}

/**
 * Start nless. `copied` is given the text of each copy. `stdin` is bytes, text or a stream (`next(n)` gives n lines, `next()` those that are due).
 * What answers at once (--help, --no-tui) comes back as `{ out, err, code }`;
 * otherwise the result has `turn`, `key` and the rest, until `turn` says it has quit.
 */
export async function run({ args, files, cols, rows, stdin, stdinName, ttyOut = true, copied }) {
  const module = await load();
  const said = { 1: [], 2: [] };
  // OSC 52 is how a program asks its terminal to copy
  const tty = (part) => {
    const text = /\x1b\]52;c;([^\x07]*)\x07/.exec(new TextDecoder().decode(part))?.[1];
    if (text !== undefined) copied?.(new TextDecoder().decode(Uint8Array.from(atob(text), (c) => c.charCodeAt(0))));
  };
  const live = typeof stdin?.next === 'function', coded = (t) => (typeof t === 'string' ? new TextEncoder().encode(t) : t);
  const env = { HOME: '/.home', TERM: 'xterm-256color', COLORTERM: 'truecolor' };
  if (stdinName) env.NLESS_STDIN = stdinName;
  const first = coded(live ? stdin.next(200) : stdin);
  const host = wasi({ args: ['nless', ...args], env, files, ttyOut, ttyIn: stdin === undefined, stdin: first, write: (fd, part) => (fd === 'tty' ? tty(part) : said[fd].push(part)) });
  const { exports: x } = await WebAssembly.instantiate(module, { wasi_snapshot_preview1: host.imports });
  host.use({ exports: x });
  const all = (fd) => { const d = new TextDecoder(); return said[fd].map((p) => d.decode(p, { stream: true })).join('') + d.decode(); };
  try {
    x._initialize?.();
    x.start(cols, rows);
  } catch (e) {
    if (e instanceof Exit) return { out: all(1), err: all(2), code: e.code };
    return { out: '', err: `${all(2)}nless stopped: ${e.message}\n`, code: 101 };
  }
  const send = (data, fn) => { const b = coded(data), at = x.room(b.length); new Uint8Array(x.memory.buffer, at, b.length).set(b); return fn(at, b.length); };
  let waiting = first, open = stdin !== undefined;
  const feed = () => {
    if (!open) return;
    if (waiting?.length) {
      const took = send(waiting, x.feed);
      if (took === 1) return;
      waiting = undefined;
      if (took === 2) { open = false; return; }
    }
    if (!live) { x.feed_end(); open = false; }
  };
  return {
    turn() {
      try {
        if (live && open && !waiting?.length) waiting = stdin.next();
        feed();
        const did = x.turn();
        if (did !== 1) return { quit: did === 2 };
        // the pointer first: asking for it can move the memory
        const at = x.frame(), len = x.frame_len();
        return { rows: JSON.parse(new TextDecoder().decode(new Uint8Array(x.memory.buffer, at, len).slice())) };
      } catch (e) {
        return { quit: true, err: e instanceof Exit ? all(2) : `${all(2)}nless stopped: ${e.message}\n` };
      }
    },
    key(name, mods = 0) {
      const f = /^F(\d+)$/.exec(name);
      if ([...name].length === 1) x.key(name.codePointAt(0), mods);
      else if (f) x.key(0x110000 + 100 + Number(f[1]), mods);
      else { const i = NAMED.indexOf(name === 'Tab' && mods & 1 ? 'BackTab' : name); if (i < 0) return false; x.key(0x110000 + i, mods); }
      return true;
    },
    mouse: (what, col, row, mods = 0) => x.mouse(what, col, row, mods),
    paste: (text) => send(text, x.paste),
    /** What an agent asks over the socket of --listen; an error is thrown. */
    agent(method, params = {}) {
      const at = send(JSON.stringify({ id: 1, agent: 'agent', method, params }), x.agent);
      const { result, error } = JSON.parse(new TextDecoder().decode(new Uint8Array(x.memory.buffer, at, x.frame_len()).slice()));
      if (error) throw new Error(error.message);
      return result;
    },
    /** The whole cell at the cursor, or null where a double click opens a row instead. */
    cell() {
      const at = x.cell();
      return JSON.parse(new TextDecoder().decode(new Uint8Array(x.memory.buffer, at, x.frame_len()).slice()));
    },
    resize: (c, r) => x.resize(c, r),
    typing: () => x.typing() === 1,
  };
}
