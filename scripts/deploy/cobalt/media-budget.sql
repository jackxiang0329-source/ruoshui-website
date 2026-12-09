-- 仅在独立媒体 D1 中执行；重复初始化不重置计数。
CREATE TABLE IF NOT EXISTS rhmath_media_budget (
  id INTEGER PRIMARY KEY CHECK(id=1),
  minute_slot INTEGER NOT NULL CHECK(minute_slot>=0),
  minute_count INTEGER NOT NULL CHECK(minute_count BETWEEN 0 AND 10),
  day_slot INTEGER NOT NULL CHECK(day_slot>=0),
  day_count INTEGER NOT NULL CHECK(day_count BETWEEN 0 AND 300)
);
INSERT OR IGNORE INTO rhmath_media_budget VALUES (1,0,0,0,0);
