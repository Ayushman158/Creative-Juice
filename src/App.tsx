import { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig, animate } from "motion/react";
import { HoldButton } from "./components/hold-button";
import { SquishButton } from "./components/squish-button";
import { LiquidMeter } from "./components/liquid-meter";
import { SPLASH_PRESETS, SplashMenu } from "./components/splash-menu";
import { DialRoot, useDialKitController } from "dialkit";
import "dialkit/styles.css";
import type { SquishState } from "./components/squish-button";
import type { HoldState, Juice } from "./components/hold-button";
import "./styles/demo.css";

const REPO_URL = "https://github.com/Ayushman158/Creative-Juice";

const LEVELS: { value: Juice; label: string }[] = [
  { value: 0, label: "Subtle" },
  { value: 1, label: "Juicy" },
  { value: 2, label: "Extra" },
];

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Live tuning dials: always on the dev server, and on a build with ?dials. */
const DIALS = import.meta.env.DEV || new URLSearchParams(window.location.search).has("dials");

const INSTALL = "npm install motion";
const USAGE = `import { HoldButton } from "./components/hold-button";
import { SquishButton } from "./components/squish-button";
import { LiquidMeter } from "./components/liquid-meter";
import { SplashMenu } from "./components/splash-menu";

// Both buttons accept a function that may return a promise.
<HoldButton onConfirm={() => api.deleteProject(id)} confirmedLabel="Deleted">
  Hold to delete
</HoldButton>

<SquishButton onPress={() => api.publish()} successLabel="Published">
  Publish
</SquishButton>

<LiquidMeter label="Uploading 3 files" value={percent} completeLabel="Uploaded" />

<SplashMenu label="Create" items={[{ id: "note", label: "Note", icon: <PencilIcon /> }]} onSelect={create} />`;

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" width="20" height="20">
    <path d={d} />
  </svg>
);

const SPLASH_ITEMS = [
  { id: "note", label: "Note", icon: icon("M4 20h4L19 9l-4-4L4 16v4ZM14 6l4 4") },
  { id: "photo", label: "Photo", icon: icon("M4 8h3l2-3h6l2 3h3v11H4V8Zm8 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z") },
  { id: "voice", label: "Voice", icon: icon("M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v4") },
];

const FILES = [
  "components/hold-button/HoldButton.tsx",
  "components/hold-button/HoldButton.css",
  "components/hold-button/useHold.ts",
  "components/hold-button/Liquid.tsx",
  "components/hold-button/juice.ts",
  "components/hold-button/index.ts",
  "styles/tokens.css",
  "components/squish-button/SquishButton.tsx",
  "components/squish-button/SquishButton.css",
  "components/squish-button/useSquish.ts",
  "components/squish-button/index.ts",
  "components/liquid-meter/LiquidMeter.tsx",
  "components/liquid-meter/LiquidMeter.css",
  "components/liquid-meter/surface.ts",
  "components/liquid-meter/index.ts",
  "components/splash-menu/SplashMenu.tsx",
  "components/splash-menu/SplashMenu.css",
  "components/splash-menu/Slosh.tsx",
  "components/splash-menu/kickSlosh.ts",
  "components/splash-menu/presets.ts",
  "components/splash-menu/index.ts",
];

export default function App() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("loop") === "splash") return <SplashLoop />;
  if (params.has("loop")) return <LoopMode />;
  return <Demo />;
}

