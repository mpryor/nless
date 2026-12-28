// The agent beside nless, after `nless --listen`. What it is asked and how it words an answer are
// written here; its requests go to nless as those of any agent do, and every figure is from the replies.
const n = (x) => Number(x).toLocaleString('en');
const some = (count, one, many = `${one}s`) => `${n(count)} ${count === 1 ? one : many}`;
const YOURS = { group: 0, source_tab: 0 };
const cells = (view) => view.preview.rows.map((r) => Object.fromEntries(view.preview.columns.map((c, i) => [c, r[i]])));
const read = (view) => view.accounting?.steps.find((s) => s.step === 'parse')?.rows_out;

const pods = (space) => [
  ['What is broken?', async (ask) => {
    const v = await ask('create_view', { ...YOURS, spec: { name: 'not ready', filters: [{ column: 'READY', pattern: '^0/' }], where: ["STATUS != 'Completed'"], columns: ['NAME', 'STATUS', 'RESTARTS', 'AGE', ...space] } });
    return `${n(v.row_count)} of ${some(read(v), 'pod')} ${v.row_count === 1 ? 'needs' : 'need'} a look:\n${cells(v).map((r) => `${r.NAME.split('-')[0]}: ${r.STATUS}`).join('\n')}`;
  }],
  ['Which pod restarts the most?', async (ask) => {
    const v = await ask('create_view', { ...YOURS, spec: { name: 'restarts', extract: [{ column: 'RESTARTS', pattern: '^(?P<times>\\d+)' }], where: ['times > 0'], sort: 'times', sort_desc: true, columns: ['NAME', 'times', 'STATUS', ...space] } });
    const top = cells(v)[0];
    await ask('show_row', { group: v.group, tab: v.tab, row: 0, note: `${top.NAME} has restarted ${top.times} times` });
    return `${top.NAME}, ${top.times} times. Your cursor is on it.`;
  }],
];
const REQUESTS = [
  ['Which path fails the most?', async (ask) => {
    const v = await ask('create_view', { ...YOURS, spec: { name: 'errors by path', filters: [{ column: 'status', pattern: '^5' }], unique: ['path'] } });
    const top = cells(v)[0];
    if (!top) return 'None has failed so far.';
    return `${top.path}, with ${n(top.count)} of the ${n(v.accounting.shown.sum_of_counts)} server errors.`;
  }],
  ['Show me the last failure', async (ask) => {
    const r = await ask('show_row', { group: 0, tab: 0, where: 'status >= 500', occurrence: 'last', cursor_column: 'status', note: 'The last request that failed' });
    return `${r.values.path} gave ${r.values.status}. Your cursor is on it.`;
  }],
];
const USERS = [
  ['Which plan logs in the most?', async (ask) => {
    const v = await ask('create_view', { ...YOURS, spec: { name: 'logins by plan', unique: ['plan'], aggregates: ['avg(logins)'], sort: 'avg(logins)', sort_desc: true } });
    const top = cells(v)[0];
    return `${top.plan}: ${Number(top['avg(logins)']).toFixed(1)} logins each on average, over ${n(top.count)} people.`;
  }],
];
const ANY = [
  ['What is in here?', async (ask) => {
    const v = await ask('get_view', { group: 0, tab: 0, accounting: false }), names = v.columns.filter((c) => !c.hidden).map((c) => c.name);
    return `${some(v.row_count, 'row')} in ${some(names.length, 'column')}: ${names.slice(0, 8).join(', ')}${names.length > 8 ? ' and more' : ''}.`;
  }],
];
const CHECK = ['Do the numbers add up?', async (ask) => {
  const { accounting: a, name } = await ask('get_view');
  if (!a) return 'This tab has no lines to recount.';
  const of = { header: 'the header', parse: 'not parsed', filter: 'filtered out' };
  const steps = a.steps.map((s) => (s.step === 'group' ? `${n(s.rows_in)} rows in ${some(s.groups, 'group')}` : s.dropped ? `${n(s.dropped)} ${of[s.step] ?? s.step}` : '')).filter(Boolean);
  const said = a.reconciles ? 'Yes, recounted from the input.' : a.reconciles === false ? `No: ${a.problems.join('; ')}` : `Not certain: ${a.unverified.join('; ')}`;
  return `${said}\n${[`${some(a.source.lines ?? a.source.rows ?? 0, 'line')} read`, ...steps, `${n(a.shown.rows)} shown`].join('\n')}`;
}];

/** The questions that suit the columns on the screen. */
export function questions(columns) {
  const has = (...names) => names.every((c) => columns.includes(c));
  return [...(has('READY', 'STATUS', 'RESTARTS', 'NAME') ? pods(columns.filter((c) => c === 'NAMESPACE')) : has('path', 'status') ? REQUESTS : has('plan', 'logins') ? USERS : ANY), CHECK];
}
