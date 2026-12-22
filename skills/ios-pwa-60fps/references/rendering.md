# Rendering at 120 FPS with OffscreenCanvas

## When you need it

High-rate input alone does not change how often the DOM paints. Use worker rendering when the output is drawn (2D canvas, WebGL, shaders, particle or physics simulations, computed layouts rasterised to canvas) and must update every display frame. Motion that can be expressed as a compositor-driven CSS transform or native scroll does not need it.

## Setup

Main thread, from `assets/offscreen-renderer.ts`:

1. Size the `<canvas>` in CSS; set `width`/`height` attributes to CSS size × `devicePixelRatio`.
2. `const offscreen = canvas.transferControlToOffscreen()`.
3. Create a module worker and post `{ type: 'init', canvas: offscreen, width, height, dpr }` with `[offscreen]` in the transfer list. The element on the page is now a placeholder; never touch its context again from the main thread.
4. Forward input as it arrives: on each controller reading, `worker.postMessage({ type: 'input', ... })`. One message every 4 ms is fine. Do not use `SharedArrayBuffer` for this; it forces COOP/COEP.
5. On resize or DPR change, post `{ type: 'resize', width, height, dpr }`.
6. Stop the worker on `visibilitychange` hidden and when the component unmounts.

Worker, from `assets/render.worker.ts`:

1. On `init`, `getContext('2d')` or `getContext('webgl2')` on the transferred canvas.
2. Keep the latest input in a variable; never render inside the message handler.
3. Run `requestAnimationFrame` inside the worker. On iOS WebKit the worker loop runs at the display rate (8.3 ms gaps at 120 Hz) because each pushed frame is presented without waiting for the page's rendering update.
4. Draw with the latest input. Interpolate or run springs here, not on the main thread.

Browser support: `OffscreenCanvas` with 2D in workers needs Safari 16.4+, WebGL in workers Safari 17+. Feature-detect `'transferControlToOffscreen' in HTMLCanvasElement.prototype` and fall back to main-thread drawing.

## Composite textures for effects over page content

For glass, blur, refraction, or any effect that samples what is under the element:

- On load (and after layout changes), snapshot the region into a WebGL texture owned by one "compositor" worker. Snapshot sources: `html2canvas`-style rasterisation, `drawImage` from pre-rendered layers, or a video frame of a `<canvas>` copy of the content.
- As the page scrolls, sample the region beneath each effect element from the composite, offset by the live scroll position from the controller or page reader.
- Components that draw on the main thread update their region of the texture through `requestAnimationFrame`. Components already in workers post frames (as `ImageBitmap` via `transferToImageBitmap()`) straight to the compositor worker so shader work never touches the main thread.
- The effect shader samples a small neighbourhood around its own footprint; do not re-upload the whole page texture per frame.

## State machine pattern

Every frame in the worker:

1. Drain new input samples.
2. Update interaction state (pressed, dragging, released, velocity).
3. Advance springs or physics by the frame's elapsed time.
4. Derive render values (position, scale, stretch, opacity).
5. Draw.

Keep interaction decisions (drag slop, snap targets) in this loop so they run at 120 Hz and the main thread only forwards raw samples.
