import express, { Request, Response } from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import multer from "multer";
import mammoth from "mammoth";
import dotenv from "dotenv";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const pdf = require("pdf-parse");

import { google } from "googleapis";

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
let interviews: any[] = [];

// Auth Routes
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

app.post("/api/export/google-docs", async (req, res) => {
  if (!userTokens) {
    return res.status(401).json({ error: "No autenticado con Google" });
  }

  const { interviewId } = req.body;
  const interview = interviews.find(i => i.id === interviewId);
  if (!interview || !interview.analysis) {
    return res.status(404).json({ error: "Entrevista o análisis no encontrado" });
  }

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
    const analysis = interview.analysis;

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
          text: `Entrevista: ${interview.name}\nMedio: ${interview.source}\nFecha: ${new Date(interview.date).toLocaleDateString()}\n\n`,
        },
      },
      {
        insertText: {
          location: { index: 33 + `Entrevista: ${interview.name}\nMedio: ${interview.source}\nFecha: ${new Date(interview.date).toLocaleDateString()}\n\n`.length },
          text: `RESUMEN EJECUTIVO\n${analysis.summary}\n\n`,
        },
      },
      {
        insertText: {
          location: { index: 33 + `Entrevista: ${interview.name}\nMedio: ${interview.source}\nFecha: ${new Date(interview.date).toLocaleDateString()}\n\n`.length + `RESUMEN EJECUTIVO\n${analysis.summary}\n\n`.length },
          text: `TEMAS CLAVE\n${analysis.themes.map((t: any) => `- ${t.name}: ${t.explanation}`).join('\n')}\n\n`,
        },
      },
      {
        insertText: {
          location: { index: 33 + `Entrevista: ${interview.name}\nMedio: ${interview.source}\nFecha: ${new Date(interview.date).toLocaleDateString()}\n\n`.length + `RESUMEN EJECUTIVO\n${analysis.summary}\n\n`.length + `TEMAS CLAVE\n${analysis.themes.map((t: any) => `- ${t.name}: ${t.explanation}`).join('\n')}\n\n`.length },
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
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/pdf', 
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 
      'text/plain',
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/x-wav'
    ];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PDF, DOCX, TXT, MP3 and WAV are allowed.'));
    }
  }
});

app.use(express.json());

// Routes
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

app.get("/api/interviews", (req: Request, res: Response) => {
  res.json(interviews);
});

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
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    let textPreview = "";
    const isAudio = req.file.mimetype.startsWith('audio/');

    if (!isAudio) {
      if (req.file.mimetype === "application/pdf") {
        const dataBuffer = fs.readFileSync(req.file.path);
        const data = await pdf(dataBuffer);
        textPreview = data.text.substring(0, 500);
      } else if (req.file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
        const result = await mammoth.extractRawText({ path: req.file.path });
        textPreview = result.value.substring(0, 500);
      } else {
        textPreview = fs.readFileSync(req.file.path, "utf-8").substring(0, 500);
      }
    } else {
      textPreview = "[Archivo de audio detectado. Se transcribirá mediante Gemini]";
    }

    const interview = {
      id: req.file.filename,
      name: req.body.name || req.file.originalname,
      source: req.body.source || "Desconocido",
      country: req.body.country || "Desconocido",
      date: req.body.date || new Date().toISOString(),
      originalName: req.file.originalname,
      filePath: req.file.path,
      mimetype: req.file.mimetype,
      isAudio,
      textPreview,
      createdAt: new Date().toISOString(),
      status: 'pending'
    };

    interviews.push(interview);
    res.json(interview);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/interviews/:id/file", async (req: Request, res: Response) => {
  const interview = interviews.find(i => i.id === req.params.id);
  if (!interview) return res.status(404).json({ error: "Interview not found" });
  
  try {
    // If it's a DOCX, Gemini doesn't support it natively, so we serve the extracted text as text/plain
    if (interview.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const result = await mammoth.extractRawText({ path: interview.filePath });
      res.setHeader('Content-Type', 'text/plain');
      res.send(result.value);
    } else {
      const fileBuffer = fs.readFileSync(interview.filePath);
      res.setHeader('Content-Type', interview.mimetype || 'application/octet-stream');
      res.send(fileBuffer);
    }
  } catch (err: any) {
    res.status(500).json({ error: "Error processing file: " + err.message });
  }
});

app.post("/api/interviews/:id/analysis", (req: Request, res: Response) => {
  const interview = interviews.find(i => i.id === req.params.id);
  if (!interview) return res.status(404).json({ error: "Interview not found" });
  
  const analysis = req.body.analysis;
  interview.analysis = analysis;
  interview.status = 'analyzed';
  
  // Auto-update metadata if better info is found
  if (analysis.extractedMetadata) {
    const meta = analysis.extractedMetadata;
    
    // update if metadata is generic or "Desconocido"
    if (meta.name && (interview.name === "Desconocido" || interview.name === interview.originalName)) {
      interview.name = meta.name;
    }
    if (meta.source && (interview.source === "Desconocido" || !interview.source)) {
      interview.source = meta.source;
    }
    if (meta.country && (interview.country === "Desconocido" || !interview.country)) {
      interview.country = meta.country;
    }
    if (meta.date && (!interview.date || interview.date.includes(new Date().toISOString().split('T')[0]))) {
       interview.date = meta.date;
    }
  }

  if (analysis.transcription) {
    interview.textPreview = analysis.transcription.substring(0, 500);
  }
  
  res.json(interview);
});

app.get("/api/stats", (req, res) => {
  const stats = {
    total: interviews.length,
    analyzed: interviews.filter(i => i.status === 'analyzed').length,
    countries: [...new Set(interviews.map(i => i.country))].length,
    languages: {
      es: interviews.filter(i => i.analysis?.language === 'es').length,
      it: interviews.filter(i => i.analysis?.language === 'it').length,
    }
  };
  res.json(stats);
});

// Vite middleware
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Ester App running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("FAILED TO START SERVER:", err);
});
