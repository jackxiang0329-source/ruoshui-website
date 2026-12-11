-- 独立数据库 SHORT_LINK_DB；不要应用到 ACCOUNT_DB 或研究库。
CREATE TABLE IF NOT EXISTS short_links (
 slug TEXT PRIMARY KEY NOT NULL,
 target TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 expires_at INTEGER,
 max_visits INTEGER CHECK(max_visits IS NULL OR max_visits>0),
 visits INTEGER NOT NULL DEFAULT 0 CHECK(visits>=0),
 revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS short_links_created ON short_links(created_at DESC);
