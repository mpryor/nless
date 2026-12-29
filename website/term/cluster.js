// A made-up Kubernetes cluster that behaves like one: pods are replaced, scaled, rolled out, and some are broken.
import { dice, podLog } from './data.js';
import { follow, writer } from './logs.js';
import { jq } from './jq.js';

const POD = 'pod1234', MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR;
const born = Date.now(), d = dice(91);
const letters = (n, from = 'bcdfghjklmnpqrstvwxz2456789') => Array.from({ length: n }, () => from[d.int(0, from.length - 1)]).join('');
const hex = (n) => letters(n, '0123456789abcdef');
const uid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
const iso = (t) => `${new Date(t).toISOString().slice(0, 19)}Z`;
const fail = (text) => { throw new Error(text); };

/** An age as kubectl writes it. */
function age(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60), days = Math.floor(h / 24);
  const and = (n, unit) => (n ? `${n}${unit}` : '');
  if (s < 120) return `${s}s`;
  if (m < 10) return `${m}m${and(s % 60, 's')}`;
  if (m < 180) return `${m}m`;
  if (h < 8) return `${h}h${and(m % 60, 'm')}`;
  if (h < 48) return `${h}h`;
  if (days < 8) return `${days}d${and(h % 24, 'h')}`;
  if (days < 730) return `${days}d`;
  return `${Math.floor(days / 365)}y${and(days % 365, 'd')}`;
}

// ---- what is in it
const NODES = [
  { name: 'control-1', roles: 'control-plane', ip: '10.0.1.10', cpu: 4, mem: 16, age: 212 * DAY },
  { name: 'worker-1', roles: '<none>', ip: '10.0.1.21', cpu: 8, mem: 32, age: 212 * DAY },
  { name: 'worker-2', roles: '<none>', ip: '10.0.1.22', cpu: 8, mem: 32, age: 212 * DAY },
  { name: 'worker-3', roles: '<none>', ip: '10.0.1.23', cpu: 8, mem: 32, age: 64 * DAY },
];
const NAMESPACES = ['cert-manager', 'default', 'ingress-nginx', 'kube-node-lease', 'kube-public', 'kube-system', 'monitoring'];
// kind, namespace, name, replicas, image, port, cpu (m), memory (Mi), log, age of the thing, age of its pods
const WORK = [
  ['Deployment', 'default', 'api', 3, 'shop/api:5.12.1', 8080, 250, 256, 'json', 212 * DAY, 6.1 * DAY],
  ['Deployment', 'default', 'checkout', 2, 'shop/checkout:2.3.1', 8080, 150, 192, 'json', 212 * DAY, 13 * DAY],
  ['Deployment', 'default', 'payments', 2, 'shop/payments:1.9.0', 8443, 200, 256, 'json', 198 * DAY, 19 * HOUR],
  ['Deployment', 'default', 'search', 3, 'shop/search:8.1.0', 9200, 1000, 4096, 'spring', 90 * DAY, 9 * DAY],
  ['Deployment', 'default', 'web', 4, 'shop/web:5.12.1', 80, 100, 128, 'nginx', 212 * DAY, 6.1 * DAY],
  ['Deployment', 'default', 'worker', 2, 'shop/worker:5.12.0', 0, 500, 512, 'logfmt', 212 * DAY, 6 * DAY],
  ['StatefulSet', 'default', 'postgres', 1, 'postgres:17.2', 5432, 500, 1024, 'postgres', 212 * DAY, 31 * DAY],
  ['StatefulSet', 'default', 'redis', 1, 'redis:7.4', 6379, 100, 256, 'redis', 212 * DAY, 31 * DAY],
  ['Deployment', 'cert-manager', 'cert-manager', 1, 'jetstack/cert-manager:v1.16.2', 9402, 10, 32, 'klog', 180 * DAY, 40 * DAY],
  ['Deployment', 'ingress-nginx', 'ingress-nginx-controller', 2, 'ingress-nginx/controller:v1.12.0', 443, 100, 128, 'nginx', 212 * DAY, 40 * DAY],
  ['Deployment', 'kube-system', 'coredns', 2, 'coredns/coredns:v1.11.3', 53, 100, 70, 'klog', 212 * DAY, 64 * DAY],
  ['Deployment', 'kube-system', 'metrics-server', 1, 'metrics-server/metrics-server:v0.7.2', 10250, 100, 200, 'klog', 212 * DAY, 64 * DAY],
  ['DaemonSet', 'kube-system', 'kube-proxy', 4, 'kube-proxy:v1.32.1', 0, 50, 64, 'klog', 212 * DAY, 64 * DAY],
  ['StatefulSet', 'monitoring', 'prometheus', 1, 'prom/prometheus:v3.0.1', 9090, 500, 2048, 'logfmt', 150 * DAY, 22 * DAY],
  ['Deployment', 'monitoring', 'grafana', 1, 'grafana/grafana:11.4.0', 3000, 100, 256, 'logfmt', 150 * DAY, 22 * DAY],
  ['DaemonSet', 'monitoring', 'node-exporter', 4, 'prom/node-exporter:v1.8.2', 9100, 50, 32, 'logfmt', 150 * DAY, 64 * DAY],
];
const BROKEN = 'shop/checkout:2.4.0'; // starts, misses a variable, and ends
const FITS = { search: 2 }; // the nodes have no memory for more

const owners = [], pods = [], events = [];
let ip = 10;
const meta = (o) => ({ name: o.name, ...(o.ns && { namespace: o.ns }), uid: (o.uid ??= uid()), creationTimestamp: iso(o.at), ...(o.labels && { labels: o.labels }) });

function event(type, reason, on, message, at = Date.now(), count = 1) {
  events.push({ name: `${on.name}.${hex(16)}`, ns: on.ns, type, reason, kind: on.kind ?? 'Pod', on: on.name, message, first: at, last: at, count });
  if (events.length > 400) events.shift();
}
function revision(owner, image, at) {
  const r = { hash: owner.kind === 'Deployment' ? `${letters(9)}` : hex(10), image, at, number: (owner.revisions.at(-1)?.number ?? 0) + 1 };
  owner.revisions.push(r); owner.rev = r;
  return r;
}
function addPod(owner, at, old) {
  const { kind, ns, name } = owner, mine = pods.filter((p) => p.owner === owner && !p.gone);
  let nth = 0;
  while (mine.some((p) => p.nth === nth)) nth++;
  const node = kind === 'DaemonSet' ? NODES[nth % NODES.length] : NODES[1 + (d.int(0, 2))];
  const pod = {
    owner, ns, nth, rev: owner.rev, image: owner.rev.image, cpu: owner.cpu, mem: owner.mem, port: owner.port, log: owner.log, at, node: node.name, ip: `10.244.${NODES.indexOf(node)}.${ip++ % 250}`, seed: d.int(1, 1e6),
    name: kind === 'StatefulSet' ? `${name}-${nth}` : kind === 'Deployment' ? `${name}-${owner.rev.hash}-${letters(5)}` : `${name}-${letters(5)}`,
    labels: { app: name, ...(kind === 'Deployment' && { 'pod-template-hash': owner.rev.hash }) }, ready: old ? at + 4000 : at + d.int(2200, 5200), restarts: 0,
    fate: owner.rev.image === BROKEN ? 'crash' : mine.length >= (FITS[name] ?? Infinity) ? 'pending' : 'run',
  };
  if (pod.fate === 'pending') pod.node = pod.ip = undefined;
  pods.push(pod);
  if (!old) {
    if (kind !== 'Deployment') event('Normal', 'SuccessfulCreate', owner, `create Pod ${pod.name} in ${kind} ${name} successful`, at);
    if (pod.fate === 'pending') event('Warning', 'FailedScheduling', pod, '0/4 nodes are available: 1 node(s) had untolerated taint, 3 Insufficient memory.', at);
    else { event('Normal', 'Scheduled', pod, `Successfully assigned ${ns}/${pod.name} to ${pod.node}`, at); event('Normal', 'Pulled', pod, `Container image "${pod.image}" already present on machine`, at + 1000); event('Normal', 'Started', pod, `Started container ${name}`, pod.ready - 500); }
  }
  return pod;
}
function endPod(pod, at) { if (pod.ends) return; pod.ends = at + 3000; pod.deleted = at; if (pod.node) event('Normal', 'Killing', pod, `Stopping container ${pod.owner?.name ?? pod.name}`, at); }

