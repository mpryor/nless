// A small shell: enough to make some text and hand it to nless.
import * as data from './data.js';
import { choices, kubectl } from './cluster.js';
import { jq, values } from './jq.js';
import { writer } from './logs.js';
import { SYSTEM, du, ls } from './system.js';

const POD = 'pod1234';
// A phone has less memory for a page, so its files are smaller
const SMALL = globalThis.matchMedia?.('(pointer: coarse)').matches || navigator.deviceMemory < 4;
export const ROWS = SMALL ? 100000 : 1000000;
export const RATE = 50000;
const count = (n) => n.toLocaleString('en');
// a narrow screen shows the first three
export const IDEAS = [
  ['cat users.csv | nless', `${count(ROWS)} people`],
  [`kubectl logs -f ${POD} | nless`, `${count(RATE)} lines a second`],
  ['kubectl get pods | nless --listen', 'ask an agent about it'],
  ['nless access.log', `${count(ROWS)} web requests`],
  ['ps aux | nless', 'what the machine runs'],
  ['netstat -tanp | nless', 'who is connected to it'],
];
export const HELP = `nless      nless FILE, or COMMAND | nless. Press ? inside for its keys
files      ls -alh, cat, head, tail, grep, sort, uniq -c, cut, awk, wc, jq, du
machine    ps aux, netstat -tanp, ss, lsof -i, df -h, free, journalctl -f, docker ps
cluster    kubectl get, describe, logs, top, scale, delete, rollout, set image
           Try kubectl get pods -w | nless, then see what is wrong with checkout
           A row for each pod: kubectl get pods -o json | nless
           Every value of one: kubectl get pod postgres-0 -o yaml | nless
agent      Add --listen to nless, and an agent can work in it. The one here is scripted,
           what it asks of nless is not

Tab completes, the up arrow brings back a command, Ctrl+C stops one.
The line has vi keys: Escape, then for example 0, cw or k. set -o emacs turns them off.
Double-click a word to copy it, here and in nless. The middle button pastes it.`;
const TOOLS = ['awk', 'cat', 'cut', 'du', 'grep', 'head', 'jq', 'kubectl', 'ls', 'sort', 'tail', 'uniq', 'wc'];
export const COMMANDS = [...TOOLS, ...Object.keys(SYSTEM), 'clear', 'help', 'nless', 'set'].sort();
// Commands people will try, and why they are not here
const ABSENT = { cd: 'every file is already here. "ls" lists them, and "ls logs" the logs', less: 'that is what nless is for', more: 'that is what nless is for', top: 'not here, but "ps aux --sort=-%cpu" is, and "kubectl top pods"', htop: 'not here, but "ps aux --sort=-%cpu" is', vim: 'there is no editor here', vi: 'there is no editor here', nano: 'there is no editor here', sed: 'not here', watch: 'not here, but "kubectl get pods -w | nless" is', exit: 'this one stays open', rm: 'the files of this page stay', curl: 'nothing here reaches a network', ssh: 'nothing here reaches a network', helm: 'not here, but kubectl is', claude: 'not here. For a scripted agent: kubectl get pods | nless --listen' };

// A theme file like any other of nless, in the colours of this page
const THEME = {
  name: 'nless.dev', cursor_bg: '#6b4a14', cursor_fg: '#eef5f0', header_bg: '#2b333a', header_fg: '#eef5f0', fixed_column_bg: '#1c2226',
  row_odd_bg: '#0d0f11', row_even_bg: '#14181a', col_odd_fg: '#eef5f0', col_even_fg: '#b9c6c1', scrollbar_bg: '#14181a', scrollbar_fg: '#4a5258',
  search_match_bg: '#e8c547', search_match_fg: '#07130b', mark_bg: '#2b333a', highlight: '#8fd3a0', accent: '#8fd3a0', status_tailing: '#8fd3a0',
  status_loading: '#e8c547', muted: '#8b9a95', border: '#8fd3a0', brand: '#8fd3a0',
};

const README = `The files, the machine and the cluster here are made up, and live in this page.
nless is the real one, version 2.

  users.csv     people with a plan and a country
  access.log    a web server log
  orders.json   an array of orders
  logs/         what four programs wrote, each in its own format
                (worker.log is key=value: press D in nless and pick kv)

Things to find out:
  Which path fails most often?          nless access.log
  Which process keeps a core busy?      ps aux | nless
  Who leaves connections half closed?   netstat -tanp | nless
  Why does checkout not start?          kubectl logs deploy/checkout | nless
`;

