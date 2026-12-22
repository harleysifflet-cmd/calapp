import { TRACKS, getTrack, findStep, demoLink } from './exercises.js';
import { CHECKS, BONES } from './checks.js';
import { Tracker, voice, loadLandmarker } from './tracker.js';
import * as P from './planner.js';

let S = P.load();
const ui = { view: S.active ? 'session' : 'home', track: null, modal: null, overlay: null };
const $ = sel => document.querySelector(sel);
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function persist() { P.save(S); }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function targetText(step) {
  const side = step.perSide ? ' each side' : '';
  return step.type === 'reps'
    ? `${step.sets} sets × ${step.reps[0]}–${step.reps[1]} reps${side}`
    : `${step.sets} sets × ${step.hold[0]}–${step.hold[1]} sec hold${side}`;
}
function unit(step) { return step.type === 'reps' ? 'reps' : 'sec'; }
function fmtDate(ts) { return new Date(ts).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }

// ---------- Rendering ----------
function render() {
  voice.enabled = S.settings?.voice ?? true;
  const app = $('#app');
  if (!S.settings) { app.innerHTML = viewOnboard(); return; }
  let body = '';
  if (ui.view === 'session' && S.active) body = viewSession();
  else if (ui.view === 'library') body = ui.track ? viewTrack(getTrack(ui.track)) : viewLibrary();
  else if (ui.view === 'history') body = viewHistory();
  else if (ui.view === 'settings') body = viewSettings();
  else { ui.view = 'home'; body = viewHome(); }
  const tabs = [['home', '🏠', 'Today'], ['library', '🧗', 'Skills'], ['history', '📈', 'History'], ['settings', '⚙️', 'Settings']];
  const inSession = ui.view === 'session';
  app.innerHTML = `<main class="view">${body}</main>` + (inSession ? '' :
    `<nav class="tabs">${tabs.map(([v, i, l]) => `<button data-act="tab" data-v="${v}" class="${ui.view === v ? 'on' : ''}"><span>${i}</span>${l}</button>`).join('')}</nav>`);
  $('#modal').innerHTML = ui.modal ? `<div class="modal-bg" data-act="closeModal"></div><div class="modal">${ui.modal}</div>` : '';
}

function viewOnboard() {
  const st = P.defaultSettings();
  ui.draft = ui.draft || st;
  const d = ui.draft;
  return `<main class="view onboard">
    <h1>CalApp 💪</h1>
    <p class="lead">Calisthenics with zero thinking. Pick your days, press start, and the app picks your 3 exercises, watches your form and levels you up.</p>
    <h3>Which days will you train?</h3>
    ${dayPicker(d.days, 'draftDay')}
    <h3>Equipment</h3>
    ${toggle('Indian club', d.hasClub, 'draftToggle', 'hasClub')}
    ${toggle('Pull-up bar', d.hasBar, 'draftToggle', 'hasBar')}
    <p class="muted small">Starting levels are set from what you told me: Diamond push-ups, Bulgarian split squats, hollow holds. You can change any level in Skills.</p>
    <button class="btn primary big" data-act="finishOnboard">Let's go</button>
  </main>`;
}

function dayPicker(days, act) {
  return `<div class="days">${DAYS.map((l, i) => `<button class="day ${days.includes(i) ? 'on' : ''}" data-act="${act}" data-i="${i}">${l}</button>`).join('')}</div>`;
}
function toggle(label, on, act, key, sub = '') {
  return `<button class="toggle ${on ? 'on' : ''}" data-act="${act}" data-k="${key}"><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><i></i></button>`;
}

