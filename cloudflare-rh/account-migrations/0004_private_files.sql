-- Optional ACCOUNT_DB migration. Private objects use a separate R2 binding.
CREATE TABLE IF NOT EXISTS rs_private_files (
 id TEXT PRIMARY KEY CHECK(length(id)=36),
 account_id TEXT NOT NULL REFERENCES rs_accounts(id) ON DELETE RESTRICT,
 bytes INTEGER NOT NULL CHECK(typeof(bytes)='integer' AND bytes BETWEEN 1 AND 1048576),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
 state TEXT NOT NULL CHECK(state IN ('pending','ready','deleting')),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0)
);
CREATE INDEX IF NOT EXISTS rs_private_files_owner ON rs_private_files(account_id,state);
CREATE TRIGGER IF NOT EXISTS rs_private_files_quota BEFORE INSERT ON rs_private_files
WHEN (SELECT count(*) FROM rs_private_files WHERE account_id=NEW.account_id)>=8
BEGIN SELECT RAISE(ABORT,'private file quota'); END;
