// Camera form checks built on MediaPipe pose landmarks (33 points, normalized x/y).
// Each check is either:
//   kind 'reps': metric(p) returns an angle that DECREASES from the start position toward the goal
//                (e.g. elbow angle in a push-up: 170 at top -> 80 at bottom).
//   kind 'hold': valid(p) returns null when form is good, or a cue key when not.
// faults(p) returns a cue key or null for each frame.

export const CUES = {
  not_visible: "I can't see you. Move back so your whole body is in the frame.",
  hips_sag: 'Hips are sagging. Squeeze your glutes.',
  hips_high: 'Hips too high. Make a straight line.',
  go_lower: 'Go lower.',
  pull_higher: 'Pull higher.',
  raise_higher: 'Raise your legs higher.',
  chin_over: 'Get your chin over the bar.',
  pike_hips: 'Hips higher. Stack them over your shoulders.',
  chest_up: 'Chest up.',
  straight_legs: 'Keep your legs straight.',
  lift_legs: 'Lift your legs a little off the floor.',
  legs_up: 'Raise your legs to hip height.',
  feet_up: 'Lift your feet up.',
  squeeze_line: 'Squeeze into a straight line.',
  lock_arms: 'Lock out your arms.',
  get_inverted: 'Kick up when ready.',
  straight_arms: 'Straighten your arms.',
  get_ready: 'Get into the start position.',
};

const IDX = { nose: 0, ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16, lh: 23, rh: 24, lk: 25, rk: 26, la: 27, ra: 28 };
const LEFT = [11, 13, 15, 23, 25, 27];
const RIGHT = [12, 14, 16, 24, 26, 28];

export function angle(a, b, c) {
  const abx = a.x - b.x, aby = a.y - b.y, cbx = c.x - b.x, cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const m = Math.hypot(abx, aby) * Math.hypot(cbx, cby) || 1e-6;
  return Math.acos(Math.max(-1, Math.min(1, dot / m))) * 180 / Math.PI;
}

// Build a "pose" object for the side of the body that faces the camera best.
export function buildPose(lm, aspect) {
  const P = i => ({ x: lm[i].x * aspect, y: lm[i].y, v: lm[i].visibility ?? 1 });
  const vis = ids => ids.reduce((s, i) => s + (lm[i].visibility ?? 1), 0) / ids.length;
  const lv = vis(LEFT), rv = vis(RIGHT);
  const s = lv >= rv ? 'l' : 'r';
  const o = s === 'l' ? 'r' : 'l';
  const g = (side, part) => P(IDX[side + part]);
  const p = {
    vis: Math.max(lv, rv),
    nose: P(IDX.nose),
    sh: g(s, 's'), el: g(s, 'e'), wr: g(s, 'w'), hip: g(s, 'h'), kn: g(s, 'k'), an: g(s, 'a'),
    sh2: g(o, 's'), el2: g(o, 'e'), wr2: g(o, 'w'), hip2: g(o, 'h'), kn2: g(o, 'k'), an2: g(o, 'a'),
  };
  p.elbow = angle(p.sh, p.el, p.wr);
  p.elbow2 = angle(p.sh2, p.el2, p.wr2);
  p.knee = angle(p.hip, p.kn, p.an);
  p.knee2 = angle(p.hip2, p.kn2, p.an2);
  p.body = angle(p.sh, p.hip, p.an);      // straight body ≈ 180
  p.hipFlex = angle(p.sh, p.hip, p.kn);   // hip angle
  // Is the hip below the shoulder→ankle line (image y grows downward)?
  const dx = p.an.x - p.sh.x;
  if (Math.abs(dx) > 0.05) {
    const yLine = p.sh.y + (p.an.y - p.sh.y) * (p.hip.x - p.sh.x) / dx;
    p.hipBelowLine = p.hip.y > yLine;
  } else p.hipBelowLine = false;
  // Torso lean from vertical (0 = upright)
  p.torsoLean = Math.atan2(Math.abs(p.sh.x - p.hip.x), Math.abs(p.hip.y - p.sh.y) || 1e-6) * 180 / Math.PI;
  p.bothArms = p.el2.v > 0.6 && p.wr2.v > 0.6;
  p.bothLegs = p.kn2.v > 0.6 && p.an2.v > 0.6;
  return p;
}