export function fill(files) {
  files.map.set('/.home', null);
  files.put('/.home/.config/nless/config.json', JSON.stringify({ show_getting_started: false, theme: 'nless.dev', keymap: 'vim', max_lines: 1.5 * ROWS }));
  files.put('/.home/.config/nless/themes/nless.dev.json', JSON.stringify(THEME));
  files.later('/orders.json', data.ordersJson);
  files.put('/README.txt', README);
  for (const [name, kind, n, gap] of [['auth', 'journal', 5000, 40000], ['postgres', 'postgres', 5000, 9000], ['search', 'spring', 5000, 9000], ['worker', 'logfmt', 20000, 3000]]) files.later(`/logs/${name}.log`, () => writer(kind, n + gap)(n, Date.now(), gap));
  files.map.set('/logs', null);
  files.later('/access.log', () => data.accessLog(ROWS));
  files.later('/users.csv', () => data.usersCsv(ROWS));
}

/** Have the large files made in the background; the promise is for when they are there. */
let making;
export function prepare(files) {
  making ??= new Promise((done) => {
    // without a worker each is made when it is first read
    let worker;
    try { worker = new Worker(new URL('files-worker.js', import.meta.url), { type: 'module' }); } catch { done(); return; }
    let left = 2;
    worker.onerror = () => { worker.terminate(); done(); };
    worker.onmessage = ({ data: { path, bytes } }) => { files.arrived(path, bytes); if (!--left) { worker.terminate(); done(); } };
    worker.postMessage(ROWS);
  });
  return making;
}

/** Whether a command reads or measures one of the two large files. */
export const needsLarge = (stages) => stages.some(([name, ...args]) => args.some((a) => /(^|\/)(users\.csv|access\.log)$/.test(a)) || name === 'du' || (name === 'ls' && args.some((a) => /^-\w*[lSt]/.test(a))));

/**
 * Words and pipes, with quotes: `grep "a b" x | nless` is [[grep, a b, x], [nless]].
 * A bare * or ? stands for the files it fits, if there are any. `pipes` has the places of the pipes.
 */
export function parse(line, files) {
  const stages = [[]], pipes = [];
  let word = null, quote = '', like = '', wild = false;
  const add = (c) => { word = (word ?? '') + c; like += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  const end = () => {
    if (word !== null) {
      const dir = word.includes('/') ? word.slice(0, word.lastIndexOf('/') + 1) : '';
      const hits = wild && files && !/[*?]/.test(dir) ? files.names(dir || '/').filter((n) => n[0] !== '.' && new RegExp(`^${like}$`).test(dir + n)).map((n) => dir + n) : [];
      stages.at(-1).push(...(hits.length ? hits : [word]));
    }
    word = null; like = ''; wild = false;
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) { if (c === quote) quote = ''; else if (c === '\\' && quote === '"' && '"\\'.includes(line[i + 1])) add(line[++i]); else add(c); }
    else if (c === "'" || c === '"') { quote = c; word ??= ''; }
    else if (c === '\\' && i + 1 < line.length) add(line[++i]);
    else if (/\s/.test(c)) end();
    else if (c === '|') { end(); stages.push([]); pipes.push(i); }
    else if ('><;&'.includes(c)) throw new Error(`this small shell has pipes, but not ${c}`);
    else if (c === '*' || c === '?') { word = (word ?? '') + c; like += c === '*' ? '[^/]*' : '[^/]'; wild = true; }
    else add(c);
  }
  if (quote) throw new Error('a quote is not closed');
  end();
  if (stages.length > 1 && stages.some((s) => !s.length)) throw new Error('a pipe needs a command on both sides');
  return Object.assign(stages, { pipes });
}

const string = (t) => (t instanceof Uint8Array ? new TextDecoder().decode(t) : t);
export const isStream = (t) => typeof t?.next === 'function';
const lines = (text) => { const l = text.split('\n'); if (l.at(-1) === '') l.pop(); return l; };
const join = (l) => (l.length ? `${l.join('\n')}\n` : '');
const whole = (t) => (isStream(t) ? t.next(200) : string(t) ?? '');

