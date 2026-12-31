import test from 'node:test';
import assert from 'node:assert/strict';
import { AMOUNTS, createAmounts, formatTl, refundedPaymentState } from '../src/domain/amounts.js';
import { RefundSimulator } from '../src/application/refund-simulator.js';

const runToEnd = simulator => { while (simulator.snapshot.canGoNext) simulator.next(); return simulator.snapshot; };

test('success scenario finalizes the configured refund', () => {
  const snapshot = runToEnd(new RefundSimulator('success'));
  assert.equal(snapshot.refundState, 'SUCCEEDED');
  assert.equal(snapshot.paymentState, refundedPaymentState(AMOUNTS));
  assert.equal(snapshot.refundedAmount, AMOUNTS.refund);
  assert.equal(snapshot.reservedAmount, 0);
});

test('definitive rejection releases reservation', () => {
  const snapshot = runToEnd(new RefundSimulator('reject'));
  assert.equal(snapshot.refundState, 'FAILED');
  assert.equal(snapshot.paymentState, 'CAPTURED');
  assert.equal(snapshot.refundedAmount, 0);
  assert.equal(snapshot.reservedAmount, 0);
});

test('unknown outcome keeps reservation and avoids duplicate refund', () => {
  const snapshot = runToEnd(new RefundSimulator('unknown'));
  assert.equal(snapshot.refundState, 'UNKNOWN');
  assert.equal(snapshot.reservedAmount, AMOUNTS.refund);
  assert.equal(snapshot.refundedAmount, 0);
  assert.equal(snapshot.attempt, 1);
});

test('safe retry reuses the same logical refund and increments attempt', () => {
  const snapshot = runToEnd(new RefundSimulator('retry'));
  assert.equal(snapshot.refundState, 'SUCCEEDED');
  assert.equal(snapshot.attempt, 2);
  assert.equal(snapshot.path.filter(id => id === 'start').length, 1);
});

test('reset and scenario selection restore first step', () => {
  const simulator = new RefundSimulator('success');
  simulator.next();
  simulator.next();
  simulator.selectScenario('found');
  assert.equal(simulator.snapshot.index, 0);
  assert.equal(simulator.snapshot.scenarioId, 'found');
  simulator.next();
  simulator.reset();
  assert.equal(simulator.snapshot.currentId, 'start');
});

const AMOUNT_CASES = [
  { payment: 1000, refund: 400, refundMinor: 40000, kind: 'kısmi', state: 'PARTIALLY_REFUNDED', texts: ['1.000 TL', '400 TL', '600 TL'] },
  { payment: 2500, refund: 1250.5, refundMinor: 125050, kind: 'kısmi', state: 'PARTIALLY_REFUNDED', texts: ['2.500 TL', '1.250,50 TL', '1.249,50 TL'] },
  { payment: 1000, refund: 1000, refundMinor: 100000, kind: 'tam', state: 'REFUNDED', texts: ['1.000 TL', '1.000 TL', '0 TL'] }
];

for (const { payment, refund, refundMinor, kind, state, texts } of AMOUNT_CASES) {
  test(`every step follows a ${refund} TL refund of a ${payment} TL payment`, () => {
    const [paymentText, refundText, remainingText] = texts;
    const nodes = {};
    for (const scenarioId of ['success', 'reject', 'found', 'retry', 'unknown']) {
      const simulator = new RefundSimulator(scenarioId, createAmounts({ payment, refund }));
      for (;;) {
        const snapshot = simulator.snapshot;
        nodes[snapshot.currentId] = snapshot.currentNode;
        assert.equal(snapshot.capturedAmount, payment);
        assert.ok([0, refund].includes(snapshot.reservedAmount));
        if (snapshot.visited.includes('finalize')) {
          assert.equal(snapshot.refundedAmount, refund);
          assert.equal(snapshot.paymentState, state);
        }
        if (!snapshot.canGoNext) break;
        simulator.next();
      }
    }

    const minorAmounts = Object.values(nodes).flatMap(({ payload }) =>
      Object.entries(payload).filter(([key]) => key.endsWith('Minor')).map(([, value]) => value));
    assert.deepEqual(minorAmounts, Array(8).fill(refundMinor));
    assert.ok(nodes.start.explanation.startsWith(`${refundText} ${kind} iade`));
    assert.equal(nodes.start.result, `İstek kabul edildi; capture tutarı ${paymentText}.`);
    assert.equal(nodes.finalize.result, `Payment ${state}; kalan ${remainingText}.`);
    assert.equal(formatTl(refund), refundText);
  });
}

test('invalid amounts are rejected', () => {
  for (const [payment, refund] of [[1000, 1001], [1000, 0], [1000, -1], [1000, 1.005], [NaN, 400]]) {
    assert.throws(() => createAmounts({ payment, refund }), RangeError);
  }
});
