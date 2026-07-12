import express from "express";
import type { Request, Response } from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import multer from "multer";
import mammoth from "mammoth";
import dotenv from "dotenv";
import { createRequire } from "module";
const requireFunc = createRequire(process.cwd() + "/");
const pdf = requireFunc("pdf-parse");

import { google } from "googleapis";
import { GoogleGenAI } from "@google/genai";
import db, { initDb } from "./db.ts";
import { getQuotesByTheme, getComparativeAnalysis, getRelations, getAllThemes, getInterviewees } from "./analysisController.ts";
import { exportToWord, exportToExcel } from "./exportController.ts";

dotenv.config();

const app = express();
const PORT = 3000;
const UPLOAD_DIR = path.join(process.cwd(), "uploads");

// Google OAuth configuration
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.APP_URL ? `${process.env.APP_URL}/auth/google/callback` : "http://localhost:3000/auth/google/callback"
);

// Session storage for tokens (simplified for demo)
let userTokens: any = null;

// Auth Routes
/**
 * Generates the Google OAuth2 consent screen URL and returns it to the client.
 */
app.get("/api/auth/google/url", (req, res) => {
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: [
      "https://www.googleapis.com/auth/documents",
      "https://www.googleapis.com/auth/drive.file"
    ],
  });
  res.json({ url });
});

/**
 * Callback route for Google OAuth2.
 * Exchanges the auth code for access tokens and sends a postMessage to the opening window.
 */
