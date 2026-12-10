import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import {
  animate,
  motion,
  motionValue,
  useMotionValue,
  useReducedMotionConfig,
  useSpring,
  useMotionValueEvent,
  useTransform,
} from "motion/react";
import type { MotionValue, Transition } from "motion/react";
import { SPLASH_PRESETS } from "./presets";
import type { Juice, SplashTuning } from "./presets";
import { Slosh } from "./Slosh";
import { kickSlosh } from "./kickSlosh";
import type { SloshValues } from "./kickSlosh";
import "./SplashMenu.css";

/*
  Splash menu: a juice bubble that bursts into action bubbles.

  Two layers share the same motion values:
  - the goo layer: plain juice shapes under a small blur + threshold filter,
    so bubbles stretch into strands as they separate and merge as they meet;
  - the crisp layer: the real buttons, with gloss, icons and labels.
  A bubble's size and its icon's visibility follow its distance from the
  "+", so splitting and merging are one continuous motion. Droplets splash
  out around it when it opens, and a smaller spatter when it closes.
  Inspired by Divyansh's (@wtfdivyansh) Liquid Menu.
*/

export interface SplashMenuItem {
  id: string;
  label: string;
  icon: ReactNode;
}

export interface SplashMenuProps {
  items: SplashMenuItem[];
  onSelect: (id: string) => void;
  /** Accessible name of the "+" button. */
  label?: string;
  juice?: Juice;
  /** Fine-tune the feel; overrides the juice level's preset (reduced motion still wins). */
  tuning?: Partial<SplashTuning>;
  /** Where the bubbles go: a fan above the button, or all the way around. */
  direction?: "up" | "down" | "around";
  /** Distance from the centre of the "+" to each bubble, px. */
  radius?: number;
  className?: string;
  style?: CSSProperties;
}

const ITEM = 46; // item bubble, px
const TRIGGER = 56;
/** Strong ease-out (Emil): starts fast, so the UI answers immediately. Never ease-in. */
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** Delay before each bubble leaves, s: short and not quite even. */
const stagger = (i: number) => (i === 0 ? 0 : 0.03 + (i - 1) * 0.018);
/** Goo shape padding per px of blur (measured: juice edge meets the rim). */
const PAD_PER_BLUR = 0.42;

function angles(n: number, direction: SplashMenuProps["direction"]) {
  if (direction === "around") return Array.from({ length: n }, (_, i) => -90 + (360 / n) * i);
  const span = Math.min(150, 50 * (n - 1));
  const centre = direction === "down" ? 90 : -90;
  if (n === 1) return [centre];
  return Array.from({ length: n }, (_, i) => centre - span / 2 + (span / (n - 1)) * i);
}

interface Bubble extends SloshValues {
  x: MotionValue<number>;
  y: MotionValue<number>;
}

/**
  A bubble's goo shape. Its size follows its distance from the "+", and
  while it moves it stretches along its path (long and thin, same volume),
  so it comes out deformed and rounds off as it settles.
*/
function GooBlob({ b, radius, angle, juiciness, pad }: { b: Bubble; radius: number; angle: number; juiciness: number; pad: number }) {
  const size = useTransform([b.x, b.y], ([x, y]: number[]) => 0.5 + 0.5 * Math.min(1, Math.hypot(x, y) / radius));
  // Stretch follows speed while moving. When the bubble stops, it relaxes to
  // exactly round instead of keeping the last frame's stretch.
  const raw = useMotionValue(1);
  // Critically damped: back to exactly round, without a lingering wobble.
  const stretch = useSpring(raw, { stiffness: 500, damping: 45 });
  const still = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onMove = () => {
    const v = Math.hypot(b.x.getVelocity(), b.y.getVelocity());
    raw.set(1 + Math.min(v / 1000, 1) * (0.2 + 0.6 * juiciness));
    if (still.current) clearTimeout(still.current);
    still.current = setTimeout(() => raw.set(1), 40);
  };
  // Both axes: a bubble going straight up never changes x.
  useMotionValueEvent(b.x, "change", onMove);
  useMotionValueEvent(b.y, "change", onMove);
  useEffect(() => () => {
    if (still.current) clearTimeout(still.current);
  }, []);
  const along = useTransform([size, stretch], ([s, k]: number[]) => s * k);
  const across = useTransform([size, stretch], ([s, k]: number[]) => s / k);
  return (
    <motion.span className="cj-splash__at" style={{ x: b.x, y: b.y }}>
      <span className="cj-splash__turn" style={{ transform: `rotate(${angle}deg)` }}>
        <motion.span
          className="cj-splash__blob"
          style={{ scaleX: along, scaleY: across, width: ITEM + pad, height: ITEM + pad, margin: -(ITEM + pad) / 2 }}
        />
      </span>
    </motion.span>
  );
}

