-- Optional new public catalog database only; do not run on account or research DB.
CREATE TABLE IF NOT EXISTS rs_public_catalog (
 id TEXT COLLATE BINARY PRIMARY KEY CHECK(length(id) BETWEEN 1 AND 64 AND id NOT GLOB '*[^a-z0-9-]*' AND substr(id,1,1) GLOB '[a-z0-9]'),
 subject TEXT NOT NULL CHECK(subject IN ('math','physics','chemistry')),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 512),
 published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 published_at TEXT NOT NULL CHECK(length(published_at)=20)
);
CREATE INDEX IF NOT EXISTS rs_public_catalog_list ON rs_public_catalog(subject,published,id);
