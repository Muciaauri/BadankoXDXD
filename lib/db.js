import crypto from 'node:crypto';
import pg from 'pg';
import { CONDITIONS, OPENING_MESSAGES } from './prompts.js';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error('Brak zmiennej środowiskowej DATABASE_URL.');
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl:
    process.env.DATABASE_URL.includes('sslmode=require') || process.env.PGSSL === 'true'
      ? { rejectUnauthorized: false }
      : undefined,
  max: 10,
  idleTimeoutMillis: 30_000,
});

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS study_sessions (
      id UUID PRIMARY KEY,
      session_token_hash CHAR(64) NOT NULL,
      consent_version TEXT NOT NULL DEFAULT '2026-06-30',
      consented_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      condition TEXT NOT NULL CHECK (condition IN ('factual', 'emotional')),
      status TEXT NOT NULL DEFAULT 'consented' CHECK (
        status IN ('consented', 'demographics_complete', 'chat_active', 'chat_complete', 'complete')
      ),
      age SMALLINT CHECK (age BETWEEN 18 AND 99),
      gender TEXT CHECK (gender IN ('Kobieta', 'Mężczyzna', 'Inna')),
      education_years SMALLINT CHECK (education_years BETWEEN 0 AND 40),
      demographics_completed_at TIMESTAMPTZ,
      chat_started_at TIMESTAMPTZ,
      chat_completed_at TIMESTAMPTZ,
      user_message_count SMALLINT NOT NULL DEFAULT 0 CHECK (user_message_count BETWEEN 0 AND 6),
      turn_in_progress BOOLEAN NOT NULL DEFAULT FALSE,
      turn_started_at TIMESTAMPTZ,
      link_clicked BOOLEAN NOT NULL DEFAULT FALSE,
      link_clicked_at TIMESTAMPTZ,
      comfort SMALLINT CHECK (comfort BETWEEN 1 AND 7),
      naturalness SMALLINT CHECK (naturalness BETWEEN 1 AND 7),
      chatbot_frequency TEXT,
      aias_1 SMALLINT CHECK (aias_1 BETWEEN 1 AND 10),
      aias_2 SMALLINT CHECK (aias_2 BETWEEN 1 AND 10),
      aias_3 SMALLINT CHECK (aias_3 BETWEEN 1 AND 10),
      aias_4 SMALLINT CHECK (aias_4 BETWEEN 1 AND 10),
      quality_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
      posttest_completed_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id BIGSERIAL PRIMARY KEY,
      session_id UUID NOT NULL REFERENCES study_sessions(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('assistant', 'user')),
      content TEXT NOT NULL,
      exchange_no SMALLINT CHECK (exchange_no BETWEEN 0 AND 6),
      model TEXT,
      latency_ms INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS chat_messages_session_idx
      ON chat_messages(session_id, id);

    CREATE TABLE IF NOT EXISTS study_events (
      id BIGSERIAL PRIMARY KEY,
      session_id UUID NOT NULL REFERENCES study_sessions(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS study_assignment_overrides (
      id UUID PRIMARY KEY,
      condition TEXT NOT NULL CHECK (condition IN ('factual', 'emotional')),
      state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'consumed', 'cancelled')),
      requested_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      resolved_at TIMESTAMPTZ,
      CHECK ((state = 'pending') = (resolved_at IS NULL))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS study_assignment_one_pending_idx
      ON study_assignment_overrides ((1)) WHERE state = 'pending';

    CREATE INDEX IF NOT EXISTS study_events_session_idx
      ON study_events(session_id, id);

    ALTER TABLE study_sessions
      ADD COLUMN IF NOT EXISTS quality_flags JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE study_sessions
      ADD COLUMN IF NOT EXISTS outcome_closed_at TIMESTAMPTZ;
    ALTER TABLE study_sessions
      ADD COLUMN IF NOT EXISTS outcome_intention BOOLEAN,
      ADD COLUMN IF NOT EXISTS outcome_intention_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS outcome_measurement TEXT NOT NULL DEFAULT 'legacy_click';
    ALTER TABLE study_sessions ALTER COLUMN outcome_measurement SET DEFAULT 'intention_v1';
  `);
}

export function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

async function transaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// All writers use the same transaction-scoped lock as createSession.
// This also serializes changes across multiple server instances.
export async function getAssignmentOverride(client = pool) {
  const result = await client.query(`
    SELECT id, condition, state, requested_at AS "requestedAt", resolved_at AS "resolvedAt"
    FROM study_assignment_overrides
    ORDER BY (state = 'pending') DESC, requested_at DESC, id DESC LIMIT 1
  `);
  return result.rows[0] ?? null;
}

export async function armAssignmentOverride(id, condition) {
  if (![CONDITIONS.FACTUAL, CONDITIONS.EMOTIONAL].includes(condition)) throw new Error('Invalid condition');
  return transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [74694]);
    const existing = await client.query('SELECT id FROM study_assignment_overrides WHERE id = $1', [id]);
    // A replay of an already accepted request never arms another override.
    if (existing.rowCount) return { ok: true, override: await getAssignmentOverride(client) };
    const current = await getAssignmentOverride(client);
    if (current?.state === 'pending') return { ok: false, override: current };
    await client.query('INSERT INTO study_assignment_overrides (id, condition) VALUES ($1, $2)', [id, condition]);
    return { ok: true, override: await getAssignmentOverride(client) };
  });
}

export async function cancelAssignmentOverride(id) {
  return transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [74694]);
    const result = await client.query(`UPDATE study_assignment_overrides
      SET state = 'cancelled', resolved_at = clock_timestamp()
      WHERE id = $1 AND state = 'pending'`, [id]);
    return { ok: result.rowCount === 1, override: await getAssignmentOverride(client) };
  });
}

export async function createSession(tokenHash) {
  return transaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [74694]);
    const override = await client.query(`SELECT id, condition, requested_at
      FROM study_assignment_overrides WHERE state = 'pending' FOR UPDATE`);
    const manual = override.rows[0];
    let condition;
    if (manual) {
      condition = manual.condition;
    } else {
      const counts = await client.query(`
        SELECT condition, COUNT(*)::int AS count
        FROM study_sessions
        WHERE status = 'complete' AND posttest_completed_at IS NOT NULL
        GROUP BY condition
      `);
      const countMap = new Map(counts.rows.map((row) => [row.condition, row.count]));
      const factual = countMap.get(CONDITIONS.FACTUAL) ?? 0;
      const emotional = countMap.get(CONDITIONS.EMOTIONAL) ?? 0;
      condition =
        factual === emotional
          ? crypto.randomInt(2) === 0
            ? CONDITIONS.FACTUAL
            : CONDITIONS.EMOTIONAL
          : factual < emotional
            ? CONDITIONS.FACTUAL
            : CONDITIONS.EMOTIONAL;
    }
    const id = crypto.randomUUID();

    await client.query(
      `INSERT INTO study_sessions (id, session_token_hash, condition)
       VALUES ($1, $2, $3)`,
      [id, tokenHash, condition]
    );
    await client.query(
      `INSERT INTO study_events (session_id, event_type) VALUES ($1, 'consent_given')`,
      [id]
    );
    if (manual) {
      const consumed = await client.query(`UPDATE study_assignment_overrides
        SET state = 'consumed', resolved_at = clock_timestamp()
        WHERE id = $1 AND state = 'pending' RETURNING resolved_at`, [manual.id]);
      if (consumed.rowCount !== 1) throw new Error('Override was not consumed');
      await client.query(`INSERT INTO study_events (session_id, event_type, metadata)
        VALUES ($1, 'assignment_override_used', $2::jsonb)`, [id, JSON.stringify({
          overrideId: manual.id, condition, requestedAt: manual.requested_at,
          consumedAt: consumed.rows[0].resolved_at, method: 'manual_once'
        })]);
    }
    return { id };
  });
}

export async function getSession(id, tokenHash, client = pool) {
  const result = await client.query(
    `SELECT * FROM study_sessions WHERE id = $1 AND session_token_hash = $2`,
    [id, tokenHash]
  );
  return result.rows[0] ?? null;
}

export async function deleteSession(id, tokenHash) {
  const result = await pool.query(
    `DELETE FROM study_sessions WHERE id = $1 AND session_token_hash = $2 RETURNING id`,
    [id, tokenHash]
  );
  return result.rowCount === 1;
}

export async function saveDemographics(id, tokenHash, data) {
  return transaction(async (client) => {
    const result = await client.query(
      `SELECT age, gender, education_years, demographics_completed_at, status
       FROM study_sessions
       WHERE id = $1 AND session_token_hash = $2
         AND status IN ('consented', 'demographics_complete', 'chat_active', 'chat_complete')
         AND outcome_closed_at IS NULL AND posttest_completed_at IS NULL
         AND link_clicked = FALSE AND turn_in_progress = FALSE
       FOR UPDATE`,
      [id, tokenHash]
    );
    const previous = result.rows[0];
    if (!previous) return false;
    const changedFields = [];
    if (previous.age !== data.age) changedFields.push('age');
    if (previous.gender !== data.gender) changedFields.push('gender');
    if (previous.education_years !== data.educationYears) changedFields.push('educationYears');
    // A return without edits does not create an edit event or alter timestamps.
    if (previous.demographics_completed_at && !changedFields.length) return true;
    await client.query(
      `UPDATE study_sessions
       SET age = $3,
           gender = $4,
           education_years = $5,
           demographics_completed_at = COALESCE(demographics_completed_at, NOW()),
           status = CASE WHEN status = 'consented' THEN 'demographics_complete' ELSE status END,
           updated_at = NOW()
       WHERE id = $1 AND session_token_hash = $2`,
      [id, tokenHash, data.age, data.gender, data.educationYears]
    );
    if (previous.demographics_completed_at && changedFields.length) {
      await client.query(
        `INSERT INTO study_events (session_id, event_type, metadata)
         VALUES ($1, 'demographics_updated', $2::jsonb)`,
        [id, JSON.stringify({ changedFields, stage: previous.status })]
      );
    }
    return true;
  });
}

export async function startChat(id, tokenHash) {
  return transaction(async (client) => {
    const session = await getSession(id, tokenHash, client);
    if (!session || !session.demographics_completed_at) return null;

    const existing = await client.query(
      `SELECT id FROM chat_messages WHERE session_id = $1 ORDER BY id LIMIT 1`,
      [id]
    );
    if (existing.rowCount === 0) {
      await client.query(
        `INSERT INTO chat_messages (session_id, role, content, exchange_no)
         VALUES ($1, 'assistant', $2, 0)`,
        [id, OPENING_MESSAGES[session.condition]]
      );
    }
    await client.query(
      `UPDATE study_sessions
       SET chat_started_at = COALESCE(chat_started_at, NOW()),
           status = CASE WHEN status = 'demographics_complete' THEN 'chat_active' ELSE status END,
           updated_at = NOW()
       WHERE id = $1`,
      [id]
    );
    return getConversation(id, client);
  });
}

export async function beginTurn(id, tokenHash) {
  return transaction(async (client) => {
    const result = await client.query(
      `SELECT * FROM study_sessions
       WHERE id = $1 AND session_token_hash = $2
       FOR UPDATE`,
      [id, tokenHash]
    );
    const session = result.rows[0];
    if (!session || !session.chat_started_at || session.chat_completed_at) return null;

    if (session.turn_in_progress) {
      const started = session.turn_started_at ? new Date(session.turn_started_at).getTime() : Date.now();
      if (Date.now() - started < 120_000) {
        const error = new Error('Poprzednia wiadomość jest nadal przetwarzana.');
        error.code = 'TURN_IN_PROGRESS';
        throw error;
      }
    }

    const exchangeNumber = session.user_message_count + 1;
    if (exchangeNumber > 6) return null;

    await client.query(
      `UPDATE study_sessions
       SET turn_in_progress = TRUE, turn_started_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [id]
    );
    const messages = await getConversation(id, client);
    return { condition: session.condition, exchangeNumber, messages };
  });
}

