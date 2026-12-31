---
name: daily-reel
description: הסוכן היומי "שלומי עושה סדר" - ריל פיקסאר של 40 שניות לקבוצת קורקוס מתוך כתבה אחת ממנוע התוכן, עם שלומי קורקוס כדמות קבועה, קריינות עברית של נמרוד בלבד (ElevenLabs), מוסר השכל, כתוביות, קאבר, כיתוב לרשתות ושמירה בדרייב. להפעיל על "הסוכן היומי", "סרטון יומי", "שלומי עושה סדר", "תכין את הריל של היום", "ריל מכתבה", וכשהמשימה המתוזמנת היומית רצה.
---

# The daily Shlomi reel: "שלומי עושה סדר"

Built for the owner on 2026-12-23. One article from the site becomes one finished 9:16 reel of about 40 seconds. The goal is a
character people follow: the same Shlomi, the same series name, one useful thing each day, one moral. The tools are in
`video/daily-reel/`. Talk to the owner in Hebrew, short.

## What the owner decided (do not reopen)
- Vertical 9:16, about 40 seconds (35 to 45), subtitles, a cover, a caption for every video.
- **The voice is Nimrod, always.** `tts.py` refuses any other voice, by API or in a recording, and `build.py` refuses a job without it. No key or no Nimrod: the reel waits for a recording. Never
  another voice, never another TTS engine.
- Shlomi **acts and shows, he does not talk**: his mouth stays closed, and Nimrod narrates over him. So there is no lip sync and
  none is needed. A clip where he visibly talks is a failed clip.
- Delivery is Google Drive plus a notification. **Nothing is published or scheduled anywhere.** The owner posts it.
- Canva generations for the daily reel are approved (3 a day, one more only to replace a failed clip). Any other paid service is not.
- House rules in `CLAUDE.md` win: no white noise, no whoosh or impact sounds, no held frames, the 12 principles, logo at the end 3 s or more.

## 0. Setup
The agent has a session of its own, "שלומי עושה סדר: הסוכן היומי", and the daily task wakes it. (A task that opens a fresh session gets no Canva
and no Drive: tested on 2026-12-23.) Its checkout is the branch `claude/nifty-bohr-n0byui`, where these tools live; the articles come from main.
1. In the repo: `git pull -q --ff-only origin claude/nifty-bohr-n0byui`, then the day's articles into a folder of their own:
   `rm -rf /tmp/site && mkdir -p /tmp/site && git fetch -q origin main && git archive FETCH_HEAD src/content | tar -x -C /tmp/site`
