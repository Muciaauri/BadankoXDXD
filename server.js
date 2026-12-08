import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  abortTurn,
  armAssignmentOverride,
  cancelAssignmentOverride,
  getAssignmentOverride,
  beginTurn,
  closeDb,
  saveOutcomeIntention,
  completeTurn,
  createSession,
  deleteSession,
  exportStudyData,
  getParticipantState,
  hashSessionToken,
  initDb,
  pool,
  recordLinkClick,
  saveDemographics,
  savePosttest,
  startChat,
} from './lib/db.js';
import { getAIReply } from './lib/ai.js';
import { buildStudyWorkbook } from './lib/export-xlsx.js';
import { buildJamoviCsv } from './lib/export-jamovi.js';
import { parseExportFilter, filterStudySessions } from './lib/export-filter.js';
import { validateDemographics, validateMessage, validatePosttest } from './lib/validation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use((request, response, next) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'"
  );
  next();
});
app.use(express.json({ limit: '32kb' }));
app.use((request, response, next) => {
  if (request.path === '/admin' || request.path.startsWith('/admin.') || request.path.startsWith('/api/admin/')) {
    response.setHeader('Cache-Control', 'no-store');
  }
  next();
});
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', etag: true, setHeaders(response, filename) { if (path.basename(filename).startsWith('admin.')) response.setHeader('Cache-Control', 'no-store'); else if (filename.endsWith('.html')) response.setHeader('Cache-Control', 'no-cache'); } }));

function asyncRoute(handler) {
  return (request, response, next) => Promise.resolve(handler(request, response, next)).catch(next);
}

function sessionToken(request) {
  const token = request.get('x-session-token');
  return token ? hashSessionToken(token) : null;
}

function sessionCredentials(request, response) {
  const tokenHash = sessionToken(request);
  if (!tokenHash) {
    response.status(401).json({ message: 'Brak tokenu sesji badania.' });
    return null;
  }
  return { id: request.params.id, tokenHash };
}

function secureTokenMatches(value, expected) {
  if (!value || !expected) return false;
  const left = crypto.createHash('sha256').update(value).digest();
  const right = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(left, right);
}

function requireAdmin(request, response, next) {
  const header = request.get('authorization') || '';
  const supplied = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!secureTokenMatches(supplied, process.env.ADMIN_EXPORT_TOKEN)) {
    response.status(401).json({ message: 'Brak dostępu.' });
    return;
  }
  next();
}

app.get('/health', asyncRoute(async (_request, response) => {
  response.json({ ok: true });
}));

