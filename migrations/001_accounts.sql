CREATE TABLE users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 28),
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  disabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  goal integer NOT NULL DEFAULT 15 CHECK (goal IN (10, 15, 20, 30)),
  xp integer NOT NULL DEFAULT 0,
  mastery jsonb NOT NULL DEFAULT '{"algebra":0,"fractions":0,"geometry":0,"functions":0}',
  diagnostic boolean NOT NULL DEFAULT false
);

CREATE TABLE auth_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX auth_sessions_expiry ON auth_sessions(expires_at);

CREATE TABLE quizzes (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  state jsonb NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 hours'
);
CREATE INDEX quizzes_user ON quizzes(user_id);
CREATE INDEX quizzes_expiry ON quizzes(expires_at);

CREATE TABLE learning_sessions (
  id uuid PRIMARY KEY REFERENCES quizzes(id),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now(),
  title text NOT NULL,
  correct integer NOT NULL,
  total integer NOT NULL,
  xp integer NOT NULL,
  minutes integer NOT NULL
);
CREATE INDEX learning_sessions_user_date ON learning_sessions(user_id, completed_at DESC);

CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  expires_at timestamptz NOT NULL
);
