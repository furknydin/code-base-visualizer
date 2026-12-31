import test from 'node:test';
import assert from 'node:assert/strict';
import { RefundSimulator } from '../src/application/refund-simulator.js';
import { SCENARIOS } from '../src/domain/refund-model.js';
import { renderGraph } from '../src/presentation/graph-renderer.js';

test('goTo jumps to any step of the path and rejects others', () => {
  const simulator = new RefundSimulator('success');
  simulator.goTo(10);
  assert.equal(simulator.snapshot.currentId, 'finalize');
  assert.equal(simulator.snapshot.refundedAmount, 400);
  simulator.goTo(1);
  assert.equal(simulator.snapshot.refundState, 'PENDING');
  assert.equal(simulator.snapshot.refundedAmount, 0);
  for (const index of [-1, 12, 1.5, NaN]) assert.throws(() => simulator.goTo(index), RangeError);
  assert.equal(simulator.snapshot.index, 1);
});

test('diagram offers exactly the steps of the selected path, in order', () => {
  for (const [id, { path }] of Object.entries(SCENARIOS)) {
    const container = { clientWidth: 920, innerHTML: '' };
    renderGraph(container, new RefundSimulator(id).snapshot);
    const steps = [...container.innerHTML.matchAll(/data-step="(\d+)"[^>]*>\s*<g class="graph-node \w+" data-node="(\w+)"/g)];
    assert.deepEqual(steps.sort((a, b) => a[1] - b[1]).map(match => match[2]), path);
    assert.equal(container.innerHTML.split('aria-current="step"').length - 1, 1);
  }
});
