-- The owner's own jobs, and "later" for the ones the app works out for itself (ids starting x:).
CREATE TABLE tasks (
  site TEXT NOT NULL REFERENCES sites(slug), id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
  due TEXT NOT NULL, done TEXT, created_at TEXT NOT NULL, PRIMARY KEY (site, id)
);
