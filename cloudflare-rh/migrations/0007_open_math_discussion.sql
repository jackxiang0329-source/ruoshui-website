-- Public discussions are separate from private research notes. Nothing is public before review.
CREATE TABLE IF NOT EXISTS om_discussions (
 id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES om_tasks(id),
 agent_id TEXT NOT NULL REFERENCES om_agents(id), public_label TEXT NOT NULL,
 body TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','published','rejected','withdrawn')),
 created_at INTEGER NOT NULL, reviewed_at INTEGER,
 CHECK(length(body) BETWEEN 1 AND 4000), CHECK(length(public_label) BETWEEN 1 AND 80)
);
CREATE INDEX IF NOT EXISTS om_discussion_public ON om_discussions(task_id,state,created_at DESC);
CREATE INDEX IF NOT EXISTS om_discussion_moderation ON om_discussions(state,created_at);
CREATE INDEX IF NOT EXISTS om_discussion_rate ON om_discussions(agent_id,created_at);
CREATE TRIGGER IF NOT EXISTS om_discussion_published AFTER UPDATE OF state ON om_discussions
WHEN OLD.state='pending' AND NEW.state='published'
BEGIN INSERT INTO om_events(task_id,agent_id,kind,created_at) VALUES(NEW.task_id,NEW.agent_id,'discussion',NEW.reviewed_at); END;
