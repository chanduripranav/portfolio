import { GeminiError, askGemini } from "./gemini.js";
import { RequestError, readJson, validateChat } from "./validation.js";

const CHAT_PATH = "/api/chat";

/** geminiOptions lets tests replace the network call. */
export async function handleRequest(request, env, geminiOptions) {
  const { pathname } = new URL(request.url);
  const origin = request.headers.get("Origin");
  const originAllowed = isAllowedOrigin(origin, env);
  const cors = originAllowed ? corsHeaders(origin) : {};

  try {
    if (pathname !== CHAT_PATH) {
      throw new RequestError(404, "not_found", "Not found.");
    }
    if (!originAllowed) {
      throw new RequestError(403, "origin_not_allowed", "Origin not allowed.");
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...cors, Vary: "Origin" } });
    }
    if (request.method !== "POST") {
      throw new RequestError(405, "method_not_allowed", "Use POST.");
    }

    const client = clientId(request);
    await enforceBurstLimit(client, env);
    const chat = validateChat(await readJson(request));
    if (!env.GEMINI_API_KEY) {
      throw new RequestError(503, "not_configured", "The AI service is not configured.");
    }
    await enforceDailyLimit(client, env);

    const { reply, truncated } = await askGemini(chat, env, geminiOptions);
    return json({ reply, truncated, source: "gemini" }, 200, cors);
  } catch (error) {
    return errorResponse(error, cors);
  }
}

function isAllowedOrigin(origin, env) {
  if (!origin) return false;
  return (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((item) => item.trim())
    .includes(origin);
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Expose-Headers": "Retry-After",
    "Access-Control-Max-Age": "86400",
  };
}

/** IPv6 visitors usually control a whole /64, so they are limited as one client. */
export function clientId(request) {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array(gap).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

// Both limiters fail closed: if a guard is missing or broken, Gemini is not called.
const guardUnavailable = () =>
  new RequestError(503, "guard_unavailable", "The AI service is temporarily unavailable.");

async function enforceBurstLimit(client, env) {
  let success;
  try {
    ({ success } = await env.CHAT_RATE_LIMITER.limit({ key: client }));
  } catch {
    throw guardUnavailable();
  }
  if (!success) {
    throw new RequestError(
      429,
      "rate_limited",
      "Too many messages. Please wait a minute and try again.",
    );
  }
}

async function enforceDailyLimit(client, env) {
  let result;
  try {
    const stub = env.USAGE_GUARD.get(env.USAGE_GUARD.idFromName("daily"));
    const response = await stub.fetch("https://usage-guard/consume", {
      method: "POST",
      body: JSON.stringify({
        client,
        globalLimit: positiveInt(env.DAILY_REQUEST_LIMIT, 300),
        clientLimit: positiveInt(env.DAILY_CLIENT_LIMIT, 40),
      }),
    });
    result = await response.json();
  } catch {
    throw guardUnavailable();
  }
  if (result?.allowed !== true) {
    throw new RequestError(
      429,
      "daily_limit",
      "The AI assistant has reached its daily limit. Please come back tomorrow.",
    );
  }
}

function positiveInt(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

function errorResponse(error, cors) {
  const known = error instanceof RequestError || error instanceof GeminiError;
  const status = known ? error.status : 500;
  const code = known ? error.code : "internal_error";
  const message = known ? error.message : "Something went wrong.";

  // Codes only. Never log messages, request bodies, headers or addresses.
  if (status >= 500) {
    console.error(JSON.stringify({ event: "chat_error", code, detail: error?.detail ?? null }));
  }
  const headers = { ...cors };
  if (code === "rate_limited") headers["Retry-After"] = "60";
  if (status === 405) headers.Allow = "POST, OPTIONS";
  return json({ error: { code, message } }, status, headers);
}

function json(body, status, headers) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      Vary: "Origin",
      ...headers,
    },
  });
}
