import { memo, useMemo } from "react";
import type { CSSProperties } from "react";
import { motion, useTransform } from "motion/react";
import type { MotionValue } from "motion/react";
import { JUICE, WAVE_BAND } from "./juice";
import type { Juice } from "./juice";
import type { HoldState } from "./useHold";

/*
  The fill. A tank (wave band + body) translated on Y by progress, clipped
  by the pill. Colour changes are cross-fades between stacked skins, so
  only transform and opacity ever animate.
*/

const VIEW_W = 400; // two identical halves, looped by translateX(-50%)
const PERIODS = 4; // 2 waves per half

function wavePath(amp: number, phase: number) {
  const mid = WAVE_BAND / 2;
  const steps = 96;
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * VIEW_W;
    const y = mid + amp * Math.sin((x / VIEW_W) * PERIODS * Math.PI * 2 + phase);
    d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(2)}`;
  }
  return d;
}

interface WaveProps {
  amp: number;
  period: number;
  tone: "juice" | "green" | "error";
}

const Skin = memo(function Skin({ amp, period, tone }: WaveProps) {
  const front = useMemo(() => wavePath(amp, 0), [amp]);
  const back = useMemo(() => wavePath(amp * 0.8, Math.PI * 0.9), [amp]);
  const close = `L${VIEW_W} ${WAVE_BAND + 1} L0 ${WAVE_BAND + 1} Z`;
  const moving = amp > 0;
  return (
    <span className={`cj-liquid__skin cj-liquid__skin--${tone}`}>
      <svg
        className="cj-liquid__wave cj-liquid__wave--back"
        viewBox={`0 0 ${VIEW_W} ${WAVE_BAND + 1}`}
        preserveAspectRatio="none"
        style={moving ? ({ "--cj-wave-period": `${period * 1.45}s` } as CSSProperties) : undefined}
        data-moving={moving || undefined}
      >
        {moving && <path d={back + close} />}
      </svg>
      <svg
        className="cj-liquid__wave cj-liquid__wave--front"
        viewBox={`0 0 ${VIEW_W} ${WAVE_BAND + 1}`}
        preserveAspectRatio="none"
        style={moving ? ({ "--cj-wave-period": `${period}s` } as CSSProperties) : undefined}
        data-moving={moving || undefined}
      >
        <path className="cj-liquid__surface" d={front + close} />
        {moving && <path className="cj-liquid__crest" d={front} />}
      </svg>
      <span className="cj-liquid__body" />
    </span>
  );
});

interface LiquidProps {
  progress: MotionValue<number>;
  juice: Juice;
  state: HoldState;
}

export function Liquid({ progress, juice, state }: LiquidProps) {
  const level = JUICE[juice];
  // (1 - p) * 100% of the tank height: 0 = hidden below, 1 = full.
  const y = useTransform(progress, (p) => `${(1 - p) * 100}%`);
  const amp = level.waveAmp;

  return (
    <span className="cj-liquid" aria-hidden="true">
      <motion.span className="cj-liquid__tank" style={{ y }}>
        <Skin amp={amp} period={level.wavePeriod} tone="juice" />
        <span className="cj-liquid__tone" data-on={state === "confirmed" || undefined}>
          <Skin amp={amp} period={level.wavePeriod} tone="green" />
        </span>
        <span className="cj-liquid__tone" data-on={state === "failed" || undefined}>
          <Skin amp={amp} period={level.wavePeriod} tone="error" />
        </span>
        {level.droplets > 0 && (
          <span className="cj-liquid__drops">
            {Array.from({ length: level.droplets }, (_, i) => (
              <span
                key={i}
                className="cj-liquid__drop"
                style={
                  {
                    // Keep bubbles out of the label's middle band.
                    "--x": `${i % 2 === 0 ? 5 + ((i * 7) % 17) : 78 + ((i * 5) % 17)}%`,
                    "--s": `${4 + ((i * 3) % 4)}px`,
                    "--d": `${(i * 0.29).toFixed(2)}s`,
                    "--t": `${1.3 + ((i * 7) % 5) * 0.12}s`,
                  } as CSSProperties
                }
              />
            ))}
          </span>
        )}
      </motion.span>
    </span>
  );
}
