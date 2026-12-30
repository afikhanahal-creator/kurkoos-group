# The practice: five levels, and everything that hangs on it

Owner's request, 2026-12-28. One mechanism, not a pile of features: an answer is checked on the server, and from it come the review list, the
advice, the points, the week, the journeys and the achievements. Rules: `src/lib/academy/bank.js`. Tests: S60 to S64, S66, S70, S73, S74.

| Level | What it asks | Kinds | Points, once for a question |
| --- | --- | --- | --- |
| 1 יסודות | Know the word, the role, the order | any | 6 |
| 2 הבנה | Say why, tell two things apart | any | 8 |
| 3 יישום | Use it on a case, a table, a short sum. The last level with an open answer | any | 10 |
| 4 ניתוח | Weigh facts that are missing, do not agree or mislead | one out of four | 14 |
| 5 שיקול דעת | One decision out of several chapters | one out of four | 18 |

- **A question of several chapters** carries `need`: the other chapters. It is asked only after all of them were learned, and the server checks that again (S73).
- **Learning from a mistake.** Questions about one idea share a family, `f`. After a mistake another question of the family comes first. A right answer there lets the mistake rest for three days, and then it returns itself. It is never marked right by its sister (S73).
- **What was given stays given.** An answer from the time of three levels keeps its old points; since then the number itself is kept (`p`).
- **No answer has a fixed place.** Everywhere: the bank, the tests of the chapters, the cases and the stories (`mixIn`). In 30 of 36 test questions the right one used to be the second.
- **No letters beside the answers.** A question often speaks about "offer B".
- The page of the practice shows one level, the one that fits, and the others as lines.
- **Nine kinds**: one, many, true or false, match, missing word, order, open, and from 2026-12-31 the tape (`num`) and the note (`spot`), see below. An open answer is compared by the student to criteria; it gives points and is never counted as proof.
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
2. Four answers, of about the same length and in the same units. A wrong one is a mistake that people really make.
3. True or false: about half and half over the course.
4. An order has one right order. If two are possible, the question is changed and not explained.
5. A question whose meaning changed gets a new id, and the old one goes to the archive: an old answer never turns into an answer to something else. In a chapter's test a new answer is added at the end only, because answers are kept by their place.
6. A new question is a draft until the mentor approves it. The approval is one tap in the bank.
7. Many mistakes are a sign to look at the wording, the teaching and the marked answer, before calling it hard. The office sees which wrong answer most people chose, and a student can say "the question is not clear" on every question.

## How the levels look (`Floors.jsx`, 2026-12-28)

The owner could not tell the levels apart: three cards of one shape, and every button said "מתחילים", which is also the name of the first level. Now a level is a floor of one house. The same mark goes with it on every screen, each card is a step higher and a shade deeper, and each shows a question on the same subject (a land registry extract): to know it, to use it, to decide with it. A button says what it opens and never the name of a level (S66).

**The staircase (2026-12-29).** On a computer the other levels were a list beside the card, and not everybody understood that they are levels. Now `Stairs` in `Train.jsx` shows five numbered steps, "רמה 1" to "רמה 5", from "קל" to "קשה", at every width. A press chooses, the card under it says what the level asks, and a round can be of everything that was learned or of one chapter (S77).

## The bank grows (2026-12-29)

Thirty new questions for each chapter, in all five levels, written only from the text of the chapters. They arrive as drafts: rule 6 stays. In the bank, "מחכות לאישור" and a chapter, and one press approves what is on the list (`s-bank-ok`, S61). A kit that is uploaded replaces the bank, so an approval that was given in the admin has to be in the next kit too.

## The building site (owner, 2026-12-29: "boring and generic")

The look of every card that is answered, in the practice and inside a lesson: `play.css`, loaded last. Three materials, and no others:

| Material | What it is | Rules |
| --- | --- | --- |
| The board | The question, on the navy sign of a site: two bolts, a thickness, the skyline of the group along its foot | Never holds an answer |
| The block | An answer: it has a side, it goes down when it is pressed, and it carries a sign and a colour (door, roof, key, wall: `signs.css`, made by `scripts/icons/build.mjs`) | The sign says which block it is, never which is right. Green is right, red is wrong |
| The site | `Site` in `Build.jsx`: a floor comes down for every right answer, a mistake is a floor in scaffolding. Each level builds its own kind of building | Beside the question on a computer, a strip above it on a phone |

- **The street** (`Street`): every five right answers of a level are a building. Counted from the kept answers, nothing new is saved.
- **Take two away** (`half`, S82): the server picks two wrong answers, three a day, and the points are half. Kept in `progress.help`, which a page cannot write.
- **The wheel** picks a chapter that was learned and opens a real round of it. **Sixty seconds** is on words, gives no points, keeps the best on the device, and the same words are there without a clock.
- **Lottie** (`Lot.jsx`, `lot-anims.js`): six moments, written here as data, so there is no licence to follow. A floor, the barrier, a helmet (three in a row), a stamp, the key (a round without a mistake), the clock. The player is fetched when a round opens. None of them loops, and with less motion the finished picture is shown.
- In a row of right answers the note climbs half a tone each time (`sound.js`).

