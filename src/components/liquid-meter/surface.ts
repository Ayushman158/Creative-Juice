/*
  A small 1D liquid surface: a row of columns joined by springs. Pushes at
  one point travel along the surface as ripples, bounce back from the ends
  and die down. Classic "water" simulation, run only while something is
  happening; at rest it stops completely.
*/

export interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export interface SurfaceTuning {
  /** Upward push at the front per step, at full flow. */
  surge: number;
  /** Strength of the random chop near the front. */
  chop: number;
  /** Droplets per second at full flow (0 = none). */
  dropRate: number;
}

// Low spread keeps ripples sharp as they travel; low damping lets them run.
const TENSION = 0.03;
const DAMPING = 0.02;
const SPREAD = 0.1;
const PASSES = 2;
const GRAVITY = 1500; // px/s² — strong, so droplets hop inside the air gap

export class Surface {
  n: number;
  spacing: number;
  /** How far the surface may rise (px) before it hits the top of the tube. */
  headroom: number;
  depth: number;
  h: Float32Array;
  v: Float32Array;
  drops: Drop[] = [];
  private lD: Float32Array;
  private rD: Float32Array;
  private dropClock = 0;

  constructor(n: number, spacing: number, headroom: number, depth: number) {
    this.n = n;
    this.spacing = spacing;
    this.headroom = headroom;
    this.depth = depth;
    this.h = new Float32Array(n);
    this.v = new Float32Array(n);
    this.lD = new Float32Array(n);
    this.rD = new Float32Array(n);
  }

  /** One fixed 1/60 s step. `flow` is 0..1, how hard juice is pouring in. */
  step(flow: number, t: SurfaceTuning) {
    const { h, v, n, lD, rD } = this;
    // Pouring pushes the front up and roughs up the water behind it.
    if (flow > 0) {
      for (let i = n - 3; i < n; i++) v[i] -= t.surge * flow * (0.5 + 0.5 * ((i - (n - 3)) / 2));
      // Chop: kicks near the front most of the time, sometimes further back.
      if (Math.random() < 0.6) {
        const reach = Math.random() < 0.75 ? 0.2 : 0.7;
        const i = n - 2 - Math.floor(Math.random() * Math.max(2, n * reach));
        v[i] += t.chop * flow * (Math.random() < 0.5 ? -1 : 0.7) * (0.6 + Math.random());
      }
    }
    // Once the pour stops, the surface settles faster (it is no longer being stirred).
    const damping = flow > 0 ? DAMPING : DAMPING + 0.035;
    for (let i = 0; i < n; i++) {
      v[i] += -TENSION * h[i] - damping * v[i];
      h[i] += v[i];
    }
    for (let p = 0; p < PASSES; p++) {
      for (let i = 0; i < n; i++) {
        if (i > 0) {
          lD[i] = SPREAD * (h[i] - h[i - 1]);
          v[i - 1] += lD[i];
        }
        if (i < n - 1) {
          rD[i] = SPREAD * (h[i] - h[i + 1]);
          v[i + 1] += rD[i];
        }
      }
      for (let i = 0; i < n; i++) {
        if (i > 0) h[i - 1] += lD[i];
        if (i < n - 1) h[i + 1] += rD[i];
      }
    }
    for (let i = 0; i < n; i++) h[i] = Math.max(-this.headroom, Math.min(this.depth, h[i]));

    // Droplets leap off the front, arc, and splash back in.
    const dt = 1 / 60;
    if (t.dropRate > 0 && flow > 0.35) {
      this.dropClock += dt * t.dropRate * flow;
      while (this.dropClock >= 1 && this.drops.length < 10) {
        this.dropClock -= 1;
        const x = (n - 1 - Math.random() * 3) * this.spacing;
        this.drops.push({
          x,
          y: this.heightAt(x) - 1,
          vx: -70 + Math.random() * 130,
          vy: -(85 + Math.random() * 60),
          r: 2 + Math.random() * 1.4,
        });
      }
    }
    for (let k = this.drops.length - 1; k >= 0; k--) {
      const d = this.drops[k];
      d.vy += GRAVITY * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const max = (n - 1) * this.spacing;
      if (d.x < 0 || d.x > max) {
        this.drops.splice(k, 1);
        continue;
      }
      if (d.vy > 0 && d.y >= this.heightAt(d.x)) {
        // Splash: a dip where it lands, a little rise either side.
        const i = Math.round(d.x / this.spacing);
        v[i] += 1.1 * d.r;
        if (i > 0) v[i - 1] -= 0.35 * d.r;
        if (i < n - 1) v[i + 1] -= 0.35 * d.r;
        this.drops.splice(k, 1);
      }
    }
  }

  /** A sudden stop: the juice sloshes back from the front. */
  slosh(strength: number) {
    const { v, n } = this;
    for (let i = n - 5; i < n; i++) if (i >= 0) v[i] += strength * ((i - (n - 5)) / 4);
  }

  heightAt(x: number) {
    const f = x / this.spacing;
    const i = Math.max(0, Math.min(this.n - 2, Math.floor(f)));
    const t = Math.min(1, Math.max(0, f - i));
    return this.h[i] * (1 - t) + this.h[i + 1] * t;
  }

  calm() {
    let e = 0;
    for (let i = 0; i < this.n; i++) e = Math.max(e, Math.abs(this.h[i]), Math.abs(this.v[i]) * 4);
    return e < 0.06 && this.drops.length === 0;
  }

  reset() {
    this.h.fill(0);
    this.v.fill(0);
    this.drops.length = 0;
  }
}

/** Smooth path through the surface: quadratic curves via midpoints. */
export function surfacePath(s: Surface, rest: number) {
  const { h, n, spacing } = s;
  let d = `M0 ${(rest + h[0]).toFixed(2)}`;
  for (let i = 1; i < n; i++) {
    const x0 = (i - 1) * spacing;
    const x1 = i * spacing;
    const y0 = rest + h[i - 1];
    const y1 = rest + h[i];
    d += ` Q${x0.toFixed(1)} ${y0.toFixed(2)} ${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2).toFixed(2)}`;
  }
  d += ` L${((n - 1) * spacing).toFixed(1)} ${(rest + h[n - 1]).toFixed(2)}`;
  return d;
}
