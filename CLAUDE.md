# Kurkoos Group website

## Checks and hard limits

`bash scripts/check.sh` runs the fast tests (finance rules, page-editor coverage, sign-in) in a few seconds. In cloud
sessions a Stop hook (`.claude/hooks/on-stop.sh`) runs it before Claude finishes and sends a failure back. It gives up
after three tries, so run it again before a merge, together with `npm run build` and, after a finance change, `scripts/finance-e2e`.
Claude does not read `.env` files, because they hold live keys (denied in `.claude/settings.json`).

## React 19 and Astryx

The site, the admin and the finance system run on React 19 (owner, 2026-12-28). `inert` takes a boolean there: `inert=""` is ignored without a word, so write `inert={closed}`. Attributes are in camel case (`fetchPriority`).
Astryx (`@astryxdesign/core`, Beta, pinned) draws the management of the academy and the controls of its settings (owner, 2026-12-28): `docs/academy/ASTRYX.md`. Import it only through `src/components/astryx/`, never its `<Theme>`, `reset.css` or `astryx.css`, which would repaint the whole site (test S72). Other screens use it only when the owner asks.

## Supabase free plan — storage budget (the project was restricted on 2026-11-06)

The free plan's 1 GB of files and 5 GB of traffic are per Supabase **organization**. This project and the Afik Hanahal one
shared an org, passed 1.1 GB together (this one 930 MB, mostly Meta ad captures in `engine-media/blob/meta/`) and every request
of both sites answered 402. Keep this project in an organization of its own. Rules: ad captures are 1600px webp q75 and an ad
that stopped running keeps only its creative (`scripts/meta_capture/prune.cjs`); `up.cjs` stops at 75% of the quota
(`public.storage_usage()`, `scripts/storage/storage-usage.sql` — sizes only, readable with the publishable key); videos are re-encoded
in place by `scripts/storage/recompress-videos.cjs`; every upload carries `cache-control: max-age=31536000`. The Afik site's
daily cron reads `storage_usage()` and texts the office once a day while this project passes 70%.

**The owner stays on the free plan (2026-11-15), even while the organization is still on Pro.** `storage_usage()` reports a
1 GB quota and must never be raised without the owner's decision. Work frugally: target under 750 MB, check
`storage_usage()` before any bulk upload, and stop at 75%. Ad captures are now 1200px webp q70, and a running ad keeps no
old preview (`prune.cjs --previews`). Engine photos and studio designs are re-encoded in place by
`scripts/storage/recompress-images.cjs`. Every temporary anon policy (`policies_*_on.sql`) is dropped right after the run.
2026-12-18: 757 MB → 660 MB. The 18 project videos (Hankin 41, Henrietta Szold, Ben Gurion 17) live on Cloudinary only: the
site and the engine manifest point there, and the Supabase copies were deleted. A new project video goes to Cloudinary
(`uploadVideoFile`), never to the `media` bucket. Meta captures and studio designs had nothing left to prune.

**Traffic is a separate quota: 5 GB a month** (2026-12-24: Supabase warned; the Fair Use Policy applies from 2027-01-24). It was not
visitors: one engine tab left open sent 154,000 reads and 23,000 writes in a day, because `public/engine/bridge.js` asked every
collection every 4 seconds with `updated_at=gte`, which returns the newest rows again each time. Rules for the engine's sync: one
shared "what changed" request, `gt` and never `gte`, slower when idle, silent when hidden or idle for half an hour; never add a timer
that reads or writes `engine_docs`, and a background check saves only a real change. After touching it:
`node scripts/engine-traffic-test.mjs`. To see who uses traffic: Supabase logs, `edge_logs` grouped by path, query and user agent.

## Database files

`supabase/README.md` lists every SQL file, the order they run in and the rules. Two that matter most: a policy that must
stay strict is defined in one file only (permissive policies are OR-ed, so a looser twin cancels it), and every table the
code uses has its `create table` in `supabase/`. The owner runs SQL in the Supabase editor; give only the block. Claude never
runs SQL or migrations on the live project: the free plan has no point-in-time restore, and one wrong statement can drop
data or open the RLS that guards finance and admin. The Supabase SQL tools are denied in `.claude/settings.json`.

## Every page lives in the page editor

The owner edits the site pages in the admin tab "עמודים", the visual page editor. **Every new page must be added to the editor in the same change that adds the page.** No exceptions without the owner's approval.

When you add a route to `src/App.jsx`:
1. Build the page from sections, following `docs/agents/page-editor-conversion.md`.
2. Add a definition at `src/lib/pageBuilder/defs/<page>.js` whose `route` matches the route in `App.jsx`, then import it in `defs/index.js`.
3. Only if the page truly cannot be edited (an article, a legal page, a tool), add it to `EXCLUDED` in `defs/index.js` with a reason.

