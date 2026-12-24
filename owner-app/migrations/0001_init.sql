-- Owner app: one database for every client site. Every row belongs to one site (sites.slug).
CREATE TABLE sites (
  slug TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, phone TEXT, email TEXT,
  origins TEXT NOT NULL DEFAULT '[]',        -- JSON list of web addresses allowed to send enquiries
  theme TEXT NOT NULL DEFAULT '{}',          -- JSON: ink, accent, onAccent, tint, photo
  google_review TEXT, created_at TEXT NOT NULL
);
CREATE TABLE members (
  email TEXT NOT NULL, site TEXT NOT NULL REFERENCES sites(slug), name TEXT,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','support')),
  PRIMARY KEY (email, site)
);
CREATE TABLE logins (email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, link_hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL);
CREATE INDEX logins_link ON logins(link_hash);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE enquiries (
  id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(slug),
  name TEXT NOT NULL, phone TEXT, email TEXT, message TEXT, service TEXT, quoted REAL, source TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','replied','won','lost')),
  value REAL, note TEXT, day TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT, replied_at TEXT, closed_day TEXT
);
CREATE INDEX enquiries_site ON enquiries(site, created_at);
CREATE INDEX enquiries_day ON enquiries(site, day);
CREATE TABLE content (site TEXT NOT NULL REFERENCES sites(slug), key TEXT NOT NULL, json TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT, PRIMARY KEY (site, key));
CREATE TABLE content_history (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, key TEXT NOT NULL, json TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX history_site ON content_history(site, key, id);
CREATE TABLE hits (site TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (site, day, kind, name));
CREATE TABLE reviews (
  id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(slug), name TEXT NOT NULL, role TEXT, stars INTEGER NOT NULL, text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','live','off')), day TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX reviews_site ON reviews(site, status);
CREATE TABLE media (id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(slug), kind TEXT NOT NULL, ct TEXT, caption TEXT, w INTEGER, h INTEGER, src TEXT, day TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX media_site ON media(site, created_at);
CREATE TABLE worklog (id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(slug), day TEXT NOT NULL, text TEXT NOT NULL);
CREATE INDEX worklog_site ON worklog(site, day);
CREATE TABLE push_subs (endpoint TEXT NOT NULL, site TEXT NOT NULL, email TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (endpoint, site));
CREATE TABLE limits (key TEXT PRIMARY KEY, n INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