function viewHome() {
  const today = new Date();
  const training = P.isTrainingDay(S, today);
  const done = P.doneToday(S);
  const plan = S.active || P.planSession(S);
  const week = P.sessionsThisWeek(S);
  const next = P.nextTrainingDay(S, today);
  let headline;
  if (S.active) headline = 'Workout in progress';
  else if (done) headline = 'Done for today ✅';
  else if (training) headline = "Today's workout";
  else headline = `Rest day 😌 <small class="muted">Next: ${next ? DAY_NAMES[next.getDay()] : '—'}</small>`;
  return `
    <header class="hero">
      <div class="muted">${today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
      <h1>${headline}</h1>
      <div class="week">${week} / ${S.settings.days.length} sessions this week</div>
    </header>
    <section class="card">
      <div class="row muted small"><span>Warm-up</span><span>${S.settings.hasClub ? 'Indian club' : 'Bodyweight'} · 5 min</span></div>
      ${plan.exercises.map((e, i) => {
        const { track, step, index } = findStep(e.stepId);
        return `<div class="ex-row"><div class="num">${i + 1}</div><div><b>${step.name}</b><div class="muted small">${track.name} · step ${index + 1}/${track.steps.length} · ${targetText(step)}</div></div>${step.check ? '<span class="pill">📷</span>' : ''}</div>`;
      }).join('')}
      ${plan.finisher ? `<div class="row muted small"><span>Finisher</span><span>${plan.finisher.name}</span></div>` : ''}
    </section>
    <button class="btn primary big" data-act="start">${S.active ? 'Resume workout' : (done || !training ? 'Train anyway' : 'Start workout')}</button>
    ${S.active ? '<button class="btn ghost" data-act="abandon">Discard this workout</button>' : ''}
    <p class="muted small center">📷 = the camera can check your form on this one</p>`;
}

function viewSession() {
  const a = S.active;
  const n = a.exercises.length;
  const dots = `<div class="dots">${['warmup', ...a.exercises.map((_, i) => 'ex' + i), ...(a.finisher ? ['finisher'] : [])].map(ph =>
    `<span class="${ph === a.phase ? 'on' : ''}"></span>`).join('')}</div>`;
  const top = `<div class="session-top"><button class="link" data-act="pause">✕ Pause</button>${dots}<span></span></div>`;

  if (a.phase === 'warmup') {
    return top + `<h2>Warm-up</h2><p class="muted">Loosen up for about 5 minutes. Tap each one as you go.</p>
      <div class="card">${a.warmup.map((w, i) => `<button class="check-row ${a.warmDone?.[i] ? 'on' : ''}" data-act="warm" data-i="${i}"><i></i><span><b>${w.name}</b><small>${w.detail}</small></span></button>`).join('')}</div>
      ${S.settings.hasClub ? '<p class="muted small">⚠️ Use the lightest club setting for warm-ups. 20 lb is a lot for swings, so build up slowly.</p>' : ''}
      <button class="btn primary big" data-act="phase" data-p="ex0">Start exercises →</button>`;
  }
  if (a.phase === 'finisher') {
    return top + `<h2>Finisher 🔥</h2><div class="card"><h3>${a.finisher.name}</h3><p>${a.finisher.detail}</p></div>
      <button class="btn secondary" data-act="stopwatch">⏱ Open timer</button>
      <button class="btn primary big" data-act="finish" data-f="1">Done, finish workout</button>
      <button class="btn ghost" data-act="finish">Skip finisher</button>`;
  }
  // exercise
  const i = +a.phase.slice(2);
  const ex = a.exercises[i];
  const { track, step, index } = findStep(ex.stepId);
  const check = step.check && CHECKS[step.check];
  const allDone = ex.sets.length >= step.sets;
  const nextPhase = i < n - 1 ? 'ex' + (i + 1) : (a.finisher ? 'finisher' : 'end');
  return top + `
    <div class="muted small">Exercise ${i + 1} of ${n} · ${track.name} · step ${index + 1}/${track.steps.length}</div>
    <h2 class="ex-title">${step.name}</h2>
    <div class="target">${targetText(step)}</div>
    <details class="card guide" ${ex.sets.length ? '' : 'open'}>
      <summary>How to do it</summary>
      ${guideHtml(step)}
    </details>
    <div class="sets">
      ${Array.from({ length: Math.max(step.sets, ex.sets.length) }, (_, k) => {
        const s = ex.sets[k];
        return `<div class="set ${s ? 'done' : ''}"><span>Set ${k + 1}</span>${s ? `<b>${s.value} ${unit(step)}</b>${s.verified ? `<span class="score ${scoreClass(s.score)}">📷 ${s.score}%</span>` : '<span class="muted small">logged</span>'}` : '<span class="muted">—</span>'}</div>`;
      }).join('')}
    </div>
    ${allDone ? '<div class="banner good">All sets done! 🎉</div>' : ''}
    ${check ? `<button class="btn primary big" data-act="camera" data-i="${i}">📷 ${allDone ? 'Extra set' : `Start set ${ex.sets.length + 1}`} with camera</button>` : ''}
    <button class="btn ${check ? 'secondary' : 'primary big'}" data-act="${step.type === 'hold' ? 'timer' : 'manual'}" data-i="${i}">${step.type === 'hold' ? '⏱ Timed set' : '✏️ Log reps'}${check ? ' (no camera)' : ''}</button>
    <button class="btn ${allDone ? 'primary' : 'ghost'}" data-act="phase" data-p="${nextPhase}">${nextPhase === 'end' ? 'Finish workout' : 'Next →'}</button>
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
    ${check ? `<p class="small">📷 <b>Camera setup:</b> ${check.tip}</p>` : ''}
    <a class="demo" href="${demoLink(step)}" target="_blank" rel="noopener">▶ Watch demo videos</a>`;
}
function scoreClass(s) { return s >= 85 ? 'good' : s >= 70 ? 'ok' : 'bad'; }

