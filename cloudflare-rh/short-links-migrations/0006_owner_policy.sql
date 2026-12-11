-- Apply once after 0005 to SHORT_LINK_DB only; does not modify ACCOUNT_DB.
CREATE TABLE short_link_owner_policy (
 owner_id TEXT PRIMARY KEY NOT NULL,
 blocked INTEGER NOT NULL DEFAULT 0 CHECK(blocked IN (0,1)),
 daily_limit INTEGER NOT NULL DEFAULT 20 CHECK(daily_limit BETWEEN 1 AND 200),
 total_limit INTEGER NOT NULL DEFAULT 1000 CHECK(total_limit BETWEEN 1 AND 10000),
 updated_at INTEGER NOT NULL,
 CHECK(daily_limit<=total_limit)
);
CREATE TRIGGER short_link_owner_policy_insert AFTER INSERT ON short_link_owner_policy
BEGIN
 INSERT INTO short_link_moderation_audit(action,subject,at)
 VALUES('owner-policy',NEW.owner_id,NEW.updated_at);
END;
CREATE TRIGGER short_link_owner_policy_change AFTER UPDATE ON short_link_owner_policy
WHEN OLD.blocked<>NEW.blocked OR OLD.daily_limit<>NEW.daily_limit OR OLD.total_limit<>NEW.total_limit
BEGIN
 INSERT INTO short_link_moderation_audit(action,subject,at)
 VALUES('owner-policy',NEW.owner_id,NEW.updated_at);
END;
