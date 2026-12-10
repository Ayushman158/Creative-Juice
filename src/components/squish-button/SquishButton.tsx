import { useEffect, useRef } from "react";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { animate, motion, useAnimate, useMotionValue, useReducedMotionConfig } from "motion/react";
import type { AnimationPlaybackControls } from "motion/react";
import { JUICE } from "../hold-button/juice";
import type { Juice } from "../hold-button/juice";
import { AboveLiquid, Liquid } from "../hold-button/Liquid";
import { useSquish } from "./useSquish";
import type { SquishState } from "./useSquish";
import "../hold-button/HoldButton.css";
import "./SquishButton.css";

type OwnedButtonProps =
  | "children"
  | "type"
  | "disabled"
  | "onClick"
  | "onPointerDown"
  | "onPointerUp"
  | "onPointerCancel"
  | "onPointerLeave"
  | "onKeyDown"
  | "onKeyUp"
  | "onBlur";

export interface SquishButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, OwnedButtonProps> {
  /** Return a promise for real async work: the button shows working, then success or failure. */
  onPress: () => void | Promise<unknown>;
  /** Idle label, e.g. "Publish". */
  children: ReactNode;
  workingLabel?: string;
  successLabel?: string;
  /** Shown when onPress rejects, unless the rejection is an Error with a message. */
  failedLabel?: string;
  juice?: Juice;
  disabled?: boolean;
  /** ms to return to idle after success. null = stay on success. */
  resetAfter?: number | null;
  onStateChange?: (state: SquishState) => void;
}

/** Per juice level: press shape, slosh strength (degrees, spring damping). */
const SQUISH = {
  0: { press: null, kick: 0, damping: 0, rock: 0 },
  1: { press: { scaleX: 0.96, scaleY: 0.96 }, kick: 34, damping: 9, rock: 2.5 },
  2: { press: { scaleX: 1.06, scaleY: 0.88 }, kick: 60, damping: 5, rock: 4 },
} as const;

const ANNOUNCE: Partial<Record<SquishState, string>> = { working: "Working" };

