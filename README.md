# DBT Diary Card

A simple, friendly web app for filling out the DBT/ACT skills diary card on your iPhone. It takes about 2 minutes a day and can email the weekly card to your therapist automatically.

- **Daily check-in in 5 short steps:** feelings (0–6), your goals (urge 1–5 + did it yes/no), skills used, how the skills went (0–7), and optional notes.
- **Goals are yours:** anything you're working on, like smoking less or reaching out to friends. Add them the first time you fill out a day, or in Settings.
- **Forgot a day?** Tap any day in the week strip to fill it in late.
- **Weekly card:** laid out like the paper BRTC diary card, with the daily grid, circled Y / N, the card's own scale wording, notes, and the skills list with practiced days circled. See it, save it as a PDF, share it, or email it.
- **Two looks:** a calm warm-paper default (light and dark), and an optional skeuomorphic "leather diary" theme you can switch on in **Settings → Appearance**.
- **Skills reference:** all 29 skills with short descriptions; tap to mark one as used on any day.
- **Progress:** a month calendar that fills in as you go, with current and best streaks.
- **Reminder notifications:** pick as many times a day as you like. They stop once the day's card is done.
- **Updates:** when there's a new version, the app shows a banner. Tap **Update**.
- **Auto-email (optional, free):** a tiny Google Apps Script in *your own* Google account emails the card (with a PDF) to your therapist the night before or the morning of each session. It can also email you a reminder if you haven't filled out the day.
- **Private:** your data stays on your phone. If you turn on auto-email, it's also kept in your own Google account. Nothing goes anywhere else.
- Works offline. No App Store and no Apple developer fee.

## Put it on your iPhone

1. Open the app's web address in **Safari**.
2. Tap **Share** (the square with the arrow) → **Add to Home Screen** → **Add**.
3. Open it from your Home Screen. It runs full-screen like a normal app.

> Always open it from the Home Screen icon. iOS keeps Home Screen apps' data separate from Safari's.

## Put it on your Mac

1. Open the app's address in **Safari** on your Mac.
2. Choose **File → Add to Dock** (macOS Sonoma or later). It then opens in its own window, like a Mac app.
   - In Chrome, use the install icon in the address bar instead.

On a big screen you get a sidebar, two-column layouts, and keyboard shortcuts in the check-in: **→** or **Return** for next, **←** for back, **Esc** to close. The Mac keeps its own entries, separate from your iPhone, and can't share your phone's Google helper. To copy entries across, use **Settings → Download a backup** on one device and **Restore from a file** on the other. Reminders work on the Mac in Safari, with or without adding it to the Dock.

## Turn on auto-email (one time, ~5 minutes, easiest on a computer)

1. In the app, go to **Settings → Copy setup code** (or copy all of [`apps-script/Code.gs`](apps-script/Code.gs)).
2. Go to [script.google.com](https://script.google.com/home/projects/create) → **New project**. Delete the sample code and paste.
3. Click **Save**, then **Deploy → New deployment**. Click ⚙️ and choose **Web app**.
   Set *Execute as* to **Me** and *Who has access* to **Anyone**. Click **Deploy**.
4. Click **Authorize access** and allow it. Google may warn that the app isn't verified. Click **Advanced → Go to (project)**. It's your own script. Then copy the **Web app URL** (it ends in `/exec`).
5. In the app's Settings, paste the URL and tap **Connect**. You'll get a test email.
6. Fill in your therapist's email and session day. Then choose when to send: the night before (once that day's card is saved, 11 PM at the latest), or the morning of at 7 AM. Automatic emails only go out after you tap **This address is right** under your therapist's email.

The script checks once an hour and sends the card for the 7 days before your session. It also BCCs you a copy (you can turn this off). A card you send by hand from **Weekly card** isn't sent again automatically.

One helper belongs to one copy of the app. Your iPhone's Home Screen app, Safari, and your Mac each count as a separate copy, so connect the one you use every day.

### If something goes wrong

The app explains each problem under **Settings → Auto-email**, with the steps to fix it. The most common ones:

- **"Linked to an earlier copy of the app"**: this happens after removing the app from the Home Screen. In Apps Script, paste the latest setup code and **Save**, choose `resetConnection` in the menu next to **▶ Run**, and press **Run**. Within 15 minutes, tap **Connect** in the app. Your backed-up days and settings come back.
- **"Google needs your permission again"**: choose `authorize` next to **▶ Run** and press **Run**, then allow access.
- **"Couldn't reach your Google helper"**: tap **Check my helper**. If you see a Google sign-in page, set *Who has access* to **Anyone** under **Deploy → Manage deployments**.
- After pasting new setup code, publish it: **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. The URL stays the same.

## Turn on reminder notifications

You need iOS 16.4 or later, the app opened from the Home Screen, and auto-email set up (the same free Google helper sends the reminders).

1. Open the app, then go to **Settings → Reminders** and switch on **Remind me to fill out my card**.
2. Tap **Allow** when iOS asks about notifications.
3. Pick your times, then tap **Send a test notification** to check it works.

## Reminders without the Google helper

On your iPhone, open **Shortcuts → Automation → + → Time of Day** (e.g. 9 PM, daily, *Run Immediately*). Add the action **Open URLs** with this app's address.

## Development

Plain HTML, CSS and JS, with no framework or bundler. The only build step generates the Apps Script file and stamps the cache version (below).

- `report.js` holds the shared skill list, descriptions, and the card builder. The app and the email script both use it.
- `apps-script/server.gs` is the email and notification helper.
- `sw.js` handles offline support, the update banner, and notifications.
- **After any change, run `deno task build`.** It regenerates `apps-script/Code.gs` and stamps a new version into `sw.js`, which is what makes phones show the Update banner. A test fails if you forget.
- To run locally: `deno task serve`, then open http://localhost:8000.

### Tests

Run `deno task test`. GitHub runs the same tests on every push.

- `tests/app.test.js` drives the real app like a user: the check-in, goals, skills, calendar, streaks, settings, the weekly card, and escaping of user text.
- `tests/report.test.js` covers the card logic, dates, and skill data.
- `tests/server.test.js` runs the Google Apps Script helper against fake Google services: auto-send timing, email reminders, push reminders, and security. The push signing is checked against the RFC 6979 test vector and verified with WebCrypto.
- `tests/sw.test.js` covers the service worker: the offline cache, the update flow, and notifications.
- `tests/design.test.js` holds the consistency guardrails:
  - colors only from design tokens, with matching dark mode
  - a fixed type scale and radius tokens
  - no emoji, and no unused or missing icons
  - every button has a handler, and every class is styled
  - offline cache and phone basics are complete
  - `Code.gs` is in sync with its sources

## License

Copyright (C) 2026 Ash Kuhlmann.

DBT Diary Card is free software under the [GNU Affero General Public License v3.0 or later](LICENSE). You may use, study, share and change it. If you share it, or run a modified version for other people (including as a website), you must keep the copyright and license notices and make your source code available under the same license.

The diary card it's based on is the BRTC Diary Card © 1999 Marsha M. Linehan, Ph.D. This is a personal tracking tool, not medical advice. In crisis in the US? Call or text **988**.
