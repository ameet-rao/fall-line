// The point system: pure functions plus one combo object. Never sees where the input came from.
import { SCORE as S } from '../config.js';
import { rng } from '../util.js';

export const GRABS = { indy: 'Indy', mute: 'Mute', melon: 'Melon', stalefish: 'Stalefish', generic: 'Grab' };
export const LANDING = { stomped: 'Stomped', clean: 'Clean', sketchy: 'Sketchy', crash: 'Crash' };

export const spinPoints = (half) => 50 * half * (half + 3);
export const grabPoints = (t) => S.grabBase + S.grabPerS * Math.min(t, S.grabMaxS);
export const airPoints = (t) => Math.max(0, t - S.airFree) * S.airPerS;
export const repeatFactor = (k) => Math.max(S.repeatFloor, Math.pow(S.repeat, k - 1));
export const multiplier = (n) => Math.min(S.comboMax, 1 + S.comboStep * n);
export const landingFactor = (q) => (S.landing[q] ? S.landing[q][1] : 0);
export const trickPoints = ({ half = 0, flips = 0, grab = null, grabT = 0, air = 0, quality = 'clean', k = 1 }) =>
  (spinPoints(half) + flips * S.flip + (grab ? grabPoints(grabT) : 0) + airPoints(air)) * landingFactor(quality) * repeatFactor(k);
export const trickName = ({ half = 0, flips = 0, grab = null }) => {
  const p = []; if (flips) p.push(flips > 1 ? 'Double backflip' : 'Backflip'); if (half) p.push(String(half * 180)); if (grab) p.push(GRABS[grab]); return p.join(' ') || 'Air';
};
export const medalFor = (score) => { const m = S.medals; return score >= m.platinum ? 'platinum' : score >= m.gold ? 'gold' : score >= m.silver ? 'silver' : score >= m.bronze ? 'bronze' : null; };
export const xpFor = (level) => 10000 * Math.pow(level, 1.8);
export const levelFor = (xp) => Math.floor(Math.pow(Math.max(0, xp) / 10000, 1 / 1.8));

const GOALS = [
  { id: 'melon', text: 'Land a Melon', n: 1, on: (e) => e.trick && e.grab === 'melon', body: true },
  { id: 'indy', text: 'Land an Indy', n: 1, on: (e) => e.trick && e.grab === 'indy', body: true },
  { id: 'grab3', text: 'Grab on 3 jumps', n: 3, on: (e) => e.trick && e.grab },
  { id: 'link8', text: 'Link 8 turns', n: 8, set: (st) => st.linkBest },
  { id: 'near5', text: 'Pass 5 trees or rocks close', n: 5, on: (e) => e.near },
  { id: 'spin360', text: 'Land a 360', n: 1, on: (e) => e.trick && e.half >= 2 },
  { id: 'spin540', text: 'Land a 540', n: 1, on: (e) => e.trick && e.half >= 3 },
  { id: 'flags12', text: 'Collect 12 sun flags', n: 12, on: (e) => e.flag },
  { id: 'stomp4', text: 'Stomp 4 landings', n: 4, on: (e) => e.trick && e.quality === 'stomped' },
  { id: 'air2', text: 'Stay in the air for 2 seconds', n: 1, on: (e) => e.trick && e.air >= 2 },
  { id: 'fast', text: 'Reach 60 mph', n: 60, set: (st) => st.top * 2.237 },
  { id: 'combo3', text: 'Build a ×3 combo', n: 3, set: (st) => st.multBest },
  { id: 'flip', text: 'Land a backflip', n: 1, on: (e) => e.trick && e.flips > 0 },
  { id: 'clean', text: 'Reach The Spire without falling', n: 1, on: (e) => e.area === 2 && e.crashes === 0 },
];
export function pickGoals(seed) { const r = rng(seed), l = GOALS.slice(), o = []; while (o.length < 3) o.push({ ...l.splice(Math.floor(r() * l.length), 1)[0], have: 0, done: false }); return o; }