for (const [kind, ns, name, replicas, image, port, cpu, mem, log, old, young] of WORK) {
  const owner = { kind, ns, name, replicas, port, cpu, mem, log, at: born - old, labels: { app: name }, revisions: [] };
  owners.push(owner);
  if (kind === 'Deployment') revision(owner, image.replace(/\d+$/, (n) => Math.max(0, n - 1)), born - young - 20 * DAY);
  revision(owner, image, born - young);
  for (let i = 0; i < replicas; i++) addPod(owner, born - young + i * 7000, true);
}
const ownerOf = (kind, name) => owners.find((o) => o.kind === kind && o.name === name);
{
  // a rollout that is stuck, a pod that finds no room, and one on its own
  const checkout = ownerOf('Deployment', 'checkout');
  revision(checkout, BROKEN, born - 3.2 * HOUR);
  Object.assign(addPod(checkout, born - 3.2 * HOUR, true), { restarts: 41, restarted: born - 14000 });
  Object.assign(pods.find((p) => p.fate === 'pending'), { at: born - 4 * MIN });
  for (const [name, i, n] of [['api', 1, 1], ['worker', 0, 7], ['payments', 1, 2]]) { const p = pods.filter((x) => x.owner.name === name)[i]; p.restarts = n; p.restarted = born - (n + 2) * 5.3 * HOUR; }
  pods.push({ ns: 'default', name: POD, labels: { run: POD }, image: 'shop/edge:1.4.2', cpu: 900, mem: 128, port: 8080, log: POD, at: born - 6.1 * DAY, ready: 0, node: 'worker-2', ip: '10.244.2.9', seed: 5, restarts: 0, fate: 'run' });
  for (const [name, port, cpu, mem] of [['etcd', 2379, 100, 100], ['kube-apiserver', 6443, 250, 512], ['kube-controller-manager', 10257, 200, 128], ['kube-scheduler', 10259, 100, 64]]) pods.push({ ns: 'kube-system', name: `${name}-control-1`, labels: { component: name, tier: 'control-plane' }, image: `${name}:v1.32.1`, cpu, mem, port, log: 'klog', at: born - 64 * DAY, ready: 0, node: 'control-1', ip: '10.0.1.10', seed: 9, restarts: name === 'etcd' ? 0 : 2, restarted: born - 30 * DAY, fate: 'run' });
}
const midnight = (() => { const t = new Date(born); t.setUTCHours(2, 0, 0, 0); return t > born ? t - DAY : +t; })();
const jobs = [2, 1, 0].map((back) => {
  const at = midnight - back * DAY, name = `nightly-report-${Math.floor(at / MIN)}`, job = { kind: 'Job', ns: 'default', name, at, took: 34 + back * 5, image: 'shop/report:1.2.0', labels: { app: 'nightly-report' } };
  pods.push({ ns: 'default', job, name: `${name}-${letters(5)}`, labels: { app: 'nightly-report', 'job-name': name }, image: job.image, cpu: 100, mem: 128, log: 'report', at, ready: at + 3000, node: 'worker-3', ip: `10.244.3.${ip++}`, seed: 60 + back, restarts: 0, fate: 'done' });
  return job;
});
const things = (kind, list) => list.map((o) => ({ kind, ns: 'default', at: born - (o.days ?? 212) * DAY, ...o }));
const services = things('Service', [
  ...owners.filter((o) => o.port && o.kind !== 'DaemonSet' && o.name !== 'ingress-nginx-controller').map((o) => ({ ns: o.ns, name: o.name === 'coredns' ? 'kube-dns' : o.name, type: 'ClusterIP', ip: `10.96.${d.int(2, 250)}.${d.int(2, 250)}`, ports: o.name === 'coredns' ? [[53, 'UDP'], [53, 'TCP'], [9153, 'TCP']] : [[o.port, 'TCP']], app: o.name, labels: { app: o.name } })),
  { name: 'kubernetes', type: 'ClusterIP', ip: '10.96.0.1', ports: [[443, 'TCP']], labels: { component: 'apiserver' } },
  { ns: 'ingress-nginx', name: 'ingress-nginx-controller', type: 'LoadBalancer', ip: '10.96.88.14', out: '203.0.113.80', ports: [[80, 'TCP', 31080], [443, 'TCP', 31443]], app: 'ingress-nginx-controller', labels: { app: 'ingress-nginx-controller' } },
]);
const store = {
  services,
  ingresses: things('Ingress', [{ name: 'shop', hosts: ['shop.example.com', 'api.shop.example.com'], to: ['web', 'api'] }, { ns: 'monitoring', name: 'grafana', hosts: ['grafana.example.com'], to: ['grafana'], days: 150 }]),
  configmaps: things('ConfigMap', [{ name: 'api-config', data: { LOG_LEVEL: 'info', DB_HOST: 'postgres', CACHE_HOST: 'redis' } }, { name: 'checkout-config', data: { API_URL: 'http://api:8080', TIMEOUT: '30s' } }, { name: 'web-config', data: { 'nginx.conf': 'worker_processes auto;\nevents {}\n' } }, { ns: 'kube-system', name: 'coredns', data: { Corefile: '.:53 {\n  forward . 1.1.1.1\n  cache 30\n}\n' } }, { ns: 'monitoring', name: 'prometheus', data: { 'prometheus.yml': 'global:\n  scrape_interval: 15s\n' }, days: 150 }]),
  secrets: things('Secret', [{ name: 'postgres', type: 'Opaque', data: { user: btoa('app'), password: btoa('made up for this page') } }, { name: 'shop-tls', type: 'kubernetes.io/tls', data: { 'tls.crt': btoa('not a certificate'), 'tls.key': btoa('not a key') }, days: 41 }, { ns: 'monitoring', name: 'grafana-admin', type: 'Opaque', data: { password: btoa('made up as well') }, days: 150 }]),
  volumes: things('PersistentVolumeClaim', [{ name: 'data-postgres-0', size: '100Gi' }, { name: 'data-redis-0', size: '10Gi' }, { ns: 'monitoring', name: 'data-prometheus-0', size: '200Gi', days: 150 }]).map((o) => ({ ...o, volume: `pvc-${uid()}` })),
  cronjobs: things('CronJob', [{ name: 'nightly-report', schedule: '0 2 * * *', days: 120, image: 'shop/report:1.2.0' }]),
  hpas: things('HorizontalPodAutoscaler', [{ name: 'api', min: 3, max: 10, target: 70, days: 80 }, { name: 'web', min: 4, max: 12, target: 60, days: 80 }]),
};
event('Warning', 'ProgressDeadlineExceeded', ownerOf('Deployment', 'checkout'), 'ReplicaSet of checkout has timed out progressing.', born - 3 * HOUR);
{ const p = pods.find((x) => x.fate === 'pending'); event('Warning', 'FailedScheduling', p, '0/4 nodes are available: 1 node(s) had untolerated taint, 3 Insufficient memory.', born - 4 * MIN); }
{ const p = pods.find((x) => x.fate === 'crash'); event('Warning', 'BackOff', p, `Back-off restarting failed container checkout in pod ${p.name}`, born - 14000, 870); }

