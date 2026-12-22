import { TRACKS, getTrack, findStep, demoLink } from './exercises.js';
import { CHECKS, BONES } from './checks.js';
import { Tracker, voice, loadLandmarker } from './tracker.js';
import * as P from './planner.js';
import * as tink from './tink.js';

let S = P.load();
const ui = { view: S.active ? 'session' : 'home', track: null, modal: null };
const $ = sel => document.querySelector(sel);
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DOT_COLORS = ['#a6dd7e', '#f6c453', '#f4a3b4'];

const ICONS = {
  home: 'M4 20 Q8 14 12 16 Q16 18 20 10 M18 4 L20 10 L14 10',
  library: 'M12 21 V11 M12 14 L7 10 M12 12 L17 8 M12 3 A6 6 0 0 1 18 9 A6 6 0 0 1 6 9 A6 6 0 0 1 12 3 Z',
  history: 'M5 4 H19 V20 H5 Z M9 4 V20 M12 9 H16 M12 13 H16',
  settings: 'M12 15 A3 3 0 1 0 12 9 A3 3 0 1 0 12 15 Z M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M5 5 L7 7 M17 17 L19 19 M5 19 L7 17 M17 7 L19 5',
  camera: 'M4 8 h3 l2 -3 h6 l2 3 h3 v11 h-16 Z M12 16.5 A3.5 3.5 0 1 0 12 9.5 A3.5 3.5 0 1 0 12 16.5 Z',
  timer: 'M12 21 A8 8 0 1 0 12 5 A8 8 0 1 0 12 21 Z M12 9 V13 L15 15 M10 2 H14',
  pencil: 'M4 20 L5 15 L16 4 L20 8 L9 19 Z M14 6 L18 10',
  flip: 'M4 12 A8 8 0 0 1 18 7 M20 12 A8 8 0 0 1 6 17 M18 3 V7 H14 M6 21 V17 H10',
  play: 'M7 4 L19 12 L7 20 Z',
};
const icon = (n, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;

function persist() { P.save(S); }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function targetText(step) {
  const side = step.perSide ? ' each side' : '';
  return step.type === 'reps'
    ? `${step.sets} × ${step.reps[0]}–${step.reps[1]} reps${side}`
    : `${step.sets} × ${step.hold[0]}–${step.hold[1]} sec${side}`;
}
function unit(step) { return step.type === 'reps' ? 'reps' : 'sec'; }
function fmtDate(ts) { return new Date(ts).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }

// Tink handles the rep counter's cues while a camera set is open
voice.onCue = key => tink.cue(key, { where: cam ? 'cam' : 'float' });
voice.onEvent = name => tink.say(name, { where: cam ? 'cam' : 'float', ms: 2500 });

// ---------- Rendering ----------
function render() {
  voice.enabled = S.settings?.voice ?? true;
  voice.voiceName = S.settings?.voiceName || null;
  const app = $('#app');
  if (!S.settings) { app.innerHTML = viewOnboard(); return; }
  let body = '';
  if (ui.view === 'session' && S.active) body = viewSession();
  else if (ui.view === 'library') body = ui.track ? viewTrack(getTrack(ui.track)) : viewLibrary();
  else if (ui.view === 'history') body = viewHistory();
  else if (ui.view === 'settings') body = viewSettings();
  else { ui.view = 'home'; body = viewHome(); }
  const tabs = [['home', 'Trail'], ['library', 'Skills'], ['history', 'Journal'], ['settings', 'Settings']];
  const inSession = ui.view === 'session';
  app.innerHTML = `<main class="view ${ui.view === 'home' ? 'home' : ''}">${body}</main>` + (inSession ? '' :
    `<nav class="tabs">${tabs.map(([v, l]) => `<button data-act="tab" data-v="${v}" class="${ui.view === v ? 'on' : ''}" aria-label="${l}">${icon(v, 24)}${l}</button>`).join('')}</nav>`);
  $('#modal').innerHTML = ui.modal ? `<div class="modal-bg" data-act="closeModal"></div><div class="modal">${ui.modal}</div>` : '';
}

function viewOnboard() {
  ui.draft = ui.draft || P.defaultSettings();
  const d = ui.draft;
  return `<main class="view onboard">
    <div class="onboard-hero"><img src="${tink.POSE.salute}" alt="Tink the Strong"><div class="bubble"><b>Tink the Strong</b>Fresh recruit, huh? I'm Tink. Pick your days, and I'll pick your drills, watch your form, and tell you when you've earned the next level.</div></div>
    <h3>Which days will you train?</h3>
    ${dayPicker(d.days, 'draftDay')}
    <h3>Equipment</h3>
    ${toggle('Indian club', d.hasClub, 'draftToggle', 'hasClub')}
    ${toggle('Pull-up bar', d.hasBar, 'draftToggle', 'hasBar')}
    <p class="muted small">Starting levels: diamond push-ups, Bulgarian split squats, hollow holds. You can change any level in Skills.</p>
    <button class="btn primary big" data-act="finishOnboard">Report for duty</button>
  </main>`;
}

function dayPicker(days, act) {
  return `<div class="days">${DAYS.map((l, i) => `<button class="day ${days.includes(i) ? 'on' : ''}" data-act="${act}" data-i="${i}" aria-label="${DAY_NAMES[i]}">${l}</button>`).join('')}</div>`;
}
function toggle(label, on, act, key, sub = '') {
  return `<button class="toggle ${on ? 'on' : ''}" data-act="${act}" data-k="${key}"><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><i></i></button>`;
}

// The grove tree grows a little with every finished workout; a blossom every 15.
function treeSvg(n) {
  const sc = Math.min(1, 0.5 + n * 0.035);
  const blossoms = Math.min(6, Math.floor(n / 15));
  const spots = [[88, 30], [40, 36], [70, 10], [100, 58], [30, 56], [60, 46]];
  return `<svg width="130" height="120" viewBox="0 0 130 120" role="img" aria-label="Your grove tree, ${n} leaves">
    <g transform="translate(62 120) scale(${sc.toFixed(3)}) translate(-62 -120)">
      <path d="M60 120 L62 70 L48 52 M63 78 L82 56 M62 90 L70 82" fill="none" stroke="#1f2d1f" stroke-width="9" stroke-linecap="round"/>
      <path d="M60 120 L62 70 L48 52 M63 78 L82 56 M62 90 L70 82" fill="none" stroke="#7a5130" stroke-width="5" stroke-linecap="round"/>
      <g stroke="#1f2d1f" stroke-width="2"><circle cx="46" cy="44" r="22" fill="#4f8f3e"/><circle cx="80" cy="42" r="24" fill="#5ea24a"/><circle cx="62" cy="24" r="20" fill="#6fb355"/><circle cx="94" cy="60" r="12" fill="#4f8f3e"/></g>
      <path d="M70 14 Q78 16 80 24 M52 32 Q56 30 60 32" fill="none" stroke="#a6dd7e" stroke-width="2" stroke-linecap="round"/>
      ${spots.slice(0, blossoms).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#f4a3b4" stroke="#1f2d1f" stroke-width="1.5"/>`).join('')}
    </g></svg>`;
}

function weekRow() {
  const now = new Date();
  const monday = new Date(now); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const doneDays = new Set(S.history.filter(h => h.started >= monday.getTime()).map(h => new Date(h.started).getDay()));
  const order = [1, 2, 3, 4, 5, 6, 0].filter(d => S.settings.days.includes(d) || doneDays.has(d));
  const sprout = 'M14 24 V14 M14 16 Q6 16 6 8 Q14 8 14 16 M14 14 Q22 14 22 6 Q14 6 14 14';
  const seed = 'M14 24 Q9 24 9 20 Q9 16 14 15 Q19 16 19 20 Q19 24 14 24 Z';
  return order.map(d => {
    const done = doneDays.has(d);
    return `<div class="sprout ${d === now.getDay() ? 'today' : ''}"><svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><path d="M4 24 H24" stroke="#7a5130" stroke-width="3" stroke-linecap="round"/><path d="${done ? sprout : seed}" fill="${done ? '#7fbf5a' : '#b07a3c'}" stroke="#1f2d1f" stroke-width="1.8" stroke-linejoin="round"/></svg><span>${DAY_NAMES[d].slice(0, 3).toUpperCase()}</span></div>`;
  }).join('');
}

function viewHome() {
  const today = new Date();
  const training = P.isTrainingDay(S, today);
  const done = P.doneToday(S);
  const plan = S.active || P.planSession(S);
  const next = P.nextTrainingDay(S, today);
  const greetKey = `${training}${done}${!!S.active}`;
  if (!ui.greet || ui.greetKey !== greetKey) { ui.greet = tink.greeting(S, { training, done, active: !!S.active }); ui.greetKey = greetKey; }
  const [line, mood] = ui.greet;
  const scenePose = tink.POSE[tink.POSE_FOR[mood]] || tink.POSE.ready;
  const n = S.history.length;
  const nextBloom = (Math.floor(n / 15) + 1) * 15;
  let title = "Today's trail";
  if (S.active) title = 'Trail in progress';
  else if (done) title = 'Done for today';
  else if (!training) title = `Rest day · next: ${next ? DAY_NAMES[next.getDay()] : '—'}`;
  return `
    <section class="scene">
      <svg class="scene-bg" viewBox="0 0 390 290" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <rect width="390" height="290" fill="#cfe6ea"/>
        <circle cx="336" cy="74" r="28" fill="#f6c453" stroke="#1f2d1f" stroke-width="2"/>
        <path d="M240 120 Q246 104 262 108 Q270 96 284 104 Q300 102 300 116 Q300 124 290 124 L248 124 Q238 124 240 120 Z" fill="#fff" stroke="#1f2d1f" stroke-width="2"/>
        <path d="M0 206 Q70 160 150 196 Q230 150 320 190 Q360 176 390 186 V290 H0 Z" fill="#a9c98f" stroke="#1f2d1f" stroke-width="2"/>
        <path d="M0 250 Q110 214 210 236 Q300 216 390 232 V290 H0 Z" fill="#6fa152" stroke="#1f2d1f" stroke-width="2"/>
        <path d="M210 236 Q300 216 390 232 V290 H260 Z" fill="#5a8a43"/>
      </svg>
      <div class="tree sway">${treeSvg(n)}</div>
      <img class="scene-tink" src="${scenePose}" alt="Tink the Strong">
      <div class="bubble scene-bubble"><b>Tink the Strong</b>${esc(line)}</div>
      <div class="chip leaves"><svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14 Q2 2 14 2 Q14 14 2 14 Z" fill="#7fbf5a" stroke="#1f2d1f" stroke-width="1.5"/></svg>${n} ${n === 1 ? 'leaf' : 'leaves'} · blossom at ${nextBloom}</div>
    </section>
    <section class="card trail">
      <div class="row"><h2>${title}</h2><span class="muted small">~30 min</span></div>
      <div class="muted small">Warm-up: ${S.settings.hasClub ? 'Indian club drills' : 'mobility'} · 5 min</div>
      <div class="stops">
        ${plan.exercises.map((e, i) => {
          const { track, step, index } = findStep(e.stepId);
          return `<div class="stop"><div class="dot" style="background:${DOT_COLORS[i % 3]}">${i + 1}</div><div class="grow"><b>${step.name}</b><small>${track.name} ${index + 1}/${track.steps.length} · ${targetText(step)}</small></div>${step.check ? `<span class="cam-ico" aria-label="Camera form check">${icon('camera', 22)}</span>` : ''}</div>`;
        }).join('')}
      </div>
      ${plan.finisher ? `<div class="muted small">Finisher: ${plan.finisher.name}</div>` : ''}
    </section>
    <button class="btn primary big" data-act="start">${S.active ? 'Back to the trail' : (done || !training ? 'Train anyway' : 'Hit the trail')}</button>
    ${S.active ? '<button class="btn ghost" data-act="abandon">Discard this workout</button>' : ''}
    <div class="row week"><span class="muted small"><b>This week</b> · ${P.sessionsThisWeek(S)}/${S.settings.days.length}</span><div class="sprouts">${weekRow()}</div></div>`;
}

function viewSession() {
  const a = S.active;
  const n = a.exercises.length;
  const dots = `<div class="dots">${['warmup', ...a.exercises.map((_, i) => 'ex' + i), ...(a.finisher ? ['finisher'] : [])].map(ph =>
    `<span class="${ph === a.phase ? 'on' : ''}"></span>`).join('')}</div>`;
  const top = `<div class="session-top"><button class="link" data-act="pause">✕ Pause</button>${dots}<span></span></div>`;

  if (a.phase === 'warmup') {
    return top + `<div class="coach"><img src="${tink.IMG.determined}" alt=""><div class="bubble">Warm up those joints, cadet. Tap each one as you go.</div></div>
      <h2 class="ex-title">Warm-up</h2>
      <div class="card">${a.warmup.map((w, i) => `<button class="check-row ${a.warmDone?.[i] ? 'on' : ''}" data-act="warm" data-i="${i}"><i></i><span><b>${w.name}</b><small>${w.detail}</small></span></button>`).join('')}</div>
      ${S.settings.hasClub ? '<p class="muted small">Use the lightest club setting for warm-ups. 20 lb is a lot for swings, so build up slowly.</p>' : ''}
      <button class="btn primary big" data-act="phase" data-p="ex0">Start drills</button>`;
  }
  if (a.phase === 'finisher') {
    return top + `<div class="coach"><img src="${tink.IMG.shout}" alt=""><div class="bubble">Last push! Empty the tank.</div></div>
      <h2 class="ex-title">Finisher</h2><div class="card"><h3 class="card-h">${a.finisher.name}</h3><p>${a.finisher.detail}</p></div>
      <button class="btn secondary" data-act="stopwatch">${icon('timer')} Open timer</button>
      <button class="btn primary big" data-act="finish" data-f="1">Done, finish workout</button>
      <button class="btn ghost" data-act="finish">Skip finisher</button>`;
  }
  const i = +a.phase.slice(2);
  const ex = a.exercises[i];
  const { track, step, index } = findStep(ex.stepId);
  const check = step.check && CHECKS[step.check];
  const allDone = ex.sets.length >= step.sets;
  const nextPhase = i < n - 1 ? 'ex' + (i + 1) : (a.finisher ? 'finisher' : 'end');
  return top + `
    <div class="muted small">Drill ${i + 1} of ${n} · ${track.name} · step ${index + 1}/${track.steps.length}</div>
    <h2 class="ex-title">${step.name}</h2>
    <div class="target">${targetText(step)}</div>
    <details class="card guide" ${ex.sets.length ? '' : 'open'}>
      <summary>How to do it</summary>
      ${guideHtml(step)}
    </details>
    <div class="sets">
      ${Array.from({ length: Math.max(step.sets, ex.sets.length) }, (_, k) => {
        const s = ex.sets[k];
        return `<div class="set ${s ? 'done' : ''}"><span>Set ${k + 1}</span>${s ? `<b>${s.value} ${unit(step)}</b>${s.verified ? `<span class="score ${scoreClass(s.score)}">form ${s.score}%</span>` : '<span class="muted small">logged</span>'}` : '<span class="muted">—</span>'}</div>`;
      }).join('')}
    </div>
    ${allDone ? `<div class="coach small-coach"><img src="${tink.IMG.cheer}" alt=""><div class="bubble">All sets done! On to the next drill.</div></div>` : ''}
    ${check ? `<button class="btn primary big" data-act="camera" data-i="${i}">${icon('camera')} ${allDone ? 'Extra set' : `Set ${ex.sets.length + 1}`} with Tink watching</button>` : ''}
    <button class="btn ${check ? 'secondary' : 'primary big'}" data-act="${step.type === 'hold' ? 'timer' : 'manual'}" data-i="${i}">${icon(step.type === 'hold' ? 'timer' : 'pencil')} ${step.type === 'hold' ? 'Timed set' : 'Log reps'}${check ? ' (no camera)' : ''}</button>
    <button class="btn ${allDone ? 'primary' : 'ghost'}" data-act="phase" data-p="${nextPhase}">${nextPhase === 'end' ? 'Finish workout' : 'Next drill →'}</button>
    <div class="adjust">
      ${index > 0 ? `<button class="link" data-act="shift" data-i="${i}" data-d="-1">Too hard? Easier version</button>` : '<span></span>'}
      ${index < track.steps.length - 1 ? `<button class="link" data-act="shift" data-i="${i}" data-d="1">Too easy? Harder version</button>` : ''}
    </div>`;
}

function guideHtml(step) {
  const check = step.check && CHECKS[step.check];
  return `${step.media ? (/\.(mp4|webm|mov)$/i.test(step.media) ? `<video src="${step.media}" autoplay loop muted playsinline class="media"></video>` : `<img src="${step.media}" class="media" alt="">`) : ''}
    <ol>${step.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>
    <div class="cues">${step.cues.map(c => `<span>${esc(c)}</span>`).join('')}</div>
    ${check ? `<p class="small"><b>Camera setup:</b> ${check.tip}</p>` : ''}
    <a class="demo" href="${demoLink(step)}" target="_blank" rel="noopener">${icon('play', 16)} Watch demo videos</a>`;
}
function scoreClass(s) { return s >= 85 ? 'good' : s >= 70 ? 'ok' : 'bad'; }

function viewLibrary() {
  return `<h1>Skills</h1><p class="muted">Each skill is a trail. Hit the top of the target in 2 sessions in a row, with good form, to climb.</p>
    ${TRACKS.map(t => {
      const lvl = S.levels[t.id] ?? 0;
      const unlocked = P.trackUnlocked(S, t);
      const why = !unlocked ? (t.equip === 'bar' && !S.settings.hasBar ? 'Needs a pull-up bar' : S.settings.disabled.includes(t.id) ? 'Turned off' : `Unlocks at ${findStep(t.requires.step).step.name}`) : '';
      return `<button class="card track ${unlocked ? '' : 'locked'}" data-act="openTrack" data-t="${t.id}">
        <div class="row"><b>${t.name}</b><span class="muted small">${lvl + 1}/${t.steps.length}</span></div>
        <div class="bar"><i style="width:${((lvl + 1) / t.steps.length) * 100}%"></i></div>
        <div class="small muted">${unlocked ? 'Now: ' + t.steps[lvl].name : 'Locked · ' + why}</div>
      </button>`;
    }).join('')}`;
}

function viewTrack(t) {
  const lvl = S.levels[t.id] ?? 0;
  return `<button class="link" data-act="back">← Skills</button><h1>${t.name}</h1><p class="muted">${t.blurb}</p>
    <div class="ladder">${t.steps.map((s, i) => `<button class="rung ${i < lvl ? 'past' : i === lvl ? 'now' : ''}" data-act="openStep" data-s="${s.id}">
      <span class="n">${i < lvl ? '✓' : i + 1}</span><span><b>${s.name}</b><small>${targetText(s)}${s.check ? ' · camera check' : ''}</small></span></button>`).join('')}</div>`;
}

function stepModal(stepId) {
  const { track, step, index } = findStep(stepId);
  const cur = (S.levels[track.id] ?? 0) === index;
  return `<h2>${step.name}</h2><div class="target">${targetText(step)}</div>${guideHtml(step)}
    ${cur ? '<div class="banner good">This is your current level</div>' : `<button class="btn secondary" data-act="setLevel" data-t="${track.id}" data-i="${index}">Make this my current level</button>`}
    <button class="btn ghost" data-act="closeModal">Close</button>`;
}

function viewHistory() {
  if (!S.history.length) return `<h1>Journal</h1><div class="coach pose"><img src="${tink.POSE.ready}" alt=""><div class="bubble">Empty journal, cadet. Your first entry is waiting on the Trail tab.</div></div>`;
  return `<h1>Journal</h1><p class="muted">${S.history.length} workouts · ${S.history.length} leaves on your tree</p>` + S.history.slice().reverse().map(h => `
    <div class="card"><div class="row"><b>${fmtDate(h.started)}</b><span class="muted small">${Math.round((h.ended - h.started) / 60000)} min</span></div>
    ${h.exercises.map(e => {
      const f = findStep(e.stepId); if (!f) return '';
      const sc = e.sets.filter(s => s.verified);
      const avg = sc.length ? Math.round(sc.reduce((a, s) => a + s.score, 0) / sc.length) : null;
      return `<div class="small hist-row"><span>${f.step.name}</span><span>${e.sets.map(s => s.value).join(' · ') || 'skipped'} ${e.sets.length ? unit(f.step) : ''}${avg != null ? ` <span class="score ${scoreClass(avg)}">${avg}%</span>` : ''}</span></div>`;
    }).join('')}
    ${h.msgs?.filter(m => m.kind === 'up').map(m => `<div class="small good-text">▲ ${esc(m.text)}</div>`).join('') || ''}</div>`).join('');
}

function viewSettings() {
  const s = S.settings;
  const vs = voice.voices();
  return `<h1>Settings</h1>
    <h3>Training days</h3>${dayPicker(s.days, 'setDay')}
    <h3>Equipment</h3>
    ${toggle('Indian club', s.hasClub, 'setToggle', 'hasClub', 'Club warm-ups and finishers')}
    ${toggle('Pull-up bar', s.hasBar, 'setToggle', 'hasBar', 'Unlocks pull-ups, muscle-ups and front lever')}
    <h3>Tink</h3>
    ${toggle("Tink's voice", s.voice, 'setToggle', 'voice', 'Rep counts and form cues out loud')}
    <div class="row setting"><label for="voicePick">Voice</label><select id="voicePick" data-act="voicePick"><option value="">Best available</option>${vs.map(v => `<option ${v.name === s.voiceName ? 'selected' : ''} value="${esc(v.name)}">${esc(v.name)}</option>`).join('')}</select></div>
    <button class="btn secondary" data-act="testVoice">Test Tink's voice</button>
    <p class="muted small">Tip: for a nicer voice, download an "Enhanced" or "Premium" English voice in iPhone Settings → Accessibility → Spoken Content → Voices, then pick it here.</p>
    <h3>Coaching</h3>
    ${toggle('Camera-verified level ups', s.requireCamera, 'setToggle', 'requireCamera', `For camera exercises, sets only count toward leveling up with the camera and ≥${s.minScore}% form`)}
    ${toggle('Finisher', s.finisher, 'setToggle', 'finisher', 'Short conditioning blast at the end')}
    <div class="row setting"><label for="restPick">Rest between sets</label><select id="restPick" data-act="rest">${[45, 60, 90, 120, 180].map(r => `<option ${r === s.rest ? 'selected' : ''} value="${r}">${r} sec</option>`).join('')}</select></div>
    <h3>Skills in rotation</h3>
    ${TRACKS.map(t => toggle(t.name, !s.disabled.includes(t.id), 'trackToggle', t.id)).join('')}
    <h3>Your data</h3>
    <p class="muted small">Everything is saved only on this phone. Export a backup now and then.</p>
    <button class="btn secondary" data-act="export">Export backup</button>
    <label class="btn secondary">Import backup<input type="file" accept="application/json" id="importFile" hidden></label>
    <button class="btn ghost danger" data-act="reset">Reset everything</button>
    <p class="muted small center">CalApp v2 · Wildwood Trail</p>`;
}
if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', () => { if (ui.view === 'settings') render(); });

// ---------- Overlays: camera, timer, rest ----------
let cam = null;
let wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { /* ignore */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.active) keepAwake(); });

function overlay(html) { const o = $('#overlay'); o.innerHTML = html; o.hidden = !html; if (!html) tink.hide(); }

async function openCamera(i) {
  const ex = S.active.exercises[i];
  const { step } = findStep(ex.stepId);
  const check = CHECKS[step.check];
  const target = step.type === 'reps' ? step.reps[1] : step.hold[1];
  overlay(`<div class="cam">
    <video playsinline muted autoplay></video><canvas></canvas>
    <div class="cam-hud">
      <div class="wreath"><b id="camNum">0</b><small>of ${step.type === 'reps' ? `${step.reps[0]}–${step.reps[1]}` : `${step.hold[0]}–${step.hold[1]}s`}</small><span class="plus" id="camPlus" hidden>+1</span></div>
      <div class="hud-info"><b>${step.name}</b><small>Set ${ex.sets.length + 1} of ${step.sets}${step.perSide ? ' · each side' : ''}</small>
        <div class="row small"><span>Form</span><span id="camScore">—</span></div><div class="meter"><i id="camMeter" style="width:0%"></i></div></div>
    </div>
    <div class="cam-msg" id="camMsg">Starting camera…</div>
    <div class="cam-bottom"><button class="btn" data-act="camCancel">Cancel</button><button class="btn icon-btn" data-act="camFlip" aria-label="Flip camera">${icon('flip')}</button><button class="btn primary" data-act="camDone">Finish set</button></div>
  </div>`);
  const c = cam = { i, step, check, tracker: new Tracker(step.check, { target }), running: true, lastReps: 0 };
  keepAwake();
  const msg = $('#camMsg');
  try {
    await startStream(c);
    if (!c.running) return stopStream(c);
    msg.textContent = 'Loading form checker… (the first time takes a few seconds)';
    c.landmarker = await loadLandmarker();
  } catch (e) {
    console.error(e);
    if (c.running) msg.innerHTML = `Couldn't start: ${esc(e.message || e)}<br><small>Check camera permission (Settings → Safari → Camera) and your internet connection for the first load. You can log the set manually instead.</small>`;
    return;
  }
  if (!c.running) return;
  tink.show(['Get in position, cadet.', "Places! I'm watching."][Math.floor(Math.random() * 2)], 'pose-aim', { where: 'cam', ms: 5200 });
  for (let n = 5; n > 0; n--) {
    if (!c.running) return;
    msg.innerHTML = `<b class="count">${n}</b><br><small>${check.tip}</small>`;
    await sleep(1000);
  }
  if (!c.running) return;
  msg.textContent = '';
  c.lastVideoTime = -1;
  loop();
}

