# The design editor, the new designs, the calendar and the animation library

| What | Where |
|---|---|
| Design editor (layers, text on the picture, photo adjustments, colours, history, checks, export) | `public/engine/studio/stack/index.html`, `studio.js`; drawn to an image by `render.js` |
| 125 designs that fill themselves with a post's words and photo ("עיצוב מחדש", and the page "תבניות") | `studio/stack/designs.js`; `node scripts/post-stack/designs-check.mjs` |
| Calendar (week, month), the window of a scheduled post, the page of designs, the videos page | V263 in `public/engine/index.html`, `public/engine/pro.css` |
| 113 reel animations from open source, drawn on a canvas as a pure function of time | `public/engine/fx-lib/`, licenses in `LICENSES.md`; `node scripts/fx-lib/check.mjs` |

- **One editor:** a post of layers (`fx.stk`) opens the layer editor. A post of the older canvas editor opens that one, with a button
  "עיצוב מחדש" that moves its words and photo into the layer editor. The former design stays in the versions list.
- **A layer** is an element with inline styles. Position, size and turn on top of the original are in `translate`, `scale`, `rotate`.
- **Animations in the video studio (V204):** a transition is `clip.trans.type = 'x:<id>'`, text is `layer.anim.in / out = 'x:<id>'`, a camera
  move is `clip.cam = {id, at}`, an overlay is a layer of type `fx`. Preview and export use the same compositor.
- **Licenses:** only MIT, ISC, BSD, Apache 2.0 and CC0. A new animation needs its source and notice in `LICENSES.md`.
- **Choosing a date (2026-12-29):** in the three schedule windows (the picker V191, "שמירה ותזמון" V157, the window of a scheduled post V131) every post of
  a day is one dot in a colour of its own, the same colour in the calendar, under its hour, in the hover card and in the list of the day. A full dot is
  published or goes out by itself; a ring needs a person. Only the posts of the same brand count, never the post that is being scheduled. One source for all:
  `__v191.dayPosts(ctx)`, `dots()`, `rows()`; an element with `data-v191tip="<day>"` (and `data-tiph="<hour>"`) gets the card. Touch screens have no hover,
  so they show the list of the chosen day.
