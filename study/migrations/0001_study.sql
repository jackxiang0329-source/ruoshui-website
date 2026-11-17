CREATE TABLE IF NOT EXISTS sqrs_study (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL CHECK (revision > 0),
  payload TEXT NOT NULL
);
