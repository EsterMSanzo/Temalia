import fs from 'node:fs';
import { X509Certificate } from 'node:crypto';
import { isIPv4 } from 'node:net';
import { reportServer } from './reportServer.ts';

const [host, certFile, keyFile, ...files] = process.argv.slice(2);
if (!isIPv4(host) || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || !files.length) {
  throw new Error('Uso: npm run compartir -- IP_PRIVADA certificado.pem clave.pem informe.pdf [informe.docx] [informe.xlsx]');
}
const cert = fs.readFileSync(certFile);
const certificate = new X509Certificate(cert);
if (!certificate.checkIP(host) || Date.now() < Date.parse(certificate.validFrom) || Date.now() >= Date.parse(certificate.validTo))
  throw new Error('Necesitas un certificado vigente emitido para la IP indicada.');
const { server, password } = reportServer(cert, fs.readFileSync(keyFile), files);
server.listen(3443, host, () => {
  console.log(`Informes de solo lectura en https://${host}:3443/\nUsuario: lector\nContraseña temporal: ${password}\nPulsa Ctrl+C para dejar de compartir.`);
});
