# Cards of the academy

A card is a sheet of paper on the table. It has a **material** (what it is about), a **depth** (how important it is now) and **one job**. Styles: `src/pages/academy/cards.css`. Which subject has which material: `src/lib/academy/tone.js`. Test S50.

## Materials (`data-tone`)

| Name | Subject | Chapters | Ink `--tn` | Paper `--tb` | Deep paper `--tc` | Line `--tl` |
|---|---|---|---|---|---|---|
| `people` | אנשים ועסקאות | פתיחה, 3, 9 | #2c4260 | #e9eef5 | #cbd7e6 | #a5b8d0 |
| `land` | קרקע | 1, סיום | #6b4519 | #f6eee2 | #e6d2b5 | #d2b48a |
| `money` | כסף | 2, 5, 7 | #6a4a06 | #fbf2da | #f1dba2 | #ddbf6c |
| `plan` | תכנון וזכויות | 4, 6 | #0e4f6b | #e4f0f5 | #c4dfea | #9dc3d3 |
| `build` | בנייה ומסירה | 8, 10 | #7d3418 | #f9ebe3 | #efcdb9 | #dba88b |

Each has a dark version. Green is only "done" or "right", red only "you are here", the one main button and "wrong". The material never says a status. The name of the material is written on the card too, so colour is never the only sign.

## Depth

| | When | Shadow |
|---|---|---|
| `--e1` lies on the table | Secondary and tertiary: chapters, tools, today, answers | 8 px down, 20 px soft, 28% |
| `--e2` in the hand | Hover, the open chapter, the card of a game | 20 px down, 34 px soft, 40% |
| `--e3` the one to take now | Primary: the card of the lesson | 28 px down, 50 px soft, 45% |

Corner 3 px (`--r`), border 1 px in the line of the material, 2 px red only for "you are here". Hover: 3 px up in 200 ms, the model grows 5% in 320 ms. Press: 0.985. Less motion: none of it.

## The kinds, and what comes first on each

| Card | Level | From top to bottom |
|---|---|---|
| Lesson, idea or step | Primary | The model on deep paper (up to 46% of the height) with "idea 1 of 4" on it · the idea, 34 px · one paragraph |
| Lesson, a sentence to take to a meeting | Primary | The same, on the ink of the material, white words |
| Opening of a chapter | Primary | The model · the name · why it matters · what you will know, 3 ticks |
| "A mistake, or the way it is done?" | Primary | The question · steps and count · a pack of cards, the front one with the model and the statement, 27 px · two buttons |
| "Which word is it?" | Primary | The question · steps and count · the meaning on the paper of the material · the words |
| Test question | Primary | The model with "question 1 of 3" · the question, 27 px · answers with א ב ג in a square |
| Everything else in a lesson (a decision, words, a case, practice, documents, summary, the task, sources) | Primary | A spread, `<Section art="…">`: the picture and the label on the paper of the chapter, the content beside it. A decision has the mentor thinking, the summary has its one sentence on the ink of the chapter, practice has a large clock |
| Common mistakes | Primary | The mistake and the right way in one line, side by side |
| Chapter | Secondary | The model, a green tick when done · chapter and subject · name · one line · four parts and the state. Open: takes the row, the four parts beside it |
| Live tool | Secondary | The model · name · kind and chapter |
| "What else today" | Secondary | The model at the side · name · one line · arrow |
| Working sheet, document, part of the deal | Tertiary | A sign on the paper of the material · name · when to use · state |

On a computer (from 1000 px) the card of the lesson and of daily practice is large and in the middle (owner, 2026-12-28), up to 1120 px and 600 px high: the model on the right, the words on the left. On a phone a chapter is a lying card: the model 118 px on the right, the words beside it, the one line is left out. Three chapters in a row from 821 px.

The end of a part, on a computer: the mentor waving takes more than half of the card, and what was done, the sums and the next step stand beside him.

## The deal file

Every line says what it is for before it is filled (`src/lib/academy/deal.js`, test S52): one sentence on the line itself, "what to write here" on hover with a mouse, and when it is open also a made-up example, marked as one and without sums of money.

## The library of the student (2026-12-29)

`Files.jsx`, `lib.css`, test S83. A page of a building office: a **desk** with the one document to take now and the reason (where they stopped, their chapter, or a mark of the office), and **shelves** by what a document is for. Every document always stands on its own shelf, also when it lies on the desk. It is its own first page, as thick as it has pages (up to 4, up to 20, more), with a red ribbon when it was saved, a yellow tab when there is a note and a green strip up to the page that was reached: all four are real. A shelf is as wide as what stands on it. No date of a document, and the time left for downloads is at the end.

## The toolbox (2026-12-29)