// ---- time
const CYCLE = 24000; // a broken pod runs 3 s, has failed for 2, and waits
function state(p, now) {
  if (p.fate === 'done') return { text: 'Completed', phase: 'Succeeded', ready: false };
  if (p.ends) return { text: 'Terminating', phase: 'Running', ready: false };
  if (p.fate === 'pending') return { text: 'Pending', phase: 'Pending', ready: false };
  if (now < p.at + 900) return { text: 'Pending', phase: 'Pending', ready: false };
  if (now < p.ready) return { text: 'ContainerCreating', phase: 'Pending', ready: false };
  if (p.fate === 'crash') { const at = (now - p.ready) % CYCLE; return { text: at < 3000 ? 'Running' : at < 5000 ? 'Error' : 'CrashLoopBackOff', phase: 'Running', ready: false }; }
  return { text: 'Running', phase: 'Running', ready: true };
}
let last = born;
/** Have the broken pods wait between two restarts, for the demo: when it lists them does not decide what it finds. */
export function settle() {
  advance();
  for (const p of pods) if (p.fate === 'crash' && p.at < born) { p.ready -= (14000 - ((last - p.ready) % CYCLE) + CYCLE) % CYCLE; p.turns = Math.floor((last - p.ready) / CYCLE); p.restarted = last - 14000; }
}
/** Bring the cluster up to now, as its controllers would have. */
function advance() {
  const now = Date.now(), by = Math.max(250, (now - last) / 400);
  while (last < now) {
    last = Math.min(now, last + by);
    for (const p of pods) {
      if (p.fate !== 'crash' || p.ends) continue;
      const turns = Math.floor((last - p.ready) / CYCLE);
      p.turns ??= p.at < born ? turns : 0;
      if (turns > p.turns) {
        p.restarts += turns - p.turns; p.turns = turns; p.restarted = last;
        const e = events.find((x) => x.on === p.name && x.reason === 'BackOff');
        if (e) { e.last = last; e.count++; } else event('Warning', 'BackOff', p, `Back-off restarting failed container ${p.owner.name} in pod ${p.name}`, last);
      }
    }
    for (let i = pods.length - 1; i >= 0; i--) if (pods[i].ends <= last) { pods[i].gone = true; pods.splice(i, 1); }
    for (const o of owners) {
      const mine = pods.filter((p) => p.owner === o), live = mine.filter((p) => !p.ends), fresh = live.filter((p) => p.rev === o.rev), stale = live.filter((p) => p.rev !== o.rev);
      const up = (p) => state(p, last).ready;
      if (o.kind !== 'Deployment') {
        // one at a time, and a name is free again when its pod has gone
        if (mine.length < o.replicas) addPod(o, last);
        else if (live.length > o.replicas) endPod(live.at(-1), last);
        else if (stale.length && live.every(up) && live.length === mine.length) endPod(stale.at(-1), last);
      } else if (!stale.length && live.length > o.replicas) endPod([...live].sort((a, b) => up(a) - up(b) || b.at - a.at)[0], last);
      else if (live.length < o.replicas && fresh.length < o.replicas) addPod(o, last);
      else if (stale.length && fresh.length < o.replicas && live.length < o.replicas + 1) addPod(o, last);
      else if (stale.length && (fresh.every(up) || live.length > o.replicas + 1) && live.length > o.replicas) endPod(stale[0], last);
    }
  }
  return now;
}
const podsOf = (o) => pods.filter((p) => p.owner === o && !p.ends);
const counts = (o, now) => { const all = podsOf(o); return { all: all.length, ready: all.filter((p) => state(p, now).ready).length, fresh: all.filter((p) => p.rev === o.rev).length }; };
const wave = (seed, now) => 0.75 + 0.25 * Math.sin(seed + now / 9000) + 0.12 * Math.sin(seed * 3 + now / 2300);
const use = (p, now) => (state(p, now).ready ? { cpu: Math.max(1, Math.round(p.cpu * 0.5 * wave(p.seed, now))), mem: Math.max(4, Math.round(p.mem * (0.62 + 0.05 * wave(p.seed + 1, now)))) } : undefined);

// ---- the kinds: how each is listed, and what it looks like as an object
const container = (o) => ({ name: o.owner?.name ?? o.job?.labels.app ?? o.name, image: o.image, ...(o.port && { ports: [{ containerPort: o.port, protocol: 'TCP' }] }), resources: { requests: { cpu: `${o.cpu}m`, memory: `${o.mem}Mi` }, limits: { memory: `${o.mem * 2}Mi` } } });
const template = (o) => ({ metadata: { labels: o.labels }, spec: { containers: [container({ ...o, owner: o, image: o.rev.image })] } });
const ports = (s) => s.ports.map(([n, proto, node]) => `${n}${node ? `:${node}` : ''}/${proto}`).join(',');
const all = (kind) => () => owners.filter((o) => o.kind === kind);
const images = ['IMAGES', (o) => o.rev.image, 1], containers = ['CONTAINERS', (o) => o.name, 1], selector = ['SELECTOR', (o) => `app=${o.name}`, 1];
const NAME = ['NAME', (o) => o.name], AGE = ['AGE', (o, now) => age(now - o.at)];

const podObject = (p, now) => {
  const s = state(p, now), c = container(p), started = iso(p.restarted ?? Math.max(p.ready, p.at));
  const wait = s.text === 'CrashLoopBackOff' ? { waiting: { reason: s.text, message: 'back-off 5m0s restarting failed container' } } : s.text === 'ContainerCreating' ? { waiting: { reason: s.text } } : s.text === 'Completed' ? { terminated: { exitCode: 0, reason: 'Completed', startedAt: started, finishedAt: iso(p.at + p.job.took * 1000) } } : s.text === 'Error' ? { terminated: { exitCode: 1, reason: 'Error' } } : { running: { startedAt: started } };
  const parent = p.job ?? (p.owner?.kind === 'Deployment' ? { kind: 'ReplicaSet', name: `${p.owner.name}-${p.rev.hash}`, uid: (p.rev.uid ??= uid()) } : p.owner);
  return {
    apiVersion: 'v1', kind: 'Pod',
    metadata: { ...meta(p), ...(p.deleted && { deletionTimestamp: iso(p.deleted) }), ...(parent && { ownerReferences: [{ apiVersion: p.job ? 'batch/v1' : 'apps/v1', kind: parent.kind, name: parent.name, uid: (parent.uid ??= uid()), controller: true }] }) },
    spec: { containers: [c], ...(p.node && { nodeName: p.node }), restartPolicy: p.job ? 'Never' : 'Always', serviceAccountName: 'default' },
    status: {
      phase: s.phase, conditions: p.node ? [{ type: 'PodScheduled', status: 'True' }, { type: 'Ready', status: s.ready ? 'True' : 'False' }] : [{ type: 'PodScheduled', status: 'False', reason: 'Unschedulable', message: '3 Insufficient memory' }],
      ...(p.node && { hostIP: NODES.find((n) => n.name === p.node).ip, podIP: p.ip, startTime: iso(p.at), containerStatuses: [{ name: c.name, image: p.image, ready: s.ready, restartCount: p.restarts, state: wait }] }), qosClass: 'Burstable',
    },
  };
};
const workObject = (o, now) => {
  const c = counts(o, now);
  return {
    apiVersion: 'apps/v1', kind: o.kind, metadata: { ...meta(o), ...(o.kind === 'Deployment' && { annotations: { 'deployment.kubernetes.io/revision': String(o.rev.number) } }) },
    spec: { ...(o.kind !== 'DaemonSet' && { replicas: o.replicas }), selector: { matchLabels: { app: o.name } }, template: template(o) },
    status: o.kind === 'DaemonSet' ? { desiredNumberScheduled: o.replicas, currentNumberScheduled: c.all, numberReady: c.ready } : { replicas: c.all, readyReplicas: c.ready, updatedReplicas: c.fresh, ...(o.kind === 'Deployment' && { availableReplicas: c.ready, unavailableReplicas: c.all - c.ready }) },
  };
};
const plain = (apiVersion, more) => (o, now) => ({ apiVersion, kind: o.kind, metadata: meta(o), ...more(o, now) });
const sets = () => owners.filter((o) => o.kind === 'Deployment').flatMap((o) => o.revisions.map((r) => ({ kind: 'ReplicaSet', ns: o.ns, name: `${o.name}-${r.hash}`, at: r.at, owner: o, rev: r, uid: (r.uid ??= uid()), labels: { app: o.name, 'pod-template-hash': r.hash }, pods: podsOf(o).filter((p) => p.rev === r) })));
const load = (o, now) => { const l = podsOf(ownerOf('Deployment', o.name) ?? {}).map((p) => use(p, now)?.cpu ?? 0); const req = ownerOf('Deployment', o.name)?.cpu ?? 1; return Math.round((100 * l.reduce((a, b) => a + b, 0)) / Math.max(1, l.length * req)); };

