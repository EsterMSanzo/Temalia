import { countryName, InvalidAnalysis, locateQuote, normalizeSource, promptVersion, quoteTiming, validTimes, validateAnalysis } from './research.ts';
import express from "express";
import type { Request, Response } from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import { exec } from "child_process";
import multer from "multer";
import mammoth from "mammoth";
import dotenv from "dotenv";
import { ensureUploads, fingerprint, extractText, hasOriginal, originalPath, uploadDir } from './originals.ts';

import { google } from "googleapis";
import { GoogleGenAI, createPartFromUri } from "@google/genai";
import db, { initDb, nextAlias } from "./db.ts";
import { attachReviews, getQuotesByTheme, getComparativeAnalysis, getRelations, getAllThemes, getInterviewees } from "./analysisController.ts";
import { exportToWord, exportToExcel } from "./exportController.ts";

dotenv.config({ path: [".env.local", ".env"] });

export const app = express();
app.locals.createGemini = (apiKey: string) => new GoogleGenAI({ apiKey });
const PORT = 3000;
app.use((req, res, next) => {
  const host = req.get('host');
  const origin = req.get('origin');
  if (!host || !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host) ||
      (origin && origin !== 'http://' + host)) {
    return res.sendStatus(403);
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));


// Google only accepts localhost (not LAN IPs) as redirect, so Google Docs export works on the computer running the app.
const GOOGLE_REDIRECT_URI = process.env.APP_URL ? `${process.env.APP_URL}/auth/google/callback` : `http://localhost:${PORT}/auth/google/callback`;

// Google sign-ins are kept per browser (cookie): each researcher uses the Client ID/Secret from their own Settings
// and exports to their own account.
// ponytail: kept in memory only, so everyone signs in again after the server restarts.
type GoogleSession = { state?: string; expires: number; clientId: string; clientSecret: string; tokens?: any };
const googleSessions = new Map<string, GoogleSession>();
const SESSION_COOKIE = "temalia_sid";

function googleClient(session: GoogleSession) {
  return new google.auth.OAuth2(session.clientId, session.clientSecret, GOOGLE_REDIRECT_URI);
}

function getSessionId(req: Request): string | undefined {
  const cookies = req.headers.cookie || "";
  const match = cookies.split(";").map(c => c.trim()).find(c => c.startsWith(SESSION_COOKIE + "="));
  return match ? decodeURIComponent(match.slice(SESSION_COOKIE.length + 1)) : undefined;
}

function ensureSessionId(req: Request, res: Response): string {
  let sid = getSessionId(req);
  if (!sid || !googleSessions.has(sid)) {
    sid = randomUUID();
    res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax`);
  }
  return sid;
}

// Auth Routes
/** The exact redirect URI the researcher must register in Google Cloud (shown in Settings). */
app.get("/api/auth/google/redirect-uri", (req, res) => {
  res.json({ redirectUri: GOOGLE_REDIRECT_URI });
});

/**
 * Generates the Google OAuth2 consent screen URL and returns it to the client.
 */
app.get("/api/auth/google/url", (req, res) => {
  // Credentials typed in Settings win; the server's .env values are the fallback.
  const clientId = req.header("X-Google-Client-Id")?.trim() || process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = req.header("X-Google-Client-Secret")?.trim() || process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return res.status(400).json({ error: "Google no está configurado: escribe tu Client ID y tu Client Secret en Ajustes." });
  }
  const sid = ensureSessionId(req, res);
  for (const [id, value] of googleSessions) {
    if (value.expires < Date.now()) googleSessions.delete(id);
  }
  const session: GoogleSession = { clientId, clientSecret, state: randomUUID(), expires: Date.now() + 600_000 };
  googleSessions.set(sid, session);
  const url = googleClient(session).generateAuthUrl({
    access_type: "offline",
    scope: [
      "https://www.googleapis.com/auth/documents",
      "https://www.googleapis.com/auth/drive.file"
    ],
    state: session.state,
  });
  res.json({ url });
});

/**
 * Callback route for Google OAuth2.
 * Exchanges the auth code for access tokens and sends a postMessage to the opening window.
 */
app.get("/auth/google/callback", async (req, res) => {
  const { code, state } = req.query;
  const sid = getSessionId(req);
  const session = sid ? googleSessions.get(sid) : undefined;
  if (!session?.state || session.expires < Date.now() || state !== session.state || typeof code !== 'string' || !code) {
    return res.status(400).send("Sesión no válida. Vuelve a pulsar «Google Doc» en la app.");
  }
  try {
    delete session.state;
    const { tokens } = await googleClient(session).getToken(code);
    session.expires = Date.now() + 3600_000;
    session.tokens = tokens;
    res.send(`
      <html>
        <body>
          <script>
            window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', service: 'google' }, window.location.origin);
            window.close();
          </script>
          <p>Autenticación exitosa. Esta ventana se cerrará automáticamente.</p>
        </body>
      </html>
    `);
  } catch (error) {
    res.status(500).send("Error en la autenticación");
  }
});

/**
 * Exports the analyzed interview to Google Docs.
 * Requires the user to have authenticated via Google OAuth first.
 */
app.post("/api/export/google-docs", async (req, res) => {
  const sid = getSessionId(req);
  const session = sid ? googleSessions.get(sid) : undefined;
  if (!session?.tokens || session.expires < Date.now()) {
    return res.status(401).json({ error: "No autenticado con Google" });
  }

  try {
    const { interviewId } = req.body || {};
    if (!interviewId || typeof interviewId !== 'string') return res.status(400).json({ error: 'Falta la entrevista.' });
    const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(interviewId);

    if (!interview || !interview.analysis) {
      return res.status(404).json({ error: "Entrevista o análisis no encontrado" });
    }

    const analysis = JSON.parse(interview.analysis);
    const dateFormatted = interview.date && interview.date.split('T')[0].split('-').reverse().join('/');
    // interview.name is the alias ("Entrevistado N"); the real name is never exported.
    const title = `REPORTE DE ANÁLISIS CUALITATIVO`;
    const themes = Array.isArray(analysis.analisis_tematico) ? analysis.analisis_tematico : [];
    const topQuotes = Array.isArray(analysis.topQuotes) ? analysis.topQuotes : [];
    const body = [
      `${title}\n`,
      `Entrevista: ${interview.name}\nMedio: ${interview.medio || interview.source || 'Sin medio'}\nFecha: ${dateFormatted || 'Sin fecha'}\n`,
      `RESUMEN EJECUTIVO\n${analysis.summary || 'Sin resumen'}\n`,
      `TEMAS CLAVE\n${themes.map((t: any) => `- ${t.tema} (${(t.citas_textuales || []).length} citas)`).join('\n') || 'Sin temas'}\n`,
      `CITAS DESTACADAS\n${topQuotes.map((q: any) => `"${q.text}" (${q.context})`).join('\n\n') || 'Sin citas'}\n`,
    ].join('\n');

    // One client per request so two researchers exporting at once never swap accounts.
    const auth = googleClient(session);
    auth.setCredentials(session.tokens);
    const docs = google.docs({ version: "v1", auth });

    // Create new document
    const docResponse = await docs.documents.create({
      requestBody: {
        title: `Análisis Temalia: ${interview.name}`,
      },
    });

    const documentId = docResponse.data.documentId;

    // Insert everything at once, then style the title (index 1 is the start of a new doc's body)
    const requests = [
      {
        insertText: {
          location: { index: 1 },
          text: body,
        },
      },
      {
        updateTextStyle: {
          range: { startIndex: 1, endIndex: 1 + title.length },
          textStyle: { bold: true, fontSize: { magnitude: 18, unit: 'PT' } },
          fields: 'bold,fontSize',
        },
      },
    ];

    await docs.documents.batchUpdate({
      documentId: documentId as string,
      requestBody: { requests },
    });

    res.json({ success: true, documentId, url: `https://docs.google.com/document/d/${documentId}/edit` });
  } catch (error: any) {
    res.status(500).json({ error: 'No se pudo crear el documento. Comprueba los permisos y vuelve a intentarlo.' });
  }
});

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try { ensureUploads(); cb(null, uploadDir); }
    catch (error) { cb(error as Error, ''); }
  },
  filename: (req, file, cb) => {
    cb(null, randomUUID() + path.extname(file.originalname).toLowerCase());
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.pdf', '.docx', '.txt'].includes(ext) || AUDIO_MIME[ext]) cb(null, true);
    else cb(new Error('Formato no admitido. Sube PDF, DOCX, TXT o audio compatible.'));
  }
});

