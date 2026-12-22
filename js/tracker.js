// Rep counting / hold timing state machine on top of a check from checks.js.
import { CHECKS, CUES, buildPose } from './checks.js';

const MV = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

let landmarkerPromise = null;
export function loadLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FilesetResolver, PoseLandmarker } = await import(MV + '/vision_bundle.mjs');
      const fileset = await FilesetResolver.forVisionTasks(MV + '/wasm');
      const make = delegate => PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'VIDEO', numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      try { return await make('GPU'); } catch (e) { console.warn('GPU failed, using CPU', e); return await make('CPU'); }
    })();
    landmarkerPromise.catch(() => { landmarkerPromise = null; });
  }
  return landmarkerPromise;
}

// ---- Voice ----
// onCue / onEvent are set by the app so Tink can say things in her own words.
export const voice = {
  enabled: true,
  last: {},
  voiceName: null,
  onCue: null,
  onEvent: null,
  unlock() {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0; speechSynthesis.speak(u);
  },
  voices() {
    if (!('speechSynthesis' in window)) return [];
    return speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
  },
  pickVoice() {
    const vs = this.voices();
    if (this.voiceName) { const v = vs.find(v => v.name === this.voiceName); if (v) return v; }
    return vs.find(v => /premium/i.test(v.name)) || vs.find(v => /enhanced/i.test(v.name))
      || vs.find(v => /samantha|karen|moira|tessa|serena/i.test(v.name)) || vs[0] || null;
  },
  say(text, { key = text, gap = 3500, interrupt = false } = {}) {
    if (!this.enabled || !('speechSynthesis' in window)) return;
    const now = performance.now();
    if (this.last[key] && now - this.last[key] < gap) return;
    this.last[key] = now;
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = this.pickVoice(); if (v) u.voice = v;
    u.rate = 1.08; u.pitch = 1.25;
    speechSynthesis.speak(u);
  },
  cue(key, gap = 3500) {
    const now = performance.now();
    const k = 'cue:' + key;
    if (this.last[k] && now - this.last[k] < gap) return;
    this.last[k] = now;
    if (this.onCue) this.onCue(key); else if (CUES[key]) this.say(CUES[key], { key, gap: 0 });
  },
  event(name, fallback) {
    if (this.onEvent) this.onEvent(name); else if (fallback) this.say(fallback, { key: name });
  },
};

// ---- Tracker ----
export class Tracker {
  constructor(checkId, { target = 0, sayCounts = true } = {}) {
    this.check = CHECKS[checkId];
    this.target = target;          // reps max, or hold seconds max
    this.sayCounts = sayCounts;
    this.reps = 0; this.partials = 0; this.repScores = [];
    this.state = 'waiting';        // reps: waiting -> top -> moving ; hold: waiting -> holding
    this.smooth = null;
    this.repFrames = 0; this.faultFrames = {}; this.repMin = 999;
    this.liveFault = null; this.liveFaultSince = 0;
    this.lastSeen = performance.now(); this.lastRepAt = 0;
    this.goodMs = 0; this.badMs = 0; this.badSince = 0; this.started = false; this.lastT = 0;
    this.announced = {};
    this.status = { ok: true, cue: null, msg: 'Get in position' };
    this.done = false;
  }

  // Called each frame with MediaPipe landmarks (or null). Returns current status.
  update(lm, aspect, t) {
    const dt = this.lastT ? Math.min(t - this.lastT, 200) : 0;
    this.lastT = t;
    if (!lm) return this._unseen(t, dt);
    const p = buildPose(lm, aspect);
    if (p.vis < 0.5) return this._unseen(t, dt);
    this.lastSeen = t;
    return this.check.kind === 'reps' ? this._reps(p, t) : this._hold(p, t, dt);
  }

  _unseen(t, dt) {
    if (this.check.kind === 'hold' && this.state === 'holding') this._holdBad(t, dt, 'not_visible');
    if (t - this.lastSeen > 1500) voice.cue('not_visible', 7000);
    this.status = { ok: false, cue: 'not_visible', msg: 'Can\'t see you' };
    return this.status;
  }

