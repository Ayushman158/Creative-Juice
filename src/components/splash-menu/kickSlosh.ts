import { animate } from "motion/react";
import type { MotionValue } from "motion/react";

export interface SloshValues {
  tilt: MotionValue<number>;
  bob: MotionValue<number>;
}

/** Give the juice inside a bubble a push. `strength` 0..1, `dir` ±1 sets which way it tips. */
export function kickSlosh(v: SloshValues, juiciness: number, strength = 1, dir = 1) {
  if (juiciness <= 0) return;
  const push = strength * (0.5 + juiciness);
  // Low damping = it keeps sloshing a while; more juice, longer slosh.
  const damping = 4.5 + (1 - juiciness) * 8;
  animate(v.tilt, 0, { type: "spring", stiffness: 130, damping, velocity: dir * push * 420 });
  animate(v.bob, 0, { type: "spring", stiffness: 170, damping: damping + 2, velocity: push * 90 });
}
