# Verifying on Hardware

Nothing here reproduces in a desktop browser or the iOS Simulator. Test on a ProMotion device: iPhone 13 Pro or later Pro model, iPad Pro.

## Device checklist

- Low Power Mode off (it caps the controller path at 60 Hz and pointer events at 30).
- Settings → Accessibility → Motion → Limit Frame Rate off.
- Safari developer flag "Prefer Page Rendering Updates near 60fps" left at its default (on). The point is to work without flipping it; test both states if you want to see the baseline.
- Test both Safari and the installed PWA (Add to Home Screen). Both are capped by default.
- Connect the device to a Mac and use Safari → Develop → device → page for console and timeline.

## Input rate probe

Run this in the console or behind a debug flag while dragging the controller for a few seconds:

```js
const el = document.querySelector('.hr-controller');
const channel = new MessageChannel();
let last = NaN, reads = 0, unique = 0;
const t0 = performance.now();
const sample = () => {
  const top = el.scrollTop;
  reads++;
  if (top !== last) { unique++; last = top; }
  if (performance.now() - t0 < 3000) channel.port2.postMessage(0);
  else console.log({ readsPerSecond: reads / 3, uniquePerSecond: unique / 3 });
};
channel.port1.onmessage = () => setTimeout(sample, 4);
sample();
```

Expected unique values per second on a 120 Hz device with the full technique:

| Setup | Unique reads/s |
| --- | --- |
| `scroll` events | 5 to 26 (momentum), up to ~60 (slow drag) |
| Throttled `MessageChannel` loop | ~80 |
| + empty `requestAnimationFrame` loop | ~90 |
| + display boost (pacer + CSS animation) | ~120 |

## Render rate probe

Inside the worker, record `requestAnimationFrame` timestamps for one second and post the median gap back. A `fullRateFps` threshold of 110 is a reasonable pass mark; a median gap near 16.7 ms means the canvas is main-thread presented.

```js
// in render.worker.ts, behind a debug message
const stamps = [];
const probe = (t) => { stamps.push(t); if (stamps.length < 240) requestAnimationFrame(probe); else postMessage({ type: 'probe', stamps }); };
requestAnimationFrame(probe);
```

Compare with the same probe on the main thread: the main thread should report about 60 FPS while the worker reports about 120.

## Visual confirmation

Record the screen with another phone at 240 FPS and step through at 1/8 speed. Place two oscillating markers: one driven by pointer events, one by the controller path. Count distinct positions per real second. The article measured 118 FPS versus 60 over three seconds of dragging.

## Idle behaviour

After the last touch, confirm within about one second that: the pacer scroller is at rest, the empty rAF loop is cancelled, the worker is either idle or drawing only when input changes, and Instruments or the Web Inspector timeline shows no steady 120 Hz activity. Pinning the display at 120 Hz while idle burns battery and is the first thing a reviewer will reject.

## Regression guard

Keep a feature flag to disable the technique. Re-run the input probe after every iOS update; Apple may change scroll IPC or `OffscreenCanvas` presentation. When the probe drops to 60, the fallback must still work.
