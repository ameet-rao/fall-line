import { clamp, clamp01 } from '../util.js'; import { neutralIntent } from '../sim/intent.js';
const GRABS = { KeyG: 'indy', KeyZ: 'indy', KeyX: 'melon', KeyC: 'mute', KeyV: 'stalefish' };
export class Keyboard {
  constructor() { this.k = new Set(); this.u = 0; this.load = 0; this.pop = null; this.id = 1; addEventListener('keydown', (e) => { if (/^(Arrow|Space)/.test(e.code) && this.active) e.preventDefault(); if (e.repeat) return; this.k.add(e.code); }); addEventListener('keyup', (e) => { this.k.delete(e.code); if (e.code === 'Space' && this.active) this.release(); }); addEventListener('blur', () => this.k.clear()); }
  release() { this.pop = { id: ++this.id, power: 0.72 + 0.43 * clamp01(this.load / 0.45) }; this.load = 0; }
  clear() { this.pop = null; this.u = 0; this.load = 0; }
  intent(dt, air) { const d = (...c) => c.some((x) => this.k.has(x)), I = neutralIntent('keys'); const want = (d('ArrowRight', 'KeyD') ? 1 : 0) - (d('ArrowLeft', 'KeyA') ? 1 : 0), rate = want === 0 ? 5.5 : Math.sign(want) !== Math.sign(this.u) ? 7 : 3.4; this.u += clamp(want - this.u, -rate * dt, rate * dt); I.steer = this.u; if (d('Space')) this.load += dt; const tuck = d('ArrowUp', 'KeyW'); I.tuck = tuck && !air ? 1 : 0; I.crouch = d('Space') ? 1 : tuck ? 0.95 : air ? 0.2 : 0.12; I.pop = this.pop; for (const g in GRABS) if (this.k.has(g)) I.grab = GRABS[g]; I.flip = this.k.has('KeyF'); I.brake = d('ArrowDown', 'KeyS'); return I; }
}
