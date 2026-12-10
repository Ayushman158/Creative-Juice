import { useEffect, useId, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import { animate, motion, useMotionValue, useReducedMotionConfig, useTransform } from "motion/react";
import type { Transition } from "motion/react";
import "./LiquidMeter.css";

/*
  Liquid meter: a frosted tube that fills with juice from left to right.
  The juice only moves when the value changes: it flows to the new level,
  its front edge wobbles, then it settles and goes still.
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

/** Per juice level: how the juice flows, how its rounded front wobbles on a change. */
const LEVEL = {
  0: { flow: { duration: 0.25, ease: "easeOut" } as Transition, wobble: null, bubbles: 0, squash: false },
  1: {
    flow: { type: "spring", stiffness: 120, damping: 22 } as Transition,
    wobble: { scaleX: [1, 1.5, 0.75, 1.1, 1], duration: 0.7 },
    bubbles: 0,
    squash: false,
  },
  2: {
    flow: { type: "spring", stiffness: 140, damping: 11 } as Transition,
    wobble: { scaleX: [1, 2, 0.5, 1.35, 0.85, 1.05, 1], duration: 0.9 },
    bubbles: 3,
    squash: true,
  },
};

/** How long the juice keeps moving after a change, ms. */
const SETTLE_MS = 1400;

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
  // The tank is the tube plus the 10 px rounded front; at 0 it sits fully left of the tube.
  const x = useTransform(progress, (p) => `${-(1 - p) * 100}%`);
  const root = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLSpanElement>(null);
  const edgeRef = useRef<HTMLSpanElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = useRef(fraction);
  const labelId = useId();

  useEffect(() => {
    const el = root.current;
    // Only a real change moves the juice (React may run this effect twice on mount).
    if (fraction === shown.current) return;
    shown.current = fraction;
    const controls = animate(progress, fraction, cfg.flow);
    // Moving: the front wobbles, bubbles run, then everything goes still.
    if (edgeRef.current && cfg.wobble) {
      const { scaleX, duration } = cfg.wobble;
      animate(edgeRef.current, { scaleX: [...scaleX] }, { duration, ease: "easeOut" });
    }
    if (el && level > 0) {
      el.dataset.moving = "";
      if (settle.current) clearTimeout(settle.current);
      settle.current = setTimeout(() => {
        delete el.dataset.moving;
      }, SETTLE_MS);
    }
    return () => controls.stop();
  }, [fraction, cfg.flow, cfg.wobble, level, progress]);

  // Completion: a small squash at Extra, and one announcement.
  useEffect(() => {
    const el = root.current?.querySelector<HTMLElement>(".cj-meter__tube");
    if (!complete) {
      if (liveRef.current) liveRef.current.textContent = "";
      return;
    }
    if (liveRef.current) liveRef.current.textContent = completeLabel ?? "Complete";
    if (cfg.squash && el) {
      animate(el, { scaleY: [1, 0.82, 1.08, 1], scaleX: [1, 1.015, 0.995, 1] }, { duration: 0.55, ease: "easeOut" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete]);

  useEffect(() => () => {
    if (settle.current) clearTimeout(settle.current);
  }, []);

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
          <span className="cj-meter__body" />
          <span className="cj-meter__edge" ref={edgeRef} />
          {cfg.bubbles > 0 && (
            <span className="cj-meter__bubbles">
              {Array.from({ length: cfg.bubbles }, (_, i) => (
                <span
                  key={i}
                  className="cj-meter__bubble"
                  style={{ "--x": `${18 + i * 27}%`, "--d": `${i * 0.35}s` } as CSSProperties}
                />
              ))}
            </span>
          )}
        </motion.span>
        <span className="cj-meter__frost" aria-hidden="true" />
      </div>
      <span ref={liveRef} className="cj-visually-hidden" aria-live="polite" />
    </div>
  );
}
