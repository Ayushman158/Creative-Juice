# Creative Juice

Squeeze more life into the interface.

Creative Juice is an open-source set of React components for product UI states: the moments an app has to tell someone that something is happening, worked, or needs care. Copy the files in, like shadcn/ui. Every component does a real interface job and feels physical while doing it.

This first release has one component: **Hold to Confirm**.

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
| `resetAfter` | `number \| null` | `1800` | ms to return to idle after confirming. `null` stays confirmed. |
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

### Juice levels

One prop sets the whole feel. All values live in `juice.ts`.

| | 0 Subtle | 1 Juicy | 2 Extra |
|---|---|---|---|
| Fill | flat, linear | gently waving surface | larger wave |
| Press | no scale | scales to 0.97, spring | squash and stretch, volume preserved |
| Release early | linear drain | spring drain | spring drain with overshoot |
| Confirm | label + check | label + check slides in, soft pulse | label + check, wobble, droplets |
| Surface | flat | highlight + inner shadow | highlight, inner shadow, grain, glow |
| Tap hint | text | text | text + shake |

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

### Colour values

Label contrast was measured on the rendered pixels behind the text, at every fill level, state and juice level.

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--cj-cream` | `#FFF8EC` | page background | |
| `--cj-ink` | `#9F2433` | text | 7.17:1 on cream |
| `--cj-ink-soft` | 85% ink in cream ≈ `#AD444F` | secondary text | 5.4:1 on cream (78% failed at 4.4) |
| `--cj-raspberry` | `#DB285C` | button, liquid | white label 4.70:1 |
| `--cj-coral` | `#FF7043` | glow, wave rim tint | not used for text (2.6:1 on cream) |
| `--cj-grape` | `#793BE8` | "Extra" accents | white 5.83:1 |
| `--cj-green` | `#8FCB65` | not used by the button since confirm keeps the liquid colour | |
| `--cj-error` | 70% ink in raspberry ≈ `#B1253F` | failed liquid | white 6.55:1 |

Worst measured label contrast, at any fill level and juice level: 4.5:1 or better. Notes:

- The brief asked for a translucent raspberry surface. Real transparency over cream drops white text below AA, so the surface is opaque. The jelly look comes from the specular highlight, the inner shadow and the lighter rim.
- The wave's rim is coral-tinted but kept as dark as the surface, so white text stays at AA where the rim passes behind it.
- Droplets rise only at the sides, away from the label.

### Performance

Only `transform` and `opacity` animate. Progress is a Motion value, so holding never re-renders React. The wave is two SVG sine paths moved with `translateX`. Grain is a small rasterised tile, not a live filter. There are no SVG filters on large areas. Frame time stays at 16.7 ms with the CPU throttled 4×.

### Browser support

Current Chrome, Edge, Safari and Firefox (2023 onward). The CSS uses `color-mix()`, `:has()` and `contain: inline-size`.

## Demo

`npm run dev`, then open the page. Add `?loop` for a controls-free loop for screen recording, and `&juice=0`, `1` or `2` to pick the level.

## Next version

- Squish button with loading and success states.
- Liquid meter.
- An optional typed-confirmation mode for pointer users who cannot hold.

## Licence

MIT. See [LICENSE](LICENSE).
