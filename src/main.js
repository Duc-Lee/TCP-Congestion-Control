/**
 * Browser entry point (loaded by index.html).
 * OWNER: integration (feature/controller)
 */
import { createSimulation } from './composition.js';
import { resolveImplementations } from './integration.config.js';
import { createApp } from './visualization/index.js';

const root = document.getElementById('app');
const implementations = resolveImplementations(window.location.search);

try {
  const controller = createSimulation(implementations);
  createApp({ root, controller, implementations });
  window.simulation = controller; // handy in the DevTools console
  if (new URLSearchParams(window.location.search).has('autostart')) controller.start();
} catch (error) {
  console.error(error);
  root.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'boot-error';
  box.innerHTML = '<h2>Simulator failed to start</h2><pre></pre><p>Implementations: </p>';
  box.querySelector('pre').textContent = String(error?.stack ?? error);
  box.querySelector('p').textContent += JSON.stringify(implementations);
  root.append(box);
}
