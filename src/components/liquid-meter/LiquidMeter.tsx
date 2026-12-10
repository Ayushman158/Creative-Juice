import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotionConfig,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
import "./LiquidMeter.css";

/*
  Liquid meter: the hold button's fill, turned on its side.

  - The juice runs left to right at a steady pace (like holding the hold
    button), never overshooting or swinging back.
  - Being horizontal, its free surface is the top edge: the hold button's
    two phase-offset waves run along it with a light crest, traveling
    forward. They swell while juice is flowing and calm to a gentle roll.
  - While it fills, a glint rides the crest toward the front and bubbles
    rise and pop at the surface, so the wait has something to watch.
  - The number counts up with the juice, and the check appears when the
    juice actually arrives.
*/

export type Juice = 0 | 1 | 2;

export interface LiquidMeterProps {
  /** Current value, from 0 to `max`. */
  value: number;
  max?: number;
  /** Visible label, also the progress bar's accessible name. */
  label: ReactNode;
  /** Text after the label. Defaults to a whole percentage, counting up with the juice. */
  format?: (value: number, max: number) => string;
  /** Shown with a check when the juice reaches the end, and announced. */
  completeLabel?: string;
  juice?: Juice;
  className?: string;
  style?: CSSProperties;
}

/** Same wave settings as the hold button, scaled to the slimmer tube. */
const LEVEL = {
  0: { amp: 0, period: 0, bubbles: 0, rest: 0 },
  1: { amp: 2, period: 2.8, bubbles: 3, rest: 0.45 },
  2: { amp: 3, period: 1.9, bubbles: 5, rest: 0.55 },
};

/** Fill speed while rising, in tubes per second: steady, like holding, and
    close to a typical upload's pace so steps blend into one continuous pour. */
const FLOW_SPEED = 0.22;
/** A big jump still arrives within this many seconds. */
const MAX_FLOW_S = 1.2;
/** Draining back (a reset) is quick, like letting go of the hold button. */
const DRAIN_S = 0.3;

/** Surface band height, px (matches the CSS). */
const BAND = 10;
const VIEW_W = 400;