  _reps(p, t) {
    const c = this.check;
    const raw = c.metric(p);
    this.smooth = this.smooth == null ? raw : this.smooth * 0.5 + raw * 0.5;
    const m = this.smooth;

    if (this.state === 'waiting') {
      if (m >= c.start) { this.state = 'top'; voice.event('go', 'Go!'); }
      this.status = { ok: true, cue: null, msg: this.state === 'top' ? 'Go!' : 'Get into the start position' };
      return this.status;
    }

    // Frame-level fault detection
    let fault = null;
    for (const f of c.faults) { fault = f(p); if (fault) break; }
    if (fault) {
      if (this.liveFault !== fault) { this.liveFault = fault; this.liveFaultSince = t; }
      else if (t - this.liveFaultSince > 700) voice.cue(fault);
    } else this.liveFault = null;

    if (this.state === 'top') {
      if (m < c.start - 8) { this.state = 'moving'; this.repFrames = 0; this.faultFrames = {}; this.repMin = m; this.reachedTop = false; }
    }
    if (this.state === 'moving') {
      this.repFrames++;
      if (fault) this.faultFrames[fault] = (this.faultFrames[fault] || 0) + 1;
      this.repMin = Math.min(this.repMin, m);
      if (m <= c.goal && (!c.topOk || c.topOk(p))) this.reachedTop = true;
      if (m >= c.start) this._finishRep(t);
    }
    this.status = { ok: !fault, cue: fault, msg: fault ? CUES[fault] : (this.state === 'moving' ? '' : '') };
    return this.status;
  }

  _finishRep(t) {
    const c = this.check;
    this.state = 'top';
    if (this.repFrames < 4) return; // jitter
    if (this.reachedTop) {
      let score = 100;
      for (const [k, n] of Object.entries(this.faultFrames)) {
        if (n / this.repFrames > 0.25) { score -= 25; voice.cue(k, 2000); }
      }
      score = Math.max(0, score);
      this.reps++; this.repScores.push(score); this.lastRepAt = t;
      if (this.sayCounts) voice.say(String(this.reps), { key: 'rep' + this.reps, gap: 0 });
      if (this.target && this.reps === this.target) voice.event('target', 'Target reached!');
    } else if (this.repMin < c.partial) {
      this.partials++;
      const cue = (c.topOk && this.repMin <= c.goal) ? c.topCue : c.partialCue;
      voice.cue(cue, 1500);
    }
  }

  _hold(p, t, dt) {
    const cue = this.check.valid(p);
    if (!cue) {
      if (this.state !== 'holding') { this.state = 'holding'; voice.event('hold', 'Hold!'); }
      this.started = true;
      this.goodMs += dt; this.badSince = 0;
      const s = Math.floor(this.goodMs / 1000);
      if (this.target && s >= this.target && !this.announced.max) { this.announced.max = true; voice.event('holdTarget', 'Target reached!'); }
      else if (s > 0 && s % 10 === 0 && !this.announced[s]) { this.announced[s] = true; voice.say(String(s), { key: 's' + s, gap: 0 }); }
      this.status = { ok: true, cue: null, msg: 'Holding' };
    } else {
      if (this.state === 'holding') this._holdBad(t, dt, cue);
      else if (cue !== 'get_inverted' && cue !== 'get_ready') voice.cue(cue, 5000);
      this.status = { ok: false, cue, msg: CUES[cue] };
    }
    return this.status;
  }

  _holdBad(t, dt, cue) {
    this.badMs += dt;
    if (!this.badSince) this.badSince = t;
    if (t - this.badSince > 800) voice.cue(cue);
    // Auto-finish if they've clearly dropped out of the hold for 4 seconds
    if (this.started && this.goodMs > 3000 && t - this.badSince > 4000) this.done = true;
  }

  // Seconds (holds) or reps
  get value() { return this.check.kind === 'hold' ? Math.floor(this.goodMs / 1000) : this.reps; }

  get score() {
    if (this.check.kind === 'hold') {
      const tot = this.goodMs + this.badMs;
      return tot ? Math.round(100 * this.goodMs / tot) : 0;
    }
    if (!this.repScores.length) return 0;
    // partial reps also pull the score down
    const sum = this.repScores.reduce((a, b) => a + b, 0) + this.partials * 40;
    return Math.round(sum / (this.repScores.length + this.partials));
  }
}
