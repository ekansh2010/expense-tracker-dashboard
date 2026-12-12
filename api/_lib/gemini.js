// Minimal Gemini REST client (no SDK): structured JSON generation and embeddings.
// Runs only on the server (Vercel Functions, or the Vite dev middleware), so the key never reaches the browser.

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
export const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";



export class AIError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

function apiKey() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AIError("GEMINI_API_KEY is not set on the server.", 500);
  return key;
}

async function call(model, method, body, timeoutMs = 45000) {
  const res = await fetch(`${BASE}/${model}:${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  }).catch((e) => {
    throw new AIError(e.name === "TimeoutError" ? "The AI model took too long to answer." : "Could not reach the AI model.");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Gemini error ${res.status}`;
    throw new AIError(res.status === 429 ? "The AI quota is used up for now. Try again in a minute." : msg, res.status === 429 ? 429 : 502);
  }
  return data;
}

/**
 * Generate JSON that follows `schema` (an OpenAPI-style subset, as the Gemini API expects).
 * `parts` can mix text and files: { text } or { inlineData: { mimeType, data(base64) } }.
 */
export async function generateJSON({ system, parts, schema, temperature = 0.2 }) {
  const data = await call(MODEL, "generateContent", {
    systemInstruction: system ? { parts: [{ text: system }] } : undefined,
    contents: [{ role: "user", parts }],
    generationConfig: { temperature, responseMimeType: "application/json", responseSchema: schema },
  });
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  try {
    return JSON.parse(text);
  } catch {
    const reason = data?.candidates?.[0]?.finishReason;
    throw new AIError(reason === "SAFETY" ? "The AI declined to process this input." : "The AI returned an unreadable answer. Try again.");
  }
}