export async function completeTurn({
  id,
  tokenHash,
  exchangeNumber,
  userContent,
  assistantContent,
  model,
  latencyMs,
}) {
  return transaction(async (client) => {
    const result = await client.query(
      `SELECT * FROM study_sessions
       WHERE id = $1 AND session_token_hash = $2
       FOR UPDATE`,
      [id, tokenHash]
    );
    const session = result.rows[0];
    if (
      !session ||
      !session.turn_in_progress ||
      session.chat_completed_at ||
      session.user_message_count + 1 !== exchangeNumber
    ) {
      return null;
    }

    await client.query(
      `INSERT INTO chat_messages (session_id, role, content, exchange_no)
       VALUES ($1, 'user', $2, $3)`,
      [id, userContent, exchangeNumber]
    );
    await client.query(
      `INSERT INTO chat_messages (session_id, role, content, exchange_no, model, latency_ms)
       VALUES ($1, 'assistant', $2, $3, $4, $5)`,
      [id, assistantContent, exchangeNumber, model, latencyMs]
    );
    await client.query(
      `UPDATE study_sessions
       SET user_message_count = $2::smallint,
           turn_in_progress = FALSE,
           turn_started_at = NULL,
           chat_completed_at = CASE WHEN $2::smallint = 6::smallint THEN NOW() ELSE chat_completed_at END,
           status = CASE WHEN $2::smallint = 6::smallint THEN 'chat_complete' ELSE 'chat_active' END,
           updated_at = NOW()
       WHERE id = $1`,
      [id, exchangeNumber]
    );
    if (exchangeNumber === 6) {
      const userMessages = await client.query(
        `SELECT content FROM chat_messages
         WHERE session_id = $1 AND role = 'user'
         ORDER BY id`,
        [id]
      );
      const normalized = userMessages.rows.map((row) => row.content.trim().toLocaleLowerCase('pl-PL'));
      const flags = [];
      if (new Set(normalized).size < 4) flags.push('repeated_user_messages');
      if (normalized.filter((text) => text.split(/\s+/u).length < 4).length >= 4) {
        flags.push('mostly_very_short_messages');
      }
      if (session.chat_started_at && Date.now() - new Date(session.chat_started_at).getTime() < 20_000) {
        flags.push('implausibly_fast_chat');
      }
      await client.query(
        `UPDATE study_sessions SET quality_flags = $2::jsonb WHERE id = $1`,
        [id, JSON.stringify(flags)]
      );
    }
    return getConversation(id, client);
  });
}

