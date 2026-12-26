// Riding physics at a fixed 120 Hz. No rendering, no DOM: takes a PlayerIntent, returns events.
import { PHYS, TRACK, SCORE } from '../config.js';
import { clamp, clamp01, damp, wrapPi, DEG, smooth } from '../util.js';
import { FINISH_S } from './mountain.js';

const HALF = Math.PI;
const nearestHalf = (a) => Math.round(a / HALF) * HALF;

export class Rider {
  constructor(mtn) { this.m = mtn; this.reset(); }
  reset(s = 0, v = PHYS.dropIn) {
    this.s = s; this.x = this.m.centre(s); this.y = this.m.height(this.x, s);
    this.v = v; this.vy = 0; this.psi = Math.atan(this.m.centreSlope(s)); this.yaw = this.psi; // travel direction, board direction
    this.u = 0; this.edge = 0; this.crouch = 0; this.tuck = 0; this.load = 0;
    this.air = false; this.airT = 0; this.airH = 0; this.spin = 0; this.spinRate = 0; this.flipA = 0; this.flips = 0; this.flipV = 0; this.flipping = false; this.flipHeld = false;
    this.grab = null; this.grabT = 0; this.grabName = null; this.switch = false; this.slip = 0; this.skidT = 0; this.skid = 0;
    this.lastPop = -1; this.popT = 9; this.popFlash = 0; this.state = 'ride'; this.crashT = 0; this.landT = 9; this.landHit = 0; this.wobble = 0; this.time = 0; this.finished = false;
    this.uSignT = 0; this.uPeak = 0; this.done = new Set(); this.gotFlags = new Set(); this.crashCause = ''; this.pitch = 0; this.roll = 0; this.safeT = 0; this.dist = 0; this.tAir = 0; this.braking = false; this.takeoffYaw = 0;
    this.stats = { top: 0, air: 0, tuckT: 0, left: 0, right: 0, crashes: 0, pops: 0, landings: 0, clean: 0 };
  }
  ground() { return this.m.height(this.x, this.s); }
  // time until touchdown if nothing changes
  predictAir() {
    let { x, s, y, vy } = this; const dx = Math.sin(this.psi) * this.v, ds = Math.cos(this.psi) * this.v, h = 0.05;
    for (let t = 0; t < 5; t += h) { vy -= PHYS.gAir * h; y += vy * h; x += dx * h; s += ds * h; if (y <= this.m.height(x, s)) return t; }
    return 5;
  }
  _crash(cause, ev) {
    if (this.state !== 'ride' || this.safeT > 0) return;
    this.state = 'crash'; this.crashT = 0; this.crashCause = cause; this.stats.crashes++; this.crashV = Math.min(this.v, 16); this.air = false; this.flipping = false; this.flipA = 0; this.grab = null; this.crashSpin = this.spinRate || (this.u >= 0 ? 4 : -4);
    ev.push({ type: 'crash', cause, x: this.x, s: this.s, v: this.v });
  }
  step(I, dt, ev) {
    this.time += dt; this.popT += dt; this.landT += dt; this.wobble = Math.max(0, this.wobble - dt * 1.6); this.safeT = Math.max(0, this.safeT - dt); this.popFlash = Math.max(0, this.popFlash - dt * 3);
    if (this.state === 'crash') return this._stepCrash(dt, ev);
    const m = this.m, target = clamp(I.steer, -1, 1);
    // --- steer: the intent is already filtered, this only gives the board a little mass
    const old = this.u; this.u = damp(this.u, target, I.source === 'body' ? 32 : 18, dt); this.tuck = damp(this.tuck, I.tuck, 8, dt); this.crouch = damp(this.crouch, clamp01(Math.max(I.crouch, I.tuck)), 14, dt);
    if (I.tuck > 0.5) this.stats.tuckT += dt;
    // snapping edge to edge in under a quarter second skids
    if (Math.abs(this.u) > 0.5) { const sg = Math.sign(this.u); if (this._sg && sg !== this._sg && this.time - this._sgT < 0.2 && !this.air) this.skidT = 0.45; this._sg = sg; this._sgT = this.time; }
    this.skidT = Math.max(0, this.skidT - dt);
    if (this.air) this._stepAir(I, dt, ev); else this._stepSnow(I, dt, ev);
    this._things(ev);
    this.stats.top = Math.max(this.stats.top, this.v);
    if (!this.finished && this.s >= FINISH_S) { this.finished = true; ev.push({ type: 'finish', time: this.time }); }
    return ev;
  }
  _stepSnow(I, dt, ev) {
    const m = this.m, P = PHYS, u = this.u, au = Math.abs(u), x0 = this.x, s0 = this.s, y0 = this.y;
    const sin = Math.sin(this.psi), cos = Math.cos(this.psi), e = 0.6;
    const gx = (m.height(x0 + e, s0) - m.height(x0 - e, s0)) / (2 * e), gs = (m.height(x0, s0 + e) - m.height(x0, s0 - e)) / (2 * e);
    const along = gx * sin + gs * cos, across = gx * cos - gs * sin, ca = 1 / Math.hypot(1, along);
    // --- speed along the slope
    const k = P.dragStand + (P.dragTuck - P.dragStand) * this.tuck;
    let a = -P.g * along * ca - P.mu * P.g * ca - k * this.v * this.v - P.carveDrag * au * this.v;
    const off = Math.abs(x0 - m.centre(s0)) - m.halfWidth(s0); if (off > 0) a -= Math.min(4, off * 0.16) * clamp01((this.v - 6) / 6); // deep snow outside the run
    const skidding = this.skidT > 0; this.skid = damp(this.skid, skidding ? 1 : 0, 10, dt); a -= P.skidDrag * this.skid * this.v;
    this.braking = I.brake || this.finished; if (this.braking) a -= P.brakeDecel * clamp01(this.v / 3 + 0.15) * (this.finished ? 0.62 : 1);
    if (!this.braking && this.v < 6) a = Math.max(a, 2.2); // never get stuck on a flat
    this.v = Math.max(this.braking ? 0 : 2, this.v + a * dt);
    // --- turning: R = v^2 / (A g tan phi)
    const phi = P.maxEdgeDeg * DEG * au; let w = P.grip * P.g * Math.tan(phi) / Math.max(this.v, P.minTurnSpeed) * Math.sign(u);
    w = clamp(w, -P.maxYawRate, P.maxYawRate) * (1 - 0.35 * this.skid);
    const course = Math.atan(m.centreSlope(s0 + this.v * 0.35)), rel = wrapPi(this.psi - course);
    w -= across * P.g / Math.max(this.v, 8) * 0.32 * (1 - 0.6 * au); // the fall line pulls
    w -= rel * (0.35 + TRACK.assist * 1.6) * (1 - smooth(0.05, 0.45, au)); // flat board drifts back down the course
    const lat = x0 - m.centre(s0), hw = m.halfWidth(s0);
    const edgeOut = clamp((Math.abs(lat) - hw * 0.86) / 8, 0, 1.6) * Math.sign(lat); if (edgeOut * rel > -0.35 * Math.abs(edgeOut)) w -= edgeOut * (0.7 + 0.7 * TRACK.assist);
    const K = m.kickers.find((q) => s0 < q.s && s0 > q.s - 75); if (K && au < 0.5) { const du = clamp((K.off - lat) / 10, -1, 1); if (Math.abs(K.off - lat) < 12) w += (du * 0.42 - rel) * TRACK.assist * 1.5 * (1 - au * 2); }
    const maxH = P.maxHeadingDeg * DEG; if (Math.abs(rel) > maxH && Math.sign(rel) === Math.sign(w)) w *= Math.max(0, 1 - (Math.abs(rel) - maxH) * 8);
    this.psi += w * dt; this.turnRate = w;
    this.edge = damp(this.edge, u * P.maxEdgeDeg * DEG * (0.55 + 0.45 * clamp01(this.v / 14)), 18, dt);
    this.load = au * this.v * this.v / 400 + this.skid * 0.6 + (this.braking ? clamp01(this.v / 10) * 0.9 : 0);
    if (Math.abs(this.slip) > 0.001) this.slip = damp(this.slip, 0, 9, dt);
    const brakeYaw = this.braking ? 1.35 * clamp01(this.v / 5) : 0; this.brakeYaw = damp(this.brakeYaw || 0, brakeYaw, 6, dt);
    this.yaw = this.psi + (this.switch ? Math.PI : 0) + this.slip + Math.sign(u || 1) * this.skid * 0.5 + this.brakeYaw;
    // --- move
    const step = this.v * ca * dt; this.x += Math.sin(this.psi) * step; this.s += Math.cos(this.psi) * step; this.dist += step;
    const lim = hw + 26, L = this.x - m.centre(this.s); if (Math.abs(L) > lim) { this.x = m.centre(this.s) + Math.sign(L) * lim; if (Math.sign(rel) === Math.sign(L)) { this.psi -= rel * Math.min(1, dt * 5); this.v *= 1 - dt * 0.8; } }
    const yg = m.height(this.x, this.s), vg = (yg - y0) / dt;
    // --- pop
    const pop = I.pop && I.pop.id !== this.lastPop ? I.pop : null; if (I.pop) this.lastPop = I.pop.id;
    if (pop && this.popT > 0.5 && !this.finished) {
      this.popT = 0; this.popFlash = 1; this.stats.pops++; this._takeoff(Math.max(vg, this.vyS ?? vg) + P.popSpeed * clamp(pop.power, 0.6, 1.15), I, ev, true); return;
    }
    // --- leave the ground when it drops away faster than gravity can follow
    const prev = this.vyS ?? vg; const ballistic = prev - P.g * 1.7 * dt; this.vyS = damp(prev, vg, 60, dt);
    if (vg < ballistic - 0.9 && this.v > 7) { this._takeoff(prev, I, ev, false); return; }
    this.y = yg; this.vy = vg; this.airH = 0;
    if (au > 0.35 && this.v > 5) this.stats[u < 0 ? 'left' : 'right'] += dt;
  }
  _takeoff(vy, I, ev, popped) {
    this.air = true; this.airT = 0; this.vy = vy; this.vyS = undefined; this.spin = 0; this.spinRate = 0; this.flipA = 0; this.flips = 0; this.flipping = false; this.grab = null; this.grabT = 0; this.grabName = null; this.startYaw = this.psi + (this.switch ? Math.PI : 0); this.slip = 0; this.brakeYaw = 0; this.maxH = 0; this.edgeAir = this.edge; this.uArm = Math.abs(this.u) > 0.45 ? 0 : 1;
    this.y += Math.max(0, vy) * 0.004; this.tAir = this.predictAir(); ev.push({ type: popped ? 'pop' : 'takeoff', vy, tAir: this.tAir, kicker: !!this.m.kickers.find((k) => Math.abs(this.s - k.s) < 5) });
  }
  _stepAir(I, dt, ev) {
    const P = PHYS, u = this.u; this.airT += dt; this.load = 0; this.skid = 0;
    // a pop just after the lip still counts: body tracking is late by nature
    if (I.pop && I.pop.id !== this.lastPop) { this.lastPop = I.pop.id; if (this.airT < 0.22 && this.popT > 0.5) { this.popT = 0; this.popFlash = 1; this.stats.pops++; this.vy += P.popSpeed * clamp(I.pop.power, 0.6, 1.15); this.tAir = this.airT + this.predictAir(); ev.push({ type: 'pop', late: true, vy: this.vy, tAir: this.tAir }); } }
    this.vy -= P.gAir * dt; this.y += this.vy * dt; const step = this.v * dt; this.x += Math.sin(this.psi) * step; this.s += Math.cos(this.psi) * step; this.dist += step;
    const yg = this.ground(); this.airH = this.y - yg; this.maxH = Math.max(this.maxH, this.airH);
    // --- spin. Small leans do nothing so nobody drifts sideways by accident.
    const us = Math.sign(u) * clamp01((Math.abs(u) - 0.22) / 0.6); let rate = us * P.spinDegPerS * DEG;
    const left = this.tAir - this.airT;
    const near = nearestHalf(this.spin), miss = near - this.spin;
    if (left < P.snapWindowS && Math.abs(miss) < P.snapDeg * DEG) { this.spin += miss * Math.min(1, dt * 14); rate = 0; }
    else if (Math.abs(us) < 0.05 && Math.abs(miss) < 1.0) { rate = clamp(miss * 6, -3.2, 3.2); }
    this.spinRate = damp(this.spinRate, rate, 13, dt); this.spin += this.spinRate * dt; this.yaw = this.startYaw + this.spin;
    // --- flip: one full turn sized to the time in the air
    const wantFlip = I.flip && !this.flipHeld; this.flipHeld = I.flip;
    if (wantFlip && !this.flipping && left > 0.55) { this.flipping = true; this.flipFrom = this.flips * 2 * Math.PI; this.flipV = 2 * Math.PI / clamp(left * 0.86, 0.6, 1.35); }
    if (this.flipping) { this.flipA += this.flipV * dt; if (this.flipA >= this.flipFrom + 2 * Math.PI) { this.flips++; this.flipA = this.flips * 2 * Math.PI; this.flipping = false; } }
    // --- grab
    if (I.grab && left > 0.12) { if (!this.grab) ev.push({ type: 'grab', name: I.grab }); this.grab = I.grab; this.grabT += dt; if (this.grabName !== I.grab && (!this.grabName || I.grab !== 'generic')) this.grabName = I.grab; } else this.grab = null;
    this.edge = damp(this.edge, u * 0.35, 8, dt);
    if (this.y <= yg && this.airT > 0.04) this._land(I, yg, ev);
    this.stats.air = Math.max(this.stats.air, this.airT);
  }
  _land(I, yg, ev) {
    const m = this.m, e = 0.5, sin = Math.sin(this.psi), cos = Math.cos(this.psi), dh = (m.height(this.x + sin * e, this.s + cos * e) - m.height(this.x - sin * e, this.s - cos * e)) / (2 * e);
    const impact = Math.max(0, dh * this.v - this.vy) / Math.hypot(1, dh); this.y = yg; this.air = false; this.vyS = dh * this.v; this.landT = 0; this.landHit = clamp01(impact / 11);
    const half = Math.round(this.spin / HALF), off = Math.abs(this.spin - half * HALF) / DEG; const flipOff = this.flipping ? Math.abs(wrapPi(this.flipA)) / DEG : 0;
    const angle = Math.max(off, flipOff > 25 ? flipOff : 0), bonus = this.crouch > 0.3 ? SCORE.crouchBonusDeg : 0, L = SCORE.landing;
    const quality = angle <= L.stomped[0] + bonus ? 'stomped' : angle <= L.clean[0] + bonus ? 'clean' : angle <= L.sketchy[0] + bonus ? 'sketchy' : 'crash';
    const info = { type: 'land', quality, angle, half: Math.abs(half), dir: Math.sign(half), flips: this.flips + (this.flipping && flipOff <= 50 ? 1 : 0), grab: this.grabT > 0.08 ? this.grabName : null, grabT: this.grabT, air: this.airT, height: this.maxH, impact, x: this.x, s: this.s };
    this.airH = 0; this.flipping = false; this.flipA = 0; this.grab = null; const airT = this.airT; this.airT = 0;
    if (quality === 'crash') { info.half = 0; ev.push(info); this._crash('landing', ev); return; }
    this.stats.landings += airT > 0.4 ? 1 : 0; this.stats.clean += airT > 0.4 && quality !== 'sketchy' ? 1 : 0;
    if (half % 2) this.switch = !this.switch; this.slip = (this.spin - half * HALF); this.spin = 0; this.spinRate = 0; if (quality === 'sketchy') { this.wobble = 1; this.v *= 0.9; } this.v *= 1 - 0.05 * this.landHit; ev.push(info);
  }
  _stepCrash(dt, ev) {
    const m = this.m; this.crashT += dt; const T = PHYS.crashS, t = this.crashT / T;
    const vv = this.crashV * Math.max(0, 1 - t * 1.5); this.v = vv; const home = wrapPi(Math.atan2(m.centre(this.s + 12) - this.x, 12) - this.psi); this.psi += home * dt * 1.2;
    this.x += Math.sin(this.psi) * vv * dt; this.s += Math.cos(this.psi) * vv * dt; this.y = this.ground(); this.load = vv > 2 ? 0.8 : 0; this.edge = damp(this.edge, 0, 6, dt); this.u = damp(this.u, 0, 6, dt);
    if (this.crashT >= T) { this.state = 'ride'; this.v = PHYS.crashOut; this.safeT = 1.6; this.vyS = undefined; this.yaw = this.psi; this.switch = false; this.slip = 0; this.landT = 9; ev.push({ type: 'recover' }); }
    return ev;
  }
  _things(ev) {
    for (const o of this.m.near(this.s)) {
      const dx = o.x - this.x, ds = o.s - this.s, d = Math.hypot(dx, ds); if (d > 7) continue; const top = o.type === 'tree' ? o.h * 0.8 : o.type === 'rock' ? o.r * 0.75 : 12;
      const gap = d - o.r - 0.3, above = this.y - o.y > top;
      if (!above && gap < 0) { if (this.v > 6 && this.state === 'ride' && this.safeT <= 0) { this._crash(o.type, ev); this.x -= Math.sign(dx || 1) * (0.6 - gap); } }
      else if (!above && gap < 0.45 && o.type === 'tree') { if (!this.wobble && this.safeT <= 0) { this.wobble = 0.8; ev.push({ type: 'brush', o }); } }
      if (gap < SCORE.nearDist && !above) { if (!this._cand) this._cand = new Map(); this._cand.set(o.id, o); }
    }
    if (this._cand) for (const [id, o] of this._cand) if (this.s > o.s + 0.8) { this._cand.delete(id); if (this.state === 'ride' && this.v > SCORE.nearMinSpeed && !this.done.has(id)) { this.done.add(id); ev.push({ type: 'near', o }); } }
    for (const f of this.m.flags) { if (Math.abs(f.s - this.s) > 2.2 || this.gotFlags.has(f.id)) continue; if (Math.abs(f.x - this.x) < 2.1 && this.y - f.y < 4) { this.gotFlags.add(f.id); ev.push({ type: 'flag', f }); } }
  }
}
