-- Optional new public catalog database only. PostgreSQL schema, not a D1 migration.
CREATE TABLE IF NOT EXISTS rs_public_catalog (
 id text COLLATE "C" PRIMARY KEY CHECK(id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
 subject text NOT NULL CHECK(subject IN ('math','physics','chemistry')),
 title text NOT NULL CHECK(char_length(title) BETWEEN 1 AND 512),
 published integer NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 published_at text NOT NULL CHECK(char_length(published_at)=20)
);
CREATE INDEX IF NOT EXISTS rs_public_catalog_list ON rs_public_catalog(subject,published,id);
