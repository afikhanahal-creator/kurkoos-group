# Content engine: duplicating for a brand, and reels from photos

**V265 · duplicating (`public/engine/index.html`, `window.__v265`).** Every "שכפול לאפיק הנחל" goes through `start(ids)`: the picture is rebuilt from its
layers in Afik's colours and logo (`dress`), the wording is fitted by Claude (`adapt`, every answer is checked), and `check(p)` writes the list on the screen.
The 36 flat originals have no layers, so their message goes into one of two plain designs (`OWN`). A draft made from a competitor's ad passes `finish(p)`:
the competitor's name, a phone or link that is not ours, and prices are taken out. A template made from an ad uses our palette only (`palette`).
"Used" marks (V254) are kept per brand: a post that went out for Kurkoos is still free for Afik.

**Afik's font and voice (owner, 2026-12-23).** Everything of Afik is in Rubik, the font of its site: canvas designs through the `font` hook of V178,
layered posts through `rubik()` (each line keeps the width it had), the design editor and the reels. The files are `studio/stack/rubik-*.woff2` (OFL).
A post about building may go out for Afik, written as a brokerage that writes about building and property, never as one that builds: the brief is
`VOICE`, `DOES` refuses "we build", and `p.voice` is 2 (picture and text rewritten) or 1 (text only). Copies from before that are listed by `stale()`,
with one button in the Afik tab. The AH mark is the official logo.

**V262 · reels (`window.__v262`).** Photos + one sentence -> an editable branded reel, made in the browser (720x1280). Numbers that are not in the
owner's sentence are refused. The video goes to Cloudinary only. No transition sounds.

The menu shows the daily screens; everything else is under "כלים מתקדמים" (`G_WORK`, `G_MAT`).

## The Afik HaNahal channel (V266)

- The card at the top of the "אפיק הנחל" tab shows whether Afik's Facebook page and Instagram account are connected. "בדיקת החיבור" asks the `social`
  function (`a: 'check'`) whether the token is alive and holds the publishing permission. It publishes nothing and returns no token.
- One Facebook login serves both companies. `social_accounts.brand` says whose page it is, and a post with `brand: 'afik'` goes to Afik's pages only.
  There is no fallback to Kurkoos. Metricool knows only Kurkoos, so `sendMC` refuses an Afik post.
- The login callback updates only the pages Facebook returned. Before this change it dropped every page that was not ticked, so deploy
  `supabase/functions/social` before Afik logs in.
- Putting posts on the calendar does not publish them. Automatic publishing is a separate button, with a second click to confirm.
- Afik's hours are 10:00, 13:30 and 20:30, separate from the slots of Kurkoos.