`Toolkit.jsx`, `tools.css`, test S85. **Clipboards**: up to three sheets, what was started first and then the empty ones of the chapter that is open now, with the student's own words on the lines. **A board with hooks**: the live tools, the one of this chapter large. **Four drawers**, one for each stage: only the drawer of this stage is open at first, and a search opens every drawer that has a result. One sheet is a clipboard with numbered questions; a number turns green when its line is filled, and the other sheets of the chapter are beside it.

## My progress (2026-12-29)

`Progress.jsx`, `Where.jsx`, `progress.css`, test S86. The progress is shown **once**, as a building: a floor for each chapter from the ground up, a window for each of its four parts. A window is lit only when the part was finished, a floor that was not reached is a frame of steel, and the roof goes on when every chapter is complete. Beside it: the name, the share of the course and **one** button, to the next part (or the paper, or which tasks are still missing for it). Then the ladder of the ranks with what is missing for the next one, the five levels, and the signs that were won, in sight and not in a fold. Nothing here moves by itself.

## The home page (2026-12-29)

`Views.jsx` (`Home`), `Way.jsx` (`Course`), `home.css`, test S87. Three answers in this order: **where am I** (the scene, the part and one button), **what did I learn and what is left** (the four stages: the one of now is open, the others are one line), and **what else** (up to two short practices). The building stands at the far side of a computer screen, with air around it, and after the stages on a phone. The days of the week, the weekly goal and the tasks of the week are in "my progress", beside the plan and in words: on the home page seven letters said nothing (owner, 2026-12-29).

## Where am I, on every page (2026-12-30)

`Here` and `PartsBar` (`Way.jsx`, `frame.css`, test S88). The side of every page says who, which chapter and which part, and one press leads back to it; under it a window for each chapter. The top of a lesson names its four parts: green is finished, blue fills up as they go on, and under it the step ("צעד 3 מתוך 10"). A count is said in a sentence and not in a row of boxes, a day has its name, and an hour is of 24. No cream paper and no short coloured line over a title: both are signs of a page that was generated.

## To add a card

Take `cd` for the sheet and `cd-p` for the place of the model, put `data-tone={toneOf(chapter)}` on it, choose the depth by the level, and draw a model from the parts in `film/iso.jsx`. No new colours and no new shadows. If a list is only to be read, it is rows and not cards.

## Scenes, drawings and models (2026-12-28)

The owner: "everything looks very generic". One blue tile opened every page and stood on every card. Now each kind of picture has one job:

| What | Where | How |
|---|---|---|
| Scene, `Shot.jsx` | The head of every page, the poster of every chapter, small frames in rows | A frame of our own films: 320 px webp in `public/academy-scenes/`, and 1000 px on Cloudinary (`BIG` in `Shot.jsx`), because the deploy has a budget. In colour: learned, or here now. A blue drawing: still to come |
| Drawing, `Plate.jsx` | Live tools, every idea and step of a lesson, questions, working sheets, achievements, the simulator's decisions | 74 flat technical sheets, one subject each. Every working sheet has its own (`sheetArt` in tone.js), and no drawing is in more than three lesson cards of the whole course. No words, no numbers, one red mark. Time, steps and written pages run from right to left. `Art` fills a panel of a lesson |
| Scale model, `film/Spot.jsx` | Only the building at home, and the simulator's site while it is played | Isometric. Never in a lesson and never the head of a page |
| Sign, `Mark` and `Icon` | Menus and buttons | One family, see ICONS.md |

Two heads, not one: `wide` (edge to edge) and the window with a roof. **In a lesson the paper says where you are:** white paper for an idea (part 1), a blueprint for what is done on the site (part 2, `on-blue`), and the scene of the chapter behind the sentence to take and the summary. The colours of a drawing are names in `plate.css`, so one drawing serves both papers. A new idea needs a drawing of its own before it is added (test S54).

A new chapter film: cut its best frame, upload the large one, and replace the id and `c<n>-s.webp`. Test S59.

## A low screen (2026-12-30)

In a phone's browser a card has 393x695 (`play.css`, the block with `max-height: 760px`): the picture gives way, so that a question is seen with all its answers. Of 138 cards that were measured, 59 needed scrolling before and 34 after; what is left are long lists. In the installed application the picture stays large (S100).

On a phone the mistakes of a chapter and its tools come one at a time (`Steps.jsx`, S102): the mistake, a moment to think, what to do instead; and in a tool one question, with the whole page at the end. On a computer both stay as they were.

The labs (`Live.jsx`, S103): each opens with one thing to look for (`Goal`), and it gives no points. On a phone the sliders stand in groups with one open, the figures stay above them, and what they mean comes after, so every slider of a group is seen without scrolling. A table of months or sales lies on its side there.

The road, the board and the glossary (`browse.css`, S106, 2026-12-30): "כל הפרקים" opens with every chapter as a stone in its stage, and a press opens that chapter. The search shows the chapters as a strip of film and the places as drawings before anything is typed. On a phone the glossary shows the word first and tells it when it is pressed; a search, or "לפתוח הכול", shows the words at once.
