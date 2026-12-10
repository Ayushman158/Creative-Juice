import { useEffect, useId, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotionConfig,
  useTransform,
  useVelocity,
} from "motion/react";
import type { Transition } from "motion/react";
import "./LiquidMeter.css";

/*
  Liquid meter: a frosted tube that juice flows into, left to right, like
  liquid running along a pipe. It never overshoots or swings back: the level
  eases into each new value, and a change mid-flow carries on at the same
  speed. Everything that moves is driven by how fast the juice is flowing,
  so at rest the meter is completely still.
*/

export type Juice = 0 | 1 | 2;

export interface LiquidMeterProps {
  /** Current value, from 0 to `max`. */
  value: number;
  max?: number;
  /** Visible label, also the progress bar's accessible name. */
  label: ReactNode;
  /** Text after the label. Defaults to a whole percentage. */
  format?: (value: number, max: number) => string;
  /** Shown with a check when value reaches max, and announced. */
  completeLabel?: string;
  juice?: Juice;
  className?: string;
  style?: CSSProperties;
}

/** Per juice level. Springs are overdamped: they never pass the value. */
const LEVEL = {
  0: { flow: { duration: 0.25, ease: "easeOut" } as Transition, stretch: 0, lean: 0 },
  1: { flow: { type: "spring", stiffness: 70, damping: 19 } as Transition, stretch: 1.6, lean: 12 },
  2: { flow: { type: "spring", stiffness: 90, damping: 21 } as Transition, stretch: 2.6, lean: 18 },
};

/** Width of the rounded front element, px (matches the CSS). */
const FRONT = 22;

/** Flow speed (fraction of the tube per second) treated as "moving". */
const MOVING = 0.01;

const percent = (value: number, max: number) => `${Math.round((value / max) * 100)}%`;

export function LiquidMeter({
  value,
  max = 100,
  label,
  format = percent,
  completeLabel,
  juice = 1,
  className,
  style,
}: LiquidMeterProps) {
  const reduced = useReducedMotionConfig() ?? false;
  const level: Juice = reduced ? 0 : juice;
  const cfg = LEVEL[level];

  const clamped = Math.min(Math.max(value, 0), max);
  const fraction = max > 0 ? clamped / max : 0;
  const complete = clamped >= max;

  const progress = useMotionValue(fraction);
  const speed = useVelocity(progress);
  // The tank is the tube plus the rounded front; at 0 it sits fully left of the tube.
  const x = useTransform(progress, (p) => `${-(1 - p) * 100}%`);
  // While flowing, the front stretches into a tongue and leans (bottom first).
  const flowing = useTransform(speed, (v) => Math.min(Math.max(v, 0) * 4, 1));
  const frontScale = useTransform(flowing, (f) => 1 + f * cfg.stretch);
  const frontLean = useTransform(flowing, (f) => f * cfg.lean);
  // Splashes and streaks fade with the flow.
  const spray = useTransform(flowing, (f) => (level > 0 ? f : 0));
  // Splashes leave from the tip of the stretched front (22 px wide at rest).
  const tip = useTransform(frontScale, (s) => FRONT * (s - 1));

  const root = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLSpanElement>(null);
  const shown = useRef(fraction);
  const labelId = useId();

  useEffect(() => {
    // Only a real change moves the juice (React may run this effect twice on mount).
    if (fraction === shown.current) return;
    shown.current = fraction;
    const controls = animate(progress, fraction, cfg.flow);
    return () => controls.stop();
  }, [fraction, cfg.flow, progress]);

  // Moving or still: drives the CSS animations without re-rendering.
  useMotionValueEvent(speed, "change", (v) => {
    const el = root.current;
    if (!el) return;
    if (Math.abs(v) > MOVING) el.dataset.moving = "";
    else delete el.dataset.moving;
  });

  // Completion: announced once.
  useEffect(() => {
    if (liveRef.current) liveRef.current.textContent = complete ? (completeLabel ?? "Complete") : "";
  }, [complete, completeLabel]);

  const valueText = complete && completeLabel ? completeLabel : format(clamped, max);

  return (
    <div
      ref={root}
      className={className ? `cj-meter ${className}` : "cj-meter"}
      style={style}
      data-juice={level}
      data-complete={complete || undefined}
    >
      <div className="cj-meter__head">
        <span id={labelId} className="cj-meter__label">
          {label}
        </span>
        <span className="cj-meter__value" aria-hidden="true">
          {complete && completeLabel && (
            <svg className="cj-meter__check" viewBox="0 0 16 16">
              <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
            </svg>
          )}
          {valueText}
        </span>
      </div>
      <div
        className="cj-meter__tube"
        role="progressbar"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fraction * 100)}
        aria-valuetext={valueText}
      >
        <motion.span className="cj-meter__tank" style={{ x }} aria-hidden="true">
          <span className="cj-meter__body">
            {level > 0 && (
              <motion.span className="cj-meter__streaks" style={{ opacity: spray }}>
                <span className="cj-meter__streak" />
                <span className="cj-meter__streak" />
                <span className="cj-meter__streak" />
              </motion.span>
            )}
          </span>
          <motion.span
            className="cj-meter__front"
            style={{ scaleX: frontScale, skewX: frontLean, originX: 0, originY: 0.5 }}
          />
          {level === 2 && (
            <motion.span className="cj-meter__splash" style={{ opacity: spray, x: tip }}>
              {Array.from({ length: 4 }, (_, i) => (
                <span key={i} className="cj-meter__drop" />
              ))}
            </motion.span>
          )}
        </motion.span>
        <span className="cj-meter__frost" aria-hidden="true" />
      </div>
      <span ref={liveRef} className="cj-visually-hidden" aria-live="polite" />
    </div>
  );
}
