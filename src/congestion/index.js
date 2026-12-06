/** Public entry of the congestion-control module. OWNER: feature/congestion-control */
import { TcpSender } from './tcp-sender.js';

export { TcpSender } from './tcp-sender.js';
export { TcpReno, DUP_ACK_THRESHOLD } from './reno.js';
export { RtoEstimator, RTO_DEFAULTS } from './rto-estimator.js';
export { registerAlgorithm, createAlgorithm, listAlgorithms } from './registry.js';

/** Factory used by the controller: one sender per flow. */
export function createSender(flow) {
  return new TcpSender(flow);
}
