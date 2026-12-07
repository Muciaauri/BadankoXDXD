'use strict';
const $ = (id) => document.getElementById(id);
let token = '', generation = 0, pending = false, downloading = false, objectUrl = null;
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
  generation++; token = ''; pending = false; downloading = false; clearDownload();
  $('token').value = ''; $('token').type = 'password'; $('show-token').textContent = 'Pokaż'; $('show-token').setAttribute('aria-label','Pokaż klucz');
  $('dashboard').hidden = true; $('logout').hidden = true; $('login').hidden = false;
  $('login-button').disabled = false; $('refresh').disabled = false;
  for (const id of ['total','completed','incomplete','rate','emotional','factual','current-completed']) $(id).textContent = '—';
  for (const id of ['emotional-bar','factual-bar']) { $(id).max = 1; $(id).value = 0; }
  $('updated').textContent = 'Oczekiwanie na dane.';
  document.querySelectorAll('[data-format]').forEach(button => { button.disabled = false; });
  status(message);
}
async function request(path, key) {
  const response = await fetch(path, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store', credentials: 'omit', redirect: 'error' });
  if (!response.ok) { const error = new Error(response.status === 401 ? 'Nieprawidłowy klucz administratora.' : `Nie udało się pobrać danych (HTTP ${response.status}).`); error.status = response.status; throw error; }
  return response;
}
function render(data) {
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
async function refresh(key = token, login = false) {
  if (!key || pending) return;
  pending = true; const version = generation;
  $('refresh').disabled = true; $('login-button').disabled = true;
  if (login) status('Sprawdzam dostęp…');
  try {
    const data = await (await request('/api/admin/summary',key)).json();
    if (version !== generation) return;
    render(data); token = key; $('token').value = ''; $('login').hidden = true; $('dashboard').hidden = false; $('logout').hidden = false;
    if (!downloading) status('');
  } catch (error) {
    if (version !== generation) return;
    if (error.status === 401) logout(error.message); else status(error.status ? error.message : 'Brak połączenia lub nieprawidłowa odpowiedź serwera. Spróbuj ponownie.');
  } finally { if (version === generation) { pending = false; $('refresh').disabled = false; $('login-button').disabled = false; } }
}
async function download(format) {
  if (!token || downloading || !Object.hasOwn(routes,format)) return;
  const version = generation, key = token, [path,extension] = routes[format];
  downloading = true; clearDownload();
  document.querySelectorAll('[data-format]').forEach(button => { button.disabled = true; });
  status('Przygotowuję plik…');
  try {
    const response = await request(path,key);
    const blob = await response.blob();
    if (version !== generation) return;
    if (!blob.size || (response.headers.get('content-type') || '').includes('text/html')) throw new Error('Serwer nie zwrócił pliku.');
    const filename = `Animalia_${format}_${new Date().toISOString().replace(/[:.]/g,'-')}.${extension}`;
    objectUrl = URL.createObjectURL(blob);
    const link = $('download-again'); link.href = objectUrl; link.download = filename; link.hidden = false;
    link.click(); status('Plik gotowy. Jeśli pobieranie się nie rozpoczęło, użyj linku pod przyciskami.');
  } catch(error) {
    if (version !== generation) return;
    if (error.status === 401) logout(error.message); else status(error.status ? error.message : 'Nie udało się pobrać pliku. Spróbuj ponownie.');
  } finally { if (version === generation) { downloading = false; document.querySelectorAll('[data-format]').forEach(button => { button.disabled = false; }); } }
}
$('login-form').addEventListener('submit', event => { event.preventDefault(); const key = $('token').value.trim(); if (key) refresh(key,true); });
$('show-token').addEventListener('click', () => { const show = $('token').type === 'password'; $('token').type = show ? 'text' : 'password'; $('show-token').textContent = show ? 'Ukryj' : 'Pokaż'; $('show-token').setAttribute('aria-label',show?'Ukryj klucz':'Pokaż klucz'); });
$('logout').addEventListener('click', () => logout());
$('refresh').addEventListener('click', () => refresh());
document.querySelectorAll('[data-format]').forEach(button => button.addEventListener('click', () => download(button.dataset.format)));
setInterval(() => { if (!document.hidden && token && !downloading) refresh(); },30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && token && !downloading) refresh(); });
window.addEventListener('pagehide', () => logout());
