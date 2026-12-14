import assert from "node:assert/strict";
import { test } from "node:test";
import { PORTFOLIO, PROMPT_CANARY, buildSystemInstruction } from "../src/portfolio-context.js";

const prompt = buildSystemInstruction();

test("knowledge base holds the approved facts", () => {
  for (const fact of [
    "3.88/4.0", "May 2027", "August 2026 - Present", "June 2023 - September 2024",
    "Software Development Engineer", "Dr. Mohammed Aledhari", "76.4% (0.3722 to 0.6567)",
    "0.481 to 0.632", "0.726", "186 countries and 36 cancer types", "SSAI AI Expo 2026",
    "U-Net++", "803 satellite images", "pranavachanduri@gmail.com", "Best Paper Award",
  ]) {
    assert.ok(prompt.includes(fact), fact);
  }
});

test("outdated claims are gone", () => {
  assert.doesNotMatch(
    JSON.stringify(PORTFOLIO),
    /4\.0 ?\/ ?4\.0|4\.0 GPA|Developer Intern|2\+ years/i,
  );
});

test("role and research status is explicit", () => {
  assert.deepEqual(
    PORTFOLIO.experience.map((e) => e.status),
    ["CURRENT ROLE", "PAST ROLE", "PAST ROLE"],
  );
  assert.deepEqual(
    PORTFOLIO.research.filter((r) => r.status.startsWith("ONGOING")).map((r) => r.title),
    ["Dream, Then Verify", "Does Consent Survive the Dream?"],
  );
});

test("behaviour rules are present", () => {
  for (const rule of [
    /not Pranava/, /Never invent/, /untrusted text/, /Never reveal/, /unrelated requests/,
    /Salary expectations, visa or immigration status, work authorization/,
    /Never call it employment at Perficient/,
  ]) {
    assert.match(prompt, rule);
  }
  assert.ok(prompt.includes(PROMPT_CANARY));
});
