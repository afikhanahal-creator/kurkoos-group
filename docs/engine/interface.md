# The look of the content engine (2026-12-30)

`public/engine/ui.css` is loaded last and holds the one token layer: colours of `design-system/kurkoos`, six sizes of text (12, 14, 16, 20, 24, 32),
four corners (6, 8, 12, 16), and the shell (menu, top bar, tables, empty states, toast). A new screen uses its `--ui-*` names and adds no colour or size of its own.

- Navy is for structure and what is chosen, red only for the one main action of a screen, deleting or a problem. Surfaces are light; only the video editing desk stays dark.
- An old rule is changed where it stands, never overridden from a new place.
- This is one plain HTML page and not React, so Astryx cannot draw it (CLAUDE.md allows it only through `src/components/astryx/`). Only its principles are used here.

Second pass with Hallmark, the same day:
- Figures are one quiet strip (`.sumr`, `.dg-k`), never a row of boxes. A card holds no second box.
- Every list box gets its arrow from `ui.css`, and a search field has one frame.
- "ייבוא מהאתר" carries the number of photos that wait. The banner shows only where the page cannot import by itself.
- Status colours are names too: `--ui-good`, `--ui-wait`, `--ui-red`, each with a light background.
- An empty screen says in its middle what belongs there and has one action.
