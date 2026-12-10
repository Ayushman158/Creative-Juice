import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import {
  animate,
  motion,
  motionValue,
  useMotionValue,
  useReducedMotionConfig,
  useSpring,
  useTransform,
} from "motion/react";
import type { MotionValue, Transition } from "motion/react";
import { SPLASH_PRESETS } from "./presets";
import type { Juice, SplashTuning } from "./presets";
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

function angles(n: number, direction: SplashMenuProps["direction"]) {
  if (direction === "around") return Array.from({ length: n }, (_, i) => -90 + (360 / n) * i);
  const span = Math.min(150, 50 * (n - 1));
  const centre = direction === "down" ? 90 : -90;
  if (n === 1) return [centre];
  return Array.from({ length: n }, (_, i) => centre - span / 2 + (span / (n - 1)) * i);
}

interface Bubble {
  x: MotionValue<number>;
  y: MotionValue<number>;
}

/** A bubble's goo shape: its size follows its distance from the "+". */
function GooBlob({ b, radius }: { b: Bubble; radius: number }) {
  const scale = useTransform([b.x, b.y], ([x, y]: number[]) => 0.5 + 0.5 * Math.min(1, Math.hypot(x, y) / radius));
  return <motion.span className="cj-splash__blob" style={{ x: b.x, y: b.y, scale, width: ITEM, height: ITEM, margin: -ITEM / 2 }} />;
}

/** A droplet that lags behind its bubble, so the goo stretches into a strand. */
function Trail({ b, juiciness }: { b: Bubble; juiciness: number }) {
  const spring = { stiffness: 220 - juiciness * 90, damping: 14 + (1 - juiciness) * 8 };
  const x = useSpring(b.x, spring);
  const y = useSpring(b.y, spring);
  const size = ITEM * (0.3 + 0.18 * juiciness);
  return <motion.span className="cj-splash__blob" style={{ x, y, width: size, height: size, margin: -size / 2 }} />;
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
    () => Array.from({ length: items.length }, () => ({ x: motionValue(0), y: motionValue(0) })),
    [items.length],
  );
  // The "+" squash, shared by its goo shape and its button.
  const tsx = useMotionValue(1);
  const tsy = useMotionValue(1);

  const targets = angles(items.length, direction).map((a) => ({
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
          size: 4 + Math.random() * 5 * (0.5 + t.juiciness),
          duration: (0.55 + Math.random() * 0.3) / Math.sqrt(t.speed),
        };
      });
      setSplashes((list) => [...list, ...fresh]);
    },
    [items.length, direction, t.juiciness, t.speed],
  );
  const dropDone = useCallback((key: number) => setSplashes((list) => list.filter((s) => s.key !== key)), []);

  // Burst out / pull back in. Time-based springs: speed sets the duration,
  // juiciness the bounce.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const out: Transition =
      level === 0 && t.juiciness === 0
        ? { duration: 0.18 / t.speed, ease: "easeOut" }
        : { type: "spring", visualDuration: 0.42 / t.speed, bounce: 0.05 + t.juiciness * 0.4 };
    const back: Transition =
      level === 0 && t.juiciness === 0
        ? { duration: 0.16 / t.speed, ease: "easeIn" }
        : { type: "spring", visualDuration: 0.36 / t.speed, bounce: t.juiciness * 0.12 };
    const stagger = (0.012 + t.juiciness * 0.02) / t.speed;
    items.forEach((_, i) => {
      const b = bubbles[i];
      const target = targets[i];
      const delay = open ? i * stagger : (items.length - 1 - i) * stagger * 0.6;
      animate(b.x, open ? target.x : 0, { ...(open ? out : back), delay });
      animate(b.y, open ? target.y : 0, { ...(open ? out : back), delay });
    });
    if (open) splash(t.splashes, radius * 1.45);
    else splash(t.splashes / 2, radius * 0.75);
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

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setActive(null);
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
    const tr: Transition = down
      ? { type: "spring", stiffness: 600, damping: 22 }
      : { type: "spring", stiffness: 420, damping: 22 - j * 13 };
    animate(tsx, down ? 1 + 0.12 * j : 1, tr);
    animate(tsy, down ? 1 - 0.16 * j : 1, tr);
  };

  const toggle = (viaKeyboard: boolean) => {
    if (open) close(false);
    else {
      setOpen(true);
      setActive(viaKeyboard ? 0 : null);
    }
  };

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive(e.key === "ArrowUp" ? items.length - 1 : 0);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      close(true);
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
      close(true);
    } else if (e.key === "Tab") {
      close(false);
    }
  };

  const choose = (id: string) => {
    onSelect(id);
    close(true);
  };

  // Gooeyness: a bigger blur makes longer strands; the threshold keeps edges crisp.
  const blur = 3 + t.gooeyness * 11;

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
          <filter id={filterId} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blur" />
            <feColorMatrix in="blur" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${18 + blur} -${7 + blur * 0.35}`} result="goo" />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </svg>
      )}

      {/* Goo layer: juice shapes only, under the filter. */}
      <div className="cj-splash__goo" style={goo ? { filter: `url(#${filterId})` } : undefined} aria-hidden="true">
        <motion.span
          className="cj-splash__blob cj-splash__blob--trigger"
          style={{ width: TRIGGER, height: TRIGGER, margin: -TRIGGER / 2, scaleX: tsx, scaleY: tsy }}
        />
        {items.map((it, i) => (
          <GooBlob key={it.id} b={bubbles[i]} radius={radius} />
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
            active={open && active === i}
            focusable={open && (active ?? 0) === i}
            disabled={!open}
            setRef={(el) => {
              itemRefs.current[i] = el;
            }}
            onChoose={() => choose(it.id)}
            onHover={() => open && setActive(i)}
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
  onChoose: () => void;
  onHover: () => void;
}

/** The crisp button for a bubble: grows and shows its icon as it moves out. */
function MenuItem({ item, b, radius, active, focusable, disabled, setRef, onChoose, onHover }: MenuItemProps) {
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
        onClick={onChoose}
        onPointerEnter={onHover}
        onFocus={onHover}
      >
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
