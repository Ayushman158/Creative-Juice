import { useEffect, useId, useRef } from "react";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { motion, useAnimate, useReducedMotionConfig } from "motion/react";
import type { Transition } from "motion/react";
import { JUICE } from "./juice";
import type { Juice } from "./juice";
import { AboveLiquid, Liquid } from "./Liquid";
import { useHold } from "./useHold";
import type { HoldState } from "./useHold";
import "./HoldButton.css";

type OwnedButtonProps =
  | "children"
  | "type"
  | "disabled"
  | "onClick"
  | "onPointerDown"
  | "onPointerUp"
  | "onPointerCancel"
  | "onLostPointerCapture"
  | "onKeyDown"
  | "onKeyUp"
  | "onBlur"
  | "onContextMenu";

export interface HoldButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, OwnedButtonProps> {
  /** Return a promise for real async work: the button shows working, then confirmed or failed. */
  onConfirm: () => void | Promise<unknown>;
  /** Idle label, e.g. "Hold to delete". */
  children: ReactNode;
  holdingLabel?: string;
  workingLabel?: string;
  confirmedLabel?: string;
  /** Shown when onConfirm rejects, unless the rejection is an Error with a message. */
  failedLabel?: string;
  /** Hold time in ms. */
  holdDuration?: number;
  juice?: Juice;
  disabled?: boolean;
  /** ms to return to idle after confirm. null = stay confirmed. */
  resetAfter?: number | null;
  /** Keyboard users can also confirm with two presses. */
  twoPressFallback?: boolean;
  /** Called on every state change. Handy for debugging or analytics. */
  onStateChange?: (state: HoldState) => void;
  /**
   * Experimental, for comparing surface directions. "solid" is the shipped look.
   * frost: frosted matte vessel, juice seen through it.
   * backlit: jelly lit from behind.
   * hybrid: frosted shell, backlit juice.
   */
  surface?: Surface;
}

export type Surface = "solid" | "frost" | "backlit" | "hybrid";

function seconds(ms: number) {
  const s = Math.round(ms / 100) / 10;
  return `${s} ${s === 1 ? "second" : "seconds"}`;
}

const ANNOUNCE: Partial<Record<HoldState, string>> = {
  holding: "Holding",
  armed: "Press again to confirm",
  working: "Working",
};

