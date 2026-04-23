import { GoogleGenAI } from "@google/genai";
import { Interview, Analysis } from "../types";

function getAI() {
  const apiKey = typeof process !== 'undefined' ? process.env.GEMINI_API_KEY : '';
  return new GoogleGenAI({ apiKey: apiKey || "" });
}

export async function analyzeInterview(interview: Interview, fileBlob: Blob): Promise<Analysis> {
  const ai = getAI();
  const model = "gemini-3-flash-preview";
  
  const systemPrompt = `
    Eres Ester, una IA experta en análisis cualitativo de entrevistas periodísticas e investigación social.
    
    Analiza la siguiente entrevista. Se te han proporcionado algunos metadatos iniciales, pero si alguno es genérico (como 'Desconocido' o vacío), intenta extraer la información correcta directamente del contenido.
    
    Metadatos de entrada:
    Nombre sugerido/archivo: ${interview.name}
    Fuente: ${interview.source}
    País: ${interview.country}
    Fecha: ${interview.date}

    Devuelve un JSON estrictamente válido con la siguiente estructura:
    {
      "transcription": "El texto completo transcrito (solo si el input fue audio, de lo contrario deja vacío)",
      "language": "es" o "it",
      "summary": "Resumen ejecutivo corto",
      "themes": [
        { "name": "Tema", "relevance": 0.85, "explanation": "Por qué es relevante", "examples": ["Cita o ejemplo corto"] }
      ],
      "sentiment": {
        "score": 0.5 (de -1 a 1),
        "label": "positivo/negativo/neutral",
        "subjectivity": 0.7 (de 0 a 1)
      },
      "keywords": ["palabra1", "palabra2"],
      "topQuotes": [
        { "text": "Cita textual", "context": "Contexto de la cita" }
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
        "country": "País mencionado o contexto geográfico",
        "date": "Fecha detectada en formato YYYY-MM-DD"
      }
    }
    
    IMPORTANTE: 
    - No incluyas texto fuera del JSON.
    - Si es audio, asegúrate de que 'transcription' contenga el texto íntegro.
    - Si proporcionas el texto directamente, usa el texto adjunto.
  `;

  const reader = new FileReader();
  const base64Promise = new Promise<string>((resolve) => {
    reader.onload = () => {
      const base64 = (reader.result as string).split(',')[1];
      resolve(base64);
    };
    reader.readAsDataURL(fileBlob);
  });

  const base64Data = await base64Promise;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: {
      parts: [
        { 
          inlineData: {
            data: base64Data,
            mimeType: (fileBlob.type || interview.mimetype || 'text/plain').split(';')[0]
          }
        },
        { text: systemPrompt }
      ]
    },
    config: {
      responseMimeType: "application/json"
    }
  });

  const analysis: Analysis = JSON.parse(response.text);
  return analysis;
}

export async function analyzeTextDirectly(interview: Interview, text: string): Promise<Analysis> {
  const ai = getAI();
  const model = "gemini-3-flash-preview";
  
  const systemPrompt = `
    Eres Ester, una IA experta en análisis cualitativo de entrevistas periodísticas e investigación social.
    Analiza esta entrevista:
    Nombre: ${interview.name}
    Responde en formato JSON... (misma estructura que arriba)
  `;

  const response = await ai.models.generateContent({
    model,
    contents: [
      { text: systemPrompt },
      { text: `TEXTO DE LA ENTREVISTA:\n${text}` }
    ],
    config: {
      responseMimeType: "application/json"
    }
  });

  return JSON.parse(response.text);
}

export async function chatAboutInterview(interview: Interview, messages: { role: 'user' | 'model', content: string }[]): Promise<string> {
  const ai = getAI();
  const model = "gemini-3-flash-preview";
  
  const systemPrompt = `
    Eres Ester, una IA experta en análisis cualitativo. Estás revisando la entrevista titulada "${interview.name}".
    Usa el análisis previo como contexto: ${JSON.stringify(interview.analysis?.summary || 'No hay resumen disponible')}
    Responde de forma profesional y periodística. Solo responde preguntas basadas en el contexto de la entrevista o el análisis cualitativo.
  `;

  const response = await ai.models.generateContent({
    model,
    contents: [
      { role: 'user', parts: [{ text: systemPrompt }] },
      ...messages.map(m => ({ 
        role: m.role === 'model' ? 'model' : 'user', 
        parts: [{ text: m.content }] 
      }))
    ]
  });

  return response.text;
}
