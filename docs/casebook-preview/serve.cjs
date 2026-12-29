// Loopback-only preview, independent of the Next.js app and all student APIs.
const http = require('node:http');
const { build } = require('./build.cjs');

const port = Number(process.env.PORT || 4271);
const page = Buffer.from(build(process.env.CASEBOOK_PHOTO_DIR));
const server = http.createServer((request, response) => {
  const route = request.url.split('?')[0];
  if (!['/', '/index.html'].includes(route) || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': page.byteLength,
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': [
      "default-src 'none'",
      "script-src 'unsafe-inline'",
      "style-src 'unsafe-inline'",
      "font-src data:",
      "img-src data: https://images.livemint.com https://st2.indiarailinfo.com",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'"
    ].join('; ')
  });
  response.end(request.method === 'HEAD' ? undefined : page);
});
server.listen(port, '127.0.0.1', () => {
  console.log('Preview at http://127.0.0.1:' + server.address().port + '/#/dashboard');
});
