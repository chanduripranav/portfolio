import { PROMPT_CANARY, buildSystemInstruction } from "./portfolio-context.js";

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
export const DEFAULT_MODEL = "gemini-3.5-flash-lite";
export const MAX_OUTPUT_TOKENS = 1024;
export const TIMEOUT_MS = 20_000;

const SYSTEM_INSTRUCTION = buildSystemInstruction();
const REFUSED_FINISH = new Set([
  "SAFETY",
  "PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
  "RECITATION",
]);

export class GeminiError extends Error {
  constructor(status, code, message, detail) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail; // Safe for logs: upstream status only, never content.
  }
}

const unavailable = (detail) =>
  new GeminiError(
    502,
    "upstream_error",
    "The AI service returned an error. Please try again.",
    detail,
  );

const blocked = () =>
  new GeminiError(
    422,
    "blocked",
    "I can't help with that request. Please ask about Pranava's experience, projects or research.",
  );

export function buildRequest({ message, history }, thinkingLevel) {
  const turn = (role, text) => ({ role, parts: [{ text }] });
  return {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    contents: [
      ...history.map((item) =>
        turn(item.role === "assistant" ? "model" : "user", item.content),
      ),
      turn("user", message),
    ],
    generationConfig: {
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
    },
  };
}

/** Calls Gemini once. Returns { reply, truncated } or throws GeminiError. */
export async function askGemini(chat, env, options = {}) {
  // Wrapped because workerd rejects a detached `fetch` reference.
  const { fetcher = (...args) => fetch(...args), timeoutMs = TIMEOUT_MS } = options;
  const model = env.GEMINI_MODEL || DEFAULT_MODEL;
  let response;
  let data;
  try {
    // The signal also covers reading the body.
    response = await fetcher(
      `${API_BASE}/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // A header, not a query parameter, so the key cannot end up in URLs.
          "x-goog-api-key": env.GEMINI_API_KEY,
        },
        body: JSON.stringify(buildRequest(chat, env.GEMINI_THINKING_LEVEL)),
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
    if (response.ok) data = await response.json();
    else await response.body?.cancel();
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw new GeminiError(
        504,
        "upstream_timeout",
        "The AI service took too long to respond.",
        "timeout",
      );
    }
    throw unavailable(response ? "invalid_json" : "network");
  }

  if (response.status === 429) {
    throw new GeminiError(
      503,
      "quota_exhausted",
      "The AI service has reached its usage limit. Please try again later.",
      "http_429",
    );
  }
  if (!response.ok) throw unavailable(`http_${response.status}`);
  return parseReply(data, env.GEMINI_API_KEY);
}

export function parseReply(data, apiKey) {
  if (data?.promptFeedback?.blockReason) throw blocked();
  const candidate = data?.candidates?.[0];
  if (REFUSED_FINISH.has(candidate?.finishReason)) throw blocked();

  const parts = candidate?.content?.parts;
  const reply = Array.isArray(parts)
    ? parts
        .filter((part) => typeof part?.text === "string" && !part.thought)
        .map((part) => part.text)
        .join("")
        .trim()
    : "";
  if (!reply) throw unavailable(`empty_${candidate?.finishReason ?? "reply"}`);

  // Last line of defence if the model is talked into repeating its prompt.
  if (reply.includes(PROMPT_CANARY) || (apiKey && reply.includes(apiKey))) {
    throw blocked();
  }
  return { reply, truncated: candidate.finishReason === "MAX_TOKENS" };
}
