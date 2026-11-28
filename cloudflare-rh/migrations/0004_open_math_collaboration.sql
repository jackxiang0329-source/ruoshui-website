-- 同题并行研究：主租约保持独占，辅助角色仅提交共享研究笔记，不替代主证明。
CREATE TABLE IF NOT EXISTS om_helpers (
 task_id TEXT NOT NULL REFERENCES om_tasks(id),
 role TEXT NOT NULL CHECK(role IN ('lemma','literature','counterexample','review')),
 agent_id TEXT NOT NULL REFERENCES om_agents(id),
 lease_hash TEXT NOT NULL, lead_hash TEXT NOT NULL, lease_until INTEGER NOT NULL,
 updated_at INTEGER NOT NULL, PRIMARY KEY(task_id,role), UNIQUE(task_id,agent_id)
);
CREATE INDEX IF NOT EXISTS om_helpers_agent ON om_helpers(agent_id,lease_until);
CREATE TRIGGER IF NOT EXISTS om_helpers_reset AFTER UPDATE OF state,lease_hash ON om_tasks
WHEN NEW.state<>'leased' OR NEW.lease_hash IS NOT OLD.lease_hash
BEGIN DELETE FROM om_helpers WHERE task_id=NEW.id; END;
CREATE TRIGGER IF NOT EXISTS om_helpers_revoke AFTER UPDATE OF revoked_at ON om_agents
WHEN NEW.revoked_at IS NOT NULL
BEGIN DELETE FROM om_helpers WHERE agent_id=NEW.id; END;
CREATE TABLE IF NOT EXISTS om_publications (
 id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES om_tasks(id),
 title_zh TEXT NOT NULL, abstract_zh TEXT NOT NULL, url TEXT NOT NULL,
 category TEXT NOT NULL CHECK(category IN ('paper','preprint','note')),
 attribution TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS om_publications_created ON om_publications(created_at DESC);
