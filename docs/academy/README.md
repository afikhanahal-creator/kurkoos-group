# Kurkoos Academy

The mentoring programme for young developers as a learning portal. This file explains how it is built. Course text is not in this repository (it is
public): the course is a file in the private `library` bucket, uploaded as a kit (`.kurkoos`) in the knowledge center and edited in the admin.

## The parts

| Part | Where |
|---|---|
| Database | `supabase/academy.sql`: `acad_students`, `acad_sessions`, `acad_events` (append only), `acad_messages`, `acad_progress()` |
| Server | `server/academy.js`, one route: `/api/academy` |
| Rules shared by all | `src/lib/academy/core.js`: cleaning, permissions, progress, memory, sums |
| Students' portal | `academy-app.html` → `src/academy-main.jsx` → `src/pages/academy/` (own bundle, no admin code, no database client) |
| Management | `src/pages/admin/AcademyTab.jsx` |
| Documents | the knowledge center: a document is given to a chapter (`course` + `module`) |
| Installable app | `public/academy.webmanifest`, `public/academy-sw.js` (keeps code and fonts only) |

Course → tracks → chapters → four parts (learn, in the field, practise, check) → tools, documents, test, task. A chapter keeps its number for ever:
permissions and progress are by number.

## Permissions

- A student has an e-mail and a password (scrypt), chosen through a one-time link. The office never sees a password.
- The session is a random cookie: HttpOnly, Secure, SameSite=Strict, path `/api/academy`. Only its hash is stored. 14 days without use, 60 at most.
- Deny by default. `rightsOf()` gives view, tools, download and the open chapters; each action checks them again.
- Staff actions (`s-*`) need the office's own sign-in (`is_site_staff`). The cookie never opens them, and the attempt is recorded.
- Files: assigned to the course and the chapter, not internal, a signed address of 60 seconds, a limit on the rate, and a line in the record.
- Downloads: 12 calendar months from the first grant. A sign-in, a new chapter or a finished course does not move the date.

## What was threatened and what answers it

| Threat | Answer | Test |
|---|---|---|
| Another student's data (IDOR/BOLA) | the student comes from the session row only | S6 |
| A chapter or file that was not given | checked by number and by assignment on every call | S4, S9 |
| Reaching the rest of the system | the cookie's path, and every other route needs a staff token | S1, S3 |
| Password guessing | 6 tries per address and 25 per network in 15 minutes, same answer and same work every time | S12 |
| Finding who has an account | same text, same time | S12, S14 |
| Stolen or old link | one use, hashed, limited, code after the `#` | S13 |
| A request from another site | origin and JSON are required, SameSite=Strict | S16 |
| Script injection | React text only, links must be https, no html or svg files | S5, S22 |
| Changing one's own results | tests are graded on the server, the first answer counts | S7, S8 |
| Secrets in the record | no passwords, codes, mail or network addresses | S17 |

Known limits: no second factor; a downloaded file can be copied; the portal shares the site's domain, so a script flaw elsewhere on the domain could act
in a signed-in student's page (a separate domain would remove this). `react-router` 6 has open advisories; the portal does not use it.

## Memory

An answer or a word comes back after 1, 3, 7, 14, 30 and 60 days. A wrong answer goes two steps back and returns the next day. Before a new chapter: up to
three questions from earlier ones, never blocking.

## Look ("התצוגה שלי")

`src/lib/look.js` holds the fonts (Almoni, Rubik, Heebo, Arial), sizes and themes; `src/pages/library/Look.jsx` is the chooser, used three times: by a student
(kept in `progress.look`), by the manager as the default of the academy (`look` on the course row, action `s-look`), and by each person of the office for the
admin (kept in their account, `user_metadata.ui_look`). Each font has a scale, so changing it keeps the visual size. The fonts of the public site are a
different setting, in the tab "פונטים וטיפוגרפיה". Colours in `academy.css` are by role (`--head`, `--card`, `--warn`), so never write a plain colour there.

## Link and cover

The link to send is `/academy`; its cover is `public/academy-icons/cover.jpg` (after a new picture, raise `?v=` in `academy-app.html` and `src/lib/academy/invite.js`).
The page is kept out of search by the `X-Robots-Tag` header, not by robots.txt, because a preview robot must be able to read it.

## Games

`Play.jsx`: four short games made from the chapter's own fields, so an edited chapter gets them by itself: `ideas` (which idea is it), `words` (a term and its
meaning), `steps` (the order of the work in the field) and `traps` (a mistake or a right step). `gameItems()` in `core.js` decides if a chapter has enough for a game.
On the one-page view the words come back in "practise" and the ideas in "check", away from the page that gives the answer, and in "in the field" the game comes first and the list opens after it, or with one tap: a game never blocks. The result (`progress.play`, right the first time) is
only for the student, never a grade. The same games are in teaching mode, where nothing is saved.

