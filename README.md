# Fasix Interiors

Website and admin dashboard. Node 22.13+, Express, SQLite (built into Node), no build step.

```
npm install
npm run admin -- you@example.com   # asks for a password; run again to reset it
npm start                          # http://localhost:3000, dashboard at /admin
npm test
```

The Android app is in [`android`](android/README.md).

## Settings (environment variables)

| Name | Use |
| --- | --- |
| `PORT` | Default 3000 |
| `DATA_DIR` | Database and photos, default `./data`. Back this folder up; it needs a persistent disk |
| `BASE_URL` | Public address, such as `https://example.com`. Turns on the sitemap and canonical links |
| `NODE_ENV=production` | Secure cookies and HSTS. Needs HTTPS |
| `TRUST_PROXY=1` | Set when exactly one reverse proxy is in front, so rate limits see real visitor addresses |

Run one process per `DATA_DIR`: rate limits are held in memory.

## Before launch

- Service text, questions, the About page and the introduction are draft copy. Edit them in the dashboard. The four process steps live in `src/site.js`.
- Add the phone, WhatsApp, email and address in Settings. They stay hidden until filled in.
- The six starter projects are samples with free Unsplash photos. Replace them with real work.
- New enquiries appear in the dashboard; no email alert is sent.
