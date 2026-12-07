import { randomUUID } from 'node:crypto';
import { getAssessments, getSettings, getSubjects, questionPool } from './catalog.mjs';
import { transaction } from './database.mjs';
import { HttpError } from './errors.mjs';
export { HttpError } from './errors.mjs';

async function computeMastery(client, userId, subjects, storedMastery) {
  const assessments = await getAssessments(client);
  const practiceTests = assessments.filter((test) => test.mode === 'practice');
  const { rows: completed } = await client.query(
    `SELECT s.assessment_id, q.state->'attempts' AS attempts
     FROM learning_sessions s
     JOIN quizzes q ON q.id = s.id
     WHERE s.user_id = $1 AND s.assessment_id IS NOT NULL`,
    [userId],
  );
  const mastery = {};
  for (const subject of subjects) {
    const subjectTests = practiceTests.filter((test) => test.subjectIds.includes(subject.id));
    if (!subjectTests.length) {
      mastery[subject.id] = storedMastery[subject.id] || 0;
      continue;
    }
    let attemptedAny = false;
    let totalBest = 0;
    for (const test of subjectTests) {
      const sessions = completed.filter((row) => row.assessment_id === test.id);
      let best = 0;
      let hasTopicAttempts = false;
      for (const session of sessions) {
        const attempts = Array.isArray(session.attempts) ? session.attempts : [];
        const related = attempts.filter((attempt) => attempt.question?.topic === subject.id);
        if (!related.length) {
          continue;
        }
        hasTopicAttempts = true;
        attemptedAny = true;
        const score = related.filter((attempt) => attempt.correct).length / related.length;
        if (score > best) {
          best = score;
        }
      }
      if (hasTopicAttempts) {
        totalBest += best;
      }
    }
    mastery[subject.id] = attemptedAny
      ? Math.round((totalBest / subjectTests.length) * 100)
      : storedMastery[subject.id] || 0;
  }
  return mastery;
}

export async function getProfile(pool, userId, administrative = false) {
  const { rows } = await pool.query(
    `SELECT u.name, p.goal, p.xp, p.mastery, p.diagnostic
     FROM users u
     JOIN profiles p ON p.user_id = u.id
     WHERE u.id = $1`,
    [userId],
  );
  if (!rows[0]) {
    throw new HttpError(404, 'Hisob topilmadi.');
  }
  const { rows: sessions } = await pool.query(
    `SELECT id, completed_at AS date, title, correct, total, xp
     FROM learning_sessions
     WHERE user_id = $1
     ORDER BY completed_at DESC
     LIMIT 100`,
    [userId],
  );
  const {
    rows: [stats],
  } = await pool.query(
    `SELECT
       COALESCE(sum(total), 0)::integer AS completed,
       COALESCE(sum(correct), 0)::integer AS correct,
       count(*)::integer AS "sessionCount",
       COALESCE(
         sum(COALESCE(duration_seconds, minutes*60)/60.0) FILTER (
           WHERE (completed_at AT TIME ZONE 'Asia/Tashkent')::date
             = (now() AT TIME ZONE 'Asia/Tashkent')::date
         ), 0
       )::double precision AS minutes,
       COALESCE(
         jsonb_agg(DISTINCT to_char(
           completed_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD'
         )) FILTER (
           WHERE (completed_at AT TIME ZONE 'Asia/Tashkent')::date
             >= (now() AT TIME ZONE 'Asia/Tashkent')::date - 6
         ), '[]'
       ) AS "activeDays"
     FROM learning_sessions
     WHERE user_id = $1`,
    [userId],
  );
  const subjects = await getSubjects(pool, administrative);
  const mastery = await computeMastery(pool, userId, subjects, rows[0].mastery);
  return { ...rows[0], mastery, ...stats, minutes: Math.round(stats.minutes * 10) / 10, sessions };
}

const publicQuestion = ({ id, topic, topicName, level, text, options }) => ({
  id,
  topic,
  topicName,
  level,
  text,
  options,
});

