// The made-up machine around the shell: one table of processes and one of connections, so that ps, netstat, ss and lsof agree.
import { dice } from './data.js';
import { follow, writer } from './logs.js';

const HOST = 'devbox', USER = 'ada', KERNEL = '6.1.0-28-amd64';
const boot = Date.now() - (12 * 24 + 3.4) * 36e5, d = dice(77);
const text = (l) => (l.length ? `${l.join('\n')}\n` : '');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], two = (n) => String(n).padStart(2, '0');
/** Rows as columns, `right` holding the numbers of those that end on the right. */
function table(rows, right = [], gap = 1) {
  const wide = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
  return text(rows.map((r) => r.map((c, i) => (right.includes(i) ? String(c).padStart(wide[i]) : i === r.length - 1 ? String(c) : String(c).padEnd(wide[i]))).join(' '.repeat(gap))));
}
const size = (n) => { const u = ['', 'K', 'M', 'G', 'T']; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return i ? `${n < 10 ? Math.ceil(n * 10) / 10 === 10 ? '10' : (Math.ceil(n * 10) / 10).toFixed(1) : Math.ceil(n)}${u[i]}` : String(n); };

// user, pid, parent, cpu, memory (MB), state, command, hours after the start
const PROCS = [
  ['root', 1, 0, 0, 13, 'Ss', '/sbin/init', 0], ['root', 2, 0, 0, 0, 'S', '[kthreadd]', 0], ['root', 11, 2, 0, 0, 'I', '[rcu_preempt]', 0], ['root', 48, 2, 0.1, 0, 'S', '[kswapd0]', 0],
  ['root', 412, 1, 0, 48, 'Ss', '/lib/systemd/systemd-journald', 0], ['root', 436, 1, 0, 8, 'Ss', '/lib/systemd/systemd-udevd', 0], ['systemd+', 611, 1, 0, 13, 'Ss', '/lib/systemd/systemd-resolved', 0],
  ['root', 702, 1, 0, 7, 'Ss', '/usr/sbin/cron -f', 0], ['message+', 705, 1, 0, 6, 'Ss', '/usr/bin/dbus-daemon --system', 0], ['root', 744, 1, 0, 9, 'Ss', 'sshd: /usr/sbin/sshd -D', 0],
  ['root', 812, 1, 0, 12, 'Ss', 'nginx: master process /usr/sbin/nginx', 0], ['www-data', 813, 812, 1.8, 34, 'S', 'nginx: worker process', 0], ['www-data', 814, 812, 2.1, 35, 'S', 'nginx: worker process', 0], ['www-data', 815, 812, 1.6, 33, 'S', 'nginx: worker process', 0],
  ['postgres', 934, 1, 0.3, 214, 'Ss', '/usr/lib/postgresql/17/bin/postgres -D /var/lib/postgresql/17/main', 0], ['postgres', 951, 934, 0, 38, 'Ss', 'postgres: checkpointer', 0], ['postgres', 952, 934, 0.1, 22, 'Ss', 'postgres: walwriter', 0],
  ['postgres', 4410, 934, 4.2, 96, 'Ss', 'postgres: app shop 127.0.0.1(48812) SELECT', 200], ['postgres', 4411, 934, 0.4, 71, 'Ss', 'postgres: app shop 127.0.0.1(48826) idle', 200],
  ['redis', 1020, 1, 0.6, 58, 'Ssl', '/usr/bin/redis-server 127.0.0.1:6379', 0], ['root', 1140, 1, 0.7, 142, 'Ssl', '/usr/bin/dockerd -H fd://', 0], ['root', 1152, 1, 0.5, 88, 'Ssl', '/usr/bin/containerd', 0],
  ['prometh+', 1303, 1, 0.2, 24, 'Ssl', '/usr/bin/node_exporter', 0],
  ['app', 4380, 1, 11.4, 412, 'Sl', 'node /srv/shop/server.js --port 3000', 200], ['app', 4392, 1, 38.7, 1310, 'Rl', 'java -Xmx2g -jar /srv/search/search.jar', 200], ['app', 4401, 1, 2.3, 187, 'S', 'python3 /srv/worker/worker.py --queue default', 200], ['app', 4402, 1, 96.8, 640, 'R', 'python3 /srv/worker/worker.py --queue slow', 281],
  ['app', 4460, 4401, 0, 0, 'Z', '[convert] <defunct>', 260],
  ['root', 5120, 744, 0, 11, 'Ss', 'sshd: ada [priv]', 290], [USER, 5133, 5120, 0, 7, 'S', 'sshd: ada@pts/0', 290], [USER, 5134, 5133, 0, 6, 'Ss', '-bash', 290, 'pts/0'], [USER, 5290, 5134, 0.1, 31, 'S+', 'vim deploy.md', 292, 'pts/1'], [USER, 5412, 1, 1.2, 164, 'Ssl', 'kubectl port-forward svc/grafana 3001:3000 -n monitoring', 291],
].map(([user, pid, ppid, cpu, mem, stat, cmd, after, tty = '?']) => ({ user, pid, ppid, cpu, mem, stat, cmd, tty, at: boot + after * 36e5 + pid * 9 }));
const byPid = (pid) => PROCS.find((p) => p.pid === pid);
const short = (p) => ({ 744: 'sshd', 812: 'nginx', 813: 'nginx', 814: 'nginx', 934: 'postgres', 4410: 'postgres', 4411: 'postgres', 5133: 'sshd' }[p.pid] ?? p.cmd.split(' ')[0].split('/').at(-1));

