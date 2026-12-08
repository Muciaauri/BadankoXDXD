'use strict';
const $ = (id) => document.getElementById(id);
let token = '', generation = 0, pending = false, downloading = false, objectUrl = null;
let overrideState, overrideBusy = false, overrideRevision = 0;
const routes = { xlsx: ['/api/admin/export.xlsx', 'xlsx'], jamovi: ['/api/admin/export-jamovi.csv', 'csv'], json: ['/api/admin/export.json', 'json'] };
const status = (message) => { $('status').textContent = message; };
function clearDownload() {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  $('download-again').hidden = true;
  $('download-again').removeAttribute('href');
  $('download-again').removeAttribute('download');
}
function logout(message = '') {
  overrideRevision++; overrideState = undefined; overrideBusy = false; renderOverride();
  generation++; token = ''; pending = false; downloading = false; clearDownload();
  $('token').value = ''; $('token').type = 'password'; $('show-token').textContent = 'Pokaż'; $('show-token').setAttribute('aria-label','Pokaż klucz');
  $('export-filter').disabled = false; $('dashboard').hidden = true; $('logout').hidden = true; $('login').hidden = false;
  $('login-button').disabled = false; $('refresh').disabled = false;
  for (const id of ['total','completed','incomplete','rate','emotional','factual','current-completed']) $(id).textContent = '—';
  for (const id of ['emotional-bar','factual-bar']) { $(id).max = 1; $(id).value = 0; }
  $('updated').textContent = 'Oczekiwanie na dane.';
  document.querySelectorAll('[data-format]').forEach(button => { button.disabled = false; });
  status(message);
}
async function request(path, key) {
  const response = await fetch(path, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store', credentials: 'omit', redirect: 'error' });
  if (!response.ok) {
    let message = response.status === 401 ? 'Nieprawidłowy klucz administratora.' : `Nie udało się pobrać danych (HTTP ${response.status}).`;
    if (response.status === 400) { const data = await response.json().catch(() => null); if (typeof data?.message === 'string') message = data.message; }
    const error = new Error(message); error.status = response.status; throw error;
  }
  return response;
}
function render(data) {
  if (data.startedFrom !== '2026-12-06T23:00:00.000Z') {
    const error = new Error('Serwer nie potwierdził zakresu liczników od 7.12.2026. Wdróż aktualizację server.js.');
    error.status = 409;
    throw error;
  }
  if (!Array.isArray(data.groups)) throw new Error('Nieprawidłowa odpowiedź serwera.');
  let total = 0, completed = 0, current = 0;
  const groups = { emotional: {total:0,completed:0}, factual: {total:0,completed:0} };
  for (const row of data.groups) {
    const n = Number(row.total), c = Number(row.completed);
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(c) || c < 0 || n < c) throw new Error('Nieprawidłowe liczniki.');
    total += n; completed += c;
    if (row.measurement === 'intention_v1') current += c;
    if (Object.hasOwn(groups,row.condition)) { groups[row.condition].total += n; groups[row.condition].completed += c; }
  }
  $('total').textContent = total; $('completed').textContent = completed; $('incomplete').textContent = total-completed;
  $('rate').textContent = total ? `${Math.round(completed/total*100)}%` : '—';
  $('current-completed').textContent = current;
  for (const [name,g] of Object.entries(groups)) { $(name).textContent = `${g.completed} / ${g.total}`; $(`${name}-bar`).max = Math.max(1,g.total); $(`${name}-bar`).value = g.completed; }
  $('updated').textContent = `Ostatnie odświeżenie: ${new Date(data.updatedAt).toLocaleString('pl-PL')}`;
}
function renderOverride() {
  const o = overrideState;
  const known = o === null || (o && ['pending','consumed','cancelled'].includes(o.state) && ['factual','emotional'].includes(o.condition));
  const waiting = known && o?.state === 'pending';
  const label = o?.condition === 'factual' ? 'rzeczowy' : 'emocjonalny';
  const time = value => new Date(value).toLocaleString('pl-PL', {timeZone:'Europe/Warsaw'});
  $('override-status').textContent = !known ? 'Nieznany stan – odśwież panel.' : waiting ? `Oczekuje: ${label}. Ustawiono ${time(o.requestedAt)}.` : o ? `Automatyczny przydział. Ostatnie wymuszenie: ${label}, ${o.state === 'consumed' ? 'wykorzystane' : 'anulowane'} ${time(o.resolvedAt)}.` : 'Automatyczny przydział. Brak oczekującego wymuszenia.';
  $('override-controls').disabled = !known || overrideBusy;
  $('override-condition').disabled = Boolean(waiting);
  $('override-arm').disabled = !known || Boolean(waiting) || overrideBusy;
  $('override-cancel').disabled = !waiting || overrideBusy;
}
async function changeOverride(cancel = false) {
  if (!token || overrideBusy || overrideState === undefined) return;
  if (cancel ? overrideState?.state !== 'pending' : overrideState?.state === 'pending') return;
  const condition = $('override-condition').value;
  const label = condition === 'factual' ? 'rzeczowy' : 'emocjonalny';
  if (!window.confirm(cancel ? 'Anulować oczekujący ręczny przydział?' : `Ustawić jednorazowo warunek ${label} dla najbliższej nowej sesji? Zmiana zostanie zapisana w bazie.`)) return;
  const id = cancel ? overrideState.id : crypto.randomUUID();
  const version = generation, key = token;
  overrideRevision++; overrideBusy = true; renderOverride();
  try {
    const response = await fetch('/api/admin/assignment-override' + (cancel ? '/' + encodeURIComponent(id) : ''), {
      method: cancel ? 'DELETE' : 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      ...(cancel ? {} : {body:JSON.stringify({id,condition})}), cache:'no-store', credentials:'omit', redirect:'error'
    });
    if (version !== generation) return;
    if (response.status === 401) { logout('Nieprawidłowy klucz administratora.'); return; }
    if (!response.ok && response.status !== 409) throw new Error('Nie udało się potwierdzić operacji.');
    const data = await response.json();
    if (version !== generation) return;
    overrideState = data.override;
    if (response.status === 409) status('Stan przydziału zmienił się. Sprawdź aktualny status.');
    else status('Zapisano zmianę przydziału.');
  } catch (error) {
    if (version !== generation) return;
    overrideState = undefined;
    status('Nie można potwierdzić operacji. Odśwież panel i sprawdź stan przed ponowną próbą.');
  } finally {
    if (version === generation) { overrideBusy = false; renderOverride(); }
  }
}
async function refresh(key = token, login = false) {
  if (!key || pending || overrideBusy) return;
  const revision = overrideRevision;
  pending = true; const version = generation;
  $('refresh').disabled = true; $('login-button').disabled = true;
  if (login) status('Sprawdzam dostęp…');
  try {
    const data = await (await request('/api/admin/summary',key)).json();
    if (version !== generation) return;
    render(data); if (revision === overrideRevision && !overrideBusy) { overrideState = data.assignmentOverride; renderOverride(); } token = key; $('token').value = ''; $('login').hidden = true; $('dashboard').hidden = false; $('logout').hidden = false;
    if (!downloading) status('');
  } catch (error) {
    if (version !== generation) return;
    if (error.status === 401) logout(error.message); else status(error.status ? error.message : 'Brak połączenia lub nieprawidłowa odpowiedź serwera. Spróbuj ponownie.');
  } finally { if (version === generation) { pending = false; $('refresh').disabled = false; $('login-button').disabled = false; } }
}
function filterDescription() {
  const enabled = $('filter-enabled').checked;
  $('filter-fields').hidden = !enabled;
  const from = $('filter-from').value, to = $('filter-to').value;
  const mode = $('filter-by').value === 'completed' ? 'Ukończone' : 'Rozpoczęte';
  $('filter-description').textContent = enabled ? `${mode}: ${from ? 'od '+from.replace('T',' ') : 'bez dolnej granicy'}${to ? ' do '+to.replace('T',' ')+' (wyłącznie)' : ' bez górnej granicy'}.` : 'Excel i jamovi: wszystkie sesje, również nieukończone i testowe.';
}
function exportQuery(format) {
  if (format === 'json' || !$('filter-enabled').checked) return '';
  const from = $('filter-from').value, to = $('filter-to').value;
  if (!from && !to) throw new Error('Podaj co najmniej jedną granicę czasu.');
  if (from && to && from >= to) throw new Error('Godzina końcowa musi być późniejsza niż początkowa.');
  const q = new URLSearchParams({by:$('filter-by').value});
  if (from) q.set('from',from);
  if (to) q.set('to',to);
  return '?'+q.toString();
}
async function download(format) {
  if (!token || downloading || !Object.hasOwn(routes,format)) return;
  const version = generation, key = token, [path,extension] = routes[format];
  let query;
  try { query = exportQuery(format); } catch (error) { status(error.message); return; }
  downloading = true; clearDownload(); $('export-filter').disabled = true;
  document.querySelectorAll('[data-format]').forEach(button => { button.disabled = true; });
  status('Przygotowuję plik…');
  try {
    const response = await request(path+query,key);
    // Do not download the full database if a previous server version ignored the filter.
    if (query && response.headers.get('X-Export-Filter') !== 'applied') {
      const error = new Error('Serwer nie potwierdził zastosowania filtra. Wdróż aktualizację server.js.'); error.status = 409; throw error;
    }
    const count = response.headers.get('X-Export-Count');
    const blob = await response.blob();
    if (version !== generation) return;
    if (!blob.size || (response.headers.get('content-type') || '').includes('text/html')) throw new Error('Serwer nie zwrócił pliku.');
    const filename = `Animalia_${format}_${query ? "filtrowane" : "pelne"}_${new Date().toISOString().replace(/[:.]/g,'-')}.${extension}`;
    objectUrl = URL.createObjectURL(blob);
    const link = $('download-again'); link.href = objectUrl; link.download = filename; link.hidden = false;
    link.click(); status(`Plik gotowy${count !== null ? ' – liczba sesji: '+count : ''}. Jeśli pobieranie się nie rozpoczęło, użyj linku pod przyciskami.`);
  } catch(error) {
    if (version !== generation) return;
    if (error.status === 401) logout(error.message); else status(error.status ? error.message : 'Nie udało się pobrać pliku. Spróbuj ponownie.');
  } finally { if (version === generation) { downloading = false; $('export-filter').disabled = false; document.querySelectorAll('[data-format]').forEach(button => { button.disabled = false; }); } }
}
$('login-form').addEventListener('submit', event => { event.preventDefault(); const key = $('token').value.trim(); if (key) refresh(key,true); });
$('show-token').addEventListener('click', () => { const show = $('token').type === 'password'; $('token').type = show ? 'text' : 'password'; $('show-token').textContent = show ? 'Ukryj' : 'Pokaż'; $('show-token').setAttribute('aria-label',show?'Ukryj klucz':'Pokaż klucz'); });
$('logout').addEventListener('click', () => logout());
$('refresh').addEventListener('click', () => refresh());
$('override-arm').addEventListener('click', () => changeOverride());
$('override-cancel').addEventListener('click', () => changeOverride(true));
renderOverride();
document.querySelectorAll('[data-format]').forEach(button => button.addEventListener('click', () => download(button.dataset.format)));
for (const id of ['filter-enabled','filter-by','filter-from','filter-to']) $(id).addEventListener('change', () => { clearDownload(); filterDescription(); });
$('filter-reset').addEventListener('click', () => { $('filter-enabled').checked = true; $('filter-by').value = 'completed'; $('filter-from').value = '2026-12-08T17:00'; $('filter-to').value = ''; clearDownload(); filterDescription(); });
filterDescription();
setInterval(() => { if (!document.hidden && token && !downloading) refresh(); },30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && token && !downloading) refresh(); });
window.addEventListener('pagehide', () => logout());
