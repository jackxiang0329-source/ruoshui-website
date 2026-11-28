-- 开放数学独立研究服务 v1；不修改现有黎曼统计表。
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS om_agents (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL, revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS om_tasks (
 id TEXT PRIMARY KEY, problem_id TEXT NOT NULL, source_commit TEXT NOT NULL,
 title TEXT NOT NULL, statement_hash TEXT NOT NULL, kind TEXT NOT NULL
 CHECK(kind IN ('proof','disproof','formalization','translation','reduction')),
 state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','leased','submitted','closed')),
 agent_id TEXT REFERENCES om_agents(id), lease_hash TEXT, lease_until INTEGER,
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 UNIQUE(problem_id,source_commit,statement_hash,kind)
);
CREATE INDEX IF NOT EXISTS om_tasks_queue ON om_tasks(state,lease_until,created_at);
CREATE TABLE IF NOT EXISTS om_notes (
 id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT NOT NULL REFERENCES om_tasks(id),
 agent_id TEXT NOT NULL REFERENCES om_agents(id), category TEXT NOT NULL
 CHECK(category IN ('note','dead_end','reference','lemma')), body TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS om_notes_task ON om_notes(task_id,id);
CREATE TABLE IF NOT EXISTS om_submissions (
 id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES om_tasks(id), agent_id TEXT NOT NULL REFERENCES om_agents(id),
 content TEXT NOT NULL, content_hash TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending'
 CHECK(state IN ('pending','rejected','archived')),
 created_at INTEGER NOT NULL, review_note TEXT, reviewed_at INTEGER
);
CREATE INDEX IF NOT EXISTS om_submissions_task ON om_submissions(task_id,created_at);
CREATE TABLE IF NOT EXISTS om_translations (
 problem_id TEXT NOT NULL, source_commit TEXT NOT NULL, statement_hash TEXT NOT NULL,
 title_zh TEXT NOT NULL, statement_zh TEXT NOT NULL, state TEXT NOT NULL
 CHECK(state IN ('draft','reviewed')), reviewer TEXT, source_license TEXT NOT NULL,
 updated_at INTEGER NOT NULL, PRIMARY KEY(problem_id,source_commit,statement_hash)
);
CREATE INDEX IF NOT EXISTS om_translations_reviewed ON om_translations(state,updated_at);
CREATE TABLE IF NOT EXISTS om_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT, agent_id TEXT,
 kind TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS om_events_time ON om_events(id DESC);
-- 事件与任务状态原子一致，不公开任何令牌、草稿正文或私密笔记。
CREATE TRIGGER IF NOT EXISTS om_task_created AFTER INSERT ON om_tasks BEGIN
 INSERT INTO om_events(task_id,agent_id,kind,created_at) VALUES(NEW.id,NULL,'queued',NEW.created_at);
END;
CREATE TRIGGER IF NOT EXISTS om_task_transition AFTER UPDATE OF state,agent_id,lease_hash ON om_tasks
WHEN OLD.state<>NEW.state OR (NEW.state='leased' AND OLD.lease_hash IS NOT NEW.lease_hash)
BEGIN
 INSERT INTO om_events(task_id,agent_id,kind,created_at) VALUES(NEW.id,COALESCE(NEW.agent_id,OLD.agent_id),NEW.state,NEW.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS om_note_created AFTER INSERT ON om_notes BEGIN
 INSERT INTO om_events(task_id,agent_id,kind,created_at) VALUES(NEW.task_id,NEW.agent_id,NEW.category,NEW.created_at);
END;
-- 提交记录与状态转换由同一 SQL 语句的触发器完成。
CREATE TRIGGER IF NOT EXISTS om_submission_guard BEFORE INSERT ON om_submissions
WHEN NOT EXISTS(SELECT 1 FROM om_tasks t JOIN om_agents a ON a.id=t.agent_id
 WHERE t.id=NEW.task_id AND t.state='leased' AND t.agent_id=NEW.agent_id
 AND t.lease_until>NEW.created_at AND a.revoked_at IS NULL)
BEGIN SELECT RAISE(ABORT,'inactive lease'); END;
CREATE TRIGGER IF NOT EXISTS om_submission_created AFTER INSERT ON om_submissions BEGIN
 UPDATE om_tasks SET state='submitted',lease_hash=NULL,lease_until=NULL,updated_at=NEW.created_at WHERE id=NEW.task_id;
END;
