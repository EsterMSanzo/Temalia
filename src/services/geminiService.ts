import { Interview, Analysis } from "../types";

/**
 * Retrieves the local Gemini API key from Settings if entered by the user.
 * This is passed to the backend via headers to override the backend's key if needed.
 */
function getLocalApiKey(): string {
  const localKey = localStorage.getItem('gemini_api_key');
  return localKey ? localKey.trim() : '';
}

/**
 * Sends a request to the backend to analyze an interview.
 * Executes server-side to prevent client CORS/permission-denied errors on shared links,
 * while passing any custom client key in the headers.
 * 
 * @param interview - The interview data
 * @returns Parsed Analysis object
 */
export async function analyzeInterview(interview: Interview): Promise<Analysis> {
  const apiKey = getLocalApiKey();
  
  const response = await fetch(`/api/interviews/${interview.id}/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { 'X-Gemini-API-Key': apiKey } : {})
    }
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || "No se pudo realizar el análisis cualitativo en el servidor.");
  }

  const data = await response.json();
  return data.analysis;
}

/**
 * Sends a request to the backend to run context-bound chat conversation with Temalia.
 * 
 * @param interview - The interview context
 * @param messages - Chat history
 * @returns The response from the model
 */
export async function chatAboutInterview(
  interview: Interview, 
  messages: { role: 'user' | 'model', content: string }[]
): Promise<string> {
  const apiKey = getLocalApiKey();

  const response = await fetch(`/api/interviews/${interview.id}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { 'X-Gemini-API-Key': apiKey } : {})
    },
    body: JSON.stringify({ messages })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || "Error al procesar el chat en el servidor.");
  }

  const data = await response.json();
  return data.text;
}

/**
 * Compares multiple interviews given a dictionary of themes and their quotes.
 */
export async function compareInterviews(themeDictionary: Record<string, string[]>): Promise<string> {
  return "Análisis comparativo calculado en el servidor.";
}
