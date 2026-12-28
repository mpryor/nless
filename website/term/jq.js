// The part of jq that takes a table out of a JSON document: paths, [], pipes, {}, [ ], select, and a few functions.
const TOKEN = /\s*(?:("(?:[^"\\]|\\.)*")|(-?\d+(?:\.\d+)?)|(\.\.|==|!=|<=|>=|\/\/|[.[\]{}()|,:<>?])|([A-Za-z_][\w]*))/y;
function tokens(text) {
  const out = [];
  TOKEN.lastIndex = 0;
  while (text.slice(TOKEN.lastIndex).trim()) {
    const at = TOKEN.lastIndex, m = TOKEN.exec(text);
    if (!m) throw new Error(`jq: this small jq cannot read "${text.slice(at).trim()}"`);
    out.push(m[1] ? { text: JSON.parse(m[1]) } : m[2] ? { number: Number(m[2]) } : m[3] ? { sign: m[3] } : { word: m[4] });
  }
  return out;
}
const of = (v) => (v === null || v === undefined ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const FUNCTIONS = {
  length: (v) => (v === null ? 0 : typeof v === 'object' ? Object.keys(v).length : typeof v === 'string' ? v.length : Math.abs(v)),
  keys: (v) => (Array.isArray(v) ? v.map((_, i) => i) : Object.keys(v).sort()), not: (v) => v === false || v === null, type: of, add: (v) => v.reduce((a, b) => (Array.isArray(a) ? [...a, ...b] : a + b), Array.isArray(v[0]) ? [] : typeof v[0] === 'string' ? '' : 0),
  tostring: (v) => (typeof v === 'string' ? v : JSON.stringify(v)), tonumber: Number, to_entries: (v) => Object.entries(v).map(([key, value]) => ({ key, value })), first: (v) => v[0] ?? null, last: (v) => v.at(-1) ?? null,
};
const field = (v, k) => {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'object' || (Array.isArray(v) && typeof k === 'string')) throw new Error(`jq: cannot take "${k}" of ${of(v) === 'array' ? 'an array' : `a ${of(v)}`}`);
  return (Array.isArray(v) && k < 0 ? v.at(k) : v[k]) ?? null;
};
const TESTS = { '==': (a, b) => JSON.stringify(a) === JSON.stringify(b), '!=': (a, b) => JSON.stringify(a) !== JSON.stringify(b), '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b };

/** A filter as a function from one value to the list of its results. */
export function jq(text) {
  const t = tokens(text);
  let i = 0;
  const is = (s) => t[i]?.sign === s, eat = (s) => { if (!is(s)) throw new Error(`jq: expected ${s} in ${text}`); i++; };
  const name = () => { const k = t[i++]; if (k?.word === undefined && k?.text === undefined) throw new Error(`jq: expected a name in ${text}`); return k.word ?? k.text; };
  const pipe = () => { let f = comma(); while (is('|')) { i++; const g = comma(), before = f; f = (v) => before(v).flatMap(g); } return f; };
  const comma = () => { const all = [test()]; while (is(',')) { i++; all.push(test()); } return all.length > 1 ? (v) => all.flatMap((f) => f(v)) : all[0]; };
  const test = () => {
    let f = other();
    while (t[i]?.word === 'and' || t[i]?.word === 'or') { const both = t[i++].word === 'and', a = f, b = other(); f = (v) => [both ? !!a(v)[0] && !!b(v)[0] : !!a(v)[0] || !!b(v)[0]]; }
    return f;
  };
  const other = () => {
    const a = term();
    if (is('//')) { i++; const b = term(); return (v) => { const r = a(v).filter((x) => x !== null && x !== false); return r.length ? r : b(v); }; }
    const same = TESTS[t[i]?.sign];
    if (!same) return a;
    i++;
    const b = term();
    return (v) => a(v).flatMap((x) => b(v).map((y) => same(x, y)));
  };
  const term = () => {
    const at = t[i++];
    if (!at) throw new Error('jq: the filter ends too early');
    let f;
    if (at.text !== undefined || at.number !== undefined) f = () => [at.text ?? at.number];
    else if (at.word) {
      if (['true', 'false', 'null'].includes(at.word)) f = () => [JSON.parse(at.word)];
      else if (at.word === 'select' || at.word === 'map' || at.word === 'sort_by') {
        eat('('); const g = pipe(); eat(')');
        f = at.word === 'select' ? (v) => (g(v)[0] ? [v] : []) : at.word === 'map' ? (v) => [v.flatMap(g)] : (v) => [[...v].sort((a, b) => { const x = g(a)[0], y = g(b)[0]; return x < y ? -1 : x > y ? 1 : 0; })];
      } else if (Object.hasOwn(FUNCTIONS, at.word)) f = (v) => [FUNCTIONS[at.word](v)];
      else throw new Error(`jq: this small jq has no ${at.word}`);
    } else if (at.sign === '(') { f = pipe(); eat(')'); }
    else if (at.sign === '[') { if (is(']')) { i++; f = () => [[]]; } else { const g = pipe(); eat(']'); f = (v) => [g(v)]; } }
    else if (at.sign === '{') {
      const parts = [];
      while (!is('}')) {
        const k = name();
        let g = (v) => [field(v, k)];
        if (is(':')) { i++; g = other(); }
        parts.push([k, g]);
        if (!is('}')) eat(',');
      }
      i++;
      f = (v) => parts.reduce((all, [k, g]) => all.flatMap((o) => g(v).map((x) => ({ ...o, [k]: x }))), [{}]);
    } else if (at.sign === '.') {
      f = (v) => [v];
      if (t[i]?.word !== undefined || t[i]?.text !== undefined) { const k = name(); f = (v) => [field(v, k)]; }
    } else throw new Error(`jq: did not expect ${at.sign} in ${text}`);
    for (;;) {
      const before = f;
      if (is('?')) { i++; f = (v) => { try { return before(v); } catch { return []; } }; }
      else if (is('.')) { i++; const k = is('[') ? null : name(); if (k !== null) f = (v) => before(v).map((x) => field(x, k)); }
      else if (is('[')) {
        i++;
        if (is(']')) { i++; f = (v) => before(v).flatMap((x) => { if (x === null || typeof x !== 'object') throw new Error(`jq: cannot go over ${of(x)}`); return Object.values(x); }); }
        else { const k = t[i++]; eat(']'); f = (v) => before(v).map((x) => field(x, k.number ?? k.text)); }
      } else return f;
    }
  };
  const f = t.length ? pipe() : (v) => [v];
  if (i < t.length) throw new Error(`jq: did not expect the end of ${text}`);
  return f;
}

/** The values of a text of JSON: one document, or one on each line. */
export function values(text) {
  try { return [JSON.parse(text)]; } catch { /* perhaps one on each line */ }
  return text.split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch { throw new Error('jq: the input is not JSON'); } });
}
