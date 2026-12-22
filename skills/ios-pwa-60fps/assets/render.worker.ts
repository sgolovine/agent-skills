/// <reference lib="webworker" />
/**
 * Worker side of a worker-rendered canvas. Replace `draw` with your scene.
 * Keep input handling to "store the latest sample"; all interaction logic and
 * physics run inside the frame loop so they advance at the display rate.
 *
 * Based on https://rida.dev/blog/bypassing-ios-safari-60-fps-limit
 */
import type { RendererMessage } from './offscreen-renderer';

interface State {
  canvas: OffscreenCanvas | null;
  context: OffscreenCanvasRenderingContext2D | null;
  width: number;
  height: number;
  dpr: number;
  visible: boolean;
  frameId: number;
  input: { left: number; top: number; at: number; pressed: boolean };
  lastFrameAt: number;
}

const state: State = {
  canvas: null,
  context: null,
  width: 0,
  height: 0,
  dpr: 1,
  visible: true,
  frameId: 0,
  input: { left: 0, top: 0, at: 0, pressed: false },
  lastFrameAt: 0,
};

const applySize = (): void => {
  if (!state.canvas || !state.context) return;
  state.canvas.width = Math.round(state.width * state.dpr);
  state.canvas.height = Math.round(state.height * state.dpr);
  state.context.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
};

/** Replace with your scene. `elapsedMs` is the time since the previous frame. */
const draw = (context: OffscreenCanvasRenderingContext2D, elapsedMs: number): void => {
  void elapsedMs;
  context.clearRect(0, 0, state.width, state.height);
  context.fillStyle = state.input.pressed ? '#409cff' : '#8e8e93';
  context.beginPath();
  context.arc(state.width / 2 + state.input.left, state.height / 2 + state.input.top, 24, 0, Math.PI * 2);
  context.fill();
};

const frame = (timestamp: number): void => {
  state.frameId = 0;
  if (!state.context || !state.visible) return;
  const elapsedMs = state.lastFrameAt ? timestamp - state.lastFrameAt : 0;
  state.lastFrameAt = timestamp;
  draw(state.context, elapsedMs);
  state.frameId = requestAnimationFrame(frame);
};

const start = (): void => {
  if (state.frameId === 0 && state.visible && state.context) state.frameId = requestAnimationFrame(frame);
};

const stop = (): void => {
  if (state.frameId !== 0) cancelAnimationFrame(state.frameId);
  state.frameId = 0;
  state.lastFrameAt = 0;
};

self.onmessage = ({ data }: MessageEvent<RendererMessage>): void => {
  switch (data.type) {
    case 'init':
      state.canvas = data.canvas;
      state.context = data.canvas.getContext('2d');
      state.width = data.width;
      state.height = data.height;
      state.dpr = data.dpr;
      applySize();
      start();
      break;
    case 'resize':
      state.width = data.width;
      state.height = data.height;
      state.dpr = data.dpr;
      applySize();
      break;
    case 'input':
      state.input = { left: data.left, top: data.top, at: data.at, pressed: data.pressed };
      start();
      break;
    case 'visibility':
      state.visible = data.visible;
      if (data.visible) start();
      else stop();
      break;
    case 'dispose':
      stop();
      self.close();
      break;
  }
};
