# Kurkoos Academy: product review

2026-12-28. Every status was read from the code, not from the screen. EXISTING: built and tested. PARTIAL: works, with the gap named. MISSING: not built, and not shown.
Nothing here was tested with real students or on a real phone yet.

## What there is

| Area | Status | Evidence | Gap, and what is next |
|---|---|---|---|
| Sign-in, invitation, recovery | EXISTING | `server/academy.js`, tests S1, S12 to S16, S39 | One-time code or passkey: propose with a security review first |
| Home: where I stopped, what is next | EXISTING, simplified | `Today.jsx`, S47 | Six areas became one action, one list and one line |
| First day | EXISTING, new | `First` | On the page, nothing to skip |
| Telling us that something is unclear | EXISTING, new | `Unclear` | Reaches the office with the questions |
| Chapters page, "where am I" | EXISTING | `Roadmap`, `Where.jsx` | |
| Lesson as cards, films, games | EXISTING | `Lesson.jsx`, `Game.jsx` | Filmed stories: see the animation studio skill |
| Resume at the exact card, two devices | EXISTING | `progress.pos`, `reconcile`, S29 | |
| Tests and feedback | PARTIAL | `quiz`, S8, S20 | Choice, matching, ordering, right or mistake, and a simulator. No free text that is graded, no map or plan question |
| Assignments and mentor feedback | EXISTING | `send`, `s-reply` | Text only. No file upload, by decision: a student never uploads |
| Notes | EXISTING, new | `Note`, S41 | One note for a part of a chapter. Not on top of a document |
| Notebook: notes, saved, tasks, history | EXISTING, new | `Notebook` | |
| Search in everything | EXISTING, new | `find.js`, S43 | Runs on the device. Titles and explanations, not the full lesson text |
| Knowledge map | EXISTING, new | `conceptsOf`, `Know`, S42 | 52 ties between 48 words, written for this version. The mentor should approve them |
| Spaced review | EXISTING | `mem`, `remember`, S24 | Words and test questions, by right answers and time |
| Recommendations | EXISTING | `adviceOf` | Rules, not a model. The student sees the reason |
| Weekly goal | EXISTING, new | `progress.goal` | Days, chosen by the student, no penalty |
| Levels and milestones | EXISTING | `rankOf`, `milestonesOf`, S38 | A level of learning, never a licence |
| Toolkit: 12 live tools, 51 forms, simulator | EXISTING | `Live.jsx`, `Sim.jsx`, S37 | Side by side comparison of two runs |
| Documents | EXISTING | private storage, one minute address, S9 | Marking inside a document |
| AI tutor | PARTIAL | `ask`, S25 | Built and off. Open chapters only, with sources, daily limit. The owner turns it on |
| Offline | PARTIAL | `offline.js`, `Device.jsx` | All open chapters in one tap, what is kept and its size, unsent work. Not films, tests or documents |
| Installed app | PARTIAL | manifest, service worker | A PWA, not a store app |
| Notifications | YES, not yet tried on a real iPhone | `server/_academy-push.js`, `notify.js` | Study time, a word from the mentor, a new chapter |
| Notifications | MISSING | | Today: a calendar reminder the student creates. Needs keys, a table and a sender |
| Office: students, permissions, feedback, content, statistics | EXISTING | `AcademyTab.jsx`, S18, S26 | |
| Captions | EXISTING | the text of every film is in the course file | Films have no speech |
| Groups, shared challenges | MISSING | | Needs consent of the participants first |

## What the leading products do, and what we took

From their own pages. Their claims about results are theirs.

- **Duolingo** moved from a tree to [one guided path](https://blog.duolingo.com/new-duolingo-home-screen-design/), with review inside it, because learners did not know what to do next.
  Taken: one next step, review as progress. Not taken: pressure to return.
- **Khan Academy** counts [levels of a skill](https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery), which can also go down. Taken: the map, where time and mistakes take back.
- **Brilliant** teaches by [solving, in small steps, with feedback](https://brilliant.org/cs/). Taken: a guess before the answer, the simulator.
- **Quizlet** goes [from choosing to writing](https://quizlet.com/features/learn) as answers get better. Not yet here: harder question forms.
- **Udemy** keeps [notes beside the lesson](https://support.udemy.com/hc/en-us/articles/360038492834-How-to-Create-And-Use-Notes). Taken: notes and the notebook.
- **Coursera** lets learners [save a week for offline use](https://blog.coursera.org/mobile-offline-features/). Partly here: opened chapters.

## Phone application: recommendation

The full decision, the checks on a real phone and the road to the stores: `.claude/skills/kurkoos-native-app-experience/`.

Today it is a web app that can be installed. Stay with it until the first group finishes. If a store listing is needed, wrap the same code with Capacitor: one code base, push messages and
biometrics become possible. React Native, Flutter or two native apps mean writing every screen again, for little gain to a student. A store needs developer accounts of the company, a privacy
form and a review, and a course that is paid for has store rules to check first.

## Order of work

1. First real student, on a real phone. 2. Filmed stories. 3. Harder questions: read a table, read a plan, a number. 4. Push messages. 5. Marking inside documents. 6. Store wrapper.