function Demo() {
  const [juice, setJuice] = useState<Juice>(1);
  const [reduced, setReduced] = useState(false);
  const [failNext, setFailNext] = useState(false);
  const [state, setState] = useState<HoldState>("idle");
  const [deleted, setDeleted] = useState(false);
  const [round, setRound] = useState(0);
  const [copied, setCopied] = useState(false);

  const onConfirm = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        if (failNext) {
          setTimeout(() => reject(new Error("Couldn't delete")), 1200);
        } else {
          setTimeout(() => {
            resolve();
            setDeleted(true);
          }, 1000);
        }
      }),
    [failNext],
  );

  const [squishState, setSquishState] = useState<SquishState>("idle");
  const [picked, setPicked] = useState<string | null>(null);
  // Dials for the Splash menu. Picking a juice level loads its preset here.
  const splashDials = useDialKitController("Splash menu", {
    speed: [SPLASH_PRESETS[1].speed, 0.4, 2.5, 0.05],
    gooeyness: [SPLASH_PRESETS[1].gooeyness, 0, 1, 0.01],
    juiciness: [SPLASH_PRESETS[1].juiciness, 0, 1, 0.01],
    splashes: [SPLASH_PRESETS[1].splashes, 0, 16, 1],
    radius: [80, 50, 130, 1],
  });
  const { setValues: setSplashDials } = splashDials;
  useEffect(() => {
    setSplashDials({ ...SPLASH_PRESETS[juice] });
  }, [juice, setSplashDials]);
  const dial = splashDials.values;
  const [upload, setUpload] = useState(0);
  const uploading = useRef(false);
  const runUpload = async () => {
    if (uploading.current) return;
    uploading.current = true;
    setUpload(0);
    await sleep(400);
    // Uneven steps, like a real upload.
    for (const step of [8, 21, 27, 46, 58, 64, 81, 93, 100]) {
      setUpload(step);
      await sleep(380 + ((step * 37) % 5) * 90);
    }
    uploading.current = false;
  };
  const onPublish = useCallback(
    () =>
      new Promise<void>((resolve, reject) =>
        setTimeout(() => (failNext ? reject(new Error("Couldn't publish")) : resolve()), 1200),
      ),
    [failNext],
  );

  const reset = () => {
    setDeleted(false);
    setRound((n) => n + 1);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${INSTALL}\n\n${USAGE}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <MotionConfig reducedMotion={reduced ? "always" : "user"}>
      {DIALS && <DialRoot position="bottom-right" productionEnabled defaultOpen />}
      <div className="demo">
        <header className="demo__head">
          <p className="demo__brand">Creative Juice</p>
          <h1>Hold to confirm</h1>
          <p className="demo__lede">
            A button for risky actions. Press and hold: liquid fills it, letting go early drains it
            back, and holding to the end confirms.
          </p>
        </header>

        <section className="demo__stage" aria-label="Demo">
          <div className="demo__card">
            <h2>Delete project?</h2>
            <p className="demo__muted">This removes the project and its files for everyone on the team.</p>
            <div className="demo__action">
              <HoldButton
                key={round}
                juice={juice}
                confirmedLabel="Deleted"
                resetAfter={null}
                onConfirm={onConfirm}
                onStateChange={setState}
              >
                Hold to delete
              </HoldButton>
            </div>
            <div className="demo__foot">
              <p className="demo__result" aria-live="polite">
                {deleted && (
                  <>
                    Project deleted.{" "}
                    <button type="button" className="demo__link" onClick={reset}>
                      Reset
                    </button>
                  </>
                )}
              </p>
              <p className="demo__state">
                state <code>{state}</code>
              </p>
            </div>
          </div>

          <div className="demo__controls">
            <fieldset className="seg" data-level={juice}>
              <legend>Juice</legend>
              {LEVELS.map((l) => (
                <label key={l.value} className="seg__item">
                  <input
                    type="radio"
                    name="juice"
                    value={l.value}
                    checked={juice === l.value}
                    onChange={() => setJuice(l.value)}
                  />
                  <span>{l.label}</span>
                </label>
              ))}
            </fieldset>

            <label className="toggle">
              <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} />
              <span className="toggle__track" aria-hidden="true" />
              Reduced motion
            </label>

            <label className="toggle">
              <input type="checkbox" checked={failNext} onChange={(e) => setFailNext(e.target.checked)} />
              <span className="toggle__track" aria-hidden="true" />
              Simulate failure
            </label>
          </div>
        </section>

        <section className="demo__section" aria-labelledby="squish">
          <h2 id="squish">Squish button</h2>
          <p className="demo__muted">
            For everyday actions. It squishes when you press it, the juice sloshes when you let go, and
            it shows the request working, then done or failed. The controls above apply here too.
          </p>
          <div className="demo__card demo__card--squish">
            <h3>Ready to publish?</h3>
            <p className="demo__muted">Your changes go live for everyone.</p>
            <div className="demo__action">
              <SquishButton
                juice={juice}
                successLabel="Published"
                onPress={onPublish}
                onStateChange={setSquishState}
              >
                Publish
              </SquishButton>
            </div>
            <div className="demo__foot">
              <p className="demo__result" />
              <p className="demo__state">
                state <code>{squishState}</code>
              </p>
            </div>
          </div>
        </section>

        <section className="demo__section" aria-labelledby="meter">
          <h2 id="meter">Liquid meter</h2>
          <p className="demo__muted">
            For progress and amounts. Juice runs in at a steady pace and its surface behaves like
            liquid: the pour pushes up a surge, ripples run back, droplets hop and splash, and when it
            stops it sloshes once and settles. The juice control above applies here too.
          </p>
          <div className="demo__card demo__card--meters">
            <LiquidMeter
              label="Uploading 3 files"
              value={upload}
              completeLabel="Uploaded"
              juice={juice}
            />
            <p className="demo__meter-actions">
              <button type="button" className="demo__link" onClick={runUpload}>
                {upload === 0 ? "Start upload" : "Upload again"}
              </button>
            </p>
            <LiquidMeter
              label="Storage"
              value={1.4}
              max={2}
              format={(v, m) => `${v} GB of ${m} GB`}
              juice={juice}
            />
          </div>
        </section>

        <section className="demo__section" aria-labelledby="splash">
          <h2 id="splash">Splash menu</h2>
          <p className="demo__muted">
            For a few quick actions. The juice bubble bursts into action bubbles that stretch and pinch off
            like liquid, and merge back when it closes. Inspired by Divyansh's Liquid Menu. The juice
            control above applies here too.
          </p>
          <div className="demo__card demo__card--splash">
            <p className="demo__splash-result" aria-live="polite">
              {picked ? `Picked: ${picked}` : "Nothing picked yet"}
            </p>
            <div className="demo__splash-stage">
              <SplashMenu
                juice={juice}
                tuning={
                  DIALS
                    ? { speed: dial.speed, gooeyness: dial.gooeyness, juiciness: dial.juiciness, splashes: dial.splashes }
                    : undefined
                }
                radius={DIALS ? dial.radius : 80}
                label="Create"
                items={SPLASH_ITEMS}
                onSelect={(id) => setPicked(SPLASH_ITEMS.find((i) => i.id === id)?.label ?? id)}
              />
            </div>
          </div>
        </section>

        <section className="demo__section" aria-labelledby="use-it">
          <h2 id="use-it">Use it</h2>
          <p>
            Copy these files into your project and install <code>motion</code>. The squish button uses the hold
            button's files, so copy both folders for it.
          </p>
          <ul className="demo__files">
            {FILES.map((f) => (
              <li key={f}>
                <code>src/{f}</code>
              </li>
            ))}
          </ul>
          <div className="code">
            <button type="button" className="code__copy" onClick={copy}>
              {copied ? "Copied" : "Copy"}
            </button>
            <pre>
              <code>{`${INSTALL}\n\n${USAGE}`}</code>
            </pre>
          </div>
          <p className="demo__muted">
            Recolour it with one variable: <code>--cj-liquid</code> on the button or any parent.
            {REPO_URL && (
              <>
                {" "}
                <a href={REPO_URL}>Source on GitHub</a> · <a href={`${REPO_URL}/blob/main/LICENSE`}>MIT licence</a>
              </>
            )}
          </p>
        </section>

        <section className="demo__section" aria-labelledby="built">
          <h2 id="built">How it's built</h2>
          <ul className="demo__built">
            <li>A time-driven state machine on a native button: pointer capture, Space and Enter, and a two-press path for keyboards.</li>
            <li>The liquid is a clipped SVG wave moved only with transforms, driven by Motion values, so holding never re-renders React.</li>
            <li>One juice prop sets the feel; reduced motion always gets the plain level.</li>
          </ul>
        </section>
      </div>
    </MotionConfig>
  );
}