`scripts/check-pages.mjs` runs as part of `npm run build`, and it fails when a route is neither covered nor excluded.

## No prices on the site

The owner does not publish prices (2026-12-27): no sum, range or price per square metre for building, supervision or a property, in pages,
articles or posts, not even as an estimate. Explain what the price is made of. Sums fixed by law (tax brackets) are fine.
`scripts/check-links.mjs` fails on a building price in an article, and the five article agents get the rule in their prompt.

## Finance system (/admin/finance)

KURKOOS FINANCE AI, the internal invoice system: `docs/finance/README.md`. Rules: approval, export and the audit trail are enforced in
`supabase/finance.sql` (RLS + triggers), never only in the screens. Finance members who are not admins must not reach the website admin:
re-run `supabase/finance.sql` after adding a site table (it adds RESTRICTIVE policies to every public table), and keep the
`FINANCE_ONLY_OK` check in `api/[fn].js`. Run `scripts/finance-e2e` (docs/finance/TESTING.md) after changing the finance system.
A change to the finance screens goes through `docs/finance/DESIGN-REVIEW-PROCESS.md`: its size sets the gates, and gate 4
(`node scripts/finance-e2e/review.mjs` after `run.mjs`) must exit 0 before you ask the owner to merge.
**One rule per queue, the same number everywhere** (owner, 2026-11-30: documents on the control center looked missing from
"all documents"). A count or list that leads to another screen (a sidebar badge, a control-center line, a list tab, a page of its
own) uses the predicate in `src/pages/finance/queues.js`, and the screen it opens lists with the same one; never write a second
filter for "new", "pending", "incomplete", "problems", "numbers", "unassigned" or "ready". The control center and "all
documents" both open on arrival order. A new number that links somewhere gets a line in the CONSIST scenario of `run.mjs`.
**Dates are Israel's, at every hour** (owner, 2026-12-01: a mail said invoices "had not arrived this month" on the 1st). "Today" and
"this month" come only from `israelToday()` / `thisMonth()` in `format.js` (never `toISOString().slice(…)` for a business date);
"late" means past the supplier's usual day (`recurring.js`), never "a new month started"; e2e fixtures are dated with
`fixture-day.mjs` (inside the current month, never in the future). `node scripts/finance-calendar-tests.mjs` asks every rule at
every hour around each month change, the year change and both DST days; it runs inside `run.mjs` (CALENDAR).
Tax rules (VAT rate, allocation threshold, ceilings) live only in `src/pages/finance/taxRules.js`, as dated versions with a source: a change in the law is a new
version, never an edit of an old one, and never from a news article (`docs/finance/TAX-RULES.md`). Run `node scripts/finance-tax-tests.mjs` after touching them.

## Who may change the site (site_staff)

Sign-up is closed (2026-11-18), and a signed-in account is not an admin by itself. Only accounts in `public.site_staff` can
change site tables, read leads, DMs and drafts, or upload and delete images. `supabase/site_staff.sql` adds RESTRICTIVE policies
to every non-finance public table and to storage writes: re-run it after adding a site table. A new team member who edits the
site needs one line: `insert into public.site_staff (user_id, email) select id, email from auth.users where email = '<email>';`
A finance admin is not a website admin by that alone (owner, 2026-11-29): a finance member who is not on the list gets
`/admin/finance` only (`is_finance_only()`, checked in `Admin.jsx` and in `api/[fn].js`).

## The look of the admin

The owner chose "the desk of a project manager" for every tab (2026-12-28): `docs/admin/DESIGN.md`, test `node scripts/admin-design-tests.mjs`. One colour for the
main action (`--adm-act`), red only for deleting or a problem, no emoji, no gradients or glows, and a new screen in the menu gets its own icon in `DESK`.

## Admin tab "דירוגים בגוגל"

Live Search Console data through Google's official API (`server/search-console.js`, rules and the money searches in
`src/lib/searchConsole/core.js`, tests in `scripts/search-console-tests.mjs`). It signs in with the finance system's Google client and its return
address: a state that starts with `gsc.` is ours. Never revoke that permission at Google: it would also disconnect the Gmail and
Drive of the finance system. Disconnecting deletes only our encrypted copy in `social_config`.
The index agent (`scripts/index-agent.mjs`, daily through `.github/workflows/index-agent.yml`) asks Google about every sitemap address, keeps
the answer for that screen (`social_config`, `seo_index_last`) and submits the sitemap with the service account. Google has no API that requests
indexing of an ordinary page: a person does that from the screen. After the scan it runs the agent of the ten searches the owner chose (2026-12-30, `src/lib/searchConsole/focus.js`, tests F1 to F4): where each stands and the next step, by rules only, kept in `social_config`, `seo_rank_agent`. The repository is public, so its logs print public addresses only.

