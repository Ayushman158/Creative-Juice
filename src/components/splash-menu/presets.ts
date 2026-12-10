/** The juice levels are presets of the same tuning. */

export type Juice = 0 | 1 | 2;

/** Everything that sets the feel. The juice levels are presets of this. */
export interface SplashTuning {
  /** 0.4 slow … 2.5 fast. */
  speed: number;
  /** 0 = no goo, 1 = very gooey (bigger blur, longer strands). */
  gooeyness: number;
  /** 0 = calm, 1 = bouncy: overshoot, squash, droplet trails. */
  juiciness: number;
  /** Droplets thrown out on opening (closing throws half). */
  splashes: number;
}

export const SPLASH_PRESETS: Record<Juice, SplashTuning> = {
  0: { speed: 1.6, gooeyness: 0, juiciness: 0, splashes: 0 },
  1: { speed: 1.05, gooeyness: 0.6, juiciness: 0.5, splashes: 7 },
  2: { speed: 0.92, gooeyness: 0.8, juiciness: 0.85, splashes: 10 },
};
