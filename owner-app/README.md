# Owner app

One private app for every client website: see who got in touch and answer them, change prices, opening hours and notices, add photos, approve reviews, and read a monthly report. The client's own colours and photo dress it. One Worker and one database serve every client, and each only ever sees their own.

**Status: live for Ade's own site (standagedigital.co.uk) only.** Clients come after Ade has used it.

## How it fits together
- `public/` the app (plain html, css, js). `public/site.js` goes on the client's website and fills in prices, hours, notice, photos and reviews, sends the form, counts visits. The words already in the page stay if our server can't be reached. How to mark a page up is at the top of that file.
- `src/` the server (Cloudflare Worker, D1 database, R2 for photos). `migrations/` the database.
- `demo/` the practice copy: the same server code running inside the browser with made-up people, joined to a copy of the Larkin & Lather demo site.
- Replaces, for new clients, `reviews-worker/` and the KV-based kits. Adalina and the live sd-reviews Worker are untouched. The jobs diary, customers list and Romanian from Adalina's app are not in here.

## Check it
- `npm test` runs the server against a real SQLite database (Node 22+).
- `node demo/build.mjs <out> <sql.js dist folder>`, serve `<out>`, then `node test/walkthrough.mjs <address>` uses it like an owner and a customer on three phone sizes.
- Not yet checked: real Safari, a real phone, phone alerts, a sent email.

## How it goes live
- Cloudflare builds this folder and deploys Worker `sd-owner` when it changes on `main`.
- Database: D1 `sd-owner`. After adding a file to `migrations/`, run it on the real database before merging: `npx wrangler d1 migrations apply sd-owner --remote`.
- Emails go through the private `Mailer` in `reviews-worker/worker.js`, where the Resend key lives. It only ever sends to the owner of standagedigital.co.uk and refuses anyone else. `SALT` is a secret on `sd-owner`.
- `demo/standage-digital.sql` is what Ade's site started with. The app is now in charge of those prices and hours, so don't run it again.

**Before the first client:** verify standagedigital.co.uk in Resend (free), give `sd-owner` its own `RESEND_API_KEY` secret, and set `MAIL_MODE` to `resend` and `MAIL_FROM` to that domain, or login codes can't reach them. The privacy notice also needs a line saying enquiries are kept for up to two years.

## Adding a client
A row in `sites` (their web addresses in `origins`, colours and photo in `theme`), a row in `members` for them, and one for Adrian with role `support`, which lets him switch between sites and log work for their report.

## Monthly invoices
A row in `plans` raises an invoice on its day each month (`src/plans.js`, run every morning with the rest). A month can't be billed twice, even if the day is moved. Emails go one at a time, and each invoice gets one try. If it fails, it waits for the owner. The one trigger (`0 8,9 * * *`) makes two visits: 8:00 raises invoices, 9:00 emails any left over and, in the first week of the month, the reports. The owner picks, for each one, whether it's emailed to the customer or waits for their tap. The email choice only opens up once `MAIL_MODE` is `resend`, because until then emails only reach Adrian. Demo, tests and the live app share the same rule (`reaches` in `src/notify.js`).

## Jobs one at a time, and the business card

- Home shows one job at a time ("Have you done this?"): new enquiries, the CRM's to-do list, reviews to read, and the owner's own added jobs (`public/deck.js`). "Later", and a yes that nothing else records, are rows in `tasks`. Owner only, never the support login.
- `/c/<site>` is the owner's business card with save-to-contacts and a QR code (`src/card.js`). Nothing is public until they switch it on, and it shows only what they typed.
