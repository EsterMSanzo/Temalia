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
import { createRequire } from "module";
const requireFunc = createRequire(process.cwd() + "/");
const pdf = requireFunc("pdf-parse");

import { google } from "googleapis";
import { GoogleGenAI, createPartFromUri } from "@google/genai";
import db, { initDb } from "./db.ts";
import { getQuotesByTheme, getComparativeAnalysis, getRelations, getAllThemes, getInterviewees } from "./analysisController.ts";
import { exportToWord, exportToExcel } from "./exportController.ts";

dotenv.config({ path: [".env.local", ".env"] });

const app = express();
const PORT = 3000;
const UPLOAD_DIR = path.join(process.cwd(), "uploads");

// Google only accepts localhost (not LAN IPs) as redirect, so Google Docs export works on the computer running the app.
const GOOGLE_REDIRECT_URI = process.env.APP_URL ? `${process.env.APP_URL}/auth/google/callback` : `http://localhost:${PORT}/auth/google/callback`;

// Google sign-ins are kept per browser (cookie): each researcher uses the Client ID/Secret from their own Settings
// and exports to their own account.
// ponytail: kept in memory only, so everyone signs in again after the server restarts.
type GoogleSession = { clientId: string; clientSecret: string; tokens?: any };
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
  if (!sid) {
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
  const session: GoogleSession = { clientId, clientSecret };
  googleSessions.set(sid, session);
  const url = googleClient(session).generateAuthUrl({
    access_type: "offline",
    scope: [
      "https://www.googleapis.com/auth/documents",
      "https://www.googleapis.com/auth/drive.file"
    ],
    state: sid,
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
  if (!sid || state !== sid || !session) {
    return res.status(400).send("Sesión no válida. Vuelve a pulsar «Google Doc» en la app.");
  }
  try {
    const { tokens } = await googleClient(session).getToken(code as string);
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
  if (!session?.tokens) {
    return res.status(401).json({ error: "No autenticado con Google" });
  }

  const { interviewId } = req.body;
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

    try {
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
    console.error("Export to Docs failed:", error);
    res.status(500).json({ error: error.message });
  }
});

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + "-" + file.originalname);
  },
});

