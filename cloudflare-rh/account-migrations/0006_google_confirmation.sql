-- Optional ACCOUNT_DB migration. A callback grant is not an account session.
CREATE TABLE IF NOT EXISTS rs_google_confirmations (
 grant_hash TEXT PRIMARY KEY CHECK(length(grant_hash)=64 AND grant_hash NOT GLOB '*[^0-9a-f]*'),
 subject TEXT NOT NULL CHECK(length(subject) BETWEEN 1 AND 255),
 account_id TEXT NOT NULL REFERENCES rs_accounts(id) ON DELETE RESTRICT,
 auth_epoch INTEGER NOT NULL CHECK(typeof(auth_epoch)='integer' AND auth_epoch>=0),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0),
 expires_at INTEGER NOT NULL CHECK(expires_at=created_at+60000)
);
CREATE INDEX IF NOT EXISTS rs_google_confirmations_expiry ON rs_google_confirmations(expires_at);
