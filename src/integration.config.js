/**
 * Which implementation of each module the app uses: 'mock' or 'real'.
 * OWNER: integration (feature/controller), changed by PR when a module is ready.
 *
 * Flip a module to 'real' on main once its branch is merged and its tests pass.
 * Override in the browser without editing this file:
 *   index.html?real=all                       every module real
 *   index.html?real=controller,network        only these real
 *   index.html?mock=fairness                  force a module back to the mock
 * When controller is 'mock', the synthetic MockController drives the UI and
 * the other three settings are ignored.
 */
export const MODULES = Object.freeze(['controller', 'network', 'congestion', 'fairness']);

export const DEFAULT_IMPLEMENTATIONS = Object.freeze({
  controller: 'mock',
  network: 'mock',
  congestion: 'mock',
  fairness: 'mock',
});

/** @param {string} [search] location.search @returns {Record<string,'mock'|'real'>} */
export function resolveImplementations(search = '') {
  const params = new URLSearchParams(search);
  const result = { ...DEFAULT_IMPLEMENTATIONS };
  const list = (key) => (params.get(key) ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const [key, value] of [['real', 'real'], ['mock', 'mock']]) {
    const names = list(key);
    for (const m of names.includes('all') ? MODULES : names) {
      if (MODULES.includes(m)) result[m] = value;
    }
  }
  return result;
}