export class Score {
  constructor(goals = []) {
    this.total = 0; this.pot = 0; this.moves = 0; this.timer = 0; this.active = false; this.chain = 0; this.carveT = 0; this.carveSide = 0; this.carveAcc = 0; this.lastTurnEnd = -9; this.lastSide = 0; this.t = 0; this.used = new Map(); this.goals = goals; this.frozen = false; this.skidOut = false;
    this.by = { carve: 0, link: 0, trick: 0, near: 0, speed: 0, powder: 0, flag: 0, combo: 0, goal: 0 }; // raw points by type; combo = what the multiplier added
    this.st = { linkBest: 0, multBest: 1, comboBest: 0, top: 0, bestTrick: null, tricks: 0, nears: 0 }; this.events = [];
  }
  get mult() { return multiplier(this.moves); }
  _add(type, pts, move) { this.pot += pts; this._pots = this._pots || {}; this._pots[type] = (this._pots[type] || 0) + pts; if (move) { this.moves++; this.st.multBest = Math.max(this.st.multBest, this.mult); this.events.push({ type: 'step', n: this.moves, mult: this.mult }); } this.active = true; this.timer = S.comboHoldS; }
  _goal(e) { for (const g of this.goals) { if (g.done) continue; if (g.on && g.on(e)) g.have++; if (g.set) g.have = Math.max(g.have, Math.min(g.n, g.set(this.st))); if (g.have >= g.n) { g.done = true; g.have = g.n; this.total += S.goal; this.by.goal += S.goal; this.events.push({ type: 'goal', text: g.text }); } } }
  // one physics tick on the snow
  ride(dt, { u, v, skid = false, powder = false }) {
    if (this.frozen) return; this.t += dt; this.st.top = Math.max(this.st.top, v); const au = Math.abs(u), side = Math.sign(u);
    if (au >= S.carveMin && !skid && v > 4) {
      if (this.carveSide !== side) { this._endCarve(); this.carveSide = side; this.carveT = 0; }
      this.carveT += dt; this._add('carve', S.carve * au * Math.min(v / 20, 2) * dt, false);
      if (this.carveT >= 0.4 && !this.counted) { this.counted = true; this.moves++; this.st.multBest = Math.max(this.st.multBest, this.mult); this.events.push({ type: 'step', n: this.moves, mult: this.mult });
        if (this.lastSide && this.lastSide !== side && this.t - this.carveT - this.lastTurnEnd <= S.linkWindowS) { this.chain++; const p = Math.min(S.linkMax, S.link * this.chain); this._add('link', p, false); this.st.linkBest = Math.max(this.st.linkBest, this.chain + 1); this.events.push({ type: 'link', n: this.chain + 1, pts: p }); } else this.chain = 0; }
    } else { if (this.carveSide) this._endCarve(); if (skid) { this.chain = 0; this.lastSide = 0; } }
    if (v > S.speedOver) { const p = S.speedRate * (v - S.speedOver) * dt; this._add('speed', p, false); }
    if (powder && v > 5) { const p = S.powder * dt; if (this.active) { this.pot += p; this._pots.powder = (this._pots.powder || 0) + p; } else { this.total += p; this.by.powder += p; } } // powder never holds a combo open, or it would never bank
    if (this.active && !this.carveSide && v <= S.speedOver) { this.timer -= dt; if (this.timer <= 0) this.bank(); }
    this._goal({});
  }
  air(dt) { if (this.frozen) return; this.t += dt; this.lastTurnEnd += dt; if (this.carveSide) this._endCarve(); } // the combo clock stops in the air
  _endCarve() { if (this.counted) { this.lastSide = this.carveSide; this.lastTurnEnd = this.t; } this.carveSide = 0; this.carveT = 0; this.counted = false; }
  trick(L) {
    const real = L.half || L.flips || L.grab; if (!real && L.air < 0.6) return null; const name = trickName(L), key = name; const k = (this.used.get(key) || 0) + 1; this.used.set(key, k);
    const pts = trickPoints({ ...L, k }); this._add('trick', pts, true); this.st.tricks++; const e = { trick: true, ...L, name, pts, k }; if (!this.st.bestTrick || pts > this.st.bestTrick.pts) this.st.bestTrick = { name, pts, quality: L.quality, air: L.air, at: L.at }; this.events.push({ type: 'trick', name, quality: L.quality, pts, best: this.st.bestTrick.pts === pts }); this._goal(e); return e;
  }
  near() { this._add('near', S.nearMiss, true); this.st.nears++; this.events.push({ type: 'near', pts: S.nearMiss }); this._goal({ near: true }); }
  flag() { this._add('flag', S.flag, false); this.events.push({ type: 'flag', pts: S.flag }); this._goal({ flag: true }); }
  area(i, crashes) { this._goal({ area: i, crashes }); }
  bank() {
    if (!this.active) return 0; const b = this.pot * this.mult; for (const k in this._pots) this.by[k] += this._pots[k]; this.by.combo += b - this.pot; this.total += b; this.st.comboBest = Math.max(this.st.comboBest, b); this.events.push({ type: 'bank', pts: b, mult: this.mult }); this._clear(); return b;
  }
  crash() { this._endCarve(); this.chain = 0; this.lastSide = 0; if (!this.active) return 0; const b = this.pot * S.crashKeep; for (const k in this._pots) this.by[k] += this._pots[k] * S.crashKeep; this.total += b; this.events.push({ type: 'lost', pts: b }); this._clear(); return b; }
  _clear() { this.pot = 0; this._pots = {}; this.moves = 0; this.timer = 0; this.active = false; }
  drain() { const e = this.events; this.events = []; return e; }
}