const KINDS = {
  pods: { of: ['pod', 'po'], kind: 'Pod', list: () => pods, cols: [NAME, ['READY', (p, now) => `${state(p, now).ready ? 1 : 0}/1`], ['STATUS', (p, now) => state(p, now).text], ['RESTARTS', (p, now) => (p.restarts && p.restarted ? `${p.restarts} (${age(now - p.restarted)} ago)` : p.restarts)], AGE, ['IP', (p) => p.ip ?? '<none>', 1], ['NODE', (p) => p.node ?? '<none>', 1], ['NOMINATED NODE', () => '<none>', 1], ['READINESS GATES', () => '<none>', 1]], object: podObject },
  deployments: { of: ['deployment', 'deploy'], group: 'apps', kind: 'Deployment', list: all('Deployment'), cols: [NAME, ['READY', (o, now) => `${counts(o, now).ready}/${o.replicas}`], ['UP-TO-DATE', (o, now) => counts(o, now).fresh], ['AVAILABLE', (o, now) => counts(o, now).ready], AGE, containers, images, selector], object: workObject },
  replicasets: { of: ['replicaset', 'rs'], group: 'apps', kind: 'ReplicaSet', list: sets, cols: [NAME, ['DESIRED', (o) => o.pods.length], ['CURRENT', (o) => o.pods.length], ['READY', (o, now) => o.pods.filter((p) => state(p, now).ready).length], AGE, ['CONTAINERS', (o) => o.owner.name, 1], images, ['SELECTOR', (o) => `app=${o.owner.name},pod-template-hash=${o.rev.hash}`, 1]], object: plain('apps/v1', (o, now) => ({ spec: { replicas: o.pods.length, template: template({ ...o.owner, rev: o.rev }) }, status: { replicas: o.pods.length, readyReplicas: o.pods.filter((p) => state(p, now).ready).length } })) },
  statefulsets: { of: ['statefulset', 'sts'], group: 'apps', kind: 'StatefulSet', list: all('StatefulSet'), cols: [NAME, ['READY', (o, now) => `${counts(o, now).ready}/${o.replicas}`], AGE, containers, images], object: workObject },
  daemonsets: { of: ['daemonset', 'ds'], group: 'apps', kind: 'DaemonSet', list: all('DaemonSet'), cols: [NAME, ['DESIRED', (o) => o.replicas], ['CURRENT', (o, now) => counts(o, now).all], ['READY', (o, now) => counts(o, now).ready], ['UP-TO-DATE', (o, now) => counts(o, now).fresh], ['AVAILABLE', (o, now) => counts(o, now).ready], ['NODE SELECTOR', () => 'kubernetes.io/os=linux'], AGE, containers, images, selector], object: workObject },
  jobs: { of: ['job'], group: 'batch', kind: 'Job', list: () => jobs, cols: [NAME, ['STATUS', () => 'Complete'], ['COMPLETIONS', () => '1/1'], ['DURATION', (o) => age(o.took * 1000)], AGE, ['CONTAINERS', () => 'nightly-report', 1], ['IMAGES', (o) => o.image, 1]], object: plain('batch/v1', (o) => ({ spec: { completions: 1, parallelism: 1, backoffLimit: 6 }, status: { succeeded: 1, startTime: iso(o.at), completionTime: iso(o.at + o.took * 1000) } })) },
  cronjobs: { of: ['cronjob', 'cj'], group: 'batch', kind: 'CronJob', list: () => store.cronjobs, cols: [NAME, ['SCHEDULE', (o) => o.schedule], ['TIMEZONE', () => '<none>'], ['SUSPEND', () => 'False'], ['ACTIVE', () => 0], ['LAST SCHEDULE', (_, now) => age(now - midnight)], AGE, ['IMAGES', (o) => o.image, 1]], object: plain('batch/v1', (o) => ({ spec: { schedule: o.schedule, suspend: false }, status: { lastScheduleTime: iso(midnight) } })) },
  services: { of: ['service', 'svc'], kind: 'Service', list: () => services, cols: [NAME, ['TYPE', (o) => o.type], ['CLUSTER-IP', (o) => o.ip], ['EXTERNAL-IP', (o) => o.out ?? '<none>'], ['PORT(S)', ports], AGE, ['SELECTOR', (o) => (o.app ? `app=${o.app}` : '<none>'), 1]], object: plain('v1', (o) => ({ spec: { type: o.type, clusterIP: o.ip, ports: o.ports.map(([port, protocol, nodePort]) => ({ port, protocol, targetPort: port, ...(nodePort && { nodePort }) })), ...(o.app && { selector: { app: o.app } }) }, status: { loadBalancer: o.out ? { ingress: [{ ip: o.out }] } : {} } })) },
  endpoints: { of: ['ep'], kind: 'Endpoints', list: () => services.map((s) => ({ ...s, kind: 'Endpoints' })), cols: [NAME, ['ENDPOINTS', (o, now) => { const e = o.app ? pods.filter((p) => p.owner?.name === o.app && state(p, now).ready).map((p) => `${p.ip}:${o.ports[0][0]}`) : ['10.0.1.10:6443']; return e.length > 3 ? `${e.slice(0, 3).join(',')} + ${e.length - 3} more...` : e.join(',') || '<none>'; }], AGE], object: plain('v1', (o, now) => ({ subsets: [{ addresses: pods.filter((p) => p.owner?.name === o.app && state(p, now).ready).map((p) => ({ ip: p.ip, nodeName: p.node })), ports: o.ports.map(([port, protocol]) => ({ port, protocol })) }] })) },
  ingresses: { of: ['ingress', 'ing'], group: 'networking.k8s.io', kind: 'Ingress', list: () => store.ingresses, cols: [NAME, ['CLASS', () => 'nginx'], ['HOSTS', (o) => o.hosts.join(',')], ['ADDRESS', () => '203.0.113.80'], ['PORTS', () => '80, 443'], AGE], object: plain('networking.k8s.io/v1', (o) => ({ spec: { ingressClassName: 'nginx', rules: o.hosts.map((host, i) => ({ host, http: { paths: [{ path: '/', pathType: 'Prefix', backend: { service: { name: o.to[i] } } }] } })) }, status: { loadBalancer: { ingress: [{ ip: '203.0.113.80' }] } } })) },
  configmaps: { of: ['configmap', 'cm'], kind: 'ConfigMap', list: () => store.configmaps, cols: [NAME, ['DATA', (o) => Object.keys(o.data).length], AGE], object: plain('v1', (o) => ({ data: o.data })) },
  secrets: { of: ['secret'], kind: 'Secret', list: () => store.secrets, cols: [NAME, ['TYPE', (o) => o.type], ['DATA', (o) => Object.keys(o.data).length], AGE], object: plain('v1', (o) => ({ type: o.type, data: o.data })) },
  persistentvolumeclaims: { of: ['persistentvolumeclaim', 'pvc'], kind: 'PersistentVolumeClaim', list: () => store.volumes, cols: [NAME, ['STATUS', () => 'Bound'], ['VOLUME', (o) => o.volume], ['CAPACITY', (o) => o.size], ['ACCESS MODES', () => 'RWO'], ['STORAGECLASS', () => 'fast'], AGE], object: plain('v1', (o) => ({ spec: { accessModes: ['ReadWriteOnce'], resources: { requests: { storage: o.size } }, storageClassName: 'fast', volumeName: o.volume }, status: { phase: 'Bound', capacity: { storage: o.size } } })) },
  persistentvolumes: { of: ['persistentvolume', 'pv'], bare: 1, kind: 'PersistentVolume', list: () => store.volumes.map((o) => ({ ...o, kind: 'PersistentVolume', name: o.volume, claim: `${o.ns}/${o.name}`, ns: undefined, uid: undefined })), cols: [NAME, ['CAPACITY', (o) => o.size], ['ACCESS MODES', () => 'RWO'], ['RECLAIM POLICY', () => 'Delete'], ['STATUS', () => 'Bound'], ['CLAIM', (o) => o.claim], ['STORAGECLASS', () => 'fast'], AGE], object: plain('v1', (o) => ({ spec: { capacity: { storage: o.size }, accessModes: ['ReadWriteOnce'], storageClassName: 'fast' }, status: { phase: 'Bound' } })) },
  horizontalpodautoscalers: { of: ['horizontalpodautoscaler', 'hpa'], group: 'autoscaling', kind: 'HorizontalPodAutoscaler', list: () => store.hpas, cols: [NAME, ['REFERENCE', (o) => `Deployment/${o.name}`], ['TARGETS', (o, now) => `cpu: ${load(o, now)}%/${o.target}%`], ['MINPODS', (o) => o.min], ['MAXPODS', (o) => o.max], ['REPLICAS', (o) => ownerOf('Deployment', o.name)?.replicas ?? 0], AGE], object: plain('autoscaling/v2', (o, now) => ({ spec: { minReplicas: o.min, maxReplicas: o.max, scaleTargetRef: { kind: 'Deployment', name: o.name } }, status: { currentReplicas: ownerOf('Deployment', o.name)?.replicas ?? 0, currentCPUUtilizationPercentage: load(o, now) } })) },
  nodes: { of: ['node', 'no'], bare: 1, kind: 'Node', list: () => NODES.map((n) => ({ kind: 'Node', ...n, at: born - n.age, labels: { 'kubernetes.io/hostname': n.name, 'kubernetes.io/os': 'linux' } })), cols: [NAME, ['STATUS', () => 'Ready'], ['ROLES', (o) => o.roles], AGE, ['VERSION', () => 'v1.32.1'], ['INTERNAL-IP', (o) => o.ip, 1], ['EXTERNAL-IP', () => '<none>', 1], ['OS-IMAGE', () => 'Debian GNU/Linux 12 (bookworm)', 1], ['KERNEL-VERSION', () => '6.1.0-28-amd64', 1], ['CONTAINER-RUNTIME', () => 'containerd://1.7.24', 1]], object: plain('v1', (o) => ({ status: { capacity: { cpu: String(o.cpu), memory: `${o.mem}Gi`, pods: '110' }, addresses: [{ type: 'InternalIP', address: o.ip }, { type: 'Hostname', address: o.name }], conditions: [{ type: 'Ready', status: 'True', reason: 'KubeletReady' }], nodeInfo: { kubeletVersion: 'v1.32.1', osImage: 'Debian GNU/Linux 12 (bookworm)', architecture: 'amd64' } } })) },
  namespaces: { of: ['namespace', 'ns'], bare: 1, kind: 'Namespace', list: () => NAMESPACES.map((name) => ({ kind: 'Namespace', name, at: born - 212 * DAY })), cols: [NAME, ['STATUS', () => 'Active'], AGE], object: plain('v1', () => ({ status: { phase: 'Active' } })) },
  storageclasses: { of: ['storageclass', 'sc'], bare: 1, group: 'storage.k8s.io', kind: 'StorageClass', list: () => [{ kind: 'StorageClass', name: 'fast', at: born - 212 * DAY }], cols: [NAME, ['PROVISIONER', () => 'disk.example.com'], ['RECLAIMPOLICY', () => 'Delete'], ['VOLUMEBINDINGMODE', () => 'WaitForFirstConsumer'], ['ALLOWVOLUMEEXPANSION', () => 'true'], AGE], object: plain('storage.k8s.io/v1', () => ({ provisioner: 'disk.example.com', reclaimPolicy: 'Delete' })) },
  events: { of: ['event', 'ev'], kind: 'Event', list: () => [...events].sort((a, b) => a.last - b.last), cols: [['LAST SEEN', (e, now) => age(now - e.last)], ['TYPE', (e) => e.type], ['REASON', (e) => e.reason], ['OBJECT', (e) => `${e.kind.toLowerCase()}/${e.on}`], ['COUNT', (e) => e.count, 1], ['MESSAGE', (e) => e.message]], object: (e) => ({ apiVersion: 'v1', kind: 'Event', metadata: { name: e.name, namespace: e.ns, creationTimestamp: iso(e.first) }, type: e.type, reason: e.reason, message: e.message, count: e.count, involvedObject: { kind: e.kind, name: e.on, namespace: e.ns }, firstTimestamp: iso(e.first), lastTimestamp: iso(e.last) }) },
};
const ALL = ['pods', 'services', 'daemonsets', 'deployments', 'replicasets', 'statefulsets', 'horizontalpodautoscalers', 'cronjobs', 'jobs'];
const kindOf = (word) => { const w = word.toLowerCase().replace(/\..*/, ''); return Object.keys(KINDS).find((k) => k === w || KINDS[k].of.includes(w)) ?? fail(`error: the server doesn't have a resource type "${word}"`); };
const missing = (kind, name) => fail(`Error from server (NotFound): ${kind}${KINDS[kind].group ? `.${KINDS[kind].group}` : ''} "${name}" not found`);

