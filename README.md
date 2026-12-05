# Idrok

Uzbek-language adaptive mathematics platform built with React, Vite, Node.js and PostgreSQL. The original lessons and questions are imported once by the catalog migration. Subjects, lesson content, questions, test definitions, branding and learning settings are managed in the administrator workspace. No runtime subject list or question bank is embedded in the application.

The Node server serves the frontend and a same-origin API. A separate backend deployment is unnecessary for this stage. Database credentials, password hashes, answer keys, authorization and scoring stay on the server. The browser never connects directly to PostgreSQL.

## Included behavior

- Registration creates individual student accounts with empty progress. Public registration is disabled by default and can be enabled through `REGISTRATION_OPEN=true`.
- Passwords use salted scrypt; revocable, random sessions last eight hours and use HttpOnly, SameSite=Strict cookies, with Secure on HTTPS.
- Settings, quiz history, XP and mastery persist in PostgreSQL. Answers are checked on the server; concurrent/repeated submissions cannot grant extra XP.
- Administrators have a separate management workspace for creating, editing and deleting subjects, questions, tests and user accounts, publishing content, configuring site settings, and inspecting progress. Permission and password changes revoke the affected account's sessions. Administrators cannot demote, disable or delete themselves.
- Password changes require the current password and revoke other sessions.
- Daily goals and activity use Asia/Tashkent. New attempts record answer selections, question snapshots, response times and total elapsed time. Administrators can inspect completed, active and unfinished attempts, filter history, and review each answer. Previous records retain their recorded totals; missing historical selections/timings are not fabricated. Learner totals include the full completed history.

The old shared account and browser-local sample results are intentionally not imported. Users create new accounts. Email ownership verification, forgotten-password email, MFA and class enrollment are not implemented. Leave registration closed until the intended account onboarding policy is agreed.

## Local development

Use Node.js 24 LTS (Node 22.13+ is supported) and PostgreSQL 16+. Configuration is loaded from the ignored local `.env`. Start from `.env.example` when creating a new local configuration.

```sh
npm ci
```

Configure `.env` with `HOST=127.0.0.1`, `PORT=3000`, `APP_ORIGIN=http://localhost:3000` and your local PostgreSQL connection settings. The database must already exist. `npm run dev` checks the connection and applies missing migrations when the database user has schema permissions.

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`; `ADMIN_NAME` is optional. Quote passwords containing `#` or spaces. The server creates the configured administrator automatically and synchronizes password changes on startup. Changing that password revokes the administrator's old sessions. Existing student or disabled accounts are not silently promoted or re-enabled. Leave the admin fields empty to manage accounts through the application alone. Passwords remain hashed in PostgreSQL; plaintext credentials stay in the ignored `.env` and are never exposed to the frontend.

```sh
npm run dev
```

This starts the API and Vite together on the configured `PORT`. Open the URL printed in the terminal. No second server, proxy port or prebuilt frontend is needed. `.env` values take precedence over inherited shell settings in development. Saving `.env` restarts the local server automatically; refresh the page if its port changed. Frontend changes retain Vite hot reload. Restart the command after backend source changes.

For a built local preview:

```sh
npm run build
npm start
```

Sessions use random 256-bit tokens stored as SHA-256 hashes in the database. No `SESSION_SECRET` setting is needed. The hash format changed from the previous implementation, so previously issued sessions require signing in again.

## Code formatting

Use the pinned Prettier version and repository configuration for TypeScript, JavaScript, JSX, CSS, HTML, SVG, JSON, YAML and Markdown:

```sh
npm run format
npm run format:check
```

The style uses two-space indentation, single quotes, semicolons, LF line endings and a 100-column target. Keep state declarations separate and use explicit blocks for conditions and loops. Generated files, dependencies and credentials are excluded. SQL queries use multiline strings where needed for readability.

Shared branded controls and quiz presentation live in `src/app/components/`; administration editors and progress views live in `src/app/management/`. Content is read from PostgreSQL and unpublished data is excluded from the learner catalog. Change reports are delivered directly in chat.

## Verification

```sh
npm run build
npm test
npm audit
```

Tests use real PostgreSQL in an isolated temporary cluster. Put `initdb` and `pg_ctl` on PATH or set `PG_BIN` to their directory. On Windows, for example:

```powershell
$env:PG_BIN='C:\Program Files\PostgreSQL\16\bin'
npm test
```

Alternatively, set `TEST_DATABASE_URL` to a PostgreSQL owner connection with database/role creation permissions. Tests create and drop a uniquely named `idrok_test_*` database; the dedicated test role may remain on that test server. Never use a production connection. The suite covers restricted database privileges, account isolation, CSRF, body limits, session expiry/revocation, role escalation, scoring, retries, registration closure and shared throttling.

## Native production deployment

Run the application with Node.js under the VPS service manager, using a dedicated operating-system account. Build with `npm ci` and `npm run build`, apply migrations with the database owner, and run `npm start` with a restricted runtime database role.

Set `NODE_ENV=production`, `APP_ORIGIN=https://your-domain`, and the appropriate `HOST` and `PORT` in the server environment or `.env`. Terminate HTTPS at the server's reverse proxy. Keep the Node port and PostgreSQL port private. Enable `TRUST_PROXY=1` only when a trusted proxy replaces forwarded client addresses and direct access to Node is blocked.

Use `DATABASE_SSL=verify-full` and `DATABASE_CA` when connecting to a remote database. Keep local database transport on loopback. Health is available at `/health` and returns 503 when PostgreSQL is unavailable.

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the private server environment or `.env` to create/synchronize the administrator on startup. `ADMIN_NAME` is optional. The explicit `npm run admin:create` command uses the same configuration. Names must contain 1–28 characters and passwords 12–128 characters. There is no default password or public bootstrap endpoint.

Keep encrypted database backups outside the repository and test restores. Password changes and account permission updates revoke the affected sessions. Update the database role password before changing `DB_PASSWORD` in `.env`.