## Films and pictures

`src/pages/academy/film/`: `kit.jsx` is the cast and the props, `films.jsx` one film of five beats per chapter, `Film.jsx` the player, `Spot.jsx` a small picture for
one idea. A film is a list of poses: `b` is the beat and `k(b, ...)` picks the value, and the parts move between poses by CSS transitions, so it can be stopped
or turned back. The words are in the course file (`scene.film`, `scene.lines`, `spots`), never in the code. No sound. With "less motion" nothing plays by itself.

## The game

- Something to do every two or three cards, and a game in every part: ideas in "learn", the order of the steps and mistakes in "in the field", words in "practise".
  The rules of what a game is made of, and the saved result (`progress.play`, right the first time), are under "Games". `Game.jsx` is how they look one card at a
  time; `Play.jsx` is how they look on the one-page view and in teaching mode. In the film, `scene.ask` stops before the turn and asks what will happen.
- An answer comes from the bottom of the screen at once (`Verdict`), with a soft note made in the browser (`sound.js`, can be turned off).
- Points (`pointsOf`) are for doing, never for time or for opening a page, and are computed from the progress. Days in a row (`streakOf`) are written by the
  server's clock in Israel's time, only for something that was done; one day off after six does not break the row. The browser can send neither.
- `cards` is the way a lesson is shown on every screen. On a computer "all on one page" (`Wide`) can be chosen in the lesson menu.
- `game.css` is written inside `.ac`, because the general reset there is stronger than one class.

## The simulator

"My first project" (`#/sim`, `Sim.jsx`): eleven decisions from the first call to the key. Its words and numbers are `run` in the course file, cleaned by `cleanRun`; the
counting is `runOf(run, picks)` in `core.js`. A choice may leave a `flag`, and a later `event` looks for it (`if`) or for its absence (`not`): what was skipped comes back.
Only the choices are saved (`progress.run`: `now`, `best`), and the result is counted again from them. It is a lesson and says so on every screen: no forecast, no advice.

## Filmed stories

`scene.video` (`src` in our Cloudinary only, `cuts` in seconds for the five beats) puts a real film in place of the drawn one (`film/Reel.jsx`), with the same captions and
the same question. Without a connection the drawn film takes its place. The films carry no words: captions stay in the course file.

## The home page

One picture and one button (owner, 2026-12-28: "crowded and boring"). `Rise.jsx` is a building of twelve floors, and every floor is a chapter: what was learned stands, what comes is a line of the drawing, the red
floor is where they are. With a mouse or the keyboard a floor says its name and opens its chapter; on a phone a floor is too thin for a finger, so the building opens the list of chapters. The first day has
nothing under the picture: one sentence says what the building means. From the second day there is one list under it, `todayOf()` in `core.js`, two lines at most here. Whoever wants something on the home page
asks for a line there, never for a new block, and the chapters are never listed again beside the building. After three days away it reminds what stayed from last time. "Something is not clear?" (`Unclear`)
sends the office a question with the name of the screen.

## The parcel of the deal (GovMap)

In part 1 of the deal file the student writes gush and helka, and `server/_parcel.js` finds the place and builds a link that opens it on the government map. Learned on 2026-12-28 by opening the real site: a link
with the words alone often stays on the map of the whole country, so the link carries coordinates; and GovMap moves between the datums by (-48, 55, 52), so a "more exact" shift lands 80 metres away. When there is
no such parcel we say so and offer the nearest numbers; when the map is silent we say that too. Only the two numbers go out. Test S48.

## The look: a drawing sheet

The owner asked that it will not look made by a machine (2026-12-28). What gives that away, and is not used here: a rounded box around everything, a small coloured label above every heading, coloured pills, hard
shadows under buttons, a flame, a star and a progress ring, another banner colour on every page, a grid as decoration, bouncing motion, a coloured bar beside a box. What we use: one corner (`--r`, 3px), ten text
sizes, thin lines between rows with one strong line on top, one light sheet with the scale model on it, navy for text, red only for "you are here" and the one thing to press, green only for "done". A list is
rows, not a pile of boxes; a box is for something to work in. Before adding a new value, use one that is there. `impeccable detect --json src/pages/academy` should stay empty.

## Pictures and page changes

Every idea and tool has an architect's scale model (`film/iso.jsx` holds the parts, `film/Spot.jsx` the 41 models): one light, one angle, one set of materials. A new idea gets a new model from the same parts, never
an icon from a library. Pages just
change. The step forward (`nextQuestion()` in `motion.js`, `zoom.css`) is only from question to question, in the test of a chapter and in daily practice (owner, 2026-12-28).

