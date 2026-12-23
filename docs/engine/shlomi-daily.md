# The daily Shlomi reel

Every night `.github/workflows/daily-shlomi.yml` turns one article of the site into a 40 second vertical reel (1080x1920)
with Shlomi, the animated character, as the hero. The episode waits in the engine, "סרטונים ורילס". **Nothing is published
from the job**: the owner presses "אישור ותזמון", and the engine's normal schedule sends it to Facebook and Instagram.

| Step | Where |
|---|---|
| Choose an article: never one that has an episode; the column that waited longest goes first | `lib.mjs` `chooseArticle` |
| Script: 7 shots, 80 to 94 words, one moral, only facts from the article; a second reading checks the facts | `prompt.md`, `scriptProblems` |
| Voice: Nimrod (ElevenLabs, through fal.ai) with a time for every word | `config.json` `voice` |
| Pictures: one per shot, always from the two reference pictures in `character/`; each is compared with the reference, up to 3 tries | `run.mjs` `picture` |
| Animation: shots where he talks are driven by the exact piece of narration (lip sync); story shots are silent action | `run.mjs` `clip` |
| Edit: captions on the spoken word, cover as frame 0, moral card, quiet bed, noise check, exactly 40 s | `compose.py` |
| Delivery: video and cover on Cloudinary (never Supabase), the episode in `public/engine/shlomi.json` | `run.mjs` |

**Secrets (GitHub, Actions):** `FAL_KEY` (new) and `ANTHROPIC_API_KEY` (exists). Without `FAL_KEY` the job ends at once and costs nothing.
**Cost:** about $5 to $6 an episode at the prices in `config.json` (checked 2026-12-23); `maxCostPerVideo` stops the run before the animation.
fal.ai is prepaid, so the balance there is the real ceiling. Cheaper: `talk` → `fal-ai/kling-video/ai-avatar/v2/standard`.
**Pause:** the AI control center (needs `AI_CONTROL_SECRET` in GitHub), or disable the workflow in GitHub.

Test without a key: `node scripts/shlomi/test.mjs` (rules) and `node scripts/shlomi/run.mjs --mock` (the whole edit on stand-in pictures).
