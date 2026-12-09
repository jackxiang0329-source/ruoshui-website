-- Independent account database, not the legacy research DB. No public signup.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS rs_accounts (
 id TEXT PRIMARY KEY CHECK(length(id)=36),
 role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member','operator')),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','disabled')),
 auth_epoch INTEGER NOT NULL DEFAULT 0 CHECK(typeof(auth_epoch)='integer' AND auth_epoch>=0),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0)
);
CREATE TABLE IF NOT EXISTS rs_sessions (
 token_hash TEXT PRIMARY KEY CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
 account_id TEXT NOT NULL REFERENCES rs_accounts(id) ON DELETE RESTRICT,
 auth_epoch INTEGER NOT NULL CHECK(typeof(auth_epoch)='integer' AND auth_epoch>=0),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0),
 expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at>created_at AND expires_at-created_at<=604800000),
 revoked_at INTEGER CHECK(revoked_at IS NULL OR (typeof(revoked_at)='integer' AND revoked_at>=created_at))
);
CREATE INDEX IF NOT EXISTS rs_sessions_owner ON rs_sessions(account_id,expires_at);
CREATE INDEX IF NOT EXISTS rs_sessions_expiry ON rs_sessions(expires_at);
CREATE TRIGGER IF NOT EXISTS rs_accounts_invalidate AFTER UPDATE OF role,status ON rs_accounts
WHEN OLD.role<>NEW.role OR OLD.status<>NEW.status
BEGIN UPDATE rs_accounts SET auth_epoch=OLD.auth_epoch+1 WHERE id=NEW.id; END;
