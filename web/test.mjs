// Runs the page's nless.wasm, built by scripts/build-web.sh, without a page.
// An endless loop in it would stop the browser, so run this with a time limit:
//   timeout 60 node web/test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run } from '../website/term/nless.js';
import { Files } from '../website/term/wasi.js';

globalThis.fetch = async (url) => new Response(readFileSync(url));

/** A stream as the shell makes them: `next(n)` gives n lines, `next()` those that are due. */
function stream() {
  let i = 0;
  return { next: (n = 50) => { let s = ''; while (n--) s += `${JSON.stringify({ id: ++i, level: i % 3 ? 'info' : 'warn' })}\n`; return s; } };
}
const files = new Files(), size = { files, cols: 120, rows: 30 };

// a recipe saved from a stream...
const app = await run({ args: [], stdin: stream(), stdinName: 'logs', ...size });
let screen = '';
const turns = (n) => { while (n--) { const { rows, err } = app.turn(); assert.equal(err, undefined); if (rows) screen = rows.map((r) => r.map(([text]) => text).join('')).join('\n'); } };
turns(50);
for (const c of ':recipe r.json') app.key(c);
app.key('Enter');
turns(20);
assert.match(screen, /COMMAND \| nless --replay r\.json/);
assert.equal(JSON.parse(files.text('/r.json')).source.path, null);

// ...is replayed on another one, which is read as far as it goes at once
for (const args of [['--replay', 'r.json'], ['--replay', 'r.json', '-']]) {
  const { out, err, code } = await run({ args, stdin: stream(), stdinName: 'logs', ...size });
  assert.equal(code, 0, err);
  assert.equal(out.trimEnd().split('\n').length, 201);
}
// and on a file
files.put('/other.json', stream().next(7));
const { out, code } = await run({ args: ['--replay', 'r.json', 'other.json'], ...size });
assert.equal(code, 0);
assert.equal(out.trimEnd().split('\n').length, 8);
console.log('ok');
