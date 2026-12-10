import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { animate, useMotionValue } from "motion/react";
import type { AnimationPlaybackControls, MotionValue } from "motion/react";
import type { HoldState } from "../hold-button/useHold";

/*
  Squish state machine. No visuals.

  idle -> working -> confirmed -> idle   (onPress returned a promise that resolved)
  idle -> working -> failed -> idle      (it rejected, or onPress threw)
  idle -> idle                           (onPress returned nothing: just the squish)

  The state names match the hold button's, so its styles apply as-is.
  Activation is a normal click, so Space, Enter and assistive tech work natively.
  `pressed` is only for the visual squish.
*/

export type SquishState = Extract<HoldState, "idle" | "working" | "confirmed" | "failed">;

export interface UseSquishOptions {
  onPress: () => void | Promise<unknown>;
  resetAfter: number | null;
  disabled: boolean;
}

/** Juice level at rest: nearly full, so it reads as a solid primary button.
    The headroom at the top keeps the wave and the slosh visible. */
export const REST_LEVEL = 0.84;
export const FAIL_HOLD = 2400;

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";
}

export interface UseSquish {
  state: SquishState;
  pressed: boolean;
  progress: MotionValue<number>;
  failMessage: string | null;
  reset: () => void;
  handlers: {
    onClick: () => void;
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
    onPointerLeave: () => void;
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
    onKeyUp: (e: KeyboardEvent<HTMLButtonElement>) => void;
    onBlur: () => void;
  };
}

export function useSquish(options: UseSquishOptions): UseSquish {
  const progress = useMotionValue(REST_LEVEL);
  const [state, setStateRaw] = useState<SquishState>("idle");
  const [pressed, setPressed] = useState(false);
  const [failMessage, setFailMessage] = useState<string | null>(null);

  const opts = useRef(options);
  useLayoutEffect(() => {
    opts.current = options;
  });
  const stateRef = useRef<SquishState>("idle");
  const anim = useRef<AnimationPlaybackControls | null>(null);
  const mounted = useRef(true);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const keyDown = useRef<string | null>(null);

  const setState = useCallback((next: SquishState) => {
    stateRef.current = next;
    setStateRaw(next);
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      if (mounted.current) fn();
    }, ms);
    timers.current.add(id);
  }, []);

  const level = useCallback(
    (to: number, duration: number) => {
      anim.current?.stop();
      anim.current = animate(progress, to, { duration, ease: [0.22, 1, 0.36, 1] });
    },
    [progress],
  );

  const backToIdle = useCallback(() => {
    setFailMessage(null);
    setState("idle");
    level(REST_LEVEL, 0.5);
  }, [level, setState]);

  const succeed = useCallback(() => {
    if (!mounted.current) return;
    setState("confirmed");
    level(1, 0.42);
    const { resetAfter } = opts.current;
    if (resetAfter !== null) later(() => stateRef.current === "confirmed" && backToIdle(), resetAfter);
  }, [backToIdle, later, level, setState]);

  const fail = useCallback(
    (error: unknown) => {
      if (!mounted.current) return;
      setFailMessage(error instanceof Error && error.message.trim() !== "" ? error.message : null);
      setState("failed");
      // The juice stays (it turns dark via the failed tone) so the failure
      // is visible for as long as the message shows.
      level(REST_LEVEL, 0.3);
      later(() => stateRef.current === "failed" && backToIdle(), FAIL_HOLD);
    },
    [backToIdle, later, level, setState],
  );

  const activate = useCallback(() => {
    if (opts.current.disabled || stateRef.current !== "idle") return;
    let result: unknown;
    try {
      result = opts.current.onPress();
    } catch (error) {
      fail(error);
      return;
    }
    if (isThenable(result)) {
      setState("working");
      Promise.resolve(result).then(succeed, fail);
    }
  }, [fail, setState, succeed]);

  const reset = useCallback(() => {
    if (stateRef.current === "working") return;
    backToIdle();
  }, [backToIdle]);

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

  const release = () => setPressed(false);

  return {
    state,
    pressed,
    progress,
    failMessage,
    reset,
    handlers: {
      onClick: activate,
      onPointerDown: (e) => {
        if (e.button !== 0 || opts.current.disabled || stateRef.current !== "idle") return;
        setPressed(true);
      },
      onPointerUp: release,
      onPointerCancel: release,
      onPointerLeave: release,
      onKeyDown: (e) => {
        if ((e.key !== " " && e.key !== "Enter") || e.repeat) return;
        if (opts.current.disabled || stateRef.current !== "idle") return;
        keyDown.current = e.key;
        setPressed(true);
        // Enter activates on keydown natively; let the squish show before releasing.
        if (e.key === "Enter") later(release, 120);
      },
      onKeyUp: (e) => {
        if (e.key !== keyDown.current) return;
        keyDown.current = null;
        release();
      },
      onBlur: release,
    },
  };
}
