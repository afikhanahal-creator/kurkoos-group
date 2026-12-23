# Content engine: duplicating for a brand, and reels from photos

**V265 · duplicating (`public/engine/index.html`, `window.__v265`).** Every "שכפול לאפיק הנחל" goes through `start(ids)`: the picture is rebuilt from its
layers in Afik's colours and logo (`dress`), the wording is fitted by Claude (`adapt`, every answer is checked), and `check(p)` writes the list on the screen.
The 36 flat originals have no layers, so their message goes into one of two plain designs (`OWN`). A draft made from a competitor's ad passes `finish(p)`:
the competitor's name, a phone or link that is not ours, and prices are taken out. A template made from an ad uses our palette only (`palette`).
"Used" marks (V254) are kept per brand: a post that went out for Kurkoos is still free for Afik.

**V262 · reels (`window.__v262`).** Photos + one sentence -> an editable branded reel, made in the browser (720x1280). Numbers that are not in the
owner's sentence are refused. The video goes to Cloudinary only. No transition sounds.

The menu shows the daily screens; everything else is under "כלים מתקדמים" (`G_WORK`, `G_MAT`).
