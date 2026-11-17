CREATE TABLE IF NOT EXISTS sqrs_chat_sessions (
  session_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sqrs_chat_sessions_expiry ON sqrs_chat_sessions(expires_at);
