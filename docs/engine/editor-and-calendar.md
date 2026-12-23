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
