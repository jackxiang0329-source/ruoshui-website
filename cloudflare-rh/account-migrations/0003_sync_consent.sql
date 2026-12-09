-- Optional ACCOUNT_DB migration; no automatic transfer or signup.
CREATE TABLE IF NOT EXISTS rs_sync_consent (
 account_id TEXT PRIMARY KEY REFERENCES rs_accounts(id) ON DELETE RESTRICT,
 enabled INTEGER NOT NULL CHECK(typeof(enabled)='integer' AND enabled IN (0,1)),
 updated_at INTEGER NOT NULL CHECK(typeof(updated_at)='integer' AND updated_at>=0)
);
