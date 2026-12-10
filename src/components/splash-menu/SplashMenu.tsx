import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { animate, motion, motionValue, useMotionValue, useReducedMotionConfig, useSpring } from "motion/react";
import type { MotionValue, Transition } from "motion/react";
import "./SplashMenu.css";

/*
  Splash menu: a juice bubble that bursts into action bubbles.

  Two layers share the same motion values:
  - the goo layer: plain juice shapes under a small blur + threshold filter,
    so bubbles stretch into strands as they separate and merge as they meet;
  - the crisp layer: the real buttons, with gloss, icons and labels, never
    blurred.
  Inspired by Divyansh's (@wtfdivyansh) Liquid Menu.
*/

export type Juice = 0 | 1 | 2;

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
  /** Where the bubbles go: a fan above the button, or all the way around. */
  direction?: "up" | "down" | "around";
  /** Distance from the centre of the "+" to each bubble, px. */
  radius?: number;
  className?: string;
  style?: CSSProperties;
}

const LEVEL = {
  0: { goo: false, out: { duration: 0.16 } as Transition, back: { duration: 0.14 } as Transition, stagger: 0, trail: false, squash: null },
  1: {
    goo: true,
    out: { type: "spring", stiffness: 380, damping: 20 } as Transition,
    back: { type: "spring", stiffness: 520, damping: 34 } as Transition,
    stagger: 0.035,
    trail: false,
    squash: { scale: 0.9 },
  },
  2: {
    goo: true,
    out: { type: "spring", stiffness: 340, damping: 13 } as Transition,
    back: { type: "spring", stiffness: 480, damping: 26 } as Transition,
    stagger: 0.05,
    trail: true,
    squash: { scaleX: 1.12, scaleY: 0.86 },
  },
} as const;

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
  s: MotionValue<number>;
}

/** A droplet that lags behind its bubble, so the goo stretches into a strand. */
function Trail({ b, size }: { b: Bubble; size: number }) {
  const x = useSpring(b.x, { stiffness: 170, damping: 15 });
  const y = useSpring(b.y, { stiffness: 170, damping: 15 });
  return <motion.span className="cj-splash__blob cj-splash__blob--trail" style={{ x, y, width: size, height: size, margin: -size / 2 }} />;
}

export function SplashMenu({
  items,
  onSelect,
  label = "Open menu",
  juice = 1,
  direction = "up",
  radius = 80,
  className,
  style,
}: SplashMenuProps) {
  const reduced = useReducedMotionConfig() ?? false;
  const level: Juice = reduced ? 0 : juice;
  const cfg = LEVEL[level];

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const uid = useId();
  const filterId = `${uid}-goo`;
  const menuId = `${uid}-menu`;

  // One set of motion values per bubble, shared by the goo and crisp layers.
  const bubbles = useMemo<Bubble[]>(
    () => Array.from({ length: items.length }, () => ({ x: motionValue(0), y: motionValue(0), s: motionValue(0) })),
    [items.length],
  );
  // The "+" squash, shared by its goo shape and its button.
  const tsx = useMotionValue(1);
  const tsy = useMotionValue(1);

  const targets = angles(items.length, direction).map((a) => ({
    x: Math.cos((a * Math.PI) / 180) * radius,
    y: Math.sin((a * Math.PI) / 180) * radius,
  }));

  // Burst out / pull back in.
  useEffect(() => {
    items.forEach((_, i) => {
      const b = bubbles[i];
      const t = targets[i];
      const delay = open ? i * cfg.stagger : (items.length - 1 - i) * cfg.stagger * 0.5;
      const tr = { ...(open ? cfg.out : cfg.back), delay };
      animate(b.x, open ? t.x : 0, tr);
      animate(b.y, open ? t.y : 0, tr);
      animate(b.s, open ? 1 : 0, { ...tr, ...(level === 0 ? {} : { type: "spring", stiffness: 420, damping: open ? 16 : 30 }) });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, level, radius, direction, bubbles]);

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
    const sq = cfg.squash;
    if (!sq) return;
    const [sx, sy] = "scale" in sq ? [sq.scale, sq.scale] : [sq.scaleX, sq.scaleY];
    const tr: Transition = down
      ? { type: "spring", stiffness: 600, damping: 22 }
      : { type: "spring", stiffness: 420, damping: level === 2 ? 9 : 18 };
    animate(tsx, down ? sx : 1, tr);
    animate(tsy, down ? sy : 1, tr);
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

  const size = 46; // item bubble, px
  const trigger = 56;

  return (
    <div
      ref={root}
      className={className ? `cj-splash ${className}` : "cj-splash"}
      style={style}
      data-juice={level}
      data-open={open || undefined}
    >
      {cfg.goo && (
        <svg className="cj-splash__defs" aria-hidden="true" focusable="false">
          <filter id={filterId}>
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" result="goo" />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </svg>
      )}

      {/* Goo layer: juice shapes only, under the filter. */}
      <div className="cj-splash__goo" style={cfg.goo ? { filter: `url(#${filterId})` } : undefined} aria-hidden="true">
        <motion.span
          className="cj-splash__blob cj-splash__blob--trigger"
          style={{ width: trigger, height: trigger, margin: -trigger / 2, scaleX: tsx, scaleY: tsy }}
        />
        {items.map((it, i) => (
          <motion.span
            key={it.id}
            className="cj-splash__blob"
            style={{ x: bubbles[i].x, y: bubbles[i].y, scale: bubbles[i].s, width: size, height: size, margin: -size / 2 }}
          />
        ))}
        {cfg.trail && items.map((it, i) => <Trail key={`t-${it.id}`} b={bubbles[i]} size={size * 0.42} />)}
      </div>

      {/* Crisp layer: the real controls. */}
      <div
        id={menuId}
        role="menu"
        aria-label={label}
        className="cj-splash__menu"
        onKeyDown={onMenuKey}
        inert={!open}
        aria-hidden={!open || undefined}
      >
        {items.map((it, i) => (
          <motion.span
            key={it.id}
            className="cj-splash__slot"
            style={{ x: bubbles[i].x, y: bubbles[i].y, scale: bubbles[i].s }}
          >
            <button
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              className="cj-splash__item"
              style={{ width: size, height: size }}
              tabIndex={open && (active ?? 0) === i ? 0 : -1}
              aria-label={it.label}
              disabled={!open}
              onClick={() => choose(it.id)}
              onPointerEnter={() => open && setActive(i)}
              onFocus={() => setActive(i)}
            >
              <span className="cj-splash__gloss" aria-hidden="true" />
              <span className="cj-splash__icon" aria-hidden="true">
                {it.icon}
              </span>
            </button>
            <span className="cj-splash__label" data-on={(open && active === i) || undefined} aria-hidden="true">
              {it.label}
            </span>
          </motion.span>
        ))}
      </div>

      <motion.button
        ref={triggerRef}
        type="button"
        className="cj-splash__trigger"
        style={{ width: trigger, height: trigger, scaleX: tsx, scaleY: tsy }}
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
