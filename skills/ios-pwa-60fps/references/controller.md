# Building a Controller

A controller is an invisible native scroll container laid over the area that needs high-frequency input. The user touches the controller; the compositor moves its scroll position at the display rate; you sample that position and drive your UI from it.

## Markup and CSS

```html
<div class="interactive-target">
  <!-- your visible UI -->
  <div class="hr-controller" data-precise style="--dpr: 3">
    <div class="hr-controller__surface"></div>
  </div>
</div>
```

```css
.interactive-target { position: relative; }

.hr-controller {
  position: absolute;
  inset: 0;
  overflow: scroll;
  overscroll-behavior: contain;      /* keep bounce local to the controller */
  scrollbar-width: none;
  touch-action: pan-x pan-y;
  opacity: 0;                        /* invisible but still hit-testable */
  -webkit-user-select: none;
  user-select: none;
}
.hr-controller::-webkit-scrollbar { display: none; }
.hr-controller > * { visibility: hidden; }

/* Sub-point precision: surface scaled up by DPR, container scaled down. */
.hr-controller[data-precise] {
  width: calc(100% * var(--dpr));
  height: calc(100% * var(--dpr));
  transform: scale(calc(1 / var(--dpr)));
  transform-origin: 0 0;
}
.hr-controller__surface {
  /* reach = how far the user can drag, in points, per axis */
  width: calc(var(--reach-x, 100%) * var(--dpr, 1));
  height: calc(var(--reach-y, 100%) * var(--dpr, 1));
}
```

Set `--dpr` from `window.devicePixelRatio` and update it when `matchMedia('(resolution: Ndppx)')` changes (zoom, external display). Readings are then in device pixels; divide by the DPR to get points. The asset `assets/controller.css` contains this stylesheet.

Start the controller scrolled to the middle of its surface (`scrollTo` with `behavior: 'instant'`) so the user can drag in either direction, and re-centre it when idle for trackball or infinite modes.

## Mode recipes

- Trackpad (1:1, no momentum): sample from `touchstart` until `touchend`; ignore readings afterwards or snap the controller back instantly on release. A passive `touchmove` listener fires at 120 Hz by itself and is enough if you do not need the scroll physics.
- Trackball (momentum): make the surface very large (tens of viewports) and keep sampling until the reader reports idle; re-centre the controller silently once settled.
- Native bounce: size the surface to the real range plus the padding you want to over-scroll into; `overscroll-behavior: contain` keeps the rubber band inside the controller.
- Dial with notches: `scroll-snap-type: y mandatory` on the controller with a snap child per notch; readings between snaps give you the in-between angle for free.
- Tab bar / segmented control: one controller per button. Emit `{ controllerId, dragOffset, at }` samples; keep a short history (about 32 samples) to decide when a press becomes a drag (slop of about 10 pt) and to compute finger velocity over the last 80 ms. Feed samples to a per-frame state machine.

Ordinary `click` handling: keep a real button underneath or synthesize a click when a touch ends with movement under the slop and within about 700 ms.

## Sampling

Use `assets/high-rate-reader.ts`. Key parameters:

| Option | Value | Why |
| --- | --- | --- |
| `displayHz` | 120 | ProMotion refresh rate |
| `samplesPerFrame` | 2 | Catches positions that land between frames; sample period becomes about 4.17 ms |
| `leadMs` | 1 | Sample just before the vsync tick that `requestAnimationFrame` timestamps mark |
| `settleMs` | 100 | Stop the loop once the position has been still this long |

Wake the reader on `touchstart` (passive) and on `scroll` and `wheel`, so momentum that continues after a lift keeps being sampled and a settled reader restarts when the user flicks again.

The reader runs an empty `requestAnimationFrame` loop while active. Do not remove it: it is what makes WebKit flush scroll positions without waiting for acknowledgement (80 → 90 reads per second).

## Display boost

Use `assets/display-boost.ts`. It appends a fixed, invisible 8×8 pt scroller with a 400 pt tall child and, every 250 ms while a finger is down, smooth-scrolls it between 0 and 200 pt. It also attaches a 1 pt element with an infinite `transform` keyframe animation. Both are needed: the GPU-accelerated animation lets ProMotion exceed 90 Hz, and only while something is scrolling. The boost releases one second after the last finger lifts.

Install it once per page and call `press()` from `touchstart` and `lift(event.touches.length)` from `touchend`/`touchcancel` on `window` with `{ capture: true, passive: true }`.

## Using the document as the controller

Add this when scroll-driven UI must track page scroll through the URL bar collapse:

```css
.page-scroll-keep {
  position: fixed;
  inset-block-start: 0;
  inset-inline-start: 0;
  width: 1px;
  height: 1px;
  pointer-events: none;
  contain: strict;
  animation: page-keep-scroll-fresh linear both;
  animation-timeline: scroll(root);
}
@keyframes page-keep-scroll-fresh {
  from { outline-color: #0000; }
  to   { outline-color: #fff0; }
}
```

The non-accelerated property with a scroll timeline stops Safari throttling reported positions to 10 Hz during the URL bar resize.

## Non-iOS browsers

Gate on `'GestureEvent' in window`. Elsewhere, use pointer events directly; those browsers deliver them at the display rate already. On desktop you can still reuse the controller by translating mouse drags into `scrollTo` calls if you want one code path, but it is not required.