export function HoldButton({
  onConfirm,
  children,
  holdingLabel = "Keep holding",
  workingLabel = "Working…",
  confirmedLabel = "Done",
  failedLabel = "Didn't work. Try again",
  holdDuration = 1200,
  juice = 1,
  disabled = false,
  resetAfter = 1800,
  twoPressFallback = true,
  onStateChange,
  surface = "solid",
  className,
  style,
  "aria-describedby": describedBy,
  ...rest
}: HoldButtonProps) {
  const reduced = useReducedMotionConfig() ?? false;
  const level: Juice = reduced ? 0 : juice;
  const cfg = JUICE[level];

  const hold = useHold({
    onConfirm,
    holdDuration,
    resetAfter,
    disabled,
    twoPressFallback,
    drainTransition:
      cfg.drainBounce === null
        ? undefined
        : (_from, d): Transition => ({
            type: "spring",
            visualDuration: d * 1.15,
            bounce: cfg.drainBounce ?? 0,
          }),
  });
  const { state, progress, hinting, hintCount, failMessage, handlers } = hold;

  const [scope, animate] = useAnimate<HTMLButtonElement>();
  const prev = useRef<HoldState>("idle");
  const liveRef = useRef<HTMLSpanElement>(null);
  const descId = useId();
  // Writes straight to the live region: no extra render per announcement.
  const announce = (text: string) => {
    if (liveRef.current) liveRef.current.textContent = text;
  };

  // Press, release and confirm motion. Only transforms, only from level 1.
  useEffect(() => {
    const el = scope.current;
    const from = prev.current;
    prev.current = state;
    onStateChange?.(state);

    // Announce on state change only.
    if (state === "draining" && from === "holding") announce("Cancelled");
    else if (state === "draining" && from === "armed") announce("Cancelled");
    else if (state === "failed") announce(failMessage ?? failedLabel);
    else if (state === "confirmed") announce(confirmedLabel);
    else if (ANNOUNCE[state]) announce(ANNOUNCE[state]!);

    if (!el || !cfg.press) return;
    if (state === "holding") {
      animate(el, cfg.press, cfg.pressSpring);
    } else if (state === "confirmed" && cfg.confirm === "wobble") {
      animate(
        el,
        { scaleX: [null, 1.09, 0.95, 1.035, 0.99, 1], scaleY: [null, 0.91, 1.05, 0.97, 1.01, 1] },
        { duration: 0.7, ease: "easeOut" },
      );
    } else if (from === "holding" || from === "armed") {
      animate(el, { scaleX: 1, scaleY: 1 }, cfg.releaseSpring);
    }
    // failMessage/failedLabel are read at the moment of change only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Tap hint: text change, plus a short shake at level 2.
  useEffect(() => {
    if (hintCount === 0) return;
    announce("Press and hold to confirm");
    if (!cfg.shake || !scope.current) return;
    animate(scope.current, { x: [0, -7, 6, -4, 3, 0] }, { duration: 0.42, ease: "easeOut" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintCount]);

  // Reset transforms if juice drops (e.g. reduced motion turned on).
  useEffect(() => {
    if (cfg.press || !scope.current) return;
    animate(scope.current, { scaleX: 1, scaleY: 1, x: 0 }, { duration: 0 });
  }, [cfg.press, animate, scope]);

  const showing: string =
    state === "idle" || state === "draining"
      ? hinting
        ? "hint"
        : "idle"
      : state;

  const labels: { key: string; node: ReactNode; fit?: boolean }[] = [
    { key: "idle", node: children },
    { key: "hint", node: "Hold to confirm" },
    { key: "holding", node: holdingLabel },
    { key: "armed", node: "Press again to confirm" },
    { key: "working", node: workingLabel },
    {
      key: "confirmed",
      node: (
        <>
          <svg className="cj-hold__check" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
          </svg>
          {confirmedLabel}
        </>
      ),
    },
    { key: "failed", node: failMessage ?? failedLabel, fit: true },
  ];
  if (!twoPressFallback) labels.splice(3, 1);

  const frosted = surface === "frost" || surface === "hybrid";

  const renderLabels = (copy: boolean) => (
    <span className="cj-hold__labels" aria-hidden={copy || undefined}>
      {/* Sizer keeps the width stable for the default failed label. */}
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

  const description = `Press and hold for ${seconds(holdDuration)} to confirm${
    twoPressFallback ? ", or press twice" : ""
  }.`;

  return (
    <span
      className="cj-hold-wrap"
      data-state={state}
      data-juice={level}
      data-glow={cfg.glow || undefined}
      data-surface={surface}
    >
      <span className="cj-hold-glow" aria-hidden="true" />
      {surface === "hybrid" && level > 0 && (
        <motion.span className="cj-hold-cast" aria-hidden="true" style={{ opacity: progress }} />
      )}
      {cfg.confirm === "pulse" && state === "confirmed" && (
        <span className="cj-hold-pulse" aria-hidden="true" />
      )}
      <button
        {...rest}
        ref={scope}
        type="button"
        disabled={disabled}
        className={className ? `cj-hold ${className}` : "cj-hold"}
        style={style as CSSProperties}
        data-state={state}
        data-juice={level}
        data-surface={surface}
        aria-describedby={describedBy ? `${descId} ${describedBy}` : descId}
        aria-busy={state === "working" || undefined}
        {...handlers}
      >
        <Liquid
          progress={progress}
          juice={level}
          state={state}
          shine={surface === "hybrid" && level > 0}
          labelCopy={frosted ? renderLabels(true) : undefined}
        />
        {cfg.gloss && <span className="cj-hold__gloss" aria-hidden="true" />}
        {cfg.sheen && <span className="cj-hold__sheen" aria-hidden="true" />}
        {(cfg.grain || (frosted && level > 0)) && <span className="cj-hold__grain" aria-hidden="true" />}
        {frosted ? (
          <>
            {/* In-flow ghost keeps the button sized to its longest label. */}
            <span className="cj-hold__ghost" aria-hidden="true">
              {renderLabels(true)}
            </span>
            <AboveLiquid progress={progress}>{renderLabels(false)}</AboveLiquid>
          </>
        ) : (
          renderLabels(false)
        )}
      </button>
      <span id={descId} className="cj-visually-hidden">
        {description}
      </span>
      <span ref={liveRef} className="cj-visually-hidden" aria-live="polite" aria-atomic="true" />
    </span>
  );
}
