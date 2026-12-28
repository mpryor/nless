// The vi keys of a shell's line, as `set -o vi` has them: insert first, Escape for the commands.
const kind = (c, big) => (/\s/.test(c) ? 0 : big || /[\p{L}\p{N}_]/u.test(c) ? 1 : 2);
const MOVE = '[wWbBeEhl0$^;,|]|[fFtT].';
const WHOLE = new RegExp(`^([1-9]\\d*)?(?:([dcy])([1-9]\\d*)?([ia][wW]|${MOVE}|[dcy])|(${MOVE}|r.|[iIaAxXsSDCYpPu.~jkG/nN]))$`, 'su');
const PART = /^([1-9]\d*)?([dcy]([1-9]\d*)?[iafFtT]?|[rfFtT])?$/;
const NAMED = { ArrowLeft: 'h', Backspace: 'h', ArrowRight: 'l', ' ': 'l', Home: '0', End: '$', ArrowUp: 'k', ArrowDown: 'j', '-': 'k', '+': 'j', Delete: 'x' };
const SHORT = { x: 'dl', X: 'dh', D: 'd$', C: 'c$', Y: 'yy', s: 'cl', S: 'cc' };

/** Where a motion goes from `at`, and whether what it stops on is part of it; nothing if it cannot move. */
function motion(m, n, line, at, found) {
  const big = m === m.toUpperCase(), k = (i) => kind(line[i], big), end = line.length;
  let to = at;
  switch (m[0]) {
    case 'h': return at ? [Math.max(0, at - n)] : undefined;
    case 'l': return [Math.min(end, at + n)];
    case '0': return [0];
    case '^': return [Math.max(0, line.search(/\S/))];
    case '$': return [end];
    case '|': return [Math.min(end, n - 1)];
    case 'w': case 'W':
      while (n-- && to < end) { const was = k(to); while (was && to < end && k(to) === was) to++; while (to < end && !k(to)) to++; }
      return [to];
    case 'b': case 'B':
      while (n-- && to) { to--; while (to && !k(to)) to--; while (to && k(to - 1) === k(to)) to--; }
      return [to];
    case 'e': case 'E':
      while (n-- && to < end - 1) { to++; while (to < end - 1 && !k(to)) to++; while (to < end - 1 && k(to + 1) === k(to)) to++; }
      return [to, true];
    case ';': case ',': {
      if (!found.last) return undefined;
      const [how, c] = found.last;
      return find(m === ';' ? how : how === how.toLowerCase() ? how.toUpperCase() : how.toLowerCase(), c, n, line, at, true);
    }
    default: found.last = [...m]; return find(m[0], [...m][1], n, line, at);
  }
}
function find(how, c, n, line, at, again) {
  const on = how === 'f' || how === 't', near = how === 't' || how === 'T', step = on ? 1 : -1;
  // a repeated t does not stop where it already is
  let to = again && near && line[at + step] === c ? at + step : at;
  while (n--) { to = on ? line.indexOf(c, to + 1) : to ? line.lastIndexOf(c, to - 1) : -1; if (to < 0) return undefined; }
  return [near ? to - step : to, on];
}
/** iw and aw: the word at the cursor, and with `a` the blanks beside it. */
function word(what, line, at) {
  if (!line) return undefined;
  const k = (i) => kind(line[i], what[1] === 'W'), was = k(at);
  let from = at, to = at + 1;
  while (from && k(from - 1) === was) from--;
  while (to < line.length && k(to) === was) to++;
  if (what[0] === 'a') {
    const end = to;
    if (was) while (to < line.length && !k(to)) to++; else if (to < line.length) { const next = k(to); while (to < line.length && k(to) === next) to++; }
    if (was && to === end) while (from && !k(from - 1)) from--;
  }
  return [from, to];
}

