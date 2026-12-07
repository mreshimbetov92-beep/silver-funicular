import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { testDatabase } from './postgres.mjs';
import { createAppServer } from '../server.mjs';
import { createDatabase } from '../lib/database.mjs';
import { loadConfig } from '../lib/config.mjs';
import { hashToken } from '../lib/auth.mjs';
import { migrate } from '../scripts/migrate.mjs';
import { adminCredentials, syncAdministrator } from '../lib/admin.mjs';
import { maintainDatabase } from '../lib/maintenance.mjs';

test('production API with real PostgreSQL', async (t) => {
  const database = await testDatabase();
  const origin = 'https://idrok.test';
  const config = loadConfig({
    DATABASE_URL: database.url,
    APP_ORIGIN: origin,
    NODE_ENV: 'production',
    REGISTRATION_OPEN: 'true',
  });
  const owner = createDatabase(config);
  let pool;
  let server;
  const password = 'test-only-password-strong';
  let studentCookie;
  let secondCookie;
  let adminCookie;
  let studentId;
  let adminId;
  try {
    const runtimePassword = randomBytes(32).toString('hex');
    await migrate(owner, { APP_DB_USER: 'idrok_test_app', APP_DB_PASSWORD: runtimePassword });
    await migrate(owner);
    const runtimeUrl = new URL(database.url);
    runtimeUrl.username = 'idrok_test_app';
    runtimeUrl.password = runtimePassword;
    pool = createDatabase({ ...config, databaseUrl: runtimeUrl.href });
    server = createAppServer(config, pool);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const request = (path, method = 'GET', body, cookie, extra = {}) =>
      fetch(base + path, {
        method,
        headers: {
          Origin: origin,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(cookie ? { Cookie: cookie } : {}),
          ...extra,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const cookie = (response) => response.headers.get('set-cookie').split(';')[0];
    const login = (email) => request('/api/session', 'POST', { email, password });

    await t.test('idempotent migrations and restricted runtime database role', async () => {
      assert.equal(
        (await owner.query('SELECT count(*)::integer AS count FROM schema_migrations')).rows[0]
          .count,
        2,
      );
      await assert.rejects(pool.query('CREATE TABLE forbidden (id integer)'), /permission denied/);
      const {
        rows: [role],
      } = await pool.query(
        'SELECT rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = current_user',
      );
      assert.deepEqual(role, { rolsuper: false, rolcreatedb: false, rolcreaterole: false });
    });
    await t.test('static isolation, HTTPS headers, HTTP methods and database health', async () => {
      assert.equal((await request('/health')).status, 200);
      const response = await request('/');
      assert.equal(response.status, 200);
      assert.match(response.headers.get('strict-transport-security'), /max-age/);
      const html = await response.text();
      const asset = html.match(/src="([^"]+\.js)"/)[1];
      const javascript = await (await request(asset)).text();
      assert(!javascript.includes(password));
      assert(!javascript.includes('x ni toping.'));
      assert(!javascript.includes('react-dom-client.development'));
      for (const path of [
        '/.env',
        '/server.mjs',
        '/lib/auth.mjs',
        '/migrations/001_accounts.sql',
        '/%2e%2e%2fpackage.json',
        '/missing.js',
      ]) {
        assert.equal((await request(path)).status, 404, path);
      }
      assert.equal((await request('/api/profile', 'PUT', {})).status, 405);
      assert.equal((await request('/api/unknown')).status, 404);
      assert.equal((await request('/api/demo-session')).status, 404);
      assert.equal((await request('/api/profile')).status, 401);
    });
    await t.test(
      'registration validates credentials, prevents role escalation and isolates accounts',
      async () => {
        assert.equal(
          (await request('/api/register', 'POST', { name: 'Student', email: 'bad', password }))
            .status,
          400,
        );
        assert.equal(
          (
            await request('/api/register', 'POST', {
              name: 'Student',
              email: 'short@example.com',
              password: 'short',
            })
          ).status,
          400,
        );
        const response = await request('/api/register', 'POST', {
          name: 'Student',
          email: ' STUDENT@EXAMPLE.COM ',
          password,
          role: 'admin',
        });
        assert.equal(response.status, 201);
        const data = await response.json();
        assert.equal(data.user.role, 'student');
        assert.equal(data.user.email, 'student@example.com');
        studentId = data.user.id;
        studentCookie = cookie(response);
        for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) {
          assert(response.headers.get('set-cookie').includes(flag));
        }
        const stored = (
          await owner.query('SELECT password_hash FROM users WHERE id = $1', [studentId])
        ).rows[0].password_hash;
        assert(stored.startsWith('scrypt:'));
        assert(!stored.includes(password));
        const profile = (
          await (await request('/api/profile', 'GET', undefined, studentCookie)).json()
        ).profile;
        assert.equal(profile.xp, 0);
        assert.equal(profile.completed, 0);
        assert.deepEqual(profile.sessions, []);
        const second = await request('/api/register', 'POST', {
          name: 'Second',
          email: 'second@example.com',
          password,
        });
        assert.equal(second.status, 201);
        secondCookie = cookie(second);
        assert.equal(
          (await request('/api/admin/users', 'GET', undefined, studentCookie)).status,
          403,
        );
        assert.equal(
          (
            await request(
              `/api/admin/users/${studentId}`,
              'PATCH',
              { role: 'admin', disabled: false },
              studentCookie,
            )
          ).status,
          403,
        );
      },
    );
    await t.test(
      'CSRF, malformed input, body limits, login failure, tampered and expired sessions',
      async () => {
        assert.equal(
          (
            await request(
              '/api/session',
              'POST',
              { email: 'student@example.com', password },
              undefined,
              { Origin: 'https://evil.test' },
            )
          ).status,
          403,
        );
        assert.equal((await request('/api/session', 'POST', null)).status, 400);
        assert.equal(
          (
            await request('/api/session', 'POST', {
              email: 'student@example.com',
              password: 'wrong',
            })
          ).status,
          401,
        );
        assert.equal(
          (await request('/api/session', 'POST', { payload: 'x'.repeat(9000) })).status,
          413,
        );
        assert.equal(
          (await request('/api/session', 'POST', {}, undefined, { 'Content-Type': 'text/plain' }))
            .status,
          415,
        );
        assert.equal(
          (await (await request('/api/session', 'GET', undefined, studentCookie + 'x')).json())
            .authenticated,
          false,
        );
        const response = await login('student@example.com');
        assert.equal(response.status, 200);
        const token = cookie(response).split('=')[1];
        assert.equal(
          (await owner.query('SELECT 1 FROM auth_sessions WHERE token_hash = $1', [token]))
            .rowCount,
          0,
        );
        await owner.query(
          "UPDATE auth_sessions SET expires_at = now() - interval '1 second' WHERE token_hash = $1",
          [hashToken(token)],
        );
        assert.equal(
          (await (await request('/api/session', 'GET', undefined, cookie(response))).json())
            .authenticated,
          false,
        );
      },
    );
    await t.test('profile updates cannot overwrite XP or another user’s data', async () => {
      const response = await request(
        '/api/profile',
        'PATCH',
        { name: 'Updated', goal: 20, xp: 999999, role: 'admin', userId: 'someone-else' },
        studentCookie,
      );
      assert.equal(response.status, 200);
      const { profile } = await response.json();
      assert.equal(profile.name, 'Updated');
      assert.equal(profile.goal, 20);
      assert.equal(profile.xp, 0);
      assert.equal(
        (await (await request('/api/profile', 'GET', undefined, secondCookie)).json()).profile.name,
        'Second',
      );
    });
    await t.test(
      'server graded adaptive quizzes hide answers and reject cross-user access and replay',
      async () => {
        const start = await request(
          '/api/quizzes',
          'POST',
          { mode: 'diagnostic', topic: 'algebra' },
          studentCookie,
        );
        assert.equal(start.status, 201);
        let { id, question } = await start.json();
        assert.equal(question.correct, undefined);
        assert.equal(question.explanation, undefined);
        assert.equal(
          (await request(`/api/quizzes/${id}/answers`, 'POST', {}, studentCookie)).status,
          409,
        );
        assert.equal(
          (
            await request(
              `/api/quizzes/${id}/answers`,
              'POST',
              { questionId: question.id, selected: 0 },
              secondCookie,
            )
          ).status,
          404,
        );
        let lastBody;
        for (let index = 0; index < 8; index++) {
          const answer = (
            await owner.query('SELECT correct FROM questions WHERE id=$1', [question.id])
          ).rows[0];
          const body = {
            questionId: question.id,
            selected: answer.correct,
            xp: 99999,
            correct: true,
          };
          const response = await request(`/api/quizzes/${id}/answers`, 'POST', body, studentCookie);
          assert.equal(response.status, 200);
          const data = await response.json();
          assert.equal(data.correct, answer.correct);
          if (index === 7) {
            assert.equal(data.done, true);
            assert.equal(data.profile.xp, 80);
            assert.equal(data.profile.completed, 8);
            lastBody = body;
          } else {
            assert.equal(data.profile, null);
            question = data.nextQuestion;
          }
        }
        const retries = await Promise.all([
          request(`/api/quizzes/${id}/answers`, 'POST', lastBody, studentCookie),
          request(`/api/quizzes/${id}/answers`, 'POST', lastBody, studentCookie),
        ]);
        assert(retries.every((response) => response.status === 200));
        for (const response of retries) {
          assert.equal((await response.json()).profile.xp, 80);
        }
        assert.equal(
          (
            await request(
              `/api/quizzes/${id}/answers`,
              'POST',
              { ...lastBody, selected: (lastBody.selected + 1) % 4 },
              studentCookie,
            )
          ).status,
          409,
        );
        assert.equal(
          (await (await request('/api/profile', 'GET', undefined, secondCookie)).json()).profile.xp,
          0,
        );
        const persisted = (
          await (await request('/api/profile', 'GET', undefined, studentCookie)).json()
        ).profile;
        assert.equal(persisted.sessionCount, 1);
        assert.equal(persisted.activeDays.length, 1);
      },
    );
    await t.test('admin controls revoke sessions and prevent self-demotion', async () => {
      const credentials = adminCredentials({
        ADMIN_EMAIL: 'admin@example.com',
        ADMIN_PASSWORD: password,
      });
      assert.equal(await syncAdministrator(pool, credentials), 'created');
      assert.equal(await syncAdministrator(pool, credentials), 'unchanged');
      adminId = (await owner.query('SELECT id FROM users WHERE email = $1', ['admin@example.com']))
        .rows[0].id;
      await assert.rejects(
        syncAdministrator(
          pool,
          adminCredentials({ ADMIN_EMAIL: 'student@example.com', ADMIN_PASSWORD: password }),
        ),
        /student or disabled/,
      );
      adminCookie = cookie(await login('admin@example.com'));
      const users = await (await request('/api/admin/users', 'GET', undefined, adminCookie)).json();
      assert.equal(users.users.length, 3);
      assert(!JSON.stringify(users).includes('password_hash'));
      assert.equal(
        (
          await request(
            `/api/admin/users/${adminId}`,
            'PATCH',
            { role: 'student', disabled: true },
            adminCookie,
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await request(
            `/api/admin/users/${studentId}`,
            'PATCH',
            { role: 'student', disabled: true },
            adminCookie,
          )
        ).status,
        200,
      );
      assert.equal((await request('/api/profile', 'GET', undefined, studentCookie)).status, 401);
      assert.equal((await login('student@example.com')).status, 401);
      await request(
        `/api/admin/users/${studentId}`,
        'PATCH',
        { role: 'student', disabled: false },
        adminCookie,
      );
      studentCookie = cookie(await login('student@example.com'));
    });
    await t.test(
      'content CRUD publishes dynamic subjects/tests and preserves answer snapshots after deletion',
      async () => {
        const subject = {
          name: 'Limits',
          subtitle: 'Analysis',
          symbol: 'lim',
          color: 'blue',
          time: 12,
          theory: ['Limits lesson'],
          example: 'lim x = x',
          published: false,
          position: 10,
        };
        const created = await request('/api/admin/subjects', 'POST', subject, adminCookie);
        assert.equal(created.status, 201);
        const subjectId = (await created.json()).id;
        assert(
          !(
            await (await request('/api/catalog', 'GET', undefined, studentCookie)).json()
          ).subjects.some((item) => item.id === subjectId),
        );
        assert.equal(
          (
            await request(
              `/api/admin/subjects/${subjectId}`,
              'PATCH',
              { ...subject, published: true },
              adminCookie,
            )
          ).status,
          200,
        );
        const questions = [];
        for (let index = 0; index < 2; index++) {
          const body = {
            topic: subjectId,
            level: index + 1,
            text: `Original limit ${index}`,
            options: ['1', '2'],
            correct: 0,
            explanation: 'Original explanation',
            published: true,
          };
          const response = await request('/api/admin/questions', 'POST', body, adminCookie);
          assert.equal(response.status, 201);
          questions.push({ ...body, id: (await response.json()).id });
        }
        assert.equal(
          (
            await request(
              '/api/admin/questions',
              'POST',
              { ...questions[0], correct: 7 },
              adminCookie,
            )
          ).status,
          400,
        );
        assert.equal(
          (await request('/api/admin/subjects', 'POST', subject, studentCookie)).status,
          403,
        );
        assert.equal((await request('/api/catalog')).status, 401);
        const assessment = {
          name: 'Editable limits test',
          mode: 'practice',
          questionCount: 3,
          minutes: 5,
          published: false,
          position: 10,
          subjectIds: [subjectId],
          questionIds: questions.map((item) => item.id),
          selectionMode: 'selected',
        };
        const response = await request('/api/admin/tests', 'POST', assessment, adminCookie);
        assert.equal(response.status, 201);
        const testId = (await response.json()).id;
        assert.equal(
          (
            await request(
              `/api/admin/tests/${testId}`,
              'PATCH',
              { ...assessment, published: true },
              adminCookie,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await request(
              `/api/admin/tests/${testId}`,
              'PATCH',
              { ...assessment, published: true, questionCount: 2 },
              adminCookie,
            )
          ).status,
          200,
        );
        const catalog = await (
          await request('/api/catalog', 'GET', undefined, studentCookie)
        ).json();
        assert(catalog.tests.some((test) => test.id === testId));
        assert(catalog.subjects.some((item) => item.id === subjectId));
        assert(!JSON.stringify(catalog).includes('Original explanation'));
        const started = await request('/api/quizzes', 'POST', { testId }, studentCookie);
        assert.equal(started.status, 201);
        const quiz = await started.json();
        assert.equal(quiz.total, 2);
        assert.equal(quiz.question.correct, undefined);
        assert.equal(
          (
            await request(
              `/api/admin/questions/${questions[0].id}`,
              'PATCH',
              { ...questions[0], text: 'Changed question', correct: 1 },
              adminCookie,
            )
          ).status,
          200,
        );
        assert.equal(
          (await request(`/api/admin/subjects/${subjectId}`, 'DELETE', undefined, adminCookie))
            .status,
          200,
        );
        let question = quiz.question;
        let body;
        for (let index = 0; index < 2; index++) {
          body = { questionId: question.id, selected: 0 };
          const answer = await request(
            `/api/quizzes/${quiz.id}/answers`,
            'POST',
            body,
            studentCookie,
          );
          assert.equal(answer.status, 200);
          const data = await answer.json();
          assert.equal(data.correct, 0);
          assert.equal(data.explanation, 'Original explanation');
          if (index === 0) {
            question = data.nextQuestion;
            const open = await (
              await request(
                `/api/admin/users/${studentId}/sessions/${quiz.id}`,
                'GET',
                undefined,
                adminCookie,
              )
            ).json();
            assert.equal(open.session.status, 'active');
            assert.equal(open.session.answered, 1);
          } else {
            assert.equal(data.xp, 20);
          }
        }
        assert.equal(
          (await request(`/api/admin/tests/${testId}`, 'DELETE', undefined, adminCookie)).status,
          200,
        );
        const review = await (
          await request(
            `/api/admin/users/${studentId}/sessions/${quiz.id}`,
            'GET',
            undefined,
            adminCookie,
          )
        ).json();
        assert.equal(review.session.attempts.length, 2);
        assert.equal(review.session.attempts[0].question.text, 'Original limit 0');
        assert.equal(review.session.attempts[0].selected, 0);
        assert(review.session.durationSeconds >= 0);
        assert.equal(
          (
            await request(
              `/api/admin/users/${studentId}/sessions/${quiz.id}`,
              'GET',
              undefined,
              secondCookie,
            )
          ).status,
          403,
        );
        assert.equal(
          (await request(`/api/quizzes/${quiz.id}/answers`, 'POST', body, studentCookie)).status,
          200,
        );
        const detail = await (
          await request(`/api/admin/users/${studentId}?days=7`, 'GET', undefined, adminCookie)
        ).json();
        assert(detail.sessions.some((item) => item.id === quiz.id));
        assert.equal(detail.profile.sessionCount, 2);
      },
    );

    await t.test(
      'administrators can create, edit, reset passwords and delete user accounts',
      async () => {
        const account = {
          name: 'Managed account',
          email: 'managed@example.com',
          password,
          role: 'student',
          disabled: false,
        };
        const response = await request('/api/admin/users', 'POST', account, adminCookie);
        assert.equal(response.status, 201);
        const id = (await response.json()).id;
        const old = cookie(await login(account.email));
        assert.equal(
          (
            await request(
              `/api/admin/users/${id}`,
              'PATCH',
              {
                name: 'Edited account',
                email: 'edited@example.com',
                password: 'new-managed-password-123',
                role: 'admin',
                disabled: false,
              },
              adminCookie,
            )
          ).status,
          200,
        );
        assert.equal((await request('/api/profile', 'GET', undefined, old)).status, 401);
        const detail = await (
          await request(`/api/admin/users/${id}`, 'GET', undefined, adminCookie)
        ).json();
        assert.equal(detail.user.email, 'edited@example.com');
        assert.equal(detail.user.role, 'admin');
        assert(!JSON.stringify(detail).includes('password_hash'));
        assert.equal(
          (await request(`/api/admin/users/${adminId}`, 'DELETE', undefined, adminCookie)).status,
          400,
        );
        assert.equal(
          (await request(`/api/admin/users/${id}`, 'DELETE', undefined, studentCookie)).status,
          403,
        );
        assert.equal(
          (await request(`/api/admin/users/${id}`, 'DELETE', undefined, adminCookie)).status,
          200,
        );
        assert.equal(
          (await request(`/api/admin/users/${id}`, 'GET', undefined, adminCookie)).status,
          404,
        );
      },
    );

    await t.test(
      'site settings control branding, registration and daily goals from the database',
      async () => {
        const original = (await owner.query('SELECT data FROM site_settings WHERE id=true')).rows[0]
          .data;
        try {
          const current = (
            await (await request('/api/admin/settings', 'GET', undefined, adminCookie)).json()
          ).settings;
          const changed = {
            ...current,
            name: 'Managed platform',
            heroTitle: 'Editable headline',
            registrationOpen: false,
            dailyGoals: [25, 40],
            correctXp: 12,
          };
          assert.equal(
            (await request('/api/admin/settings', 'PATCH', changed, studentCookie)).status,
            403,
          );
          assert.equal(
            (await request('/api/admin/settings', 'PATCH', changed, adminCookie)).status,
            200,
          );
          const site = (await (await request('/api/site')).json()).site;
          assert.equal(site.name, 'Managed platform');
          assert.equal(site.registrationOpen, false);
          assert.equal(
            (
              await request('/api/register', 'POST', {
                name: 'Closed',
                email: 'closed@example.com',
                password,
              })
            ).status,
            403,
          );
          assert.equal(
            (await request('/api/profile', 'PATCH', { name: 'Updated', goal: 25 }, studentCookie))
              .status,
            200,
          );
          assert.equal(
            (await request('/api/profile', 'PATCH', { name: 'Updated', goal: 15 }, studentCookie))
              .status,
            400,
          );
          assert.equal(
            (
              await request(
                '/api/admin/settings',
                'PATCH',
                { ...changed, advancedThreshold: 1 },
                adminCookie,
              )
            ).status,
            400,
          );
          const assessment = {
            name: 'Configured scoring',
            mode: 'practice',
            questionCount: 1,
            minutes: 3,
            published: true,
            position: 15,
            subjectIds: ['algebra'],
            questionIds: [],
          };
          const created = await request('/api/admin/tests', 'POST', assessment, adminCookie);
          assert.equal(created.status, 201);
          const testId = (await created.json()).id;
          const quiz = await (
            await request('/api/quizzes', 'POST', { testId }, studentCookie)
          ).json();
          const answer = (
            await owner.query('SELECT correct FROM questions WHERE id=$1', [quiz.question.id])
          ).rows[0];
          const result = await (
            await request(
              `/api/quizzes/${quiz.id}/answers`,
              'POST',
              { questionId: quiz.question.id, selected: answer.correct },
              studentCookie,
            )
          ).json();
          assert.equal(result.xp, 12);
          await request(`/api/admin/tests/${testId}`, 'DELETE', undefined, adminCookie);
          const pending = await (
            await request(
              '/api/quizzes',
              'POST',
              { mode: 'practice', topic: 'algebra' },
              studentCookie,
            )
          ).json();
          await request(
            `/api/quizzes/${pending.id}/answers`,
            'POST',
            { questionId: pending.question.id, selected: 0 },
            studentCookie,
          );
          await owner.query("UPDATE quizzes SET expires_at=now()-interval '1 minute' WHERE id=$1", [
            pending.id,
          ]);
          await maintainDatabase(pool);
          const retained = await (
            await request(
              `/api/admin/users/${studentId}/sessions/${pending.id}`,
              'GET',
              undefined,
              adminCookie,
            )
          ).json();
          assert.equal(retained.session.status, 'unfinished');
          assert.equal(retained.session.attempts.length, 1);
          assert(retained.session.attempts[0].question.text);
        } finally {
          await owner.query('UPDATE site_settings SET data=$1 WHERE id=true', [original]);
        }
      },
    );

    await t.test('password changes and logout revoke database sessions', async () => {
      const old = cookie(await login('student@example.com'));
      const response = await request(
        '/api/password',
        'PUT',
        { currentPassword: password, password: 'a-new-long-password-123' },
        studentCookie,
      );
      assert.equal(response.status, 200);
      studentCookie = cookie(response);
      assert.equal((await request('/api/profile', 'GET', undefined, old)).status, 401);
      assert.equal(
        (
          await request('/api/session', 'DELETE', undefined, studentCookie, {
            Origin: 'https://evil.test',
          })
        ).status,
        403,
      );
      assert.equal((await request('/api/session', 'DELETE', undefined, studentCookie)).status, 200);
      assert.equal((await request('/api/profile', 'GET', undefined, studentCookie)).status, 401);
    });
    await t.test('shared login throttling and closed registration', async () => {
      await owner.query('DELETE FROM rate_limits');
      for (let index = 0; index < 10; index++) {
        assert.equal(
          (await request('/api/session', 'POST', { email: 'nobody@example.com', password })).status,
          401,
        );
      }
      const response = await request('/api/session', 'POST', {
        email: 'nobody@example.com',
        password,
      });
      assert.equal(response.status, 429);
      assert.equal(response.headers.get('retry-after'), '900');
      const closed = createAppServer({ ...config, registrationOpen: false }, pool);
      await new Promise((resolve) => closed.listen(0, '127.0.0.1', resolve));
      try {
        const url = `http://127.0.0.1:${closed.address().port}`;
        assert.equal(
          (await fetch(url + '/api/register', { method: 'POST', headers: { Origin: origin } }))
            .status,
          403,
        );
        assert.equal((await (await fetch(url + '/api/session')).json()).registrationOpen, false);
      } finally {
        closed.closeAllConnections();
        await new Promise((resolve) => closed.close(resolve));
      }
    });
    await t.test('health fails when the database is unavailable', async () => {
      const unavailable = createAppServer(config, {
        query: async () => {
          throw new Error('offline');
        },
      });
      await new Promise((resolve) => unavailable.listen(0, '127.0.0.1', resolve));
      try {
        assert.equal(
          (await fetch(`http://127.0.0.1:${unavailable.address().port}/health`)).status,
          503,
        );
      } finally {
        unavailable.closeAllConnections();
        await new Promise((resolve) => unavailable.close(resolve));
      }
    });
    await t.test(
      'retaking tests prevents repeat XP, preserves mastery, rotates subjects and restricts session endpoints',
      async () => {
        const wrongAnswers = async (testId) => {
          const started = await request('/api/quizzes', 'POST', { testId }, secondCookie);
          assert.equal(started.status, 201);
          const quiz = await started.json();
          const asked = [];
          let current = quiz.question;
          let finalData;
          for (let index = 0; index < quiz.total; index++) {
            asked.push(current.id);
            const answer = (
              await owner.query('SELECT correct FROM questions WHERE id=$1', [current.id])
            ).rows[0];
            const res = await request(
              `/api/quizzes/${quiz.id}/answers`,
              'POST',
              { questionId: current.id, selected: (answer.correct + 1) % 4 },
              secondCookie,
            );
            assert.equal(res.status, 200);
            const data = await res.json();
            if (index === quiz.total - 1) {
              finalData = data;
            } else {
              current = data.nextQuestion;
            }
          }
          return { quizId: quiz.id, asked, data: finalData };
        };
        const rightAnswers = async (testId, startedResponse) => {
          const started =
            startedResponse || (await request('/api/quizzes', 'POST', { testId }, secondCookie));
          assert.equal(started.status, 201);
          const quiz = await started.json();
          const asked = [];
          const topics = new Set();
          let current = quiz.question;
          let finalData;
          for (let index = 0; index < quiz.total; index++) {
            asked.push(current.id);
            topics.add(current.topic);
            const answer = (
              await owner.query('SELECT correct FROM questions WHERE id=$1', [current.id])
            ).rows[0];
            const res = await request(
              `/api/quizzes/${quiz.id}/answers`,
              'POST',
              { questionId: current.id, selected: answer.correct },
              secondCookie,
            );
            assert.equal(res.status, 200);
            const data = await res.json();
            if (index === quiz.total - 1) {
              finalData = data;
            } else {
              current = data.nextQuestion;
            }
          }
          return { quizId: quiz.id, asked, topics, data: finalData };
        };

        const fractionsId = '00000000-0000-4000-8000-000000000003';
        const algebraId = '00000000-0000-4000-8000-000000000002';
        const diagnosticId = '00000000-0000-4000-8000-000000000001';

        const failRun = await wrongAnswers(fractionsId);
        assert.equal(failRun.data.xp, 12);
        assert.equal(failRun.data.profile.xp, 12);
        assert.equal(failRun.data.profile.mastery.fractions, 0);

        const retakeFractions = await rightAnswers(fractionsId);
        assert.equal(retakeFractions.data.xp, 0);
        assert.equal(retakeFractions.data.profile.xp, 12);
        assert.equal(retakeFractions.data.profile.mastery.fractions, 100);
        assert.equal(retakeFractions.asked.filter((id) => !failRun.asked.includes(id)).length, 5);

        const concurrentA = await request(
          '/api/quizzes',
          'POST',
          { testId: algebraId },
          secondCookie,
        );
        const concurrentB = await request(
          '/api/quizzes',
          'POST',
          { testId: algebraId },
          secondCookie,
        );
        const firstAlgebra = await rightAnswers(algebraId, concurrentA);
        assert.equal(firstAlgebra.data.xp, 60);
        assert.equal(firstAlgebra.data.profile.xp, 72);
        assert.equal(firstAlgebra.data.profile.mastery.algebra, 100);

        const secondAlgebra = await rightAnswers(algebraId, concurrentB);
        assert.equal(secondAlgebra.data.xp, 0);
        assert.equal(secondAlgebra.data.profile.xp, 72);
        assert.equal(secondAlgebra.data.profile.mastery.algebra, 100);

        const firstDiag = await wrongAnswers(diagnosticId);
        assert.equal(firstDiag.data.xp, 16);
        assert.equal(firstDiag.data.profile.xp, 88);
        assert.equal(firstDiag.data.profile.mastery.algebra, 100);

        const retakeDiag = await rightAnswers(diagnosticId);
        assert.equal(retakeDiag.data.xp, 0);
        assert.equal(retakeDiag.data.profile.xp, 88);
        assert.equal(retakeDiag.data.profile.mastery.algebra, 100);

        const multiTest = await request(
          '/api/admin/tests',
          'POST',
          {
            name: 'Mixed practice',
            mode: 'practice',
            questionCount: 4,
            minutes: 5,
            published: true,
            position: 20,
            subjectIds: ['algebra', 'geometry'],
            questionIds: [],
          },
          adminCookie,
        );
        assert.equal(multiTest.status, 201);
        const multiTestId = (await multiTest.json()).id;
        const multiFirst = await rightAnswers(multiTestId);
        assert(multiFirst.topics.has('algebra'));
        assert(multiFirst.topics.has('geometry'));
        assert.equal(multiFirst.data.xp, 40);
        assert.equal(multiFirst.data.profile.xp, 128);
        assert.equal(multiFirst.data.profile.mastery.algebra, 100);
        assert.equal(multiFirst.data.profile.mastery.geometry, 50);
        const multiRetake = await rightAnswers(multiTestId);
        assert.equal(multiRetake.data.xp, 0);
        assert.equal(multiRetake.data.profile.xp, 128);
        assert.equal(
          (await request(`/api/admin/tests/${multiTestId}`, 'DELETE', undefined, adminCookie))
            .status,
          200,
        );

        const customSubject = await request(
          '/api/admin/subjects',
          'POST',
          {
            name: 'Test fan',
            subtitle: 'test yun',
            symbol: 'x',
            color: 'purple',
            time: 10,
            theory: ['Lesson'],
            example: '',
            published: true,
            position: 30,
          },
          adminCookie,
        );
        assert.equal(customSubject.status, 201);
        const customSubjectId = (await customSubject.json()).id;
        for (let index = 0; index < 2; index++) {
          const createdQuestion = await request(
            '/api/admin/questions',
            'POST',
            {
              topic: customSubjectId,
              level: 1,
              text: `Custom question ${index}`,
              options: ['A', 'B'],
              correct: 0,
              explanation: '',
              published: true,
            },
            adminCookie,
          );
          assert.equal(createdQuestion.status, 201);
        }
        const customTest = await request(
          '/api/admin/tests',
          'POST',
          {
            name: 'Custom practice',
            mode: 'practice',
            questionCount: 2,
            minutes: 5,
            published: true,
            position: 30,
            subjectIds: [customSubjectId],
            questionIds: [],
          },
          adminCookie,
        );
        assert.equal(customTest.status, 201);
        const customTestId = (await customTest.json()).id;
        const customComplete = await rightAnswers(customTestId);
        assert.equal(customComplete.data.xp, 20);
        assert.equal(customComplete.data.profile.mastery[customSubjectId], 100);
        const customRetake = await rightAnswers(customTestId);
        assert.equal(customRetake.data.xp, 0);
        assert.equal(customRetake.data.profile.mastery[customSubjectId], 100);
        assert.equal(
          (await request(`/api/admin/tests/${customTestId}`, 'DELETE', undefined, adminCookie))
            .status,
          200,
        );
        assert.equal(
          (
            await request(
              `/api/admin/subjects/${customSubjectId}`,
              'DELETE',
              undefined,
              adminCookie,
            )
          ).status,
          200,
        );

        const currentSettings = (
          await (await request('/api/admin/settings', 'GET', undefined, adminCookie)).json()
        ).settings;
        assert.equal(
          (
            await request(
              '/api/admin/settings',
              'PATCH',
              { ...currentSettings, correctXp: 5, incorrectXp: 10 },
              adminCookie,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await request(
              '/api/admin/settings',
              'PATCH',
              { ...currentSettings, levelNames: ['Bir', 'Bir ', 'Uch'] },
              adminCookie,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await request(
              `/api/admin/users/${studentId}/sessions/${failRun.quizId}`,
              'DELETE',
              undefined,
              adminCookie,
            )
          ).status,
          405,
        );
        assert.equal(
          (
            await request(
              `/api/admin/users/${studentId}/sessions/${failRun.quizId}`,
              'PATCH',
              { role: 'admin' },
              adminCookie,
            )
          ).status,
          405,
        );
        assert.equal(
          (await request(`/api/admin/users/${studentId}`, 'GET', undefined, adminCookie)).status,
          200,
        );
      },
    );
    await t.test('deleted catalog content stays empty after rerunning migrations', async () => {
      const subjects = (
        await (await request('/api/admin/subjects', 'GET', undefined, adminCookie)).json()
      ).subjects;
      const tests = (
        await (await request('/api/admin/tests', 'GET', undefined, adminCookie)).json()
      ).tests;
      for (const subject of subjects) {
        assert.equal(
          (await request(`/api/admin/subjects/${subject.id}`, 'DELETE', undefined, adminCookie))
            .status,
          200,
        );
      }
      for (const assessment of tests) {
        assert.equal(
          (await request(`/api/admin/tests/${assessment.id}`, 'DELETE', undefined, adminCookie))
            .status,
          200,
        );
      }
      await migrate(owner);
      const catalog = await (await request('/api/catalog', 'GET', undefined, secondCookie)).json();
      assert.deepEqual(catalog.subjects, []);
      assert.deepEqual(catalog.tests, []);
      assert.equal(
        (await owner.query('SELECT count(*)::integer AS count FROM questions')).rows[0].count,
        0,
      );
    });
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    if (pool) {
      await pool.end();
    }
    await owner.end();
    await database.close();
  }
});