2. `R=<repo>/video/daily-reel`, `J=/tmp/reel/<date>` (a new job folder every day; nothing of a job goes into git). `bash $R/setup.sh`.
3. Find the Canva and Google Drive tools with ToolSearch by what they do ("create video", "video generation status", "drive create file", "drive
   search files"): in some sessions their names start with an id and not with the connector's name. If one is not there, say which and stop.

## 1. State, in Drive
Main folder "סרטונים לסושיאל" (1m_4jme6LkPMfHNyUyF0SsoNSNwGt_Noy). In it, "שלומי עושה סדר – סרטון יומי" with one subfolder per reel, and
"מצב הסוכן" with one tiny marker file per article: `done__<slug>.txt` or `waiting__<slug>.txt`. **The file names are the state**; list the
folder with `search_files` (`parentId = '<id>'`, all pages) and never read the contents (the connector returns .txt files empty).
Write the done and waiting slugs to `$J/used.txt`, one per line. Folder ids are in "מזהים" below.

If a `waiting__` marker exists, a script is still waiting for Nimrod's recording and there is no key (step 4): do not write another
script. Tell the owner which one is waiting, with the link and its narration in full (step 8.5), and end.

## 2. The article
`node $R/pick.mjs --root /tmp/site --used $J/used.txt > $J/article.json`. It rotates between the five columns and takes the newest article
without a reel. Read all of `body`. If the article has no point a home owner can use in 40 seconds, or it names people or politics, add
its slug to used.txt for this run and pick again.

## 3. The script, `$J/script.txt`
**88 to 95 words** (Nimrod at speed 1.06 reads 88 words in 36.8 s; the end card adds 3.4 s). One sentence per line.
1. **Hook, first 3 seconds, up to 9 words:** a mistake, a surprise or a question the viewer has. No greeting, no company name.
2. **The story:** one concrete situation, told to the viewer in the second person plural.
3. **Value:** two or three things to do or check, each short enough for a graphic.
4. **The turn:** a small smile, something Shlomi can act out.
5. **Moral, last line, up to 9 words:** a sentence people repeat. It also closes the caption.
- Every fact comes from the article: no number, price, date or law that is not in it. Tax and legal topics get the end note
  "המידע כללי ואינו ייעוץ מס" or "ואינו ייעוץ משפטי". Never write "אני שלומי" or put a quote in his mouth: he is a real person.
- Correct, spoken Hebrew, no dashes as punctuation. Numbers in digits. Read it aloud in your head; add niqqud only to a word that could
  be read wrong. Check the last five reels in Drive by title, so the hook and the moral do not repeat.

## 4. The voice
`python3 $R/tts.py --check`
- **exit 0:** `python3 $R/tts.py --text $J/script.txt --out $J/vo`. Then listen by numbers: 34 to 38 s, noise "none".
- **exit 3 (no key):** do not generate any Canva clip. Create the reel's Drive folder with "<title> – תסריט להקלטה.txt" (the script, ready to
  paste into ElevenLabs, voice Nimrod2, stability 50, similarity 75), save `waiting__<slug>.txt`, and finish the turn with the script in
  the message and one request: record it with Nimrod and attach the mp3 here. When the file arrives in this session:
  `bash $R/setup.sh audio && python3 $R/tts.py --text $J/script.txt --out $J/vo --audio <file>` and go on from step 5.
  `tts.py` reads the voice from the ElevenLabs file name and stops on any voice but Nimrod (Eilai, Itamar and others were sent for other videos).
  A file with no voice in its name: ask the owner whose voice it is, and only after they say Nimrod add `--nimrod-confirmed`.
  Say once that saving an ElevenLabs API key in the environment's network secrets (host api.elevenlabs.io, header xi-api-key) makes this
  step automatic. Do not open the credential form: the owner closed it.