function pick(pool, topic, level, used, seen = []) {
  return pool
    .filter((question) => !used.includes(question.id) && (!topic || question.topic === topic))
    .sort(
      (a, b) =>
        Math.abs(a.level - level) - Math.abs(b.level - level) ||
        Number(seen.includes(a.id)) - Number(seen.includes(b.id)) ||
        a.id.localeCompare(b.id),
    )[0];
}

export async function startQuiz(pool, userId, input) {
  const assessments = await getAssessments(pool);
  const assessment = input.testId
    ? assessments.find((item) => item.id === input.testId)
    : assessments.find(
        (item) =>
          item.mode === input.mode &&
          (item.mode === 'diagnostic' || item.subjectIds.includes(input.topic)),
      );
  if (!assessment) {
    throw new HttpError(400, 'Test topilmadi yoki nashr qilinmagan.');
  }
  const questions = await questionPool(pool, assessment.id);
  const settings = await getSettings(pool);
  const profile = await getProfile(pool, userId);
  const subjects = assessment.subjectIds.filter((id) =>
    questions.some((question) => question.topic === id),
  );
  const topic = input.topic && subjects.includes(input.topic) ? input.topic : subjects[0];
  const level =
    assessment.mode === 'diagnostic'
      ? 1
      : profile.mastery[topic] >= settings.advancedThreshold
        ? 3
        : profile.mastery[topic] >= settings.intermediateThreshold
          ? 2
          : 1;
  const poolIds = questions.map((question) => question.id);
  const { rows: seenRows } = poolIds.length
    ? await pool.query(
        `SELECT DISTINCT elem->>'questionId' AS id
         FROM quizzes q,
           jsonb_array_elements(COALESCE(q.state->'attempts', '[]'::jsonb)) elem
         WHERE q.user_id = $1 AND (elem->>'questionId') = ANY($2::text[])`,
        [userId, poolIds],
      )
    : { rows: [] };
  const seen = seenRows.map((row) => row.id);
  const question = pick(questions, topic, level, [], seen);
  if (!question || questions.length < assessment.questionCount) {
    throw new HttpError(400, 'Test uchun savollar yetarli emas.');
  }
  const id = randomUUID();
  const state = {
    mode: assessment.mode,
    topic,
    title: assessment.name,
    testId: assessment.id,
    total: assessment.questionCount,
    minutes: assessment.minutes,
    questionId: question.id,
    question,
    pool: questions,
    seen,
    subjects,
    settings,
    attempts: [],
    startedAt: Date.now(),
    lastAnsweredAt: Date.now(),
  };
  await pool.query('INSERT INTO quizzes (id,user_id,state,assessment_id) VALUES ($1,$2,$3,$4)', [
    id,
    userId,
    state,
    assessment.id,
  ]);
  return {
    id,
    question: publicQuestion(question),
    total: state.total,
    title: state.title,
    mode: state.mode,
    topic,
  };
}