A screen that stayed open loads a new version by itself, from a quiet page only (`src/lib/academy/fresh.js`, test S51). A new page where nothing is written or answered goes into its `QUIET` list.

Progress is a measuring line (`Measure.jsx`): a mark for every step, the names of the stages above, and a point that walks from right to left. It replaced every filled bar. The idea came from "Scroll Measure Line"
on systra.tools, which the owner chose; the code is ours.

In a lesson the tools are on the right and the way out (X) on the left, as in every window. Icons: `ICONS.md`. Cards, their materials and depths: `CARDS.md`.

## The chapters page (`#/map`)

It answers three questions in this order: where am I (one card on top), where do I press (one red button, the same place the home page opens), and what comes after
(all chapters, each with its state in words). One chapter is open at a time, the current one from the start. A state is never shown by colour alone.

## Where am I

`Where.jsx`: percent, what is done and when, where they stand, what is left and the next step, from the progress itself. Opening a lesson never counts. `rankOf()` gives a
level of learning, never a certificate, and says what is missing for the next one.

## People and explanations that are built

The cast (`cast.js`, `Face.jsx`), the shared motion values (`motion.js`) and the plot that is built step by step (`Plot.jsx`, counted in `plot.js`, asked for with `"show": "plot"` in the course
file) follow `.claude/skills/kurkoos-animation-studio`. A game that ends shows what to remember, never an empty board with buttons that do nothing.

## Signs

