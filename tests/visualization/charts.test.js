/** OWNER: feature/visualization (DOM-free parts only; check rendering in the browser) */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TimeSeriesChart } from '../../src/visualization/charts/time-series-chart.js';
import { CARDS } from '../../src/visualization/app.js';

test('TimeSeriesChart keeps one point per time and decimates long series', () => {
  const chart = new TimeSeriesChart(/** @type {any} */ ({}), { maxPoints: 100 });
  chart.addPoint('a', 0, 1);
  chart.addPoint('a', 0, 2);
  assert.deepEqual(chart.series.get('a').points, [{ t: 0, v: 2 }]);
  for (let t = 1; t <= 200; t++) chart.addPoint('a', t, t);
  assert.ok(chart.series.get('a').points.length <= 100);
});

test('every required visualization has a card', () => {
  const ids = CARDS.map((c) => c.id);
  for (const id of ['topology', 'window', 'cwnd', 'throughput', 'fairness', 'aimd']) assert.ok(ids.includes(id), id);
});
