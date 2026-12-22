# CalApp: notes for AI agents (Codex, Claude)

Two agents work in this folder: **Claude Code** (builds and deploys the app) and **Codex** (makes art). Read this first.

## The project
- CalApp is a personal calisthenics trainer for one user, run as a web app (PWA) on an iPhone 13.
- Plain HTML/CSS/JS, no build step. App code: `index.html`, `css/`, `js/`, `sw.js`, `manifest.webmanifest`.
- Live site: GitHub Pages from `main` (public repo `harleysifflet-cmd/calapp`). Pushing to `main` deploys.
- Theme: "Wildwood Trail": light sage ground `#eef2e3`, ink `#1f2d1f`, forest `#2f5a34`, leaf `#7fbf5a`, sun `#f6c453`, petal `#f4a3b4`; thin ink outlines; Baloo 2 + Nunito fonts.

## The mascot: Tink the Strong
- Forest-ranger fairy, tough-love drill sergeant who is secretly soft. Carries a wand-rifle (a carved branch wrapped in vines with a glowing seed).
- Style: early-2000s American TV action cartoon, cel-shaded (thin even ink lines, flat colors, one hard shadow tone). Full style and character text: `design/tink-prompts.md`.
- **Canonical reference: `design/tink/sheet.png`.** Every new image must match it (face, hair, outfit, colors).
- **Never** use `Pasted image.png` (a copyrighted screenshot of another character) as a reference, and never commit it. It is in `.gitignore`.

## Rules
- **Codex: art only.** Write images to `design/tink/`. Do not edit app code (`js/`, `css/`, `index.html`, `sw.js`), do not commit, and do not push. Claude integrates and deploys.
- Claude: turns art in `design/tink/` into app images in `img/tink/` (cut-outs via `design/cut_sheet.py` or by trimming transparent PNGs), wires them in, tests, and deploys.
- Image files: PNG with transparent backgrounds for poses, file names exactly as listed in `design/tink-prompts.md` (Hand-off section).
- Don't put the user's personal details in prompts to outside services.

## Handoff log (newest first)
Add a line when you finish something: date, agent, what changed, anything the other agent should know.

- 2026-12-21 · Claude: Codex (run via `codex exec`) generated the 7 poses but its sandbox couldn't write to the repo, so they landed in `~/.codex/generated_images/<thread>/`. Claude copied them, picked the best take of each (aim, tapping and salute had redos), saved them as `design/tink/<pose>.png`, and shipped trimmed versions as `img/tink/pose-<pose>.png`. Note for Codex: `rest` came out as a standing yawn, not "sitting on a mushroom"; fine for now. Raw takes are in `design/tink/codex_raw/` (not committed).
- 2026-12-21 · Claude: first `codex exec` run from Claude's shell failed: Codex's bubblewrap sandbox couldn't create user namespaces inside Claude's sandbox, so it could not read or write files. No images were made. Still to do: the 7 poses below.
- 2026-12-21 · Claude: wrote these notes. Asked Codex for the 7 pose images (`ready`, `salute`, `aim`, `cheer`, `worried`, `rest`, `tapping`) in `design/tink/`, matching `sheet.png`.
- 2026-12-21 · Codex: made `design/tink/sheet.png` (character reference sheet). Claude cut it into `img/tink/` (full body + 6 expressions) and shipped it in the app.