/**
  The neck: a strand of juice from the "+" to the bubble. Thick while the
  bubble is close, thinning as it pulls away, gone once it breaks free.
  Gooeyness decides how long it holds on.
*/
const NECK_LEN = 100;
const NECK_H = 20;
function Neck({ b, radius, angle, gooeyness }: { b: Bubble; radius: number; angle: number; gooeyness: number }) {
  const breakAt = 0.42 + 0.42 * gooeyness; // fraction of the radius where it snaps
  const thick = ITEM * (0.36 + 0.3 * gooeyness);
  const len = useTransform([b.x, b.y], ([x, y]: number[]) => Math.hypot(x, y) / NECK_LEN);
  const width = useTransform([b.x, b.y], ([x, y]: number[]) => {
    const f = Math.hypot(x, y) / radius / breakAt;
    return f >= 1 ? 0 : (thick * Math.pow(1 - f, 0.6)) / NECK_H;
  });
  return (
    <span className="cj-splash__turn" style={{ transform: `rotate(${angle}deg)` }}>
      <motion.span
        className="cj-splash__blob cj-splash__neck"
        style={{ width: NECK_LEN, height: NECK_H, marginTop: -NECK_H / 2, originX: 0, scaleX: len, scaleY: width }}
      />
    </span>
  );
}

/**
  A droplet that lags behind its bubble, so the goo stretches into a strand.
  Its size follows how far behind it is: once it catches up it shrinks to
  nothing and is absorbed, so a formed bubble is a clean circle.
*/
function Trail({ b, juiciness }: { b: Bubble; juiciness: number }) {
  // Close to critically damped: it trails, but never bounces around the bubble.
  const spring = { stiffness: 420 - juiciness * 120, damping: 34 + (1 - juiciness) * 6 };
  const x = useSpring(b.x, spring);
  const y = useSpring(b.y, spring);
  const full = ITEM * (0.3 + 0.18 * juiciness);
  const scale = useTransform([x, y, b.x, b.y], ([tx, ty, bx, by]: number[]) =>
    Math.min(1, Math.hypot(bx - tx, by - ty) / (ITEM * 0.35)),
  );
  return <motion.span className="cj-splash__blob" style={{ x, y, scale, width: full, height: full, margin: -full / 2 }} />;
}

/** One droplet thrown out in an arc, then gone. */
interface Splash {
  key: number;
  dx: number;
  dy: number;
  size: number;
  duration: number;
}

function Droplet({ s, onDone }: { s: Splash; onDone: (key: number) => void }) {
  return (
    <motion.span
      className="cj-splash__drop"
      style={{ width: s.size, height: s.size, margin: -s.size / 2 }}
      initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
      animate={{
        x: [0, s.dx * 0.62, s.dx],
        y: [0, s.dy * 0.62 - 14, s.dy + 10], // a little lift, then gravity
        scale: [0.4, 1, 0.5],
        opacity: [0, 1, 0],
      }}
      transition={{ duration: s.duration, ease: ["easeOut", "easeIn"], times: [0, 0.45, 1] }}
      onAnimationComplete={() => onDone(s.key)}
    />
  );
}