const upload = multer({ 
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/pdf', 
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 
      'text/plain',
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/x-wav',
      'audio/mp4',
      'audio/aac',
      'audio/ogg',
      'audio/webm',
      'audio/x-m4a',
      'audio/m4a'
    ];
    
    const fileExt = path.extname(file.originalname).toLowerCase();
    const allowedExts = ['.pdf', '.docx', '.txt', '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.webm'];

    if (allowedTypes.includes(file.mimetype) || allowedExts.includes(fileExt)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type (${file.mimetype}). Only PDF, DOCX, TXT, and common audio formats are allowed.`));
    }
  }
});

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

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
          return res;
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

/** Extracts the full text of a document interview (PDF, DOCX or TXT). */
async function extractText(interview: any): Promise<string> {
  if (interview.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return (await mammoth.extractRawText({ path: interview.file_path })).value;
  }
  if (interview.mimetype === "application/pdf") {
    return (await pdf(fs.readFileSync(interview.file_path))).text;
  }
  return fs.readFileSync(interview.file_path, "utf-8");
}

// Browsers report audio types inconsistently, so the extension decides.
// ponytail: Gemini documents WAV, MP3, AIFF, AAC, OGG and FLAC; .m4a/.webm may be refused by the model.
const AUDIO_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.webm': 'audio/webm'
};

/** Strips the real name out of extractedMetadata, applies the other detected metadata and stores the analysis and its quotes. */
function saveAnalysis(interview: any, analysis: any) {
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

    db.prepare(`DELETE FROM quotes WHERE interview_id = ?`).run(interview.id);

    if (Array.isArray(analysis.analisis_tematico)) {
      const insertQuote = db.prepare(`INSERT INTO quotes (interview_id, tema, cita) VALUES (?, ?, ?)`);
      for (const item of analysis.analisis_tematico) {
        if (item.tema && Array.isArray(item.citas_textuales)) {
          for (const cita of item.citas_textuales) {
            insertQuote.run(interview.id, item.tema, cita);
          }
        }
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

/**
 * Retrieves a list of all interviews, ordered by date descending.
 */
app.get("/api/interviews", (req: Request, res: Response) => {
  try {
    const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
    const allInterviews = db.prepare('SELECT * FROM interviews WHERE project_id = ? ORDER BY date DESC').all(projectId);
    const formattedInterviews = allInterviews.map(({ real_name, ...i }: any) => ({
      ...i,
      originalName: i.original_name,
      filePath: i.file_path,
      textPreview: i.text_preview,
      createdAt: i.created_at,
      isAudio: !!i.is_audio,
      analysis: i.analysis ? JSON.parse(i.analysis) : null
    }));
    res.json(formattedInterviews);
  } catch (error: any) {
    console.error("List error:", error);
    res.status(500).json({ error: "Failed to fetch interviews" });
  }
});

/**
 * Upload route for new interviews. 
 * Supports files (PDF, DOCX, TXT, Audio) and handles preliminary text extraction for previews.
 */
app.post("/api/upload", (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: "Multer error: " + err.message });
    } else if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
}, async (req: any, res: Response) => {
  console.log(`Upload request: ${req.file?.originalname} (${req.file?.mimetype})`);
  try {
    if (!req.file) {
      console.log("Upload failed: No file in request");
      return res.status(400).json({ error: "No file uploaded" });
    }

    let textPreview = "";
    const isAudio = req.file.mimetype.startsWith('audio/') || ['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.webm'].includes(path.extname(req.file.originalname).toLowerCase());

    if (!isAudio) {
      console.log("Processing document file...");
      try {
        if (req.file.mimetype === "application/pdf") {
          const dataBuffer = fs.readFileSync(req.file.path);
          const data = await pdf(dataBuffer);
          if (!data || typeof data.text !== 'string') {
            throw new Error('Could not extract text from PDF');
          }
          textPreview = data.text.substring(0, 500);
        } else if (req.file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
          const result = await mammoth.extractRawText({ path: req.file.path });
          textPreview = result.value.substring(0, 500);
        } else {
          textPreview = fs.readFileSync(req.file.path, "utf-8").substring(0, 500);
        }
      } catch (procErr: any) {
        console.error("File processing error:", procErr);
        textPreview = "[Error al extraer vista previa del texto]";
      }
    } else {
      console.log("Audio file detected.");
      textPreview = "[Archivo de audio detectado. Se transcribirá mediante Gemini]";
    }

    const projectId = (req.body.project_id || req.headers['x-project-id'] || 'default') as string;
    // Auto-Anonymization System
    const countRow = db.prepare('SELECT COUNT(*) as count FROM interviews WHERE project_id = ?').get(projectId) as { count: number };
    const nextCount = countRow.count + 1;
    const aliasName = `Entrevistado ${nextCount}`;

    const interview = {
      id: req.file.filename,
      name: aliasName,
      source: req.body.source || "Desconocido",
      country: req.body.country || req.body.pais || "Desconocido",
      date: req.body.date || new Date().toISOString(),
      originalName: req.file.originalname,
      filePath: req.file.path,
      mimetype: req.file.mimetype,
      isAudio: isAudio ? 1 : 0,
      textPreview,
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

    console.log("Saving to database...");
    db.prepare(`
      INSERT INTO interviews (id, name, source, country, date, original_name, file_path, mimetype, is_audio, text_preview, status, cargo, medio, linea_editorial, idioma_original, pais, tipo_medio, sexo, project_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      interview.id, 
      interview.name, 
      interview.source, 
      interview.country, 
      interview.date, 
      interview.originalName, 
      interview.filePath, 
      interview.mimetype, 
      interview.isAudio, 
      interview.textPreview, 
      interview.status,
      interview.cargo,
      interview.medio,
      interview.linea_editorial,
      interview.idioma_original,
      interview.pais,
      interview.tipo_medio,
      interview.sexo,
      interview.projectId
    );

    console.log("Upload successful:", interview.id);
    res.json(interview);
  } catch (err: any) {
    console.error("Upload route error:", err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * Serves the original uploaded file associated with an interview.
 * Sends raw bytes or generic text representation if DOCX.
 */
app.get("/api/interviews/:id/file", async (req: Request, res: Response) => {
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: "Interview not found" });
  
  try {
    // If it's a DOCX, Gemini doesn't support it natively, so we serve the extracted text as text/plain
    if (interview.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const result = await mammoth.extractRawText({ path: interview.file_path });
      res.setHeader('Content-Type', 'text/plain');
      res.send(result.value);
    } else {
      const fileBuffer = fs.readFileSync(interview.file_path);
      res.setHeader('Content-Type', interview.mimetype || 'application/octet-stream');
      res.send(fileBuffer);
    }
  } catch (err: any) {
    res.status(500).json({ error: "Error processing file: " + err.message });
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
    console.error("Text extraction error:", err);
    res.status(500).json({ error: "Failed to extract text: " + err.message });
  }
});


/**
 * Updates an interview record with the resulting analysis and extracted metadata.
 */
app.post("/api/interviews/:id/analysis", (req: Request, res: Response) => {
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: "Interview not found" });
  
  const analysis = req.body.analysis;
  if (!analysis || typeof analysis !== 'object') {
    return res.status(400).json({ error: "Missing analysis" });
  }
  res.json(saveAnalysis(interview, analysis));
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
         - Si el texto está en italiano (u otro idioma), TRADUCE TODO EL ANÁLISIS Y LAS CITAS EXCLUSIVAMENTE AL ESPAÑOL.
         - Al extraer citas, ignora y limpia las muletillas propias del lenguaje hablado ("eh", "este", "bueno", "o sea", "ah") manteniendo intacto el significado original y el tono.
         
      2. EXTRACCIÓN TIPO NVIVO (CORE):
         - Extrae las citas literales más relevantes. No te limites a resumir; tu principal valor es identificar los fragmentos exactos (limpios) que demuestran posturas o revelaciones clave.
         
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
            "citas_textuales": ["Cita literal limpia 1", "Cita literal limpia 2"] 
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
          { "text": "Cita destacada limpia y en español", "context": "Contexto de qué se hablaba" }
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

    const ai = new GoogleGenAI({ apiKey: resolveGeminiKey(req) });
    let uploadedFileName: string | undefined;
    let geminiRes: any;
    try {
      let materialPart: any;
      if (isAudio) {
        const mimeType = AUDIO_MIME[path.extname(interview.original_name || interview.file_path).toLowerCase()] || interview.mimetype;
        let file = await ai.files.upload({ file: interview.file_path, config: { mimeType } });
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

    let rawText = geminiRes.text.trim();
    
    // Attempt to extract the JSON object/array bounds from the response.
    // This is extremely robust against trailing comments, markdown backticks, or other non-JSON characters.
    const firstBrace = rawText.indexOf('{');
    const firstBracket = rawText.indexOf('[');
    let startIdx = -1;
    let endIdx = -1;

    if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
      startIdx = firstBrace;
      endIdx = rawText.lastIndexOf('}');
    } else if (firstBracket !== -1) {
      startIdx = firstBracket;
      endIdx = rawText.lastIndexOf(']');
    }

    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      rawText = rawText.substring(startIdx, endIdx + 1);
    } else {
      // Fallback to markdown code block extraction if bounds extraction failed
      const codeBlockMatch = rawText.match(/```(?:json)?\n([\s\S]*?)\n```/);
      if (codeBlockMatch) {
        rawText = codeBlockMatch[1];
      } else {
        rawText = rawText.replace(/^```json\s*/i, "").replace(/\s*```$/i, "").trim();
      }
    }

    let analysis;
    try {
      analysis = JSON.parse(rawText);
    } catch (e: any) {
      console.error("Failed to parse cleaned Gemini JSON response:", e);
      console.error("Cleaned raw text was:", rawText);
      throw new Error(`Invalid JSON structure received from model: ${e.message}`);
    }

    res.json(saveAnalysis(interview, analysis));
  } catch (error: any) {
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

    const ai = new GoogleGenAI({ apiKey: resolveGeminiKey(req) });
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
    const ai = new GoogleGenAI({ apiKey: resolveGeminiKey(req) });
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
      SET name = ?, source = ?, country = ?, date = ?, cargo = ?, medio = ?, linea_editorial = ?
      WHERE id = ?
    `).run(
      name || interview.name,
      source || interview.source,
      country || interview.country,
      date || interview.date,
      cargo !== undefined ? cargo : interview.cargo,
      medio !== undefined ? medio : interview.medio,
      linea_editorial !== undefined ? linea_editorial : interview.linea_editorial,
      req.params.id
    );
    
    res.json({ success: true });
  } catch (err: any) {
    console.error("Metadata update error:", err);
    res.status(500).json({ error: "Failed to update metadata" });
  }
});

app.delete("/api/interviews/:id", (req: Request, res: Response) => {
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: "Interview not found" });

  try {
    // Delete file if exists
    if (interview.file_path && fs.existsSync(interview.file_path)) {
      fs.unlinkSync(interview.file_path);
    }
    
    // Delete from DB (foreign keys will CASCADE delete quotes)
    db.prepare('DELETE FROM interviews WHERE id = ?').run(req.params.id);
    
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
    // Buscar y eliminar entrevistas asociadas al proyecto
    const interviews = db.prepare('SELECT id, file_path FROM interviews WHERE project_id = ?').all(id) as any[];
    for (const interview of interviews) {
      if (interview.file_path && fs.existsSync(interview.file_path)) {
        try {
          fs.unlinkSync(interview.file_path);
        } catch (e) {}
      }
      db.prepare('DELETE FROM interviews WHERE id = ?').run(interview.id);
    }
    // Eliminar el proyecto
    db.prepare('DELETE FROM projects WHERE id = ?').run(id);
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
    const countryCounts: Record<string, number> = { 'España': 0, 'Italia': 0 };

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
      const p = String(i.pais || i.country || '').trim().toLowerCase();
      if (/^(ita|it$)/.test(p)) {
        uniqueCountries.add('Italia');
        countryCounts['Italia'] = (countryCounts['Italia'] || 0) + 1;
      } else if (/^(esp|spa|es$)/.test(p)) {
        uniqueCountries.add('España');
        countryCounts['España'] = (countryCounts['España'] || 0) + 1;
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
      SELECT q.tema, COUNT(*) as count 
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
  initDb();
  
  if (process.env.NODE_ENV !== "production") {
    const httpServer = app.listen(PORT, "0.0.0.0", () => {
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
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Temalia running at http://localhost:${PORT}`);
    });
  }
}

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

startServer().catch((err) => {
  console.error("FAILED TO START SERVER:", err);
});
