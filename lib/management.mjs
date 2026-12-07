import { randomUUID } from 'node:crypto';
import {
  createUser,
  hashPassword,
  normalizeEmail,
  validEmail,
  validName,
  validPassword,
} from './auth.mjs';
import {
  boolean,
  getAssessments,
  getSettings,
  getSubjects,
  integer,
  questionPool,
  strings,
  text,
} from './catalog.mjs';
import { transaction } from './database.mjs';
import { HttpError } from './errors.mjs';
import { getProfile } from './learning.mjs';

const entities = {
  subjects: 'subjects',
  questions: 'questions',
  tests: 'assessments',
  users: 'users',
};

function userInput(input) {
  const email = normalizeEmail(input.email);
  if (!validEmail(email) || !validName(input.name) || !['admin', 'student'].includes(input.role)) {
    throw new HttpError(400, 'Ism, elektron pochta va ruxsatni tekshiring.');
  }
  return { email, name: input.name.trim(), role: input.role, disabled: boolean(input.disabled) };
}

async function saveSubject(client, id, input, update) {
  const values = [
    id,
    text(input.name, 'Fan', 100),
    text(input.subtitle, 'Yo‘nalish', 100, true),
    text(input.symbol, 'Belgi', 8),
    input.color,
    integer(input.time, 'Dars vaqti', 1, 240),
    JSON.stringify(strings(input.theory, 'Dars', 50).map((item) => text(item, 'Dars', 4000))),
    text(input.example, 'Misol', 4000, true),
    boolean(input.published),
    integer(input.position, 'Tartib', 0, 10000),
  ];
  if (!['purple', 'orange', 'green', 'blue'].includes(input.color)) {
    throw new HttpError(400, 'Rangni tekshiring.');
  }
  const result = update
    ? await client.query(
        'UPDATE subjects SET name=$2, subtitle=$3, symbol=$4, color=$5, time=$6, theory=$7, example=$8, published=$9, position=$10 WHERE id=$1',
        values,
      )
    : await client.query(
        'INSERT INTO subjects (id,name,subtitle,symbol,color,time,theory,example,published,position) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        values,
      );
  if (!result.rowCount) {
    throw new HttpError(404, 'Fan topilmadi.');
  }
}

async function saveQuestion(client, id, input, update) {
  const options = strings(input.options, 'Javoblar', 8).map((item) => text(item, 'Javob', 1000));
  if (
    options.length < 2 ||
    options.length !== input.options.length ||
    new Set(options).size !== options.length
  ) {
    throw new HttpError(400, 'Kamida ikkita takrorlanmagan javob kiriting.');
  }
  const values = [
    id,
    text(input.topic, 'Fan', 100),
    integer(input.level, 'Daraja', 1, 3),
    text(input.text, 'Savol', 4000),
    JSON.stringify(options),
    integer(input.correct, 'To‘g‘ri javob', 0, options.length - 1),
    text(input.explanation, 'Izoh', 4000, true),
    boolean(input.published),
  ];
  const result = update
    ? await client.query(
        'UPDATE questions SET subject_id=$2, level=$3, text=$4, options=$5, correct=$6, explanation=$7, published=$8 WHERE id=$1',
        values,
      )
    : await client.query(
        'INSERT INTO questions (id,subject_id,level,text,options,correct,explanation,published) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        values,
      );
  if (!result.rowCount) {
    throw new HttpError(404, 'Savol topilmadi.');
  }
}

