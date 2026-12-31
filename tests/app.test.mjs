import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCENARIOS } from '../src/domain/refund-model.js';

// Minimal stand-in for the few browser APIs app.js uses, so the project stays dependency-free.
class FakeElement extends EventTarget {
  innerHTML = '';
  textContent = '';
  value = '';
  disabled = false;
  dataset = {};
  clientWidth = 920;
}

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = new FakeElement();
const elements = new Map([['app', app]]);
let onResize;

globalThis.window = new EventTarget();
globalThis.document = {
  // Like a browser, only finds ids that exist in index.html or in the markup app.js rendered.
  querySelector(selector) {
    const id = selector.slice(1);
    if (!`${html}${app.innerHTML}`.includes(`id="${id}"`)) return null;
    if (!elements.has(id)) elements.set(id, new FakeElement());
    return elements.get(id);
  }
};
globalThis.ResizeObserver = class {
  constructor(callback) { onResize = callback; }
  observe() {}
};

await import('../src/presentation/app.js');

const el = id => document.querySelector(`#${id}`);
const text = id => el(id).textContent;
const click = id => el(id).dispatchEvent(new Event('click'));
const press = key => window.dispatchEvent(Object.assign(new Event('keydown'), { key }));
const select = id => {
  el('scenario').value = id;
  el('scenario').dispatchEvent(new Event('change'));
};
const clickUntil = title => {
  while (text('title') !== title) {
    assert.equal(el('next').disabled, false, `never reached "${title}"`);
    click('next');
  }
};

beforeEach(() => select('success'));

test('index.html loads the app script', () => {
  assert.match(html, /<script type="module" src="\/src\/presentation\/app\.js"><\/script>/);
});

test('page lists every scenario and shows the first step', () => {
  for (const [id, { label }] of Object.entries(SCENARIOS)) {
    assert.ok(app.innerHTML.includes(`<option value="${id}">${label}</option>`), id);
  }
  assert.equal(text('title'), 'Create refund');
  assert.equal(text('counter'), '1 / 12');
  assert.equal(text('status'), 'NOT_CREATED / CAPTURED');
  assert.equal(el('previous').disabled, true);
  assert.equal(el('reset').disabled, true);
  assert.equal(el('next').disabled, false);
  assert.match(el('graph').innerHTML, /graph-node active" data-node="start"/);
});

test('buttons step forward, back and reset, and redraw the diagram', () => {
  click('next');
  assert.equal(text('title'), 'Validate amount');
  assert.equal(text('reserved'), '400 TL');
  assert.match(el('graph').innerHTML, /graph-node active" data-node="validate"/);
  click('next');
  click('previous');
  assert.equal(text('counter'), '2 / 12');
  click('reset');
  assert.equal(text('counter'), '1 / 12');
});

test('arrow keys step and other keys do nothing', () => {
  press('ArrowRight');
  press('ArrowRight');
  press('ArrowLeft');
  press('Enter');
  assert.equal(text('counter'), '2 / 12');
});

const endStates = {
  success: ['SUCCEEDED / PARTIALLY_REFUNDED', '0 TL', '400 TL', 1],
  reject: ['FAILED / CAPTURED', '0 TL', '0 TL', 1],
  found: ['SUCCEEDED / PARTIALLY_REFUNDED', '0 TL', '400 TL', 1],
  retry: ['SUCCEEDED / PARTIALLY_REFUNDED', '0 TL', '400 TL', 2],
  unknown: ['UNKNOWN / CAPTURED', '400 TL', '0 TL', 1]
};

for (const id of Object.keys(SCENARIOS)) {
  test(`${id} scenario shows its end state on the page`, () => {
    select(id);
    while (!el('next').disabled) click('next');
    const { length } = SCENARIOS[id].path;
    assert.equal(text('counter'), `${length} / ${length}`);
    assert.deepEqual(
      [text('status'), text('reserved'), text('refunded'), text('attempt')],
      [...endStates[id].slice(0, 3), `PSP attempt: ${endStates[id][3]}`]
    );
    assert.equal(el('status').dataset.state, endStates[id][0].split(' ')[0].toLowerCase());
  });
}

test('payload shows the PSP response for the selected scenario', () => {
  const payloadAt = (scenario, title) => {
    select(scenario);
    clickUntil(title);
    return JSON.parse(text('payload'));
  };
  assert.equal(payloadAt('success', 'Classify response').httpStatus, 202);
  assert.equal(payloadAt('reject', 'Classify response').definitive, true);
  assert.equal(payloadAt('found', 'Classify response').error, 'TIMEOUT');
  assert.equal(payloadAt('found', 'Query PSP').status, 'SUCCEEDED');
  assert.equal(payloadAt('retry', 'Query PSP').safeIdempotentRetry, true);
  assert.equal(payloadAt('unknown', 'Query PSP').safeIdempotentRetry, false);
});

test('resizing redraws the diagram at the new width', () => {
  el('graph').clientWidth = 500;
  onResize();
  assert.match(el('graph').innerHTML, /viewBox="0 0 500 \d+"/);
});
