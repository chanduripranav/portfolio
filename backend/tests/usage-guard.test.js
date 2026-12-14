import assert from "node:assert/strict";
import { test } from "node:test";
import { UsageGuard } from "../src/usage-guard.js";

function fakeState() {
  const map = new Map();
  return {
    map,
    storage: {
      get: async (key) => structuredClone(map.get(key)),
      put: async (entries) => Object.entries(entries).forEach(([k, v]) => map.set(k, v)),
      deleteAll: async () => map.clear(),
      setAlarm: async () => {},
    },
  };
}

test("counters reset on the next UTC day", async () => {
  const guard = new UsageGuard(fakeState());
  const lateEvening = Date.parse("2026-12-13T23:59:00Z");
  assert.equal((await guard.consume("a", 1, 1, lateEvening)).allowed, true);
  assert.equal((await guard.consume("a", 1, 1, lateEvening)).allowed, false);
  assert.equal((await guard.consume("a", 1, 1, lateEvening + 120_000)).allowed, true);
});

test("never stores the client address, and the alarm clears everything", async () => {
  const state = fakeState();
  const guard = new UsageGuard(state);
  await guard.consume("203.0.113.7", 10, 10);
  assert.ok(!JSON.stringify([...state.map]).includes("203.0.113.7"));
  await guard.alarm();
  assert.equal(state.map.size, 0);
});