**The engine** (owner, 2027-01-02: "an engine that works by itself"): `src/lib/searchConsole/engine.js`, view "המלצות" (`SearchPlan.jsx`), tests B3 to B5. Once a day, inside the index agent, rules decide what is worth doing next (no model, no cost) and measure
what was done. Every change of a text, a title or links for SEO adds a line to `src/lib/searchConsole/changes.js` in the same change: the page is then left alone for 21 days and compared with the 21 days before, and kinds that helped come first. The working agent takes the `work:` lines of
the public log (addresses and kinds only). Never promise a place in Google, and never call a change the proven reason for a move.

## Google review requests ("ביקורות וקישורים")

Asks real clients for a Google review over the office's WhatsApp line (Green API): screen `src/pages/admin/ReviewsPanel.jsx`, server
`server/reviews.js`, rules and texts `src/lib/reviews/core.js`, tests `node scripts/reviews-tests.mjs`. One message at a time (a
conditional write on `nextAt` takes the turn, so two screens never send twice), a daily cap, sending hours, at most two messages to a
person ever, and an answer like "הסר" or "לא מעוניין" stops for good (the message itself does not say so, owner 2026-12-27). A timeout is never retried: the message may have gone out. Never add a text that asks for stars
or a positive review, offers something for it, or skips unhappy clients (Google's rules). People are kept in `engine_docs`, collection
`reviews`, for site staff. Messages go out through the Afik Hanahal system (`server/_afik-line.js` → `lib/kurkoos-bridge.js` there), so they and the
answers show in its chats; the line is used directly only when that system refuses, never after an unclear end. `.github/workflows/review-sender.yml` keeps the queue going with the screen closed; its public log has counts only.

## Knowledge center ("מרכז הידע", admin tab `library`)

The office's documents and live courses: screen `src/pages/admin/LibraryTab.jsx`, viewer and course player `src/pages/library/`, server
`server/library.js`, rules `src/lib/library/core.js`, tests `node scripts/library-tests.mjs`. Files are in the PRIVATE bucket `library` (made by the
first upload, no browser policy opens it) and rows in `engine_docs`, collection `library`; every read is a ten minute signed address. A share link
`/k/<token>` opens one document, never a course. The course documents show in two tabs, "לסטודנט" and "למנחה בלבד": `groupOf()` follows the internal mark, and who it is for is written in the name only, never on the document (owner, 2026-12-28). When a document or the course was uploaded, made or changed is internal: it shows in the admin only, and neither `/api/academy` nor a share link sends it (owner, 2026-12-28, test S46). No document twice: the server compares the content (sha256) and answers `same`, and the same name in the same tab becomes a new version of that document. Documents stand on shelves by what they are for (`shelfOf()`: study, guides, work files, sheets, exams, teaching), the student's ones and the teacher's in separate zones, and the picture is the document's own first page (`src/pages/library/Doc.jsx`, small, kept in its row); a drawn cover (`Cover.jsx`) only when somebody chose one. The student's library is `src/pages/academy/Files.jsx`: no dates, no management. What a student writes on a document (a note, marked pages, the page they reached) is in their own progress, `progress.read`, written once when the document closes and never at every page (traffic). `must` (required or optional), `tags` and `archived` are the office's marks: an archived document is closed to students and to share links on the server (tests L23, L24, S58). Only site staff can write there; a student reads what was given and never uploads (test L18). On a phone an Excel file is read as a list (`src/lib/library/sheet-list.js`, test L19), with a button back to the table. The recordings of the lessons are not documents (owner, 2026-12-30): they stand in a closed zone of their own, "קריינות" (`LibraryVoices.jsx`, `isVoice()` in `src/lib/academy/voice.js`), never on a shelf, never in a student's library, never by a share link, and only an open or closed mark can be changed. A code made there (its hash in `social_config`, `academy_voice_key`) lets `voice-in` add a recording and nothing else (test L25). Never accept html or svg there. Course
material and internal documents never enter this repository: it is public.

## Kurkoos Academy (`/academy`, admin tab `academy`)

The mentoring programme as a students' portal: `docs/academy/README.md`. Server `server/academy.js`, rules `src/lib/academy/core.js`, screens
`src/pages/academy/`, management `src/pages/admin/AcademyTab.jsx`, tables `supabase/academy.sql` (service role only). A student is NOT a Supabase
user and never gets a database token: one HttpOnly cookie, sent to `/api/academy` only. Everything is closed until it was opened: every action checks
the session, the chapter and the clock again on the server, and nothing sent by the browser says who the student is. Three separate clocks: viewing,
downloads (12 months from the first grant, moved only by a manager with a reason) and tools. Test answers never reach the page before they are answered. Every page and chapter opens with a frame of our own films (`Shot.jsx`) and every live tool with its own drawing (`Plate.jsx`); one picture is never used for two subjects (owner, 2026-12-28, docs/academy/CARDS.md, test S59).
The practice has five levels (4 and 5 are one choice out of four only) with one bank of questions in the course file (`src/lib/academy/bank.js`, docs/academy/PRACTICE.md): answers are checked on the server, points come once, and points are never shown as knowledge: that is the six steps of `masteryOf` (tests S60 to S64).
Every card that is answered speaks the language of a building site (owner, 2026-12-29, "The building site" in PRACTICE.md, `play.css` loaded last, test S82): the question is a board, an answer is a thick block, a right answer is a floor. No other look for a question, and no Lottie that loops or was downloaded.
Words and stories in Shlomi's name are shown only when the chapter is marked as approved by him. The AI helper is off until the owner turns it on.
Every page opens in a way of its own (`Opening.jsx`), and the group's logo shows while something loads (`LogoLoad.jsx`, and the same markup in `academy-app.html`) (owner, 2026-12-28). Questions follow the rules of the audit in PRACTICE.md, a new one is a draft until the mentor approves it, and question texts never enter this repository.
On a phone it is an application: read `.claude/skills/kurkoos-native-app-experience/SKILL.md` before changing its shell, offline, notifications or anything for the stores (owner, 2026-12-28). A notification never holds a name, a mark or a message.
Run `node scripts/academy-tests.mjs` after every change there; a permission test that fails stops the merge.

**Summaries of the lessons** (tab "סיכומי שיעור" in the academy's management, owner, 2026-12-30): ten drafts with a PDF each, sent from the Gmail of Afik Hanahal through that system's own door (`kurkoos-mail` there, `server/_afik-line.js` here), so nothing has to be connected; Google's API (`gmail.send`, `server/_recap-mail.js`) only when that door is closed. The letter is a newsletter built of tables (`recapMail`): look at it at 390px after every change. Only pictures of Shlomi in it, and one colour: the navy, with touches of the red and the light blue (owner, 2026-12-30, test S98). For the office only: drafts (`recaps` in the course file) and pages (`recap-<n>.pdf`, internal) never reach a student's screen and never this repository. Never sent twice by itself (test S98).

## Course invites ("זימונים לקורס", admin tab `invites`)

A student is typed once (`engine_docs`, collection `course_students`; the students of the academy are there by themselves). Then: a student, a meeting, a day in the
calendar, and the invite goes out from the calendar of afik.hanahal@gmail.com through the Google Calendar API, so Google mails the student and Shlomi (skurkoos@gmail.com,
always a guest) (owner, 2026-12-29). Screen `src/pages/admin/CourseInvitesTab.jsx` and `CourseCalendar.jsx`, rules `src/lib/academy/meetInvite.js`, server
`server/course-invites.js`, tests `node scripts/course-invites-tests.mjs` (in check.sh). Meeting 3 teaches chapter 3 (`lessonFor`). Between the press and the mail there are six
seconds to cancel, and an hour that is taken in the calendar is never sent by itself. It signs in once with the finance system's Google client (`calendar.events` only, a state
that starts with `cal.`), the token encrypted in `social_config`. One meeting of one student is one event (`eventId`): pressing again never sends twice, and a new date moves the
same event. Its pickers are our own
(`src/pages/admin/Pickers.jsx`: an hour, a list, a day), never the browser's. What was sent is read from the calendar; of the other events the server gives only the hours, never what they are, because this screen is open to the whole staff.

**A meeting with Shlomi** (admin tab `meet`, "זימון פגישה עם שלומי", owner 2026-12-30): a person who is already in the system (a student, a lead with a mail, or one typed once in
`engine_docs` collection `meet_people`), a kind (office, a tour of a project, a video call), then a day and an hour; sent through the same calendar connection. Screen
`src/pages/admin/MeetTab.jsx`, rules `src/lib/academy/shlomiMeet.js`, server `meet-send` / `meet-cancel` in `server/course-invites.js`, tests M1 to M20. The place is worked out on the
server, never taken from the screen: the office (`OFFICE`, with the building, the floor and the end of the corridor on the left), or the project's own `address` from the `projects`
table (a tour of a project without one is refused), or none for a video call, where Google makes the Meet link. Shlomi is always a guest. One meeting is one event (`km` + 32 hex, made
once on the screen), so a second press never sends twice and a new date moves the same event.

## WhatsApp inquiries are leads

Every WhatsApp button of the site opens the chat through `waHref()` (`src/lib/contact.js`), which adds "הגעתי דרך האתר של קבוצת קורקוס"
(`src/lib/waMark.js`). By those words the Afik Hanahal system, which owns the line, tells `server/wa-lead.js`, and the inquiry becomes a lead with
source `whatsapp`; a tap on the automatic buttons is added to it. Never build a `wa.me` link to the office by hand on a public page.
Test: `node scripts/wa-lead-tests.mjs`.

## Admin tab "סרטונים לסושיאל"

Every Kurkoos video (never a private one) with its cover, Drive link, caption and exact publish time per network: `src/pages/admin/SocialVideosTab.jsx`,
rules in `src/lib/socialVideos/core.js`, starting data in `seed.js` there, sync in `server/social-videos.js` (it only reads the networks: on
opening the tab, and by itself a few times a day through the crons in `vercel.json`, one entry per hour because the free Vercel plan refuses a cron that
runs more than once a day). TikTok needs no key: without Metricool's it is read from TikTok's public embed of the channel. The "תזמון" button
(`SocialSchedule.jsx`, rules in `schedule.js` there) puts the video in the content engine's own queue (the `social` edge function): a Reel on Facebook, Instagram and
TikTok, a Short on YouTube, and on Google Business the cover with a link, because Google posts take no video. It needs `file`, the mp4 on Cloudinary, in every new
entry; a queue row that partly went out is retried, never queued again. No video file
is kept on the site or in Supabase, only a cover of at most 720px webp, and for the "הורדת קאבר" button a
1080x1920 copy in `public/social-videos/full/<same name>.webp` (under 160 KB, loaded only on a click). Saved in `engine_docs` (collections `social_videos`, `social_posts`, `social_sync`);
a saved row wins over the seed. What a person assigned by hand (`how: 'hand'`) is never changed by the sync. The date and hour picker (`SchedulePicker.jsx`) looks and works like the content engine's (V191); its recommended hours are a copy of the engine's `HOURS`, and the tests fail when the two differ. Run
`node scripts/social-videos-tests.mjs` after touching it.

## Videos: motion follows the 12 principles of animation

Every video we make or edit (3D scenes, motion graphics, AI generation, edited footage with effects) plans and reviews its
motion with `.claude/skills/animation-12-principles/SKILL.md` (owner, 2026-12-07): read it before planning the motion, and run
its acceptance checklist (section 5.3) on the render before delivery. It serves the brief: it never adds an effect, gesture or
movement the owner did not ask for, and the rules below still win.

## Academy animation: people first, then scenes

Every character, film, illustration or moving explanation of the academy follows `.claude/skills/kurkoos-animation-studio/SKILL.md` (owner, 2026-12-28): the cast and
their reference pictures are approved before any new scene, a film is generated only after the owner saw its five beats, and an animation must teach something the
student could not read. Pictures of the cast are in `public/academy-cast/`. Tests S44 and S45.

## Videos: lips move with the voice

When a character speaks on a voice recorded apart from the picture (ElevenLabs, a client recording, an AI clip whose sound
we replace), sync the mouth before delivery (owner, 2026-12-09). Spoken lines on Pixar/AI close-ups: Sync Labs per
`.claude/skills/hebrew-lipsync/SKILL.md` (the owner rejected MuseTalk's soft, distorted mouth there on 2026-12-16).
Small faces, previews, or no Sync Labs plan: MuseTalk per `.claude/skills/muse-lab/SKILL.md` (gate: a clean
`muselab.py qa` with SyncNet best offset 0 and conf ≥ 0.3, and an eye check). Screams: `video/engine/lipsync/lipsync.py
retime` per `.claude/skills/lip-sync/SKILL.md` (score ≥ 0.85). Never deliver a shot with held frames.

## Videos: no white noise, ever

The owner asked for this more than once (last on 2026-11-21): no white noise, static, hiss, TV noise or harsh sound between
screens in any video we make, not for a fraction of a second. It came from Gemini TTS, which ends every voice line with a
burst of noise. `video/engine/kreel/vo_noise.py` removes it and checks a track; `tts_gemini.py` refuses to write a line that
still has one. Before any video with sound is delivered: `python3 video/engine/kreel/vo_noise.py check <the mixed wav>` must
say "none". No whoosh, impact or other transition sound either, unless the owner asks for one; a quiet bed of music is fine.
