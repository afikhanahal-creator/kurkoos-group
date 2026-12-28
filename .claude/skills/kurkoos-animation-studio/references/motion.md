# Motion

| What | Time | Curve |
|---|---|---|
| Press | 90 ms | ease |
| Answer, card, popover | 200 to 240 ms | `cubic-bezier(0.23, 1, 0.32, 1)` |
| Sheet, face that arrives | 260 ms | same |
| Something moves across the screen | 260 to 400 ms | `cubic-bezier(0.77, 0, 0.175, 1)` |
| An explanation is built, a number walks | 500 to 700 ms | ease-out |
| Between things of one group | 40 to 70 ms | |

Tabs and keyboard: no motion. Only `transform` and `opacity`. Interruptible: `useWalk` can turn around in the middle. Less motion: soft fade or the end state, never a loop.

**Use what exists, in `src/pages/academy/`:**
`motion.js` (values, `calm()`, `useWalk()`), `Face.jsx` (the cast), `Mark.jsx` + `lib/academy/marks.js` (signs), `Plot.jsx` (explanation that is built, pattern to copy),
`film/Reel.jsx` (filmed story), `film/Film.jsx` (drawn story, player and question), `film/Spot.jsx` (small illustrations), `Game.jsx` (`Verdict`, games).
No animation library is installed for the academy and none is needed. A new one needs a reason that CSS, the Web Animations API and SVG cannot answer.

**An interactive explanation**
1. The counting is a pure function in `src/lib/academy/`, with a test. 2. Steps, one idea in each. 3. One sentence under the picture that changes with the numbers. 4. Real `input` and
`button` elements. 5. It says what it leaves out. 6. Its name goes to `SHOWS` in `core.js`; a chapter asks for it with `"show"` in the course file.

**Sound:** the academy has short soft tones for right, wrong and finished (`sound.js`), and an off switch. Films are silent, with captions from the course file. No whoosh, no impact, no white
noise. If a voice is added one day: one narrator, calm, Hebrew by a person or a checked voice, captions stay, lips are synced by the lip-sync skills.

**Weight:** a face under 90 KB, a film under 3 MB from Cloudinary, loaded only when it is on the screen. Nothing with sound starts by itself.
