// Session planning, progression and persistence.
import { TRACKS, DEFAULT_LEVELS, WARMUPS, FINISHERS, getTrack } from './exercises.js';

const KEY = 'calapp.v1';

export function defaultState() {
  return {
    settings: null, // set on onboarding
    levels: { ...DEFAULT_LEVELS },
    streak: {},     // trackId -> {pass: n, fail: n}
    lastDone: {},   // trackId -> timestamp
    history: [],
    active: null,   // in-progress session
  };
}

export function defaultSettings() {
  return {
    days: [1, 3, 5],     // Mon, Wed, Fri
    hasBar: false,
    hasClub: true,
    voice: true,
    requireCamera: true, // level up only with camera-verified form (when a check exists)
    minScore: 75,
    rest: 90,
    finisher: true,
    disabled: [],        // track ids turned off
  };
}

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) return { ...defaultState(), ...s, levels: { ...DEFAULT_LEVELS, ...s.levels } };
  } catch (e) { console.warn(e); }
  return defaultState();
}
export function save(state) { localStorage.setItem(KEY, JSON.stringify(state)); }

export function trackUnlocked(state, track) {
  if (track.equip === 'bar' && !state.settings.hasBar) return false;
  if (state.settings.disabled.includes(track.id)) return false;
  if (track.requires) {
    const req = getTrack(track.requires.track);
    const needIdx = req.steps.findIndex(s => s.id === track.requires.step);
    if ((state.levels[req.id] ?? 0) < needIdx) return false;
  }
  return true;
}

// Slot templates rotate session by session. Each slot lists candidate tracks;
// the one done least recently wins.
function templates(state) {
  const pull = state.settings.hasBar ? ['pullup', 'muscleup', 'frontlever'] : ['pull_nobar'];
  return [
    [['push'], ['legs'], ['core', 'lsit']],
    [pull, ['handstand'], ['lsit', 'core']],
    [['legs'], ['armbalance', 'handstand'], ['push']],
    [pull, ['push', 'handstand'], ['core', 'lsit']],
  ];
}

export function planSession(state) {
  const n = state.history.length;
  const tpls = templates(state);
  const tpl = tpls[n % tpls.length];
  const used = new Set();
  const exercises = [];
  for (const slot of tpl) {
    let options = slot.map(getTrack).filter(t => t && !used.has(t.id) && trackUnlocked(state, t));
    if (!options.length) {
      // fallback: any unlocked unused track
      options = TRACKS.filter(t => !used.has(t.id) && trackUnlocked(state, t));
    }
    if (!options.length) continue;
    options.sort((a, b) => (state.lastDone[a.id] || 0) - (state.lastDone[b.id] || 0));
    const t = options[0];
    used.add(t.id);
    const idx = Math.min(state.levels[t.id] ?? 0, t.steps.length - 1);
    exercises.push({ trackId: t.id, stepId: t.steps[idx].id, sets: [] });
  }
  const fins = FINISHERS.filter(f => f.equip === 'none' || (f.equip === 'club' && state.settings.hasClub));
  return {
    started: Date.now(),
    warmup: state.settings.hasClub ? WARMUPS.club : WARMUPS.bodyweight,
    exercises,
    finisher: state.settings.finisher ? fins[n % fins.length] : null,
    phase: 'warmup', // warmup | ex0..exN | finisher | summary
    current: 0,
  };
}

// Decide outcome of one exercise in a session.
//   pass: every required set hit the top of the range (and form verified if required)
//   fail: no set reached the bottom of the range
export function evaluate(step, sets, settings) {
  const top = step.type === 'reps' ? step.reps[1] : step.hold[1];
  const bottom = step.type === 'reps' ? step.reps[0] : step.hold[0];
  if (!sets.length) return 'skip';
  const needCam = settings.requireCamera && !!step.check;
  const good = sets.filter(s => s.value >= top && (!needCam || (s.verified && s.score >= settings.minScore)));
  if (good.length >= step.sets) return 'pass';
  if (sets.every(s => s.value < bottom)) return 'fail';
  return 'hold';
}

// Apply outcomes at the end of a session. Returns messages for the summary screen.
export function applySession(state, session) {
  const msgs = [];
  for (const ex of session.exercises) {
    const track = getTrack(ex.trackId);
    const idx = track.steps.findIndex(s => s.id === ex.stepId);
    const step = track.steps[idx];
    const out = evaluate(step, ex.sets, state.settings);
    ex.outcome = out;
    if (out === 'skip') continue;
    state.lastDone[track.id] = Date.now();
    const st = state.streak[track.id] || { pass: 0, fail: 0 };
    if (out === 'pass') { st.pass++; st.fail = 0; }
    else if (out === 'fail') { st.fail++; st.pass = 0; }
    else { st.pass = 0; st.fail = 0; }

    if (st.pass >= 2 && idx < track.steps.length - 1) {
      state.levels[track.id] = idx + 1;
      st.pass = 0;
      msgs.push({ kind: 'up', text: `Level up! ${step.name} → ${track.steps[idx + 1].name}` });
    } else if (st.pass === 1) {
      msgs.push({ kind: 'progress', text: `${step.name}: 1 more great session to level up.` });
    } else if (st.fail >= 2 && idx > 0) {
      state.levels[track.id] = idx - 1;
      st.fail = 0;
      msgs.push({ kind: 'down', text: `${step.name} was tough. Stepping back to ${track.steps[idx - 1].name} to build up.` });
    } else if (out === 'hold' && step.check && state.settings.requireCamera && ex.sets.some(s => !s.verified)) {
      msgs.push({ kind: 'info', text: `${step.name}: use the camera on your sets so they count toward leveling up.` });
    }
    state.streak[track.id] = st;
  }
  // Newly unlocked tracks
  for (const t of TRACKS) {
    if (t.requires && trackUnlocked(state, t) && !state.lastDone[t.id] && !(state.streak[t.id]?.seen)) {
      state.streak[t.id] = { ...(state.streak[t.id] || { pass: 0, fail: 0 }), seen: true };
      msgs.push({ kind: 'up', text: `New skill unlocked: ${t.name}!` });
    }
  }
  return msgs;
}

export function isTrainingDay(state, date = new Date()) {
  return state.settings.days.includes(date.getDay());
}
export function nextTrainingDay(state, from = new Date()) {
  for (let i = 1; i <= 7; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i);
    if (state.settings.days.includes(d.getDay())) return d;
  }
  return null;
}
export function sessionsThisWeek(state) {
  const now = new Date();
  const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); // Monday
  return state.history.filter(h => h.started >= start.getTime()).length;
}
export function doneToday(state) {
  const d = new Date().toDateString();
  return state.history.some(h => new Date(h.started).toDateString() === d);
}
