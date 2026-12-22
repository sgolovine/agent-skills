/**
 * Main-thread side of a worker-rendered canvas.
 *
 * After `transferControlToOffscreen()` the page canvas is a placeholder; on iOS
 * WebKit frames pushed from the worker are presented without waiting for the
 * page rendering pass, so the worker's requestAnimationFrame runs at the display
 * rate (120 Hz on ProMotion) while the page stays capped at 60.
 *
 * Based on https://rida.dev/blog/bypassing-ios-safari-60-fps-limit
 */

export type RendererMessage =
  | { type: 'init'; canvas: OffscreenCanvas; width: number; height: number; dpr: number }
  | { type: 'resize'; width: number; height: number; dpr: number }
  | { type: 'input'; left: number; top: number; at: number; pressed: boolean }
  | { type: 'visibility'; visible: boolean }
  | { type: 'dispose' };

export interface OffscreenRenderer {
  /** Forward a controller reading or other input sample. */
  post(message: Exclude<RendererMessage, { type: 'init' }>): void;
  worker: Worker;
  dispose(): void;
}

export const supportsOffscreenCanvas = (): boolean =>
  typeof HTMLCanvasElement !== 'undefined' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;

/**
 * @param canvas A `<canvas>` already sized by CSS. Do not touch its context afterwards.
 * @param workerUrl `new URL('./render.worker.ts', import.meta.url)` or your bundler's equivalent.
 */
export function startOffscreenRenderer(canvas: HTMLCanvasElement, workerUrl: URL): OffscreenRenderer {
  const worker = new Worker(workerUrl, { type: 'module' });
  const size = () => {
    const rect = canvas.getBoundingClientRect();
    return { width: Math.round(rect.width), height: Math.round(rect.height), dpr: window.devicePixelRatio };
  };

  const offscreen = canvas.transferControlToOffscreen();
  worker.postMessage({ type: 'init', canvas: offscreen, ...size() } satisfies RendererMessage, [offscreen]);

  const controller = new AbortController();
  const { signal } = controller;
  const resizeObserver = new ResizeObserver(() => {
    worker.postMessage({ type: 'resize', ...size() } satisfies RendererMessage);
  });
  resizeObserver.observe(canvas);
  document.addEventListener(
    'visibilitychange',
    () => worker.postMessage({ type: 'visibility', visible: document.visibilityState === 'visible' } satisfies RendererMessage),
    { signal },
  );

  return {
    worker,
    post: (message) => worker.postMessage(message),
    dispose() {
      controller.abort();
      resizeObserver.disconnect();
      worker.postMessage({ type: 'dispose' } satisfies RendererMessage);
      worker.terminate();
    },
  };
}