export function vi() {
  let normal = false, part = '', kept = '', before = [], change, typed, pattern, sought = '';
  const found = {};
  const stay = (line, at) => ({ line, at: Math.min(at, Math.max(0, line.length - 1)) });
  /** The command `cmd`, done to the line. */
  function run(cmd, line, at) {
    let [, count, op, more, what, alone] = WHOLE.exec(cmd);
    const n = Number(count ?? 1) * Number(more ?? 1), was = [line, at];
    const did = (l, a, insert) => { before.push(was); change = { cmd, text: '' }; if (insert) { normal = false; typed = ''; return { line: l, at: a }; } return stay(l, a); };
    if (SHORT[alone]) [op, what] = SHORT[alone];
    if (op) {
      if (/[dcy]/.test(what) && what !== op) return stay(line, at);
      let from, to;
      if (what === op) [from, to] = [0, line.length];
      else if (/^[ia]/.test(what)) { const r = word(what, line, at); if (!r) return stay(line, at); [from, to] = r; } else {
        // cw changes the word and not the blank after it
        const cw = op === 'c' && /^w$/i.test(what) && /\S/.test(line[at] ?? ' ');
        let r;
        if (cw) {
          // e from the end of a word would go on to the next one
          const big = what === 'W', last = at + 1 >= line.length || kind(line[at + 1], big) !== kind(line[at], big);
          r = last ? (n > 1 ? motion(big ? 'E' : 'e', n - 1, line, at, found) : [at, true]) : motion(big ? 'E' : 'e', n, line, at, found);
        } else r = motion(what, n, line, at, found);
        if (!r) return stay(line, at);
        [from, to] = r[0] < at ? [r[0], at] : [at, r[0] + (r[1] ? 1 : 0)];
      }
      if (from === to && op !== 'c') return stay(line, at);
      if (from !== to) kept = line.slice(from, to);
      if (op === 'y') return stay(line, at);
      return did(line.slice(0, from) + line.slice(to), from, op === 'c');
    }
    switch (alone[0]) {
      case 'i': return did(line, at, true);
      case 'I': return did(line, Math.max(0, line.search(/\S/)), true);
      case 'a': return did(line, Math.min(line.length, at + 1), true);
      case 'A': return did(line, line.length, true);
      case 'p': case 'P': { if (!kept) return stay(line, at); const to = alone === 'p' && line ? at + 1 : at, text = kept.repeat(n); return did(line.slice(0, to) + text + line.slice(to), to + text.length - 1); }
      case 'r': return at + n > line.length ? stay(line, at) : did(line.slice(0, at) + alone.slice(1).repeat(n) + line.slice(at + n), at + n - 1);
      case '~': { if (!line) return stay(line, at); const text = line.slice(at, at + n); return did(line.slice(0, at) + [...text].map((c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())).join('') + line.slice(at + n), at + n); }
      case 'u': { let to; do to = before.pop(); while (to && to[0] === line); return to ? stay(...to) : stay(line, at); }
      case '.': {
        if (!change) return stay(line, at);
        const { cmd: again, text } = change;
        let r = run(count ? count + again.replace(/^[1-9]\d*/, '') : again, line, at);
        if (!normal) { r = stay(r.line.slice(0, r.at) + text + r.line.slice(r.at), Math.max(0, r.at + text.length - 1)); normal = true; typed = undefined; }
        change = { cmd: again, text };
        return r;
      }
      case 'j': return { history: -n };
      case 'k': return { history: n };
      case 'G': return { history: count ? undefined : Infinity, entry: count && n };
      case '/': pattern = ''; return {};
      case 'n': return sought ? { seek: sought } : {};
      case 'N': return sought ? { seek: sought, newer: true } : {};
      default: { const r = motion(alone, n, line, at, found); return stay(line, r ? r[0] : at); }
    }
  }
  return {
    get normal() { return normal; },
    /** What is being looked for with /, while it is typed. */
    get pattern() { return pattern; },
    /** A new line: typing again, with what was cut and changed still known. */
    fresh() { normal = false; part = ''; before = []; typed = undefined; pattern = undefined; },
    /**
     * A key. The answer is the line and the cursor after it, or where to go in the history;
     * nothing when the key is not one of vi's and does what it does in any shell.
     */
    key(key, line, at) {
      if (pattern !== undefined) {
        if (key === 'Enter') { sought = pattern || sought; pattern = undefined; return sought ? { seek: sought } : {}; }
        if (key === 'Escape' || (key === 'Backspace' && !pattern)) pattern = undefined;
        else if (key === 'Backspace') pattern = pattern.slice(0, -1);
        else if ([...key].length === 1) pattern += key;
        return {};
      }
      if (!normal) {
        if (key !== 'Escape') {
          if (typed !== undefined) { if (key === 'Backspace') typed = typed.slice(0, -1); else if ([...key].length === 1) typed += key; }
          return undefined;
        }
        normal = true; part = '';
        if (typed !== undefined && change) change.text = typed;
        else if (line) before.push(['', 0]);
        typed = undefined;
        return stay(line, Math.max(0, at - 1));
      }
      if (key === 'Enter' || key === 'Tab') return undefined;
      if (key === 'Escape') { part = ''; return stay(line, at); }
      // after f, t and r any character is itself
      const cmd = part + (/[fFtTr]$/.test(part) && [...key].length === 1 ? key : NAMED[key] ?? key);
      part = '';
      if ([...key].length > 1 && !NAMED[key]) return {};
      if (WHOLE.test(cmd)) return run(cmd, line, at);
      if (PART.test(cmd)) part = cmd;
      return {};
    },
  };
}
