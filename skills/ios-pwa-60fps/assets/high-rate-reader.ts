/**
 * High-rate scroll position reader for iOS WebKit.
 *
 * Samples `scrollLeft`/`scrollTop` of a controller element synchronously from a
 * MessageChannel loop, throttled to the display refresh interval and
 * phase-locked to `requestAnimationFrame` timestamps. An empty rAF loop runs
 * while sampling so WebKit flushes scroll positions without waiting for IPC
 * acknowledgement.
 *
 * Based on https://rida.dev/blog/bypassing-ios-safari-60-fps-limit
 */

export interface ScrollPosition {
  left: number;
  top: number;
}

export interface Reading extends ScrollPosition {
  /** `performance.now()` when the position was read. */
  at: number;
}

export interface HighRateReaderOptions {
  /** Element whose scroll position is sampled. */
  scroller: Element;
  /** Called on every sample where the position changed. */
  onReading: (reading: Reading) => void;
  /** Called when the position has been still for `settleMs` and sampling stops. */
  onIdle?: () => void;
  /** Display refresh rate to target. ProMotion is 120. Default 120. */
  displayHz?: number;
  /** Samples per display frame. Default 2 (about 4.17 ms apart at 120 Hz). */
  samplesPerFrame?: number;
  /** How far ahead of the vsync tick to sample. Default 1. */
  leadMs?: number;
  /** Stop sampling after this long without a change. Default 100. */
  settleMs?: number;
  /**
   * Divide raw scroll units by this to get CSS points. Use `devicePixelRatio`
   * when the controller uses the DPR scaling trick, otherwise 1. Default 1.
   */
  unitsPerPoint?: number;
}

export interface HighRateReader {
  /** Start or extend sampling. Call from touchstart, scroll, and wheel. */
  wake(): void;
  /** Stop sampling and release the ports. */
  dispose(): void;
  isActive(): boolean;
}

export function createHighRateReader(options: HighRateReaderOptions): HighRateReader {
  const {
    scroller,
    onReading,
    onIdle,
    displayHz = 120,
    samplesPerFrame = 2,
    leadMs = 1,
    settleMs = 100,
    unitsPerPoint = 1,
  } = options;

  // iOS rounds performance.now() to the millisecond, so the sample period is
  // derived from the refresh interval rather than measured.
  const periodMs = 1000 / displayHz / samplesPerFrame;

  const read = (): ScrollPosition => ({
    left: scroller.scrollLeft / unitsPerPoint,
    top: scroller.scrollTop / unitsPerPoint,
  });

  // Next sample time on the grid anchored to the latest rAF timestamp, minus lead.
  const nextDue = (vsyncAt: number, notBefore: number): number =>
    vsyncAt + Math.ceil((notBefore - vsyncAt + leadMs) / periodMs) * periodMs - leadMs;

  const channel = new MessageChannel();
  let active = false;
  let vsyncAt = 0;
  let frameId = 0;
  let dueAt = 0;
  let lastChangeAt = 0;
  let last = read();

  // Empty rAF loop: queues a rendering update each frame (so WebKit flushes
  // the pending scroll position) and supplies the vsync phase.
  const onFrame = (timestamp: number): void => {
    vsyncAt = timestamp;
    frameId = requestAnimationFrame(onFrame);
  };

  const stop = (): void => {
    if (!active) return;
    active = false;
    cancelAnimationFrame(frameId);
    onIdle?.();
  };

  const sample = (): void => {
    if (!active) return;
    const now = performance.now();
    const position = read();
    if (position.left !== last.left || position.top !== last.top) {
      last = position;
      lastChangeAt = now;
      onReading({ ...position, at: now });
    }
    if (now - lastChangeAt > settleMs) {
      stop();
      return;
    }
    channel.port2.postMessage(null);
  };

  channel.port1.onmessage = () => {
    const now = performance.now();
    dueAt = nextDue(vsyncAt, Math.max(now, dueAt + periodMs / 2));
    setTimeout(sample, Math.max(0, dueAt - now));
  };

  return {
    wake() {
      lastChangeAt = performance.now();
      if (active) return;
      active = true;
      frameId = requestAnimationFrame(onFrame);
      sample();
    },
    dispose() {
      stop();
      channel.port1.close();
      channel.port2.close();
    },
    isActive: () => active,
  };
}

/**
 * Wires the usual wake sources to a reader. Returns a cleanup function.
 */
export function attachReaderWakeSources(reader: HighRateReader, scroller: Element): () => void {
  const controller = new AbortController();
  const listenerOptions: AddEventListenerOptions = { passive: true, signal: controller.signal };
  const wake = (): void => reader.wake();
  scroller.addEventListener('touchstart', wake, listenerOptions);
  scroller.addEventListener('scroll', wake, listenerOptions);
  scroller.addEventListener('wheel', wake, listenerOptions);
  return () => controller.abort();
}

/** iOS WebKit detection used to gate the whole technique. */
export const isIOSWebKit = (): boolean => typeof window !== 'undefined' && 'GestureEvent' in window;
