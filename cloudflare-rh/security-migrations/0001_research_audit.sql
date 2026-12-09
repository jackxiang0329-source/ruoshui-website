-- Optional additive migration; requires research migrations 0002-0006.
-- Audit successful database changes, not claimed human identity or request content.
CREATE TABLE IF NOT EXISTS rs_research_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 event TEXT NOT NULL CHECK(event IN ('agent_created','agent_revoked','target_approved','target_updated','translation_created','translation_updated','publication_created','credit_created','verification_created','submission_reviewed')),
 at INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)*1000)
);
CREATE TRIGGER IF NOT EXISTS rs_audit_agent_created AFTER INSERT ON om_agents
BEGIN INSERT INTO rs_research_audit(event) VALUES('agent_created'); END;
CREATE TRIGGER IF NOT EXISTS rs_audit_agent_revoked AFTER UPDATE OF revoked_at ON om_agents
WHEN OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL
BEGIN INSERT INTO rs_research_audit(event) VALUES('agent_revoked'); END;
CREATE TRIGGER IF NOT EXISTS rs_audit_target_created AFTER INSERT ON om_target_approvals
BEGIN INSERT INTO rs_research_audit(event) VALUES('target_approved'); END;
CREATE TRIGGER IF NOT EXISTS rs_audit_target_updated AFTER UPDATE ON om_target_approvals
BEGIN INSERT INTO rs_research_audit(event) VALUES('target_updated'); END;
CREATE TRIGGER IF NOT EXISTS rs_audit_translation_created AFTER INSERT ON om_translations
BEGIN INSERT INTO rs_research_audit(event) VALUES('translation_created'); END;
CREATE TRIGGER IF NOT EXISTS rs_audit_translation_updated AFTER UPDATE ON om_translations
BEGIN INSERT INTO rs_research_audit(event) VALUES('translation_updated'); END;
CREATE TRIGGER IF NOT EXISTS rs_audit_publication_created AFTER INSERT ON om_publications
BEGIN INSERT INTO rs_research_audit(event) VALUES('publication_created'); END;
CREATE TRIGGER IF NOT EXISTS rs_audit_credit_created AFTER INSERT ON om_credits
BEGIN INSERT INTO rs_research_audit(event) VALUES('credit_created'); END;
CREATE TRIGGER IF NOT EXISTS rs_audit_verification_created AFTER INSERT ON om_verifications
BEGIN INSERT INTO rs_research_audit(event) VALUES('verification_created'); END;
CREATE TRIGGER IF NOT EXISTS rs_audit_submission_reviewed AFTER UPDATE OF state ON om_submissions
WHEN OLD.state='pending' AND NEW.state IN ('rejected','archived')
BEGIN INSERT INTO rs_research_audit(event) VALUES('submission_reviewed'); END;
