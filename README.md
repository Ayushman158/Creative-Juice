# Creative Juice

Squeeze more life into the interface.

Creative Juice is an open-source set of React components for product UI states: the moments an app has to tell someone that something is happening, worked, or needs care. Copy the files in, like shadcn/ui. Every component does a real interface job and feels physical while doing it.

Components: **Hold to Confirm**, **Squish button**, **Liquid meter** and **Splash menu**.

Source: [github.com/Ayushman158/Creative-Juice](https://github.com/Ayushman158/Creative-Juice)

> "Creative Juice" is a working name. A trademark check is still open.

## Hold to Confirm

For delete, pay, publish and other risky actions. Press and hold: liquid fills the button. Let go early and it drains back. Hold to the end and the action confirms. If the action is async, the button shows it working, then confirmed or failed.

### Install

Copy these files into your project:

```
src/components/hold-button/HoldButton.tsx
src/components/hold-button/HoldButton.css
src/components/hold-button/useHold.ts
src/components/hold-button/Liquid.tsx
src/components/hold-button/juice.ts
src/components/hold-button/index.ts
src/styles/tokens.css        (or define the --cj-* variables yourself)
```

Then install Motion:

```bash
npm install motion
```

Requires React 18 or 19.

### Use

```tsx
import { HoldButton } from "./components/hold-button";

<HoldButton onConfirm={() => api.deleteProject(id)}>
  Hold to delete
</HoldButton>
```

If `onConfirm` returns a promise, the button stays full and shows "Working…" until it settles. If the promise resolves, it shows the confirmed label with a check ("Done" by default; the demo uses "Deleted"). The colour does not change. If it rejects, the liquid turns red, drains back and shows the error, then returns to idle so the person can try again. If the rejection is an `Error` with a message, that message is shown; otherwise `failedLabel` is.

### Props

| Prop | Type | Default | |
|---|---|---|---|
| `onConfirm` | `() => void \| Promise<unknown>` | required | Called exactly once per completed hold. |
| `children` | `ReactNode` | required | Idle label, e.g. "Hold to delete". |
| `holdingLabel` | `string` | `"Keep holding"` | |
| `workingLabel` | `string` | `"Working…"` | Shown while the promise is pending. |
| `confirmedLabel` | `string` | `"Done"` | |
| `failedLabel` | `string` | `"Didn't work. Try again"` | Shown when the promise rejects without a message. |
| `holdDuration` | `number` | `1200` | ms. |
| `juice` | `0 \| 1 \| 2` | `1` | Subtle, juicy, extra. See below. |
| `disabled` | `boolean` | `false` | |
| `resetAfter` | `number \| null` | `null` | Stays on the confirmed label by default, so a finished delete never looks deletable again. Pass ms to return to idle. |
| `twoPressFallback` | `boolean` | `true` | Keyboard users can confirm with two presses. |
| `onStateChange` | `(state) => void` | | Called on every state change. |

Standard button props (`className`, `id`, `aria-*`, `style`…) pass through to the `<button>`. The pointer, key, blur, click and context-menu handlers are owned by the component.

### States

```
idle → holding → working → confirmed
holding → draining → idle         released early
working → failed → idle           onConfirm rejected (drains back)
idle → armed → working …          keyboard two-press
```

`working` is skipped when `onConfirm` returns nothing.

### Feel

Pressing is slow and steady, so the choice is deliberate. Letting go snaps back: a full button drains in about 0.2 s (`RELEASE_MS` in `useHold.ts`), a shallow one faster. The same asymmetry as Emil Kowalski's hold-to-delete.

### Juice levels

One prop sets the whole feel. All values live in `juice.ts`.

| | 0 Subtle | 1 Juicy | 2 Extra |
|---|---|---|---|
| Fill | flat, linear | gently waving surface | larger wave |
| Press | no scale | scales to 0.97, spring | squash and stretch, volume preserved |
| Release early | quick drain | quick spring drain | quick spring drain with a slosh |
| Confirm | label + check | label + check slides in | label + check slides in |
| Surface | flat | highlight + inner shadow | highlight, inner shadow, grain, glow |
| Tap hint | text | text | text + shake |

### Calm on purpose

Confirming a delete is not celebrated: at every level it is the label and a check, with no pulse, wobble or bubbles, and the button stays on "Deleted". The playfulness lives in the hold, where it builds intent.

### Recolour

One variable recolours the surface and the liquid. Every shade is derived from it with `color-mix`:

```css
.billing { --cj-liquid: #1d6fd8; }
```

Set it on the button or on any parent. `--cj-liquid-accent` (default coral) tints the wave rim. Confirming keeps the liquid colour; only the failure red is separate, on purpose.

### Accessibility

- A native `<button type="button">` with a visible `:focus-visible` ring (ink on cream, 7.2:1).
- A hidden description, linked with `aria-describedby`: "Press and hold for 1.2 seconds to confirm, or press twice."
- A polite live region announces Holding, Cancelled, Press again to confirm, Working, the confirmed label (e.g. "Deleted") and the failure message, only when the state changes.
- `aria-busy` while working.
- **Two-press fallback (on by default):** for people who can't hold a key. A quick Space or Enter press arms the button ("Press again to confirm", about a third full). A second press within 4 seconds confirms. Escape, blur or waiting cancels. Pointer taps never arm, so a mouse double-click can't confirm a destructive action by accident.
- Target size 56 px tall, at least 220 px wide.
- `prefers-reduced-motion: reduce` forces level 0 whatever the `juice` prop says: no wave, spring, squash, droplets or shake, and a linear fill. The hold still works, because it's functional. To simulate it, wrap the button in Motion's `<MotionConfig reducedMotion="always">`.
- Forced colours (Windows High Contrast): the fill uses `Highlight`, the label sits on a `Canvas` chip, and the button gets a `ButtonText` border.
- Text selection, the iOS long-press callout and the context menu are blocked on the button.

For critical flows where people use a pointer and can't hold (some switch or head-pointer setups), also offer another way to confirm, such as typing the project name.

### Look

A frosted, matte shell with glowing juice inside. The empty button is pale frost with a dark label. As you hold, cocktail-red juice rises inside it, the label turns white where the juice covers it, and light from the juice spills onto the page below. The two label colours are two copies of the label, each clipped to its side of the liquid line with transforms only.

### Colour values

Label contrast was measured on the rendered pixels behind the text, in every state at every juice level.

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--cj-liquid` | `#E7000B` | the juice (cocktail red) | white label 4.75:1 |
| `--cj-cream` | `#FFF8EC` | page background | |
| `--cj-ink` | `#9F2433` | page text, focus ring | 7.17:1 on cream |
| `--cj-ink-soft` | 85% ink in cream ≈ `#AD444F` | secondary text | 5.4:1 on cream (78% failed at 4.4) |
| `--cj-coral` | `#FF7043` | glow inside the juice, wave rim | not used for text |
| `--cj-grape` | `#793BE8` | squish button juice, "Extra" accents | white 5.83:1 |
| `--cj-error` | 72% ink in black ≈ `#721A25` | failed liquid: goes dark and flat | white 11:1 |
| `--cj-raspberry`, `--cj-green` | `#DB285C`, `#8FCB65` | kept as brand tokens, not used by the button | |

Derived inside the button from `--cj-liquid`: the frost tint (9% liquid in white), the dark label on the frost (56% liquid in black, about 9:1), and the white label inside the juice.

- Resting, working and confirmed states: 4.87:1 or better at every level.
- While the juice line passes through the letters, for a few hundred milliseconds, thin slivers of the text sit on the wrong side of the wave and drop to about 2.3:1. The label switches colour along a flat line, while the wave moves above and below it. This is the trade-off of the frosted look.
- Cream text on `#E7000B` measured 4.48:1, so the label inside the juice is pure white.
- Droplets rise only at the sides, away from the label.

### Performance

Only `transform` and `opacity` animate. Progress is a Motion value, so holding never re-renders React. The wave is two SVG sine paths moved with `translateX`. Grain is a small rasterised tile, not a live filter. There are no SVG filters on large areas. Frame time stays at 16.7 ms with the CPU throttled 4×.

### Browser support

Current Chrome, Edge, Safari and Firefox (2023 onward). The CSS uses `color-mix()`, `:has()` and `contain: inline-size`.

## Squish button

For everyday actions: publish, save, send. It squishes when you press it, the juice sloshes when you let go, and if the action is async it shows it working, then done or failed. At rest it is nearly full of grape juice, so it reads as a solid primary button, while the empty, frosted hold button reads as "hold to fill". Red stays the hold button's danger colour.

### Install

Copy `src/components/squish-button/` **and** `src/components/hold-button/` (it reuses the shell, liquid and label styles), plus `tokens.css`. Then `npm install motion`.

Recolour it with `--cj-squish-liquid` (default `--cj-grape`).

### Use

```tsx
import { SquishButton } from "./components/squish-button";

<SquishButton onPress={() => api.publish()} successLabel="Published">
  Publish
</SquishButton>
```

### Props

| Prop | Type | Default | |
|---|---|---|---|
| `onPress` | `() => void \| Promise<unknown>` | required | Runs on click, Space or Enter. Return a promise to show working, then success or failure. |
| `children` | `ReactNode` | required | Idle label. |
| `workingLabel` | `string` | `"Working…"` | |
| `successLabel` | `string` | `"Done"` | Shown with a check; the colour stays the same. |
| `failedLabel` | `string` | `"Didn't work. Try again"` | Shown when the promise rejects without a message. |
| `juice` | `0 \| 1 \| 2` | `1` | |
| `disabled` | `boolean` | `false` | |
| `resetAfter` | `number \| null` | `1600` | ms back to idle after success. |
| `onStateChange` | `(state) => void` | | |

### States

```
idle → working → confirmed → idle   promise resolved
idle → working → failed → idle      promise rejected (after 2.4 s)
idle → idle                         onPress returned nothing: just the squish
```

### Juice levels

| | 0 Subtle | 1 Juicy | 2 Extra |
|---|---|---|---|
| Press | no scale | 0.96, spring | squash and stretch |
| Release | none | springs back, juice sloshes | bouncy spring, bigger slosh |
| Working | label | juice rocks gently | juice rocks more |
| Success | fills, label + check | + soft pulse | + wobble, droplets |
| Failure | juice turns dark and stays while the message shows | + shake | + shake |

### Accessibility

A native button activated by click, so Space, Enter and assistive tech work as usual. While busy it sets `aria-disabled` and `aria-busy` and ignores clicks, but keeps focus. A polite live region announces "Working", the success label and the failure message. Reduced motion gets level 0. Label contrast: 4.77:1 or better in every state.

## Liquid meter

For progress and amounts: uploads, storage, steps. Peach-mango juice runs into a frosted tube from left to right at a steady pace, like the hold button fills. Because the tube is horizontal, the juice's free surface is its top edge, and it behaves like liquid: a small simulation of the surface reacts to the pour. Pouring pushes up a surge at the front, ripples run back along the surface, droplets hop off and splash back in, and when the pour stops the juice sloshes once and settles. At rest it is completely still and the simulation stops. The number counts up with the juice, and the check appears when the juice actually reaches the end. The juice itself never overshoots or moves backward.

### Install

Copy `src/components/liquid-meter/` (`LiquidMeter.tsx`, `LiquidMeter.css`, `surface.ts`, `index.ts`) and `tokens.css`, then `npm install motion`. It does not need the button folders.

### Use

```tsx
import { LiquidMeter } from "./components/liquid-meter";

<LiquidMeter label="Uploading 3 files" value={percent} completeLabel="Uploaded" />
<LiquidMeter label="Storage" value={1.4} max={2} format={(v, m) => `${v} GB of ${m} GB`} />
```

### Props

| Prop | Type | Default | |
|---|---|---|---|
| `value` | `number` | required | From 0 to `max`. |
| `max` | `number` | `100` | |
| `label` | `ReactNode` | required | Shown above the tube; also the progress bar's accessible name. |
| `format` | `(value, max) => string` | whole percentage | Text on the right, and the spoken value. |
| `completeLabel` | `string` | | Shown with a check when the juice reaches the end, and announced. |
| `juice` | `0 \| 1 \| 2` | `1` | |
| `className`, `style` | | | On the outer element. |

### Juice levels

| | 0 Subtle | 1 Juicy | 2 Extra |
|---|---|---|---|
| Fill | steady, flat top | steady, live surface | steady, livelier surface |
| While filling | | surge, ripples, a few droplets, 3 bubbles | bigger surge, more chop, more droplets, 5 bubbles |
| When it stops | | sloshes once, settles in about 1.5 s | bigger slosh |
| Complete | label + check | + glow under the tube | + glow under the tube |

The fill runs at about a fifth of the tube per second (`FLOW_SPEED`), so typical upload steps join up; a big jump still arrives within 1.2 s. Dropping back (a reset) takes 0.3 s. With a custom `format`, the text shows the target value; the default percentage counts up with the juice. Surface tuning (surge, chop, droplets, slosh) is in `TUNING` in `LiquidMeter.tsx`; the physics constants are in `surface.ts`.

**Performance:** the surface is one SVG path redrawn each frame only while the juice moves or settles (a deliberate exception to "animate only transform and opacity"; it holds 60 fps with the CPU throttled 4×). The juice's position is a transform.

### Colour and accessibility

- Juice: peach `color-mix(#FF7A2F 42%, #FFE4C8)` at the top into mango `#FF7A2F`. Recolour with `--cj-meter-liquid` (the mango tone). Red stays the hold button's danger colour and grape is the squish button's.
- The juice against the pale tube is about 2.2:1, below the 3:1 WCAG asks for graphics that carry meaning on their own. The value is always shown as text next to the bar, so nothing depends on the colour alone. If you hide the text, use a deeper `--cj-meter-liquid` (for example `#E85A0C`, 3.4:1).
- `role="progressbar"` with `aria-valuenow`, the label as its name and the formatted text as `aria-valuetext`. Completion is announced once through a polite live region.
- Reduced motion gets level 0: a flat, still top with no simulation. In forced colours the fill uses `Highlight` inside a `CanvasText` border.

## Splash menu

For a few quick actions, like a "create" button. A grape-juice bubble with a "+" bursts into action bubbles that stretch and pinch off like liquid, and merge back into one when it closes. Inspired by Divyansh's ([@wtfdivyansh](https://x.com/wtfdivyansh)) Liquid Menu, in our juice style: frosted gloss on every bubble, a jelly squish when you press the "+", springy bursts, and at Extra, droplets that trail each bubble and stretch the goo into strands.

### Install

Copy `src/components/splash-menu/` (`SplashMenu.tsx`, `SplashMenu.css`, `Slosh.tsx`, `kickSlosh.ts`, `presets.ts`, `index.ts`) and `tokens.css`, then `npm install motion`. It does not need the other folders, or DialKit.

### Use

```tsx
import { SplashMenu } from "./components/splash-menu";

<SplashMenu
  label="Create"
  items={[
    { id: "note", label: "Note", icon: <PencilIcon /> },
    { id: "photo", label: "Photo", icon: <CameraIcon /> },
  ]}
  onSelect={(id) => create(id)}
/>
```

### Props

| Prop | Type | Default | |
|---|---|---|---|
| `items` | `{ id, label, icon }[]` | required | `label` is the accessible name and the pop-up label. |
| `onSelect` | `(id) => void` | required | The menu closes and focus returns to the "+". |
| `label` | `string` | `"Open menu"` | Accessible name of the "+". |
| `direction` | `"up" \| "down" \| "around"` | `"up"` | A fan above or below, or a full circle. |
| `radius` | `number` | `80` | px from the "+" to each bubble. |
| `juice` | `0 \| 1 \| 2` | `1` | A preset of the tuning below. |
| `tuning` | `Partial<SplashTuning>` | | Overrides the preset: `speed` (0.4–2.5), `gooeyness` (0–1), `juiciness` (0–1), `splashes` (droplets on opening). Reduced motion still wins. |

### Juice levels

| | 0 Subtle | 1 Juicy | 2 Extra |
|---|---|---|---|
| Burst | quick scale, no goo | goo, springy burst with overshoot | goo, bouncier burst, droplet trails |
| Press | | squish | squash and stretch |
| Close | quick | bubbles merge back | merge, droplets pulled back in |

Bubbles come out attached: each one extrudes from the "+" on a neck of juice, stretched along its path, then pinches off, springs into place and rounds up. Closing runs in reverse: it springs back until the neck catches it, then gets drawn in and swallowed. The juice inside each bubble moves when it's pressed or snaps free (light and depth swirl through it, then settle). Gooeyness sets how thick the neck is and how long it holds on; juiciness sets the stretch, bounce and slosh.

Presets (`SPLASH_PRESETS` in `presets.ts`): Subtle `{ speed 1.6, gooeyness 0, juiciness 0, splashes 0 }`, Juicy `{ 1.05, 0.6, 0.5, 7 }`, Extra `{ 1, 0.8, 0.85, 10 }`. Droplets splash out around the burst when it opens, and a smaller spatter when it merges back.

### Timing

Follows Emil Kowalski's animation rules: it opens in under 300 ms (Juicy 274 ms, Extra 290 ms, measured until every bubble is within 1 px of its spot) and closes faster than it opens (about 130–150 ms). Every curve is a strong ease-out (`cubic-bezier(0.23, 1, 0.32, 1)`), never ease-in; the snap's bounce is capped at 0.2; the press lands in about 100–160 ms; bubbles leave 30 ms, then 18 ms apart. Opening or closing it with the keyboard (Enter, Space, the arrow keys, Escape, Tab) has no animation at all.

### Tuning it live

The demo page has a DialKit panel (bottom right) with Speed, Gooeyness, Juiciness, Splashes and Radius. It shows on the dev server and on any build with `?dials` in the URL. Picking Subtle, Juicy or Extra loads that preset into the dials; drag from there, and use the panel's Copy parameters to keep a setting. DialKit is a dev dependency of the demo only.

### How it's built

Two layers share the same Motion values: a goo layer of plain juice circles under a small SVG filter (blur, then a sharp alpha threshold), and a crisp layer with the real buttons, gloss, icons and labels, which is never blurred. The filter only covers the small burst area. Bubbles move with transforms only. Each bubble's size and its icon's visibility follow its distance from the "+", so splitting and merging are one continuous motion.

### Accessibility

A menu button: `aria-haspopup="menu"`, `aria-expanded`, and a `role="menu"` of `menuitem` buttons. Enter, Space or the arrow keys open it and focus an item; arrow keys, Home and End move; typing a letter jumps to the next item that starts with it; Escape closes and returns focus to the "+"; Tab or a click outside closes. When closed the menu is `inert`. Reduced motion gets level 0: no goo, no splashes, no swirl, just a quick scale. In forced colours the bubbles use system colours and the decoration (splashes, necks, swirl) is hidden. Bubbles are 46 px and the "+" 56 px, above the 44 px minimum target; white icons on grape are 5.8:1. Recolour with `--cj-menu-liquid` (default grape).

## Demo

`npm run dev`, then open the page. Add `?loop` for a controls-free loop of the hold button for screen recording (`&juice=0|1|2`, `&dark`, `&cursor`), or `?loop=splash` for the Splash menu (`&white` for a white background, `&juice=0|1|2`, default Extra).

## Next version

- An optional typed-confirmation mode for pointer users who cannot hold.

## Licence

MIT. See [LICENSE](LICENSE).
