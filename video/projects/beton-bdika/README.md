# בדיקות בטון לפני יציקה: רילס תלת־ממד (three.js)

סרטון 9:16, כ־49.9 שניות. הקריינות: הקלטת ElevenLabs של המשרד (`vo/vo_src.wav`, לא בגיט), בלי האצה, 0.4 ש' השהיה.

```
python3 tr.py vo/vo_src.wav words_raw.json      # faster-whisper, ivrit-ai/whisper-large-v3-turbo-ct2 -> timing.json
THREE_DIR=... node render.cjs --stills 0,9,20 --outdir out/stills
THREE_DIR=... node render.cjs --from 0 --to 1496 --out out/video.mp4
python3 ../../engine/kreel/music.py music.json   # מוזיקה שקטה, בלי צלילי מעבר
```
סצנות: יציקה ו־28 יום, השלד עולה בזמן שהימים רצים וסדק בעמוד, תחנת בדיקות (בטון טרי, שקיעה, קוביות למעבדה),
שלושת הרכבים (מערבל, משאבה, רכב מעבדה) מתחברים לרובוט עם הלוגו על החזה, שלוש השאלות מעל יציקה באתר, סגירה.
המיקס: מוזיקה מונמכת מתחת לקול, ‎-14 LUFS, `vo_noise.py check` על המיקס הסופי חייב להחזיר none.
