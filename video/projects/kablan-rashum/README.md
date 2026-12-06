# קבלן רשום: רילס תלת־ממד (three.js)

סרטון 9:16, כ־48.7 שניות. הקריינות: הקלטת ElevenLabs של המשרד (`vo/vo_src.wav`, לא בגיט), מואצת ל־1.12.

```
pip install faster-whisper   # תמלול עם זמני מילים (ivrit-ai/whisper-large-v3-turbo-ct2) -> words_raw.json -> timing.json
npm i three@0.170.0          # בתיקייה כלשהי; THREE_DIR מצביע על node_modules/three/build
THREE_DIR=... node render.cjs --stills 0,9,20 --outdir out/stills      # פריימים לבדיקה
THREE_DIR=... node render.cjs --from 0 --to 1461 --out out/video.mp4   # כל הפריימים, 30fps
python3 ../../engine/kreel/music.py music.json                         # מוזיקה שקטה, בלי צלילי מעבר
```
המיקס: קריינות ב־atempo 1.12 ו־0.4 ש' השהיה, מוזיקה מונמכת מתחת לקול, ‎-14 LUFS, ובדיקת `vo_noise.py check` על המיקס הסופי.
`scene.js`: כל התפאורות, הדמויות, המצלמה והטקסט. כל זמן נגזר ממילה בקריינות (`timing.json`).
