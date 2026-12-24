# Owner app

One private app for every client website: see who got in touch and answer them, change prices, opening hours and notices, add photos, approve reviews, and read a monthly report. The client's own colours and photo dress it. One Worker and one database serve every client, and each only ever sees their own.

**Status: built and tested, not live.** Nothing is deployed. Ade's own site goes first, then clients.

## How it fits together
- `public/` the app (plain html, css, js). `public/site.js` goes on the client's website and fills in prices, hours, notice, photos and reviews, sends the form, counts visits. The words already in the page stay if our server can't be reached. How to mark a page up is at the top of that file.
- `src/` the server (Cloudflare Worker, D1 database, R2 for photos). `migrations/` the database.
- `demo/` the practice copy: the same server code running inside the browser with made-up people, joined to a copy of the Larkin & Lather demo site.
- Replaces, for new clients, `reviews-worker/` and the KV-based kits. Adalina and the live sd-reviews Worker are untouched. The jobs diary, customers list and Romanian from Adalina's app are not in here.

## Check it
- `npm test` runs the server against a real SQLite database (Node 22+).
- `node demo/build.mjs <out> <sql.js dist folder>`, serve `<out>`, then `node test/walkthrough.mjs <address>` uses it like an owner and a customer on three phone sizes.
- Not yet checked: real Safari, a real phone, phone alerts, a sent email.

## Go live (after Ade says yes)
1. Create the D1 database `sd-owner`, put its id in `wrangler.jsonc`, then `npx wrangler d1 migrations apply sd-owner --remote`.
2. Set the `RESEND_API_KEY` and `SALT` (any long random text) secrets, change `MAIL_MODE` to `resend`, and `npx wrangler deploy`.
3. Load `demo/standage-digital.sql` with his email filled in (never commit it: this repo is public).
4. Add `site.js` and the `data-sd` marks to his site, and check the prices in the SQL against the page first.

**Before the first client:** Resend's shared address only delivers to the account owner, so login codes would not reach anyone else. Verify standagedigital.co.uk in Resend (free) and set `MAIL_FROM` to it. The privacy notice also needs a line saying enquiries are kept for up to two years.

## Adding a client
A row in `sites` (their web addresses in `origins`, colours and photo in `theme`), a row in `members` for them, and one for Adrian with role `support`, which lets him switch between sites and log work for their report.
