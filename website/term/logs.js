// What the programs of the cluster and the machine write to their logs, each in its own format.
// A writer gives `n` lines, the last of them written at `end`, `gap` ms apart.
import { dice, person, two } from './data.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const three = (n) => String(n).padStart(3, '0');
const day = (t) => t.toISOString().slice(0, 10), clock = (t) => t.toISOString().slice(11, 19), milli = (t) => `${clock(t)}.${three(t.getUTCMilliseconds())}`;
export const syslogTime = (t) => `${MONTHS[t.getUTCMonth()]} ${String(t.getUTCDate()).padStart(2)} ${clock(t)}`;

const LINES = {
  nginx: (d, t) => {
    const path = d.pick([['/', 20], ['/products', 25], ['/products/1182', 12], ['/cart', 12], ['/checkout', 6], ['/assets/app.js', 14], ['/assets/app.css', 11]]);
    const status = path === '/checkout' && d.next() < 0.2 ? 502 : d.pick([[200, 90], [304, 7], [404, 3]]);
    const agent = d.of(['Mozilla/5.0 (X11; Linux x86_64) Firefox/145.0', 'Mozilla/5.0 (Macintosh) Safari/605.1.15', 'curl/8.9.1']);
    const [name, address] = person(d);
    return `${address} - ${name} [${two(t.getUTCDate())}/${MONTHS[t.getUTCMonth()]}/${t.getUTCFullYear()}:${clock(t)} +0000] "${path === '/checkout' ? 'POST' : 'GET'} ${path} HTTP/1.1" ${status} ${d.int(180, 48000)} "-" "${agent}"`;
  },
  json: (d, t) => {
    const path = d.pick([['/v1/orders', 30], ['/v1/users', 26], ['/v1/search', 24], ['/v1/payments', 12], ['/healthz', 8]]);
    const status = path === '/v1/payments' && d.next() < 0.1 ? 502 : d.pick([[200, 94], [400, 2], [404, 3], [500, 1]]);
    return `{"time":"${day(t)}T${milli(t)}Z","level":"${status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info'}","path":"${path}","status":${status},"ms":${status >= 500 ? d.int(800, 4000) : d.int(2, 180)},"user":${d.int(1000, 9999)}}`;
  },
  logfmt: (d, t) => {
    const bad = d.next() < 0.06;
    return `time=${day(t)}T${milli(t)}Z level=${bad ? 'error' : 'info'} msg="${bad ? 'job failed' : 'job done'}" job=${d.pick([['send-email', 5], ['resize-image', 3], ['sync-stock', 2], ['charge-card', 1]])} queue=${d.of(['default', 'default', 'slow'])} attempt=${bad ? d.int(1, 5) : 1} ms=${d.int(3, 2400)}`;
  },
  spring: (d, t) => {
    const [level, from, what] = d.pick([[['INFO ', 'o.e.index.IndexService', `refreshed products in ${d.int(4, 300)} ms`], 6], [['INFO ', 'o.e.search.SearchService', `query took ${d.int(1, 90)} ms, ${d.int(0, 900)} hits`], 10], [['WARN ', 'o.e.monitor.jvm.GcMonitor', `gc overhead, spent ${d.int(200, 900)} ms`], 2], [['ERROR', 'o.e.search.SearchService', 'query timed out after 3000 ms'], 1]]);
    return `${day(t)} ${milli(t)} ${level} [main-${d.int(1, 8)}] ${from} - ${what}`;
  },
  postgres: (d, t) => {
    const [level, what] = d.pick([[['LOG', `duration: ${d.int(100, 90000) / 100} ms  statement: SELECT * FROM orders WHERE user_id = ${d.int(1000, 9999)}`], 10], [['LOG', 'checkpoint starting: time'], 1], [['LOG', `connection authorized: user=app database=shop`], 4], [['ERROR', 'duplicate key value violates unique constraint "orders_pkey"'], 1]]);
    return `${day(t)} ${milli(t)} UTC [${d.int(80, 140)}] ${level}:  ${what}`;
  },
  redis: (d, t) => `1:M ${two(t.getUTCDate())} ${MONTHS[t.getUTCMonth()]} ${t.getUTCFullYear()} ${milli(t)} * ${d.of(['100 changes in 300 seconds. Saving...', 'Background saving terminated with success', 'DB saved on disk', 'RDB: 1 MB of memory used by copy-on-write'])}`,
  klog: (d, t) => {
    const [level, from, what] = d.pick([[['I', 'reconciler.go:224', '"Reconciled object" kind="Endpoints"'], 8], [['I', 'cache.go:39', '"Caches are synced" for="node config"'], 3], [['W', 'reflector.go:561', '"Watch closed, starting again" resource="services"'], 2], [['E', 'leaderelection.go:436', '"Could not get the lease" err="context deadline exceeded"'], 1]]);
    return `${level}${two(t.getUTCMonth() + 1)}${two(t.getUTCDate())} ${milli(t)}${three(d.int(0, 999))}       1 ${from}] ${what}`;
  },
  crash: (d, t, i) => [
    `{"time":"${day(t)}T${milli(t)}Z","level":"info","msg":"checkout 2.4.0 is starting"}`,
    `{"time":"${day(t)}T${milli(t)}Z","level":"info","msg":"reading the configuration","from":"/etc/checkout"}`,
    `{"time":"${day(t)}T${milli(t)}Z","level":"fatal","msg":"PAYMENTS_URL is not set, new in 2.4.0"}`,
  ][i],
  report: (d, t, i) => `${day(t)} ${milli(t)} INFO  ${['reading the orders of yesterday', `${d.int(9000, 14000)} orders`, 'report written', 'done'][i]}`,
  journal: (d, t) => `${syslogTime(t)} devbox ${d.pick([
    [`sshd[${d.int(3000, 9000)}]: Failed password for invalid user admin from 198.51.100.${d.int(2, 250)} port ${d.int(30000, 60000)} ssh2`, 6],
    [`sshd[${d.int(3000, 9000)}]: Accepted publickey for ada from 203.0.113.9 port ${d.int(30000, 60000)} ssh2`, 1],
    ['systemd[1]: Started logrotate.service - Rotate log files.', 1], [`CRON[${d.int(3000, 9000)}]: (root) CMD (run-parts /etc/cron.hourly)`, 2],
    [`dockerd[1140]: container ${d.int(1e8, 9e8).toString(16)} health check passed`, 4], ['kernel: TCP: request_sock_TCP: Possible SYN flooding on port 443.', 1],
  ])}`,
};
const WHOLE = { crash: 3, report: 4 };

export function writer(kind, seed = 11) {
  const d = dice(seed);
  return (n, end = Date.now(), gap = 700) => {
    const many = Math.min(n, WHOLE[kind] ?? n);
    let out = '';
    for (let i = 0; i < many; i++) out += `${LINES[kind](d, new Date(end - (many - 1 - i) * gap), i)}\n`;
    return out;
  };
}

/** A log that goes on: `next(n)` is what was there already, `next()` what has come since, and `ease(to)` slows it to that many lines a second. */
export function follow(write, rate) {
  let last = performance.now(), owed = 0;
  return { next(n) { if (n) return write(n); const now = performance.now(); owed += (Math.min(now - last, 100) / 1000) * rate; last = now; const k = Math.floor(owed); owed -= k; return k ? write(k, Date.now(), 1000 / rate) : ''; }, ease(to) { rate = Math.min(rate, to); } };
}
