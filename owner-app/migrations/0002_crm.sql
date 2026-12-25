-- Customers, diary, quotes and invoices. Switched on per site. Every row belongs to one site, like the rest.
ALTER TABLE sites ADD COLUMN crm INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sites ADD COLUMN crm_link TEXT;                       -- for a site whose customers are kept in another app
ALTER TABLE enquiries ADD COLUMN customer TEXT;
CREATE TABLE customers (
  id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(slug), name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE INDEX customers_site ON customers(site, created_at);
CREATE TABLE quotes (
  id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(slug), customer TEXT NOT NULL, no INTEGER NOT NULL, lines TEXT NOT NULL, total REAL NOT NULL, note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','yes','no')), day TEXT NOT NULL, sent_day TEXT, until TEXT NOT NULL, decided_day TEXT, decided_by TEXT, seen_at TEXT,
  token TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, UNIQUE (site, no)
);
CREATE INDEX quotes_customer ON quotes(site, customer);
CREATE TABLE jobs (
  id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(slug), customer TEXT NOT NULL, quote TEXT, title TEXT NOT NULL, day TEXT NOT NULL DEFAULT '', time TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', repeat TEXT NOT NULL DEFAULT '' CHECK (repeat IN ('','week','fortnight','month')),
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','done')), invoice TEXT, after TEXT, created_at TEXT NOT NULL
);
CREATE INDEX jobs_site ON jobs(site, day);
CREATE UNIQUE INDEX jobs_after ON jobs(after) WHERE after IS NOT NULL;      -- a repeat job books its next visit once
CREATE UNIQUE INDEX jobs_quote ON jobs(quote) WHERE quote IS NOT NULL;      -- a quote becomes one job
CREATE TABLE invoices (
  id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(slug), customer TEXT NOT NULL, no INTEGER NOT NULL, bill_to TEXT NOT NULL,   -- JSON name and address as they were that day
  lines TEXT NOT NULL, total REAL NOT NULL, note TEXT NOT NULL DEFAULT '', supplied TEXT NOT NULL, day TEXT NOT NULL, due TEXT NOT NULL,
  sent_day TEXT, paid_day TEXT, how TEXT, off_day TEXT, seen_at TEXT, token TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, UNIQUE (site, no)
);
CREATE INDEX invoices_customer ON invoices(site, customer);
CREATE TABLE business (site TEXT PRIMARY KEY REFERENCES sites(slug), json TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT);     -- legal name, address, bank details, terms