export function SplashMenu({
  items,
  onSelect,
  label = "Open menu",
  juice = 1,
  tuning,
  direction = "up",
  radius = 80,
  className,
  style,
}: SplashMenuProps) {
  const reduced = useReducedMotionConfig() ?? false;
  const level: Juice = reduced ? 0 : juice;
  const t: SplashTuning = reduced ? SPLASH_PRESETS[0] : { ...SPLASH_PRESETS[level], ...tuning };
  const goo = t.gooeyness > 0.02;

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  // Hover only shows a label; it never moves keyboard focus.
  const [hovered, setHovered] = useState<number | null>(null);
  const [splashes, setSplashes] = useState<Splash[]>([]);
  const splashKey = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const uid = useId();
  const filterId = `${uid}-goo`;
  const menuId = `${uid}-menu`;

  // One set of motion values per bubble, shared by the goo and crisp layers.
  const bubbles = useMemo<Bubble[]>(
    () =>
      Array.from({ length: items.length }, () => ({
        x: motionValue(0),
        y: motionValue(0),
        tilt: motionValue(0),
        bob: motionValue(0),
      })),
    [items.length],
  );
  // The "+" squash, shared by its goo shape and its button.
  const tsx = useMotionValue(1);
  const tsy = useMotionValue(1);
  // The juice inside the "+".
  const triggerTilt = useMotionValue(0);
  const triggerBob = useMotionValue(0);
  const sloshSide = useRef(1);
  const sloshing = level > 0 ? t.juiciness : 0;

  const dirs = angles(items.length, direction);
  const targets = dirs.map((a) => ({
    x: Math.cos((a * Math.PI) / 180) * radius,
    y: Math.sin((a * Math.PI) / 180) * radius,
  }));

  /** Throw droplets out from the "+" (or from the bubbles on closing). */
  const splash = useCallback(
    (count: number, reach: number) => {
      if (count <= 0) return;
      const n = Math.round(count);
      const base = angles(items.length, direction);
      const fresh: Splash[] = Array.from({ length: n }, (_, i) => {
        const a = ((base[i % base.length] + (Math.random() - 0.5) * 70) * Math.PI) / 180;
        const d = reach * (0.7 + Math.random() * 0.6);
        return {
          key: ++splashKey.current,
          dx: Math.cos(a) * d,
          dy: Math.sin(a) * d,
          size: 3.5 + Math.random() * 4.5 * (0.5 + t.juiciness),
          duration: (0.32 + Math.random() * 0.16) / Math.sqrt(t.speed),
        };
      });
      setSplashes((list) => [...list, ...fresh]);
    },
    [items.length, direction, t.juiciness, t.speed],
  );
  const dropDone = useCallback((key: number) => setSplashes((list) => list.filter((s) => s.key !== key)), []);

  // Burst out / pull back in, in two phases (see below).
  const first = useRef(true);
  const runId = useRef(0);
  const viaKeys = useRef(false);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const run = ++runId.current;
    // Keyboard-initiated: no animation, the menu is simply there (or gone).
    if (viaKeys.current) {
      viaKeys.current = false;
      items.forEach((_, i) => {
        bubbles[i].x.stop();
        bubbles[i].y.stop();
        bubbles[i].x.set(open ? targets[i].x : 0);
        bubbles[i].y.set(open ? targets[i].y : 0);
      });
      return;
    }
    const plain = level === 0 || (t.juiciness === 0 && t.gooeyness === 0);
    const both = (b: Bubble, to: { x: number; y: number }, f: number, tr: Transition) =>
      Promise.all([animate(b.x, to.x * f, tr), animate(b.y, to.y * f, tr)]);
    // Opening ≈ 250 ms, closing ≈ 180 ms: the exit is always the faster one.
    items.forEach(async (_, i) => {
      const b = bubbles[i];
      const target = targets[i];
      const delay = (open ? stagger(i) : stagger(items.length - 1 - i) * 0.5) / t.speed;
      if (plain) {
        await both(b, target, open ? 1 : 0, { duration: (open ? 0.16 : 0.12) / t.speed, ease: EASE_OUT, delay });
        return;
      }
      // How far it stays stuck to the "+" before letting go.
      const stuck = 0.25 + 0.25 * t.gooeyness;
      if (open) {
        // 1. Extrude: pulled out slowly while still attached…
        await both(b, target, stuck, { duration: (0.07 + 0.05 * t.gooeyness) / t.speed, ease: EASE_OUT, delay });
        if (run !== runId.current) return;
        // The first one to break free throws the splash.
        if (i === 0) splash(t.splashes, radius * 1.45);
        // The juice inside each bubble sloshes as it snaps free.
        kickSlosh(b, sloshing, 0.8, target.x < -1 ? -1 : 1);
        // 2. …then it breaks free and springs into place.
        // Bounce stays subtle: 0.1 to 0.3.
        await both(b, target, 1, { type: "spring", visualDuration: 0.17 / t.speed, bounce: Math.min(0.2, 0.08 + t.juiciness * 0.14) });
      } else {
        // 1. Springs back until the neck catches it…
        await both(b, target, stuck, { duration: 0.08 / t.speed, ease: EASE_OUT, delay });
        if (run !== runId.current) return;
        // 2. …then it is drawn in and swallowed.
        await both(b, target, 0, { duration: (0.05 + 0.03 * t.gooeyness) / t.speed, ease: EASE_OUT });
        // The last one swallowed spatters a little.
        if (i === 0 && run === runId.current) splash(t.splashes / 2, radius * 0.75);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Radius or direction changed while open: move straight to the new spots.
  useEffect(() => {
    if (!open) return;
    items.forEach((_, i) => {
      bubbles[i].x.set(targets[i].x);
      bubbles[i].y.set(targets[i].y);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radius, direction]);

  const close = useCallback((returnFocus: boolean, keyboard = false) => {
    viaKeys.current = keyboard;
    setOpen(false);
    setActive(null);
    setHovered(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // Click outside closes.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, close]);

  // Move focus to the active item.
  useEffect(() => {
    if (open && active !== null) itemRefs.current[active]?.focus();
  }, [open, active]);

  const press = (down: boolean) => {
    if (t.juiciness <= 0) return;
    const j = t.juiciness;
    // Press feedback lands in ~100–160 ms; the release springs back a touch.
    const tr: Transition = down
      ? { type: "spring", stiffness: 800, damping: 36 }
      : { type: "spring", stiffness: 600, damping: 26 - j * 10 };
    animate(tsx, down ? 1 + 0.12 * j : 1, tr);
    animate(tsy, down ? 1 - 0.16 * j : 1, tr);
  };

  const toggle = (viaKeyboard: boolean) => {
    if (!viaKeyboard) {
      sloshSide.current *= -1;
      kickSlosh({ tilt: triggerTilt, bob: triggerBob }, sloshing, 1, sloshSide.current);
    }
    if (open) close(false, viaKeyboard);
    else {
      viaKeys.current = viaKeyboard;
      setOpen(true);
      setActive(viaKeyboard ? 0 : null);
    }
  };

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) viaKeys.current = true;
      setOpen(true);
      setActive(e.key === "ArrowUp" ? items.length - 1 : 0);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      close(true, true);
    }
  };

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = items.length;
    const i = active ?? 0;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i + 1) % n);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i - 1 + n) % n);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(n - 1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close(true, true);
    } else if (e.key === "Tab") {
      close(false, true);
    } else if (e.key.length === 1 && /\S/.test(e.key)) {
      // Type-ahead: jump to the next item starting with that letter.
      const ch = e.key.toLowerCase();
      for (let k = 1; k <= n; k++) {
        const j = (i + k) % n;
        if (items[j].label.toLowerCase().startsWith(ch)) {
          setActive(j);
          break;
        }
      }
    }
  };

  const choose = (id: string, viaKeyboard: boolean) => {
    onSelect(id);
    close(true, viaKeyboard);
  };

  // Gooeyness: a bigger blur makes longer strands; the threshold keeps edges crisp.
  const blur = 3 + t.gooeyness * 11;
  const slope = 18 + blur;
  // Blurring pulls a small circle's edge inward; pad the goo shapes by the
  // same amount so at rest the juice meets the bubble's rim exactly.
  const pad = goo ? blur * PAD_PER_BLUR : 0;

  return (
    <div
      ref={root}
      className={className ? `cj-splash ${className}` : "cj-splash"}
      style={style}
      data-juice={level}
      data-open={open || undefined}
    >
      {goo && (
        <svg className="cj-splash__defs" aria-hidden="true" focusable="false">
          {/* sRGB: blending in linear light greys the purple out at the edges. */}
          <filter id={filterId} x="-50%" y="-50%" width="200%" height="200%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blur" />
            {/* Sharp alpha step centred on 0.5, where a blurred circle's real edge is,
                so the goo is exactly the size of the bubble at rest. */}
            <feColorMatrix in="blur" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${slope} -${(slope - 1) / 2}`} result="goo" />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </svg>
      )}

      {/* Goo layer: juice shapes only, under the filter. */}
      <div className="cj-splash__goo" style={goo ? { filter: `url(#${filterId})` } : undefined} aria-hidden="true">
        <motion.span
          className="cj-splash__blob cj-splash__blob--trigger"
          style={{ width: TRIGGER + pad, height: TRIGGER + pad, margin: -(TRIGGER + pad) / 2, scaleX: tsx, scaleY: tsy }}
        />
        {goo && items.map((it, i) => (
          <Neck key={`n-${it.id}`} b={bubbles[i]} radius={radius} angle={dirs[i]} gooeyness={t.gooeyness} />
        ))}
        {items.map((it, i) => (
          <GooBlob key={it.id} b={bubbles[i]} radius={radius} angle={dirs[i]} juiciness={goo ? t.juiciness : 0} pad={pad} />
        ))}
        {goo && t.juiciness > 0.15 && items.map((it, i) => <Trail key={`t-${it.id}`} b={bubbles[i]} juiciness={t.juiciness} />)}
      </div>

      {/* Splashes: droplets thrown out around the burst. */}
      <div className="cj-splash__splashes" aria-hidden="true">
        {splashes.map((s) => (
          <Droplet key={s.key} s={s} onDone={dropDone} />
        ))}
      </div>

      {/* Crisp layer: the real controls. */}
      <div id={menuId} role="menu" aria-label={label} className="cj-splash__menu" onKeyDown={onMenuKey} inert={!open} aria-hidden={!open || undefined}>
        {items.map((it, i) => (
          <MenuItem
            key={it.id}
            item={it}
            b={bubbles[i]}
            radius={radius}
            active={open && (hovered === null ? active === i : hovered === i)}
            focusable={open && (active ?? 0) === i}
            disabled={!open}
            setRef={(el) => {
              itemRefs.current[i] = el;
            }}
            onChoose={(viaKeyboard) => choose(it.id, viaKeyboard)}
            onHover={(on) => open && setHovered(on ? i : null)}
            onFocusItem={() => setActive(i)}
            onPress={() => kickSlosh(bubbles[i], sloshing, 0.7, 1)}
          />
        ))}
      </div>

      <motion.button
        ref={triggerRef}
        type="button"
        className="cj-splash__trigger"
        style={{ width: TRIGGER, height: TRIGGER, scaleX: tsx, scaleY: tsy }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={open ? "Close menu" : label}
        onClick={(e) => toggle(e.detail === 0)}
        onKeyDown={onTriggerKey}
        onPointerDown={() => press(true)}
        onPointerUp={() => press(false)}
        onPointerLeave={() => press(false)}
      >
        <span className="cj-splash__shade" aria-hidden="true" />
        <Slosh v={{ tilt: triggerTilt, bob: triggerBob }} />
        <span className="cj-splash__gloss" aria-hidden="true" />
        <span className="cj-splash__plus" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
      </motion.button>
    </div>
  );
}

interface MenuItemProps {
  item: SplashMenuItem;
  b: Bubble;
  radius: number;
  active: boolean;
  focusable: boolean;
  disabled: boolean;
  setRef: (el: HTMLButtonElement | null) => void;
  onChoose: (viaKeyboard: boolean) => void;
  onHover: (on: boolean) => void;
  onFocusItem: () => void;
  onPress: () => void;
}

/** The crisp button for a bubble: grows and shows its icon as it moves out. */
function MenuItem({ item, b, radius, active, focusable, disabled, setRef, onChoose, onHover, onFocusItem, onPress }: MenuItemProps) {
  const dist = useTransform([b.x, b.y], ([x, y]: number[]) => Math.min(1, Math.hypot(x, y) / radius));
  const scale = useTransform(dist, (d) => 0.5 + 0.5 * d);
  const iconOpacity = useTransform(dist, [0.35, 0.8], [0, 1]);
  return (
    <motion.span className="cj-splash__slot" style={{ x: b.x, y: b.y, scale }}>
      <button
        ref={setRef}
        type="button"
        role="menuitem"
        className="cj-splash__item"
        style={{ width: ITEM, height: ITEM }}
        tabIndex={focusable ? 0 : -1}
        aria-label={item.label}
        disabled={disabled}
        onClick={(e) => onChoose(e.detail === 0)}
        onPointerEnter={() => onHover(true)}
        onPointerLeave={() => onHover(false)}
        onFocus={onFocusItem}
        onPointerDown={onPress}
      >
        <motion.span className="cj-splash__fade" style={{ opacity: iconOpacity }} aria-hidden="true">
          <span className="cj-splash__shade" />
          <Slosh v={b} />
        </motion.span>
        <motion.span className="cj-splash__gloss" style={{ opacity: iconOpacity }} aria-hidden="true" />
        <motion.span className="cj-splash__icon" style={{ opacity: iconOpacity }} aria-hidden="true">
          {item.icon}
        </motion.span>
      </button>
      <span className="cj-splash__label" data-on={active || undefined} aria-hidden="true">
        {item.label}
      </span>
    </motion.span>
  );
}