/** Two waves per tube width over a 200%-wide band, so sliding 50% loops. */
function surfacePath(amp: number, phase: number) {
  const mid = BAND / 2;
  let d = "";
  for (let i = 0; i <= 96; i++) {
    const x = (i / 96) * VIEW_W;
    const y = mid + amp * Math.sin((x / VIEW_W) * 4 * Math.PI * 2 + phase);
    d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(2)}`;
  }
  return d;
}

const percent = (value: number, max: number) => `${Math.round((value / max) * 100)}%`;

export function LiquidMeter({
  value,
  max = 100,
  label,
  format,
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

  const progress = useMotionValue(fraction);
  const speed = useVelocity(progress);
  const x = useTransform(progress, (p) => `${-(1 - p) * 100}%`);
  // Waves swell while juice flows, then calm to a gentle roll.
  const flowing = useTransform(speed, (v) => Math.min(Math.abs(v) * 5, 1));
  const swell = useSpring(flowing, { stiffness: 40, damping: 14 });
  const waveScale = useTransform(swell, (s) => cfg.rest + (1 - cfg.rest) * Math.min(Math.max(s, 0), 1));

  // The juice has arrived at the end (drives the check and the announcement).
  const [arrived, setArrived] = useState(fraction >= 1);
  const root = useRef<HTMLDivElement>(null);
  const numberRef = useRef<HTMLSpanElement>(null);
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
        ? animate(progress, fraction, {
            duration: Math.min((fraction - from) / FLOW_SPEED, MAX_FLOW_S),
            ease: "linear",
          })
        : animate(progress, fraction, { duration: DRAIN_S, ease: [0, 0, 0.2, 1] });
    return () => controls.stop();
  }, [fraction, progress]);

  // Per frame, without re-rendering: the count-up and the moving flag.
  useMotionValueEvent(progress, "change", (p) => {
    if (!format && numberRef.current) numberRef.current.textContent = percent(p * max, max);
    const done = p >= 0.999;
    if (done !== arrived) setArrived(done);
  });
  useMotionValueEvent(speed, "change", (v) => {
    const el = root.current;
    if (!el) return;
    if (Math.abs(v) > 0.005) el.dataset.moving = "";
    else delete el.dataset.moving;
  });

  useEffect(() => {
    if (liveRef.current) liveRef.current.textContent = arrived ? (completeLabel ?? "Complete") : "";
  }, [arrived, completeLabel]);

  const front = useMemo(() => surfacePath(cfg.amp, 0), [cfg.amp]);
  const back = useMemo(() => surfacePath(cfg.amp * 0.8, Math.PI * 0.9), [cfg.amp]);
  const close = `L${VIEW_W} ${BAND} L0 ${BAND} Z`;
  const waving = cfg.amp > 0;

  const staticText = format ? format(clamped, max) : percent(progress.get() * max, max);
  const done = arrived && completeLabel;

  return (
    <div
      ref={root}
      className={className ? `cj-meter ${className}` : "cj-meter"}
      style={style}
      data-juice={level}
      data-complete={arrived || undefined}
    >
      <div className="cj-meter__head">
        <span id={labelId} className="cj-meter__label">
          {label}
        </span>
        <span className="cj-meter__value" aria-hidden="true">
          {done ? (
            <>
              <svg className="cj-meter__check" viewBox="0 0 16 16">
                <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
              </svg>
              {completeLabel}
            </>
          ) : (
            <span ref={numberRef}>{staticText}</span>
          )}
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
          aria-valuetext={fraction >= 1 && completeLabel ? completeLabel : format ? format(clamped, max) : percent(clamped, max)}
        >
          <motion.span className="cj-meter__tank" style={{ x }} aria-hidden="true">
            <span className="cj-meter__body">
              {cfg.bubbles > 0 && (
                <span className="cj-meter__bubbles">
                  {Array.from({ length: cfg.bubbles }, (_, i) => (
                    <span
                      key={i}
                      className="cj-meter__bubble"
                      style={
                        {
                          "--x": `${8 + ((i * 37) % 84)}%`,
                          "--d": `${(i * 0.37).toFixed(2)}s`,
                          "--t": `${1.1 + ((i * 3) % 4) * 0.15}s`,
                        } as CSSProperties
                      }
                    />
                  ))}
                </span>
              )}
            </span>
            {waving && (
              <span className="cj-meter__waves">
                <span className="cj-meter__track cj-meter__track--back" style={{ "--cj-wave-period": `${cfg.period * 1.45}s` } as CSSProperties}>
                  <motion.svg className="cj-meter__surface" viewBox={`0 0 ${VIEW_W} ${BAND}`} preserveAspectRatio="none" style={{ scaleY: waveScale }}>
                    <path className="cj-meter__fill" d={back + close} />
                  </motion.svg>
                </span>
                <span className="cj-meter__track" style={{ "--cj-wave-period": `${cfg.period}s` } as CSSProperties}>
                  <motion.svg className="cj-meter__surface" viewBox={`0 0 ${VIEW_W} ${BAND}`} preserveAspectRatio="none" style={{ scaleY: waveScale }}>
                    <path className="cj-meter__fill" d={front + close} />
                    <path className="cj-meter__crest" d={front} />
                  </motion.svg>
                </span>
                {/* The run spans the juice; the glint rides it back to front. */}
                <span className="cj-meter__glintrun">
                  <span className="cj-meter__glint" />
                </span>
              </span>
            )}
            <span className="cj-meter__front" />
          </motion.span>
          <span className="cj-meter__frost" aria-hidden="true" />
        </div>
      </div>
      <span ref={liveRef} className="cj-visually-hidden" aria-live="polite" />
    </div>
  );
}
