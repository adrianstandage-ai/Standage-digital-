-- Monthly invoices that raise themselves. auto: 1 = emailed to the customer that morning, 0 = waits for the owner's tap.
CREATE TABLE plans (
  id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(slug), customer TEXT NOT NULL, quote TEXT, what TEXT NOT NULL, amount REAL NOT NULL,
  start TEXT NOT NULL, next TEXT NOT NULL, auto INTEGER NOT NULL DEFAULT 0, off_day TEXT, created_at TEXT NOT NULL      -- start keeps the day of the month through shorter months
);
CREATE INDEX plans_next ON plans(next) WHERE off_day IS NULL;
CREATE INDEX plans_customer ON plans(site, customer);
CREATE UNIQUE INDEX plans_quote ON plans(quote) WHERE quote IS NOT NULL AND off_day IS NULL;      -- two taps can't set up the same one twice
ALTER TABLE invoices ADD COLUMN plan TEXT;
ALTER TABLE invoices ADD COLUMN mail INTEGER NOT NULL DEFAULT 0;      -- 1 = still to be emailed to the customer by us
CREATE UNIQUE INDEX invoices_plan ON invoices(plan, substr(supplied,1,7)) WHERE plan IS NOT NULL;      -- a month is only ever billed once