app.get("/auth/google/callback", async (req, res) => {
  const { code } = req.query;
  try {
    const { tokens } = await oauth2Client.getToken(code as string);
    userTokens = tokens;
    res.send(`
      <html>
        <body>
          <script>
            window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', service: 'google' }, '*');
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
  if (!userTokens) {
    return res.status(401).json({ error: "No autenticado con Google" });
  }

  const { interviewId } = req.body;
  const interview: any = db.prepare('SELECT * FROM interviews WHERE id = ?').get(interviewId);
  
  if (!interview || !interview.analysis) {
    return res.status(404).json({ error: "Entrevista o análisis no encontrado" });
  }

    const analysis = JSON.parse(interview.analysis);
    const dateFormatted = interview.date && interview.date.split('T')[0].split('-').reverse().join('/');
    const headerText = `Entrevista: ${interview.name}\nMedio: ${interview.source}\nFecha: ${dateFormatted}\n\n`;

    try {
      oauth2Client.setCredentials(userTokens);
      const docs = google.docs({ version: "v1", auth: oauth2Client });
      
      // Create new document
      const docResponse = await docs.documents.create({
        requestBody: {
          title: `Análisis Ester: ${interview.name}`,
        },
      });

      const documentId = docResponse.data.documentId;

      // Add content to the document
      const requests = [
        {
          insertText: {
            location: { index: 1 },
            text: `REPORTE DE ANÁLISIS CUALITATIVO\n\n`,
          },
        },
        {
          updateTextStyle: {
            range: { startIndex: 1, endIndex: 33 },
            textStyle: { bold: true, fontSize: { magnitude: 18, unit: 'PT' } },
            fields: 'bold,fontSize',
          },
        },
        {
          insertText: {
            location: { index: 33 },
            text: headerText,
          },
        },
        {
          insertText: {
            location: { index: 33 + headerText.length },
            text: `RESUMEN EJECUTIVO\n${analysis.summary}\n\n`,
          },
        },
        {
          insertText: {
            location: { index: 33 + headerText.length + `RESUMEN EJECUTIVO\n${analysis.summary}\n\n`.length },
            text: `TEMAS CLAVE\n${analysis.themes.map((t: any) => `- ${t.name}: ${t.explanation}`).join('\n')}\n\n`,
          },
        },
        {
          insertText: {
            location: { index: 33 + headerText.length + `RESUMEN EJECUTIVO\n${analysis.summary}\n\n`.length + `TEMAS CLAVE\n${analysis.themes.map((t: any) => `- ${t.name}: ${t.explanation}`).join('\n')}\n\n`.length },
            text: `CITAS DESTACADAS\n${analysis.topQuotes.map((q: any) => `"${q.text}" (${q.context})`).join('\n\n')}\n\n`,
          },
        }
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
  res.json({
    hasKey: !!process.env.GEMINI_API_KEY,
    length: process.env.GEMINI_API_KEY?.length || 0,
    prefix: process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.substring(0, 5) : "none"
  });
});

app.get("/api/gemini-key", (req, res) => {
  res.json({ apiKey: process.env.GEMINI_API_KEY || "" });
});

/**
 * Retrieves a list of all interviews, ordered by date descending.
 */
app.get("/api/interviews", (req: Request, res: Response) => {
  try {
    const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
    const allInterviews = db.prepare('SELECT * FROM interviews WHERE project_id = ? ORDER BY date DESC').all(projectId);
    const formattedInterviews = allInterviews.map((i: any) => ({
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
    let textForAnalysis = "";
    if (interview.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const result = await mammoth.extractRawText({ path: interview.file_path });
      textForAnalysis = result.value;
    } else if (interview.mimetype === "application/pdf") {
      const dataBuffer = fs.readFileSync(interview.file_path);
      const data = await pdf(dataBuffer);
      textForAnalysis = data.text;
    } else {
      textForAnalysis = fs.readFileSync(interview.file_path, "utf-8");
    }
    res.json({ text: textForAnalysis });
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
  
  let analysis = req.body.analysis;
  let status = 'analyzed';
  let name = interview.name;
  let source = interview.source;
  let country = interview.country;
  let date = interview.date;
  let textPreview = interview.text_preview;
  
  // Auto-update metadata if better info is found
  if (analysis.extractedMetadata) {
    const meta = analysis.extractedMetadata;
    
    // update if metadata is generic or "Desconocido"
    if (meta.name && (interview.name === "Desconocido" || interview.name === interview.original_name)) {
      name = meta.name;
    }
    if (meta.source && (interview.source === "Desconocido" || !interview.source)) {
      source = meta.source;
    }
    if (meta.country && (interview.country === "Desconocido" || !interview.country)) {
      country = meta.country;
    }
    if (meta.date && (!interview.date || interview.date.includes(new Date().toISOString().split('T')[0]))) {
       date = meta.date;
    }
  }

  if (analysis.transcription) {
    textPreview = analysis.transcription.substring(0, 500);
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE interviews 
      SET analysis = ?, status = ?, name = ?, source = ?, country = ?, date = ?, text_preview = ?
      WHERE id = ?
    `).run(JSON.stringify(analysis), status, name, source, country, date, textPreview, req.params.id);

    // Clear old quotes for this interview
    db.prepare(`DELETE FROM quotes WHERE interview_id = ?`).run(req.params.id);

    // Insert new quotes
    if (analysis.analisis_tematico && Array.isArray(analysis.analisis_tematico)) {
      const insertQuote = db.prepare(`INSERT INTO quotes (interview_id, tema, cita) VALUES (?, ?, ?)`);
      for (const item of analysis.analisis_tematico) {
        if (item.tema && Array.isArray(item.citas_textuales)) {
          for (const cita of item.citas_textuales) {
            insertQuote.run(req.params.id, item.tema, cita);
          }
        }
      }
    }
  })();
  
  res.json({ id: req.params.id, status, analysis });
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
    // 1. Extract text
    let textForAnalysis = "";
    if (interview.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const result = await mammoth.extractRawText({ path: interview.file_path });
      textForAnalysis = result.value;
    } else if (interview.mimetype === "application/pdf") {
      const dataBuffer = fs.readFileSync(interview.file_path);
      const data = await pdf(dataBuffer);
      textForAnalysis = data.text;
    } else {
      textForAnalysis = fs.readFileSync(interview.file_path, "utf-8");
    }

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

      Metadatos de entrada iniciales:
      Título: ${interview.name || 'Desconocido'}
      Fuente: ${interview.source || 'Desconocido'}
      País: ${interview.country || 'Desconocido'}

      Devuelve un JSON estrictamente válido que coincida exactamente con la siguiente estructura:
      {
        "language": "es",
        "originalLanguage": "idioma detectado (ej. italiano, español)",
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

    const clientApiKey = req.header('X-Gemini-API-Key');
    const apiKey = (clientApiKey && clientApiKey.trim() !== '') ? clientApiKey.trim() : process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === '') {
      throw new Error("No Gemini API key configured on server or provided in client settings.");
    }

    const ai = new GoogleGenAI({ apiKey });
    const geminiRes = await callGeminiWithRetryAndFallback(ai, {
      defaultModel: "gemini-3.5-flash",
      contents: [
        { text: systemPrompt },
        { text: `TEXTO DE LA ENTREVISTA:\n${textForAnalysis}` }
      ],
      config: {
        responseMimeType: "application/json",
        temperature: 0
      }
    });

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

    // Save/Insert into Database using transaction
    let status = 'analyzed';
    let name = interview.name;
    let source = interview.source;
    let country = interview.country;
    let date = interview.date;
    let textPreview = interview.text_preview;

    if (analysis.extractedMetadata) {
      const meta = analysis.extractedMetadata;
      if (meta.name && (interview.name === "Desconocido" || interview.name === interview.original_name)) {
        name = meta.name;
      }
      if (meta.source && (interview.source === "Desconocido" || !interview.source)) {
        source = meta.source;
      }
      if (meta.country && (interview.country === "Desconocido" || !interview.country)) {
        country = meta.country;
      }
      if (meta.date && (!interview.date || interview.date.includes(new Date().toISOString().split('T')[0]))) {
        date = meta.date;
      }
    }

    if (analysis.transcription) {
      textPreview = analysis.transcription.substring(0, 500);
    }

    db.transaction(() => {
      db.prepare(`
        UPDATE interviews 
        SET analysis = ?, status = ?, name = ?, source = ?, country = ?, date = ?, text_preview = ?
        WHERE id = ?
      `).run(JSON.stringify(analysis), status, name, source, country, date, textPreview, interviewId);

      // Clear old quotes for this interview
      db.prepare(`DELETE FROM quotes WHERE interview_id = ?`).run(interviewId);

      // Insert new quotes
      if (analysis.analisis_tematico && Array.isArray(analysis.analisis_tematico)) {
        const insertQuote = db.prepare(`INSERT INTO quotes (interview_id, tema, cita) VALUES (?, ?, ?)`);
        for (const item of analysis.analisis_tematico) {
          if (item.tema && Array.isArray(item.citas_textuales)) {
            for (const cita of item.citas_textuales) {
              insertQuote.run(interviewId, item.tema, cita);
            }
          }
        }
      }
    })();

    res.json({ id: interviewId, status, analysis });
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
      Eres Ester, una IA experta en análisis cualitativo. Estás revisando la entrevista titulada "${interview.name || 'Desconocida'}".
      Usa el análisis previo como contexto: ${JSON.stringify(analysisData?.summary || 'No hay resumen disponible')}
      Responde de forma profesional y periodística. Solo responde preguntas basadas en el contexto de la entrevista o el análisis cualitativo.
    `;

    const clientApiKey = req.header('X-Gemini-API-Key');
    const apiKey = (clientApiKey && clientApiKey.trim() !== '') ? clientApiKey.trim() : process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === '') {
      throw new Error("No Gemini API key configured on server or provided in client settings.");
    }

    const ai = new GoogleGenAI({ apiKey });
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

app.put("/api/interviews/:id/metadata", (req: Request, res: Response) => {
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
      if (lang.includes('es') || lang.includes('cast') || lang.includes('span')) {
        es++;
      } else if (lang.includes('it') || lang.includes('ital')) {
        it++;
      }

      // Países
      const p = String(i.pais || i.country || '').trim().toLowerCase();
      if (p.includes('ita') || p.includes('it')) {
        uniqueCountries.add('Italia');
        countryCounts['Italia'] = (countryCounts['Italia'] || 0) + 1;
      } else if (p.includes('esp') || p.includes('spa') || p.includes('es') || p.includes('país') || p.includes('pais')) {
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

    const countries = uniqueCountries.size > 0 ? uniqueCountries.size : 2;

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
      console.log(`Ester App running at http://localhost:${PORT}`);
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
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Ester App running at http://localhost:${PORT}`);
    });
  }
}

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

startServer().catch((err) => {
  console.error("FAILED TO START SERVER:", err);
});