export async function abortTurn(id, tokenHash, errorCode) {
  await transaction(async (client) => {
    const session = await getSession(id, tokenHash, client);
    if (!session) return;
    await client.query(
      `UPDATE study_sessions
       SET turn_in_progress = FALSE, turn_started_at = NULL, updated_at = NOW()
       WHERE id = $1`,
      [id]
    );
    await client.query(
      `INSERT INTO study_events (session_id, event_type, metadata)
       VALUES ($1, 'claude_error', $2::jsonb)`,
      [id, JSON.stringify({ code: errorCode })]
    );
  });
}

export async function getConversation(id, client = pool) {
  const result = await client.query(
    `SELECT role, content, exchange_no AS "exchangeNo", created_at AS "createdAt"
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY id`,
    [id]
  );
  return result.rows;
}

export async function getParticipantState(id, tokenHash) {
  const session = await getSession(id, tokenHash);
  if (!session) return null;
  return {
    status: session.status,
    ...(session.status === 'complete' && session.posttest_completed_at ? { condition: session.condition } : {}),
    userCount: session.user_message_count,
    demographics: session.demographics_completed_at ? { age: session.age, gender: session.gender, educationYears: session.education_years } : null,
    outcomeClosed: Boolean(session.outcome_closed_at || session.posttest_completed_at),
    outcomeIntention: session.outcome_intention,
    messages: session.chat_started_at ? await getConversation(id) : [],
  };
}