export async function answerQuestion(pool, userId, quizId, input) {
  return transaction(pool, async (client) => {
    await client.query('SELECT user_id FROM profiles WHERE user_id=$1 FOR UPDATE', [userId]);
    const {
      rows: [row],
    } = await client.query(
      'SELECT state FROM quizzes WHERE id=$1 AND user_id=$2 AND expires_at>now() FOR UPDATE',
      [quizId, userId],
    );
    if (!row) {
      throw new HttpError(404, 'Mashg‘ulot topilmadi yoki muddati tugadi.');
    }
    const state = row.state;
    if (!state.pool) {
      throw new HttpError(409, 'Test yangilangan. Mashg‘ulotni qayta boshlang.');
    }
    if (
      state.lastResponse &&
      state.lastQuestionId === input.questionId &&
      state.lastSelected === input.selected
    ) {
      return {
        ...state.lastResponse,
        profile: state.done ? await getProfile(client, userId) : null,
      };
    }
    if (state.done || state.questionId !== input.questionId) {
      throw new HttpError(409, 'Bu savolga javob berilgan.');
    }
    const question = state.question;
    if (
      !Number.isInteger(input.selected) ||
      input.selected < 0 ||
      input.selected >= question.options.length
    ) {
      throw new HttpError(400, 'Javobni tanlang.');
    }
    const correct = input.selected === question.correct;
    const now = Date.now();
    state.attempts.push({
      questionId: question.id,
      question,
      selected: input.selected,
      correct,
      answeredAt: new Date(now).toISOString(),
      seconds: Math.max(0, Math.round((now - state.lastAnsweredAt) / 1000)),
    });
    state.lastAnsweredAt = now;
    state.done = state.attempts.length === state.total;
    let nextQuestion = null;
    let profile = null;
    let xp = null;
    if (state.done) {
      const {
        rows: [current],
      } = await client.query('SELECT mastery, diagnostic FROM profiles WHERE user_id=$1', [userId]);
      const storedMastery = { ...current.mastery };
      if (state.mode === 'diagnostic' && !current.diagnostic) {
        for (const topic of state.subjects) {
          const related = state.attempts.filter((attempt) => attempt.question.topic === topic);
          if (!related.length) {
            continue;
          }
          const earned = related.reduce(
            (sum, attempt) => sum + (attempt.correct ? 25 + attempt.question.level * 10 : 0),
            0,
          );
          storedMastery[topic] = Math.max(
            storedMastery[topic] || 0,
            Math.min(95, Math.round(15 + (earned / related.length) * 1.5)),
          );
        }
      }
      const count = state.attempts.filter((attempt) => attempt.correct).length;
      const { rows: prior } = await client.query(
        `SELECT 1
         FROM learning_sessions s
         JOIN quizzes q ON q.id = s.id
         WHERE s.user_id = $1
           AND (s.assessment_id = $2::uuid OR q.state->>'testId' = $2::uuid::text)
         LIMIT 1`,
        [userId, state.testId],
      );
      const alreadyCompleted =
        prior.length > 0 || (state.mode === 'diagnostic' && current.diagnostic);
      xp = alreadyCompleted
        ? 0
        : count * state.settings.correctXp + (state.total - count) * state.settings.incorrectXp;
      const {
        rows: [active],
      } = await client.query('SELECT id FROM assessments WHERE id=$1', [state.testId]);
      await client.query(
        'INSERT INTO learning_sessions (id,user_id,title,correct,total,xp,minutes,assessment_id,duration_seconds) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [
          quizId,
          userId,
          state.title,
          count,
          state.total,
          xp,
          state.minutes,
          active?.id || null,
          Math.max(0, Math.round((now - state.startedAt) / 1000)),
        ],
      );
      await client.query('UPDATE quizzes SET state=$2 WHERE id=$1', [quizId, state]);
      const subjects = await getSubjects(client, true);
      const mastery = await computeMastery(client, userId, subjects, storedMastery);
      await client.query(
        'UPDATE profiles SET mastery=$2,xp=xp+$3,diagnostic=diagnostic OR $4 WHERE user_id=$1',
        [userId, mastery, xp, state.mode === 'diagnostic'],
      );
      profile = await getProfile(client, userId);
    } else {
      const used = state.attempts.map((attempt) => attempt.questionId);
      const level = Math.max(1, Math.min(3, question.level + (correct ? 1 : -1)));
      const startIndex = Math.max(0, state.subjects.indexOf(state.topic));
      const topic =
        state.subjects.length > 1
          ? state.subjects[(startIndex + state.attempts.length) % state.subjects.length]
          : state.topic;
      let next = pick(state.pool, topic, level, used, state.seen || []);
      if (!next) {
        next = pick(state.pool, null, level, used, state.seen || []);
      }
      state.question = next;
      state.questionId = next.id;
      nextQuestion = publicQuestion(next);
    }
    state.lastQuestionId = input.questionId;
    state.lastSelected = input.selected;
    state.lastResponse = {
      correct: question.correct,
      explanation: question.explanation,
      nextQuestion,
      done: state.done,
      xp,
    };
    await client.query('UPDATE quizzes SET state=$2 WHERE id=$1', [quizId, state]);
    return { ...state.lastResponse, profile };
  });
}