/**
 * Robust wrapper to call Gemini API with retry logic and fallback models.
 * Handles 503 (UNAVAILABLE) and 429 (RESOURCE_EXHAUSTED) errors gracefully.
 */
async function callGeminiWithRetryAndFallback(
  ai: any,
  params: {
    contents: any;
    config?: any;
    defaultModel?: string;
  }
) {
  const models = [
    params.defaultModel || "gemini-3.5-flash",
    "gemini-flash-latest",
    "gemini-3.1-flash-lite"
  ];

  let lastError: any = null;

  for (const model of models) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        console.log(`[Gemini Retry Helper] Attempting generation with model ${model} (attempt ${attempt})...`);
        const res = await ai.models.generateContent({
          model,
          contents: params.contents,
          config: params.config
        });
        if (res && res.text) {
          console.log(`[Gemini Retry Helper] Success using model: ${model}`);
          return { text: res.text, model: res.modelVersion || model };
        }
        throw new Error("Empty response from Gemini model " + model);
      } catch (err: any) {
        lastError = err;
        const errMessage = err?.message || "";
        const errStatus = err?.status || "";
        const errCode = err?.code || 0;
        
        console.error(`[Gemini Retry Helper] Error with model ${model} on attempt ${attempt}:`, errMessage, "Status:", errStatus, "Code:", errCode);

        // Check if it's a 503 (UNAVAILABLE) or 429 (RESOURCE_EXHAUSTED)
        const isTemporary = 
          errMessage.includes("503") || 
          errMessage.includes("UNAVAILABLE") || 
          errMessage.includes("429") || 
          errMessage.includes("RESOURCE_EXHAUSTED") ||
          errStatus === "UNAVAILABLE" ||
          errCode === 503 ||
          errCode === 429;

        if (isTemporary && attempt < 3) {
          const delay = attempt * 1500; // 1.5s, 3s backoff
          console.log(`[Gemini Retry Helper] Temporary error, retrying in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          // If not temporary or we've exhausted attempts for this model, break to try the next model
          break;
        }
      }
    }
  }

  throw lastError || new Error("Failed to call Gemini API after trying multiple models and retrying.");
}

// Browsers report audio types inconsistently, so the extension decides.
// ponytail: Gemini documents WAV, MP3, AIFF, AAC, OGG and FLAC; .m4a/.webm may be refused by the model.
const AUDIO_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.webm': 'audio/webm'
};

/** Strips the real name out of extractedMetadata, applies the other detected metadata and stores the analysis and its quotes. */
function saveAnalysis(interview: any, analysis: any, sourceText: string, model: string | null) {
  validateAnalysis(analysis, !!interview.is_audio);
  analysis.provenance = {
    model, promptVersion: model ? promptVersion : null, savedAt: new Date().toISOString(),
    source: interview.is_audio ? 'transcript' : 'document'
  };
  const timings = analysis.analisis_tematico.map(group => {
    const ranges = group.citas_textuales.map((_, i) => interview.is_audio ? quoteTiming(group, i, model) : null);
    delete group.marcas_segundos;
    return ranges;
  });
  const corpus = normalizeSource(interview.is_audio ? analysis.transcription! : sourceText);
  const meta = analysis.extractedMetadata || {};
  // The real name lives only in real_name: it is never sent to the browser or exported.
  const realName = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : (interview.real_name || null);
  if (analysis.extractedMetadata) delete analysis.extractedMetadata.name;

  let source = interview.source;
  let country = interview.country;
  let date = interview.date;
  let textPreview = interview.text_preview;
  if (meta.source && (source === "Desconocido" || !source)) source = meta.source;
  if (meta.country && (country === "Desconocido" || !country)) country = meta.country;
  if (meta.date && (!date || date.includes(new Date().toISOString().split('T')[0]))) date = meta.date;
  if (typeof analysis.transcription === 'string') textPreview = analysis.transcription.substring(0, 500);

  db.transaction(() => {
    db.prepare(`
      UPDATE interviews
      SET analysis = ?, status = 'analyzed', source = ?, country = ?, date = ?, text_preview = ?, real_name = ?
      WHERE id = ?
    `).run(JSON.stringify(analysis), source, country, date, textPreview, realName, interview.id);

    // Identical citations can retain human decisions only when their source is unchanged.
    const previous = interview.analysis ? JSON.parse(interview.analysis) : null;
    const retain = interview.is_audio ? previous?.transcription === analysis.transcription : !!interview.original_sha256;
    type Decision = { tema: string; cita: string; status: string; date: string | null; audio_range: string | null; review_log: string };
    const decisions = new Map<string, Decision[]>();
    if (retain) {
      const rows = db.prepare(`SELECT tema, cita, review_status AS status, reviewed_at AS date, audio_range, review_log
        FROM quotes WHERE interview_id = ? ORDER BY id`).all(interview.id) as Decision[];
      for (const row of rows) {
        const key = JSON.stringify([row.tema, row.cita]);
        const queue = decisions.get(key) || [];
        queue.push(row);
        decisions.set(key, queue);
      }
    }
    db.prepare('DELETE FROM quotes WHERE interview_id = ?').run(interview.id);

    const insert = db.prepare(`INSERT INTO quotes
      (interview_id, tema, cita, review_key, source_match, review_status, reviewed_at, audio_range, review_log, source_count)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const [g, group] of analysis.analisis_tematico.entries()) {
      for (const [i, quote] of group.citas_textuales.entries()) {
        const prior = decisions.get(JSON.stringify([group.tema, quote]))?.shift();
        const { match, count } = locateQuote(corpus, quote);
        const suggested = match === 'missing' ? null : timings[g][i];
        const existing = prior?.audio_range ? JSON.parse(prior.audio_range) : null;
        const edited = prior && JSON.parse(prior.review_log).some((event: object) => 'timing' in event);
        const timing = edited || (prior?.status === 'confirmed' && existing) ? existing : suggested ?? existing;
        insert.run(interview.id, group.tema, quote, randomUUID(), match,
          prior?.status || 'pending', prior?.date || null, timing ? JSON.stringify(timing) : null, prior?.review_log || '[]', count);
      }
    }
  })();

  return { id: interview.id, status: 'analyzed', analysis };
}



