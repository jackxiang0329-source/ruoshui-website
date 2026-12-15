-- Only SHORT_LINK_DB; apply after 0003, once.
-- NULL owner preserves the legacy administrator-only namespace.
ALTER TABLE short_links ADD COLUMN owner_id TEXT;
CREATE INDEX short_links_owner_created ON short_links(owner_id,created_at DESC);
CREATE INDEX short_links_owner_visits ON short_links(owner_id,visits DESC,slug);
CREATE TABLE short_link_owner_daily_visits (
 owner_id TEXT NOT NULL,
 day INTEGER NOT NULL,
 visits INTEGER NOT NULL CHECK(visits>=0),
 PRIMARY KEY(owner_id,day)
);
DROP TRIGGER short_link_daily_increment;
CREATE TRIGGER short_link_daily_increment AFTER UPDATE OF visits ON short_links
WHEN NEW.visits=OLD.visits+1 AND NEW.last_visit_day IS NOT NULL AND NEW.owner_id IS NULL
BEGIN
 INSERT INTO short_link_daily_visits(day,visits) VALUES(NEW.last_visit_day,1)
 ON CONFLICT(day) DO UPDATE SET visits=visits+1;
END;
CREATE TRIGGER short_link_owner_daily_increment AFTER UPDATE OF visits ON short_links
WHEN NEW.visits=OLD.visits+1 AND NEW.last_visit_day IS NOT NULL AND NEW.owner_id IS NOT NULL
BEGIN
 INSERT INTO short_link_owner_daily_visits(owner_id,day,visits) VALUES(NEW.owner_id,NEW.last_visit_day,1)
 ON CONFLICT(owner_id,day) DO UPDATE SET visits=visits+1;
END;
CREATE TRIGGER short_link_owner_immutable BEFORE UPDATE OF owner_id ON short_links
WHEN NEW.owner_id IS NOT OLD.owner_id
BEGIN
 SELECT RAISE(ABORT,'short link owner is immutable');
END;
