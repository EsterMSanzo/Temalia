import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mammoth from 'mammoth';
import { PDFParse, PasswordException } from 'pdf-parse';

export const uploadDir = path.resolve('uploads');

export function ensureUploads() {
  fs.mkdirSync(uploadDir, { recursive: true });
  const dir = fs.lstatSync(uploadDir);
  if (!dir.isDirectory() || dir.isSymbolicLink()) throw new Error('uploads debe ser una carpeta local sin enlaces.');
}

// Never use a stored absolute path, even if the previous installation still exists.
export function originalPath(filename: string): string {
  if (!filename || /[\\/:]/.test(filename) || filename === '.' || filename === '..') {
    throw new Error('Referencia de archivo no válida.');
  }
  const file = path.join(uploadDir, filename);
  try {
    if (fs.lstatSync(uploadDir).isDirectory() && fs.lstatSync(file).isFile()) return file;
  } catch { /* Missing or inaccessible. Do not expose the path. */ }
  throw new Error('Original no disponible. Restaura la carpeta uploads de la misma copia de seguridad.');
}

export function hasOriginal(filename: string) {
  try { originalPath(filename); return true; } catch { return false; }
}

export async function extractText(interview: { file_path: string; mimetype: string }) {
  const file = originalPath(interview.file_path);
  const ext = path.extname(file).toLowerCase();
  let text: string;
  if (ext === '.pdf' || interview.mimetype === 'application/pdf') {
    const parser = new PDFParse({ data: await fs.promises.readFile(file) });
    try {
      const result = await parser.getText();
      text = result.pages.map(page => page.text).join('\n\n');
    } catch (error) {
      if (error instanceof PasswordException) throw new Error('El PDF está protegido. Sube una copia sin contraseña.');
      throw new Error('No se pudo leer el PDF. Comprueba que sea un documento válido.');
    } finally {
      await parser.destroy();
    }
  } else if (ext === '.docx' || interview.mimetype.includes('wordprocessingml')) {
    text = (await mammoth.extractRawText({ path: file })).value;
  } else {
    text = await fs.promises.readFile(file, 'utf8');
  }
  if (!text.trim()) throw new Error('Documento sin texto extraíble. Si es un escaneo, aplica OCR antes de subirlo.');
  return text;
}

export function fingerprint(filename: string) {
  return createHash('sha256').update(fs.readFileSync(originalPath(filename))).digest('hex');
}
