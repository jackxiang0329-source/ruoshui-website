-- Optional ACCOUNT_DB only. Bindings must be provisioned by trusted maintenance.
CREATE TABLE IF NOT EXISTS rs_google_identities (
 subject TEXT PRIMARY KEY CHECK(length(subject) BETWEEN 1 AND 255),
 account_id TEXT NOT NULL UNIQUE REFERENCES rs_accounts(id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS rs_google_attempts (
 state_hash TEXT PRIMARY KEY CHECK(length(state_hash)=64 AND state_hash NOT GLOB '*[^0-9a-f]*'),
 browser_hash TEXT NOT NULL CHECK(length(browser_hash)=64 AND browser_hash NOT GLOB '*[^0-9a-f]*'),
 nonce_hash TEXT NOT NULL CHECK(length(nonce_hash)=64 AND nonce_hash NOT GLOB '*[^0-9a-f]*'),
 verifier_hash TEXT NOT NULL CHECK(length(verifier_hash)=64 AND verifier_hash NOT GLOB '*[^0-9a-f]*'),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0),
 expires_at INTEGER NOT NULL CHECK(expires_at=created_at+300000)
);
CREATE INDEX IF NOT EXISTS rs_google_attempt_expiry ON rs_google_attempts(expires_at);
