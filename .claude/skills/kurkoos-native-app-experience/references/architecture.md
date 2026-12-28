# Architecture: what exists, and the decision

## Audit (2026-12-28)

| Part | What is there | Where |
|---|---|---|
| Front end | React 18 and Vite, an entry of its own that loads nothing of the website | `academy-app.html`, `src/academy-main.jsx` |
| Server | One function, a session, permissions and a clock checked at every call | `server/academy.js` |
| Sign-in | Email and password, HttpOnly cookie for `/api/academy` only, 14 days idle, 60 at most | `server/academy.js` |
| Shell | Bottom bar, focus screens, pull to refresh, place kept when going back, light and dark | `Portal.jsx`, `phone.css` |
| Installing | Manifest, icons, a button on Android, steps on iPhone | `academy.webmanifest`, `Install` in `App.jsx` |
| New versions | Taken alone, only from a quiet screen | `src/lib/academy/fresh.js` |
| Offline | The app, the chapters and unsent work | `offline.js`, `Device.jsx`, `public/academy-sw.js` |
| Notifications | Web Push, no outside account | `server/_academy-push.js`, `notify.js` |
| Sync | Every change goes up at once or waits on the device; the server merges | `Portal.jsx` (`flush`, `reconcile`), `rpc/acad_progress` |

## Decision: stay a web application, and wrap it with Capacitor when a store listing is wanted

- **Web application (now).** Installs from a link, one code base, an update reaches everybody at once, no store fee or review. Notifications work on Android and on iPhones from iOS 16.4, there only from the home screen.
- **Capacitor (for a store).** Keeps the screens we have and adds an iOS and an Android project. It needs a Mac with Xcode, company accounts and store reviews. Work it asks for in our code:
  - the pages are bundled in the app, so `/api/academy` is another origin: the cookie does not travel. Add a token kept in the Keychain or Keystore, accepted by the server **beside** the cookie, never in `localStorage`;
  - the `Origin` check in the handler must accept the app's own origin and nothing else;
  - APNs and FCM instead of Web Push (`tell()` in `server/academy.js` is the one place that sends);
  - native value beyond the site, because a wrapped website is refused (see `stores.md`).
- **React Native, Flutter, native.** Refused: every screen would be written again and kept twice, and nothing a student needs is missing without it.

Move to Capacitor only when a real reason exists: students ask for the store, notifications on iPhones do not reach enough people, or offline films are needed. Not before the first group finished.

## Offline and sync

- Kept: the student's own page and chapters, 7 days from the last time the server confirmed the permission. Erased on sign-out, a closed account, or another student on the device.
- Never kept: answers of tests, documents, films, sessions.
- Unsent work waits in `localStorage` (`acad-queue`) with the version it was based on. When a device returns, `reconcile` drops what the server already has newer. Points and right answers are counted on the server only.
- Saving all chapters logs `offline_save`, not `module_open`, so statistics of learning stay true.
- Practice with levels needs a connection on purpose: answers are checked on the server.

## Notifications

- The permission is asked after a tap on a button that says what will come. Never on opening.
- Three kinds, each can be closed: the study time that was chosen, a word from the mentor, a chapter that was opened. At most one reminder a day, none on a day they learned. No guilt.
- A general sentence only. No name, mark or message text: a locked screen is public.
- The key is derived from the server's secret; devices are in `progress.push`, written by the server only and never sent to a page.
- `.github/workflows/academy-reminders.yml` asks every half hour. GitHub may run late, so a reminder is valid for two hours and is never sent twice (`remindNow`, S68).
- A new kind: add it to `TELL`, send through `tellAbout`, and add it to S68.
