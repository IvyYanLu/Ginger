# Pickup Controls Implementation Plan

**Goal:** A Simplified Chinese staff page that changes the wait for new orders and pauses or resumes online ordering.

**Architecture:** One D1 row holds the wait and the pause with their end times. `lib/controls.js` reads it and feeds the existing pickup calculation, which `/api/menu` and `/api/checkout` share. `/api/staff` signs in and saves; `public/staff.html` is the page.

**Spec:** `docs/superpowers/specs/2026-12-24-pickup-controls-design.md`

## Global constraints

- No new runtime packages. Waits are 0 to 90 minutes in steps of 5, or null for the automatic wait.
- Ordering stops 15 minutes before the final close, whatever the wait.
- Settings end at the final closing time of the current or next open day.
- Passcode of any length, never written in the repo; no lockout; no planned sign-in expiry.
- Bindings: `DB` (D1), `STAFF_PASSCODE`, `STAFF_SESSION_KEY` (at least 32 characters).

## Review focus

- Square is down while staff tap Pause: the pause still saves (ends in 12 hours).
- Two devices change the wait and the pause at once: neither overwrites the other.
- Database connected but nothing saved yet: ordering works normally.
- Passcode typed with a Chinese keyboard's full-width characters: accepted.
- The wait runs past closing: ASAP is still sold, with the longer quote, until 15 minutes before close.

## Tasks

- [x] **1. Rules** (`lib/pickup.js`, `test/pickup.test.js`): `closingAfter(location, now) -> ms`; `prepFor(ms, tz, settings) -> minutes`; `pickupOptions` honours `settings.wait {minutes, until}` and `settings.off "paused" | "error"`.
- [x] **2. Storage and sign-in** (`lib/controls.js`, `lib/staff-auth.js`, `functions/api/staff.js`, `test/staff-function.test.js`): `readControls(env, now)`, `saveWait(env, minutes, until)`, `savePause(env, until)`, `currentSettings(env, now)`. API: `GET`; `POST {action: signin | signout | wait | pause | resume}`.
- [x] **3. Menu and checkout** (`functions/api/*.js`): use `currentSettings`; checkout accepts `asapMinutes` and returns 409 if the wait has grown.
- [x] **4. Staff page** (`public/staff.html`, `test/e2e/staff.spec.js`).
- [x] **5. Customer messages** (`public/index.html`, `test/e2e/order.spec.js`): paused text; send `asapMinutes`.
- [x] **6. Docs and full check** (`README.md`, `dev.vars.example`, `package.json`): setup steps, all tests, then a run against the local Cloudflare runtime.