The academy has its own icons: `src/lib/academy/marks.js` (drawings) and `Mark.jsx` (component). The idea comes from the group's logo: thin lines are the drawing, one solid
part is what is already built. 32 grid, line 2, square ends, the solid part in the brand red (`--mk`). One sign has one meaning: places, the four parts of a chapter, the twelve
chapters, and what a tool is for (`markOf()` finds it by the tool's name). System actions (close, back, search, download, play) stay in `library/ui.jsx`.
Test S40 fails when two signs are the same or one is not used. `live` draws a sign once, on the current chapter only.

What the review of 2026-12-28 found and changed: one padlock stood for every goal not reached yet (now each goal has its sign, and a padlock means a closed chapter only); one list
sign stood for 51 tools (now 16 by purpose, with the state in words beside it); "review", "weak chapter", "task" and "deal" used signs of other screens; chapters had only a number.
Still open: tools of the same purpose share a sign, and the illustrated `Spot` pictures are a second, richer family, for explaining and not for navigation.

## Contrast

White text only on colours that carry it (4.5 to 1, 3 to 1 for large text). The office preview has style rules of its own, so labels on a colour set their colour in `game.css`.

## The pages around the lesson, and motion

- Every page starts with `Banner.jsx`: one colour, one picture that moves, one number that is the student's. Pictures in lists are still (`<Spot still />`).
- `goalOf()` in `core.js` is the only rule for "the next goal"; home, the end of a chapter and the achievements show the same one.
- Motion rules are at the end of `pages.css`. Moving between tabs is not animated. A window and an answer leave the way they came, and never make anyone wait.
  Less motion (the phone's setting or the student's) keeps soft fades; anything that shortens an animation must also set `animation-iteration-count: 1`, or loops flicker.

## On a phone (up to 820px)

- `Lesson.jsx` makes one list of parts (`partsOf`). A computer shows them on one page (`Wide`); a phone shows one card at a time (`Cards`), and an idea or a
  question has a card of its own. A new kind of content goes into `partsOf`, never into one of the two. The card is in the address (`#/c/<n>/<part>/<card>`)
  and is replaced, not added, so "back" leaves the chapter.
- Five places at the bottom; the middle one is always the next step. Tools, deal file, documents and glossary share one place, achievements and settings another.
- Saving (`Portal.jsx`): every change is written first to this device (`acad-queue`) and leaves it only after the server answered. Places and time are sent
  together with other changes, so reading does not create a request per card. A device that comes back goes through `reconcile()`: no text is lost or run over.
- Without a connection (`offline.js`): the chapters that were opened, for 7 days, in IndexedDB of this browser. Never in a shared cache, never a document or
  a test answer. Erased on signing out, when the account is closed, and when another student signs in. On by default on a touch device only.
- The worker (`academy-sw.js`) keeps code, fonts and the empty page. After a change in what it keeps, raise `NAME`.
- Reminders: a notification of the app (`server/_academy-push.js`, sent by `.github/workflows/academy-reminders.yml`), or an event in the phone's calendar. A notification holds a general sentence only (S68).

## Checks

`node scripts/academy-tests.mjs` runs the real server against a database in memory (`scripts/academy-fake.mjs`).

## Practice

Three levels, the question bank, journeys and the week: [PRACTICE.md](PRACTICE.md).

## A student never has to guess (owner, 2026-12-28)

Audit of the whole way, as a first-time student. Fixed: documents and the glossary were hidden inside "תרגול"; a lesson did not say which of its four parts it was; the home page did not say how far; the same state had different words on different screens; "אחר כך" did not say that it skips.

- **States** have one source, `src/lib/academy/way.js` (`stateOf`), one mark (`Stand` in `Way.jsx`: a shape, a word and a colour) and six words: עוד לא התחיל, באמצע, אתם כאן, הושלם, הושלם כדאי לחזור (the test was under 60 at the first try), סגור. A closed chapter says why. A chapter with an open question is never "הושלם".
- **The four parts** are one line (`Parts`) on the home page, at the beginning of a chapter and at the end of a part.
- **Navigation:** בית, הפרקים, תרגול (שאלות ורמות, כלים, תיק עסקה), ספרייה (מסמכים, מילון, המחברת), אני. The same names on a phone and on a computer.
- **One main button** on every screen, and it says where it leads ("לפרק 3: משא ומתן"). Test S79.

## The moments of the mentor

Dozens of short silent scenes of Shlomi (owner, 2026-12-28), each one a different action with a prop, shown where it belongs. The list is `src/lib/academy/shlomi.js`: id, place, chapter,
film, what he does. `Act.jsx` shows the still picture (`public/academy-cast/act/<id>.webp`, about 12 KB) and plays the film once when it is seen. Nothing loops beside a text, nothing has sound,
and with less motion, data saving or no connection it stays a picture. A place without a scene keeps its drawing. A new scene is one row, one picture and one film on Cloudinary; test S81 checks that some screen shows it.

## Listening to a lesson (2026-12-30)

A card that has a recording shows "להאזין" (`Listen.jsx`). It starts only when it is pressed, stops when the card changes, and the text stays. The files are private documents of the course: how to make and name them is in `.claude/skills/kurkoos-hebrew-voice/SKILL.md`, test S89.

## Summaries of the lessons ("סיכומי שיעור", a tab of the management, 2026-12-30)

Owner: ten drafts that are ready, each with the pages of its lesson as a PDF, sent from the mail of Afik Hanahal after choosing a student, and seen by the office only.

- The words are in the private course file (`recaps`, shape and letter in `src/lib/academy/recap.js`), the pages in the knowledge center as `recap-<lesson>.pdf`, marked as the office's. Neither is part of what a student gets, and neither may enter this repository.
- The screen is `AcademyRecaps.jsx`: a student, a lesson, the letter as it will look, an own line, and one button with six seconds to cancel. What the office rewrites stays when a new course file is uploaded.
- It goes out through the Afik Hanahal system, which sends it from its own Gmail (`lib/kurkoos-mail.js` there): one address, a subject "סיכום שיעור N", one real PDF. Google's sign-in refused the owner (2026-12-30), so nobody has to connect anything. The Gmail API (`server/_recap-mail.js`, `gmail.send` only, a state that starts with `mail.`) is used only when that door is closed.
- A lesson that has no summary in the course file gets one from its own words (`draftOf`), so the ten are always there. "ניסיון אליי" sends the letter to the one who pressed, and is not counted.
- Only to a student of the academy or of the invites. One row for a student and a lesson (`engine_docs`, collection `course_recaps`) takes the turn before the letter goes, so two presses never send twice. When nobody knows if it went out, a person decides (S98).
- Somebody who gets summaries only is added in the same screen ("אדם חדש", kept with the students of the invites): no account, no password, and a letter without the button to the application (S98).
- "עריכת הרשימה" there corrects a name or a mail and removes a person (`s-person`, `s-person-off`, S101). A new mail of somebody with an account also closes their sessions and an old sign-in link. What was sent stays on the address it went to.
- Listening on ("ברצף", `Listen.jsx`, S105): a student turns it on by a press, and the lesson moves by itself between cards that are only read (`goesOn`). A question, a game, a story or a tool waits for the student. עצירה, or leaving the part, turns it off. A new kind of card is left out of `goesOn` unless there is nothing to do on it.
- A chapter by ear (`#/hear/<n>`, `Hear.jsx`, `hearOf` in `voice.js`, S108): every recording of a chapter one after the other, from "להאזין לפרק" in the open chapter on the page of all the chapters. It starts by a press, shows the piece on the phone's lock screen (Media Session: the name of the piece and of the chapter, never of a person), remembers the place on the device only, and marks nothing as learned. A chapter that is not open is not heard.
