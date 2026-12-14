export const LIMITS = {
  bodyBytes: 32 * 1024,
  messageChars: 600,
  historyMessages: 10, // five question and answer pairs
  historyItemChars: 4000,
  historyTotalChars: 12000,
};

export class RequestError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const invalid = (message) => new RequestError(400, "invalid_request", message);

/** Reads at most LIMITS.bodyBytes, whatever Content-Length claims. */
export async function readJson(request) {
  const type = request.headers.get("Content-Type") ?? "";
  if (type.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new RequestError(
      415,
      "unsupported_media_type",
      "Content-Type must be application/json.",
    );
  }
  const tooLarge = () =>
    new RequestError(413, "payload_too_large", "The request is too large.");
  if (Number(request.headers.get("Content-Length")) > LIMITS.bodyBytes) {
    throw tooLarge();
  }
  if (!request.body) throw invalid("The request body is empty.");

  const decoder = new TextDecoder();
  const reader = request.body.getReader();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > LIMITS.bodyBytes) {
      await reader.cancel().catch(() => {});
      throw tooLarge();
    }
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();

  try {
    return JSON.parse(text);
  } catch {
    throw invalid("The request body is not valid JSON.");
  }
}

function cleanText(value, maxChars, label) {
  if (typeof value !== "string") throw invalid(`${label} must be a string.`);
  // Drop control characters except tab and line breaks.
  const text = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
  if (!text) throw invalid(`${label} must not be empty.`);
  if (text.length > maxChars) {
    throw invalid(`${label} must be ${maxChars} characters or fewer.`);
  }
  return text;
}

/** Returns { message, history } with history bounded and starting on a user turn. */
export function validateChat(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw invalid("The request body must be a JSON object.");
  }
  const message = cleanText(payload.message, LIMITS.messageChars, "message");

  const raw = payload.history ?? [];
  if (!Array.isArray(raw)) throw invalid("history must be an array.");

  const history = raw.slice(-LIMITS.historyMessages).map((item, i) => {
    if (item?.role !== "user" && item?.role !== "assistant") {
      throw invalid(`history[${i}].role must be "user" or "assistant".`);
    }
    return {
      role: item.role,
      content: cleanText(
        item.content,
        LIMITS.historyItemChars,
        `history[${i}].content`,
      ),
    };
  });

  let total = history.reduce((sum, item) => sum + item.content.length, 0);
  while (
    history.length &&
    (total > LIMITS.historyTotalChars || history[0].role !== "user")
  ) {
    total -= history.shift().content.length;
  }
  return { message, history };
}
