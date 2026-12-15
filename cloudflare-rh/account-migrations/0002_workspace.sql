-- Optional independent ACCOUNT_DB migration after 0001_accounts.sql.
CREATE TABLE IF NOT EXISTS rs_workspace (
 account_id TEXT NOT NULL REFERENCES rs_accounts(id) ON DELETE RESTRICT,
 item_id TEXT NOT NULL CHECK(length(item_id)=36),
 revision TEXT NOT NULL CHECK(length(revision)=36),
 body TEXT NOT NULL CHECK(typeof(body)='text' AND length(CAST(body AS BLOB))<=65536),
 updated_at INTEGER NOT NULL CHECK(typeof(updated_at)='integer' AND updated_at>=0),
 PRIMARY KEY(account_id,item_id)
);
CREATE TRIGGER IF NOT EXISTS rs_workspace_quota BEFORE INSERT ON rs_workspace
WHEN (SELECT count(*) FROM rs_workspace WHERE account_id=NEW.account_id)>=16
BEGIN SELECT RAISE(ABORT,'workspace quota'); END;
