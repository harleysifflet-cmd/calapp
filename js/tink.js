// Tink the Strong: the mascot. Lines, moods, speech bubble and voice.
import { voice } from './tracker.js';

export const IMG = {
  full: 'img/tink/full.png',
  determined: 'img/tink/determined.png',
  shout: 'img/tink/shout.png',
  smirk: 'img/tink/smirk.png',
  cheer: 'img/tink/cheer.png',
  worried: 'img/tink/worried.png',
  sleepy: 'img/tink/sleepy.png',
};
// Full-body poses (from Codex, design/tink/*.png)
export const POSE = {
  ready: 'img/tink/pose-ready.png',
  salute: 'img/tink/pose-salute.png',
  aim: 'img/tink/pose-aim.png',
  cheer: 'img/tink/pose-cheer.png',
  worried: 'img/tink/pose-worried.png',
  rest: 'img/tink/pose-rest.png',
  tapping: 'img/tink/pose-tapping.png',
};
// Which full-body pose fits each face mood (for the home scene)
export const POSE_FOR = { determined: 'salute', smirk: 'ready', sleepy: 'rest', cheer: 'cheer', worried: 'worried', shout: 'aim', tapping: 'tapping' };

// Form cues (keys match checks.js CUES) in Tink's voice: [text, mood]
const CUE_LINES = {
  not_visible: ["Cadet, I can't see you! Back up so I can see all of you.", 'worried'],
  hips_sag: ['Hips are sagging! Squeeze those glutes, cadet!', 'shout'],
  hips_high: ["Hips down! You're a plank, not a tent!", 'shout'],
  go_lower: ['Lower! Chest to fist, cadet!', 'shout'],
  pull_higher: ['Higher! Pull like you mean it!', 'shout'],
  raise_higher: ['Legs higher, cadet!', 'shout'],
  chin_over: ["Chin over the bar or it doesn't count!", 'shout'],
  pike_hips: ["Hips up! Stack 'em over your shoulders!", 'shout'],
  chest_up: ['Chest up! Proud, like a pine tree!', 'shout'],
  straight_legs: ['Straight legs! No noodle knees!', 'shout'],
  lift_legs: ['Lift those legs off the floor. Just a little.', 'determined'],
  legs_up: ['Legs up to hip height!', 'shout'],
  feet_up: ['Feet off the ground, cadet!', 'shout'],
  squeeze_line: ['Squeeze! One straight line, wrists to toes!', 'shout'],
  lock_arms: ['Lock those arms!', 'shout'],
  get_inverted: ["Kick up when you're ready. I've got you.", 'determined'],
  straight_arms: ['Straighten those arms!', 'shout'],
  get_ready: ['Get into position, cadet.', 'determined'],
};

const LINES = {
  go: [['Go!', 'determined'], ['Move it!', 'determined'], ['Begin!', 'determined']],
  hold: [['Hold it! Hold it!', 'determined'], ["Don't you dare drop.", 'determined']],
  target: [["Target hit! ...Okay, that was actually good.", 'cheer'], ["That's the target! Keep going if you've got more.", 'cheer']],
  holdTarget: [["Target time! Drop when you're ready... or don't.", 'cheer']],
  countdown: [['Get in position, cadet.', 'determined'], ["Places! I'm watching.", 'determined']],
  rest: [["Rest. Breathe. Don't get comfy.", 'sleepy'], ["Catch your breath. I'll wait. Barely.", 'sleepy'], ['Shake it out. Sip some water.', 'sleepy']],
  restOver: [["Break's over! Next set!", 'determined'], ['Up and at it, cadet!', 'determined']],
  allSets: [['All sets done! On to the next drill.', 'cheer'], ['That one is beaten. Next!', 'cheer']],
  noReps: [["Nothing counted! Make sure I can see your whole body.", 'worried']],
  warmup: [['Warm up those joints, cadet. Lightest club setting!', 'determined']],
  finisher: [['Last push! Empty the tank.', 'shout']],
  complete: [["Mission complete! ...I'm proud of you. Don't tell anyone.", 'cheer'], ['Workout done. That forest is growing, cadet.', 'cheer']],
  levelUp: [['Level up! New drill unlocked. You earned it, cadet.', 'cheer']],
  levelDown: [["We're stepping back a level. No shame. Strong roots first.", 'worried']],
};

