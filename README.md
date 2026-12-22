# CalApp

A personal calisthenics trainer that runs as a web app on iPhone.

- Pick your training days; each session = warm-up → 3 exercises → optional finisher.
- 10 skill ladders (one-arm push-up, handstand, pistol squat, L-sit, dragon flag, crow → planche, rows, pull-up, muscle-up, front lever).
- Camera form checks (MediaPipe Pose, on-device) count reps, time holds and give spoken cues.
- Hit the top of the target range in 2 sessions in a row with ≥75% form → level up.
- All data is stored on the phone (localStorage); export a backup from Settings.

## Run locally
```
python3 -m http.server 8000
```
Open http://localhost:8000. The camera needs HTTPS on a phone, so use the GitHub Pages URL there.

## Add guide media
Set `media: 'media/<file>.mp4'` (or .jpg/.png) on any step in `js/exercises.js` to show your own clip or picture in its guide.
