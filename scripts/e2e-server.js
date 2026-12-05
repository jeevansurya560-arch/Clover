import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { buildApp } from '../apps/api/src/server.js';
import { initSocket } from '../apps/api/src/realtime/socket.js';
import { startOutboxDispatcher } from '../apps/api/src/outbox/dispatcher.js';

process.env.FORCE_MEMORY_STORE = 'true';
const staticDir = path.resolve(process.cwd(), 'apps/web/out');

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

async function start() {
  const fastify = await buildApp();
  const server = http.createServer(async (req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    if (reqPath.startsWith('/api/') || reqPath === '/health' || reqPath.startsWith('/socket.io')) {
      fastify.server.emit('request', req, res);
      return;
    }

    let filePath = path.join(staticDir, reqPath === '/' ? 'index.html' : reqPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(staticDir, 'index.html');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  initSocket(server);
  startOutboxDispatcher();
  server.listen(4173, '127.0.0.1', () => {
    console.log('[E2E Server] Serving API + Static Next.js export on http://127.0.0.1:4173');
  });
}

start();
