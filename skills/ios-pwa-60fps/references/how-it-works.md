# Why the Technique Works

Source: Rida F'kih, "Bypassing iOS Safari's 60 FPS Limit to Build Web Applications That Feel Native", November 20, 2026. https://rida.dev/blog/bypassing-ios-safari-60-fps-limit

## The cap

Unless the user enables Settings → Safari → Advanced → Feature Flags → "Prefer Page Rendering Updates near 60fps" (and turns it off), WebKit limits `requestAnimationFrame` and page rendering updates to 60 Hz on a 120 Hz ProMotion screen. Touch and pointer events delivered to a page are held to the same rate. Installed PWAs inherit the cap. Low Power Mode caps pointer events at 30 Hz.

Native scrolling is exempt because the compositor owns it: finger to digitizer, digitizer to compositor, compositor to GPU, with no JavaScript round-trip. That is why a square placed inside a scrollable area tracks the finger at 120 Hz while the same square moved through pointer events and `transform` stutters at 60 Hz.

## Reading scroll position fast enough

`scroll` events fire 5 to 26 times per second during momentum scrolling, and at best almost 60 during slow drags. The position must be read synchronously instead.

Attempts, in order:

1. Recursive `MessageChannel` with no throttle. Works, but 50,000 reads per second for 80 distinct values; pins a CPU core.
2. `Atomics.wait` waking at the refresh rate. Also 80 distinct positions per second, but requires `SharedArrayBuffer`, which requires COOP/COEP headers, which break cross-origin assets. Rejected.
3. `MessageChannel` loop whose next sample is deferred with `setTimeout` to the next refresh tick, phase-locked using `requestAnimationFrame` timestamps. iOS rounds `performance.now()` to whole milliseconds, so the minimum gap is derived from the refresh interval rather than measured. This is the shipped approach.

All three plateau at 80 reads per second because Safari's UI process sends the web process one scroll position at a time and waits for an acknowledgement; positions arriving in between are overwritten. WebKit flushes the pending position without waiting on any tick where the page has a rendering update queued. An empty `requestAnimationFrame` loop queues one every frame. That lifts reads to 90 per second (about 12.5% more).

The remaining gap is ProMotion itself deciding 90 Hz is enough. A GPU-accelerated CSS animation lets the panel go to 120 Hz, but only while something is scrolling, so a tiny invisible scroller smooth-scrolls back and forth in the background during touches. With that, reads reach the full 120 per second. These boosts are reserved for touch and scroll-derived animation windows so the display is not pinned at 120 Hz all the time.

If the interaction needs no momentum, rubber banding, or snapping, a passive `touchmove` listener on the controller already fires at 120 Hz and the reader is unnecessary.

## Sub-point precision

`scrollTop` and `scrollLeft` are integers, but iOS scrolls with sub-point precision. Scaling the scrollable surface up by `devicePixelRatio` and transforming the container down by `1 / devicePixelRatio` makes each integer unit one device pixel. Divide readings by the DPR to recover points.

The same trick can be applied to the whole viewport with `initial-scale`, but then every unit must be scaled by the DPR, text autosizing disabled, safe areas scaled by hand, and text-selection handles shrink. Optional and invasive.

## The page as a controller

The document scroller can be a controller too, but Safari throttles reported positions to 10 Hz during the URL bar resize that happens when scroll direction changes. WebKit skips that throttle if the page has a scroll-driven animation on a non-GPU-accelerated property. The author animates between two transparent colours on a fixed 1 px element with `animation-timeline: scroll(root)`.

## Rendering above 60 FPS

High-rate input alone does not help when the DOM still paints at 60 Hz; the value just changes twice per painted frame. Drags that only move things are already covered by the controller, and predefined motion by CSS animations. Computed layouts, canvases, and shaders need another path.

Attempts that failed: breaking rendering into workers alone, pre-rendered permutation "flip-books", and live-generated video. All were laggy, jagged, or used enough RAM to crash the WebKit process.

What works: call `transferControlToOffscreen()` on a `<canvas>` and draw from a worker. The element becomes a placeholder, and WebKit, following the HTML specification's recommendation, presents each `OffscreenCanvas` frame without waiting for the next page rendering pass. Worker `requestAnimationFrame` then runs at the display rate. This is cheap on battery and only needs the memory for a higher-frequency backing store.

## Demo architecture ("Liquid Glass")

On load, snapshot the page into a WebGL texture used as a composite base. As the page scrolls, sample the region beneath each glass element. Main-thread components update the texture through `requestAnimationFrame`; worker-rendered components post frames straight to the worker that owns the texture, keeping shader work off the main thread. The glass samples a small region of the composite and computes its frame.

A tab bar is built as: structure first; one controller per button emitting timestamped `{ controller, dragOffset }` samples with a short history for drag detection and finger velocity; a per-frame state machine turning those samples into lens position, lift, stretch, and pill visibility (magnify and lift on touch, stretch the bar when pulled past its bounds, settle on the nearest tab on release); shaders last.

## Measured results

iPhone 18 Pro, recorded at 240 FPS and slowed 8x, over three seconds of dragging: controller path averaged 118 FPS, pointer-event path a steady 60. In Low Power Mode the controller path gets 60 where pointer events get 30.

## Disclaimers from the author

Apple could make the `OffscreenCanvas` placeholder wait for the main-thread rendering pass without violating the HTML spec, and has shut down similar discoveries before (the `web-haptics` library). The author would not rebuild an entire application around this. WebKit feature request: https://www2.webkit.org/show_bug.cgi?id=294338.