// protocol, local, remote, state, process, waiting to be read, waiting to be sent
const LISTEN = [['tcp', '0.0.0.0:22', 744], ['tcp', '0.0.0.0:80', 812], ['tcp', '0.0.0.0:443', 812], ['tcp', '127.0.0.1:5432', 934], ['tcp', '127.0.0.1:6379', 1020], ['tcp', '127.0.0.53:53', 611], ['tcp', '127.0.0.1:3000', 4380], ['tcp', '127.0.0.1:9200', 4392], ['tcp', '127.0.0.1:3001', 5412], ['tcp', '0.0.0.0:9100', 1303]].map(([proto, local, pid]) => ({ proto, local, far: '0.0.0.0:*', state: 'LISTEN', pid, in: 0, out: 0 }));
const NET = [...LISTEN, { proto: 'tcp', local: '10.0.2.15:22', far: '203.0.113.9:51544', state: 'ESTABLISHED', pid: 5133, in: 0, out: 0 }];
const loop = (port, from, server, client) => { NET.push({ proto: 'tcp', local: `127.0.0.1:${port}`, far: `127.0.0.1:${from}`, state: 'ESTABLISHED', pid: server, in: 0, out: 0 }, { proto: 'tcp', local: `127.0.0.1:${from}`, far: `127.0.0.1:${port}`, state: 'ESTABLISHED', pid: client, in: 0, out: 0 }); };
loop(5432, 48812, 4410, 4380); loop(5432, 48826, 4411, 4401); loop(6379, 40112, 1020, 4380); loop(6379, 40118, 1020, 4402);
for (let i = 0; i < 6; i++) loop(3000, 52000 + i * 14, 4380, 813 + (i % 2));
for (let i = 0; i < 34; i++) NET.push({ proto: 'tcp', local: '10.0.2.15:443', far: `${d.of(['203.0.113', '198.51.100'])}.${d.int(2, 250)}:${d.int(32768, 60999)}`, state: d.pick([['ESTABLISHED', 20], ['TIME_WAIT', 9], ['CLOSE_WAIT', 2], ['FIN_WAIT2', 1]]), pid: d.int(813, 814), in: 0, out: d.next() < 0.2 ? d.int(200, 48000) : 0 });
for (let i = 0; i < 5; i++) NET.push({ proto: 'tcp', local: `10.0.2.15:${d.int(32768, 60999)}`, far: '192.0.2.44:443', state: 'CLOSE_WAIT', pid: 4402, in: 1, out: 0 });
for (const [local, pid] of [['127.0.0.53:53', 611], ['0.0.0.0:68', 436]]) NET.push({ proto: 'udp', local, far: '0.0.0.0:*', state: '', pid, in: 0, out: 0 });
const owner = (c) => (c.state === 'TIME_WAIT' || c.state === 'FIN_WAIT2' ? undefined : byPid(c.pid));