/**
 * ?loop: the button alone, playing one seamless cycle on repeat, for screen recording.
 * &juice=0|1|2 picks the level, &dark puts it on a dark background,
 * &cursor shows a pointer so viewers can see the press.
 * Each cycle start sets <body data-cycle="n">, so a recorder can cut exactly one loop.
 */
function LoopMode() {
  const wrap = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const params = new URLSearchParams(window.location.search);
  const param = Number(params.get("juice"));
  const juice: Juice = param === 0 || param === 2 ? param : 1;
  const dark = params.has("dark");
  const showCursor = params.has("cursor");

  useEffect(() => {
    let alive = true;
    const button = () => wrap.current?.querySelector("button");
    const press = (type: "pointerdown" | "pointerup") =>
      button()?.dispatchEvent(
        new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, pointerType: "mouse", isPrimary: true }),
      );
    // Cursor positions, relative to the button's centre.
    const REST = { x: 150, y: 96 };
    const ON = { x: 34, y: 6 };
    const move = (to: { x: number; y: number }, duration: number) =>
      cursor.current
        ? animate(cursor.current, { x: to.x, y: to.y }, { duration, ease: [0.45, 0, 0.2, 1] })
        : Promise.resolve();
    const squeeze = (down: boolean) =>
      cursor.current && animate(cursor.current, { scale: down ? 0.86 : 1 }, { duration: 0.09, ease: "easeOut" });
    if (cursor.current) animate(cursor.current, { x: REST.x, y: REST.y, scale: 1 }, { duration: 0 });

    (async () => {
      let n = 0;
      await sleep(600);
      while (alive) {
        document.body.dataset.cycle = String(++n);
        await sleep(700);
        await move(ON, 0.55);
        // 1. Hold all the way: working, then Deleted, then it resets.
        squeeze(true);
        press("pointerdown");
        await sleep(1350);
        press("pointerup");
        squeeze(false);
        await sleep(700 + 1600 + 650);
        // 2. Let go early: it snaps back.
        squeeze(true);
        press("pointerdown");
        await sleep(620);
        press("pointerup");
        squeeze(false);
        await sleep(800);
        // 3. A quick tap: the hint.
        squeeze(true);
        press("pointerdown");
        await sleep(70);
        press("pointerup");
        squeeze(false);
        await sleep(1450);
        await move(REST, 0.55);
        await sleep(400);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className={dark ? "loop loop--dark" : "loop"} ref={wrap}>
      <div className="loop__stage">
        <HoldButton juice={juice} confirmedLabel="Deleted" resetAfter={1600} onConfirm={() => sleep(700)}>
          Hold to delete
        </HoldButton>
        {showCursor && (
          <span className="loop__cursor" ref={cursor} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="24" height="24">
              <path d="M5 3.2v15.6l4.3-4.1 2.7 6.2 2.6-1.1-2.7-6.1H18L5 3.2Z" />
            </svg>
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * ?loop=splash: the Splash menu alone, for recording. A cursor opens it,
 * glides across the bubbles (their labels show), picks one and closes it,
 * in a seamless loop. &white for a white background, &juice=0|1|2 (default 2).
 */
function SplashLoop() {
  const wrap = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const params = new URLSearchParams(window.location.search);
  const param = params.get("juice");
  const juice: Juice = param === "0" ? 0 : param === "1" ? 1 : 2;
  const white = params.has("white");

  useEffect(() => {
    let alive = true;
    const q = <T extends Element>(sel: string, i = 0) => wrap.current?.querySelectorAll<T>(sel)[i];
    const fire = (el: Element | undefined, type: string) => {
      if (!el) return;
      if (type === "click") el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      else el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, pointerType: "mouse", isPrimary: true }));
    };
    // Cursor spots, relative to the "+" (the bubbles fan above it at radius 80).
    const REST = { x: 120, y: 64 };
    const ON = (x: number, y: number) => ({ x: x + 6, y: y + 6 });
    const spots = [ON(-61, -51), ON(0, -80), ON(61, -51)];
    const move = (to: { x: number; y: number }, duration: number) =>
      cursor.current ? animate(cursor.current, { x: to.x, y: to.y }, { duration, ease: [0.45, 0, 0.2, 1] }) : Promise.resolve();
    const squeeze = (down: boolean) =>
      cursor.current && animate(cursor.current, { scale: down ? 0.86 : 1 }, { duration: 0.09, ease: "easeOut" });
    if (cursor.current) animate(cursor.current, { x: REST.x, y: REST.y, scale: 1 }, { duration: 0 });

    (async () => {
      let n = 0;
      await sleep(600);
      while (alive) {
        document.body.dataset.cycle = String(++n);
        await sleep(500);
        await move(ON(0, 0), 0.55);
        // Open.
        const trigger = q<HTMLButtonElement>(".cj-splash__trigger");
        squeeze(true);
        fire(trigger, "pointerdown");
        await sleep(120);
        fire(trigger, "pointerup");
        squeeze(false);
        fire(trigger, "click");
        await sleep(950);
        // Glide across the bubbles; each shows its label.
        for (const [k, wait] of [[0, 520], [1, 460], [2, 460]] as const) {
          await move(spots[k], 0.38);
          fire(q(".cj-splash__item", k), "pointerover");
          await sleep(wait);
        }
        await move(spots[1], 0.32);
        fire(q(".cj-splash__item", 1), "pointerover");
        await sleep(320);
        // Pick "Photo": the juice inside sloshes, then the menu merges back.
        const item = q<HTMLButtonElement>(".cj-splash__item", 1);
        squeeze(true);
        fire(item, "pointerdown");
        await sleep(140);
        squeeze(false);
        fire(item, "click");
        (document.activeElement as HTMLElement | null)?.blur();
        await sleep(1200);
        await move(REST, 0.55);
        await sleep(450);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className={white ? "loop loop--white" : "loop"} ref={wrap}>
      <div className="loop__stage">
        <SplashMenu juice={juice} label="Create" items={SPLASH_ITEMS} onSelect={() => {}} />
        <span className="loop__cursor" ref={cursor} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="24" height="24">
            <path d="M5 3.2v15.6l4.3-4.1 2.7 6.2 2.6-1.1-2.7-6.1H18L5 3.2Z" />
          </svg>
        </span>
      </div>
    </div>
  );
}
