/**
 * RealtimeDriver — turns wall-clock time into simulation time in the browser.
 * OWNER: feature/controller
 *
 * Each animation frame: simDelta = realDelta * speed (capped, so a background
 * tab does not jump minutes ahead), then onTick(simDelta).
 * Uses requestAnimationFrame when present, setTimeout otherwise (Node tests).
 */
import { NotImplementedError } from '../shared/interfaces.js';

export const MAX_SIM_STEP_PER_FRAME_MS = 500;

export class RealtimeDriver {
  /**
   * @param {(simDeltaMs: number) => void} onTick
   * @param {{now?: () => number, requestFrame?: Function, cancelFrame?: Function}} [env]
   */
  constructor(onTick, env = {}) {
    this.onTick = onTick;
    this.env = env;
    this.speed = 1;
    this.running = false;
  }

  start() {
    // TODO(controller): remember last real timestamp, schedule frames, call onTick each frame.
    throw new NotImplementedError('RealtimeDriver.start');
  }

  stop() {
    // TODO(controller): cancel the pending frame; must be safe to call twice.
    throw new NotImplementedError('RealtimeDriver.stop');
  }

  setSpeed(multiplier) {
    this.speed = multiplier;
  }
}
