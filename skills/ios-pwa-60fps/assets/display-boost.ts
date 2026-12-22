/**
 * Display boost for ProMotion iPhones and iPads.
 *
 * ProMotion stays at 90 Hz unless a GPU-accelerated animation is running while
 * something is scrolling. This installs an invisible pacer scroller that
 * smooth-scrolls back and forth and a 1 pt element with an infinite transform
 * animation, both only while a finger is down and for `releaseAfterMs` after.
 *
 * Based on https://rida.dev/blog/bypassing-ios-safari-60-fps-limit
 */

export interface DisplayBoostOptions {
  /** Minimum time between pacer scrolls. Default 250. */
  periodMs?: number;
  /** Distance the pacer scrolls each time, in CSS px. Default 200. */
  travelPx?: number;
  /** Keep boosting this long after the last finger lifts. Default 1000. */
  releaseAfterMs?: number;
  /** Where to mount the hidden elements. Default `document.body`. */
  parent?: HTMLElement;
}

export interface DisplayBoost {
  /** A finger went down. */
  press(): void;
  /** A finger lifted; pass the number of touches still on screen. */
  lift(remainingTouches?: number): void;
  dispose(): void;
  isActive(): boolean;
}

const hiddenBox: Partial<CSSStyleDeclaration> = {
  position: 'fixed',
  insetBlockStart: '0',
  insetInlineStart: '0',
  pointerEvents: 'none',
  opacity: '0',
};

const noop: DisplayBoost = {
  press() {},
  lift() {},
  dispose() {},
  isActive: () => false,
};

export function createDisplayBoost(options: DisplayBoostOptions = {}): DisplayBoost {
  if (typeof window === 'undefined' || !('GestureEvent' in window)) return noop;

  const { periodMs = 250, travelPx = 200, releaseAfterMs = 1000, parent = document.body } = options;

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  Object.assign(host.style, hiddenBox, { width: '1px', height: '1px' });

  const pacer = document.createElement('div');
  Object.assign(pacer.style, {
    position: 'absolute',
    insetBlockStart: '0',
    insetInlineStart: '0',
    width: '8px',
    height: '8px',
    overflow: 'scroll',
    scrollbarWidth: 'none',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  const spacer = document.createElement('div');
  spacer.style.height = `${travelPx * 2}px`;
  spacer.style.visibility = 'hidden';
  pacer.append(spacer);

  const mark = document.createElement('span');
  Object.assign(mark.style, {
    position: 'absolute',
    insetBlockStart: '0',
    insetInlineStart: '0',
    width: '1px',
    height: '1px',
    pointerEvents: 'none',
    background: 'color-mix(in srgb, currentColor 1%, transparent)',
  } satisfies Partial<CSSStyleDeclaration>);
  const markAnimation = { keyframes: [{ transform: 'translateX(0)' }, { transform: 'translateX(1px)' }], duration: 1000, iterations: Infinity };
  let markPlayer: Animation | null = null;

  host.append(pacer);
  parent.append(host);

  let active = false;
  let frameId = 0;
  let releaseTimer = 0;
  let forward = true;
  let lastPaceAt = -Infinity;

  const pace = (timestamp: number): void => {
    if (timestamp - lastPaceAt >= periodMs) {
      lastPaceAt = timestamp;
      pacer.scrollTo({ top: forward ? travelPx : 0, behavior: 'smooth' });
      forward = !forward;
    }
    frameId = requestAnimationFrame(pace);
  };

  const stop = (): void => {
    if (!active) return;
    active = false;
    cancelAnimationFrame(frameId);
    markPlayer?.cancel();
    mark.remove();
    lastPaceAt = -Infinity;
  };

  return {
    press() {
      clearTimeout(releaseTimer);
      if (active) return;
      active = true;
      host.append(mark);
      markPlayer = mark.animate(markAnimation.keyframes, { duration: markAnimation.duration, iterations: markAnimation.iterations });
      frameId = requestAnimationFrame(pace);
    },
    lift(remainingTouches = 0) {
      if (remainingTouches > 0 || !active) return;
      clearTimeout(releaseTimer);
      releaseTimer = window.setTimeout(stop, releaseAfterMs);
    },
    dispose() {
      clearTimeout(releaseTimer);
      stop();
      host.remove();
    },
    isActive: () => active,
  };
}

/**
 * Drives a boost from window-level touch events. Returns a cleanup function.
 */
export function attachDisplayBoostToTouches(boost: DisplayBoost, target: EventTarget = window): () => void {
  const controller = new AbortController();
  const listenerOptions: AddEventListenerOptions = { passive: true, capture: true, signal: controller.signal };
  target.addEventListener('touchstart', () => boost.press(), listenerOptions);
  const onLift = (event: Event): void => boost.lift((event as TouchEvent).touches.length);
  target.addEventListener('touchend', onLift, listenerOptions);
  target.addEventListener('touchcancel', onLift, listenerOptions);
  return () => controller.abort();
}
