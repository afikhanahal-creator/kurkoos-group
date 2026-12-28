---
name: kurkoos-animation-studio
description: The creative and technical authority for every animation, character, filmed story, illustration and moving explanation of Kurkoos Academy (/academy). Holds the cast (Shlomi, Noam, Maya, Baruch, Rachel), the places, the motion values, the production steps and the quality gate. Use it for any request about course animations, characters, lesson films, "אנימציות לקורס", "דמויות", "סרטון לשיעור", "המחשה" or new academy content that moves. For social reels use daily-reel or kurkoos-video-pro.
---

# Kurkoos animation studio

One world, one cast, one way of moving. The student should know in a second that this is Kurkoos Academy.

**The order is fixed: people, then places, then scenes.** A scene with a person who is not approved in `references/character-bible.md` is not made.

## Read before working
1. `references/character-bible.md`: who they are, what never changes, reference pictures, approval status.
2. `references/world.md`: places, light, materials, camera.
3. `references/motion.md`: values, components that already exist, sound.
4. `references/inventory.md`: every animation in the academy, its state and what replaces it.
5. `.claude/skills/animation-12-principles/SKILL.md`: section 5.3 is part of the gate here.

## First question: what does the student understand after it?
Write one sentence. If the sentence is about the look, stop: nothing is made. Then choose the cheapest form that teaches it:

| The idea | Form | Built with |
|---|---|---|
| A quantity, a limit, a cause ("what happens if") | The student changes it and sees the result | React + SVG, like `Plot.jsx`, numbers from a tested function |
| An order of steps | Built step by step, one thing added each time | React + SVG |
| People, a decision, a conflict | A filmed story, five beats, one question in the middle | Canva H3 Max, `templates/film-spec.md` |
| A word | A spot illustration | `film/Spot.jsx` |
| An answer, a success | A face of the cast for a moment | `Face.jsx` |
| Interface | See the values in `references/motion.md` | CSS |

A person who talks next to a board teaches nothing that text does not. Prefer the plot that is built to the man who tells about it.

## Making a filmed story
1. Read the chapter's five lines and its question in the course file. The film shows them, it does not add facts.
2. Choose people from the bible, two or three at most. Choose one place.
3. Fill `templates/film-spec.md`: five beats, about 3 seconds each, one action in a beat, one camera move or none.
4. **Show the owner the beats and get a yes before generating.** It uses the company's Canva limit. One film, then look, then the next.
5. Generate with the reference pictures attached for every person in the shot. Never from words alone.
6. `python3 scripts/film_check.py film.mp4`, then look at the sheet frame by frame against the gate.
7. Crop to 1280x720, H.264, silent, under 3 MB, to our Cloudinary (never to Supabase). Put `scene.video = {src, cuts}` in the course file, cuts in seconds.
8. Watch it inside the lesson, on 390 px and on 1440 px, with less motion, and with the network off (the drawn film must take its place).

## The gate
Any "no" in the first six stops the delivery.
1. Same face, hair, glasses, build and clothes as the reference, in every frame.
2. Right number of people. No doubles, no stranger at the edge.
3. Five fingers, natural grip, no broken joints, nobody passes through a thing.
4. The building work is right: helmet on site, a crane that could stand, reinforcement where it belongs.
5. No lettering, no logo, no document that looks official. Numbers come from the chapter only.
6. The one sentence is understood with the sound off and without the caption.
7. Principles checklist 5.3 passed.
8. Readable at 358 px wide. The important thing is in the middle 80%.
9. No held frames, no flash, no noise, no transition sound.
10. Israeli street, Israeli house, Israeli light.

Write the result honestly: what passed, what was not checked. A still picture is not called an animation.

## Rules
- Shlomi is a real person. Only his approved likeness, only teaching scenes, never a deal or a sentence he did not approve.
- Everyone else is fictional and the academy says so.
- A new person only when no one in the bible can do the job, with the owner's yes, and with a full page in the bible first.
- "Pixar" is a level of quality, not a style to copy. Our own faces, places and light.
- The repository is public: course texts stay in the course file.
- Loops are for faces only, and they stop by themselves.
