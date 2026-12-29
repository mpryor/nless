// The files and commands of the shell. All of it is made up, here, from a fixed seed.
export function dice(seed) {
  let s = seed;
  const next = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (list) => { let at = next() * list.reduce((a, [, w]) => a + w, 0); for (const [v, w] of list) { at -= w; if (at < 0) return v; } return list[0][0]; };
  const int = (a, b) => a + Math.floor(next() * (b - a + 1));
  return { next, pick, int, of: (list) => list[int(0, list.length - 1)] };
}
export const two = (n) => String(n).padStart(2, '0');

const PATHS = [['/api/search', 30], ['/api/orders', 24], ['/api/users', 18], ['/static/app.css', 12], ['/checkout', 7], ['/api/payments', 5], ['/login', 4]];
const BROKEN = [500, 502, 502, 503], FINE = [[200, 95], [304, 4], [404, 1]], NETS = ['203.0.113', '198.51.100'];
const FAILS = { '/api/payments': 0.12, '/checkout': 0.07, '/api/search': 0.012 };

/** Lines as bytes, a part at a time: one string of them all would be held twice. */
function written(count, width, line, head = '') {
  const to = new TextEncoder();
  let all = new Uint8Array(count * width + 200), at = to.encodeInto(head, all).written;
  for (let i = 0; i < count;) {
    let part = '';
    for (const end = Math.min(count, i + 2000); i < end; i++) part += line(i);
    if (all.length - at < part.length * 3) { const more = new Uint8Array(all.length * 1.5 + part.length * 3); more.set(all); all = more; }
    at += to.encodeInto(part, all.subarray(at)).written;
  }
  return all.slice(0, at);
}

const FIRST = ['Ada', 'Amir', 'Bea', 'Carlos', 'Chen', 'Dana', 'Elif', 'Femi', 'Greta', 'Hana', 'Ines', 'Jonas', 'Kira', 'Leo', 'Mina', 'Nils', 'Omar', 'Priya', 'Rosa', 'Sven', 'Tala', 'Uma', 'Viktor', 'Wen', 'Yuki', 'Zoe'];
const LAST = ['Abbott', 'Berg', 'Castro', 'Diallo', 'Eriksen', 'Fischer', 'Garcia', 'Haddad', 'Ito', 'Jensen', 'Kaya', 'Lopez', 'Meyer', 'Novak', 'Okafor', 'Patel', 'Rossi', 'Sato', 'Tanaka', 'Weber'];
// Who asks, each from an address of their own; the first few ask the most
const PEOPLE = Array.from({ length: 118 }, (_, i) => [`${FIRST[(i * 7) % FIRST.length]}.${LAST[(i * 3 + Math.floor(i / 26)) % LAST.length]}`.toLowerCase(), `${NETS[i % 2]}.${2 + (i >> 1)}`]);
export const person = (d) => PEOPLE[Math.floor(d.next() ** 1.6 * PEOPLE.length)];

/** A day of requests, however many there are. */
export function accessLog(rows) {
  const d = dice(7), gap = (2 * 864e5) / rows;
  let at = Date.UTC(2026, 2, 18), second = -1, stamp = '';
  return written(rows, 112, () => {
    at += d.next() * gap;
    if (Math.floor(at / 1000) !== second) {
      second = Math.floor(at / 1000);
      const t = new Date(at);
      stamp = `${two(t.getUTCDate())}/Mar/2026:${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())} +0000`;
    }
    const path = d.pick(PATHS), post = path === '/checkout' || path === '/api/payments' || path === '/login';
    const bad = d.next() < (FAILS[path] ?? 0.003), status = bad ? d.of(BROKEN) : post ? 201 : d.pick(FINE);
    const [name, address] = person(d);
    return `${address} - ${name} [${stamp}] "${post ? 'POST' : 'GET'} ${path} HTTP/1.1" ${status} ${bad ? d.int(200, 900) : d.int(900, 36000)}\n`;
  });
}

const PLANS = [['free', 62], ['pro', 27], ['team', 11]], LANDS = [['US', 30], ['DE', 18], ['BR', 14], ['JP', 12], ['NG', 10], ['TR', 9], ['NO', 7]];
const DAYS = Array.from({ length: 421 }, (_, i) => new Date(Date.UTC(2025, 0, 1) + i * 864e5).toISOString().slice(0, 10));

export function usersCsv(rows) {
  const d = dice(21);
  return written(rows, 72, (i) => {
    const a = d.of(FIRST), b = d.of(LAST), plan = d.pick(PLANS), id = i + 1;
    return `${id},${a} ${b},${a.toLowerCase()}.${b.toLowerCase()}${id}@example.com,${d.pick(LANDS)},${plan},${plan === 'free' ? d.int(0, 40) : d.int(12, 420)},${d.of(DAYS)}\n`;
  }, 'id,name,email,country,plan,logins,signed_up\n');
}

export function ordersJson() {
  const d = dice(33), out = [];
  for (let i = 0; i < 400; i++) out.push({ order: 41000 + i, item: d.of(['keyboard', 'monitor', 'desk lamp', 'webcam', 'headset', 'usb hub']), qty: d.int(1, 4), total: Number((d.int(900, 48000) / 100).toFixed(2)), status: d.pick([['shipped', 70], ['packed', 18], ['refunded', 7], ['lost', 2]]) });
  return `${JSON.stringify(out, null, 2)}\n`;
}

const SPOTS = [['/cart', 30], ['/search', 28], ['/products', 24], ['/checkout', 11], ['/login', 7]], DOWN = [500, 502, 503];
const HEX = Array.from({ length: 4096 }, (_, i) => i.toString(16).padStart(3, '0'));
/** The log of pod1234: a request in JSON on each line, without end. The lines of one call are written now.
 *  There is something to find in it: three in ten checkouts wait five seconds for an answer, and give up. */
export function podLog() {
  const d = dice(3);
  return (n) => {
    const time = new Date().toISOString().slice(0, 19);
    let out = '';
    for (let i = 0; i < n; i++) {
      const path = d.pick(SPOTS), gaveUp = path === '/checkout' && d.next() < 0.3, fail = gaveUp || d.next() < 0.01, missing = !fail && d.next() < 0.04;
      const status = gaveUp ? 504 : fail ? d.of(DOWN) : missing ? 404 : 200;
      out += `{"time":"${time}Z","level":"${fail ? 'error' : missing ? 'warn' : 'info'}","path":"${path}","status":${status},"ms":${gaveUp ? d.int(5000, 5009) : fail ? d.int(300, 1900) : d.int(4, 240)},"method":"${path === '/checkout' || path === '/login' ? 'POST' : 'GET'}","bytes":${fail ? d.int(90, 400) : d.int(800, 36000)},"client":"${d.of(NETS)}.${d.int(2, 250)}","trace":"${d.of(HEX)}${d.of(HEX)}${d.of(HEX)}"}\n`;
    }
    return out;
  };
}
