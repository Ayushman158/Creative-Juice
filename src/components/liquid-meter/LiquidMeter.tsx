import { useEffect, useId, useMemo, useRef } from "react";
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
import "./LiquidMeter.css";

/*
  Liquid meter: the hold button's fill, turned on its side.

  The hold button's juice rises at a steady speed with a waving surface on
  top. Here the juice runs left to right at a steady speed, and its front is
  the surface: two waves, offset in phase, rolling along the front edge with
  a light crest. Deeper juice behind, brighter at the surface, bubbles moving
  toward the surface at Extra, and light cast on the page as it fills.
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

/** Same wave settings as the hold button: amplitude (px) and seconds per loop. */
const LEVEL = {
  0: { amp: 0, period: 0, bubbles: 0 },
  1: { amp: 2.6, period: 2.8, bubbles: 0 },
  2: { amp: 5, period: 1.9, bubbles: 4 },
};

/** Fill speed while rising, in tubes per second: steady, like holding, and
    close to a typical upload's pace so steps blend into one continuous pour. */
const FLOW_SPEED = 0.22;
/** A big jump still arrives within this many seconds. */
const MAX_FLOW_S = 1.2;
/** Draining back (a reset) is quick, like letting go of the hold button. */
const DRAIN_S = 0.3;

/** Width of the wave band at the front, px (matches the CSS). */
const BAND = 14;
const VIEW_H = 400;

/**
  A vertical sine along the front: two wavelengths over the svg's height
  (4 x the tube), so sliding it up by 50% loops seamlessly and the visible
  part shows a gentle roll, not a zigzag.
*/
function frontPath(amp: number, phase: number) {
  const mid = BAND / 2;
  let d = "";
  for (let i = 0; i <= 96; i++) {
    const y = (i / 96) * VIEW_H;
    const x = mid + amp * Math.sin((y / VIEW_H) * 2 * Math.PI * 2 + phase);
    d += `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(1)}`;
  }
  return d;
}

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
  // (1 - p) * 100% of the tank's width: 0 = hidden left, 1 = full.
  const x = useTransform(progress, (p) => `${-(1 - p) * 100}%`);

  const root = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLSpanElement>(null);
  const shown = useRef(fraction);
  const labelId = useId();

  useEffect(() => {
    // Only a real change moves the juice (React may run this effect twice on mount).
    if (fraction === shown.current) return;
    shown.current = fraction;
    const from = progress.get();
    const controls =
      fraction >= from
        ? // Rising: a steady speed, exactly like holding the hold button.
          animate(progress, fraction, {
            duration: Math.min((fraction - from) / FLOW_SPEED, MAX_FLOW_S),
            ease: "linear",
          })
        : animate(progress, fraction, { duration: DRAIN_S, ease: [0, 0, 0.2, 1] });
    return () => controls.stop();
  }, [fraction, progress]);

  // Bubbles run only while the juice is moving.
  useMotionValueEvent(speed, "change", (v) => {
    const el = root.current;
    if (!el) return;
    if (Math.abs(v) > 0.005) el.dataset.moving = "";
    else delete el.dataset.moving;
  });

  useEffect(() => {
    if (liveRef.current) liveRef.current.textContent = complete ? (completeLabel ?? "Complete") : "";
  }, [complete, completeLabel]);

  const front = useMemo(() => frontPath(cfg.amp, 0), [cfg.amp]);
  const back = useMemo(() => frontPath(cfg.amp * 0.8, Math.PI * 0.9), [cfg.amp]);
  const close = `L0 ${VIEW_H} L0 0 Z`;
  const waving = cfg.amp > 0;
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
      <div className="cj-meter__well">
        {level > 0 && <motion.span className="cj-meter__glow" style={{ scaleX: progress }} aria-hidden="true" />}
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
              {cfg.bubbles > 0 && (
                <span className="cj-meter__bubbles">
                  {Array.from({ length: cfg.bubbles }, (_, i) => (
                    <span
                      key={i}
                      className="cj-meter__bubble"
                      style={{ "--y": `${22 + ((i * 41) % 60)}%`, "--d": `${(i * 0.31).toFixed(2)}s` } as CSSProperties}
                    />
                  ))}
                </span>
              )}
            </span>
            <svg
              className="cj-meter__wave cj-meter__wave--back"
              viewBox={`0 0 ${BAND + 1} ${VIEW_H}`}
              preserveAspectRatio="none"
              style={waving ? ({ "--cj-wave-period": `${cfg.period * 1.45}s` } as CSSProperties) : undefined}
              data-waving={waving || undefined}
            >
              {waving && <path d={back + close} />}
            </svg>
            <svg
              className="cj-meter__wave cj-meter__wave--front"
              viewBox={`0 0 ${BAND + 1} ${VIEW_H}`}
              preserveAspectRatio="none"
              style={waving ? ({ "--cj-wave-period": `${cfg.period}s` } as CSSProperties) : undefined}
              data-waving={waving || undefined}
            >
              <path className="cj-meter__surface" d={front + close} />
              {waving && <path className="cj-meter__crest" d={front} />}
            </svg>
          </motion.span>
          <span className="cj-meter__frost" aria-hidden="true" />
        </div>
      </div>
      <span ref={liveRef} className="cj-visually-hidden" aria-live="polite" />
    </div>
  );
}