async function startStream(c) {
  stopStream(c);
  const video = $('.cam video');
  const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: ui.facing || 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  c.stream = s;
  if (!c.running) return stopStream(c);
  video.srcObject = s;
  const mirror = (ui.facing || 'user') === 'user';
  video.classList.toggle('mirror', mirror);
  $('.cam canvas').classList.toggle('mirror', mirror);
  await video.play();
}
function stopStream(c) { c?.stream?.getTracks().forEach(t => t.stop()); if (c) c.stream = null; }

function loop() {
  if (!cam || !cam.running || !cam.landmarker) return;
  const video = $('.cam video'), canvas = $('.cam canvas');
  if (!video || !canvas) return;
  if (video.readyState >= 2 && video.currentTime !== cam.lastVideoTime) {
    cam.lastVideoTime = video.currentTime;
    const now = performance.now();
    let lm = null;
    try { lm = cam.landmarker.detectForVideo(video, now).landmarks?.[0] || null; } catch (e) { console.warn(e); }
    const w = video.videoWidth, h = video.videoHeight;
    const tr = cam.tracker;
    const st = tr.update(lm, w / h, now);
    draw(canvas, w, h, lm, st.ok);
    $('#camNum').textContent = tr.value + (cam.step.type === 'hold' ? 's' : '');
    const sc = tr.score;
    if (tr.value > 0) { $('#camScore').textContent = sc + '%'; $('#camMeter').style.width = sc + '%'; }
    if (cam.step.type === 'reps' && tr.reps > cam.lastReps) {
      cam.lastReps = tr.reps;
      const p = $('#camPlus'); p.hidden = false; p.classList.remove('pop'); void p.offsetWidth; p.classList.add('pop');
    }
    $('#camMsg').textContent = st.cue === 'not_visible' ? "Can't see you" : (tr.state === 'waiting' ? 'Get into the start position' : '');
    if (tr.done || (tr.reps > 0 && now - tr.lastRepAt > 12000)) { finishCamSet(); return; }
  }
  requestAnimationFrame(loop);
}