function viewLibrary() {
  return `<h1>Skills</h1><p class="muted">Each skill is a ladder. Hit the top of the target in 2 sessions in a row (with good form) to climb.</p>
    ${TRACKS.map(t => {
      const lvl = S.levels[t.id] ?? 0;
      const unlocked = P.trackUnlocked(S, t);
      const why = !unlocked ? (t.equip === 'bar' && !S.settings.hasBar ? 'Needs a pull-up bar' : S.settings.disabled.includes(t.id) ? 'Turned off' : `Unlocks at ${findStep(t.requires.step).step.name}`) : '';
      return `<button class="card track ${unlocked ? '' : 'locked'}" data-act="openTrack" data-t="${t.id}">
        <div class="row"><b>${t.name}</b><span class="muted small">${lvl + 1}/${t.steps.length}</span></div>
        <div class="bar"><i style="width:${((lvl + 1) / t.steps.length) * 100}%"></i></div>
        <div class="small muted">${unlocked ? 'Now: ' + t.steps[lvl].name : '🔒 ' + why}</div>
      </button>`;
    }).join('')}`;
}

function viewTrack(t) {
  const lvl = S.levels[t.id] ?? 0;
  return `<button class="link" data-act="back">← Skills</button><h1>${t.name}</h1><p class="muted">${t.blurb}</p>
    <div class="ladder">${t.steps.map((s, i) => `<button class="rung ${i < lvl ? 'past' : i === lvl ? 'now' : ''}" data-act="openStep" data-s="${s.id}">
      <span class="n">${i < lvl ? '✓' : i + 1}</span><span><b>${s.name}</b><small>${targetText(s)}${s.check ? ' · 📷' : ''}</small></span></button>`).join('')}</div>`;
}

function stepModal(stepId) {
  const { track, step, index } = findStep(stepId);
  const cur = (S.levels[track.id] ?? 0) === index;
  return `<h2>${step.name}</h2><div class="target">${targetText(step)}</div>${guideHtml(step)}
    ${cur ? '<div class="banner good">This is your current level</div>' : `<button class="btn secondary" data-act="setLevel" data-t="${track.id}" data-i="${index}">Make this my current level</button>`}
    <button class="btn ghost" data-act="closeModal">Close</button>`;
}

function viewHistory() {
  if (!S.history.length) return '<h1>History</h1><p class="muted">No workouts yet. Your first one is waiting on the Today tab.</p>';
  return `<h1>History</h1><p class="muted">${S.history.length} workouts total</p>` + S.history.slice().reverse().map(h => `
    <div class="card"><div class="row"><b>${fmtDate(h.started)}</b><span class="muted small">${Math.round((h.ended - h.started) / 60000)} min</span></div>
    ${h.exercises.map(e => {
      const f = findStep(e.stepId); if (!f) return '';
      const sc = e.sets.filter(s => s.verified);
      const avg = sc.length ? Math.round(sc.reduce((a, s) => a + s.score, 0) / sc.length) : null;
      return `<div class="small hist-row"><span>${f.step.name}</span><span>${e.sets.map(s => s.value).join(' · ') || 'skipped'} ${e.sets.length ? unit(f.step) : ''}${avg != null ? ` <span class="score ${scoreClass(avg)}">${avg}%</span>` : ''}</span></div>`;
    }).join('')}
    ${h.msgs?.filter(m => m.kind === 'up').map(m => `<div class="small good-text">⬆ ${esc(m.text)}</div>`).join('') || ''}</div>`).join('');
}