// The declaration and closure are committed atomically. Retrying the same choice is safe.
export async function saveOutcomeIntention(id, tokenHash, intention) {
  if (typeof intention !== 'boolean') return false;
  return transaction(async (client) => {
    const result = await client.query(
      `SELECT * FROM study_sessions WHERE id = $1 AND session_token_hash = $2 FOR UPDATE`,
      [id, tokenHash]
    );
    const session = result.rows[0];
    if (!session || !session.chat_completed_at) return false;
    if (session.outcome_intention !== null) return session.outcome_intention === intention;
    if (session.outcome_closed_at || session.posttest_completed_at || session.status !== 'chat_complete') return false;
    await client.query(
      `UPDATE study_sessions SET outcome_intention = $2::boolean,
         outcome_intention_at = clock_timestamp(), outcome_closed_at = clock_timestamp(),
         updated_at = clock_timestamp() WHERE id = $1`, [id, intention]);
    await client.query(
      `INSERT INTO study_events (session_id, event_type, metadata)
       VALUES ($1, 'outcome_intention_selected', jsonb_build_object('wantsToOpen', $2::boolean))`,
      [id, intention]);
    return true;
  });
}

// The actual website link exists only on the final screen, regardless of declaration.
export async function recordLinkClick(id, tokenHash, phase) {
  if (phase !== 'debrief') return false;
  return transaction(async (client) => {
    const result = await client.query(
      `SELECT * FROM study_sessions WHERE id = $1 AND session_token_hash = $2 FOR UPDATE`, [id, tokenHash]);
    const session = result.rows[0];
    if (!session || !session.chat_completed_at || !session.posttest_completed_at) return false;
    await client.query(
      `INSERT INTO study_events (session_id, event_type, created_at)
       VALUES ($1, 'debrief_link_clicked', clock_timestamp())`, [id]);
    return true;
  });
}

