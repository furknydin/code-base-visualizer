import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';

let server;
let port;

before(async () => {
  const env = { ...process.env, PORT: '0' };
  delete env.HOST;
  const script = fileURLToPath(new URL('../scripts/dev-server.mjs', import.meta.url));
  server = spawn(process.execPath, [script], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  const [line] = await once(server.stdout, 'data');
  port = Number(String(line).match(/:(\d+)\s*$/)[1]);
});

after(() => server.kill());

// node:http sends the path untouched; fetch() would normalize it first.
async function send(path, options = {}) {
  const outgoing = request({ host: '127.0.0.1', port, path, agent: false, ...options });
  outgoing.end();
  const [response] = await once(outgoing, 'response');
  let body = '';
  for await (const chunk of response) body += chunk;
  return { status: response.statusCode, type: response.headers['content-type'], body };
}

test('serves the page and its assets', async () => {
  for (const [path, type] of [
    ['/', 'text/html'],
    ['/?x=1', 'text/html'],
    ['/index.html', 'text/html'],
    ['/src/presentation/app.js', 'text/javascript'],
    ['/src/styles/app.css', 'text/css']
  ]) {
    const { status, type: actual, body } = await send(path);
    assert.equal(status, 200, path);
    assert.ok(actual.startsWith(type), path);
    assert.ok(body.length > 0, path);
  }
});

test('answers bad requests with an error and keeps running', async () => {
  for (const [path, expected] of [
    ['/src', 404],
    ['/src/', 404],
    ['/src/nope.js', 404],
    ['/nope', 404],
    ['/%', 400],
    ['/src/%', 400],
    ['/%00', 400],
    ['//', 400]
  ]) {
    assert.equal((await send(path)).status, expected, path);
  }
  assert.equal((await send('/', { method: 'POST' })).status, 405);
  assert.equal((await send('/', { headers: { Host: 'a b' } })).status, 200);
  assert.equal(server.exitCode, null);
});

test('does not serve hidden files or files the page does not need', async () => {
  for (const path of [
    '/.git/config',
    '/%2egit/config',
    '/src/../.git/config',
    '/src/%2e%2e/.git/config',
    '/src/..%2f.git/config',
    '/src/..%5c.git/config',
    '/.idea/misc.xml',
    '/package.json',
    '/README.md',
    '/scripts/dev-server.mjs',
    '/tests/dev-server.test.mjs'
  ]) {
    assert.equal((await send(path)).status, 404, path);
  }
});
