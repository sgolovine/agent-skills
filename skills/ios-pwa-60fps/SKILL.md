---
name: ios-pwa-60fps
description: Make touch-driven web UI on iOS Safari and installed PWAs run at the display's native 120 Hz (ProMotion) instead of WebKit's 60 Hz cap, without the Safari developer flag. Use when a drag, swipe, sheet, dial, tab bar, canvas, WebGL, or shader interaction must feel native on iPhone or iPad, when an iOS web app "feels like 60fps", or when asked to apply the rida.dev "bypassing iOS Safari's 60 FPS limit" technique. Covers invisible scroll controllers for 120 Hz input, phase-locked position sampling, DPR sub-point precision, the display-rate boost, and OffscreenCanvas worker rendering at 120 FPS.
---

# iOS PWA 120 Hz Interactions

Technique from Rida F'kih, "Bypassing iOS Safari's 60 FPS Limit" (https://rida.dev/blog/bypassing-ios-safari-60-fps-limit). It is not an Apple-sanctioned path; Apple can close it in any WebKit release. Apply it to specific interactions, never as the foundation of a whole app.

## Operating Principle

WebKit on iOS caps `requestAnimationFrame`, pointer events, and DOM rendering updates at 60 Hz on 120 Hz screens unless the user flips a hidden developer flag. Two things escape the cap: native scrolling, which is driven by the compositor, and `OffscreenCanvas`, whose frames WebKit presents without waiting for the page rendering pass. Route high-frequency input through an invisible scroll container, and high-frequency output through a worker-owned `OffscreenCanvas`. Everything else stays ordinary DOM and CSS.

## Workflow

1. Confirm the interaction needs this. CSS transitions and keyframe animations already run at full rate on the compositor, and native scrolling already feels native. Reach for this skill only for finger-driven interactions (drag, swipe, scrub, dial) or custom-rendered output (canvas, WebGL, shaders) that must track the finger at 120 Hz.
2. Pick the input mode from the table below, then build the controller: a scroll container laid invisibly over the touch target. Full details and the exact CSS are in `references/controller.md`.
3. Sample the controller. Do not use `scroll` events (5 to 26 updates per second during momentum on iPhone). Read `scrollTop`/`scrollLeft` synchronously from a `MessageChannel` plus `setTimeout` loop phase-locked to `requestAnimationFrame` timestamps, with an empty `requestAnimationFrame` loop running while sampling. Copy `assets/high-rate-reader.ts`.
4. Get sub-point precision. Scale the scrollable surface up by `devicePixelRatio` and the container back down by its reciprocal, then divide readings by the DPR. Without this, `scrollTop` is rounded to whole points.
5. Boost the display to 120 Hz on touch. ProMotion idles at 90 Hz unless something is animating. Run a tiny invisible smooth-scrolling pacer plus a GPU-accelerated CSS animation only while a finger is down and for about one second after. Copy `assets/display-boost.ts`.
6. Decide the output path:
   - Position or transform changes that only need to follow the finger: write directly to a CSS transform or custom property from the reading callback. The DOM still paints at 60 Hz, so this only helps when combined with step 7 or when the compositor is doing the motion.
   - Anything drawn (canvas, WebGL, shaders, computed layouts): render in a worker through `transferControlToOffscreen()`. Copy `assets/offscreen-renderer.ts` and `assets/render.worker.ts`. Forward controller readings to the worker with `postMessage`. Details in `references/rendering.md`.
7. Gate everything behind `'GestureEvent' in window` (iOS WebKit) so other browsers keep their plain pointer-event path, and respect `prefers-reduced-motion`.
8. Verify on hardware using `references/verification.md`. There is no emulator for this.

## Input Modes

| Wanted feel | Controller setup |
| --- | --- |
| 1:1 trackpad | Sample only while a finger is down; ignore momentum |
| Trackball with native momentum | Infinitely scrollable surface; keep sampling until the position settles |
| Native bounce / rubber band | Bounded surface with over-scroll padding; `overscroll-behavior: contain` |
| Dial with notches | `scroll-snap-type` on the controller with snap points per notch |
| No physics needed at all | Skip the reader; a passive `touchmove` listener on the controller fires at 120 Hz |

## Validation

- Measure unique position reads per second during a drag on a ProMotion iPhone with Low Power Mode off and Accessibility → Motion → Limit Frame Rate off. Target is 110+ unique reads per second; 80 means the empty rAF loop or the display boost is missing, 90 means only the boost is missing.
- Measure the worker's `requestAnimationFrame` cadence inside the `OffscreenCanvas` worker. Median frame gap must be close to 8.3 ms while a finger is down. If it is 16.7 ms, the canvas is still main-thread rendered.
- Confirm the pacer and empty rAF loop stop within about a second after the last touch, so the display is not pinned at 120 Hz while idle.
- Confirm non-iOS browsers and iOS with the technique disabled still work through the pointer-event path.

## Hard Limits

- `Atomics` and `SharedArrayBuffer` also reach 80 reads per second but require COOP/COEP headers that break cross-origin assets. Avoid them.
- A recursive `MessageChannel` with no throttle pins a CPU core (50,000 reads per second for 80 distinct values). Always throttle to the refresh interval.
- iOS rounds `performance.now()` to the millisecond. Derive the minimum interval between samples from the refresh interval, never from measured deltas.
- Low Power Mode drops the result to 60 Hz input (pointer events drop to 30). Do not promise 120 Hz unconditionally.
- Keep the fallback. If Apple changes `OffscreenCanvas` presentation or scroll IPC, the interaction must degrade to 60 Hz, not break.

Background on why each step is needed and what the author tried that failed is in `references/how-it-works.md`.
