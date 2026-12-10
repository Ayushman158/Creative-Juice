import { motion, useTransform } from "motion/react";
import type { SloshValues } from "./kickSlosh";

/*
  The juice inside a full bubble moving. There is no surface line: the
  bubble is full. Instead, a soft glow (light through the juice) and a
  deeper shade swing in opposite directions when kicked (kickSlosh), swirl
  back and forth less each time, and settle in the middle.
*/
export function Slosh({ v }: { v: SloshValues }) {
  // tilt is degrees (about ±35 at the biggest kick); turn it into a sway in px.
  const glowX = useTransform(v.tilt, (t) => t * 0.45);
  const glowY = useTransform(v.bob, (b) => b * 0.5);
  const deepX = useTransform(v.tilt, (t) => t * -0.32);
  const deepY = useTransform(v.bob, (b) => b * -0.35);
  return (
    <span className="cj-splash__inside" aria-hidden="true">
      <motion.span className="cj-splash__deep" style={{ x: deepX, y: deepY }} />
      <motion.span className="cj-splash__glow" style={{ x: glowX, y: glowY }} />
    </span>
  );
}