- **The word card** (`Flip.jsx`, S84) has two sides and a tray on each side of it: the word with the picture of its chapter, the meaning on a board. It is thrown to the left ("ידעתי") or to the right ("עוד לא") by a finger, by the trays or by the arrows, and only after it was turned over. At the end, what was not known is there to read, and can be gone over once more: that second look is not sent, because the first answer is the one that counts.
- In a lesson the decisions (`ac-opts`) are blocks too, and an idea lies on a sheet with a drawing grid.

What came from the trivia games: big answers with a colour and a sign (Kahoot), two taken away (Who Wants to Be a Millionaire), a wheel of subjects (Trivia Crack), a short race (QuizUp), a row that is celebrated (Duolingo). Left out on purpose: a clock on questions that need thought, playing against other students, and losing anything for a mistake.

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

## Ten in a round (2026-12-30)

Owner: "it feels really short, at least ten questions". A round of a level is ten questions, or what there is (`SET` in `bank.js`), and up to six of them are mistakes that come back. The page counts the real number for the chapter that was chosen. Every level of every chapter has at least ten questions in the bank once the drafts are approved (S91).

## Checking a plot (`probe.js`, `Probe.jsx`, 2026-12-30)

`#/probe`: three plots, ten days, eight checks that take twelve days together. The student chooses what to check first and when there is enough to decide. Every plot has another right answer: to stop early, to offer a lower price with conditions, and to say yes. The words are in the course file (`probe`), and belong to a chapter: closed with it, and with the tools.

- A check opens others (a parcel number before the plan, a plan and sales before the zero report), and costs days. A decision that leans on a check is closed until it was done.
- Half of the score is the decision, a third is what it leans on, and the rest is days that were not wasted. So a right guess is worth less than a check, and whoever stops in time gets the whole score.
- The drawing shows only what was checked. At the end it says what the missing checks would have found.
- Only the picks are kept (`progress.probe`), and the result is counted from them (S92).

A course that is uploaded again keeps what was approved and archived in the bank, for every question whose words did not change (`keepStates`, L26).

## A budget and its year (`budget.js`, `Budget.jsx`, 2026-12-30)

`#/budget`: a budget for three homes, written from offers and papers, and then six quarters of building in which things happen. Two years to choose from. The words are in the course file (`budget`), closed with its chapter and with the tools.

- What was written too low is paid anyway, out of the money for surprises. When that is over, the missing money is found in a hurry and costs half as much again. So the prettiest paper gives the worst year.
- Supervision and a margin at the bank are bought at the beginning, and open choices later. A decision that was put off comes back as a bill.
- The money is drawn as a building: every floor is as high as its cost, and the profit is what is left under the line of the income.
- The score: decisions 40, the budget 30, the profit against the best that this year allows 30. Only the picks are kept (`progress.budget`, S93).

## The good moments (2026-12-30)

Owner: "a lot more sound at happy moments, and many more Lottie animations when the student succeeds". Nineteen animations of our own (`lot-anims.js`) and sixteen tunes made in the browser (`sound.js`), one for each kind of moment. `joy.js` says which belongs to which.

| Moment | Picture | Tune |
|---|---|---|
| A right answer in a lesson | a spirit level, a stamp, a floor or a bulb, in turns | the two notes, higher in a row |
| Three, five and eight in a row | helmet, windows, flag | a short run on top |
| A part, without a mistake, on a third day in a row | crane or tower, the key, the sun | win, perfect, sun |
| A chapter, the last chapter | a house, a flag | the longest tune |
| A new building, an achievement, a rank | tower, shield, stairs | prize, rise |
| A task sent, a deal signed, a budget that held | plane, signed page, tower | sent, sign, chapter |

A moment is something that really happened and shows once. Nothing loops, a mistake never gets a celebration, one switch stops all the sound, and with less motion the finished picture stands still (S95).

## Where the simulations are (2026-12-30)

All four (the project, the negotiation, the plot check, the budget) stand together in the practice, above the short games, each with the student's own result. They used to be split between the practice and the toolbox, two of them in both. The toolbox holds tools only, and a simulation closes back to the practice (S97).

## The tape and the note (2026-12-31, S107)

Owner: "thinking questions, an experience they will not forget". Two kinds that make a student commit before they are told, taken from what works in Brilliant (estimate first) and in worked-example research (find the error in someone else's work):
- **`num`, the tape.** A number is estimated or worked out on a measuring tape: `min`, `max`, `step`, `ok`, `tol`, `unit`. Nothing is chosen until the tape was moved, numbers grow from left to right also in Hebrew, and the page never gets `ok` or `tol`. Right means within `tol`. The answer shows both marks on the tape.
- **`spot`, the note.** Four or five lines that somebody wrote, in their own order (never mixed), and exactly one is wrong by what the chapter teaches. `fix` is that line as it should be, shown after the answer; `no` says of a line that was picked by mistake why it is fine.
- Both are for levels 1 to 3: levels 4 and 5 stay one out of four. "Take two away" is not offered on them.

## The second audit (2026-12-31)

Every question of the bank and of the chapters' tests was read again against the text of its chapter, for clarity, for interest and for what the wrong answers teach. A rewording keeps the id, the kind, the level and the right answer; the script that merged it (kept with the office's files, not here) refuses a change of shape, a right answer that became the longest, a dash as punctuation, and a missing "why not". Questions whose answer could not be proven from the chapter are listed for the mentor and were not changed.