async function saveAssessment(client, id, input, update) {
  if (!['diagnostic', 'practice'].includes(input.mode)) {
    throw new HttpError(400, 'Test turini tekshiring.');
  }
  const subjectIds = [...new Set(strings(input.subjectIds, 'Fanlar', 100))];
  const questionIds = [...new Set(strings(input.questionIds, 'Savollar', 1000))];
  if (!subjectIds.length) {
    throw new HttpError(400, 'Kamida bitta fan tanlang.');
  }
  const values = [
    id,
    text(input.name, 'Test', 150),
    input.mode,
    integer(input.questionCount, 'Savollar soni', 1, 100),
    integer(input.minutes, 'Vaqt', 1, 240),
    boolean(input.published),
    integer(input.position, 'Tartib', 0, 10000),
  ];
  const result = update
    ? await client.query(
        'UPDATE assessments SET name=$2, mode=$3, question_count=$4, minutes=$5, published=$6, position=$7 WHERE id=$1',
        values,
      )
    : await client.query(
        'INSERT INTO assessments (id,name,mode,question_count,minutes,published,position) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        values,
      );
  if (!result.rowCount) {
    throw new HttpError(404, 'Test topilmadi.');
  }
  await client.query('DELETE FROM assessment_subjects WHERE assessment_id=$1', [id]);
  await client.query('DELETE FROM assessment_questions WHERE assessment_id=$1', [id]);
  for (const subjectId of subjectIds) {
    await client.query('INSERT INTO assessment_subjects VALUES ($1,$2)', [id, subjectId]);
  }
  for (const questionId of questionIds) {
    if (
      !(
        await client.query('SELECT 1 FROM questions WHERE id=$1 AND subject_id=ANY($2::text[])', [
          questionId,
          subjectIds,
        ])
      ).rowCount
    ) {
      throw new HttpError(400, 'Tanlangan savol test fanlariga mos emas.');
    }
    await client.query('INSERT INTO assessment_questions VALUES ($1,$2)', [id, questionId]);
  }
  if (input.selectionMode && !['all', 'selected'].includes(input.selectionMode)) {
    throw new HttpError(400, 'Savollar to‘plamini tekshiring.');
  }
  const selected = input.selectionMode === 'selected' || questionIds.length > 0;
  await client.query('UPDATE assessments SET select_questions=$2 WHERE id=$1', [id, selected]);
  if (input.published && (await questionPool(client, id)).length < input.questionCount) {
    throw new HttpError(400, 'Testni nashr qilish uchun yetarli faol savollar mavjud emas.');
  }
}

async function saveSettings(client, input, config) {
  const current = await getSettings(client, config);
  const goals = input.dailyGoals;
  if (!Array.isArray(goals) || !goals.length || goals.length > 12) {
    throw new HttpError(400, 'Kunlik maqsadlarni tekshiring.');
  }
  const levelNames = strings(input.levelNames, 'Darajalar', 3).map((name) =>
    text(name, 'Daraja', 40),
  );
  if (levelNames.length !== 3 || new Set(levelNames).size !== 3) {
    throw new HttpError(400, 'Uchta takrorlanmagan daraja nomini kiriting.');
  }
  const data = {
    ...current,
    name: text(input.name, 'Sayt nomi', 40),
    tagline: text(input.tagline, 'Shior', 200, true),
    heroTitle: text(input.heroTitle, 'Sarlavha', 200),
    heroDescription: text(input.heroDescription, 'Tavsif', 1000, true),
    registrationOpen: boolean(input.registrationOpen),
    dailyGoals: [...new Set(goals.map((goal) => integer(goal, 'Kunlik maqsad', 1, 240)))].sort(
      (a, b) => a - b,
    ),
    levelNames,
  };
  data.correctXp = integer(input.correctXp, 'To‘g‘ri javob XP', 0, 100);
  data.incorrectXp = integer(input.incorrectXp, 'Xato javob XP', 0, data.correctXp);
  data.masteryGain = integer(input.masteryGain, 'O‘zlashtirish o‘sishi', 0, 100);
  data.masteryLoss = integer(input.masteryLoss, 'O‘zlashtirish kamayishi', 0, 100);
  data.intermediateThreshold = integer(input.intermediateThreshold, 'O‘rta daraja', 1, 98);
  data.advancedThreshold = integer(
    input.advancedThreshold,
    'Yuqori daraja',
    data.intermediateThreshold + 1,
    100,
  );
  await client.query('UPDATE site_settings SET data=$1, updated_at=now() WHERE id=true', [data]);
}

