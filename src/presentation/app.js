import { RefundSimulator } from '../application/refund-simulator.js';
import { SCENARIOS } from '../domain/refund-model.js';
import { renderGraph } from './graph-renderer.js';

const app = document.querySelector('#app');
const simulator = new RefundSimulator();

app.innerHTML = `
  <header class="topbar">
    <h1>Execute Refund</h1>
    <div class="scenario-picker">
      <label for="scenario">PSP senaryosu</label>
      <select id="scenario">
        ${Object.entries(SCENARIOS).map(([id, scenario]) => `<option value="${id}">${scenario.label}</option>`).join('')}
      </select>
    </div>
  </header>

  <section class="diagram-section" aria-label="Akış diyagramı">
    <div class="diagram-heading">
      <p class="hint">Bir adıma gitmek için kutusuna tıklayın.</p>
      <div class="legend" aria-label="Diyagram açıklaması">
        <span><i class="active"></i>Aktif</span><span><i class="done"></i>Çalıştı</span><span><i></i>Sıradaki</span><span><i class="other"></i>Diğer yol</span>
      </div>
    </div>
    <div id="graph" class="graph"></div>
  </section>

  <div class="step-panel">
  <div class="step-content">
  <section class="detail-card">
    <div class="detail-text" aria-live="polite">
      <div class="detail-service" id="service"></div>
      <h2 id="title"></h2>
      <p id="explanation"></p>
      <p class="detail-result" id="result"></p>
    </div>
  </section>

  <section class="metric-grid" aria-live="polite">
    <article class="metric"><span>Capture</span><strong>1.000 TL</strong></article>
    <article class="metric"><span>Rezervasyon</span><strong id="reserved">0 TL</strong></article>
    <article class="metric"><span>İade edildi</span><strong id="refunded">0 TL</strong></article>
  </section>

  <section class="status-row" aria-live="polite">
    <div><span>Refund / Payment state</span><strong id="status">NOT_CREATED / CAPTURED</strong></div>
    <div class="attempt" id="attempt">PSP attempt: 0</div>
  </section>

  <details class="payload" id="payload-box">
    <summary>Teknik veri (JSON)</summary>
    <pre><code id="payload"></code></pre>
  </details>
  </div>

  <nav class="step-controls" aria-label="Adım kontrolleri">
    <button type="button" class="button secondary" id="reset">Baştan</button>
    <span id="counter">1 / 12</span>
    <button type="button" class="button secondary" id="previous">← Önceki</button>
    <button type="button" class="button primary" id="next">Sonraki →</button>
  </nav>
  </div>
`;

const elements = Object.fromEntries([
  'scenario', 'reserved', 'refunded', 'status', 'attempt', 'reset', 'previous', 'next',
  'counter', 'service', 'title', 'explanation', 'payload', 'result', 'graph'
].map(id => [id, document.querySelector(`#${id}`)]));

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
// Side by side there is room for the payload; on small screens it stays one tap away.
document.querySelector('#payload-box').open = Boolean(window.matchMedia?.('(min-width: 900px)').matches);

const resolvePayload = snapshot => {
  if (snapshot.currentId === 'classify') {
    if (snapshot.scenarioId === 'success') return { httpStatus: 202, status: 'PENDING' };
    if (snapshot.scenarioId === 'reject') return { status: 'FAILED', definitive: true };
    return { error: 'TIMEOUT', status: 'UNKNOWN' };
  }
  if (snapshot.currentId === 'query') {
    if (snapshot.scenarioId === 'found') return { merchantRefundId: 'ref_501', status: 'SUCCEEDED', providerRefundId: 'psp_ref_77' };
    if (snapshot.scenarioId === 'retry') return { status: 'NOT_FOUND', definitive: true, safeIdempotentRetry: true };
    return { status: 'UNKNOWN', safeIdempotentRetry: false };
  }
  return snapshot.currentNode.payload;
};

// Redrawing replaces the SVG, so keyboard focus and scroll position are carried over to the active step.
const drawGraph = (snapshot, behavior = reducedMotion?.matches ? 'auto' : 'smooth') => {
  const { graph } = elements;
  const hadFocus = graph.contains?.(document.activeElement);
  renderGraph(graph, snapshot);
  const active = graph.querySelector?.('[aria-current="step"]');
  if (!active) return;
  if (hadFocus) active.focus({ preventScroll: true });
  const box = active.getBoundingClientRect();
  const view = graph.getBoundingClientRect();
  graph.scrollTo({ top: graph.scrollTop + box.top - view.top - (view.height - box.height) / 2, behavior });
};

const render = snapshot => {
  elements.reserved.textContent = `${snapshot.reservedAmount} TL`;
  elements.refunded.textContent = `${snapshot.refundedAmount} TL`;
  elements.status.textContent = `${snapshot.refundState} / ${snapshot.paymentState}`;
  elements.status.dataset.state = snapshot.refundState.toLowerCase();
  elements.attempt.textContent = `PSP attempt: ${snapshot.attempt}`;
  elements.counter.textContent = `${snapshot.index + 1} / ${snapshot.total}`;
  elements.previous.disabled = !snapshot.canGoBack;
  elements.reset.disabled = !snapshot.canGoBack;
  elements.next.disabled = !snapshot.canGoNext;
  elements.service.textContent = snapshot.currentNode.service;
  elements.title.textContent = snapshot.currentNode.label;
  elements.explanation.textContent = snapshot.currentNode.explanation;
  elements.payload.textContent = JSON.stringify(resolvePayload(snapshot), null, 2);
  elements.result.textContent = snapshot.currentNode.result;
  drawGraph(snapshot);
};

elements.scenario.addEventListener('change', event => simulator.selectScenario(event.target.value));
elements.next.addEventListener('click', () => simulator.next());
elements.previous.addEventListener('click', () => simulator.previous());
elements.reset.addEventListener('click', () => simulator.reset());
const goToNode = event => {
  const step = event.target.closest?.('[data-step]');
  if (step) simulator.goTo(Number(step.dataset.step));
  return Boolean(step);
};
elements.graph.addEventListener('click', goToNode);
elements.graph.addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && goToNode(event)) event.preventDefault();
});
window.addEventListener('keydown', event => {
  // Leave browser shortcuts (Alt+←) and the scenario list's own arrow keys alone.
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest?.('select')) return;
  if (event.key === 'ArrowRight') simulator.next();
  if (event.key === 'ArrowLeft') simulator.previous();
});

simulator.subscribe(render);
new ResizeObserver(() => drawGraph(simulator.snapshot, 'auto')).observe(elements.graph);
