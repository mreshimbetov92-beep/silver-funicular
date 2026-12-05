export async function maintainDatabase(pool) {
  await pool.query('DELETE FROM auth_sessions WHERE expires_at <= now()');
  await pool.query('DELETE FROM rate_limits WHERE expires_at <= now()');
  await pool.query(`DELETE FROM quizzes WHERE expires_at <= now()
    AND NOT EXISTS (SELECT 1 FROM learning_sessions s WHERE s.id = quizzes.id)
    AND COALESCE(jsonb_array_length(state->'attempts'),0)=0`);
  await pool.query(`UPDATE quizzes SET state=state-'pool'-'question'-'lastResponse'
    WHERE expires_at<=now() AND state ? 'pool'`);
}
