-- Automatic backups: the state a kitchen had before each save, before a restore and when it was deleted.
CREATE TABLE IF NOT EXISTS versions (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  doc TEXT NOT NULL,
  saved INTEGER NOT NULL,
  reason TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS versions_project ON versions (project, saved DESC);
CREATE INDEX IF NOT EXISTS versions_owner ON versions (owner, reason, saved DESC);