export async function handleManagement(req, pathname, pool, config, user, readBody, json) {
  if (user.role !== 'admin') {
    throw new HttpError(403, 'Bu amal uchun ruxsat yo‘q.');
  }
  const parts = pathname.slice('/api/admin/'.length).split('/');
  const [entity, id, detail] = parts;
  const url = new URL(req.url, config.origin);
  const page = Number(url.searchParams.get('page') || 0);
  if (!Number.isInteger(page) || page < 0 || page > 1000000) {
    throw new HttpError(400, 'Sahifani tekshiring.');
  }
  if (req.method === 'GET') {
    if (entity === 'overview') {
      const {
        rows: [stats],
      } = await pool.query(`SELECT
        (SELECT count(*)::integer FROM users) AS users,
        (SELECT count(*)::integer FROM subjects) AS subjects,
        (SELECT count(*)::integer FROM questions) AS questions,
        (SELECT count(*)::integer FROM assessments) AS tests,
        (SELECT count(*)::integer FROM learning_sessions) AS sessions,
        (SELECT count(DISTINCT user_id)::integer FROM quizzes WHERE started_at >= now()-interval '7 days') AS active,
        (SELECT COALESCE(round(sum(correct)*100.0/NULLIF(sum(total),0)),0)::integer FROM learning_sessions) AS accuracy`);
      const { rows: recent } = await pool.query(
        'SELECT s.id, u.name, s.title, s.correct, s.total, s.completed_at AS date FROM learning_sessions s JOIN users u ON u.id=s.user_id ORDER BY s.completed_at DESC LIMIT 8',
      );
      return json(200, { stats, recent });
    }
    if (entity === 'settings') {
      return json(200, { settings: await getSettings(pool, config) });
    }
    if (entity === 'subjects') {
      return json(200, { subjects: await getSubjects(pool, true) });
    }
    if (entity === 'tests') {
      return json(200, { tests: await getAssessments(pool, true) });
    }
    if (entity === 'questions') {
      const search = (url.searchParams.get('q') || '').slice(0, 100);
      const subject = url.searchParams.get('subject') || '';
      const subjects = (url.searchParams.get('subjects') || '')
        .split(',')
        .filter(Boolean)
        .slice(0, 100);
      const { rows } = await pool.query(
        `SELECT q.id, q.subject_id AS topic, s.name AS "topicName", q.level,q.text,q.options,q.correct,q.explanation,q.published
        FROM questions q JOIN subjects s ON s.id=q.subject_id WHERE ($1='' OR q.subject_id=$1) AND ($2='' OR q.text ILIKE '%' || $2 || '%')
        AND (cardinality($4::text[]) = 0 OR q.subject_id = ANY($4::text[]))
        ORDER BY s.position,q.id LIMIT 101 OFFSET $3`,
        [subject, search, page * 100, subjects],
      );
      return json(200, { questions: rows.slice(0, 100), hasMore: rows.length > 100 });
    }
    if (entity === 'users' && id) {
      const {
        rows: [account],
      } = await pool.query(
        'SELECT id,email,name,role,disabled,created_at AS "createdAt" FROM users WHERE id=$1',
        [id],
      );
      if (!account) {
        throw new HttpError(404, 'Hisob topilmadi.');
      }
      if (detail === 'sessions' && parts[3]) {
        const {
          rows: [session],
        } = await pool.query(
          "SELECT q.id, COALESCE(s.title,q.state->>'title','Test') AS title, COALESCE(s.completed_at,q.started_at) AS completed_at, s.correct,s.total,s.xp,s.duration_seconds,q.state,q.expires_at FROM quizzes q LEFT JOIN learning_sessions s ON s.id=q.id WHERE q.id=$1 AND q.user_id=$2",
          [parts[3], id],
        );
        if (!session) {
          throw new HttpError(404, 'Natija topilmadi.');
        }
        const attempts = [];
        for (const attempt of session.state.attempts) {
          const question =
            attempt.question ||
            (
              await pool.query(
                'SELECT id,subject_id AS topic,level,text,options,correct,explanation FROM questions WHERE id=$1',
                [attempt.questionId],
              )
            ).rows[0];
          attempts.push({
            ...attempt,
            question: question || { text: 'O‘chirilgan savol', options: [], correct: null },
          });
        }
        return json(200, {
          session: {
            id: session.id,
            title: session.title,
            date: session.completed_at,
            correct: session.correct ?? attempts.filter((attempt) => attempt.correct).length,
            total: session.total ?? session.state.total ?? attempts.length,
            answered: attempts.length,
            status: session.state.done
              ? 'completed'
              : new Date(session.expires_at) > new Date()
                ? 'active'
                : 'unfinished',
            xp: session.xp || 0,
            durationSeconds: session.duration_seconds,
            attempts,
          },
        });
      }
      const days = Number(url.searchParams.get('days') || 0);
      if (![0, 7, 30].includes(days)) {
        throw new HttpError(400, 'Sana oralig‘ini tekshiring.');
      }
      const { rows: history } = await pool.query(
        `SELECT q.id,COALESCE(s.title,q.state->>'title','Test') AS title,
          COALESCE(s.completed_at,q.started_at) AS date,
          COALESCE(s.correct,(SELECT count(*)::integer FROM jsonb_array_elements(COALESCE(q.state->'attempts', '[]'::jsonb)) a WHERE (a->>'correct')::boolean)) AS correct,
          COALESCE(s.total,(q.state->>'total')::integer,0) AS total,
          COALESCE(s.xp,0) AS xp,s.duration_seconds AS "durationSeconds",
          jsonb_array_length(COALESCE(q.state->'attempts', '[]'::jsonb)) AS answered,
          CASE WHEN s.id IS NOT NULL THEN 'completed' WHEN q.expires_at>now() THEN 'active' ELSE 'unfinished' END AS status
         FROM quizzes q LEFT JOIN learning_sessions s ON s.id=q.id
         WHERE q.user_id=$1 AND ($3::integer=0 OR COALESCE(s.completed_at,q.started_at)>=now()-$3::integer*interval '1 day')
         ORDER BY COALESCE(s.completed_at,q.started_at) DESC LIMIT 51 OFFSET $2`,
        [id, page * 50, days],
      );
      return json(200, {
        user: account,
        profile: await getProfile(pool, id, true),
        sessions: history.slice(0, 50),
        hasMore: history.length > 50,
      });
    }
    if (entity === 'users') {
      const search = (url.searchParams.get('q') || '').slice(0, 100);
      const { rows } = await pool.query(
        `SELECT u.id,u.email,u.name,u.role,u.disabled,p.mastery,p.xp,u.created_at AS "createdAt",
        (SELECT count(*)::integer FROM learning_sessions WHERE user_id=u.id) AS "sessionCount",
        (SELECT max(completed_at) FROM learning_sessions WHERE user_id=u.id) AS "lastActive"
        FROM users u JOIN profiles p ON p.user_id=u.id WHERE $1='' OR u.name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%'
        ORDER BY u.created_at,u.id LIMIT 51 OFFSET $2`,
        [search, page * 50],
      );
      return json(200, { users: rows.slice(0, 50), hasMore: rows.length > 50 });
    }
  }
  const input = req.method === 'DELETE' ? {} : await readBody(req, 1048576);
  try {
    const savedId = await transaction(pool, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(73419207)');
      const {
        rows: [actor],
      } = await client.query('SELECT role,disabled FROM users WHERE id=$1 FOR UPDATE', [user.id]);
      if (!actor || actor.role !== 'admin' || actor.disabled) {
        throw new HttpError(403, 'Bu amal uchun ruxsat yo‘q.');
      }
      if (entity === 'settings') {
        await saveSettings(client, input, config);
        return null;
      }
      const table = entities[entity];
      if (!table) {
        throw new HttpError(404, 'Topilmadi.');
      }
      if (req.method === 'DELETE') {
        if (entity === 'users' && id === user.id) {
          throw new HttpError(400, 'O‘z hisobingizni o‘chira olmaysiz.');
        }
        const result = await client.query(`DELETE FROM ${table} WHERE id=$1`, [id]);
        if (!result.rowCount) {
          throw new HttpError(404, 'Topilmadi.');
        }
        return id;
      }
      const targetId = id || randomUUID();
      if (entity === 'subjects') {
        await saveSubject(client, targetId, input, Boolean(id));
      } else if (entity === 'questions') {
        await saveQuestion(client, targetId, input, Boolean(id));
      } else if (entity === 'tests') {
        await saveAssessment(client, targetId, input, Boolean(id));
      } else if (entity === 'users') {
        if (!id) {
          if (!validPassword(input.password)) {
            throw new HttpError(400, 'Parol 12–128 belgidan iborat bo‘lsin.');
          }
          const account = userInput(input);
          const created = await createUser(client, { ...account, password: input.password });
          await client.query('UPDATE users SET disabled=$2 WHERE id=$1', [
            created,
            account.disabled,
          ]);
          return created;
        }
        const {
          rows: [current],
        } = await client.query(
          'SELECT email,name,role,disabled FROM users WHERE id=$1 FOR UPDATE',
          [id],
        );
        if (!current) {
          throw new HttpError(404, 'Hisob topilmadi.');
        }
        const account = userInput({ ...current, ...input });
        if (id === user.id && (account.role !== 'admin' || account.disabled)) {
          throw new HttpError(400, 'O‘z administrator huquqingizni o‘zgartira olmaysiz.');
        }
        await client.query('UPDATE users SET email=$2,name=$3,role=$4,disabled=$5 WHERE id=$1', [
          id,
          account.email,
          account.name,
          account.role,
          account.disabled,
        ]);
        if (input.password) {
          if (!validPassword(input.password)) {
            throw new HttpError(400, 'Parol 12–128 belgidan iborat bo‘lsin.');
          }
          await client.query('UPDATE users SET password_hash=$2 WHERE id=$1', [
            id,
            await hashPassword(input.password),
          ]);
        }
        if (
          input.password ||
          current.email !== account.email ||
          current.role !== account.role ||
          current.disabled !== account.disabled
        ) {
          await client.query('DELETE FROM auth_sessions WHERE user_id=$1', [id]);
        }
      }
      return targetId;
    });
    return json(req.method === 'POST' ? 201 : 200, { id: savedId, updated: true });
  } catch (error) {
    if (error.code === '23505') {
      throw new HttpError(409, 'Bu elektron pochta allaqachon ishlatilgan.');
    }
    if (['23503', '22P02', '23514'].includes(error.code)) {
      throw new HttpError(400, 'Ma’lumotlar yoki bog‘langan yozuvlarni tekshiring.');
    }
    throw error;
  }
}
