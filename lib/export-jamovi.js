// A flat, UTF-8 CSV for direct import into jamovi. No external dependencies.
const FREQUENCIES = ['Nigdy','Parę razy w roku','Raz na miesiąc','Kilka razy w miesiącu','Kilka razy w tygodniu','Codziennie'];
const EXCHANGES = 6;
const CONVERSATION_HEADERS = Array.from({length: EXCHANGES}, (_, i) => [`user_message_${i+1}`, `ai_reply_${i+1}`]).flat();
const HEADERS = [
  'id','condition','status','complete','age','gender','educationYears','userMessageCount',
  'outcomeLinkClicked','debriefLinkClicked','debriefLinkClickedAt','outcomeIntention','outcomeIntentionAt','outcomeMeasurement','comfort','naturalness','chatbotFrequency',
  'aias1','aias2','aias3','aias4','model','repeated_user_messages','mostly_very_short_messages','implausibly_fast_chat',
  'ai_greeting', ...CONVERSATION_HEADERS, 'full_conversation',
  'user_word_count','ai_word_count','user_avg_words','ai_avg_words','chat_duration_seconds','createdAt','posttestCompletedAt','manualAssignment'
];
function flag(v, observable) {
  if (v === true) return 1;
  if (v === false && observable) return 0;
  return null;
}
function integer(v, min, max) {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;
}
function quote(v) {
  if (v == null) return '';
  if (typeof v === 'number') return String(v);
  return '"' + String(v).replaceAll('"', '""') + '"';
}
// Count words in Polish and other Unicode scripts; punctuation alone is not a word.
function wordCount(text) {
  return (text.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu) ?? []).length;
}
function summarizeWords(messages) {
  if (!messages.length) return [null, null];
  const total = messages.reduce((sum, m) => sum + wordCount(m.content), 0);
  return [total, Math.round(total / messages.length * 100) / 100];
}
function conversationFields(s) {
  const messages = (Array.isArray(s.conversation) ? s.conversation : [])
    .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string');
  const atExchange = (role, n) => {
    const found = messages.filter(m => m.role === role && m.exchangeNo === n);
    return found.length ? found.map(m => m.content).join('\n') : null;
  };
  const exchanges = Array.from({length: EXCHANGES}, (_, i) => [atExchange('user', i+1), atExchange('assistant', i+1)]).flat();
  const users = messages.filter(m => m.role === 'user');
  const replies = messages.filter(m => m.role === 'assistant' && m.exchangeNo >= 1);
  const [userTotal, userAverage] = summarizeWords(users);
  const [aiTotal, aiAverage] = summarizeWords(replies);
  const start = s.chatStartedAt ? new Date(s.chatStartedAt).getTime() : NaN;
  const end = s.chatCompletedAt ? new Date(s.chatCompletedAt).getTime() : NaN;
  const duration = Number.isFinite(start) && Number.isFinite(end) && end >= start ? Math.round((end - start)/1000) : null;
  const full = messages.length ? messages.map(m => `${m.role === 'user' ? 'Uczestnik' : 'Claude'} (${m.exchangeNo ?? '?'}): ${m.content}`).join('\n\n') : null;
  return [atExchange('assistant', 0), ...exchanges, full, userTotal, aiTotal, userAverage, aiAverage, duration];
}
export function buildJamoviCsv(sessions) {
  const rows = sessions.map(s => {
    const completed = s.status === 'complete';
    const chatDone = Boolean(s.chatCompletedAt);
    const flags = Array.isArray(s.qualityFlags) ? s.qualityFlags : null;
    const flagValue = key => chatDone && flags ? Number(flags.includes(key)) : null;
    const frequency = FREQUENCIES.indexOf(s.chatbotFrequency);
    const models = [...new Set((s.conversation ?? []).filter(m => m.role === 'assistant' && m.model).map(m => m.model))];
    return [s.id,s.condition,s.status,Number(completed),
      integer(s.age,18,99),s.gender,integer(s.educationYears,0,40),integer(s.userMessageCount,0,6),
      flag(s.outcomeLinkClicked,Boolean(s.outcomeClosedAt || s.posttestCompletedAt)),
      flag(s.debriefLinkClicked,completed && Boolean(s.posttestCompletedAt)),
      s.debriefLinkClickedAt instanceof Date ? s.debriefLinkClickedAt.toISOString() : s.debriefLinkClickedAt,
      typeof s.outcomeIntention === 'boolean' ? Number(s.outcomeIntention) : null,
      s.outcomeIntentionAt instanceof Date ? s.outcomeIntentionAt.toISOString() : s.outcomeIntentionAt,
      s.outcomeMeasurement ?? 'legacy_click',
      integer(s.comfort,1,7),integer(s.naturalness,1,7),frequency < 0 ? null : frequency + 1,
      ...[s.aias1,s.aias2,s.aias3,s.aias4].map(v=>integer(v,1,10)),models.join(' | ') || null,
      flagValue('repeated_user_messages'),flagValue('mostly_very_short_messages'),flagValue('implausibly_fast_chat'), ...conversationFields(s),
      s.createdAt instanceof Date ? s.createdAt.toISOString() : s.createdAt,
      s.posttestCompletedAt instanceof Date ? s.posttestCompletedAt.toISOString() : s.posttestCompletedAt,
      typeof s.manualAssignment === 'boolean' ? Number(s.manualAssignment) : null];
  });
  return [HEADERS.join(','),...rows.map(r=>r.map(quote).join(','))].join('\r\n')+'\r\n';
}
