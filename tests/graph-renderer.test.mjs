import test from 'node:test';
import assert from 'node:assert/strict';
import { RefundSimulator } from '../src/application/refund-simulator.js';
import { EDGES, NODES, SCENARIOS } from '../src/domain/refund-model.js';
import { renderGraph } from '../src/presentation/graph-renderer.js';

const draw = (snapshot, clientWidth = 920) => {
  const container = { clientWidth, innerHTML: '' };
  renderGraph(container, snapshot);
  return container.innerHTML;
};
const nodesIn = (svg, state) =>
  [...svg.matchAll(/<g class="graph-node (\w+)" data-node="(\w+)">/g)].filter(m => m[1] === state).map(m => m[2]);
const edgeCount = (svg, state) => svg.split(`class="graph-edge ${state}"`).length - 1;

test('first step draws every node and edge with only the start node active', () => {
  const svg = draw(new RefundSimulator().snapshot);
  assert.deepEqual(nodesIn(svg, 'active'), ['start']);
  assert.deepEqual(nodesIn(svg, 'done'), []);
  assert.equal(nodesIn(svg, 'idle').length, Object.keys(NODES).length - 1);
  assert.equal(edgeCount(svg, 'idle'), EDGES.length);
  assert.match(svg, /aria-label="[^"]*Create refund"/);
  for (const [, , label] of EDGES.filter(edge => edge[2])) assert.ok(svg.includes(`>${label}</text>`), label);
});

for (const [id, { path }] of Object.entries(SCENARIOS)) {
  test(`${id} scenario highlights exactly its own path at the end`, () => {
    const simulator = new RefundSimulator(id);
    while (simulator.snapshot.canGoNext) simulator.next();
    const svg = draw(simulator.snapshot);
    assert.deepEqual(nodesIn(svg, 'active'), [path.at(-1)]);
    assert.deepEqual(nodesIn(svg, 'done').sort(), path.slice(0, -1).sort());
    assert.equal(svg.split('class="node-check"').length - 1, path.length - 1);
    // Fewer highlighted edges than steps means the path uses an edge missing from EDGES.
    assert.equal(edgeCount(svg, 'active'), 1);
    assert.equal(edgeCount(svg, 'done'), path.length - 2);
  });
}

test('diagram follows the container width, with a 320px minimum and a 920px fallback', () => {
  const { snapshot } = new RefundSimulator();
  assert.match(draw(snapshot, 600), /viewBox="0 0 600 \d+"/);
  assert.match(draw(snapshot, 100), /viewBox="0 0 320 \d+"/);
  assert.match(draw(snapshot, 0), /viewBox="0 0 920 \d+"/);
});

test('step label is escaped in the accessible name', () => {
  const { snapshot } = new RefundSimulator();
  const svg = draw({ ...snapshot, currentNode: { ...snapshot.currentNode, label: '"><script>' } });
  assert.ok(svg.includes('&quot;&gt;&lt;script&gt;'));
  assert.ok(!svg.includes('<script>'));
});
