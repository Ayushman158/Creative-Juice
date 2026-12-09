import type { Transition } from "motion/react";

/** 0 = subtle, 1 = juicy, 2 = extra */
export type Juice = 0 | 1 | 2;

export interface JuiceLevel {
  /** Wave height in px. 0 = flat surface, no wave animation. */
  waveAmp: number;
  /** Seconds for one wave loop (front wave; back wave is slower). */
  wavePeriod: number;
  /** Scale while pressed. Level 2 preserves volume: scaleY = 1 / scaleX. */
  press: { scaleX: number; scaleY: number } | null;
  pressSpring: Transition;
  /** Spring used when the button returns to rest. */
  releaseSpring: Transition;
  /** Bounce of the early-release drain. null = quick ease-out, no spring. */
  drainBounce: number | null;
  /** Confirm extras on top of the label + check swap. */
  confirm: "label" | "pulse" | "wobble";
  /** Matte frost layer: milky rim and soft top light over shell and juice. */
  gloss: boolean;
  /** Frost grain. */
  grain: boolean;
  /** Soft glow behind the button. Hover adds it from level 1. */
  glow: boolean;
  droplets: number;
  shake: boolean;
  /** Sheen sweep while working. */
  sheen: boolean;
}

export const JUICE: Record<Juice, JuiceLevel> = {
  0: {
    waveAmp: 0,
    wavePeriod: 0,
    press: null,
    pressSpring: { duration: 0 },
    releaseSpring: { duration: 0 },
    drainBounce: null,
    confirm: "label",
    gloss: false,
    grain: false,
    glow: false,
    droplets: 0,
    shake: false,
    sheen: false,
  },
  1: {
    waveAmp: 2.6,
    wavePeriod: 2.8,
    press: { scaleX: 0.97, scaleY: 0.97 },
    pressSpring: { type: "spring", stiffness: 620, damping: 34 },
    releaseSpring: { type: "spring", stiffness: 520, damping: 26 },
    drainBounce: 0,
    confirm: "pulse",
    gloss: true,
    grain: true,
    glow: false,
    droplets: 0,
    shake: false,
    sheen: true,
  },
  2: {
    waveAmp: 5,
    wavePeriod: 1.9,
    press: { scaleX: 1.06, scaleY: 1 / 1.06 },
    pressSpring: { type: "spring", stiffness: 420, damping: 15 },
    releaseSpring: { type: "spring", stiffness: 480, damping: 9 },
    drainBounce: 0.35,
    confirm: "wobble",
    gloss: true,
    grain: true,
    glow: true,
    droplets: 6,
    shake: true,
    sheen: true,
  },
};

/** Height of the wave band above the liquid body, px. */
export const WAVE_BAND = 14;
