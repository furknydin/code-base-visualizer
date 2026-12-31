import { open, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const root = await realpath(fileURLToPath(new URL('..', import.meta.url)));
const sourceRoot = join(root, 'src') + sep;
const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST || '127.0.0.1';
const types = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function parsePathname(url) {
  try {
    const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
    return pathname.includes('\0') ? null : pathname;
  } catch {
    return null;
  }
}

// Only index.html and non-hidden files under src/ are public.
function toPublicPath(pathname) {
  if (pathname === '/' || pathname === '/index.html') return join(root, 'index.html');
  const segments = pathname.split(/[/\\]/).slice(1);
  if (segments[0] !== 'src' || segments.some(segment => segment.startsWith('.'))) return null;
  return join(root, ...segments);
}

async function openPublicFile(pathname) {
  const publicPath = toPublicPath(pathname);
  if (!publicPath) return null;
  let file;
  try {
    // Resolve symlinks so that a link inside src/ cannot expose files outside it.
    const filePath = await realpath(publicPath);
    if (filePath !== join(root, 'index.html') && !filePath.startsWith(sourceRoot)) return null;
    file = await open(filePath);
    if ((await file.stat()).isFile()) return { file, type: types[extname(filePath)] };
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR', 'EISDIR', 'ENAMETOOLONG'].includes(error.code)) throw error;
  }
  await file?.close();
  return null;
}

function sendError(response, status, message, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  response.end(`${status} ${message}\n`);
}

async function handle(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return sendError(response, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
  }
  const pathname = parsePathname(request.url);
  if (pathname === null) return sendError(response, 400, 'Bad Request');

  const found = await openPublicFile(pathname);
  if (!found) return sendError(response, 404, 'Not Found');

  response.writeHead(200, {
    'Content-Type': found.type ?? 'application/octet-stream',
    'Cache-Control': 'no-store'
  });
  await pipeline(found.file.createReadStream(), response);
}

const server = createServer((request, response) => {
  handle(request, response).catch(error => {
    // The browser closing the connection early is not a server problem.
    if (error.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
    console.error(error);
    if (response.headersSent) response.destroy();
    else sendError(response, 500, 'Internal Server Error');
  });
});

server.listen(port, host, () => {
  const shownHost = host === '127.0.0.1' ? 'localhost' : host;
  console.log(`Refund Flow Visualizer: http://${shownHost}:${server.address().port}`);
});