/**
 * Health check endpoint.
 */
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

/**
 * Validates the presence of the Gemini API key.
 */
app.get("/api/test-gemini", async (req, res) => {
  res.json({ hasKey: !!process.env.GEMINI_API_KEY });
});

/** Key typed in Settings (sent per request) wins; the server's .env key is the fallback and never leaves the server. */
function resolveGeminiKey(req: Request): string {
  const clientApiKey = req.header('X-Gemini-API-Key')?.trim();
  const apiKey = clientApiKey || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Falta la API key de Gemini: escríbela en Ajustes.");
  }
  return apiKey;
}

const listFields = `id, name, source, country, date, created_at AS createdAt, status,
  is_audio, mimetype, cargo, medio, linea_editorial, idioma_original, pais, tipo_medio, sexo, file_path, original_sha256`;

function publicInterview(row: any) {
  const { file_path, original_sha256, is_audio, aliasCount, ...fields } = row;
  return { ...fields, isAudio: !!is_audio, missingOriginal: !hasOriginal(file_path), canVerifyOriginal: !!original_sha256, duplicateAlias: aliasCount > 1 };
}

app.get('/api/interviews/:id/analysis', (req, res) => {
  const row = db.prepare('SELECT analysis FROM interviews WHERE id = ? AND project_id = ?')
    .get(req.params.id, req.query.project_id || 'default') as { analysis: string } | undefined;
  if (!row?.analysis) return res.sendStatus(404);
  try {
    const analysis = JSON.parse(row.analysis);
    attachReviews(req.params.id, analysis.analisis_tematico);
    res.json(analysis);
  }
  catch { res.status(422).json({ error: 'Análisis ilegible.' }); }
});

/**
 * Retrieves a list of all interviews, ordered by date descending.
 */
app.get("/api/interviews", (req: Request, res: Response) => {
  try {
    const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
    const rows = db.prepare(`
      SELECT ${listFields}, COUNT(*) OVER (PARTITION BY name) AS aliasCount
      FROM interviews WHERE project_id = ? ORDER BY date DESC
    `).all(projectId);
    res.json(rows.map(publicInterview));
  } catch (error: any) {
    console.error("List error:", error);
    res.status(500).json({ error: "Failed to fetch interviews" });
  }
});

/**
 * Upload route for new interviews. 
 * Supports files (PDF, DOCX, TXT, Audio) and handles preliminary text extraction for previews.
 */
const receiveFile: express.RequestHandler = (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: "Multer error: " + err.message });
    } else if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
};

