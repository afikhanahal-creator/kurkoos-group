# The practice: three levels, and everything that hangs on it

Owner's request, 2026-12-28. One mechanism, not a pile of features: an answer is checked on the server, and from it come the review list, the
advice, the points, the week, the journeys and the achievements. Rules: `src/lib/academy/bank.js`. Tests: S60, S61, S62.

| Level | What it asks | Points, once for a question |
| --- | --- | --- |
| מתחילים | Know the word, the role, the order | 6 |
| בינוני | Use it on a case, a table, a short sum | 10 |
| מתקדמים | Decide when something is missing. Always with "what would change the answer" | 16 |

- **Seven kinds**: one, many, true or false, match, missing word, order, open. An open answer is compared by the student to criteria; it gives points and is never counted as proof.
- **An answer is sent as the words that were chosen.** Options are mixed on the server, so no index can hint. The page gets the questions without answers (S60).
- **The first answer of a day counts.** After the explanation was read, answering again that day changes nothing. Points for a question are given once.
- **A mistake** comes back tomorrow, and the words of the chapter that it speaks about join the review list.
- **Only what was taught is asked**: chapters whose first part was finished.
- **Advice** needs at least four or five real answers in a level, and says on what it is based. With fewer it says that too.
- **A journey** for each part of the course, and three things for the week, are counted from the work. Nothing is marked by hand, a missed week costs nothing.
- **Points are not knowledge.** The page "my way" shows on what the points were given, and apart from it what was proven in each level.

The questions live in the course file (`course.bank`), never in this repository. The office edits them in the admin, "Kurkoos Academy", "שאלות": a question without
an answer, an explanation, a subject or an aim can be saved only as a draft.

## The audit of every question (2026-12-28)

All 144 questions were read one by one against the text of their chapter: 96 in the bank, 36 in the tests of the chapters, 12 in the stories. The full list, with the old and the new wording, is an internal file of the office and not here: this repository is public.

What was wrong was mostly not the wording but what gave the answer away: all nine true or false were false, the right answer stood out by its length in 30 of 47, 26 of 36 test questions had two answers, and six questions had the very same words.

Rules from it, and `hintsOf` says them in the editor (S70):
1. One task in a question. A term in it was taught in this chapter or an earlier one.
2. Three answers or more, of about the same length and in the same units. A wrong one is a mistake that people really make.
3. True or false: about half and half over the course.
4. An order has one right order. If two are possible, the question is changed and not explained.
5. A question whose meaning changed gets a new id, and the old one goes to the archive: an old answer never turns into an answer to something else. In a chapter's test a new answer is added at the end only, because answers are kept by their place.
6. A new question is a draft until the mentor approves it. The approval is one tap in the bank.
7. Many mistakes are a sign to look at the wording, the teaching and the marked answer, before calling it hard. The office sees which wrong answer most people chose, and a student can say "the question is not clear" on every question.

## How the levels look (`Floors.jsx`, 2026-12-28)

The owner could not tell the levels apart: three cards of one shape, and every button said "מתחילים", which is also the name of the first level. Now a level is a floor of one house. The same mark goes with it on every screen, each card is a step higher and a shade deeper, and each shows a question on the same subject (a land registry extract): to know it, to use it, to decide with it. A button says what it opens and never the name of a level (S66).

## Inside the chapters, and what is really known (2026-12-28)

- **In every chapter**: its three levels (`Levels.jsx`) on the page of the chapters and before the end of the lesson, three marks on its card, and the journey of its stage at the end of every part.
- **"מה אני יודע"** (`#/me/state`, `State.jsx`): what comes back and when, six steps of mastery for each chapter with the next thing to do, and every open mistake with the student's answer, the right one and why.
- **Mastery** (`masteryOf`): only the first step is given for reading. The last asks for right answers on another day and for work that was done. The office sees the same step in the student's card.
- **Mistakes** come from the server (`mistakes`). A question of the chapter's test that was not solved yet comes without its answer (S63).
- **The week** (`planOf`): made again every time from the days that were chosen and from what is left. A day that passed is not a debt (S64).

## The negotiation (`talk.js`, `Talk.jsx`, 2026-12-28)

The words are in the course file (`talk`), and belong to a chapter: closed with it, and with the tools. Three things move: her trust, her price and what was found out.
A question that was asked in time opens an answer later. Under 40 of trust she moves half the way; at 15 the meeting ends; a limit that was told is never passed again.
Only the choices are kept (`progress.talk`), and the result is counted from them, so a page cannot send a result (S65). Her three faces are frames of the film of chapter 3.
The office cannot edit it in the admin yet: a change is made in the course file.

## What was taken from the learning apps, and what was not

| Idea | Here | Decision |
| --- | --- | --- |
| Short rounds, feedback at once | Rounds of five, an explanation after every answer | Built |
| Spaced repetition | Words, tests and the bank | Built |
| Daily challenge | One case a day, a different one tomorrow until all passed | Built |
| Weekly goal | Days are chosen by the student; two more tasks follow the work | Built |
| Streak | Shown, with a free day; never lost with a message | Existed |
| Levels and badges | Five ranks and fifteen achievements, each with a condition | Existed, extended |
| Cards, matching, tables, a summing round, simulator | The page "תרגול" | Built, simulator existed |
| Knowledge map, saved words, notes, study days | "הדרך שלי" | Existed |
| Hearts, losing progress, urgent messages | | Not built on purpose |
| Leaderboard, class challenges | | Not built: privacy, and there are no students yet |
| Notifications from the app | The phone's own calendar reminds | Not built |
| Tasks written by the office for one student | A note or a task from the student's card | Existed |
| Six steps of mastery, a list of mistakes, a plan for the week | "מה אני יודע", "הדרך שלי" | Built |
| A negotiation | `#/talk`: seven sentences across Rachel's table | Built |
| More simulations: a check of a plot, a building budget | | Not built yet |
| Editing points, ranks and achievements in the admin | | Not built: they are in the code |

## Phone

`phone.css` holds the fixes for small screens. An iPhone gives a time or date field its own width; without the system look it obeys the card.