export async function savePosttest(id, tokenHash, data) {
  const result = await pool.query(
    `UPDATE study_sessions
     SET comfort = $3,
         naturalness = $4,
         chatbot_frequency = $5,
         aias_1 = $6,
         aias_2 = $7,
         aias_3 = $8,
         aias_4 = $9,
         outcome_closed_at = COALESCE(outcome_closed_at, NOW()),
         posttest_completed_at = NOW(),
         completed_at = NOW(),
         status = 'complete',
         updated_at = NOW()
     WHERE id = $1 AND session_token_hash = $2
       AND chat_completed_at IS NOT NULL AND posttest_completed_at IS NULL
       AND outcome_closed_at IS NOT NULL
       AND (outcome_intention IS NOT NULL OR outcome_measurement = 'legacy_click')
     RETURNING condition`,
    [
      id,
      tokenHash,
      data.comfort,
      data.naturalness,
      data.chatbotFrequency,
      ...data.aias,
    ]
  );
  return result.rows[0]?.condition ?? null;
}

export async function exportStudyData() {
  const result = await pool.query(`
    SELECT
      s.id,
      s.consent_version AS "consentVersion",
      s.consented_at AS "consentedAt",
      s.condition,
      EXISTS (SELECT 1 FROM study_events e WHERE e.session_id = s.id
        AND e.event_type = 'assignment_override_used') AS "manualAssignment",
      s.status,
      s.age,
      s.gender,
      s.education_years AS "educationYears",
      s.demographics_completed_at AS "demographicsCompletedAt",
      s.chat_started_at AS "chatStartedAt",
      s.chat_completed_at AS "chatCompletedAt",
      s.user_message_count AS "userMessageCount",
      CASE WHEN s.outcome_measurement = 'legacy_click' THEN s.link_clicked ELSE NULL END AS "linkClicked",
      s.link_clicked_at AS "linkClickedAt",
      s.outcome_closed_at AS "outcomeClosedAt",
      CASE WHEN s.outcome_measurement = 'legacy_click' THEN s.link_clicked ELSE NULL END AS "outcomeLinkClicked",
      s.outcome_intention AS "outcomeIntention",
      s.outcome_intention_at AS "outcomeIntentionAt",
      s.outcome_measurement AS "outcomeMeasurement",
      s.link_clicked_at AS "outcomeLinkClickedAt",
      (debrief.first_clicked_at IS NOT NULL) AS "debriefLinkClicked",
      debrief.first_clicked_at AS "debriefLinkClickedAt",
      s.comfort,
      s.naturalness,
      s.chatbot_frequency AS "chatbotFrequency",
      s.aias_1 AS "aias1",
      s.aias_2 AS "aias2",
      s.aias_3 AS "aias3",
      s.aias_4 AS "aias4",
      s.quality_flags AS "qualityFlags",
      s.posttest_completed_at AS "posttestCompletedAt",
      s.completed_at AS "completedAt",
      s.created_at AS "createdAt",
      COALESCE(
        (SELECT jsonb_agg(jsonb_build_object(
          'role', m.role,
          'content', m.content,
          'exchangeNo', m.exchange_no,
          'model', m.model,
          'latencyMs', m.latency_ms,
          'createdAt', m.created_at
        ) ORDER BY m.id) FROM chat_messages m WHERE m.session_id = s.id),
        '[]'::jsonb
      ) AS conversation,
      COALESCE(
        (SELECT jsonb_agg(jsonb_build_object(
          'type', e.event_type,
          'metadata', e.metadata,
          'createdAt', e.created_at
        ) ORDER BY e.id) FROM study_events e WHERE e.session_id = s.id),
        '[]'::jsonb
      ) AS events
    FROM study_sessions s
    LEFT JOIN LATERAL (
      SELECT MIN(e.created_at) AS first_clicked_at
      FROM study_events e
      WHERE e.session_id = s.id
        AND e.event_type = 'debrief_link_clicked'
        AND s.posttest_completed_at IS NOT NULL
        AND e.created_at >= s.posttest_completed_at
    ) debrief ON TRUE
    ORDER BY s.created_at
  `);
  return result.rows;
}

export async function closeDb() {
  await pool.end();
}