app.post('/api/interviews/:id/original', receiveFile, async (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'Selecciona el original.' });
  let linked = false;
  try {
    const row = db.prepare(`SELECT file_path, original_sha256, is_audio, mimetype, original_name
      FROM interviews WHERE id = ? AND project_id = ?`).get(req.params.id, req.body.project_id) as
      { file_path: string | null; original_name: string | null; original_sha256?: string; is_audio: number; mimetype: string } | undefined;
    if (!row) return res.status(404).json({ error: 'Entrevista no encontrada.' });
    if (hasOriginal(row.file_path || '')) return res.status(409).json({ error: 'La entrevista ya tiene un original.' });
    const ext = path.extname(file.filename);
    const previous = path.extname(row.file_path || row.original_name || '').toLowerCase();
    if ((previous ? ext !== previous : row.mimetype !== file.mimetype) || !!AUDIO_MIME[ext] !== !!row.is_audio || !file.size)
      return res.status(422).json({ error: 'Elige un archivo del mismo formato que el original.' });
    const hash = fingerprint(file.filename);
    if (row.original_sha256 ? row.original_sha256 !== hash : req.body.confirm !== 'true')
      return res.status(422).json({ error: 'No se ha podido confirmar que sea el mismo original.' });
    if (!row.original_sha256 && !row.is_audio) await extractText({ file_path: file.filename, mimetype: row.mimetype });
    if (!hasOriginal(row.file_path || '')) {
      linked = db.prepare(`UPDATE interviews SET file_path = ?, original_sha256 = ?
        WHERE id = ? AND file_path IS ?`).run(file.filename, hash, req.params.id, row.file_path).changes === 1;
    }
    if (!linked) return res.status(409).json({ error: 'El original ha cambiado. Actualiza la lista.' });
    res.json({ success: true });
  } catch {
    res.status(422).json({ error: 'No se pudo vincular el archivo. Comprueba el formato y el contenido.' });
  } finally {
    if (!linked) fs.rmSync(file.path, { force: true });
  }
});