The voice should end at 38 to 41 s: if a recording runs long, make vo/ again with `--speed` up to 1.12 (Nimrod's "Warm, Confident" voice needed 1.12).
Then `python3 $R/build.py $J --plan` prints every word with its number and time.

## 5. The pictures: 3 Canva clips of 15 seconds
Read `.claude/skills/animation-12-principles/SKILL.md` first. Fill `canva_request.json` for parts 1, 2 and 3 (4 shots each, about 3.7 s a
shot, in the order of the narration) and send each with `create-video` (add `model_info` as the tool asks). Keep: engine h3max, 9:16,
15 s, 768p, style `3d-render`, both reference images (Shlomi in Pixar MAHdyuwQYww, his real photo MAHdIzhmK3A), his clothes and height. `continuity` holds 600 characters at most.
- **One story in one place**, not an office lecture every day: the office, a building site, an empty plot, a finished villa, a model house on
  the hood of his car. Use the binder in one shot a reel at most; when it shows, he holds it square to the camera and still, so the logo sits on it.
- **Describe the same background in every shot of every part** (what stands behind him, left and right, the light, the ground). In the first reel the
  white villas showed in 3 of 14 shots only, because the other shots did not name them.
- **A building-site story happens on the real site: Henrietta Szold street, west Hod HaSharon** (owner, 2026-12-25). Two real photos as `scene`
  references: the house skeleton MAHesnaoKcg (pale grey concrete and blocks, orange soil, one tall conifer at the right) and the street side
  MAHesvAIsbY (white corrugated fence, cypresses, a white house with a red tiled roof). The house in the back is the company's own project: it is always
  solid and in good order, and what goes wrong in the joke goes wrong on a prop. Name the street on screen in the first shot with the `place` graphic
  (`{"type": "place", "text": "רחוב הנרייטה סאלד", "sub": "הוד השרון", "y": 300}`), never with a sign drawn by Canva.
- **The second character is Moti** (owner, 2026-12-24), whenever the story needs another man (a plasterer, a contractor, a doubter): never an
  anonymous worker. Three references: his Pixar frame MAHemSggcw4 (`presenter_2`), his real photo MAHdPjHRjy8 (`detail`), and the height
  picture of the two together MAHemfnJi1Y (`scene`). Always write: balding, high bare forehead, no hair between the forehead and the black
  kippa, short greying hair at the sides only, short beard, no glasses, plain white shirt, a white hard hat under his left arm, never on his head.
- **The third character is Arie, the lawyer** (owner, 2026-12-31), when the story needs a lawyer: 1.92 m, a little taller than Shlomi. References, all role `detail`: his face as a 3D character
  MAHfSGw3S5c, the same character full-length MAHfSA0GjvY, and a real close-up of his face MAHfR6K0WSc. Always write: SMALL narrow long-oval bald head on a big broad-shouldered body, no bigger than
  Shlomi's head; dark arched eyebrows, small eyes with bags, forehead lines, about 65, no glasses, clean-shaven, charcoal suit, white open shirt. The owner sent back two earlier versions: a young
  generic one and one with a big wide round head (MAHfSJeFPis, MAHfR5Uqz-Y: do not use).
- **Shlomi (1.90 m) is taller than anyone beside him but Arie** (the owner asked for it many times). Words alone gave two men of the same height; the
  height picture plus "the top of Moti's kippa is level with Shlomi's glasses" in `continuity` and in `constraints` fixed it. Both stand upright.
- **Houses are ours and Israeli** (owner, 2026-12-26: a villa with tiles and dormers was sent back). A new house looks like the Henrietta Szold rendering: two storeys, flat roof,
  white plaster, a brown wood-clad middle, pergolas, a small pool (reference MAHe02M4L5E, role `product`). An old building is a housing block of the 1960s-70s as in Magdiel: four storeys on short
  pillars, faded sprayed plaster, solar water heaters, white roller shutters, closed-in balconies, laundry (reference MAHe1Foh0a4, role `product_2`). Send the reference with every part: words alone gave European houses.
- Dials, gauges and phone screens come back with garbled digits, and a needle may move the wrong way: draw a clean dial or screen over them in the edit.
- Counting on fingers and lettering on props come out wrong: show "three" with three objects, and ask for blank props, appliances included.
- Every shot shows what the sentence says, with one readable action: preparation, contact, result, and a face that reacts.
- Poll `get-video-generation-status` after the wait it names, with the newest continuation token. Download the finished clip at once with
  `curl -L` to `$J/clips/part1.mp4` (the links expire).
- "Your Canva AI usage is temporarily paused" is normal after each clip, usually 2 to 10 minutes. Wait until the time it names (a background
  `sleep`), then send the same request again. If it is still paused after 3 hours, save what exists, tell the owner, and stop.
- `python3 $R/build.py $J --clips`, and look at the sheet. A clip fails when the face, hair or glasses are not Shlomi, his mouth talks, letters or
  a logo appear, a hand is broken, or the house is not Israeli. Replace one failed clip a day at most; otherwise cut around it.

## 6. The edit, `$J/job.json` (the format is at the top of `build.py`)
- 10 to 13 shots; a cut on the first word of a sentence or a turn. A shot plays at its own speed: never slowed, stretched or frozen.
- Graphics only for what the ear can miss: a number, a short checklist, wrong and right, and **always one `moral`** on the last sentence.
  They place themselves under his face. Two to four a reel, never two at once.
- `key`: 6 to 10 words that carry the meaning. `end.lines`: two short lines. `cover`: his most expressive face, two lines of up to 14
  letters that raise a question, and a short `sub`. The series name is added by itself.
- `logo`: when the binder faces the camera, its centre, a width of about 40% of the cover and the seconds it holds still.

`$J/caption.txt`: the hook in one line, two or three lines of value, the moral, "הכתבה המלאה 👇" and the article's `url`, then 4 to 6 hashtags
that start with #קבוצתקורקוס #שלומיעושהסדר. End with a question that invites a comment. Check with curl that the link answers 200.

## 7. Build and check
`python3 $R/build.py $J --stills`, look at the sheet, fix, then `python3 $R/build.py $J`. It must print PASS (noise, held frames, logo time,
light file size, voice over music, caption). A STOP line says what to fix; never work around a gate. Then look yourself at
`$J/out/sheet.jpg` and the cover at full size: Hebrew right to left with no wrong letter, nothing over his face, captions on the right words, the
moral readable, the same Shlomi in every shot. Go through section 5.3 of the 12 principles and fix every FAIL.

## 8. Deliver
1. Drive, in the reel's own subfolder "<date> <title>": the **light** mp4 renamed to "<title>.mp4" (`final/<title> – קל.mp4`; the connector refuses
   more than about 7 MB), the cover, the caption .txt and the .srt. Upload with `create_file`: `base64Content` = `sha256:<sha256sum>:<absolute path>`,
   the file's `contentMimeType`, `disableConversionToGoogleType: true` (a caption turned into a Google Doc loses its emojis).
   **One version only (owner, 2026-12-23):** after a correction, upload the new files under the same names, check that they arrived, then move the
   files they replace to the Drive trash (`trash_file`). Never leave a v1 beside a v2, and never trash the old one before the new one is there.