export function SquishButton({
  onPress,
  children,
  workingLabel = "Working…",
  successLabel = "Done",
  failedLabel = "Didn't work. Try again",
  juice = 1,
  disabled = false,
  resetAfter = 1600,
  onStateChange,
  className,
  style,
  "aria-describedby": describedBy,
  ...rest
}: SquishButtonProps) {
  const reduced = useReducedMotionConfig() ?? false;
  const level: Juice = reduced ? 0 : juice;
  const cfg = JUICE[level];
  const sq = SQUISH[level];

  const { state, pressed, progress, failMessage, handlers } = useSquish({ onPress, resetAfter, disabled });
  const [scope, animateEl] = useAnimate<HTMLButtonElement>();
  const tilt = useMotionValue(0);
  const rocking = useRef<AnimationPlaybackControls | null>(null);
  const side = useRef(1);
  const liveRef = useRef<HTMLSpanElement>(null);
  const announce = (text: string) => {
    if (liveRef.current) liveRef.current.textContent = text;
  };

  // Press: squash. Release: spring back and kick the juice into a slosh.
  useEffect(() => {
    const el = scope.current;
    if (!el || !sq.press) return;
    if (pressed) {
      animateEl(el, sq.press, cfg.pressSpring);
    } else {
      animateEl(el, { scaleX: 1, scaleY: 1 }, cfg.releaseSpring);
      side.current *= -1;
      animate(tilt, 0, { type: "spring", stiffness: 170, damping: sq.damping, velocity: side.current * sq.kick });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressed]);

  // State changes: rock while working, celebrate on success, shake on failure.
  useEffect(() => {
    onStateChange?.(state);
    if (state === "failed") announce(failMessage ?? failedLabel);
    else if (state === "confirmed") announce(successLabel);
    else if (ANNOUNCE[state]) announce(ANNOUNCE[state]!);

    rocking.current?.stop();
    rocking.current = null;
    const el = scope.current;
    if (!el || !sq.press) return;
    if (state === "working") {
      rocking.current = animate(tilt, [-sq.rock, sq.rock], {
        duration: 0.6,
        repeat: Infinity,
        repeatType: "mirror",
        ease: "easeInOut",
      });
    } else {
      animate(tilt, 0, { type: "spring", stiffness: 170, damping: 12 });
    }
    if (state === "confirmed" && cfg.confirm === "wobble") {
      animateEl(
        el,
        { scaleX: [null, 1.08, 0.95, 1.03, 1], scaleY: [null, 0.92, 1.05, 0.98, 1] },
        { duration: 0.6, ease: "easeOut" },
      );
    }
    if (state === "failed") {
      animateEl(el, { x: [0, -8, 7, -5, 4, -2, 0] }, { duration: 0.45, ease: "easeOut" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Reduced motion turned on mid-way: clear any transforms.
  useEffect(() => {
    if (sq.press || !scope.current) return;
    rocking.current?.stop();
    tilt.set(0);
    animateEl(scope.current, { scaleX: 1, scaleY: 1, x: 0 }, { duration: 0 });
  }, [sq.press, animateEl, scope, tilt]);

  const showing = state;
  const labels: { key: string; node: ReactNode; fit?: boolean }[] = [
    { key: "idle", node: children },
    { key: "working", node: workingLabel },
    {
      key: "confirmed",
      node: (
        <>
          <svg className="cj-hold__check" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
          </svg>
          {successLabel}
        </>
      ),
    },
    { key: "failed", node: failMessage ?? failedLabel, fit: true },
  ];

  const renderLabels = (copy: boolean) => (
    <span className="cj-hold__labels" aria-hidden={copy || undefined}>
      <span className="cj-hold__label cj-hold__label--sizer" aria-hidden="true">
        {failedLabel}
      </span>
      {labels.map(({ key, node, fit }) => (
        <span
          key={key}
          className={`cj-hold__label cj-hold__label--${key}${fit ? " cj-hold__label--fit" : ""}`}
          data-on={showing === key || undefined}
          aria-hidden={copy || showing !== key || undefined}
        >
          {node}
        </span>
      ))}
    </span>
  );

  const busy = state !== "idle";

  return (
    <span className="cj-hold-wrap cj-squish-wrap" data-state={state} data-juice={level} data-glow={cfg.glow || undefined}>
      <span className="cj-hold-glow" aria-hidden="true" />
      {level > 0 && <motion.span className="cj-hold-cast" aria-hidden="true" style={{ opacity: progress }} />}
      {cfg.confirm === "pulse" && state === "confirmed" && <span className="cj-hold-pulse" aria-hidden="true" />}
      <button
        {...rest}
        ref={scope}
        type="button"
        disabled={disabled}
        className={className ? `cj-hold cj-squish ${className}` : "cj-hold cj-squish"}
        style={style as CSSProperties}
        data-state={state}
        data-juice={level}
        data-pressed={pressed || undefined}
        aria-disabled={busy || undefined}
        aria-busy={state === "working" || undefined}
        aria-describedby={describedBy}
        {...handlers}
      >
        <Liquid
          progress={progress}
          juice={level}
          state={state}
          tilt={tilt}
          shine={level > 0}
          labelCopy={renderLabels(true)}
        />
        {cfg.gloss && <span className="cj-hold__gloss" aria-hidden="true" />}
        {cfg.sheen && <span className="cj-hold__sheen" aria-hidden="true" />}
        {cfg.grain && <span className="cj-hold__grain" aria-hidden="true" />}
        <span className="cj-hold__ghost" aria-hidden="true">
          {renderLabels(true)}
        </span>
        <AboveLiquid progress={progress}>{renderLabels(false)}</AboveLiquid>
      </button>
      <span ref={liveRef} className="cj-visually-hidden" aria-live="polite" aria-atomic="true" />
    </span>
  );
}