// ---- output
const table = (rows) => { const wide = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length))); return rows.map((r) => r.map((c, i) => (i === r.length - 1 ? String(c) : String(c).padEnd(wide[i]))).join('   ')); };
const text = (l) => (l.length ? `${l.join('\n')}\n` : '');
function yaml(v, pad = '') {
  if (v === null || typeof v !== 'object') {
    if (typeof v !== 'string') return ` ${v}\n`;
    if (v.includes('\n')) return ` |\n${v.replace(/\n$/, '').split('\n').map((l) => `${pad}${l}\n`).join('')}`;
    return ` ${v === '' || /^[\d.*&!|>%@`{[\-]|: |^(true|false|null|yes|no|on|off)$| #/i.test(v) && !/^[\d.]+[A-Za-z:/][^ ]*$|^\d+\.\d+\.\d+\.\d+$/.test(v) || /^\d{4}-/.test(v) ? JSON.stringify(v) : v}\n`;
  }
  const list = Array.isArray(v), parts = Object.entries(v).filter(([, x]) => x !== undefined);
  if (!parts.length) return list ? ' []\n' : ' {}\n';
  if (list) return `\n${v.map((x) => (x && typeof x === 'object' ? `${pad}-${yaml(x, `${pad}  `).replace(/^\n\s*/, ' ')}` : `${pad}-${yaml(x, `${pad}  `)}`)).join('')}`;
  return `\n${parts.map(([k, x]) => `${pad}${k}:${yaml(x, Array.isArray(x) ? pad : `${pad}  `)}`).join('')}`;
}
/** `{.items[*].metadata.name}`, and the rest of the text as it is. */
function jsonPath(form, object) {
  const show = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''));
  if (/\{\s*(range|end)\b/.test(form)) {
    const m = /^(.*?)\{\s*range\s+([^}]+)\}(.*)\{\s*end\s*\}(.*)$/s.exec(form);
    if (!m) fail('error: a range needs its {end}');
    return m[1] + path(m[2], object).map((v) => jsonPath(m[3], v)).join('') + m[4];
  }
  return form.replace(/\{([^}]*)\}/g, (_, p) => (/^\s*"/.test(p) ? JSON.parse(p.trim()) : path(p, object).map(show).join(' ')));
}
const path = (p, object) => jq(`${/^\s*[.[]/.test(p) ? '' : '.'}${p.trim().replace(/^\$/, '').replace(/\[\*\]/g, '[]').replace(/\\\./g, '\u0002').replace(/\.([\w-]*[\u0002\-/][\w\u0002\-/]*)/g, (_, k) => `["${k.replace(/\u0002/g, '.')}"]`)}`)(object);

