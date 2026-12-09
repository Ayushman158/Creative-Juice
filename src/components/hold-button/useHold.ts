import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { animate, useMotionValue } from "motion/react";
import type { AnimationPlaybackControls, MotionValue, Transition } from "motion/react";

/*
  Hold state machine. No visuals.

  idle -> holding -> working -> confirmed
  holding -> draining -> idle            (released early)
  working -> failed (drains) -> idle     (onConfirm rejected)
  idle -> armed -> working ...           (keyboard two-press fallback)

  Progress is a MotionValue driven by time, so holding never re-renders
  React on every frame.
*/

export type HoldState =
  | "idle"
  | "holding"
  | "draining"
  | "armed"
  | "working"
  | "confirmed"
  | "failed";

export interface UseHoldOptions {
  onConfirm: () => void | Promise<unknown>;
  holdDuration: number;
  resetAfter: number | null;
  disabled: boolean;
  twoPressFallback: boolean;
  /** Visual transition for the early-release drain. Defaults to linear. */
  drainTransition?: (from: number, durationS: number) => Transition;
}

export const TAP_THRESHOLD = 150;
export const ARM_LEVEL = 0.34;
export const ARM_TIMEOUT = 4000;
export const FAIL_HOLD = 2400;
export const HINT_TIME = 1400;
/** Early-release drain from a full button, ms. */
export const RELEASE_MS = 220;

const isConfirmKey = (key: string) => key === " " || key === "Enter";

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

export interface UseHold {
  state: HoldState;
  progress: MotionValue<number>;
  /** True for a moment after a quick tap: show "Hold to confirm". */
  hinting: boolean;
  /** Increments on every quick tap, so visuals can replay a hint. */
  hintCount: number;
  failMessage: string | null;
  /** Return to idle (drains if needed). Use with resetAfter={null}. */
  reset: () => void;
  handlers: {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => void;
    onPointerCancel: (e: PointerEvent<HTMLButtonElement>) => void;
    onLostPointerCapture: (e: PointerEvent<HTMLButtonElement>) => void;
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
    onKeyUp: (e: KeyboardEvent<HTMLButtonElement>) => void;
    onBlur: () => void;
    onContextMenu: (e: { preventDefault: () => void }) => void;
  };
}

