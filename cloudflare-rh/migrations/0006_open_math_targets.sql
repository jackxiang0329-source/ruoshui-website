-- 本站命题审批与 harness 绑定；仅管理员明确批准后才能建立本地证明任务。
CREATE TABLE IF NOT EXISTS om_target_approvals (
 problem_id TEXT NOT NULL, source_commit TEXT NOT NULL, statement_hash TEXT NOT NULL,
 harness_hash TEXT NOT NULL, reviewer TEXT NOT NULL, approved_at INTEGER NOT NULL,
 PRIMARY KEY(problem_id,source_commit,statement_hash)
);
