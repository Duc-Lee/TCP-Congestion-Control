/** Unit helpers. See types.js for the unit conventions. */

export const mbps = (x) => x * 1e6;
export const kbps = (x) => x * 1e3;
export const seconds = (x) => x * 1000;

/** Time to put `sizeBytes` on a wire of `bandwidthBps`, in ms. */
export function transmissionDelayMs(sizeBytes, bandwidthBps) {
  return (sizeBytes * 8 * 1000) / bandwidthBps;
}

/** Bandwidth-delay product in packets of `packetBytes`. */
export function bdpPackets(bandwidthBps, rttMs, packetBytes) {
  return (bandwidthBps * (rttMs / 1000)) / (packetBytes * 8);
}

/** bytes delivered over `intervalMs` -> bps */
export function bytesToBps(bytes, intervalMs) {
  return intervalMs > 0 ? (bytes * 8 * 1000) / intervalMs : 0;
}

export function formatBps(bps) {
  if (!Number.isFinite(bps)) return '—';
  if (bps >= 1e9) return `${(bps / 1e9).toFixed(2)} Gbps`;
  if (bps >= 1e6) return `${(bps / 1e6).toFixed(2)} Mbps`;
  if (bps >= 1e3) return `${(bps / 1e3).toFixed(1)} kbps`;
  return `${bps.toFixed(0)} bps`;
}

export function formatMs(ms) {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms.toFixed(1)} ms`;
}