export function useHold(options: UseHoldOptions): UseHold {
  const progress = useMotionValue(0);
  const [state, setStateRaw] = useState<HoldState>("idle");
  const [hinting, setHinting] = useState(false);
  const [hintCount, setHintCount] = useState(0);
  const [failMessage, setFailMessage] = useState<string | null>(null);

  // Latest options without re-creating handlers.
  const opts = useRef(options);
  useLayoutEffect(() => {
    opts.current = options;
  });

  const stateRef = useRef<HoldState>("idle");
  const anim = useRef<AnimationPlaybackControls | null>(null);
  const pressStart = useRef(0);
  const pressSource = useRef<"pointer" | "keyboard" | null>(null);
  const activeKey = useRef<string | null>(null);
  const confirming = useRef(false);
  const mounted = useRef(true);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const setState = useCallback((next: HoldState) => {
    stateRef.current = next;
    setStateRaw(next);
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      if (mounted.current) fn();
    }, ms);
    timers.current.add(id);
    return id;
  }, []);

  const clearTimer = (id: ReturnType<typeof setTimeout> | null) => {
    if (id === null) return;
    clearTimeout(id);
    timers.current.delete(id);
  };

  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopAnim = () => {
    anim.current?.stop();
    anim.current = null;
  };

  /** Animate progress back to 0, then go idle. */
  const drain = useCallback(
    (kind: "cancel" | "reset" | "fail") => {
      stopAnim();
      const from = progress.get();
      if (kind !== "fail") setState("draining");
      const { holdDuration, drainTransition } = opts.current;
      // Pressing is slow so the choice is deliberate; letting go snaps back.
      // From full the release takes RELEASE_MS (about 1/6 of a 1.2 s hold,
      // never more than 40% of holdDuration); a shallow fill drains quicker.
      const releaseS = Math.min(RELEASE_MS, holdDuration * 0.4) / 1000;
      const durationS = Math.max(0.09, releaseS * (0.4 + 0.6 * from));
      const transition: Transition =
        kind === "cancel" && drainTransition
          ? drainTransition(from, durationS)
          : kind === "fail"
            ? { duration: Math.max(0.5, (holdDuration * 0.55 * from) / 1000), ease: [0.32, 0, 0.2, 1] }
            : kind === "reset"
              ? { duration: Math.max(0.2, (holdDuration * 0.4 * from) / 1000), ease: [0.32, 0, 0.2, 1] }
              : { duration: durationS, ease: [0, 0, 0.2, 1] };
      anim.current = animate(progress, 0, {
        ...transition,
        onComplete: () => {
          anim.current = null;
          if (stateRef.current === "draining") setState("idle");
        },
      });
    },
    [progress, setState],
  );

  const finishFailed = useCallback(
    (error: unknown) => {
      if (!mounted.current) return;
      const message =
        error instanceof Error && error.message.trim() !== ""
          ? error.message
          : null;
      setFailMessage(message);
      setState("failed");
      drain("fail");
      later(() => {
        if (stateRef.current !== "failed") return;
        setFailMessage(null);
        setState("idle");
        confirming.current = false;
      }, FAIL_HOLD);
    },
    [drain, later, setState],
  );

  const finishConfirmed = useCallback(() => {
    if (!mounted.current) return;
    setState("confirmed");
    const { resetAfter } = opts.current;
    if (resetAfter !== null) {
      resetTimer.current = later(() => {
        resetTimer.current = null;
        if (stateRef.current !== "confirmed") return;
        confirming.current = false;
        drain("reset");
      }, resetAfter);
    }
  }, [drain, later, setState]);

  /** Progress reached 1. Calls onConfirm exactly once. */
  const complete = useCallback(() => {
    if (confirming.current) return;
    const s = stateRef.current;
    if (s !== "holding" && s !== "armed") return;
    confirming.current = true;
    anim.current = null;
    progress.set(1);
    activeKey.current = null;
    pressSource.current = null;

    let result: unknown;
    try {
      result = opts.current.onConfirm();
    } catch (error) {
      finishFailed(error);
      return;
    }
    if (isThenable(result)) {
      setState("working");
      Promise.resolve(result).then(finishConfirmed, finishFailed);
    } else {
      finishConfirmed();
    }
  }, [finishConfirmed, finishFailed, progress, setState]);

  const start = useCallback(
    (source: "pointer" | "keyboard") => {
      const s = stateRef.current;
      if (opts.current.disabled || confirming.current) return;
      if (s !== "idle" && s !== "draining") return;
      stopAnim();
      clearTimer(hintTimer.current);
      setHinting(false);
      pressStart.current = performance.now();
      pressSource.current = source;
      setState("holding");
      const from = progress.get();
      const remaining = ((1 - from) * opts.current.holdDuration) / 1000;
      anim.current = animate(progress, 1, {
        duration: remaining,
        ease: "linear",
        onComplete: complete,
      });
    },
    [complete, progress, setState],
  );

  const disarm = useCallback(() => {
    clearTimer(armTimer.current);
    armTimer.current = null;
    if (stateRef.current === "armed" && !confirming.current) drain("cancel");
  }, [drain]);

  const arm = useCallback(() => {
    stopAnim();
    setState("armed");
    anim.current = animate(progress, ARM_LEVEL, {
      duration: 0.28,
      ease: [0.22, 1, 0.36, 1],
    });
    armTimer.current = later(() => {
      armTimer.current = null;
      disarm();
    }, ARM_TIMEOUT);
  }, [disarm, later, progress, setState]);

  /** Second key press while armed: fill the rest quickly and confirm. */
  const confirmArmed = useCallback(() => {
    clearTimer(armTimer.current);
    armTimer.current = null;
    stopAnim();
    anim.current = animate(progress, 1, {
      duration: 0.22,
      ease: "linear",
      onComplete: complete,
    });
  }, [complete, progress]);

  const cancel = useCallback(
    (source: "pointer" | "keyboard") => {
      if (stateRef.current !== "holding" || pressSource.current !== source) return;
      if (confirming.current) return;
      const held = performance.now() - pressStart.current;
      pressSource.current = null;
      activeKey.current = null;
      if (held < TAP_THRESHOLD) {
        if (source === "keyboard" && opts.current.twoPressFallback) {
          arm();
          return;
        }
        setHinting(true);
        setHintCount((n) => n + 1);
        clearTimer(hintTimer.current);
        hintTimer.current = later(() => setHinting(false), HINT_TIME);
      }
      drain("cancel");
    },
    [arm, drain, later],
  );

  const reset = useCallback(() => {
    clearTimer(resetTimer.current);
    resetTimer.current = null;
    const s = stateRef.current;
    if (s === "working") return;
    confirming.current = false;
    setFailMessage(null);
    if (progress.get() > 0) drain("reset");
    else setState("idle");
  }, [drain, progress, setState]);

  // Disabling mid-hold cancels.
  useEffect(() => {
    if (!options.disabled) return;
    const s = stateRef.current;
    if (s === "holding" || s === "armed") {
      pressSource.current = null;
      activeKey.current = null;
      clearTimer(armTimer.current);
      drain("cancel");
    }
  }, [options.disabled, drain]);

  // Cleanup on unmount: stop animation frames and timers.
  useEffect(() => {
    mounted.current = true;
    const pending = timers.current;
    return () => {
      mounted.current = false;
      anim.current?.stop();
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  const handlers: UseHold["handlers"] = {
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointers (no active pointer) cannot be captured.
      }
      start("pointer");
    },
    onPointerUp: () => cancel("pointer"),
    onPointerCancel: () => cancel("pointer"),
    onLostPointerCapture: () => cancel("pointer"),
    onKeyDown: (e) => {
      if (e.key === "Escape" && stateRef.current === "armed") {
        disarm();
        return;
      }
      if (!isConfirmKey(e.key)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (stateRef.current === "armed") {
        if (!opts.current.disabled) confirmArmed();
        return;
      }
      if (activeKey.current !== null) return;
      if (stateRef.current !== "idle" && stateRef.current !== "draining") return;
      activeKey.current = e.key;
      start("keyboard");
    },
    onKeyUp: (e) => {
      if (e.key !== activeKey.current) return;
      e.preventDefault();
      cancel("keyboard");
    },
    onBlur: () => {
      if (stateRef.current === "armed") disarm();
      else cancel("keyboard");
    },
    onContextMenu: (e) => e.preventDefault(),
  };

  return { state, progress, hinting, hintCount, failMessage, reset, handlers };
}
