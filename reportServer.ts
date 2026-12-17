import https from 'node:https';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';

const formats = {
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pdf': 'application/pdf'
};

// Capture only the explicitly reviewed exports. Never serve a directory or connect to SQLite.
export function reportServer(cert: Buffer, key: Buffer, files: string[]) {
  if (!files.length) throw new Error('Selecciona al menos un informe revisado.');
  const reports = new Map<string, Buffer>();
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (!Object.hasOwn(formats, ext) || reports.has(ext) || !fs.lstatSync(file).isFile())
      throw new Error('Selecciona como máximo un archivo de cada formato (PDF, DOCX y XLSX), sin enlaces.');
    reports.set(ext, fs.readFileSync(file));
  }
  const password = randomBytes(24).toString('base64url');
  const expected = Buffer.from('Basic ' + Buffer.from('lector:' + password).toString('base64'));
  const server = https.createServer({ cert, key, minVersion: 'TLSv1.2' }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    const auth = Buffer.from(req.headers.authorization || '');
    if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Temalia"' }).end();
      return;
    }
    if (req.method !== 'GET') return void res.writeHead(405, { Allow: 'GET' }).end();
    if (req.url === '/') {
      const links = [...reports.keys()].map(ext =>
        `<li><a href="/informe${ext}">Descargar ${ext.slice(1).toUpperCase()}</a></li>`).join('');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        .end(`<!doctype html><html lang="es"><meta name="viewport" content="width=device-width"><title>Informes · Temalia</title><h1>Informes de Temalia</h1><p>Acceso de lectura</p><ul>${links}</ul></html>`);
      return;
    }
    for (const [ext, bytes] of reports) {
      if (req.url !== '/informe' + ext) continue;
      res.writeHead(200, {
        'Content-Type': formats[ext as keyof typeof formats],
        'Content-Disposition': 'attachment; filename="informe' + ext + '"'
      }).end(bytes);
      return;
    }
    res.writeHead(404).end();
  });
  return { server, password };
}
