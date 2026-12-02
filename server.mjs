import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';
import { register } from './lib/registration.js';

const root = new URL('.', import.meta.url);
const port = Number(process.env.PORT || 4174);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

// Mesma abordagem da LP Oberdan: servir somente arquivos públicos explícitos.
const publicFiles = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/obrigado', 'obrigado.html'],
  ['/obrigado/', 'obrigado.html'],
  ['/obrigado.html', 'obrigado.html'],
  ['/styles.css', 'styles.css'],
  ['/app.js', 'app.js'],
]);
for (const file of await readdir(new URL('assets/', root), { withFileTypes: true })) {
  if (file.isFile() && mime[extname(file.name)]) {
    publicFiles.set(`/assets/${file.name}`, `assets/${file.name}`);
  }
}

const sendJson = (res, status, payload) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
};

// Mesma integração usada pela função Vercel em api/inscricao.js.
const handleInscricao = async (req, res) => {
  try {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > 50_000) return sendJson(res, 413, { ok: false, error: 'Payload muito grande.' });
      chunks.push(chunk);
    }
    let data;
    try {
      data = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      return sendJson(res, 400, { ok: false, error: 'JSON inválido.' });
    }
    const result = await register(data);
    sendJson(res, result.status, result.body);
  } catch {
    if (!res.headersSent && !res.destroyed) sendJson(res, 400, { ok: false, error: 'Requisição inválida.' });
  }
};

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.url?.split('?')[0] === '/api/inscricao') {
    if (req.method === 'POST') return handleInscricao(req, res);
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { ok: false, error: 'Método não permitido.' });
  }

  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end('Método não permitido.');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400);
    res.end('Requisição inválida.');
    return;
  }

  const file = publicFiles.get(pathname);
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(req.method === 'HEAD' ? undefined : 'Não encontrado.');
    return;
  }

  try {
    const content = await readFile(new URL(file, root));
    res.writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    res.writeHead(500);
    res.end('Não foi possível carregar a página.');
  }
});

server.listen(port, () => {
  console.log(`LP Rubi rodando em http://localhost:${port}`);
  console.log('POST /api/inscricao → Studio Seller (requer STUDIO_SELLER_API_KEY e STUDIO_SELLER_WEBINAR_ID)');
});
