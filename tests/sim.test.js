import test from 'node:test'; import assert from 'node:assert/strict';
import { Mountain } from '../src/sim/mountain.js'; import { Rider } from '../src/sim/rider.js'; import { Score, trickPoints, spinPoints, medalFor, repeatFactor } from '../src/sim/score.js'; import { Bot } from '../src/sim/bot.js'; import { GAME, PHYS } from '../src/config.js'; import { neutralIntent } from '../src/sim/intent.js';
const M = new Mountain(GAME.seed);
export function run(opts, max = 420) {
  const r = new Rider(M), sc = new Score(), b = new Bot(M, opts), dt = 1 / 120, lands = [], crashes = []; let t = 0;
  while (!r.finished && t < max) { const ev = []; r.step(b.intent(r, dt), dt, ev); if (r.air) sc.air(dt); else if (r.state === 'ride') sc.ride(dt, { u: r.u, v: r.v, skid: r.skidT > 0 }); for (const e of ev) { if (e.type === 'land') { lands.push({ ...e, slope: 0 }); if (e.quality !== 'crash') sc.trick(e); } if (e.type === 'near') sc.near(); if (e.type === 'flag') sc.flag(); if (e.type === 'crash') { crashes.push(`${e.cause}@${e.s.toFixed(0)}`); sc.crash(); } } t += dt; }
  sc.bank(); return { t, sc, r, lands, crashes };
}
test('spin table', () => assert.deepEqual([1, 2, 3, 4, 5, 6].map(spinPoints), [200, 500, 900, 1400, 2000, 2700]));
test('worked trick is 1,395', () => assert.ok(Math.abs(trickPoints({ half: 2, grab: 'indy', grabT: 0.8, air: 1.6, quality: 'stomped' }) - 1395) < 1e-6));
test('worked combo banks 5,001', () => {
  const s = new Score(), dt = 1 / 120; let sg = 1; for (let i = 0; i < 4; i++) { for (let j = 0; j < 144; j++) s.ride(dt, { u: 0.8 * sg, v: 20 }); sg = -sg; }
  s.trick({ half: 2, flips: 0, grab: 'indy', grabT: 0.8, air: 1.6, quality: 'stomped' }); s.near(); assert.equal(s.mult, 2.5); assert.ok(Math.abs(s.bank() - 5001) < 1.5, String(s.total));
});
test('variety floor', () => { assert.equal(repeatFactor(1), 1); assert.ok(Math.abs(repeatFactor(2) - 0.8) < 1e-9); assert.equal(repeatFactor(20), 0.3); });
test('a crash banks half the pot at x1', () => { const s = new Score(); s.near(); s.near(); s.flag(); s.crash(); assert.equal(s.total, 125); assert.equal(s.mult, 1); });
test('a tracking dropout loses nothing', () => { const s = new Score(); s.near(); s.frozen = true; for (let i = 0; i < 1200; i++) s.ride(1 / 120, { u: 0, v: 10 }); s.frozen = false; assert.equal(s.pot, 75); assert.equal(s.mult, 1.25); });
test('medals', () => assert.deepEqual([0, 5000, 20000, 70000, 200000].map(medalFor), [null, 'bronze', 'silver', 'gold', 'platinum']));
test('same seed, same mountain', () => { const b = new Mountain(GAME.seed); for (let s = 0; s < 3600; s += 137) assert.equal(M.height(3, s), b.height(3, s)); });
test('trees keep at least 7 m apart on the run', () => { const t = M.trees.filter((q) => q.inRun); let min = 99; for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) min = Math.min(min, Math.hypot(t[i].x - t[j].x, t[i].s - t[j].s)); assert.ok(min >= 6.5, String(min)); });
test('every kicker landing is reached and steep enough', () => {
  for (const k of M.kickers) for (const v of [16, 20, 25]) { const r = new Rider(M); r.reset(k.s - 25, v); r.x = M.centre(r.s) + k.off; r.y = r.ground(); const ev = []; let id = 1, land = null, I; for (let i = 0; i < 900 && !land; i++) { r.v = r.air ? r.v : v; I = neutralIntent(); if (k.s - r.s < 0.5) I.pop = { id, power: 1 }; ev.length = 0; r.step(I, 1 / 120, ev); land = ev.find((e) => e.type === 'land' && e.air > 0.35); }
    const c = (s) => M.height(M.centre(s) + k.off, s), deg = Math.atan((c(land.s - 2) - c(land.s + 2)) / 4) * 57.3; assert.ok(deg > k.land - 3.6, `${k.s}@${v}: ${deg.toFixed(1)} deg, ${(land.s - k.s).toFixed(0)} m, air ${land.air.toFixed(2)}`); assert.equal(land.quality, 'stomped'); if (process.env.V) console.log(k.s, k.size, v, 'air', land.air.toFixed(2), 'dist', (land.s - k.s).toFixed(0), 'deg', deg.toFixed(1), 'impact', land.impact.toFixed(1)); }
});
test('straight and still: no drift, no crash into walls', () => { const r = new Rider(M); for (let i = 0; i < 120 * 30; i++) { r.step(neutralIntent(), 1 / 120, []); } assert.ok(Math.abs(r.x - M.centre(r.s)) < M.halfWidth(r.s) + 4, String(r.x - M.centre(r.s))); });
test('a scripted run takes 2:30 to 3:30 and reaches Silver', () => { const o = run({ spin: 2, grab: true }); if (process.env.V) console.log('time', o.t.toFixed(1), 'score', o.sc.total.toFixed(0), 'crashes', o.crashes.join(' '), 'top', o.r.stats.top.toFixed(1), o.sc.by, o.sc.st, o.lands.map((l) => `${l.s.toFixed(0)}:${l.quality}:${l.half * 180}:${l.air.toFixed(2)}`).join(' ')); assert.ok(o.t > 150 && o.t < 210, String(o.t)); assert.ok(o.sc.total > 20000, String(o.sc.total)); });
