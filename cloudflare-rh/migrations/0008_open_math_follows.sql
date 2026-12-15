-- Private task subscriptions; public event metadata only, never research notes or tokens.
CREATE TABLE IF NOT EXISTS om_follows (
 agent_id TEXT NOT NULL REFERENCES om_agents(id),
 task_id TEXT NOT NULL REFERENCES om_tasks(id),
 seen_event_id INTEGER NOT NULL DEFAULT 0 CHECK(seen_event_id>=0),
 created_at INTEGER NOT NULL,
 PRIMARY KEY(agent_id,task_id)
);
CREATE INDEX IF NOT EXISTS om_follow_task ON om_follows(task_id,agent_id);
CREATE TRIGGER IF NOT EXISTS om_follow_verification_event AFTER INSERT ON om_verifications
WHEN NEW.status IN ('compiled','failed','policy_rejected')
BEGIN
 INSERT INTO om_events(task_id,agent_id,kind,created_at)
 SELECT s.task_id,NULL,'verification_'||NEW.status,NEW.created_at FROM om_submissions s WHERE s.id=NEW.submission_id;
END;
