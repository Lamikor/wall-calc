-- База даних: 3 таблиці. Паролі та ключі сесій зберігаються лише як хеші.
CREATE TABLE IF NOT EXISTS users (
  id        INTEGER PRIMARY KEY,
  email     TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,
  salt      TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS projects (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  data       TEXT NOT NULL,            -- розрахунок цілком: стіни, план, ціни; JSON
  updated_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS projects_user ON projects(user_id, updated_at);
