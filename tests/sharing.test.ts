import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import https from 'node:https';
import { once } from 'node:events';
import { reportServer } from '../reportServer.ts';

test('HTTPS comparte solo los informes seleccionados y exige acceso de lectura', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'temalia-https-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const gitSSL = 'C:/Program Files/Git/usr/bin/openssl.exe';
  try {
    execFileSync(fs.existsSync(gitSSL) ? gitSSL : 'openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
      '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1',
      '-keyout', 'key.pem', '-out', 'cert.pem'
    ], { cwd: temp, stdio: 'pipe' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return t.skip('Requiere OpenSSL');
    throw error;
  }
  const ca = fs.readFileSync(path.join(temp, 'cert.pem'));
  const key = fs.readFileSync(path.join(temp, 'key.pem'));
  const pdf = path.join(temp, 'privado.pdf');
  fs.writeFileSync(pdf, 'Informe revisado');
  assert.throws(() => reportServer(ca, key, [path.join(temp, 'key.pem')]));
  const { server, password } = reportServer(ca, key, [pdf]);
  fs.writeFileSync(pdf, 'Borrador pendiente');
  server.listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const request = (route: string, method = 'GET', user = 'lector:' + password) =>
    new Promise<[number, string]>((resolve, reject) => {
      const req = https.request({ host: '127.0.0.1', ca, port: address.port, path: route,
        method, auth: user, agent: false }, res => {
        let text = '';
        res.on('data', chunk => { text += chunk; });
        res.on('end', () => resolve([res.statusCode!, text]));
      });
      req.on('error', reject);
      req.end();
    });
  assert.equal((await request('/', 'GET', 'lector:otro'))[0], 401);
  const [status, page] = await request('/');
  assert.equal(status, 200);
  assert.doesNotMatch(page, /privado|xlsx|docx/);
  assert.deepEqual(await request('/informe.pdf'), [200, 'Informe revisado']);
  assert.equal((await request('/api/interviews'))[0], 404);
  assert.equal((await request('/informe.pdf', 'DELETE'))[0], 405);
});
