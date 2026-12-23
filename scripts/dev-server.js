/* ==========================================================================
   NEON ARCADE · servidor de desarrollo con recarga automática
   --------------------------------------------------------------------------
   Node puro, sin dependencias:
     node scripts/dev-server.js            → http://localhost:5173
     PORT=8080 node scripts/dev-server.js  → otro puerto
     NO_OPEN=1 node scripts/dev-server.js  → no abre el navegador

   Sirve la carpeta del proyecto tal cual (como Render) e inyecta un pequeño
   cliente que recarga la página cuando guardas un archivo (HTML, CSS, JS…).
   No modifica los archivos del disco: la inyección solo ocurre en la
   respuesta HTTP.
   ========================================================================== */

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 5173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};

// Cliente de recarga: escucha el stream SSE del servidor y refresca la página.
const LIVE_CLIENT =
  '<script data-dev-reload>\n' +
  '(function () {\n' +
  '  if (!window.EventSource) return;\n' +
  '  var es = new EventSource("/__reload");\n' +
  '  es.onmessage = function (e) { if (e.data === "reload") location.reload(); };\n' +
  '})();\n' +
  '</script>\n';

const clients = new Set();
let pending = null;

function sendReload(why) {
  for (const res of clients) {
    try { res.write('data: reload\n\n'); } catch (e) { /* conexión cerrada */ }
  }
  console.log('  ↻ recarga' + (why ? ' (' + why + ')' : ''));
}

function scheduleReload(filename) {
  const rel = String(filename || '').replace(/\\/g, '/');
  if (!rel) return;
  if (rel.startsWith('.git/') || rel === '.git' || rel.indexOf('/.git/') >= 0) return;
  if (/\.(tmp|swp|log)$/i.test(rel) || rel.indexOf('~') >= 0) return;
  if (/^scripts\/dev-server\.js$/.test(rel)) return;   // editar el propio servidor no recarga
  clearTimeout(pending);
  pending = setTimeout(() => sendReload(rel), 120);
}

/* ------------------------------------------------------------ observador */
try {
  fs.watch(ROOT, { recursive: true }, (evt, filename) => scheduleReload(filename));
} catch (e) {
  // Reserva si fs.watch recursivo no está disponible: observa las carpetas clave
  const dirs = ['', 'css', 'css/games', 'js', 'js/games', 'test', 'scripts'];
  dirs.forEach(d => {
    const abs = path.join(ROOT, d);
    if (!fs.existsSync(abs)) return;
    try {
      fs.watch(abs, (evt, filename) => scheduleReload(d ? d + '/' + filename : filename));
    } catch (e2) { /* nada */ }
  });
}

/* ---------------------------------------------------------------- http */
function safeResolve(urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0]); } catch (e) { return null; }
  if (p.indexOf('\0') >= 0) return null;
  const abs = path.resolve(ROOT, '.' + path.posix.normalize('/' + p));
  if (abs !== ROOT && abs.indexOf(ROOT + path.sep) !== 0) return null;
  return abs;
}

function sendFile(res, file, req) {
  fs.stat(file, (err, st) => {
    if (err) { return notFound(res); }
    if (st.isDirectory()) return sendFile(res, path.join(file, 'index.html'), req);
    if (!st.isFile()) return notFound(res);

    const ext = path.extname(file).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'Content-Length': st.size
    });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  });
}

function sendHtml(res, req) {
  const file = path.join(ROOT, 'index.html');
  fs.readFile(file, 'utf8', (err, html) => {
    if (err) return notFound(res);
    const out = html.indexOf('</body>') >= 0
      ? html.replace('</body>', LIVE_CLIENT + '</body>')
      : html + LIVE_CLIENT;
    const body = Buffer.from(out, 'utf8');
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': body.length
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}

function notFound(res) {
  const body = '404 · no encontrado';
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = req.url || '/';

  // stream de recarga (Server-Sent Events)
  if (url === '/__reload') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(': conectado\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('405 · método no permitido');
    return;
  }

  // la raíz siempre sirve index.html (con el cliente de recarga inyectado)
  const clean = url.split('?')[0];
  if (clean === '/' || clean === '/index.html') return sendHtml(res, req);

  const abs = safeResolve(url);
  if (!abs) { return notFound(res); }

  fs.stat(abs, (err, st) => {
    if (err) return notFound(res);
    if (st.isDirectory()) {
      const idx = path.join(abs, 'index.html');
      if (fs.existsSync(idx)) return sendHtml(res, req);
      return notFound(res);
    }
    sendFile(res, abs, req);
  });
});

// latido para mantener vivos los streams SSE
setInterval(() => {
  for (const res of clients) {
    try { res.write(': ping\n\n'); } catch (e) { /* nada */ }
  }
}, 20000).unref();

/* -------------------------------------------------------------- arranque */
function listen(port, triesLeft) {
  server.once('error', (err) => {
    if (err && err.code === 'EADDRINUSE' && triesLeft > 0) {
      console.log('  puerto ' + port + ' ocupado, probando ' + (port + 1) + '…');
      listen(port + 1, triesLeft - 1);
    } else {
      console.error('No se pudo iniciar el servidor:', err.message);
      process.exit(1);
    }
  });
  server.listen(port, '127.0.0.1', () => {
    const url = 'http://localhost:' + port;
    console.log('');
    console.log('  🕹️  NEON ARCADE · modo desarrollo');
    console.log('  ➜  ' + url);
    console.log('  ↻  recarga automática al guardar (Ctrl+C para salir)');
    console.log('');
    if (!process.env.NO_OPEN && process.platform === 'win32') {
      exec('start "" "' + url + '"');
    }
  });
}

listen(PORT, 10);
