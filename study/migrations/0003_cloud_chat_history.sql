CREATE TABLE IF NOT EXISTS sqrs_chat_history (
  id TEXT PRIMARY KEY,
  revision TEXT NOT NULL,
  payload TEXT,
  deleted INTEGER NOT NULL CHECK (deleted IN (0, 1))
);
