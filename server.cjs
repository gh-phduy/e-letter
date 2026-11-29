const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, 'public');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.ics': 'text/calendar; charset=utf-8',
};

function serveFile(req, res, file) {
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404).end();
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const headers = {
      'Content-Type': types[ext] || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      ...(ext === '.html' || ext === '.css' || ext === '.js' || ext === '.json'
        ? { 'Cache-Control': 'no-cache' }
        : {}),
    };
    if (req.method === 'HEAD') {
      res.writeHead(200, { ...headers, 'Content-Length': stat.size }).end();
      return;
    }
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (match) {
      const start = Number(match[1]);
      const end = match[2]
        ? Math.min(Number(match[2]), stat.size - 1)
        : stat.size - 1;
      if (start > end || start >= stat.size) {
        res
          .writeHead(416, { 'Content-Range': `bytes */${stat.size}` })
          .end();
        return;
      }
      res.writeHead(206, {
        ...headers,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Content-Length': end - start + 1,
      });
      fs.createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { ...headers, 'Content-Length': stat.size });
      fs.createReadStream(file).pipe(res);
    }
  });
}

http
  .createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(
        new URL(req.url, 'http://localhost').pathname,
      );
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (pathname === '/') {
      res.writeHead(302, { Location: '/tao-thu/' }).end();
      return;
    }
    if (pathname === '/tao-thu' || pathname === '/admin' || pathname === '/admin/') {
      res.writeHead(301, { Location: '/tao-thu/' }).end();
      return;
    }
    if (pathname === '/thu-demo') {
      res.writeHead(301, { Location: '/thu-demo/' }).end();
      return;
    }
    const file = path.resolve(
      root,
      '.' + pathname,
      ...(pathname.endsWith('/') ? ['index.html'] : []),
    );
    if (!file.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    fs.stat(file, (err, stat) => {
      if (!err && stat.isFile()) {
        serveFile(req, res, file);
        return;
      }
      // Dynamic /[slug] route -> serve the invitation app (mirrors Cloudflare Pages _redirects)
      const trimmed = pathname.replace(/^\/+|\/+$/g, '');
      if (trimmed && !trimmed.includes('/') && !path.extname(trimmed)) {
        serveFile(req, res, path.join(root, 'thu-demo', 'index.html'));
        return;
      }
      res.writeHead(404).end();
    });
  })
  .listen(Number(process.env.PORT) || 4178, '127.0.0.1', () => {
    const port = process.env.PORT || 4178;
    console.log('Generator: http://localhost:' + port + '/tao-thu/');
    console.log('Demo:      http://localhost:' + port + '/thu-demo/');
  });