2. `done__<slug>.txt` in "מצב הסוכן", and trash `waiting__<slug>.txt` if there was one.
3. `SendUserFile` with the full-quality mp4 and the cover, status `proactive`, and one `PushNotification` with the reel's title (or, with no key, "התסריט
   של היום מחכה להקלטה של נמרוד").
4. The admin tab "סרטונים לסושיאל" cannot read the private Drive. Add the reel to `VIDEOS` in `src/lib/socialVideos/seed.js` (id = the article's slug;
   title, `drive` = the view link of the light mp4, caption, article, `made`, `dur`) with its cover as `public/social-videos/<id>.webp` (540×960, under
   60 KB) and the same cover at 1080×1920 (webp quality 86, under 160 KB) as `public/social-videos/full/<id>.webp` for the "הורדת קאבר" button, run `node scripts/social-videos-tests.mjs`, commit and push to this branch. **The film itself, for the "תזמון" button (owner, 2026-12-29):** upload the
   full-quality mp4 (copied to `<id>.mp4` first: curl cuts a path at a comma) with `curl -X POST https://api.cloudinary.com/v1_1/hb7875r8/video/upload
   -F upload_preset=kurkoos_site -F folder=kurkoos/social-videos -F "file=@<id>.mp4;type=video/mp4"` and put its `secure_url` in the entry as `file`. A new
   entry without `file` fails the tests. Scheduling and publishing stay with the owner. The caption must
   not begin with the reel's title (the test refuses it). Then put it live the same day (owner, 2026-12-24: "להעלות תמיד"; this covers only the reel's
   entry in `seed.js` and its cover, nothing else): in a worktree on a new branch from `origin/main`, add only that entry and the two cover files, run the
   social-videos tests, `bash scripts/check.sh` and `npm run build` (restore the files the build rewrites), open a PR, check it is clean and holds only
   those files, merge it, and check that `https://www.kurkoos-group.co.il/social-videos/<id>.webp` answers `image/webp`. If any check fails, do not
   merge: say so. The publish dates are read from the networks by the tab itself: never write one by hand.
5. Finish with a message of at most 6 lines in Hebrew: the title, the moral, the Drive folder link, and the caption ready to copy. If
   something was not done or did not pass, say it first.
   **The narration goes into the chat every morning (owner, 2026-12-31: "תשלח לי כל בוקר גם את הקריינות לפה"):** the whole script in a code block of
   its own, one sentence per line, ready to paste into ElevenLabs, with the settings under it (Nimrod2, stability 50, similarity 75). The block does
   not count in the 6 lines. A script that still waits from an earlier day is sent again in full, not only its link.

## מזהים
- "שלומי עושה סדר – סרטון יומי": 19XnnOoY2koMmtYxFMJHgG7KpnoNE6kcr
- "מצב הסוכן": 1n5V5mnV7oEmo8eFzwGF96LF_oXS7hXgl
