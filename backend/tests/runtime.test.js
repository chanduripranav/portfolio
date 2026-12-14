// Runs the real Worker, rate limiter and Durable Object in workerd, configured
// from wrangler.jsonc. Only the outbound call to Gemini is replaced.
import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, mock, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import { FAKE_KEY, ORIGIN, geminiReply } from "./helpers.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const realFetch = globalThis.fetch;
let server;
let geminiCalls;

const options = (vars = {}) => ({
  root,
  // `secrets` wins over a developer's .dev.vars; `vars` does not.
  workers: [{ configPath: "./wrangler.jsonc", vars, secrets: { GEMINI_API_KEY: FAKE_KEY, ALLOWED_ORIGINS: ORIGIN } }],
});

before(async () => {
  server = createTestHarness(options());
  await server.listen();
});
after(() => server.close());

beforeEach(async () => {
  geminiCalls = [];
  // The harness sends the Worker's outbound requests through this process.
  mock.method(globalThis, "fetch", async (input, init) => {
    const request = new Request(input, init);
    if (new URL(request.url).hostname !== "generativelanguage.googleapis.com") {
      return realFetch(input, init);
    }
    geminiCalls.push(request.headers.get("x-goog-api-key"));
    return geminiReply("Mock reply");
  });
});
afterEach(() => mock.restoreAll());

async function send(ip) {
  const response = await server.fetch("/api/chat", {
    method: "POST",
    headers: { Origin: ORIGIN, "Content-Type": "application/json", "CF-Connecting-IP": ip },
    body: JSON.stringify({ message: "Hi" }),
  });
  return { status: response.status, data: await response.json() };
}

test("serves a chat reply with the configured limits", async () => {
  const { status, data } = await send("203.0.113.1");
  assert.equal(status, 200, JSON.stringify(data));
  assert.equal(data.reply, "Mock reply");
  assert.deepEqual(geminiCalls, [FAKE_KEY]);
});

test("burst limiter blocks one client without affecting others", async () => {
  const codes = [];
  for (let i = 0; i < 10; i += 1) {
    codes.push((await send("203.0.113.2")).data.error?.code ?? "ok");
  }
  // Counting is approximate by design, so check the shape rather than the exact cut.
  assert.equal(codes[0], "ok");
  assert.equal(codes.at(-1), "rate_limited");
  assert.equal((await send("203.0.113.3")).status, 200);
});

test("per-client daily cap leaves other clients working", async () => {
  await server.update(options({ DAILY_CLIENT_LIMIT: "2" }));
  assert.equal((await send("203.0.113.4")).status, 200);
  assert.equal((await send("203.0.113.4")).status, 200);
  assert.equal((await send("203.0.113.4")).data.error.code, "daily_limit");
  assert.equal((await send("203.0.113.5")).status, 200);
});

test("global daily cap holds under simultaneous requests", async () => {
  await server.reset();
  await server.update(options({ DAILY_REQUEST_LIMIT: "5" }));
  const results = await Promise.all(
    Array.from({ length: 12 }, (_, i) => send(`198.51.100.${i}`)),
  );
  assert.equal(results.filter((r) => r.status === 200).length, 5);
  assert.equal(geminiCalls.length, 5);
});
