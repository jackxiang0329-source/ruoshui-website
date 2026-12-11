-- 仅应用到 SHORT_LINK_DB。旧累计次数保留，不伪造历史日期。
ALTER TABLE short_links ADD COLUMN last_visit_day INTEGER;
CREATE TABLE short_link_daily_visits (
 day INTEGER PRIMARY KEY,
 visits INTEGER NOT NULL CHECK(visits>=0)
);
CREATE TRIGGER short_link_daily_increment AFTER UPDATE OF visits ON short_links
WHEN NEW.visits=OLD.visits+1 AND NEW.last_visit_day IS NOT NULL
BEGIN
 INSERT INTO short_link_daily_visits(day,visits) VALUES(NEW.last_visit_day,1)
 ON CONFLICT(day) DO UPDATE SET visits=visits+1;
END;
