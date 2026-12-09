import { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import { HoldButton } from "./components/hold-button";
import type { HoldState, Juice, Surface } from "./components/hold-button";
import "./styles/demo.css";

/** Set once the public repo exists. Links are hidden while empty. */
const REPO_URL = "";

const LEVELS: { value: Juice; label: string }[] = [
  { value: 0, label: "Subtle" },
  { value: 1, label: "Juicy" },
  { value: 2, label: "Extra" },
];

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const INSTALL = "npm install motion";
const USAGE = `import { HoldButton } from "./components/hold-button";

<HoldButton
  onConfirm={() => api.deleteProject(id)} // may return a promise
  confirmedLabel="Deleted"
>
  Hold to delete
</HoldButton>`;

const FILES = [
  "components/hold-button/HoldButton.tsx",
  "components/hold-button/HoldButton.css",
  "components/hold-button/useHold.ts",
  "components/hold-button/Liquid.tsx",
  "components/hold-button/juice.ts",
  "components/hold-button/index.ts",
  "styles/tokens.css",
];

export default function App() {
  const params = new URLSearchParams(window.location.search);
  if (params.has("loop")) return <LoopMode />;
  if (params.has("compare")) return <CompareMode />;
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

        <section className="demo__section" aria-labelledby="use-it">
          <h2 id="use-it">Use it</h2>
          <p>Copy these files into your project and install <code>motion</code>.</p>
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

/** ?loop: the button alone, playing hold, confirm, reset, then an early release. */
function LoopMode() {
  const wrap = useRef<HTMLDivElement>(null);
  const param = Number(new URLSearchParams(window.location.search).get("juice"));
  const juice: Juice = param === 0 || param === 2 ? param : 1;

  useEffect(() => {
    let alive = true;
    const press = (type: "pointerdown" | "pointerup") => {
      const b = wrap.current?.querySelector("button");
      b?.dispatchEvent(
        new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, pointerType: "mouse", isPrimary: true }),
      );
    };
    (async () => {
      await sleep(900);
      while (alive) {
        press("pointerdown");
        await sleep(1400);
        press("pointerup");
        await sleep(700 + 1600 + 700); // working, confirmed, drain back
        if (!alive) break;
        await sleep(700);
        press("pointerdown");
        await sleep(650);
        press("pointerup");
        await sleep(1500);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="loop" ref={wrap}>
      <HoldButton juice={juice} confirmedLabel="Deleted" resetAfter={1600} onConfirm={() => sleep(700)}>
        Hold to delete
      </HoldButton>
    </div>
  );
}

const SURFACES: { value: Surface; name: string; note: string }[] = [
  { value: "solid", name: "Current", note: "Solid raspberry, highlight and inner shadow." },
  { value: "frost", name: "Frosted cup", note: "A milky matte vessel; the juice shows through it. From the cup, basket and bag." },
  { value: "backlit", name: "Backlit jelly", note: "Lit from behind: deep rim, wet highlight, coloured light on the page. From the asterisk, blob and strawberry." },
  { value: "hybrid", name: "Hybrid", note: "Frosted shell with glowing juice inside, a wet shine on the surface and light cast as it fills." },
];

/** ?compare: the surface directions side by side. */
function CompareMode() {
  const [juice, setJuice] = useState<Juice>(1);
  const [failNext, setFailNext] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);

  const onConfirm = useCallback(
    () =>
      new Promise<void>((resolve, reject) =>
        setTimeout(() => (failNext ? reject(new Error("Couldn't delete")) : resolve()), 900),
      ),
    [failNext],
  );

  // Press and hold every button at once, so they can be compared frame by frame.
  const playAll = async () => {
    if (playing) return;
    setPlaying(true);
    const buttons = [...(grid.current?.querySelectorAll<HTMLButtonElement>(".cj-hold") ?? [])];
    const send = (type: "pointerdown" | "pointerup") =>
      buttons.forEach((b) =>
        b.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, pointerType: "mouse", isPrimary: true })),
      );
    send("pointerdown");
    await sleep(650);
    send("pointerup");
    await sleep(1100);
    send("pointerdown");
    await sleep(1400);
    send("pointerup");
    await sleep(3200);
    setPlaying(false);
  };

  return (
    <div className="demo demo--wide">
      <header className="demo__head">
        <p className="demo__brand">Creative Juice · surface study</p>
        <h1>Three directions</h1>
        <p className="demo__lede">
          Same button, same behaviour. Only the surface changes. Hold any of them, or play all four at once.
        </p>
      </header>

      <div className="demo__controls compare__controls">
        <fieldset className="seg" data-level={juice}>
          <legend>Juice</legend>
          {LEVELS.map((l) => (
            <label key={l.value} className="seg__item">
              <input type="radio" name="juice" value={l.value} checked={juice === l.value} onChange={() => setJuice(l.value)} />
              <span>{l.label}</span>
            </label>
          ))}
        </fieldset>
        <label className="toggle">
          <input type="checkbox" checked={failNext} onChange={(e) => setFailNext(e.target.checked)} />
          <span className="toggle__track" aria-hidden="true" />
          Simulate failure
        </label>
        <button type="button" className="compare__play" onClick={playAll} disabled={playing}>
          {playing ? "Playing…" : "Play all"}
        </button>
      </div>

      <div className="compare" ref={grid}>
        {SURFACES.map((s) => (
          <section key={s.value} className="compare__cell" aria-labelledby={`s-${s.value}`}>
            <div className="compare__stage">
              <HoldButton surface={s.value} juice={juice} confirmedLabel="Deleted" onConfirm={onConfirm}>
                Hold to delete
              </HoldButton>
            </div>
            <h2 id={`s-${s.value}`}>{s.name}</h2>
            <p className="demo__muted">{s.note}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
