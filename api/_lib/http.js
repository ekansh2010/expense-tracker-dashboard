// Shared request handling for the AI endpoints: JSON parsing, a best-effort rate limit and error responses.
import { AIError } from "./gemini.js";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 30;
const hits = new Map(); // ip -> timestamps (per function instance; good enough to stop casual abuse)

function rateLimited(request) {
  const ip = (request.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_PER_WINDOW;
}

export function handle(fn) {
  return async function POST(request) {
    if (rateLimited(request)) {
      return Response.json({ error: "Too many AI requests. Please wait a few minutes." }, { status: 429 });
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Send a JSON body." }, { status: 400 });
    }
    try {
      return Response.json(await fn(body));
    } catch (e) {
      const status = e instanceof AIError || e instanceof BadRequest ? e.status : 500;
      if (status === 500) console.error(e);
      return Response.json({ error: status === 500 ? "Something went wrong on our side." : e.message }, { status });
    }
  };
}

export class BadRequest extends Error {
  status = 400;
}
