export const ORIGIN = "https://chanduripranav.github.io";
export const FAKE_KEY = "test-placeholder-key";

export const geminiReply = (text, extra = {}) =>
  Response.json({
    candidates: [
      { content: { role: "model", parts: [{ text }] }, finishReason: "STOP", ...extra },
    ],
  });

export function makeEnv(overrides = {}) {
  return {
    GEMINI_API_KEY: FAKE_KEY,
    GEMINI_MODEL: "gemini-3.5-flash-lite",
    GEMINI_THINKING_LEVEL: "MINIMAL",
    ALLOWED_ORIGINS: ORIGIN,
    CHAT_RATE_LIMITER: { limit: async () => ({ success: true }) },
    USAGE_GUARD: {
      idFromName: (name) => name,
      get: () => ({ fetch: async () => Response.json({ allowed: true }) }),
    },
    ...overrides,
  };
}

export function chatRequest(body, { method = "POST", headers = {}, path = "/api/chat" } = {}) {
  const init = {
    method,
    headers: {
      Origin: ORIGIN,
      "Content-Type": "application/json",
      "CF-Connecting-IP": "203.0.113.7",
      ...headers,
    },
  };
  if (method === "POST") {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
  }
  return new Request(`https://worker.test${path}`, init);
}

/** A fake Gemini that records each call. */
export function fakeGemini(respond = () => geminiReply("Hello")) {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return respond(init);
  };
  return { calls, options: { fetcher } };
}