// ---- the command line
const VALUES = { n: 'namespace', o: 'output', l: 'selector', c: 'container', f: 'follow' };
const WITH = ['namespace', 'output', 'selector', 'container', 'field-selector', 'sort-by', 'tail', 'since', 'replicas', 'image', 'context', 'limit', 'timeout', 'to-revision', 'grace-period', 'max-log-requests', 'filename'];
const FLAGS = { A: 'all-namespaces', w: 'watch', p: 'previous', L: 'label-columns' };
const KNOWN = ['all-namespaces', 'watch', 'watch-only', 'previous', 'follow', 'show-labels', 'no-headers', 'timestamps', 'prefix', 'all-containers', 'all', 'force', 'now', 'containers', 'ignore-not-found', 'help', 'client'];
function read(args) {
  const words = [], flags = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a[0] !== '-' || a === '-') { words.push(a); continue; }
    let [, name, value] = /^--([^=]+)(?:=(.*))?$/s.exec(a) ?? [];
    if (name === undefined) { name = VALUES[a[1]] ?? FLAGS[a[1]] ?? fail(`error: unknown shorthand flag: '${a[1]}' in ${a}`); if (a.length > 2) { if (WITH.includes(name)) value = a.slice(2).replace(/^=/, ''); else for (const c of a.slice(2)) flags[FLAGS[c] ?? VALUES[c]] = true; } }
    if (WITH.includes(name)) flags[name] = value ?? args[++i] ?? fail(`error: flag needs an argument: ${a}`);
    else if (KNOWN.includes(name)) flags[name] = value !== 'false';
    else fail(`error: unknown flag: ${a}`);
  }
  const ns = flags.namespace ?? 'default';
  return { words, flags, ns, every: !!flags['all-namespaces'] };
}
const labelled = (sel) => { const tests = sel.split(',').map((s) => { const m = /^([^=!]+)(!=|==?)(.*)$/.exec(s.trim()); return m ? (l) => (l[m[1]] === m[3]) === (m[2] !== '!=') : (l) => s.trim() in l; }); return (o) => tests.every((t) => t(o.labels ?? {})); };
function pick(kind, names, { flags, ns, every }, now) {
  const k = KINDS[kind];
  let found = k.list().filter((o) => k.bare || every || o.ns === ns);
  if (names.length) found = names.map((n) => found.find((o) => o.name === n) ?? missing(kind, n));
  if (flags.selector) found = found.filter(labelled(flags.selector));
  if (flags['field-selector']) for (const s of flags['field-selector'].split(',')) { const m = /^([^=!]+)(!=|==?)(.*)$/.exec(s) ?? fail(`error: "${s}" is not a field selector`); found = found.filter((o) => (String(path(`.${m[1]}`, k.object(o, now))[0]) === m[3]) === (m[2] !== '!=')); }
  if (flags['sort-by']) { const p = flags['sort-by'].replace(/^\{|\}$/g, ''), key = (o) => path(p, k.object(o, now))[0] ?? ''; found = [...found].sort((a, b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; }); } else if (kind !== 'events' && !names.length) found = [...found].sort((a, b) => (a.ns ?? '').localeCompare(b.ns ?? '') || a.name.localeCompare(b.name));
  return found;
}
const columns = (kind, o, now, { flags, every }, prefix) => {
  const k = KINDS[kind], row = k.cols.filter((c) => !c[2] || flags.output === 'wide').map((c) => (o ? c[1](o, now) : c[0]));
  if (o && prefix && kind !== 'events') row[0] = `${k.of[0]}${k.group ? `.${k.group}` : ''}/${row[0]}`;
  if (every && !k.bare) row.unshift(o ? o.ns : 'NAMESPACE');
  if (flags['show-labels']) row.push(o ? Object.entries(o.labels ?? {}).map((l) => l.join('=')).join(',') || '<none>' : 'LABELS');
  return row;
};