function viewSettings() {
  const s = S.settings;
  return `<h1>Settings</h1>
    <h3>Training days</h3>${dayPicker(s.days, 'setDay')}
    <h3>Equipment</h3>
    ${toggle('Indian club', s.hasClub, 'setToggle', 'hasClub', 'Club warm-ups and finishers')}
    ${toggle('Pull-up bar', s.hasBar, 'setToggle', 'hasBar', 'Unlocks pull-ups, muscle-ups and front lever')}
    <h3>Coaching</h3>
    ${toggle('Voice coaching', s.voice, 'setToggle', 'voice', 'Rep counts and form cues out loud')}
    ${toggle('Camera-verified level ups', s.requireCamera, 'setToggle', 'requireCamera', `For 📷 exercises, sets only count toward leveling up with the camera and ≥${s.minScore}% form`)}
    ${toggle('Finisher', s.finisher, 'setToggle', 'finisher', 'Short conditioning blast at the end')}
    <div class="row setting"><span>Rest between sets</span><select data-act="rest">${[45, 60, 90, 120, 180].map(r => `<option ${r === s.rest ? 'selected' : ''} value="${r}">${r} sec</option>`).join('')}</select></div>
    <h3>Skills in rotation</h3>
    ${TRACKS.map(t => toggle(t.name, !s.disabled.includes(t.id), 'trackToggle', t.id)).join('')}
    <h3>Your data</h3>
    <p class="muted small">Everything is saved only on this phone. Export a backup now and then.</p>
    <button class="btn secondary" data-act="export">⬇ Export backup</button>
    <label class="btn secondary">⬆ Import backup<input type="file" accept="application/json" id="importFile" hidden></label>
    <button class="btn ghost danger" data-act="reset">Reset everything</button>
    <p class="muted small center">CalApp v1</p>`;
}

// ---------- Overlays: camera, timer, rest ----------
let cam = null;
let wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { /* ignore */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.active) keepAwake(); });

function overlay(html) { const o = $('#overlay'); o.innerHTML = html; o.hidden = !html; }

async function openCamera(i) {
  const ex = S.active.exercises[i];
  const { step } = findStep(ex.stepId);
  const check = CHECKS[step.check];
  const target = step.type === 'reps' ? step.reps[1] : step.hold[1];
  overlay(`<div class="cam">
    <video playsinline muted autoplay></video><canvas></canvas>
    <div class="cam-top"><div class="small">${step.name}${step.perSide ? ' · each side' : ''}</div>
      <div class="big-num" id="camNum">0</div><div class="small">target ${step.type === 'reps' ? `${step.reps[0]}–${step.reps[1]} reps` : `${step.hold[0]}–${step.hold[1]} sec`}</div></div>
    <div class="cam-msg" id="camMsg">Starting camera…</div>
    <div class="cam-bottom"><button class="btn ghost" data-act="camCancel">Cancel</button><button class="btn ghost" data-act="camFlip">🔄</button><button class="btn primary" data-act="camDone">Finish set</button></div>
  </div>`);
  const c = cam = { i, step, check, tracker: new Tracker(step.check, { target }), running: true };
  keepAwake();
  const msg = $('#camMsg');
  try {
    await startStream(c);
    if (!c.running) return stopStream(c);
    msg.textContent = 'Loading form checker… (first time takes a few seconds)';
    c.landmarker = await loadLandmarker();
  } catch (e) {
    console.error(e);
    if (c.running) msg.innerHTML = `Couldn't start: ${esc(e.message || e)}<br><small>Check camera permission (Settings → Safari → Camera) and your internet connection for the first load. You can log the set manually instead.</small>`;
    return;
  }
  for (let n = 5; n > 0; n--) {
    if (!c.running) return;
    msg.innerHTML = `<b class="count">${n}</b><br>Get in position<br><small>${check.tip}</small>`;
    if (n === 5) voice.say('Get in position', { key: 'pos', gap: 0 });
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
    const st = cam.tracker.update(lm, w / h, now);
    draw(canvas, w, h, lm, st.ok);
    $('#camNum').textContent = cam.tracker.value + (cam.step.type === 'hold' ? 's' : '');
    $('#camMsg').textContent = st.msg || '';
    $('#camMsg').className = 'cam-msg ' + (st.ok ? '' : 'warn');
    // auto-finish: holds that dropped, or reps idle for 12s after the last rep
    const tr = cam.tracker;
    if (tr.done || (tr.reps > 0 && now - tr.lastRepAt > 12000)) { finishCamSet(); return; }
  }
  requestAnimationFrame(loop);
}

