import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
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
import { Surface, surfacePath } from "./surface";
import type { SurfaceTuning } from "./surface";
import "./LiquidMeter.css";

/*
  Liquid meter: the hold button's fill, turned on its side.

  - The juice runs left to right at a steady pace, never overshooting.
  - Being horizontal, its free surface is the top edge, and it behaves like
    liquid: pouring pushes a surge up at the front, ripples run back along
    the surface, droplets leap off and splash back in. When the pour stops,
    it sloshes once and settles; at rest it is completely still.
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

const TUNING: Record<Juice, SurfaceTuning & { bubbles: number; slosh: number }> = {
  0: { surge: 0, chop: 0, dropRate: 0, bubbles: 0, slosh: 0 },
  1: { surge: 0.06, chop: 0.9, dropRate: 4, bubbles: 3, slosh: 1.8 },
  2: { surge: 0.1, chop: 2, dropRate: 12, bubbles: 5, slosh: 3 },
};

/** Fill speed while rising, in tubes per second: steady, like holding, and
    close to a typical upload's pace so steps blend into one continuous pour. */
const FLOW_SPEED = 0.22;
/** A big jump still arrives within this many seconds. */
const MAX_FLOW_S = 1.2;
/** Draining back (a reset) is quick, like letting go of the hold button. */
const DRAIN_S = 0.3;
/** Rounded front of the juice, px (the tank is the tube plus this). */
const FRONT = 14;
/** Air above the juice at rest, px (matches --_air in the CSS). */
const AIR = 9;
/** Distance between surface columns, px. */
const COLUMN = 9;
const DROP_POOL = 10;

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
  const tuning = TUNING[level];

  const clamped = Math.min(Math.max(value, 0), max);
  const fraction = max > 0 ? clamped / max : 0;

  const progress = useMotionValue(fraction);
  const speed = useVelocity(progress);
  const x = useTransform(progress, (p) => `${-(1 - p) * 100}%`);

  const [arrived, setArrived] = useState(fraction >= 1);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const root = useRef<HTMLDivElement>(null);
  const tubeRef = useRef<HTMLDivElement>(null);
  const shapeRef = useRef<SVGPathElement>(null);
  const crestRef = useRef<SVGPathElement>(null);
  const dropRefs = useRef<(SVGCircleElement | null)[]>([]);
  const numberRef = useRef<HTMLSpanElement>(null);
  const liveRef = useRef<HTMLSpanElement>(null);
  const shown = useRef(fraction);
  const labelId = useId();
  const gradientId = `${labelId}-juice`;

  const sim = useRef<Surface | null>(null);
  const frame = useRef(0);
  // The loop calls the latest tick through this ref.
  const tickRef = useRef<(t: number) => void>(() => {});
  const loop = useRef((t: number) => tickRef.current(t));
  const last = useRef(0);
  const prevFlow = useRef(0);

  // Measure the tube; the surface is laid out in real pixels.
  useLayoutEffect(() => {
    const el = tubeRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const rest = level > 0 ? AIR : 0;
  const tankW = size.w + FRONT;
  const surfaceEnd = Math.max(size.w + 2, 1); // where the rounded front begins

  /** Draws the juice from the current simulation state. */
  const draw = useCallback(() => {
    const s = sim.current;
    const shape = shapeRef.current;
    if (!s || !shape || size.w === 0) return;
    const H = size.h;
    const surface = surfacePath(s, rest);
    const yEnd = rest + s.h[s.n - 1];
    const frontTip = surfaceEnd + FRONT - 1;
    const front =
      level > 0
        ? ` C${frontTip} ${(yEnd + 1).toFixed(2)} ${frontTip} ${H - 2} ${surfaceEnd} ${H}`
        : ` L${surfaceEnd} ${H}`;
    shape.setAttribute("d", `${surface}${front} L0 ${H} Z`);
    crestRef.current?.setAttribute("d", surface);
    for (let k = 0; k < DROP_POOL; k++) {
      const c = dropRefs.current[k];
      if (!c) continue;
      const d = s.drops[k];
      if (d) {
        c.setAttribute("cx", d.x.toFixed(1));
        c.setAttribute("cy", d.y.toFixed(1));
        c.setAttribute("r", d.r.toFixed(2));
      } else c.setAttribute("r", "0");
    }
  }, [level, rest, size, surfaceEnd]);

  // (Re)build the surface when the size or level changes.
  useEffect(() => {
    if (size.w === 0) return;
    const n = Math.max(8, Math.round(surfaceEnd / COLUMN) + 1);
    sim.current = new Surface(n, surfaceEnd / (n - 1), rest - 1, Math.max(4, size.h - rest - 6));
    draw();
  }, [size, rest, surfaceEnd, draw]);

  const tick = useCallback(
    (t: number) => {
      const s = sim.current;
      if (!s) return;
      const dt = Math.min(0.1, (t - (last.current || t)) / 1000);
      last.current = t;
      // Velocity can linger at tiny values after a stop: treat those as still.
      const raw = Math.min(Math.max(speed.get(), 0) * 5, 1);
      const flow = raw < 0.02 ? 0 : raw;
      // A sudden stop: slosh back from the front.
      if (prevFlow.current > 0.5 && flow < 0.05) s.slosh(tuning.slosh);
      prevFlow.current = flow;
      const steps = Math.max(1, Math.round(dt * 60));
      for (let i = 0; i < steps; i++) s.step(flow, tuning);
      draw();
      if (flow === 0 && s.calm()) {
        s.reset();
        draw();
        frame.current = 0;
        last.current = 0;
        return;
      }
      frame.current = requestAnimationFrame(loop.current);
    },
    [draw, speed, tuning],
  );
  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  const wake = useCallback(() => {
    if (level === 0 || frame.current || !sim.current) return;
    last.current = 0;
    frame.current = requestAnimationFrame(loop.current);
  }, [level]);

  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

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

  // Per frame, without re-rendering: the count-up, arrival and waking the surface.
  useMotionValueEvent(progress, "change", (p) => {
    if (!format && numberRef.current) numberRef.current.textContent = percent(p * max, max);
    const done = p >= 0.999;
    if (done !== arrived) setArrived(done);
  });
  useMotionValueEvent(speed, "change", (v) => {
    const el = root.current;
    if (Math.abs(v) > 0.005) {
      el?.setAttribute("data-moving", "");
      wake();
    } else el?.removeAttribute("data-moving");
  });

  useEffect(() => {
    if (liveRef.current) liveRef.current.textContent = arrived ? (completeLabel ?? "Complete") : "";
  }, [arrived, completeLabel]);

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
          ref={tubeRef}
          className="cj-meter__tube"
          role="progressbar"
          aria-labelledby={labelId}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(fraction * 100)}
          aria-valuetext={
            fraction >= 1 && completeLabel ? completeLabel : format ? format(clamped, max) : percent(clamped, max)
          }
        >
          <motion.span className="cj-meter__tank" style={{ x }} aria-hidden="true">
            {size.w > 0 && (
              <svg
                className="cj-meter__juice"
                width={tankW}
                height={size.h}
                viewBox={`0 0 ${tankW} ${size.h}`}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" className="cj-meter__stop-top" />
                    <stop offset="0.55" className="cj-meter__stop-mid" />
                    <stop offset="1" className="cj-meter__stop-deep" />
                  </linearGradient>
                </defs>
                <path ref={shapeRef} fill={`url(#${gradientId})`} />
                {level > 0 && <path ref={crestRef} className="cj-meter__crest" />}
                {level > 0 &&
                  Array.from({ length: DROP_POOL }, (_, k) => (
                    <circle
                      key={k}
                      ref={(el) => {
                        dropRefs.current[k] = el;
                      }}
                      className="cj-meter__drop"
                      r={0}
                    />
                  ))}
              </svg>
            )}
            {tuning.bubbles > 0 && (
              <span className="cj-meter__bubbles">
                {Array.from({ length: tuning.bubbles }, (_, i) => (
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
          </motion.span>
          <span className="cj-meter__frost" aria-hidden="true" />
        </div>
      </div>
      <span ref={liveRef} className="cj-visually-hidden" aria-live="polite" />
    </div>
  );
}