/** `type name name`, `type,type`, `type/name type/name` or `all`, as lists of [kind, names]. */
function targets(words) {
  if (!words.length) fail('error: You must specify the type of resource to get. "kubectl api-resources" lists them.');
  if (words[0].includes('/')) return words.map((w) => { const [t, n] = w.split('/'); return [kindOf(t), [n]]; });
  const kinds = words[0].split(',').flatMap((w) => (w === 'all' ? ALL : [kindOf(w)]));
  return kinds.map((k) => [k, words.slice(1)]);
}
function get(words, ask) {
  const now = advance(), { flags } = ask, wanted = targets(words), out = flags.output ?? '';
  if (flags.watch || flags['watch-only']) return watch(wanted[0], ask);
  const found = wanted.map(([k, names]) => [k, pick(k, names, ask, now)]).filter(([, l]) => l.length);
  const one = wanted.length === 1 && wanted[0][1].length === 1;
  if (out && out !== 'wide') {
    const objects = found.flatMap(([k, l]) => l.map((o) => KINDS[k].object(o, now)));
    const whole = one ? objects[0] : { apiVersion: 'v1', items: objects, kind: 'List', metadata: { resourceVersion: '' } };
    if (out === 'json') return `${JSON.stringify(whole, null, 4)}\n`;
    if (out === 'yaml') return yaml(whole).slice(1);
    if (out === 'name') return text(found.flatMap(([k, l]) => l.map((o) => `${KINDS[k].of[0]}${KINDS[k].group ? `.${KINDS[k].group}` : ''}/${o.name}`)));
    const [, how, form] = /^(jsonpath|custom-columns)=(.*)$/s.exec(out) ?? fail(`error: unable to match a printer suitable for the output format "${out}": here there are json, yaml, name, wide, jsonpath= and custom-columns=`);
    if (how === 'jsonpath') return `${jsonPath(form, whole)}\n`;
    const cols = form.split(',').map((c) => { const at = c.indexOf(':'); return at < 0 ? fail('error: custom-columns are NAME:.path,NAME:.path') : [c.slice(0, at), c.slice(at + 1)]; });
    return text(table([...(flags['no-headers'] ? [] : [cols.map((c) => c[0])]), ...objects.map((o) => cols.map(([, p]) => { const v = path(p, o).filter((x) => x !== null); return v.length ? v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : x)).join(',') : '<none>'; }))]));
  }
  if (!found.length) return KINDS[wanted[0][0]].bare || ask.every ? 'No resources found\n' : `No resources found in ${ask.ns} namespace.\n`;
  return found.map(([k, l]) => text(table([...(flags['no-headers'] ? [] : [columns(k, undefined, now, ask)]), ...l.map((o) => columns(k, o, now, ask, wanted.length > 1))]))).join('\n');
}
/** The table once, then a line for each change, without end. */
function watch([kind, names], ask) {
  let wide, seen;
  const key = (o) => `${o.ns}/${o.name}`, mark = (o, now) => JSON.stringify(kind === 'events' ? o.count : KINDS[kind].cols.filter((c) => c !== AGE && c[0] !== 'RESTARTS' && c[0] !== 'TARGETS').map((c) => c[1](o, now)).concat(o.restarts ?? 0));
  const line = (row) => row.map((c, i) => (i === row.length - 1 ? String(c) : String(c).padEnd(wide[i]))).join('   ');
  return {
    next() {
      const now = advance(), l = pick(kind, seen ? [] : names, ask, now).filter((o) => !names.length || names.includes(o.name));
      const before = seen;
      seen = new Map(l.map((o) => [key(o), mark(o, now)]));
      if (!before) { const rows = [columns(kind, undefined, now, ask), ...l.map((o) => columns(kind, o, now, ask))]; wide = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length))); return text((ask.flags['no-headers'] ? rows.slice(1) : rows).map(line)); }
      return text(l.filter((o) => before.get(key(o)) !== mark(o, now)).map((o) => line(columns(kind, o, now, ask))));
    },
  };
}
function describe(words, ask) {
  const now = advance(), title = (k) => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
  const tidy = (v) => (Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [title(k), tidy(x)])) : v);
  return targets(words).flatMap(([k, names]) => pick(k, names, ask, now).map((o) => {
    const { metadata: m, spec, status, ...rest } = KINDS[k].object(o, now);
    delete rest.apiVersion; delete rest.kind;
    if (k === 'secrets') rest.data = Object.fromEntries(Object.entries(o.data).map(([n, v]) => [n, `${atob(v).length} bytes`]));
    const head = [['Name:', m.name], ...(m.namespace ? [['Namespace:', m.namespace]] : []), ['Labels:', Object.entries(m.labels ?? {}).map((l) => l.join('=')).join(', ') || '<none>'], ['Created:', m.creationTimestamp], ...(m.ownerReferences ? [['Controlled By:', `${m.ownerReferences[0].kind}/${m.ownerReferences[0].name}`]] : [])];
    const mine = events.filter((e) => e.on === o.name && e.ns === o.ns).sort((a, b) => a.last - b.last);
    return `${table(head).join('\n')}${yaml({ ...(spec && { Spec: tidy(spec) }), ...(status && { Status: tidy(status) }), ...tidy(rest) })}Events:${mine.length ? `\n${table([['  Type', 'Reason', 'Age', 'Message'], ...mine.map((e) => [`  ${e.type}`, e.reason, `${age(now - e.last)}${e.count > 1 ? ` (x${e.count})` : ''}`, e.message])]).join('\n')}` : ' <none>'}\n`;
  })).join('\n\n');
}
function logs(words, ask, rate) {
  const now = advance(), { flags } = ask;
  let from;
  if (flags.selector) from = pick('pods', [], ask, now);
  else {
    if (!words.length) fail('error: logs needs a pod, for example: kubectl logs -f pod1234');
    const [t, n] = words[0].includes('/') ? words[0].split('/') : ['pod', words[0]], kind = kindOf(t);
    const [o] = pick(kind, [n], ask, now);
    from = kind === 'pods' ? [o] : kind === 'jobs' ? pods.filter((p) => p.job === o) : pods.filter((p) => p.owner === (o.owner ?? o)).slice(0, 1);
  }
  if (!from.length) fail(`No resources found in ${ask.ns} namespace.`);
  const names = flags.prefix || (flags.selector && from.length > 1);
  const one = (p) => {
    const s = state(p, now);
    if (s.text === 'Pending' || s.text === 'ContainerCreating') fail(`Error from server (BadRequest): container "${p.owner?.name ?? p.name}" in pod "${p.name}" is waiting to start: ${s.text}`);
    if (flags.previous && !p.restarts) fail(`Error from server (BadRequest): previous terminated container in pod "${p.name}" not found`);
    const write = p.name === POD ? podLog() : writer(p.fate === 'crash' ? 'crash' : p.log, p.seed);
    // no line is older than its pod
    const w = (n, end = Date.now(), gap) => { const all = write(p.at > born && gap === undefined ? Math.min(n, Math.ceil((end - p.at) / 700)) : n, end, gap), stamp = flags.timestamps ? `${new Date(end).toISOString()} ` : '', tag = names ? `[pod/${p.name}/${container(p).name}] ` : ''; return stamp || tag ? all.replace(/^(?=.)/gm, tag + stamp) : all; };
    const ends = p.fate === 'crash' || p.fate === 'done';
    return { write: w, ends, live: ends ? undefined : follow(w, p.name === POD ? rate : 12 + (p.seed % 40)) };
  };
  const all = from.map(one), tail = flags.tail === undefined || Number(flags.tail) < 0 ? (flags.selector ? 10 : 200) : Math.min(20000, Number(flags.tail) || 0);
  const first = (n) => all.map((l) => (n ? l.write(n, l.ends && from[0].job ? from[0].at + 34000 : undefined) : '')).join('');
  if (!flags.follow || all.every((l) => l.ends)) return first(tail);
  let started;
  return { next(n) { if (n && !started) { started = true; return first(flags.tail === undefined ? n : tail); } started = true; return all.map((l) => l.live?.next() ?? '').join(''); }, ease(to) { for (const l of all) l.live?.ease(to); } };
}
function change(verb, words, ask) {
  const now = advance(), { flags, ns } = ask;
  const scaled = (w) => targets(w).flatMap(([k, names]) => pick(k, names, ask, now).map((o) => (['Deployment', 'StatefulSet', 'DaemonSet'].includes(o.kind) ? o : fail(`error: ${k} cannot do that, a deployment can`))));
  const said = (o, what) => `${o.kind.toLowerCase()}.apps/${o.name} ${what}`;
  if (verb === 'scale') {
    const n = Number(flags.replicas);
    if (!Number.isInteger(n) || n < 0) fail('error: scale needs --replicas=NUMBER');
    if (n > 100) fail('error: the nodes of this page have room for 100 replicas');
    return text(scaled(words).map((o) => { if (o.kind === 'DaemonSet') fail('error: a daemonset has one pod on each node'); event('Normal', 'ScalingReplicaSet', o, `Scaled replica set ${o.name}-${o.rev.hash} from ${o.replicas} to ${n}`, now); o.replicas = n; return said(o, 'scaled'); }));
  }
  if (verb === 'delete') {
    if (flags.filename) fail('error: this cluster takes no files');
    const list = targets(words).flatMap(([k, names]) => { if (!names.length && !flags.all && !flags.selector) fail('error: resource(s) were provided, but no name was specified'); if (KINDS[k].bare || k === 'events' || k === 'replicasets' || k === 'endpoints') fail(`error: ${k} cannot be deleted here`); return pick(k, names, ask, now).map((o) => [k, o]); });
    return text(list.map(([k, o]) => {
      if (k === 'pods') endPod(o, now);
      else if (owners.includes(o)) { owners.splice(owners.indexOf(o), 1); podsOf(o).forEach((p) => endPod(p, now)); }
      else { const from = k === 'jobs' ? jobs : k === 'persistentvolumeclaims' ? store.volumes : k === 'horizontalpodautoscalers' ? store.hpas : store[k]; from.splice(from.indexOf(o), 1); if (k === 'jobs') pods.filter((p) => p.job === o).forEach((p) => endPod(p, now)); }
      return `${KINDS[k].of[0]}${KINDS[k].group ? `.${KINDS[k].group}` : ''} "${o.name}" deleted`;
    }));
  }
  if (verb === 'create') {
    if (kindOf(words[0] ?? '?') !== 'deployments' || !words[1] || !flags.image) fail('error: here it is: kubectl create deployment NAME --image=IMAGE [--replicas=3]');
    if (!/^[a-z0-9]([-a-z0-9]{0,38}[a-z0-9])?$/.test(words[1])) fail(`error: "${words[1]}" is not a name: lower case letters, digits and -`);
    if (!NAMESPACES.includes(ns)) fail(`Error from server (NotFound): namespaces "${ns}" not found`);
    if (owners.some((o) => o.kind === 'Deployment' && o.ns === ns && o.name === words[1])) fail(`error: failed to create deployment: deployments.apps "${words[1]}" already exists`);
    const o = { kind: 'Deployment', ns, name: words[1], replicas: Math.min(100, Number(flags.replicas ?? 1) || 0), port: 80, cpu: 100, mem: 128, log: /nginx|httpd|caddy/.test(flags.image) ? 'nginx' : /redis/.test(flags.image) ? 'redis' : /postgres/.test(flags.image) ? 'postgres' : 'logfmt', at: now, labels: { app: words[1] }, revisions: [] };
    revision(o, flags.image, now); owners.push(o);
    return `${said(o, 'created')}\n`;
  }
  if (verb === 'set') {
    const [what, ...rest] = words, pairs = rest.filter((w) => w.includes('=')), w = rest.filter((x) => !x.includes('='));
    if (what !== 'image' || !pairs.length || !w.length) fail('error: here it is: kubectl set image deployment/checkout checkout=shop/checkout:2.4.1');
    return text(scaled(w).map((o) => { const [name, image] = pairs[0].split('='); if (name !== o.name && name !== '*') fail(`error: unable to find container named "${name}"`); revision(o, image, now); return said(o, 'image updated'); }));
  }
  const [what, ...w] = words;
  if (what === 'restart') return text(scaled(w).map((o) => { revision(o, o.rev.image, now); return said(o, 'restarted'); }));
  if (what === 'undo') return text(scaled(w).map((o) => { const to = flags['to-revision'] ? o.revisions.find((r) => r.number === Number(flags['to-revision'])) : o.revisions.at(-2); if (!to) fail('error: no rollout history found'); o.revisions.splice(o.revisions.indexOf(to), 1); to.number = o.rev.number + 1; o.revisions.push(to); o.rev = to; return said(o, 'rolled back'); }));
  if (what === 'history') return scaled(w).map((o) => `${said(o, '').trim()}\n${text(table([['REVISION', 'IMAGE'], ...o.revisions.map((r) => [r.number, r.image])]))}`).join('\n');
  if (what === 'status') return text(scaled(w).map((o) => { const c = counts(o, now), stale = podsOf(o).some((p) => p.rev !== o.rev); return stale || c.ready < o.replicas ? `Waiting for deployment "${o.name}" rollout to finish: ${stale ? `${c.fresh} out of ${o.replicas} new replicas have been updated` : `${c.ready} of ${o.replicas} updated replicas are available`}...` : `deployment "${o.name}" successfully rolled out`; }));
  return fail('error: rollout has restart, undo, status and history');
}
function top(words, ask) {
  const now = advance(), kind = kindOf(words[0] ?? 'pods'), found = kind === 'nodes' ? [] : pick('pods', words.slice(1), { ...ask, flags: { ...ask.flags, 'sort-by': undefined } }, now).map((p) => [p, use(p, now)]).filter(([, u]) => u);
  let rows;
  if (kind === 'nodes') rows = NODES.map((n) => { const u = pods.filter((p) => p.node === n.name).map((p) => use(p, now)).filter(Boolean), cpu = 180 + u.reduce((a, x) => a + x.cpu, 0), mem = 1900 + u.reduce((a, x) => a + x.mem, 0); return [[n.name, `${cpu}m`, `${Math.round(cpu / n.cpu / 10)}%`, `${mem}Mi`, `${Math.round((100 * mem) / n.mem / 1024)}%`], cpu, mem]; });
  else if (kind === 'pods') rows = found.map(([p, u]) => [[...(ask.every ? [p.ns] : []), p.name, `${u.cpu}m`, `${u.mem}Mi`], u.cpu, u.mem]);
  else fail('error: top has pods and nodes');
  const by = ask.flags['sort-by'];
  if (by) rows.sort((a, b) => (by.includes('mem') ? b[2] - a[2] : b[1] - a[1]));
  const head = kind === 'nodes' ? ['NAME', 'CPU(cores)', 'CPU(%)', 'MEMORY(bytes)', 'MEMORY(%)'] : [...(ask.every ? ['NAMESPACE'] : []), 'NAME', 'CPU(cores)', 'MEMORY(bytes)'];
  return text(table([...(ask.flags['no-headers'] ? [] : [head]), ...rows.map((r) => r[0])]));
}
export const VERBS = ['api-resources', 'cluster-info', 'config', 'create', 'delete', 'describe', 'get', 'logs', 'rollout', 'scale', 'set', 'top', 'version'];
export const USAGE = `kubectl, on a made-up cluster that lives in this page:

  get TYPE [NAME]     -A, -n, -o wide|json|yaml|name, -l, -w, --sort-by, --show-labels
  describe TYPE NAME
  logs [-f] POD       also deploy/NAME, -l app=NAME, --tail, --previous
  top pods|nodes
  delete TYPE NAME
  scale deploy NAME --replicas=5
  rollout restart|undo|status|history deploy/NAME
  set image deploy/NAME NAME=IMAGE
  create deployment NAME --image=IMAGE

Types: ${Object.keys(KINDS).join(', ')}
Some of it is broken. See what "kubectl get pods" says, and mend it.
`;
/** One kubectl command: its output as text, or a stream. */
export function kubectl(args, rate) {
  const off = { exec: 'there is nothing to run inside these pods', apply: 'use create deployment, scale or set image', edit: 'use scale or set image', 'port-forward': 'nothing here opens a port', drain: 'the nodes stay as they are', cordon: 'the nodes stay as they are' }[args[0]];
  if (off) fail(`error: ${args[0]} is not in this made-up cluster: ${off}`);
  const ask = read(args), [verb, ...words] = ask.words;
  if (!verb || ask.flags.help || verb === 'help') return USAGE;
  if (verb === 'get') return get(words, ask);
  if (verb === 'describe') return describe(words, ask);
  if (verb === 'logs') return logs(words, ask, rate);
  if (verb === 'top') return top(words, ask);
  if (['scale', 'delete', 'create', 'set', 'rollout'].includes(verb)) return change(verb, words, ask);
  if (verb === 'version') return 'Client Version: v1.32.1\nKustomize Version: v5.5.0\nServer Version: v1.32.1\n';
  if (verb === 'cluster-info') return 'Kubernetes control plane is running at https://10.0.1.10:6443\nCoreDNS is running at https://10.0.1.10:6443/api/v1/namespaces/kube-system/services/kube-dns:dns/proxy\n';
  if (verb === 'config') return words[0] === 'current-context' ? 'shop\n' : words[0] === 'get-contexts' ? text(table([['CURRENT', 'NAME', 'CLUSTER', 'AUTHINFO', 'NAMESPACE'], ['*', 'shop', 'shop', 'ada', 'default']])) : fail('error: config has current-context and get-contexts here');
  if (verb === 'api-resources') return text(table([['NAME', 'SHORTNAMES', 'APIVERSION', 'NAMESPACED', 'KIND'], ...Object.entries(KINDS).map(([n, k]) => [n, k.of.filter((s) => s.length < 4 && s !== 'job').join(',') || (n === 'deployments' ? 'deploy' : ''), `${k.group ? `${k.group}/` : ''}v1`, !k.bare, k.kind])]));
  return fail(`error: ${verb} is not in this made-up cluster. "kubectl help" lists what is.`);
}
/** What may come after `said`, the words of a kubectl command so far. */
export function choices(said) {
  const [verb, ...rest] = said.slice(1), ns = said[said.lastIndexOf('-n') + 1];
  if (said.at(-1) === '-n') return NAMESPACES;
  if (said.at(-1) === '-o') return ['json', 'name', 'wide', 'yaml'];
  if (!verb) return VERBS;
  advance();
  const here = said.includes('-n') ? ns : 'default', names = (k) => KINDS[k].list().filter((o) => KINDS[k].bare || o.ns === here).map((o) => o.name), words = rest.filter((w, i) => w[0] !== '-' && rest[i - 1] !== '-n');
  if (verb === 'logs') return ['-f', ...names('pods')];
  if (verb === 'rollout') return words.length ? names('deployments').map((n) => `deployment/${n}`) : ['history', 'restart', 'status', 'undo'];
  if (verb === 'top') return ['nodes', 'pods'];
  if (verb === 'config') return ['current-context', 'get-contexts'];
  if (verb === 'create') return ['deployment'];
  if (verb === 'set') return words.length ? names('deployments').map((n) => `deployment/${n}`) : ['image'];
  if (!words.length) return verb === 'get' ? ['all', ...Object.keys(KINDS)] : verb === 'scale' ? ['deployment', 'statefulset'] : Object.keys(KINDS);
  try { return names(kindOf(words[0])); } catch { return []; }
}