/** Single letters and whole words; anything not in `known` or `long` is refused by name. */
function options(name, args, known, long = [], valued = '') {
  const on = {}, rest = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) { const [k, v] = a.slice(2).split('='); if (!long.includes(k)) throw new Error(`${name}: ${a} is not in this made-up machine`); on[k] = v ?? true; } else if (/^-./.test(a)) {
      for (let j = 1; j < a.length; j++) {
        const c = a[j];
        if (valued.includes(c)) { on[c] = a.slice(j + 1) || args[++i]; if (on[c] === undefined) throw new Error(`${name}: -${c} needs a value`); break; }
        if (!known.includes(c)) throw new Error(`${name}: -${c} is not in this made-up machine`);
        on[c] = true;
      }
    } else rest.push(a);
  }
  return [on, rest];
}

function ps(args) {
  const bsd = args.filter((a) => /^[auxf]+$/.test(a)).join(''), now = Date.now();
  const [on, rest] = options('ps', args.filter((a) => !/^[auxf]+$/.test(a)), 'eAfaux', ['sort', 'no-headers'], 'pu');
  if (rest.length) throw new Error('ps: here it knows aux, -ef, -u USER, -p PID and --sort=-%cpu');
  const wave = (p) => Math.max(0, p.cpu * (1 + 0.12 * Math.sin(p.pid + now / 4000)));
  let list = [...PROCS, { user: USER, pid: 6000 + (Math.floor(now / 700) % 3000), ppid: 5134, cpu: 0, mem: 4, stat: 'R+', cmd: `ps ${args.join(' ')}`.trim(), tty: 'pts/0', at: now }].map((p) => ({ ...p, cpu: wave(p), share: (100 * p.mem) / 7940 }));
  if (typeof on.p === 'string') list = list.filter((p) => on.p.split(',').includes(String(p.pid)));
  if (typeof on.u === 'string' && on.u !== 'x') list = list.filter((p) => p.user === on.u);
  if (on.sort) {
    const key = String(on.sort).replace(/^[-+]/, ''), back = String(on.sort)[0] === '-' ? -1 : 1, of = { '%cpu': 'cpu', cpu: 'cpu', pcpu: 'cpu', '%mem': 'mem', mem: 'mem', rss: 'mem', pid: 'pid', user: 'user' }[key];
    if (!of) throw new Error(`ps: cannot sort by ${key}: here there are %cpu, %mem, pid and user`);
    list.sort((a, b) => back * (a[of] < b[of] ? -1 : a[of] > b[of] ? 1 : 0));
  }
  const start = (p) => { const t = new Date(p.at); return now - p.at < 864e5 ? `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}` : `${MONTHS[t.getUTCMonth()]}${two(t.getUTCDate())}`; };
  const spent = (p) => (p.cpu / 100) * ((now - p.at) / 1000), minutes = (p) => `${Math.floor(spent(p) / 60)}:${two(Math.floor(spent(p) % 60))}`, hours = (p) => { const s = Math.floor(spent(p)); return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
  const head = (h) => (on['no-headers'] ? [] : [h]);
  if (bsd.includes('u') || (on.a && on.x)) return table([...head(['USER', 'PID', '%CPU', '%MEM', 'VSZ', 'RSS', 'TTY', 'STAT', 'START', 'TIME', 'COMMAND']), ...list.map((p) => [p.user, p.pid, p.cpu.toFixed(1), p.share.toFixed(1), p.mem * 3411, p.mem * 1024, p.tty, p.stat, start(p), minutes(p), p.cmd])], [1, 2, 3, 4, 5, 8, 9]);
  if (on.f) return table([...head(['UID', 'PID', 'PPID', 'C', 'STIME', 'TTY', 'TIME', 'CMD']), ...list.filter((p) => on.e || on.A || on.p || on.u || p.tty === 'pts/0').map((p) => [p.user, p.pid, p.ppid, Math.round(p.cpu), start(p), p.tty, hours(p), p.cmd])], [1, 2, 3, 4]);
  return table([...head(['PID', 'TTY', 'TIME', 'CMD']), ...list.filter((p) => on.e || on.A || on.p || on.u || /[ax]/.test(bsd) || p.tty === 'pts/0').map((p) => [p.pid, p.tty, hours(p), short(p)])], [0, 2]);
}
function wanted(on) {
  return NET.filter((c) => ((!on.t && !on.u) || (on.t && c.proto === 'tcp') || (on.u && c.proto === 'udp')) && (on.a || (on.l ? c.state === 'LISTEN' || c.proto === 'udp' : c.state && c.state !== 'LISTEN')));
}
function netstat(args) {
  const [on, rest] = options('netstat', args, 'tulanpe4W');
  if (rest.length) throw new Error('netstat: here it knows -t -u -l -a -n -p, as in netstat -tanp');
  const rows = wanted(on).map((c) => [c.proto, c.in, c.out, c.local, c.far, c.state, ...(on.p ? [owner(c) ? `${c.pid}/${short(owner(c))}` : '-'] : [])]);
  return `Active Internet connections (${on.a ? 'servers and established' : on.l ? 'only servers' : 'w/o servers'})\n${table([['Proto', 'Recv-Q', 'Send-Q', 'Local Address', 'Foreign Address', 'State', ...(on.p ? ['PID/Program name'] : [])], ...rows], [1, 2])}`;
}
function ss(args) {
  const [on, rest] = options('ss', args, 'tulanp4H');
  if (rest.length) throw new Error('ss: here it knows -t -u -l -a -n -p, as in ss -tanp');
  const names = { ESTABLISHED: 'ESTAB', TIME_WAIT: 'TIME-WAIT', CLOSE_WAIT: 'CLOSE-WAIT', FIN_WAIT2: 'FIN-WAIT-2', '': 'UNCONN' }, one = on.t && !on.u;
  const head = [...(one ? [] : ['Netid']), 'State', 'Recv-Q', 'Send-Q', 'Local Address:Port', 'Peer Address:Port', ...(on.p ? ['Process'] : [])];
  return table([head, ...wanted(on).map((c) => [...(one ? [] : [c.proto]), names[c.state] ?? c.state, c.in, c.state === 'LISTEN' ? 511 : c.out, c.local, c.far, ...(on.p ? [owner(c) ? `users:(("${short(owner(c))}",pid=${c.pid},fd=${3 + (c.pid % 17)}))` : ''] : [])])], one ? [1, 2] : [2, 3], 2);
}
function lsof(args) {
  const at = args.find((a) => /^(-i)?:\d+$/.test(a))?.replace(/\D/g, '');
  if (!args.some((a) => a.startsWith('-i')) || args.some((a) => !/^(-i|-i?:\d+|:\d+|-n|-P|-nP|-Pn|-iTCP)$/.test(a))) throw new Error('lsof: here it knows -i and -i :PORT');
  const rows = NET.filter((c) => owner(c) && (!at || c.local.endsWith(`:${at}`) || c.far.endsWith(`:${at}`)));
  return rows.length ? table([['COMMAND', 'PID', 'USER', 'FD', 'TYPE', 'DEVICE', 'SIZE/OFF', 'NODE', 'NAME'], ...rows.map((c, i) => [short(owner(c)), c.pid, owner(c).user, `${3 + (c.pid % 17)}u`, 'IPv4', 20400 + i * 7, '0t0', c.proto.toUpperCase(), c.state === 'LISTEN' || !c.state ? `${c.local.replace('0.0.0.0', '*')}${c.state ? ' (LISTEN)' : ''}` : `${c.local}->${c.far} (${c.state})`])], [1, 3, 5, 6]) : '';
}
const DISKS = [['/dev/vda1', 80, 61, '/'], ['tmpfs', 4, 0.02, '/dev/shm'], ['tmpfs', 1.6, 0.01, '/run'], ['/dev/vda15', 0.12, 0.012, '/boot/efi'], ['/dev/vdb1', 500, 471, '/var/lib/postgresql'], ['/dev/vdc1', 200, 88, '/var/lib/docker'], ['nas.example.com:/backup', 2048, 1311, '/mnt/backup']];
function df(args) {
  const [on] = options('df', args, 'hkT'), G = 1024 ** 3, show = (g) => (on.h ? size(g * G) : Math.round((g * G) / 1024));
  return table([['Filesystem', ...(on.T ? ['Type'] : []), on.h ? 'Size' : '1K-blocks', 'Used', on.h ? 'Avail' : 'Available', 'Use%', 'Mounted on'], ...DISKS.map(([n, all, used, at]) => [n, ...(on.T ? [n === 'tmpfs' ? n : n.includes(':') ? 'nfs4' : at === '/boot/efi' ? 'vfat' : 'ext4'] : []), show(all), show(used), show(all - used), `${Math.ceil((100 * used) / all)}%`, at])], on.T ? [2, 3, 4, 5] : [1, 2, 3, 4]);
}
function free(args) {
  const [on] = options('free', args, 'hmgk'), used = PROCS.reduce((a, p) => a + p.mem, 0), show = (m) => (on.h ? `${size(m * 1048576)}i`.replace(/^0i$/, '0B') : on.m ? m : on.g ? Math.floor(m / 1024) : m * 1024);
  return table([['', 'total', 'used', 'free', 'shared', 'buff/cache', 'available'], ['Mem:', ...[7940, used, 7940 - used - 2950, 61, 2950, 7940 - used - 300].map(show)], ['Swap:', ...[2048, 212, 1836].map(show), '', '', '']], [1, 2, 3, 4, 5, 6], 3).replace(/ +$/gm, '');
}
const CONTAINERS = [['shop-web', 'shop/web:5.12.1', '"nginx -g daemon off"', 6, '0.0.0.0:8080->80/tcp', 'nginx'], ['shop-api', 'shop/api:5.12.1', '"/api serve"', 6, '0.0.0.0:8081->8080/tcp', 'json'], ['shop-worker', 'shop/worker:5.12.0', '"python worker.py"', 6, '', 'logfmt'], ['mailhog', 'mailhog/mailhog:v1.0.1', '"MailHog"', 41, '0.0.0.0:8025->8025/tcp', 'logfmt'], ['old-search', 'shop/search:7.9.2', '"java -jar search.jar"', 60, '', 'spring', 'Exited (137) 3 weeks ago']];
const digest = (i) => Array.from({ length: 12 }, (_, k) => '0123456789abcdef'[(i * 7 + k * k * 5 + k * i + 3) % 16]).join('');
function docker([verb, ...args]) {
  if (verb === 'ps') { const [on] = options('docker ps', args, 'a', ['all']); return table([['CONTAINER ID', 'IMAGE', 'COMMAND', 'CREATED', 'STATUS', 'PORTS', 'NAMES'], ...CONTAINERS.map((c, i) => [digest(i + 1), c[1], c[2], `${c[3]} days ago`, c[6] ?? `Up ${Math.min(12, c[3])} days`, c[4], c[0]]).filter((_, i) => on.a || on.all || !CONTAINERS[i][6])], [], 3); }
  if (verb === 'images') return table([['REPOSITORY', 'TAG', 'IMAGE ID', 'CREATED', 'SIZE'], ...[...CONTAINERS.map((c) => c[1]), 'postgres:17.2', 'redis:7.4', 'node:22', 'node:20'].map((n, i) => [...n.split(':'), digest(i + 20), `${[6, 6, 6, 240, 90, 33, 33, 12, 70][i]} days ago`, `${[62, 148, 412, 392, 870, 438, 117, 1120, 1090][i]}MB`])], [], 3);
  if (verb === 'logs') {
    const c = CONTAINERS.find((x) => args.includes(x[0])) ?? (() => { throw new Error(`docker: no such container: ${args.find((a) => a[0] !== '-') ?? '(none)'}. "docker ps -a" lists them.`); })(), write = writer(c[5], c[0].length);
    return args.some((a) => /^(-f|--follow)$/.test(a)) && !c[6] ? follow(write, 25) : write(200);
  }
  throw new Error('docker: here it knows ps, ps -a, images and logs');
}
function journalctl(args) {
  const [on] = options('journalctl', args, 'fexbrk', ['no-pager', 'follow'], 'un'), unit = on.u && String(on.u).replace(/\.service$/, '').replace(/^ssh$/, 'sshd').replace(/^docker$/, 'dockerd').replace(/^cron$/, 'CRON');
  const base = writer('journal', 31), keep = (t) => (unit ? text(t.split('\n').filter((l) => l.includes(` ${unit}[`))) : t);
  if (on.f || on.follow) { const s = follow(base, 20); return { next: (n) => keep(s.next(n)) }; }
  const n = Math.min(20000, Number(on.n) || 1000), l = keep(base(n * (unit ? 20 : 1), Date.now(), 9000)).split('\n').slice(0, -1).slice(-n);
  return l.length ? text(on.r ? l.reverse() : l) : '-- No entries --\n';
}
const uptime = () => { const t = new Date(), up = t - boot; return ` ${t.toISOString().slice(11, 19)} up ${Math.floor(up / 864e5)} days, ${Math.floor(up / 36e5) % 24}:${two(Math.floor(up / 6e4) % 60)},  2 users,  load average: 1.62, 1.48, 1.31\n`; };

export const SYSTEM = {
  ps, netstat, ss, lsof, df, free, docker, journalctl, uptime,
  date: () => `${new Date().toUTCString().replace('GMT', 'UTC')}\n`, whoami: () => `${USER}\n`, hostname: () => `${HOST}\n`, pwd: () => '/\n', id: () => `uid=1000(${USER}) gid=1000(${USER}) groups=1000(${USER}),27(sudo),998(docker)\n`,
  uname: (args) => (args.length ? `Linux ${HOST} ${KERNEL} #1 SMP Debian x86_64 GNU/Linux\n` : 'Linux\n'), env: () => text(['HOME=/', `USER=${USER}`, 'SHELL=/bin/nless-demo', 'TERM=xterm-256color', 'LANG=en_US.UTF-8']), echo: (args) => `${args.join(' ')}\n`,
};

/** `ls` over the files of the page, short or long. */
export function ls(args, files) {
  const [on, rest] = options('ls', args, 'lahtSr1AR', ['all', 'human-readable']), long = on.l, hidden = on.a || on.A || on.all, h = on.h || on['human-readable'];
  const NOTE = { '/.home': 1 }, bytes = (p) => (files.isDir(p) ? 4096 : files.get(p).data.length), at = (p) => (files.isDir(p) ? boot : files.get(p).at);
  const lay = (names, dir) => {
    let l = names.map((n) => [n, dir === undefined ? n : `${dir}/${n}`]);
    if (on.S) l.sort((a, b) => bytes(b[1]) - bytes(a[1])); else if (on.t) l.sort((a, b) => at(b[1]) - at(a[1]));
    if (on.r) l.reverse();
    if (hidden && dir !== undefined) l = [['.', dir], ['..', '/'], ...l];
    if (!long) return text(l.map(([n]) => n));
    const total = l.reduce((a, [, p]) => a + Math.ceil(bytes(p) / 4096) * 4096, 0);
    const rows = l.map(([n, p]) => { const t = new Date(at(p)); return [files.isDir(p) ? 'drwxr-xr-x' : '-rw-r--r--', files.isDir(p) ? 2 : 1, USER, USER, h ? size(bytes(p)) : bytes(p), MONTHS[t.getUTCMonth()], t.getUTCDate(), `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}`, n]; });
    return `${dir === undefined ? '' : `total ${h ? size(total) : total / 1024}\n`}${rows.length ? table(rows, [1, 4, 6]) : ''}`;
  };
  const dirs = rest.filter((p) => files.isDir(p)), plain = rest.filter((p) => !files.isDir(p));
  for (const p of plain) if (!files.has(p)) throw new Error(`ls: ${p}: no such file or directory`);
  const inside = (p) => lay(files.names(p).filter((n) => !NOTE[`/${n}`] && (hidden || n[0] !== '.')), p);
  if (!rest.length) return inside('/');
  return [...(plain.length ? [lay(plain)] : []), ...dirs.map((p) => (rest.length > 1 ? `${p}:\n` : '') + inside(p))].join('\n');
}
export function du(args, files) {
  const [on, rest] = options('du', args, 'hsa'), show = (n) => (on.h ? size(n) : Math.ceil(n / 1024));
  const sum = (p) => (files.isDir(p) ? 4096 + files.names(p).filter((n) => n !== '.home').reduce((a, n) => a + sum(`${p}/${n}`), 0) : files.get(p).data.length);
  const each = (p) => (files.isDir(p) && !on.s ? files.names(p).filter((n) => n !== '.home' && (on.a || files.isDir(`${p}/${n}`))).flatMap((n) => each(`${p === '.' ? '.' : p}/${n}`)) : []).concat([[show(sum(p)), p]]);
  for (const p of rest) if (!files.has(p)) throw new Error(`du: ${p}: no such file or directory`);
  return text((rest.length ? rest : ['.']).flatMap(each).map((r) => r.join('\t')));
}
