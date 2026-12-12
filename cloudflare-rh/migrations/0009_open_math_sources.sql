-- Direct-source factual identifiers, isolated from pinned excerpts and approved research targets.
CREATE TABLE IF NOT EXISTS om_source_discovery (
 source TEXT NOT NULL CHECK(source='mo'), source_id TEXT NOT NULL,
 created_at INTEGER NOT NULL, activity_at INTEGER NOT NULL,
 discovered_at INTEGER NOT NULL, PRIMARY KEY(source,source_id),
 CHECK(activity_at>=created_at)
);
CREATE INDEX IF NOT EXISTS om_source_discovery_activity ON om_source_discovery(source,activity_at DESC,source_id);
CREATE TABLE IF NOT EXISTS om_source_cursor (
 source TEXT PRIMARY KEY CHECK(source='mo'), start_at INTEGER NOT NULL,
 through_at INTEGER NOT NULL, synced_at INTEGER NOT NULL,
 CHECK(through_at>=start_at)
);
-- Store an API throttle deadline even if the first scan has not completed.
CREATE TABLE IF NOT EXISTS om_source_backoff (
 source TEXT PRIMARY KEY CHECK(source='mo'), until_at INTEGER NOT NULL CHECK(until_at>=0)
);
