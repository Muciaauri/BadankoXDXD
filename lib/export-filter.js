// Admin export filters only. Local date/time is interpreted in Europe/Warsaw,
// irrespective of the device or server timezone. No database writes.
const ZONE = 'Europe/Warsaw';
const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
function localParts(ms) {
  const p = Object.fromEntries(formatter.formatToParts(new Date(ms)).map(({type,value}) => [type,value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
export function warsawMinute(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || Number(value.slice(0,4)) < 2000) {
    throw new Error('Podaj prawidłową datę i godzinę (RRRR-MM-DD GG:MM, od roku 2000).');
  }
  const wall = Date.parse(value + ':00Z');
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0,16) !== value) {
    throw new Error('Nieprawidłowa data lub godzina.');
  }
  // Derive candidate offsets from the timezone database around the date;
  // compare the round-tripped wall time to catch DST gaps and overlaps.
  const offsets = new Set();
  for (const shift of [-36,-12,0,12,36]) {
    const sample = wall + shift * 3600000;
    offsets.add(Date.parse(localParts(sample) + 'Z') - sample);
  }
  const candidates = [...offsets].map(offset => wall-offset).filter(ms => localParts(ms) === value+':00');
  if (candidates.length !== 1) throw new Error('Ta godzina nie istnieje lub występuje dwukrotnie przy zmianie czasu. Wybierz inną godzinę.');
  return candidates[0];
}
export function parseExportFilter(query) {
  const {by, from, to} = query;
  if (by === undefined && from === undefined && to === undefined) return null;
  if (by !== 'started' && by !== 'completed') throw new Error('Wybierz rozpoczęcie lub ukończenie badania.');
  if (from === undefined && to === undefined) throw new Error('Podaj co najmniej jedną granicę czasu.');
  const start = from === undefined ? -Infinity : warsawMinute(from);
  const end = to === undefined ? Infinity : warsawMinute(to);
  if (start >= end) throw new Error('Godzina końcowa musi być późniejsza niż początkowa.');
  return {by,start,end};
}
export function filterStudySessions(sessions, filter) {
  if (!filter) return sessions;
  return sessions.filter(session => {
    if (filter.by === 'completed' && session.status !== 'complete') return false;
    const stamp = filter.by === 'started' ? session.createdAt : session.posttestCompletedAt;
    if (stamp == null || stamp === '') return false;
    const ms = new Date(stamp).getTime();
    return Number.isFinite(ms) && ms >= filter.start && ms < filter.end;
  });
}
