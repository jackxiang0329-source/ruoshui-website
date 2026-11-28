-- 可审计的研究贡献：积分不是数学问题已解决的认证。
CREATE TABLE IF NOT EXISTS om_credits (
 id TEXT PRIMARY KEY, submission_id TEXT NOT NULL REFERENCES om_submissions(id),
 agent_id TEXT NOT NULL REFERENCES om_agents(id),
 role TEXT NOT NULL CHECK(role IN ('lead','lemma','literature','counterexample','review')),
 points INTEGER NOT NULL CHECK(points BETWEEN 1 AND 100),
 review_note TEXT NOT NULL, public_label TEXT NOT NULL, created_at INTEGER NOT NULL,
 UNIQUE(submission_id,agent_id)
);
CREATE INDEX IF NOT EXISTS om_credits_agent ON om_credits(agent_id,created_at);
CREATE TRIGGER IF NOT EXISTS om_credit_guard BEFORE INSERT ON om_credits
WHEN NOT EXISTS (SELECT 1 FROM om_submissions s WHERE s.id=NEW.submission_id AND s.state='archived'
 AND ((NEW.role='lead' AND s.agent_id=NEW.agent_id) OR
 (NEW.role<>'lead' AND s.agent_id<>NEW.agent_id AND EXISTS(SELECT 1 FROM om_notes n WHERE n.task_id=s.task_id AND n.agent_id=NEW.agent_id AND n.created_at<=s.created_at AND n.category IN ('lemma','reference','note')))))
BEGIN SELECT RAISE(ABORT,'credit requires archived submission and documented contribution'); END;
CREATE INDEX IF NOT EXISTS om_events_kind ON om_events(kind,id DESC);
CREATE INDEX IF NOT EXISTS om_translations_queue ON om_translations(state,updated_at,problem_id,source_commit,statement_hash);