function draw(canvas, w, h, lm, ok) {
  if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  if (!lm) return;
  ctx.lineWidth = Math.max(3, w / 120);
  ctx.strokeStyle = ok ? '#3ddc84' : '#ff9f1c';
  ctx.lineCap = 'round';
  for (const [a, b] of BONES) {
    if ((lm[a].visibility ?? 1) < 0.4 || (lm[b].visibility ?? 1) < 0.4) continue;
    ctx.beginPath(); ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h); ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    if ((lm[i].visibility ?? 1) < 0.4) continue;
    ctx.beginPath(); ctx.arc(lm[i].x * w, lm[i].y * h, ctx.lineWidth, 0, 7); ctx.fill();
  }
}

function stopCam() {
  if (!cam) return;
  cam.running = false;
  stopStream(cam);
}

function finishCamSet() {
  if (!cam) return;
  const { i, tracker, step } = cam;
  stopCam();
  const value = tracker.value, score = tracker.score;
  cam = null;
  if (value === 0) { overlay(''); voice.say('No reps counted.', { key: 'none' }); toast("Nothing counted. Check that your whole body is in frame, or log it manually."); return; }
  logSet(i, { value, score, verified: true, partials: tracker.partials });
  voice.say(`${value} ${step.type === 'reps' ? 'reps' : 'seconds'}. Form ${score} percent.`, { key: 'sum', gap: 0, interrupt: true });
}

function logSet(i, set) {
  const ex = S.active.exercises[i];
  ex.sets.push({ ...set, at: Date.now() });
  persist();
  overlay('');
  render();
  const { step } = findStep(ex.stepId);
  if (ex.sets.length < step.sets) startRest(i);
  else voice.say('All sets done. Nice work!', { key: 'alldone', gap: 0 });
}

