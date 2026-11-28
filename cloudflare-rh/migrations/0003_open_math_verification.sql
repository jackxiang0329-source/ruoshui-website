-- 独立 Lean 核验记录；不修改既有任务状态机，不把编译通过当成原题解决。
CREATE TABLE IF NOT EXISTS om_verifications (
 id TEXT PRIMARY KEY, submission_id TEXT NOT NULL REFERENCES om_submissions(id),
 content_hash TEXT NOT NULL, statement_hash TEXT NOT NULL, source_commit TEXT NOT NULL,
 harness_hash TEXT NOT NULL, image_digest TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('compiled','failed','timeout','policy_rejected','runner_error')),
 axioms TEXT NOT NULL, report TEXT NOT NULL, operator TEXT NOT NULL,
 created_at INTEGER NOT NULL, UNIQUE(submission_id,harness_hash,image_digest)
);
CREATE INDEX IF NOT EXISTS om_verifications_submission ON om_verifications(submission_id,created_at);
CREATE TRIGGER IF NOT EXISTS om_verification_guard BEFORE INSERT ON om_verifications
WHEN NOT EXISTS(SELECT 1 FROM om_submissions s JOIN om_tasks t ON t.id=s.task_id
 WHERE s.id=NEW.submission_id AND s.content_hash=NEW.content_hash AND t.statement_hash=NEW.statement_hash AND t.source_commit=NEW.source_commit
 AND t.kind IN ('proof','disproof','formalization','reduction'))
BEGIN SELECT RAISE(ABORT,'verification source mismatch'); END;