app.post('/api/sessions', asyncRoute(async (request, response) => {
  const { consent, company } = request.body ?? {};
  if (company) {
    response.status(400).json({ message: 'Nie udało się rozpocząć sesji.' });
    return;
  }
  if (consent !== true) {
    response.status(400).json({ message: 'Udział wymaga świadomej zgody na badanie.' });
    return;
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const session = await createSession(hashSessionToken(token));
  response.status(201).json({ sessionId: session.id, sessionToken: token });
}));

app.delete('/api/sessions/:id', asyncRoute(async (request, response) => {
  const credentials = sessionCredentials(request, response);
  if (!credentials) return;
  const deleted = await deleteSession(credentials.id, credentials.tokenHash);
  if (!deleted) {
    response.status(404).json({ message: 'Nie znaleziono sesji.' });
    return;
  }
  response.status(204).end();
}));

app.get('/api/sessions/:id/state', asyncRoute(async (request, response) => {
  const credentials = sessionCredentials(request, response);
  if (!credentials) return;
  const state = await getParticipantState(credentials.id, credentials.tokenHash);
  if (!state) {
    response.status(404).json({ message: 'Nie znaleziono sesji.' });
    return;
  }
  response.setHeader('Cache-Control', 'no-store');
  response.json(state);
}));

app.patch('/api/sessions/:id/demographics', asyncRoute(async (request, response) => {
  const credentials = sessionCredentials(request, response);
  if (!credentials) return;
  const validation = validateDemographics(request.body);
  if (validation.error) {
    response.status(400).json({ message: validation.error });
    return;
  }
  const saved = await saveDemographics(credentials.id, credentials.tokenHash, validation.value);
  if (!saved) {
    response.status(409).json({ message: 'Nie można zapisać danych na tym etapie badania.' });
    return;
  }
  response.json({ ok: true });
}));

app.post('/api/sessions/:id/chat/start', asyncRoute(async (request, response) => {
  const credentials = sessionCredentials(request, response);
  if (!credentials) return;
  const messages = await startChat(credentials.id, credentials.tokenHash);
  if (!messages) {
    response.status(409).json({ message: 'Najpierw uzupełnij dane podstawowe.' });
    return;
  }
  const userCount = messages.filter((message) => message.role === 'user').length;
  response.json({ messages, userCount, isCompleted: userCount >= 6 });
}));

app.post('/api/sessions/:id/chat/message', asyncRoute(async (request, response) => {
  const credentials = sessionCredentials(request, response);
  if (!credentials) return;
  const validation = validateMessage(request.body?.content);
  if (validation.error) {
    response.status(400).json({ message: validation.error });
    return;
  }

  let turn;
  try {
    turn = await beginTurn(credentials.id, credentials.tokenHash);
  } catch (error) {
    if (error.code === 'TURN_IN_PROGRESS') {
      response.status(409).json({ message: error.message });
      return;
    }
    throw error;
  }
  if (!turn) {
    response.status(409).json({ message: 'Rozmowa nie jest aktywna albo została już zakończona.' });
    return;
  }

  try {
    const reply = await getAIReply({
      condition: turn.condition,
      exchangeNumber: turn.exchangeNumber,
      history: turn.messages,
      userContent: validation.value,
    });
    const messages = await completeTurn({
      ...credentials,
      exchangeNumber: turn.exchangeNumber,
      userContent: validation.value,
      assistantContent: reply.content,
      model: reply.model,
      latencyMs: reply.latencyMs,
    });
    if (!messages) {
      response.status(409).json({ message: 'Nie udało się zatwierdzić tej wymiany.' });
      return;
    }
    response.json({
      messages,
      userCount: turn.exchangeNumber,
      isCompleted: turn.exchangeNumber === 6,
    });
  } catch (error) {
    await abortTurn(credentials.id, credentials.tokenHash, error.code || 'AI_UNKNOWN');
    console.error('AI request failed:', error.code || error.message);
    response.status(502).json({
      message: 'Asystent chwilowo nie może odpowiedzieć. Twoja wiadomość nie została zapisana — spróbuj ponownie.',
    });
  }
}));

app.post('/api/sessions/:id/link-click', asyncRoute(async (request, response) => {
  const credentials = sessionCredentials(request, response);
  if (!credentials) return;
  const phase = request.body?.phase;
  if (phase !== 'debrief') {
    response.status(400).json({ message: 'Nieprawidłowy etap kliknięcia.' });
    return;
  }
  const saved = await recordLinkClick(credentials.id, credentials.tokenHash, phase);
  if (!saved) {
    response.status(409).json({ message: 'Kliknięcia nie można zapisać na tym etapie.' });
    return;
  }
  response.status(204).end();
}));

app.post('/api/sessions/:id/outcome/intention', asyncRoute(async (request, response) => {
  const credentials = sessionCredentials(request, response);
  if (!credentials) return;
  if (typeof request.body?.wantsToOpen !== 'boolean') {
    response.status(400).json({ message: 'Wybierz jedną z dwóch odpowiedzi.' });
    return;
  }
  if (!await saveOutcomeIntention(credentials.id, credentials.tokenHash, request.body.wantsToOpen)) {
    response.status(409).json({ message: 'Nie można zapisać wyboru na tym etapie. Odśwież stronę, aby wznowić sesję.' });
    return;
  }
  response.status(204).end();
}));

app.patch('/api/sessions/:id/posttest', asyncRoute(async (request, response) => {
  const credentials = sessionCredentials(request, response);
  if (!credentials) return;
  const validation = validatePosttest(request.body);
  if (validation.error) {
    response.status(400).json({ message: validation.error });
    return;
  }
  const saved = await savePosttest(credentials.id, credentials.tokenHash, validation.value);
  if (!saved) {
    response.status(409).json({ message: 'Nie można zapisać odpowiedzi na tym etapie.' });
    return;
  }
  response.setHeader('Cache-Control', 'no-store');
  response.json({ ok: true, condition: saved });
}));

app.get('/admin', (_request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.sendFile(path.join(__dirname, 'public', 'admin.html'), { cacheControl: false });
});

// Dashboard cohort: sessions created after 6 December 2026 (Polish calendar date).
// 7 December 00:00 CET = 6 December 23:00 UTC. Independent of export filters.
const ADMIN_SUMMARY_STARTED_FROM = '2026-12-06T23:00:00.000Z';

app.get('/api/admin/summary', requireAdmin, asyncRoute(async (_request, response) => {
  const result = await pool.query(`
    SELECT condition, outcome_measurement AS measurement,
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE status = 'complete' AND posttest_completed_at IS NOT NULL)::int AS completed
    FROM study_sessions
    WHERE created_at >= $1::timestamptz
    GROUP BY condition, outcome_measurement
  `, [ADMIN_SUMMARY_STARTED_FROM]);
  response.setHeader('Cache-Control', 'no-store');
  response.json({ updatedAt: new Date().toISOString(), startedFrom: ADMIN_SUMMARY_STARTED_FROM, groups: result.rows, assignmentOverride: await getAssignmentOverride() });
}));

const isOverrideId = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
app.post('/api/admin/assignment-override', requireAdmin, asyncRoute(async (request, response) => {
  const { id, condition } = request.body ?? {};
  if (!isOverrideId(id) || !['emotional', 'factual'].includes(condition)) {
    return response.status(400).json({ message: 'Nieprawidłowy identyfikator lub warunek.' });
  }
  const result = await armAssignmentOverride(id, condition);
  response.status(result.ok ? 200 : 409).json(result);
}));
app.delete('/api/admin/assignment-override/:id', requireAdmin, asyncRoute(async (request, response) => {
  if (!isOverrideId(request.params.id)) return response.status(400).json({ message: 'Nieprawidłowy identyfikator.' });
  const result = await cancelAssignmentOverride(request.params.id);
  response.status(result.ok ? 200 : 409).json(result);
}));

app.get('/api/admin/export.json', requireAdmin, asyncRoute(async (_request, response) => {
  const data = await exportStudyData();
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Disposition', `attachment; filename="animalia-study-${dateStamp()}.json"`);
  response.json({ exportedAt: new Date().toISOString(), sessions: data });
}));

app.get('/api/admin/export.csv', requireAdmin, asyncRoute(async (_request, response) => {
  const data = await exportStudyData();
  const rows = data.map((session) => ({
    ...session,
    conversation: JSON.stringify(session.conversation),
    events: JSON.stringify(session.events),
  }));
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'text/csv; charset=utf-8');
  response.setHeader('Content-Disposition', `attachment; filename="animalia-study-${dateStamp()}.csv"`);
  response.send(`\uFEFF${toCsv(rows)}`);
}));