function draw(canvas, w, h, lm, ok) {
  if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  if (!lm) return;
  ctx.lineWidth = Math.max(4, w / 110);
  ctx.lineCap = 'round';
  for (const [a, b] of BONES) {
    if ((lm[a].visibility ?? 1) < 0.4 || (lm[b].visibility ?? 1) < 0.4) continue;
    ctx.strokeStyle = '#1f2d1f'; ctx.lineWidth = Math.max(7, w / 70);
    ctx.beginPath(); ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h); ctx.stroke();
    ctx.strokeStyle = ok ? '#8fd06a' : '#f2b33d'; ctx.lineWidth = Math.max(4, w / 110);
    ctx.beginPath(); ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h); ctx.stroke();
  }
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    if ((lm[i].visibility ?? 1) < 0.4) continue;
    ctx.fillStyle = '#1f2d1f'; ctx.beginPath(); ctx.arc(lm[i].x * w, lm[i].y * h, ctx.lineWidth * 1.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#fbfcf6'; ctx.beginPath(); ctx.arc(lm[i].x * w, lm[i].y * h, ctx.lineWidth * 0.9, 0, 7); ctx.fill();
  }
}

function stopCam() { if (!cam) return; cam.running = false; stopStream(cam); }

function finishCamSet() {
  if (!cam) return;
  const { i, tracker, step } = cam;
  stopCam();
  const value = tracker.value, score = tracker.score;
  cam = null;
  if (value === 0) { overlay(''); tink.say('noReps'); return; }
  const line = tink.setDoneLine(value, step.type === 'reps' ? 'reps' : 'seconds', score);
  logSet(i, { value, score, verified: true, partials: tracker.partials }, line);
}

