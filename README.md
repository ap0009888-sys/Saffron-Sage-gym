# Gym Manager & Growth Automation

A production-ready front-desk system for one gym. No build step, no external database: Node.js + Express serve the API and a single-page dark UI, and every record is stored atomically in `data/gym-db.json`.

## Run

```bash
npm install
npm start          # http://127.0.0.1:3000 (binds 0.0.0.0, PORT overrides)
```

The `data/` folder and database file are created on first start. The database starts empty, ready for real members.

## Modules

| Page | What it does |
| --- | --- |
| `/` Dashboard | 6 KPIs (active, expiring in 3 days, expired, pending fees, month revenue, next 7-day renewal value), churn radar, searchable member table with 7 filters, export CSV |
| `/register` | Member registration with goal, PT pack, live expiry preview, duplicate-phone update, QR pass, CSV import |
| `/checkin` | Front-desk kiosk by phone or GYM-ID, green/amber/red result, printable self check-in QR, today's attendance |
| `/enquiries` | Walk-in / Instagram / referral pipeline, trial and follow-up dates, WhatsApp follow-up, convert to member |
| `/reminders` | 1-click WhatsApp queue (0–3 days, optional 3-day grace), 09:00 IST Cloud API automation |
| `/payments` | Cash/UPI collection, UPI QR, membership vs PT, WhatsApp receipt, ledger and CSV export, Razorpay webhook |
| `/report` | Daily owner report with copy, WhatsApp and 08:00 IST automated delivery |
| `/settings` | Gym profile, UPI ID, Meta WhatsApp Cloud API keys, Razorpay secret, report webhook, JSON backup/restore, logs |

Member actions on the dashboard: Collect fee, WhatsApp remind, Digital pass (QR), Freeze/Unfreeze (frozen days are added back to expiry), PT session −1, Edit, Delete.

## Rules the code enforces

- All dates use `Asia/Kolkata` through `Intl.DateTimeFormat('en-CA', …)`.
- Month-end clamping on expiry (`2026-01-31 + 1 month = 2026-02-28`, leap years handled).
- Phone numbers are normalized to `91XXXXXXXXXX` and are unique.
- Writes go through a serialized queue with a cloned draft, fsync and atomic rename; a corrupt file is backed up and recreated.
- Every route, file write and scheduled job is wrapped; failures return `{ ok: false, error }` and never crash the server.
- Reminders only go to opted-in, unfrozen members expiring in the window, once per day.
- Razorpay `payment_link.paid` is verified against the raw body HMAC when a secret is set and is idempotent on the payment link reference.

## Key API routes

`GET /api/dashboard`, `POST /api/members`, `PUT/DELETE /api/members/:id`,
`POST /api/members/:id/freeze|unfreeze|pt-session|checkin|mark-reminded`,
`GET /api/members/:id/pass`, `GET /api/members/export.csv`,
`POST /api/members/import`, `POST /api/checkin`, `GET /api/checkins`,
`GET /api/checkin-qr`, `GET/POST/PUT/DELETE /api/enquiries`,
`GET /api/payments`, `POST /api/payments/record`, `GET /api/payments/upi-qr`,
`GET /api/payments/export.csv`, `POST /api/webhooks/razorpay`,
`GET /api/reminders`, `POST /api/reminders/run`, `GET /api/report`,
`POST /api/report/send`, `GET/PUT /api/settings`, `GET /api/logs`,
`GET /api/backup`, `POST /api/restore`.

## Scheduled jobs (Asia/Kolkata)

- 08:00 — owner report (webhook or WhatsApp Cloud API when configured)
- 09:00 — WhatsApp reminder check for due members

Without Cloud API keys both still work manually: the 1-click `wa.me` queue, receipt sharing and the WhatsApp report link need no setup. Cash/UPI collection works without any keys; add a UPI ID to enable the QR.

## Data

`data/gym-db.json` holds `members`, `enquiries`, `payments`, `checkins`, `settings`, `system_logs` and job metadata. Keep it out of version control (see `.gitignore`); download a backup from Settings before big changes.
