import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildScenario, SCENARIOS, defaultOptions } from '../../src/shared/scenarios.js';
import { createDumbbellConfig, validateConfig, BOTTLENECK_LINK_ID } from '../../src/shared/config.js';
import { SUPPORTED_FLOW_COUNTS, TimelineAction } from '../../src/shared/constants.js';
import { baseRttMs } from '../../src/shared/topology.js';

describe('scenarios', () => {
  test('there are exactly the 8 required scenarios', () => {
    assert.equal(SCENARIOS.length, 8);
  });

  for (const scenario of SCENARIOS) {
    const counts = scenario.params.find((p) => p.key === 'flowCount').options.map((o) => o.value);
    for (const flowCount of counts) {
      test(`${scenario.id} with ${flowCount} flow(s) builds a valid config`, () => {
        const config = buildScenario(scenario.id, { flowCount });
        assert.deepEqual(validateConfig(config), []);
        const started = config.flows.length + config.timeline.filter((e) => e.action === TimelineAction.ADD_FLOW).length;
        assert.equal(started, flowCount);
      });
    }
  }

  test('1, 2, 4 and 8 connections are each supported by at least one scenario', () => {
    for (const n of SUPPORTED_FLOW_COUNTS) {
      assert.ok(SCENARIOS.some((s) => s.params.find((p) => p.key === 'flowCount').options.some((o) => o.value === n)), `${n}`);
    }
  });

  test('different-rtt produces the requested base RTTs', () => {
    const config = buildScenario('different-rtt', { flowCount: 4, minRttMs: 30, maxRttMs: 210 });
    const rtts = config.flows.map((f) => baseRttMs(config.topology, f));
    assert.deepEqual(rtts.map(Math.round), [30, 90, 150, 210]);
  });

  test('per-device puts 1 flow on device A and the rest on device B', () => {
    const config = buildScenario('per-device', { flowCount: 4 });
    assert.deepEqual(config.flows.map((f) => f.srcNodeId), ['S1', 'S2', 'S2', 'S2']);
  });

  test('bandwidth-change schedules two bottleneck changes', () => {
    const config = buildScenario('bandwidth-change', defaultOptions('bandwidth-change'));
    assert.deepEqual(config.timeline.map((e) => e.linkId), [BOTTLENECK_LINK_ID, BOTTLENECK_LINK_ID]);
  });

  test('unsupported flow count is rejected', () => {
    assert.throws(() => buildScenario('single-flow', { flowCount: 3 }), RangeError);
  });
});

describe('validateConfig', () => {
  const valid = () => createDumbbellConfig({ scenarioId: 't', title: 't', hosts: [{ rttMs: 40 }], flows: [{ host: 0 }] });

  test('accepts a dumbbell', () => assert.deepEqual(validateConfig(valid()), []));

  test('reports bad links, flows and timeline entries', () => {
    const config = valid();
    config.topology.links[0].bandwidthBps = 0;
    config.flows[0].stopMs = -1;
    config.timeline.push({ atMs: 1, action: 'EXPLODE' });
    const errors = validateConfig(config);
    assert.ok(errors.some((e) => e.includes('bandwidthBps')));
    assert.ok(errors.some((e) => e.includes('stopMs')));
    assert.ok(errors.some((e) => e.includes('unknown action')));
  });

  test('rejects an RTT shorter than the path allows', () => {
    assert.throws(() => createDumbbellConfig({ scenarioId: 't', title: 't', hosts: [{ rttMs: 5 }], flows: [{ host: 0 }] }), RangeError);
  });
});