function logSet(i, set, line) {
  const ex = S.active.exercises[i];
  ex.sets.push({ ...set, at: Date.now() });
  persist();
  overlay('');
  render();
  const { step } = findStep(ex.stepId);
  if (ex.sets.length < step.sets) startRest(i, line);
  else if (line) tink.show(line[0] + ' All sets done!', 'cheer', { ms: 5000 });
  else voice.say('All sets done! On to the next drill.', { key: 'alldone', gap: 0 });
}

let restTimer = null;
function startRest(i, line) {
  let left = S.settings.rest;
  const ex = S.active.exercises[i];
  const { step } = findStep(ex.stepId);
  const last = ex.sets[ex.sets.length - 1];
  const tick = () => {
    if (left <= 0) { stopRest(); tink.say('restOver'); return; }
    if (left === 10) voice.say('10 seconds', { key: 'rest10', gap: 0 });
    const el = $('#restNum'); if (el) el.textContent = left;
    left--;
  };
  const restLine = ['Rest. Breathe. Don\'t get comfy.', "Catch your breath. I'll wait. Barely.", 'Shake it out. Sip some water.'][ex.sets.length % 3];
  overlay(`<div class="rest">
    <div class="rest-tink pose"><img src="${tink.POSE.rest}" alt=""><div class="bubble">${esc(line ? line[0] : restLine)}</div></div>
    <div class="muted">Rest</div><div class="big-num" id="restNum">${left}</div>
    <div>Set ${ex.sets.length}: <b>${last.value} ${unit(step)}</b>${last.verified ? ` · form <span class="score ${scoreClass(last.score)}">${last.score}%</span>` : ''}</div>
    ${last.verified && last.partials ? `<div class="small muted">${last.partials} partial rep${last.partials > 1 ? 's' : ''} didn't count. Full range, cadet!</div>` : ''}
    <div class="muted small">Next: set ${ex.sets.length + 1} of ${step.sets}</div>
    <div class="row gap"><button class="btn secondary" data-act="restAdd">+30s</button><button class="btn primary" data-act="restSkip">Skip rest</button></div></div>`);
  if (line) voice.say(line[0], { key: 'setdone', gap: 0, interrupt: true });
  clearInterval(restTimer);
  tick();
  restTimer = setInterval(tick, 1000);
  ui.restAdd = () => { left += 30; };
}
function stopRest() { clearInterval(restTimer); restTimer = null; overlay(''); }

let swTimer = null;
function openStopwatch(i) {
  const step = i != null ? findStep(S.active.exercises[i].stepId).step : null;
  let t0 = 0, running = false, elapsed = 0;
  const target = step ? step.hold[1] : 0;
  overlay(`<div class="rest"><div class="rest-tink"><img src="${tink.IMG.determined}" alt=""><div class="bubble">${step ? "Hold it as long as you can. I'm counting." : 'Timer ready, cadet.'}</div></div>
    <div class="muted">${step ? step.name : 'Timer'}</div><div class="big-num" id="swNum">0</div>
    ${step ? `<div class="small muted">target ${step.hold[0]}–${step.hold[1]} sec</div>` : ''}
    <div class="row gap"><button class="btn secondary" data-act="swCancel">Cancel</button><button class="btn primary" id="swBtn" data-act="swToggle">Start</button></div></div>`);
  const said = {};
  ui.sw = {
    toggle() {
      if (!running) {
        running = true; t0 = performance.now() - elapsed * 1000; $('#swBtn').textContent = step ? 'Stop & log' : 'Stop';
        tink.say('go', { ms: 1500 });
        swTimer = setInterval(() => {
          elapsed = Math.floor((performance.now() - t0) / 1000);
          $('#swNum').textContent = elapsed;
          if (elapsed > 0 && elapsed % 10 === 0 && !said[elapsed]) { said[elapsed] = 1; voice.say(String(elapsed), { key: 'sw' + elapsed, gap: 0 }); }
          if (target && elapsed === target && !said.t) { said.t = 1; tink.say('holdTarget'); }
        }, 200);
      } else {
        clearInterval(swTimer); running = false;
        if (step) logSet(i, { value: elapsed, score: null, verified: false });
        else $('#swBtn').textContent = 'Start';
      }
    },
    cancel() { clearInterval(swTimer); overlay(''); },
  };
}

function manualModal(i) {
  const ex = S.active.exercises[i];
  const { step } = findStep(ex.stepId);
  const last = ex.sets[ex.sets.length - 1];
  ui.manualVal = last ? last.value : step.reps[0];
  ui.modal = `<h2>Log set ${ex.sets.length + 1}</h2><p class="muted">${step.name}${step.perSide ? ' (reps per side)' : ''}</p>
    <div class="stepper"><button class="btn secondary" data-act="mv" data-d="-1" aria-label="One less">−</button><div class="big-num" id="mvNum">${ui.manualVal}</div><button class="btn secondary" data-act="mv" data-d="1" aria-label="One more">+</button></div>
    ${S.settings.requireCamera && step.check ? '<p class="small muted">Logged sets count for your journal but not toward leveling up. Let Tink watch for that.</p>' : ''}
    <button class="btn primary big" data-act="mvSave" data-i="${i}">Save</button><button class="btn ghost" data-act="closeModal">Cancel</button>`;
  render();
}

let toastT;
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4000);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- Actions ----------
const actions = {
  tab: el => { ui.view = el.dataset.v; ui.track = null; window.scrollTo(0, 0); },
  draftDay: el => { const i = +el.dataset.i, d = ui.draft.days; ui.draft.days = d.includes(i) ? d.filter(x => x !== i) : [...d, i].sort(); },
  draftToggle: el => { ui.draft[el.dataset.k] = !ui.draft[el.dataset.k]; },
  finishOnboard: () => { if (!ui.draft.days.length) return toast('Pick at least one day.'); S.settings = ui.draft; persist(); voice.unlock(); },
  start: () => {
    voice.unlock();
    const fresh = !S.active;
    if (fresh) { S.active = P.planSession(S); persist(); }
    ui.view = 'session'; keepAwake();
    if (fresh) setTimeout(() => tink.say('warmup'), 300);
  },
  abandon: () => { if (confirm('Discard this workout?')) { S.active = null; persist(); } },
  pause: () => { ui.view = 'home'; tink.hide(); },
  warm: el => { const a = S.active; a.warmDone = a.warmDone || {}; a.warmDone[el.dataset.i] = !a.warmDone[el.dataset.i]; persist(); },
  phase: el => {
    const p = el.dataset.p;
    if (p === 'end') return actions.finish({ dataset: {} });
    S.active.phase = p; persist(); window.scrollTo(0, 0);
    if (p.startsWith('ex')) { const st = findStep(S.active.exercises[+p.slice(2)].stepId).step; const [t, m] = tink.introLine(st.name); setTimeout(() => tink.show(t, m), 200); }
    if (p === 'finisher') setTimeout(() => tink.say('finisher'), 200);
  },
  shift: el => {
    const i = +el.dataset.i, d = +el.dataset.d;
    const ex = S.active.exercises[i];
    const { track, index } = findStep(ex.stepId);
    const ni = Math.max(0, Math.min(track.steps.length - 1, index + d));
    ex.stepId = track.steps[ni].id; ex.sets = [];
    S.levels[track.id] = ni; S.streak[track.id] = { pass: 0, fail: 0 };
    persist(); toast(`Switched to ${track.steps[ni].name}`);
  },
  camera: el => { voice.unlock(); tink.hide(); openCamera(+el.dataset.i); return 'noRender'; },
  camCancel: () => { stopCam(); cam = null; overlay(''); return 'noRender'; },
  camDone: () => { finishCamSet(); return 'noRender'; },
  camFlip: async () => { ui.facing = (ui.facing || 'user') === 'user' ? 'environment' : 'user'; if (cam) { try { await startStream(cam); } catch (e) { toast(e.message); } } return 'noRender'; },
  timer: el => { voice.unlock(); openStopwatch(+el.dataset.i); return 'noRender'; },
  stopwatch: () => { openStopwatch(null); return 'noRender'; },
  swToggle: () => { ui.sw.toggle(); return 'noRender'; },
  swCancel: () => { ui.sw.cancel(); return 'noRender'; },
  manual: el => { manualModal(+el.dataset.i); return 'noRender'; },
  mv: el => { ui.manualVal = Math.max(0, ui.manualVal + +el.dataset.d); $('#mvNum').textContent = ui.manualVal; return 'noRender'; },
  mvSave: el => { ui.modal = null; logSet(+el.dataset.i, { value: ui.manualVal, score: null, verified: false }); return 'noRender'; },
  restSkip: () => { stopRest(); return 'noRender'; },
  restAdd: () => { ui.restAdd?.(); return 'noRender'; },
  finish: el => {
    const a = S.active;
    a.ended = Date.now();
    a.finisherDone = !!el.dataset.f;
    const msgs = P.applySession(S, a);
    S.history.push({ started: a.started, ended: a.ended, exercises: a.exercises, finisherDone: a.finisherDone, msgs });
    S.active = null; persist();
    ui.view = 'home'; ui.greet = null;
    const up = msgs.some(m => m.kind === 'up'), down = msgs.some(m => m.kind === 'down');
    const line = up ? 'Level up! New drill unlocked. You earned it, cadet.' : "Mission complete! ...I'm proud of you. Don't tell anyone.";
    ui.modal = `<div class="coach big-coach pose"><img src="${down && !up ? tink.POSE.worried : tink.POSE.cheer}" alt=""><div class="bubble">${line}</div></div>
      <h2>Workout complete</h2>
      <div class="chip leaves">+1 leaf on your tree · ${S.history.length} total</div>
      ${a.exercises.map(e => { const f = findStep(e.stepId); return `<div class="hist-row"><span>${f.step.name}</span><span>${e.sets.map(s => s.value).join(' · ') || 'skipped'}</span></div>`; }).join('')}
      ${msgs.map(m => `<div class="banner ${m.kind === 'up' ? 'good' : m.kind === 'down' ? 'warn' : ''}">${esc(m.text)}</div>`).join('')}
      <button class="btn primary big" data-act="closeModal">Dismissed, cadet</button>`;
    voice.say(line.replace('...', ', '), { key: 'complete', gap: 0, interrupt: true });
    if (down && !up) setTimeout(() => tink.say('levelDown'), 4500);
    if (wakeLock) wakeLock.release();
  },
  closeModal: () => { ui.modal = null; },
  openTrack: el => { ui.track = el.dataset.t; window.scrollTo(0, 0); },
  back: () => { ui.track = null; },
  openStep: el => { ui.modal = stepModal(el.dataset.s); },
  setLevel: el => { S.levels[el.dataset.t] = +el.dataset.i; S.streak[el.dataset.t] = { pass: 0, fail: 0 }; persist(); ui.modal = null; toast('Level updated'); },
  setDay: el => { const i = +el.dataset.i, d = S.settings.days; const n = d.includes(i) ? d.filter(x => x !== i) : [...d, i].sort(); if (!n.length) return toast('Keep at least one day.'); S.settings.days = n; persist(); },
  setToggle: el => { S.settings[el.dataset.k] = !S.settings[el.dataset.k]; persist(); },
  trackToggle: el => { const d = S.settings.disabled, id = el.dataset.k; S.settings.disabled = d.includes(id) ? d.filter(x => x !== id) : [...d, id]; persist(); },
  testVoice: () => { voice.unlock(); voice.enabled = true; tink.show("Atten-HUT! This is my voice, cadet. Get used to it.", 'smirk'); return 'noRender'; },
  export: () => {
    const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `calapp-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    return 'noRender';
  },
  reset: () => { if (confirm('Delete ALL your progress and history? This cannot be undone.')) { localStorage.clear(); S = P.load(); ui.draft = null; ui.view = 'home'; } },
};

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'SELECT') return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  const r = await fn(el);
  if (r !== 'noRender') render();
});
document.addEventListener('change', e => {
  if (e.target.matches('select[data-act="rest"]')) { S.settings.rest = +e.target.value; persist(); }
  if (e.target.matches('select[data-act="voicePick"]')) { S.settings.voiceName = e.target.value || null; persist(); render(); }
  if (e.target.id === 'importFile') {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(txt => {
      const d = JSON.parse(txt);
      if (!d.levels || !d.history) throw new Error('Not a CalApp backup');
      localStorage.setItem('calapp.v1', JSON.stringify(d)); S = P.load(); render(); toast('Backup restored');
    }).catch(err => toast('Import failed: ' + err.message));
  }
});

render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(console.warn);
window.calapp = { get state() { return S; }, render, actions, ui, tink };
