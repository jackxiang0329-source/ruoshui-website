-- Apply once after 0004 to SHORT_LINK_DB only.
ALTER TABLE short_links ADD COLUMN blocked_at INTEGER;
CREATE TABLE short_link_domain_rules (
 domain TEXT PRIMARY KEY,
 blocked INTEGER NOT NULL CHECK(blocked IN (0,1)),
 updated_at INTEGER NOT NULL
);
CREATE TABLE short_link_reports (
 slug TEXT NOT NULL REFERENCES short_links(slug),
 day INTEGER NOT NULL,
 reason TEXT NOT NULL CHECK(reason IN ('phishing','malware','spam','other')),
 count INTEGER NOT NULL DEFAULT 1 CHECK(count BETWEEN 1 AND 1000),
 reviewed_at INTEGER,
 PRIMARY KEY(slug,day,reason)
);
CREATE INDEX short_link_reports_pending ON short_link_reports(reviewed_at,day DESC);
CREATE TABLE short_link_moderation_audit (
 id INTEGER PRIMARY KEY,
 action TEXT NOT NULL,
 subject TEXT NOT NULL,
 at INTEGER NOT NULL
);
CREATE TRIGGER short_link_moderation_change AFTER UPDATE OF blocked_at ON short_links
WHEN NEW.blocked_at IS NOT OLD.blocked_at
BEGIN
 INSERT INTO short_link_moderation_audit(action,subject,at)
 VALUES(CASE WHEN NEW.blocked_at IS NULL THEN 'link-unblock' ELSE 'link-block' END,NEW.slug,CAST(strftime('%s','now') AS INTEGER)*1000);
END;
CREATE TRIGGER short_link_domain_insert AFTER INSERT ON short_link_domain_rules
BEGIN
 INSERT INTO short_link_moderation_audit(action,subject,at) VALUES('domain-block',NEW.domain,NEW.updated_at);
END;
CREATE TRIGGER short_link_domain_change AFTER UPDATE OF blocked ON short_link_domain_rules
WHEN NEW.blocked<>OLD.blocked
BEGIN
 INSERT INTO short_link_moderation_audit(action,subject,at) VALUES(CASE WHEN NEW.blocked=1 THEN 'domain-block' ELSE 'domain-unblock' END,NEW.domain,NEW.updated_at);
END;
CREATE TRIGGER short_link_report_review AFTER UPDATE OF reviewed_at ON short_link_reports
WHEN NEW.reviewed_at IS NOT NULL AND OLD.reviewed_at IS NULL
BEGIN
 INSERT INTO short_link_moderation_audit(action,subject,at) VALUES('report-review',NEW.slug||':'||NEW.day||':'||NEW.reason,NEW.reviewed_at);
END;
