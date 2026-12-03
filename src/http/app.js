import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRouter } from './router.js';
import { DomainError } from '../domain/errors.js';

const publicDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public');
const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'], ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
]);

function sendJson(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  let raw = '';
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new DomainError('Request body is too large', 'PAYLOAD_TOO_LARGE');
  }
  try { return raw.length ? JSON.parse(raw) : {}; }
  catch { throw new DomainError('Request body must contain valid JSON', 'BAD_JSON'); }
}

async function serveStatic(pathname, response) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { throw new DomainError('Malformed URL path', 'VALIDATION'); }
  const relative = decoded.replace(/^\/+/, '') || 'index.html';
  const filePath = path.resolve(publicDirectory, relative);
  if (filePath !== publicDirectory && !filePath.startsWith(`${publicDirectory}${path.sep}`)) {
    throw new DomainError('Path is outside the public directory', 'FORBIDDEN');
  }
  let info;
  try { info = await stat(filePath); }
  catch (error) { if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false; throw error; }
  const resolved = await import('node:fs/promises').then(({ realpath }) => realpath(filePath));
  const realPublic = await import('node:fs/promises').then(({ realpath }) => realpath(publicDirectory));
  if (resolved !== realPublic && !resolved.startsWith(`${realPublic}${path.sep}`)) throw new DomainError('Path is outside the public directory', 'FORBIDDEN');
  if (info.isDirectory()) return serveStatic(`${relative.replace(/\\/g, '/')}/index.html`, response);
  const body = await readFile(resolved);
  response.writeHead(200, { 'content-type': mimeTypes.get(path.extname(resolved).toLowerCase()) ?? 'application/octet-stream' });
  response.end(body);
  return true;
}

export function createApp() {
  const router = createRouter();
  router.add('GET', '/health', () => ({ status: 200, body: { status: 'ok' } }));

  return createServer(async (request, response) => {
    try {
      if (request.method === 'POST' || request.method === 'PUT' || request.method === 'PATCH') {
        request.body = await readJson(request);
      }
      const result = await router.dispatch(request);
      if (result !== null) {
        sendJson(response, result.status ?? 200, result.body ?? {});
        return;
      }
      const pathname = new URL(request.url, 'http://localhost').pathname;
      if (pathname.startsWith('/api/')) {
        sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'API route was not found' } });
        return;
      }
      if (request.method === 'GET' || request.method === 'HEAD') {
        const found = await serveStatic(pathname, response);
        if (found) return;
      }
      sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'Resource was not found' } });
    } catch (error) {
      const status = error.code === 'BAD_JSON' ? 400 : error.code === 'PAYLOAD_TOO_LARGE' ? 413 : error.code === 'FORBIDDEN' ? 403 : 500;
      const code = error instanceof DomainError ? error.code : 'INTERNAL_ERROR';
      const message = error instanceof DomainError ? error.message : 'Internal server error';
      if (!response.headersSent) sendJson(response, status, { error: { code, message } });
      else response.destroy();
    }
  });
}