app.post('/api/upload', receiveFile, async (req: any, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'Falta el archivo.' });
  const ext = path.extname(req.file.filename);
  const isAudio = !!AUDIO_MIME[ext];
  const mimetype = AUDIO_MIME[ext] || (ext === '.pdf' ? 'application/pdf' :
    ext === '.docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'text/plain');
  try {
    if (!isAudio) await extractText({ file_path: req.file.filename, mimetype });
  } catch (error) {
    fs.rmSync(req.file.path, { force: true });
    const message = ext === '.pdf' && error instanceof Error && !('code' in error)
      ? error.message : 'No se pudo extraer texto del documento. Comprueba el formato y el contenido.';
    return res.status(422).json({ error: message });
  }

  let saved;
  try {
    const projectId = (req.body.project_id || req.headers['x-project-id'] || 'default') as string;
    const hash = fingerprint(req.file.filename);
    saved = db.transaction(() => {
      const interview = {
        id: randomUUID(),
        name: nextAlias(projectId),
        source: req.body.source || "Desconocido",
        country: req.body.country || req.body.pais || "Desconocido",
        date: req.body.date || new Date().toISOString(),
        filePath: req.file.filename,
        mimetype,
        isAudio: isAudio ? 1 : 0,
        status: 'pending',
        cargo: req.body.cargo || null,
        medio: req.body.medio || null,
        linea_editorial: req.body.linea_editorial || null,
        idioma_original: req.body.idioma_original || null,
        pais: req.body.pais || req.body.country || null,
        tipo_medio: req.body.tipo_medio || null,
        sexo: req.body.sexo || null,
        projectId
      };

      db.prepare(`
        INSERT INTO interviews (id, name, source, country, date, original_name, file_path, mimetype, is_audio, text_preview, status, cargo, medio, linea_editorial, idioma_original, pais, tipo_medio, sexo, project_id, original_sha256)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        interview.id,
        interview.name,
        interview.source,
        interview.country,
        interview.date,
        null,
        interview.filePath,
        interview.mimetype,
        interview.isAudio,
        null,
        interview.status,
        interview.cargo,
        interview.medio,
        interview.linea_editorial,
        interview.idioma_original,
        interview.pais,
        interview.tipo_medio,
        interview.sexo,
        interview.projectId,
        hash
      );

      return db.prepare(`SELECT ${listFields} FROM interviews WHERE id = ?`).get(interview.id);
    }).immediate();
  } catch {
    fs.rmSync(req.file.path, { force: true });
    return res.status(500).json({ error: 'No se pudo guardar la entrevista. Comprueba el proyecto y el espacio disponible.' });
  }
  res.json(publicInterview(saved));
});

/**
 * Serves the original uploaded file associated with an interview.
 * Sends raw bytes or generic text representation if DOCX.
 */
app.get("/api/interviews/:id/file", async (req: Request, res: Response) => {
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: "Interview not found" });
  
  try {
    if (interview.is_audio) {
      const file = originalPath(interview.file_path);
      res.type(AUDIO_MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
      return res.sendFile(file, { cacheControl: false });
    }
    // If it's a DOCX, Gemini doesn't support it natively, so we serve the extracted text as text/plain
    if (interview.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const result = await mammoth.extractRawText({ path: originalPath(interview.file_path) });
      res.setHeader('Content-Type', 'text/plain');
      res.send(result.value);
    } else {
      const fileBuffer = fs.readFileSync(originalPath(interview.file_path));
      res.setHeader('Content-Disposition', 'attachment');
      res.setHeader('Content-Type', interview.mimetype || 'application/octet-stream');
      res.send(fileBuffer);
    }
  } catch (err: any) {
    res.status(500).json({ error: "No se pudo abrir el original. Comprueba la carpeta uploads." });
  }
});

/**
 * Extracts and serves all text from an interview's file.
 * Used primarily for analysis processing.
 */
app.get("/api/interviews/:id/text", async (req: Request, res: Response) => {
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: "Interview not found" });

  try {
    if (interview.is_audio) {
      const analysis = interview.analysis ? JSON.parse(interview.analysis) : null;
      return res.json({ text: analysis?.transcription || "" });
    }
    res.json({ text: await extractText(interview) });
  } catch (err: any) {
    console.warn("No se pudo leer el original de la entrevista", req.params.id);
    res.status(500).json({ error: "No se pudo extraer el texto del original." });
  }
});


/**
 * Updates an interview record with the resulting analysis and extracted metadata.
 */
app.post("/api/interviews/:id/analysis", async (req: Request, res: Response) => {
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: "Interview not found" });
  
  try {
    const analysis = req.body?.analysis;
    validateAnalysis(analysis, !!interview.is_audio);
    if (interview.original_sha256 && fingerprint(interview.file_path) !== interview.original_sha256)
      return res.status(409).json({ error: 'El archivo ha cambiado. Comprueba el original.' });
    const text = interview.is_audio ? '' : await extractText(interview);
    res.json(saveAnalysis(interview, analysis, text, null));
  } catch (error) {
    res.status(422).json({ error: error instanceof InvalidAnalysis ? error.message : 'No se pudo comprobar el original o guardar el análisis.' });
  }
});

app.get('/api/quotes/:key/context', async (req, res) => {
  const row = db.prepare(`SELECT q.cita, q.review_status, q.audio_range, q.review_log, i.id, i.file_path, i.mimetype,
    i.original_sha256, i.is_audio, i.analysis FROM quotes q JOIN interviews i ON i.id = q.interview_id
    WHERE q.review_key = ?`).get(req.params.key) as any;
  if (!row) return res.sendStatus(404);
  try {
    const available = hasOriginal(row.file_path);
    if (available && row.original_sha256 && fingerprint(row.file_path) !== row.original_sha256)
      return res.status(409).json({ error: 'El archivo ha cambiado desde su registro. Comprueba el original.' });
    const text = row.is_audio ? JSON.parse(row.analysis).transcription : await extractText(row);
    if (!text) throw new Error();
    const history = JSON.parse(row.review_log);
    const savedOccurrence = history.at(-1)?.occurrence;
    const occurrence = Number(req.query.occurrence ?? savedOccurrence ?? 1);
    if (!Number.isSafeInteger(occurrence) || occurrence < 1) return res.sendStatus(400);
    const source = normalizeSource(text);
    let result = locateQuote(source, row.cita, occurrence);
    if (occurrence > Math.max(1, result.count)) {
      if (req.query.occurrence !== undefined) return res.sendStatus(404);
      result = locateQuote(source, row.cita);
    }
    db.prepare('UPDATE quotes SET source_match = ?, source_count = ? WHERE review_key = ?').run(result.match, result.count, req.params.key);
    res.json({ ...result, timing: row.audio_range ? JSON.parse(row.audio_range) : null,
      history, savedOccurrence, status: row.review_status, source: row.is_audio ? 'transcript' : 'document',
      audio: row.is_audio && available ? '/api/interviews/' + row.id + '/file' : null });
  } catch {
    res.status(422).json({ error: 'Fuente no disponible. Revisa la transcripción o vincula el original en Entrevistas.' });
  }
});

function reviewEvent(key: string, occurrence: unknown, change: object) {
  const row = db.prepare(`SELECT source_count, json_extract(review_log, '$[#-1].occurrence') AS previous
    FROM quotes WHERE review_key = ?`).get(key) as { source_count: number; previous?: number } | undefined;
  if (occurrence !== undefined && (typeof occurrence !== 'number' || !Number.isSafeInteger(occurrence) ||
      occurrence < 1 || occurrence > (row?.source_count ?? 0))) return null;
  const position = row && row.source_count > 1 ? occurrence ?? row.previous : undefined;
  return JSON.stringify({ ...change, occurrence: position });
}

app.put('/api/quotes/:key/review', (req, res) => {
  const occurrence = req.body?.occurrence;
  const status = req.body?.status;
  if (!['confirmed', 'flagged', 'pending'].includes(status)) return res.sendStatus(400);
  const at = new Date().toISOString();
  const reviewedAt = status === 'pending' ? null : at;
  const event = reviewEvent(req.params.key, occurrence, { at, status });
  if (!event) return res.sendStatus(400);
  const row = db.prepare(`UPDATE quotes SET review_status = ?, reviewed_at = ?,
    review_log = json_insert(review_log, '$[#]', json(?)) WHERE review_key = ? RETURNING review_log`)
    .get(status, reviewedAt, event, req.params.key) as { review_log: string } | undefined;
  if (!row) return res.sendStatus(404);
  res.json({ status, reviewedAt, history: JSON.parse(row.review_log) });
});

app.put('/api/quotes/:key/timing', (req, res) => {
  const { start, end, duration, clear } = req.body || {};
  if (clear !== true && (!validTimes(start, end) || !Number.isFinite(duration) || end > duration))
    return res.status(422).json({ error: 'Elige un inicio y un fin dentro de la grabación.' });
  const timing = clear === true ? null : { start, end, origin: 'manual' };
  const occurrence = req.body?.occurrence;
  const event = reviewEvent(req.params.key, occurrence, { at: new Date().toISOString(), timing });
  if (!event) return res.sendStatus(400);
  const row = db.prepare(`UPDATE quotes SET audio_range = ?,
    review_log = json_insert(review_log, '$[#]', json(?))
    WHERE review_key = ? AND interview_id IN (SELECT id FROM interviews WHERE is_audio = 1)
    RETURNING review_log`).get(timing ? JSON.stringify(timing) : null, event, req.params.key) as
    { review_log: string } | undefined;
  if (!row) return res.sendStatus(404);
  res.json({ timing, history: JSON.parse(row.review_log) });
});

/**
 * Performs secure server-side Gemini analysis on an interview's extracted text.
 * This ensures API keys are kept safe on the server and prevents "permission denied"
 * issues from restricted client origins on shared builds.
 */
app.post("/api/interviews/:id/analyze", async (req: Request, res: Response) => {
  const interviewId = req.params.id;
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(interviewId);
  if (!interview) return res.status(404).json({ error: "Interview not found" });

  try {
    // 1. Extract text (audio goes to Gemini as a file and is transcribed there)
    const isAudio = !!interview.is_audio;
    if (interview.original_sha256 && fingerprint(interview.file_path) !== interview.original_sha256)
      return res.status(409).json({ error: 'El archivo ha cambiado desde su registro. Comprueba el original.' });
    const textForAnalysis = isAudio ? "" : await extractText(interview);

    // 2. Call Gemini API server-side
    const TEMAS_PERMITIDOS = [
      'Uso de IA en redacciones', 'Automatización', 'Ética', 'Sesgos algorítmicos', 
      'Relación con la audiencia', 'Credibilidad', 'Verificación', 'Desinformación', 
      'Formación profesional', 'Innovación', 'Cultura periodística', 'Diferencias entre países', 
      'Futuro del periodismo', 'Productividad', 'Herramientas tecnológicas', 'Modelos de negocio'
    ];

    const systemPrompt = `
      Eres un Investigador Cualitativo Experto y Analista de Datos usando metodología tipo NVivo.
      Tu tarea principal es extraer sistemáticamente y categorizar citas textuales relevantes de la siguiente entrevista periodística.
      
      REQUERIMIENTOS:
      1. TRADUCCIÓN Y NORMALIZACIÓN:
         - Identifica el idioma original del texto.
         - Redacta en español el resumen, los temas y las interpretaciones.
         - Conserva cada cita en el idioma de la fuente y con sus palabras exactas.

      2. EXTRACCIÓN TIPO NVIVO:
         - Copia fragmentos continuos, sin traducir, corregir ni quitar muletillas. Para audio, usa la transcripción.
         - Evita fragmentos identificativos. Si no existen citas relevantes devuelve analisis_tematico como [].

      3. CLASIFICACIÓN TEMÁTICA:
         - Categoriza cada cita extraída priorizando estrictamente los siguientes temas predefinidos:
           ${TEMAS_PERMITIDOS.join(', ')}.
         - Solo si descubres un patrón clave que no encaja en los temas anteriores, puedes crear un "tema emergente", pero siempre prioriza la lista predefinida.

      4. ANONIMATO (OBLIGATORIO):
         - Nunca escribas el nombre real del entrevistado ni de otras personas privadas en "summary", "analisis_tematico", "topQuotes", "insights", "keywords" ni "transcription". Usa "el entrevistado" o "[nombre]" en su lugar.
         - El nombre real solo puede aparecer en "extractedMetadata.name".
${isAudio ? `
      5. AUDIO:
         - El material es una grabación de audio. Transcríbela completa en su idioma original en el campo "transcription" (respetando la regla de anonimato) y haz el análisis sobre esa transcripción.
         - Por cada tema devuelve marcas_segundos con una entrada por cita en el mismo orden. Usa inicio y fin en segundos desde el comienzo del audio, como números, nunca como minutos. Si no puedes ubicar una cita con confianza usa null en su posición. No inventes tiempos.
` : ''}
      Metadatos de entrada iniciales:
      Título: ${interview.name || 'Desconocido'}
      Fuente: ${interview.source || 'Desconocido'}
      País: ${interview.country || 'Desconocido'}

      Devuelve un JSON estrictamente válido que coincida exactamente con la siguiente estructura:
      {
        "language": "es",
        "originalLanguage": "idioma detectado (ej. italiano, español)",${isAudio ? `
        "transcription": "Transcripción completa del audio",` : ''}
        "summary": "Breve resumen cualitativo del contenido de la entrevista.",
        "analisis_tematico": [
          { 
            "tema": "Tema de la lista o emergente", 
            "citas_textuales": ["Cita literal 1", "Cita literal 2"]${isAudio ? `,
            "marcas_segundos": [{"inicio": 12.5, "fin": 17.8}, null]` : ''}
          }
        ],
        "emergentThemesDetected": ["Tema emergente 1", "Tema emergente 2"],
        "sentiment": {
          "score": 0.5,
          "label": "positivo/negativo/neutral",
          "subjectivity": 0.7
        },
        "keywords": ["palabra1", "palabra2"],
        "topQuotes": [
          { "text": "Cita literal en su idioma original", "context": "Contexto de qué se hablaba" }
        ],
        "insights": [
          "Insight clave 1",
          "Insight clave 2"
        ],
        "stats": {
          "wordCount": 123,
          "complexity": "Alta/Media/Baja"
        },
        "extractedMetadata": {
          "name": "Nombre real detectado del entrevistado",
          "source": "Medio de comunicación detectado",
          "country": "País mencionado o detectado",
          "date": "Fecha detectada en formato YYYY-MM-DD"
        }
      }
      
      IMPORTANTE: No incluyas texto fuera del JSON. Devuelve únicamente el JSON estructural.
    `;

    const ai = app.locals.createGemini(resolveGeminiKey(req));
    let uploadedFileName: string | undefined;
    let geminiRes: any;
    try {
      let materialPart: any;
      if (isAudio) {
        const mimeType = AUDIO_MIME[path.extname(interview.original_name || interview.file_path).toLowerCase()] || interview.mimetype;
        let file = await ai.files.upload({ file: originalPath(interview.file_path), config: { mimeType } });
        uploadedFileName = file.name;
        // Audio is usually ready at once; wait up to ~60 s if Gemini is still processing it.
        for (let i = 0; i < 30 && file.state === 'PROCESSING'; i++) {
          await new Promise(resolve => setTimeout(resolve, 2000));
          file = await ai.files.get({ name: file.name! });
        }
        if (file.state !== 'ACTIVE') {
          throw new Error("Gemini no pudo procesar el archivo de audio.");
        }
        materialPart = createPartFromUri(file.uri!, file.mimeType!);
      } else {
        materialPart = { text: `TEXTO DE LA ENTREVISTA:\n${textForAnalysis}` };
      }

      geminiRes = await callGeminiWithRetryAndFallback(ai, {
        defaultModel: "gemini-3.5-flash",
        contents: [{ text: systemPrompt }, materialPart],
        config: {
          responseMimeType: "application/json",
          temperature: 0
        }
      });
    } finally {
      // Do not leave the recording stored on Google's side.
      if (uploadedFileName) {
        await ai.files.delete({ name: uploadedFileName }).catch((e: any) => console.error("Could not delete uploaded audio:", e?.message));
      }
    }

    if (!geminiRes.text) {
      throw new Error("No response from Gemini");
    }

    let analysis;
    try {
      analysis = JSON.parse(geminiRes.text.trim());
    } catch {
      throw new InvalidAnalysis();
    }
    res.json(saveAnalysis(interview, analysis, textForAnalysis, geminiRes.model));
  } catch (error: any) {
    if (error instanceof InvalidAnalysis) return res.status(422).json({ error: error.message });
    console.error("Server-side Analysis failed:", error);
    res.status(500).json({ error: error.message || "Failed to analyze interview on server" });
  }
});

/**
 * Handles conversational chat context-bound to a specific interview on the server.
 */
app.post("/api/interviews/:id/chat", async (req: Request, res: Response) => {
  const interviewId = req.params.id;
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(interviewId);
  if (!interview) return res.status(404).json({ error: "Interview not found" });

  const { messages } = req.body;
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: "Invalid or missing messages array" });
  }

  try {
    const analysisData = typeof interview.analysis === 'string' 
      ? JSON.parse(interview.analysis) : interview.analysis;
    
    const systemPrompt = `
      Eres Temalia, una IA experta en análisis cualitativo. Estás revisando la entrevista titulada "${interview.name || 'Desconocida'}".
      Usa el análisis previo como contexto: ${JSON.stringify(analysisData?.summary || 'No hay resumen disponible')}
      Responde de forma profesional y periodística. Solo responde preguntas basadas en el contexto de la entrevista o el análisis cualitativo.
    `;

    const ai = app.locals.createGemini(resolveGeminiKey(req));
    const geminiRes = await callGeminiWithRetryAndFallback(ai, {
      defaultModel: "gemini-3.5-flash",
      contents: [
        { role: 'user', parts: [{ text: systemPrompt }] },
        ...messages.map((m: any) => ({ 
          role: m.role, 
          parts: [{ text: m.content }] 
        }))
      ]
    });

    res.json({ text: geminiRes.text || "No response generated." });
  } catch (error: any) {
    console.error("Server-side Chat failed:", error);
    res.status(500).json({ error: error.message || "Failed to chat on server" });
  }
});

/**
 * Translates one quote into Spanish (used by the "Traducir al español" button).
 */
app.post("/api/translate", async (req: Request, res: Response) => {
  const { text } = req.body;
  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: "Missing text" });
  }
  try {
    const ai = app.locals.createGemini(resolveGeminiKey(req));
    const geminiRes = await callGeminiWithRetryAndFallback(ai, {
      contents: [{ text: `Traduce al español el siguiente texto. Devuelve solo la traducción, sin comillas ni comentarios.\n\n${text}` }],
      config: { temperature: 0 }
    });
    res.json({ translatedText: geminiRes.text.trim() });
  } catch (error: any) {
    console.error("Translate failed:", error);
    res.status(500).json({ error: error.message || "No se pudo traducir" });
  }
});

app.put("/api/interviews/:id/metadata",(req: Request, res: Response) => {
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: "Interview not found" });

  const { name, source, country, date, cargo, medio, linea_editorial } = req.body;

  try {
    db.prepare(`
      UPDATE interviews 
      SET name = ?, source = ?, country = ?, pais = ?, date = ?, cargo = ?, medio = ?, linea_editorial = ?
      WHERE id = ?
    `).run(
      typeof name === 'string' && name.trim() ? name.trim() : interview.name,
      source || interview.source,
      country || interview.country,
      country || interview.pais,
      date || interview.date,
      cargo !== undefined ? cargo : interview.cargo,
      medio !== undefined ? medio : interview.medio,
      linea_editorial !== undefined ? linea_editorial : interview.linea_editorial,
      req.params.id
    );
    
    res.json({ success: true });
  } catch (err: any) {
    if (err.message.includes('alias duplicado')) return res.status(409).json({ error: 'El alias ya está en uso en este proyecto.' });
    console.error("Metadata update error:", err);
    res.status(500).json({ error: "Failed to update metadata" });
  }
});

function removeOriginal(filename: string) {
  if (!hasOriginal(filename)) return;
  try { fs.unlinkSync(originalPath(filename)); }
  catch { console.warn('No se pudo borrar un original de uploads. Revisa sus permisos.'); }
}

app.delete("/api/interviews/:id", (req: Request, res: Response) => {
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: "Interview not found" });

  try {
    db.prepare('DELETE FROM interviews WHERE id = ?').run(req.params.id);
    removeOriginal(interview.file_path);
    res.json({ success: true });
  } catch (err: any) {
    console.error("Delete error:", err);
    res.status(500).json({ error: "Failed to delete interview" });
  }
});

// ======================================
// RUTAS DE PROYECTOS (MULTI-PROYECTO)
// ======================================
app.get("/api/projects", (req: Request, res: Response) => {
  try {
    const projects = db.prepare('SELECT * FROM projects ORDER BY created_at DESC').all();
    res.json(projects);
  } catch (error: any) {
    console.error("Error fetching projects:", error);
    res.status(500).json({ error: "Failed to fetch projects" });
  }
});

app.post("/api/projects", (req: Request, res: Response) => {
  const { name, description } = req.body;
  if (!name) {
    return res.status(400).json({ error: "El nombre del proyecto es obligatorio" });
  }
  try {
    const id = "proj_" + Math.random().toString(36).substring(2, 11);
    db.prepare('INSERT INTO projects (id, name, description) VALUES (?, ?, ?)').run(id, name, description || "");
    const newProject = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
    res.json(newProject);
  } catch (error: any) {
    console.error("Error creating project:", error);
    res.status(500).json({ error: "Failed to create project" });
  }
});

app.delete("/api/projects/:id", (req: Request, res: Response) => {
  const { id } = req.params;
  if (id === 'default') {
    return res.status(400).json({ error: "No se puede eliminar el proyecto predeterminado" });
  }
  try {
    const originals = db.transaction(() => {
      const rows = db.prepare('SELECT file_path FROM interviews WHERE project_id = ?').all(id) as { file_path: string }[];
      db.prepare('DELETE FROM interviews WHERE project_id = ?').run(id);
      db.prepare('DELETE FROM projects WHERE id = ?').run(id);
      return rows;
    }).immediate();
    for (const row of originals) removeOriginal(row.file_path);
    res.json({ success: true });
  } catch (error: any) {
    console.error("Error deleting project:", error);
    res.status(500).json({ error: "Failed to delete project" });
  }
});

// ======================================
// FASE 3: RUTAS DE ANÁLISIS Y DASHBOARDS
// ======================================
app.get("/api/analysis/theme/:tema", getQuotesByTheme);
app.get("/api/analysis/themes-all", getAllThemes);
app.get("/api/analysis/interviewees", getInterviewees);
app.get("/api/analysis/compare", getComparativeAnalysis);
app.get("/api/analysis/relations", getRelations);

// ======================================
// FASE 5: EXPORTACIÓN
// ======================================
app.get("/api/export/word", exportToWord);
app.get("/api/export/excel", exportToExcel);


/**
 * Provides basic statistics about the uploaded and analyzed interviews.
 */
app.get("/api/stats", (req, res) => {
  try {
    const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
    const total = (db.prepare('SELECT COUNT(*) as count FROM interviews WHERE project_id = ?').get(projectId) as any).count;
    const analyzed = (db.prepare("SELECT COUNT(*) as count FROM interviews WHERE status = 'analyzed' AND project_id = ?").get(projectId) as any).count;
    
    // Normalizar y contar idiomas según los metadatos de idioma_original o JSON de análisis
    const allInterviews = db.prepare("SELECT idioma_original, pais, country, medio, analysis FROM interviews WHERE project_id = ?").all(projectId) as any[];
    
    let es = 0;
    let it = 0;
    const uniqueCountries = new Set<string>();
    const mediaCounts: Record<string, number> = {};
    const countryCounts: Record<string, number> = Object.create(null);

    allInterviews.forEach((i: any) => {
      // Idioma original
      let lang = String(i.idioma_original || '').toLowerCase();
      if (!lang && i.analysis) {
        try {
          const parsed = JSON.parse(i.analysis);
          lang = String(parsed.originalLanguage || parsed.language || '').toLowerCase();
        } catch (e) {}
      }
      // Match from the start: "inglés", "francés" or "portugués" contain "es" but are not Spanish.
      lang = lang.trim();
      if (/^(es\b|espa|cast|span)/.test(lang)) {
        es++;
      } else if (/^(it\b|ital)/.test(lang)) {
        it++;
      }

      // Países
      const p = countryName(i.pais, i.country);
      if (p) {
        uniqueCountries.add(p);
        countryCounts[p] = (countryCounts[p] || 0) + 1;
      }

      // Medios
      let m = String(i.medio || 'Desconocido').trim();
      if (m.toLowerCase().includes('corriere')) m = 'Corriere della Sera';
      else if (m.toLowerCase().includes('repubblica')) m = 'Repubblica';
      else if (m.toLowerCase().includes('país') || m.toLowerCase().includes('pais')) m = 'El País';
      else if (m.toLowerCase().includes('mundo')) m = 'El Mundo';
      mediaCounts[m] = (mediaCounts[m] || 0) + 1;
    });

    const countries = uniqueCountries.size;

    const men = (db.prepare("SELECT COUNT(*) as count FROM interviews WHERE sexo = 'Hombre' AND project_id = ?").get(projectId) as any).count;
    const women = (db.prepare("SELECT COUNT(*) as count FROM interviews WHERE sexo = 'Mujer' AND project_id = ?").get(projectId) as any).count;

    const topThemes = db.prepare(`
      SELECT q.tema, COUNT(*) as count, COUNT(DISTINCT i.id) AS participants
      FROM quotes q
      JOIN interviews i ON q.interview_id = i.id
      WHERE i.project_id = ?
      GROUP BY q.tema 
      ORDER BY count DESC 
      LIMIT 5
    `).all(projectId) as any[];

    const countryDistribution = Object.entries(countryCounts)
      .map(([name, value]) => ({ name, value }))
      .filter(c => c.value > 0);

    const mediaDistribution = Object.entries(mediaCounts).map(([name, value]) => ({
      name,
      value
    }));

    const stats = {
      total,
      analyzed,
      countries,
      languages: { es, it },
      gender: { men, women },
      topThemes,
      countryDistribution,
      mediaDistribution
    };
    res.json(stats);
  } catch (error: any) {
    console.error("Stats error:", error);
    res.status(500).json({ error: "Failed to fetch stats: " + error.message });
  }
});

// Vite middleware
async function startServer() {
  ensureUploads();
  initDb();
  
  if (process.env.NODE_ENV !== "production" && !process.argv[1]?.endsWith("server.cjs")) {
    const httpServer = app.listen(PORT, "127.0.0.1", () => {
      console.log(`Temalia running at http://localhost:${PORT}`);
    });

    const isHmrDisabled = process.env.DISABLE_HMR === 'true';

    const vite = await createViteServer({
      server: { 
        middlewareMode: true,
        hmr: isHmrDisabled ? false : { server: httpServer } 
      },
      appType: "spa",
    });
    app.use(vite.middlewares);

    // Set by "Iniciar Temalia.bat": open the app once the pages can actually be served.
    if (process.env.TEMALIA_OPEN_BROWSER === "1") {
      exec(`start "" http://localhost:${PORT}`);
    }
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use('/assets', express.static(path.join(distPath, 'assets')));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    
    app.listen(PORT, "127.0.0.1", () => {
      console.log(`Temalia running at http://localhost:${PORT}`);
    });
  }
}

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

if (process.env.NODE_ENV !== "test") startServer().catch((err) => {
  console.error('Temalia no pudo iniciar. Comprueba los permisos, el espacio libre y la copia de seguridad antes de reintentar.', err);
  process.exitCode = 1;
});
