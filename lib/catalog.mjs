import { HttpError } from './errors.mjs';

export async function getSettings(pool, config = {}) {
  const {
    rows: [row],
  } = await pool.query('SELECT data FROM site_settings WHERE id = true');
  return {
    ...row.data,
    registrationOpen: row.data.registrationOpen ?? config.registrationOpen ?? false,
  };
}

export async function getSubjects(pool, administrative = false) {
  const { rows } = await pool.query(`SELECT s.*, count(q.id)::integer AS "questionCount"
    FROM subjects s LEFT JOIN questions q ON q.subject_id = s.id ${administrative ? '' : 'AND q.published'}
    ${administrative ? '' : 'WHERE s.published'}
    GROUP BY s.id ORDER BY s.position, s.name`);
  return rows;
}

export async function questionPool(pool, assessmentId, administrative = false) {
  const { rows } = await pool.query(
    `SELECT q.id, q.subject_id AS topic, s.name AS "topicName", q.level,
    q.text, q.options, q.correct, q.explanation, q.published
    FROM questions q JOIN subjects s ON s.id = q.subject_id
    WHERE ${administrative ? 'true' : 'q.published AND s.published'}
    AND EXISTS (SELECT 1 FROM assessment_subjects a WHERE a.assessment_id = $1 AND a.subject_id = q.subject_id)
    AND (NOT (SELECT select_questions FROM assessments WHERE id = $1)
      OR EXISTS (SELECT 1 FROM assessment_questions a WHERE a.assessment_id = $1 AND a.question_id = q.id))
    ORDER BY q.id`,
    [assessmentId],
  );
  return rows;
}

export async function getAssessments(pool, administrative = false) {
  const { rows } =
    await pool.query(`SELECT a.*, a.question_count AS "questionCount", a.select_questions AS "selectQuestions",
    COALESCE((SELECT jsonb_agg(s.id ORDER BY s.position,s.name) FROM assessment_subjects x JOIN subjects s ON s.id=x.subject_id WHERE x.assessment_id=a.id), '[]') AS "subjectIds",
    COALESCE((SELECT jsonb_agg(question_id ORDER BY question_id) FROM assessment_questions WHERE assessment_id=a.id), '[]') AS "questionIds",
    (SELECT count(*)::integer FROM questions q JOIN subjects s ON s.id=q.subject_id
      WHERE q.published AND s.published
      AND EXISTS (SELECT 1 FROM assessment_subjects x WHERE x.assessment_id=a.id AND x.subject_id=q.subject_id)
      AND (NOT a.select_questions OR EXISTS (SELECT 1 FROM assessment_questions x WHERE x.assessment_id=a.id AND x.question_id=q.id))) AS available
    FROM assessments a ${administrative ? '' : 'WHERE a.published'} ORDER BY a.position,a.name`);
  return administrative
    ? rows
    : rows.filter((assessment) => assessment.available >= assessment.questionCount);
}

export async function getCatalog(pool, config = {}) {
  return {
    subjects: await getSubjects(pool),
    tests: await getAssessments(pool),
    settings: await getSettings(pool, config),
  };
}

export function text(value, label, max = 150, optional = false) {
  if (typeof value !== 'string' || value.trim().length > max || (!optional && !value.trim())) {
    throw new HttpError(400, `${label}: qiymatni tekshiring.`);
  }
  return value.trim();
}

export function integer(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new HttpError(400, `${label}: ${min}–${max} oralig‘ida bo‘lsin.`);
  }
  return value;
}

export function boolean(value) {
  if (typeof value !== 'boolean') {
    throw new HttpError(400, 'Holatni tekshiring.');
  }
  return value;
}

export function strings(value, label, max = 100) {
  if (
    !Array.isArray(value) ||
    value.length > max ||
    value.some((item) => typeof item !== 'string')
  ) {
    throw new HttpError(400, `${label}: ro‘yxatni tekshiring.`);
  }
  return [...value];
}