let restTimer = null;
function startRest(i) {
  let left = S.settings.rest;
  const ex = S.active.exercises[i];
  const { step } = findStep(ex.stepId);
  const last = ex.sets[ex.sets.length - 1];
  const tick = () => {
    if (left <= 0) { stopRest(); voice.say('Rest over. Next set!', { key: 'restover', gap: 0 }); return; }
    if (left === 10) voice.say('10 seconds', { key: 'rest10', gap: 0 });
    const el = $('#restNum'); if (el) el.textContent = left;
    left--;
  };
  overlay(`<div class="rest"><div class="muted">Rest</div><div class="big-num" id="restNum">${left}</div>
    <div>Set ${ex.sets.length}: <b>${last.value} ${unit(step)}</b>${last.verified ? ` · form <span class="score ${scoreClass(last.score)}">${last.score}%</span>` : ''}</div>
    ${last.verified && last.partials ? `<div class="small muted">${last.partials} partial rep${last.partials > 1 ? 's' : ''} didn't count. Go full range!</div>` : ''}
    <div class="muted small">Next: set ${ex.sets.length + 1} of ${step.sets}</div>
    <div class="row gap"><button class="btn secondary" data-act="restAdd">+30s</button><button class="btn primary" data-act="restSkip">Skip rest</button></div></div>`);
  clearInterval(restTimer);
  tick();
  restTimer = setInterval(tick, 1000);
  ui.restAdd = () => { left += 30; };
}
function stopRest() { clearInterval(restTimer); restTimer = null; overlay(''); }

let swTimer = null;
function openStopwatch(i) {
  // i = exercise index (for logging), or null for the finisher
  const step = i != null ? findStep(S.active.exercises[i].stepId).step : null;
  let t0 = 0, running = false, elapsed = 0;
  const target = step ? step.hold[1] : 0;
  overlay(`<div class="rest"><div class="muted">${step ? step.name : 'Timer'}</div><div class="big-num" id="swNum">0</div>
    ${step ? `<div class="small muted">target ${step.hold[0]}–${step.hold[1]} sec</div>` : ''}
    <div class="row gap"><button class="btn ghost" data-act="swCancel">Cancel</button><button class="btn primary" id="swBtn" data-act="swToggle">Start</button></div></div>`);
  const said = {};
  ui.sw = {
    toggle() {
      if (!running) {
        running = true; t0 = performance.now() - elapsed * 1000; $('#swBtn').textContent = step ? 'Stop & log' : 'Stop';
        voice.say('Go!', { key: 'go', gap: 0 });
        swTimer = setInterval(() => {
          elapsed = Math.floor((performance.now() - t0) / 1000);
          $('#swNum').textContent = elapsed;
          if (elapsed > 0 && elapsed % 10 === 0 && !said[elapsed]) { said[elapsed] = 1; voice.say(String(elapsed), { key: 'sw' + elapsed, gap: 0 }); }
          if (target && elapsed === target && !said.t) { said.t = 1; voice.say('Target reached!'); }
        }, 200);
      } else {
        clearInterval(swTimer); running = false;
        if (step) logSet(i, { value: elapsed, score: null, verified: false });
        else { $('#swBtn').textContent = 'Start'; }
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
    <div class="stepper"><button class="btn secondary" data-act="mv" data-d="-1">−</button><div class="big-num" id="mvNum">${ui.manualVal}</div><button class="btn secondary" data-act="mv" data-d="1">+</button></div>
    ${S.settings.requireCamera && step.check ? '<p class="small muted">Logged sets count for your history but not toward leveling up. Use the camera for that.</p>' : ''}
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
  tab: el => { ui.view = el.dataset.v; ui.track = null; },
  draftDay: el => { const i = +el.dataset.i, d = ui.draft.days; ui.draft.days = d.includes(i) ? d.filter(x => x !== i) : [...d, i].sort(); },
  draftToggle: el => { ui.draft[el.dataset.k] = !ui.draft[el.dataset.k]; },
  finishOnboard: () => { if (!ui.draft.days.length) return toast('Pick at least one day.'); S.settings = ui.draft; persist(); },
  start: () => {
    voice.unlock();
    if (!S.active) { S.active = P.planSession(S); persist(); }
    ui.view = 'session'; keepAwake();
  },
  abandon: () => { if (confirm('Discard this workout?')) { S.active = null; persist(); } },
  pause: () => { ui.view = 'home'; },
  warm: el => { const a = S.active; a.warmDone = a.warmDone || {}; a.warmDone[el.dataset.i] = !a.warmDone[el.dataset.i]; persist(); },
  phase: el => {
    const p = el.dataset.p;
    if (p === 'end') return actions.finish({ dataset: {} });
    S.active.phase = p; persist(); window.scrollTo(0, 0);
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
  camera: el => { voice.unlock(); openCamera(+el.dataset.i); return 'noRender'; },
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
    a.msgs = msgs;
    S.history.push({ started: a.started, ended: a.ended, exercises: a.exercises, finisherDone: a.finisherDone, msgs });
    S.active = null; persist();
    ui.view = 'home';
    ui.modal = `<h2>Workout complete! 🎉</h2>
      ${a.exercises.map(e => { const f = findStep(e.stepId); return `<div class="hist-row"><span>${f.step.name}</span><span>${e.sets.map(s => s.value).join(' · ') || 'skipped'}</span></div>`; }).join('')}
      ${msgs.map(m => `<div class="banner ${m.kind === 'up' ? 'good' : m.kind === 'down' ? 'warn' : ''}">${esc(m.text)}</div>`).join('')}
      <button class="btn primary big" data-act="closeModal">Nice</button>`;
    voice.say(msgs.some(m => m.kind === 'up') ? 'Workout complete. You leveled up!' : 'Workout complete. Great job!', { key: 'complete', gap: 0 });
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
// Expose for debugging
window.calapp = { get state() { return S; }, render, actions, ui };