// Filter a single export snapshot before building any sheets or CSV rows.
// A malformed filter must never silently return the full database.
async function adminExportSessions(request, response) {
  let filter;
  try { filter = parseExportFilter(request.query); }
  catch (error) { response.status(400).json({ message: error.message }); return null; }
  const sessions = filterStudySessions(await exportStudyData(), filter);
  response.setHeader('X-Export-Filter', filter ? 'applied' : 'all');
  response.setHeader('X-Export-Count', String(sessions.length));
  return sessions;
}

app.get('/api/admin/export.xlsx', requireAdmin, asyncRoute(async (request, response) => {
  const sessions = await adminExportSessions(request, response);
  if (sessions === null) return;
  const workbook = buildStudyWorkbook(sessions);
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  response.setHeader('Content-Disposition', `attachment; filename="animalia-study-${dateStamp()}.xlsx"`);
  response.send(workbook);
}));

app.get('/api/admin/export-jamovi.csv', requireAdmin, asyncRoute(async (request, response) => {
  const sessions = await adminExportSessions(request, response);
  if (sessions === null) return;
  const csv = buildJamoviCsv(sessions);
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'text/csv; charset=utf-8');
  response.setHeader('Content-Disposition', `attachment; filename="animalia-jamovi-${dateStamp()}.csv"`);
  response.send(csv);
}));

app.use('/api', (_request, response) => {
  response.status(404).json({ message: 'Nie znaleziono endpointu.' });
});

app.use((error, _request, response, _next) => {
  console.error('Unhandled request error:', error);
  response.status(500).json({ message: 'Wystąpił błąd serwera. Spróbuj ponownie.' });
});

function dateStamp() {
  return new Date().toISOString().slice(0, 10);
}

function toCsv(rows) {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escape = (value) => {
    const text = value == null ? '' : String(value);
    return `"${text.replaceAll('"', '""')}"`;
  };
  return [headers.map(escape).join(','), ...rows.map((row) => headers.map((key) => escape(row[key])).join(','))].join('\r\n');
}

await initDb();
const server = app.listen(port, () => {
  console.log(`Animalia study listening on port ${port}`);
});

async function shutdown() {
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