const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// The most recent scheduled training day before today, if it was skipped.
function missedDay(state) {
  if (!state.history.length) return null;
  const first = Math.min(...state.history.map(x => x.started));
  for (let i = 1; i <= 7; i++) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    if (d.getTime() < first) return null;
    if (!state.settings.days.includes(d.getDay())) continue;
    const hit = state.history.some(x => new Date(x.started).toDateString() === d.toDateString());
    return hit ? null : d;
  }
  return null;
}

export function greeting(state, { training, done, active }) {
  const h = new Date().getHours();
  const missed = !active && !done ? missedDay(state) : null;
  if (missed) return [`You skipped ${missed.toLocaleDateString(undefined, { weekday: 'long' })}, cadet. I noticed. Let's make up for it.`, 'tapping'];
  if (active) return ["Back already? Let's finish what we started.", 'determined'];
  if (done) return pick([['Done for today. Go eat something green.', 'smirk'], ['Training done! Rest up, cadet. You earned it.', 'smirk']]);
  if (!training) return pick([['Rest day. Muscles grow while you rest. Stretch a little.', 'sleepy'], ["Day off, cadet. Even trees don't grow every hour.", 'sleepy']]);
  if (!state.history.length) return ["Fresh recruit, huh? Three drills today. I'll go easy... at first.", 'smirk'];
  if (h < 12) return ["Morning, cadet! Three drills today. This forest won't grow itself.", 'determined'];
  if (h < 18) return ['Afternoon drills, cadet. Three of them. No excuses.', 'determined'];
  return ['Evening session. Three drills, then you can sleep. Deal?', 'smirk'];
}

export function introLine(stepName) {
  return pick([[`${stepName}. Let's see what you've got.`, 'determined'], [`Next up: ${stepName}. Form first, cadet.`, 'determined'], [`${stepName}. Nice and clean, cadet.`, 'smirk']]);
}

export function setDoneLine(value, unit, score) {
  const stat = `${value} ${unit}, form ${score} percent.`;
  if (score >= 85) return [stat + ' Clean set. Not bad, cadet.', 'cheer'];
  if (score >= 70) return [stat + ' Solid. Tighten up next set.', 'smirk'];
  return [stat + ' Sloppy! Quality over quantity.', 'shout'];
}

// ---- Bubble UI ----
let hideT = null;
export function show(text, mood = 'determined', { speak = true, ms = 4200, where = 'float' } = {}) {
  let el = document.getElementById('tink');
  if (!el) { el = document.createElement('div'); el.id = 'tink'; document.body.appendChild(el); }
  const pose = POSE[mood] && !IMG[mood] ? POSE[mood] : (mood.startsWith('pose-') ? POSE[mood.slice(5)] : null);
  el.className = 'tink-bubble ' + where + (pose ? ' pose' : '');
  el.innerHTML = `<img src="${pose || IMG[mood] || IMG.determined}" alt=""><div><b>Tink</b><span></span></div>`;
  el.querySelector('span').textContent = text;
  el.hidden = false;
  el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  clearTimeout(hideT);
  if (ms) hideT = setTimeout(() => { el.hidden = true; }, ms);
  if (speak) voice.say(text.replace(/\.\.\./g, ', '), { key: 'tink:' + text, gap: 2500, interrupt: true });
}
export function hide() { const el = document.getElementById('tink'); if (el) el.hidden = true; }

export function say(event, opts) { const l = LINES[event]; if (l) { const [t, m] = pick(l); show(t, m, opts); } }
export function cue(key, opts) { const l = CUE_LINES[key]; if (l) show(l[0], l[1], { ms: 3200, ...opts }); }
