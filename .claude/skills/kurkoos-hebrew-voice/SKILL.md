---
name: kurkoos-hebrew-voice
description: Spoken Hebrew for Kurkoos Academy and Kurkoos videos. Use before any text to speech in Hebrew (קריינות, דיבור, הקראה, להשמיע שיעור, קול בעברית): it prepares the text so that it is read correctly, picks the engine, and checks the recording before it is delivered.
---

# Hebrew that is read correctly

Hebrew is written without vowels, so a voice guesses. The text is prepared first, and the recording is checked after. Never skip either.

## 1. Prepare the text
- **Correct Hebrew first.** Full sentences, right gender and number, no slang and no English word that has a Hebrew one.
- **Numbers are written in words, in the right gender**: "שלושה פרקים", "שלוש שאלות", "עשרים ואחוז אחד" is wrong and "עשרים ואחד אחוזים" is right. A date, an hour and a percentage too.
- **Abbreviations are written as they are said**: תב"ע is "תָּבָּ"ע", מע"מ is "מַעַ"מ", ממ"ד is "מָמָ"ד", ת"א is "תל אביב".
- **Nikud only on a word that can be read in two ways** (קבלן, פרט, מטען, ספר, חלקה, שמאי, מכר). Full nikud on every word makes some engines read worse. A word that was read wrong once goes into `FIX` in `video/engine/kreel/tts_gemini.py` with its nikud, so that it is right from then on.
- One idea in a sentence, up to about 14 words. A comma is a breath.

## 2. The engine
| | When | Needs |
|---|---|---|
| Gemini (`video/engine/kreel/tts_gemini.py`) | the default: the voice of our films | the network secret that is already saved |
| ElevenLabs (`elevenlabs-text-to-speech`) | when the owner wants their voices: a model that lists Hebrew (v3 or v4), language `he`. The older Multilingual v2 does not read Hebrew | a key, asked for with `request_credential` for `api.elevenlabs.io`, never in the chat |

Do not use Phonikud with Piper here without checking the licence: some of its models are for non commercial use.

## 3. Check before delivery
1. `python3 video/engine/kreel/vo_noise.py check <wav>` says "none".
2. The recording is transcribed back and compared with the text, word by word. A different word is recorded again with nikud.
3. A person who speaks Hebrew listens to the first recording of every voice and approves it. A transcript does not hear a wrong stress.

## 4. In the academy
- A voice starts only when the student presses. It never starts by itself, and there is always the text.
- One recording per text, made once and kept: never a call to an engine for every student.
- Course recordings are course material: the PRIVATE bucket and a short signed address, never this repository and never a public address.
- The narrator is never presented as Shlomi. Shlomi's own voice only with his approval, in his words.
- Check the storage budget first (`storage_usage()`): speech is mono, about 48 kbps, so an hour is about 21 MB.
