/**
 * Sender sliding window of a selected connection.
 * OWNER: feature/visualization
 */
import { PlaceholderView } from './placeholder-view.js';

export class SlidingWindowView extends PlaceholderView {
  constructor() {
    super([
      'Flow selector (one connection at a time)',
      'Segment strip around sndUna: acked | in flight (sndUna..sndNxt) | usable (up to sndUna + min(cwnd, rwnd)) | not yet allowed',
      'Show cwnd, rwnd, ssthresh, flightSize, dupAcks and phase as text',
    ]);
  }
}