function read(files, names, cmd) {
  return names.map((n) => {
    if (files.isDir(n)) throw new Error(`${cmd}: ${n}: is a directory`);
    const t = files.text(n);
    if (t === undefined) throw new Error(`${cmd}: ${n}: no such file. "ls" lists them.`);
    return t;
  }).join('');
}
/** Options in single letters, those in `valued` with a value; the rest are words. */
function letters(name, args, known, valued = '') {
  const on = {}, rest = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!/^-./.test(a)) { rest.push(a); continue; }
    for (let j = 1; j < a.length; j++) {
      const c = a[j];
      if (valued.includes(c)) { on[c] = a.slice(j + 1) || args[++i]; if (on[c] === undefined) throw new Error(`${name}: -${c} needs a value`); break; }
      if (!known.includes(c)) throw new Error(`${name}: -${c} is not in this small shell`);
      on[c] = true;
    }
  }
  return [on, rest];
}
/** What works on one line at a time works on a stream too. */
const each = (input, names, files, cmd, work) => (names.length ? work(read(files, names, cmd)) : isStream(input) ? { next: (n) => work(input.next(n)) } : work(whole(input)));

const TEXT = {
  cat: (args, input, files) => (args.length === 1 && files.get(args[0]) ? files.get(args[0]).data : args.length ? read(files, args, 'cat') : input ?? ''),
  head: (args, input, files) => ends('head', args, input, files),
  tail: (args, input, files) => ends('tail', args, input, files),
  grep(args, input, files) {
    const [on, [pattern, ...names]] = letters('grep', args, 'ivEcno');
    if (pattern === undefined) throw new Error('usage: grep [-i] [-v] [-c] [-o] pattern [file]');
    let re;
    try { re = new RegExp(pattern, `${on.i ? 'i' : ''}${on.o ? 'g' : ''}`); } catch { throw new Error(`grep: ${pattern}: not a pattern`); }
    if (on.o) return each(input, names, files, 'grep', (t) => join(lines(t).flatMap((l) => l.match(re) ?? []).filter(Boolean)));
    if (on.c) return `${lines(names.length ? read(files, names, 'grep') : whole(input)).filter((l) => re.test(l) !== !!on.v).length}\n`;
    let at = 0;
    return each(input, names, files, 'grep', (t) => join(lines(t).map((l) => { at++; return re.test(l) !== !!on.v ? (on.n ? `${at}:${l}` : l) : undefined; }).filter((l) => l !== undefined)));
  },
  cut(args, input, files) {
    const [on, names] = letters('cut', args, '', 'df'), by = on.d ?? '\t';
    if (!/^\d*(-\d*)?(,\d*(-\d*)?)*$/.test(on.f ?? 'x')) throw new Error('usage: cut -d, -f1,3 [file]');
    const want = on.f.split(',').map((r) => { const [a, b] = r.split('-'); return [Number(a || 1), r.includes('-') ? Number(b || Infinity) : Number(a)]; });
    return each(input, names, files, 'cut', (t) => join(lines(t).map((l) => (l.includes(by) ? l.split(by).filter((_, i) => want.some(([a, b]) => i + 1 >= a && i + 1 <= b)).join(by) : l))));
  },
  // the awk of one-liners: awk -F, '/text/ {print $1, $3}'
  awk(args, input, files) {
    const [on, [program = '', ...names]] = letters('awk', args, '', 'F'), by = on.F ?? ' ';
    const m = /^\s*(?:\/((?:[^/\\]|\\.)+)\/)?\s*(?:\{\s*print\s*((?:\$\d+|\$NF|"[^"]*"|[\s,])*)\})?\s*$/.exec(program);
    if (!m || !program.trim()) throw new Error("awk: this small one only prints, as in: awk -F, '/text/ {print $1, $3}'");
    let split, only;
    try { split = by === ' ' ? /\s+/ : by.length === 1 ? by : new RegExp(by); only = m[1] && new RegExp(m[1]); } catch { throw new Error('awk: not a pattern'); }
    // a comma is a space, and things side by side are joined
    const parts = m[2]?.trim() ? m[2].match(/\$\d+|\$NF|"[^"]*"|,/g) : ['$0'];
    return each(input, names, files, 'awk', (t) => join(lines(t).filter((l) => !only || only.test(l)).map((l) => {
      const cells = (by === ' ' ? l.trim() : l).split(split);
      return parts.map((p) => (p === ',' ? ' ' : p[0] === '"' ? p.slice(1, -1) : p === '$0' ? l : cells[p === '$NF' ? cells.length - 1 : p.slice(1) - 1] ?? '')).join('');
    })));
  },
  jq(args, input, files) {
    const [on, [filter = '.', ...names]] = letters('jq', args, 'cr'), run = jq(filter);
    return each(input, names, files, 'jq', (t) => join(values(t).flatMap((v) => run(v)).map((v) => (on.r && typeof v === 'string' ? v : JSON.stringify(v, null, on.c ? 0 : 2)))));
  },
  sort(args, input, files) {
    const [on, names] = letters('sort', args, 'nru', 'kt'), k = on.k ? Number.parseInt(on.k, 10) - 1 : -1;
    let l = lines(names.length ? read(files, names, 'sort') : whole(input));
    const key = (s) => (k < 0 ? s : (on.t ? s.split(on.t) : s.trim().split(/\s+/))[k] ?? '');
    if (on.u) l = [...new Set(l)];
    const keyed = l.map((s) => [on.n ? Number.parseFloat(key(s)) || 0 : key(s), s]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    if (on.r) keyed.reverse();
    return join(keyed.map((x) => x[1]));
  },
  uniq(args, input, files) {
    const [on, names] = letters('uniq', args, 'c'), out = [];
    for (const l of lines(names.length ? read(files, names, 'uniq') : whole(input))) if (out.at(-1)?.[1] === l) out.at(-1)[0]++; else out.push([1, l]);
    return join(out.map(([n, l]) => (on.c ? `${String(n).padStart(7)} ${l}` : l)));
  },
  wc(args, input, files) {
    const [on, names] = letters('wc', args, 'lwc'), all = !on.l && !on.w && !on.c;
    const count = (t, name) => [...(on.l || all ? [t.split('\n').length - 1] : []), ...(on.w || all ? [(t.match(/\S+/g) ?? []).length] : []), ...(on.c || all ? [new TextEncoder().encode(t).length] : []), ...(name ? [name] : [])].join(' ');
    return join(names.length ? names.map((n) => count(read(files, [n], 'wc'), n)) : [count(whole(input))]);
  },
  ls: (args, _, files) => ls(args, files),
  du: (args, _, files) => du(args, files),
  kubectl: (args) => kubectl(args, RATE),
};
function ends(name, args, input, files) {
  const rest = [];
  let n = 10;
  for (let i = 0; i < args.length; i++) { const m = /^-n?(\d+)$/.exec(args[i]); if (m) n = Number(m[1]); else if (args[i] === '-n') n = Number(args[++i]) || 0; else if (/^-[fF]$/.test(args[i])) continue; else rest.push(args[i]); }
  const l = lines(rest.length ? read(files, rest, name) : whole(input));
  return join(name === 'head' ? l.slice(0, n) : l.slice(Math.max(0, l.length - n)));
}

/** Run one command that is not nless. `input` and the result are text, bytes or a stream. */
export function command([name, ...args], input, files) {
  if (name === 'sudo' && args.length) return command(args, input, files);
  if (name === 'k') return TEXT.kubectl(args);
  if (Object.hasOwn(TEXT, name)) return TEXT[name](args, input, files);
  if (Object.hasOwn(SYSTEM, name)) return SYSTEM[name](args);
  if (Object.hasOwn(ABSENT, name)) throw new Error(`${name}: ${ABSENT[name]}`);
  throw new Error(`${name}: command not found. "help" lists what there is.`);
}

/** What Tab adds to the line, or the choices when there are several. */
export function complete(line, files) {
  const word = /[^\s|]*$/.exec(line)[0], before = line.slice(0, line.length - word.length);
  const first = /(^|\|)\s*$/.test(before);
  const said = before.split('|').at(-1).trim().split(/\s+/);
  const dir = word.slice(0, word.lastIndexOf('/') + 1);
  const from = first ? COMMANDS : /^(k|kubectl)$/.test(said[0]) ? choices(said) : said[0] === 'docker' ? ['images', 'logs', 'ps'] : files.names(dir || '/').filter((n) => n[0] !== '.').map((n) => `${dir}${n}${files.isDir(`${dir}${n}`) ? '/' : ''}`);
  const hits = from.filter((c) => c.startsWith(word));
  if (!hits.length) return {};
  let same = hits[0];
  for (const h of hits) while (!h.startsWith(same)) same = same.slice(0, -1);
  return { line: before + same + (hits.length === 1 && !same.endsWith('/') ? ' ' : ''), hits: hits.length > 1 ? hits : undefined };
}
