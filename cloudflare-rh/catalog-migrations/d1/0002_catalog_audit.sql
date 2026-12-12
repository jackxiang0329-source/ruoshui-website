-- Candidate migration for the isolated catalog database only. Requires foreign_keys=ON.
CREATE TABLE IF NOT EXISTS rs_catalog_releases (
 version INTEGER PRIMARY KEY CHECK(version>=0),
 digest TEXT NOT NULL CHECK(length(digest)=64 AND instr(digest,char(0))=0 AND digest NOT GLOB '*[^0-9a-f]*'),
 previous_version INTEGER,
 previous_digest TEXT,
 UNIQUE(version,digest),
 CHECK((version=0 AND previous_version IS NULL AND previous_digest IS NULL) OR
 (version>0 AND previous_version IS NOT NULL AND previous_digest IS NOT NULL AND previous_version=version-1 AND digest<>previous_digest)),
 FOREIGN KEY(previous_version,previous_digest) REFERENCES rs_catalog_releases(version,digest)
);
CREATE TABLE IF NOT EXISTS rs_catalog_events (
 version INTEGER NOT NULL REFERENCES rs_catalog_releases(version),
 id TEXT NOT NULL REFERENCES rs_public_catalog(id),
 kind TEXT NOT NULL CHECK(kind IN ('added','updated','withdrawn','restored')),
 approval_ref TEXT CHECK(length(approval_ref) BETWEEN 1 AND 46 AND instr(approval_ref,char(0))=0 AND substr(approval_ref,1,1) GLOB '[A-Za-z0-9]' AND approval_ref NOT GLOB '*[^A-Za-z0-9-]*'),
 previous_json TEXT CHECK(previous_json IS NULL OR (json_valid(previous_json) AND json_type(previous_json)='object' AND json_extract(previous_json,'$.id') IS id)),
 next_json TEXT CHECK(next_json IS NULL OR (json_valid(next_json) AND json_type(next_json)='object' AND json_extract(next_json,'$.id') IS id AND json_extract(next_json,'$.approvalRef') IS approval_ref)),
 PRIMARY KEY(version,id), UNIQUE(id,approval_ref),
 CHECK((kind='added' AND previous_json IS NULL AND next_json IS NOT NULL AND approval_ref IS NOT NULL) OR
 (kind IN ('updated','restored') AND previous_json IS NOT NULL AND next_json IS NOT NULL AND approval_ref IS NOT NULL) OR
 (kind='withdrawn' AND previous_json IS NOT NULL AND next_json IS NULL AND approval_ref IS NULL))
);
CREATE TRIGGER IF NOT EXISTS rs_catalog_releases_no_update BEFORE UPDATE ON rs_catalog_releases BEGIN SELECT RAISE(ABORT,'release history is append-only'); END;
CREATE TRIGGER IF NOT EXISTS rs_catalog_releases_no_delete BEFORE DELETE ON rs_catalog_releases BEGIN SELECT RAISE(ABORT,'release history is append-only'); END;
CREATE TRIGGER IF NOT EXISTS rs_catalog_releases_no_replace BEFORE INSERT ON rs_catalog_releases WHEN EXISTS(SELECT 1 FROM rs_catalog_releases WHERE version=NEW.version) BEGIN SELECT RAISE(ABORT,'release already exists'); END;
CREATE TRIGGER IF NOT EXISTS rs_catalog_events_no_update BEFORE UPDATE ON rs_catalog_events BEGIN SELECT RAISE(ABORT,'event history is append-only'); END;
CREATE TRIGGER IF NOT EXISTS rs_catalog_events_no_delete BEFORE DELETE ON rs_catalog_events BEGIN SELECT RAISE(ABORT,'event history is append-only'); END;
CREATE TRIGGER IF NOT EXISTS rs_catalog_events_no_replace BEFORE INSERT ON rs_catalog_events WHEN EXISTS(SELECT 1 FROM rs_catalog_events WHERE (version=NEW.version AND id=NEW.id) OR (id=NEW.id AND approval_ref=NEW.approval_ref)) BEGIN SELECT RAISE(ABORT,'event already exists'); END;
CREATE TRIGGER IF NOT EXISTS rs_catalog_events_latest_version BEFORE INSERT ON rs_catalog_events WHEN NEW.version IS NOT (SELECT max(version) FROM rs_catalog_releases) BEGIN SELECT RAISE(ABORT,'event must target latest release'); END;