const lineFault = p => p.body < 155 ? (p.hipBelowLine ? 'hips_sag' : 'hips_high') : null;

export const CHECKS = {
  pushup: {
    kind: 'reps', start: 150, goal: 100, partial: 130, partialCue: 'go_lower',
    metric: p => p.bothArms ? Math.min(p.elbow, p.elbow2) : p.elbow,
    faults: [lineFault],
    tip: 'Phone on the floor 2 m to your side, landscape works best.',
  },
  pike: {
    kind: 'reps', start: 150, goal: 105, partial: 130, partialCue: 'go_lower',
    metric: p => p.elbow,
    faults: [p => p.hipFlex > 125 ? 'pike_hips' : null],
    tip: 'Phone on the floor 2 m to your side.',
  },
  squat: {
    kind: 'reps', start: 155, goal: 100, partial: 135, partialCue: 'go_lower',
    metric: p => p.bothLegs ? Math.min(p.knee, p.knee2) : p.knee,
    faults: [p => p.torsoLean > 60 ? 'chest_up' : null],
    tip: 'Phone at hip height, 2–3 m to your side.',
  },
  row: {
    kind: 'reps', start: 145, goal: 95, partial: 120, partialCue: 'pull_higher',
    metric: p => p.elbow,
    faults: [lineFault],
    tip: 'Phone on the floor to your side, so it sees under the table.',
  },
  pullup: {
    kind: 'reps', start: 145, goal: 80, partial: 115, partialCue: 'pull_higher',
    metric: p => p.bothArms ? Math.max(p.elbow, p.elbow2) : p.elbow,
    topOk: p => p.nose.y < Math.min(p.wr.y, p.wr2.y) + 0.02,
    topCue: 'chin_over',
    faults: [],
    tip: 'Phone 3 m in front of the bar, angled up so it sees your hands.',
  },
  legraise: {
    kind: 'reps', start: 155, goal: 110, partial: 135, partialCue: 'raise_higher',
    metric: p => p.body,
    faults: [p => p.knee < 145 ? 'straight_legs' : null],
    tip: 'Phone on the floor 2 m to your side.',
  },
  plank: {
    kind: 'hold',
    valid: p => lineFault(p),
    tip: 'Phone on the floor 2 m to your side.',
  },
  hollow: {
    kind: 'hold',
    valid: p => p.body > 172 ? 'lift_legs' : p.body < 125 ? 'straight_legs' : p.knee < 145 ? 'straight_legs' : null,
    tip: 'Phone on the floor 2 m to your side.',
  },
  tucksit: {
    kind: 'hold',
    valid: p => (p.an.y > Math.max(p.wr.y, p.hip.y) + 0.02) ? 'feet_up' : null,
    tip: 'Phone on the floor 2 m to your side.',
  },
  lsit: {
    kind: 'hold',
    valid: p => p.knee < 150 ? 'straight_legs' : (p.an.y > p.hip.y + 0.04 ? 'legs_up' : null),
    tip: 'Phone on the floor 2 m to your side.',
  },
  handstand: {
    kind: 'hold',
    valid: p => {
      const inverted = p.wr.y > p.sh.y && p.sh.y > p.hip.y && p.hip.y > p.an.y - 0.02;
      if (!inverted) return 'get_inverted';
      if (p.elbow < 150) return 'lock_arms';
      if (p.body < 160) return 'squeeze_line';
      return null;
    },
    tip: 'Phone 2–3 m to your side, landscape, so your whole body fits upside down.',
  },
  hang: {
    kind: 'hold',
    valid: p => p.wr.y > p.sh.y ? 'get_ready' : (p.elbow < 150 ? 'straight_arms' : null),
    tip: 'Phone 3 m in front of the bar, angled up.',
  },
};

// The landmarks we draw (pairs of indices).
export const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
