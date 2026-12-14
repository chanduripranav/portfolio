const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { test, expect } = require("@playwright/test");
const { default: AxeBuilder } = require("@axe-core/playwright");

const root = path.join(__dirname, "..");
// The resume supplied on 2026-12-13. Update this when resume.pdf is deliberately replaced.
const RESUME_SHA256 = "efcb0ee6bf01b2ee5d0fc2eceb5ae09c4658714436447565be96217a77e22b5b";

async function open(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/");
  await expect(page.locator("#page-loader")).toBeHidden({ timeout: 5000 });
  return errors;
}

test("loads without errors or horizontal overflow", async ({ page }) => {
  const errors = await open(page);
  for (const width of [320, page.viewportSize().width]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth;
      const inScroller = (el) => el.closest(".terminal__body, .hero__network, .nav__drawer, .pranava-ai-panel, .custom-cursor");
      return [...document.querySelectorAll("body *")]
        .filter((el) => !inScroller(el) && !el.matches(".reveal-left, .reveal-left *"))
        .filter((el) => el.getBoundingClientRect().right > limit + 1)
        .map((el) => el.className || el.tagName);
    });
    expect(overflow, `at ${width}px`).toEqual([]);
    expect(await page.evaluate(() => window.innerWidth), `layout width at ${width}px`).toBe(width);
  }
  expect(errors).toEqual([]);
});

test("the name never breaks in the middle of a word", async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 412, 600, 820, 960, 961, 1100, 1280, 1600]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.locator(".hero__title span").evaluate((el) => {
      el.style.overflowWrap = "normal";
      const extra = el.scrollWidth - el.clientWidth;
      el.style.overflowWrap = "";
      return extra;
    });
    expect(overflow, `at ${width}px`).toBeLessThanOrEqual(0);
  }
});

test("every section and card reveals on scroll", async ({ page }) => {
  await open(page);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 300) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
    // IntersectionObserver reports on rendered frames, which lag under load.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }
  await expect(page.locator("main > section:not(.section-visible)")).toHaveCount(0);
  await expect(page.locator("[data-reveal]:not(.is-visible)")).toHaveCount(0);
});

test("navigation reaches every section", async ({ page, isMobile }) => {
  await open(page);
  const menu = page.locator("#nav-toggle");
  const usesMenu = await menu.isVisible();
  expect(usesMenu).toBe(page.viewportSize().width <= 960);
  const list = page.locator(usesMenu ? ".nav__links--mobile" : ".nav__links--desktop");
  for (const id of ["about", "skills", "experience", "research", "projects", "publications", "education", "contact"]) {
    if (usesMenu) await menu.click();
    await list.locator(`a[href="#${id}"]`).click();
    await expect(page.locator(`#${id}`)).toBeInViewport();
    if (usesMenu) await expect(menu).toHaveAttribute("aria-expanded", "false");
  }
  if (usesMenu) {
    await menu.click();
    await menu.click(); // The close button must not be covered by the drawer.
    await expect(menu).toHaveAttribute("aria-expanded", "false");
  }
});

test("typewriter, terminal and footer year work", async ({ page }) => {
  await open(page);
  await expect(page.locator("#typewriter-text")).toHaveText("Software Engineer");
  await expect(page.locator(".hero__terminal")).toBeVisible();
  await expect(page.locator(".terminal__snippet")).toHaveCount(4);
  await expect(page.locator("#footer-year")).toHaveText(String(new Date().getFullYear()));
});

test("profile picture loads when scrolled into view", async ({ page }) => {
  await open(page);
  const photo = page.locator(".about__profile-img");
  await photo.scrollIntoViewIfNeeded();
  await expect.poll(() => photo.evaluate((img) => img.complete && img.naturalWidth)).toBe(2252);
});

test("resume downloads and is the supplied file", async ({ page }) => {
  await open(page);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download Resume" }).click(),
  ]);
  const hash = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  expect(hash(await download.path())).toBe(RESUME_SHA256);
  expect(hash(path.join(root, "resume.pdf"))).toBe(RESUME_SHA256);
});

test("professional information is current", async ({ page }) => {
  await open(page);
  const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
  for (const fact of [
    "3.88/4.0", "May 2027", "Dr. Mohammed Aledhari", "Software Development Engineer",
    "76.4% (0.3722 to 0.6567)", "0.481 to 0.632", "0.726", "186 countries and 36 cancer types",
    "Benjamini–Hochberg", "Perficient Industry Cohort Project", "U-Net++", "803 satellite images",
    "How Much Cancer Is in BioRED?", "Best Paper Award", "Springer LNNS",
  ]) {
    expect(text).toContain(fact);
  }
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  expect(html).not.toMatch(/4\.0 ?\/ ?4\.0|(?<![\d/])4\.0 GPA|Software Developer Intern|2\+ Years|TensorFlow<\/span>|© 2025/);

  const dates = await page.locator("#experience .timeline__date").allInnerTexts();
  expect(dates).toEqual(["Aug 2026 – Present", "Sep 2025 – Mar 2026", "Jun 2023 – Sep 2024"]);
  await expect(page.locator("#research .research-card--ongoing h3")).toHaveText([
    "Dream, Then Verify", "Does Consent Survive the Dream?",
  ]);
  await expect(
    page.locator(".publication", { hasText: "BioRED" }).locator(".status-pill"),
  ).toHaveText("Accepted");
});

test("links are safe, reachable and approved", async ({ page }) => {
  await open(page);
  const links = await page.locator("a[href^='http']").evaluateAll((els) =>
    els.map((a) => ({ href: a.getAttribute("href"), target: a.target, rel: a.rel })),
  );
  const gh = "https://github.com/chanduripranav";
  expect(new Set(links.map((l) => l.href))).toEqual(new Set([
    gh, `${gh}/meetmind-ai`, `${gh}/production-rag-agent`, `${gh}/m5-demand-forecasting-ml`,
    `${gh}/Satellite-Image-Land-Classification-`, `${gh}/Movie-Recommendation-system`,
    `${gh}/Diabetes-prediction-chatbot`, `${gh}/Big-Mart-Sales-Data`,
    "https://www.linkedin.com/in/pranava-preethivardhan-chanduri-0a8941253/",
  ]));
  for (const link of links) {
    expect(link.target).toBe("_blank");
    expect(link.rel).toContain("noopener");
  }
  await expect(page.locator(".project-card__github").first()).toBeVisible();
  const broken = await page.locator("a[href^='#']").evaluateAll((els) =>
    els.map((a) => a.getAttribute("href")).filter((h) => !document.querySelector(h)),
  );
  expect(broken).toEqual([]);
});

test("has no serious accessibility violations", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.locator("#pranava-ai-toggle").click();
  await expect(page.locator("#pranava-ai-panel")).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter((v) => ["serious", "critical"].includes(v.impact))
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`);
  expect(serious).toEqual([]);
});

test("content stays visible without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("http://localhost:8091/");
  await expect(page.locator("#page-loader")).toBeHidden();
  await expect(page.locator("#research")).toHaveCSS("opacity", "1");
  await context.close();
});

test("repository contains no API keys or local secret files", () => {
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
  const files = git("ls-files", "--cached", "--others", "--exclude-standard", "-z").split("\0").filter(Boolean);
  expect(files.filter((f) => /(^|\/)\.(env|dev\.vars)(\.|$)/.test(f) && !f.endsWith(".example"))).toEqual([]);
  expect(files.some((f) => f.includes("node_modules/"))).toBe(false);
  const key = /AIza[\w-]{30,}|AQ\.[\w-]{30,}|sk-[\w-]{20,}|gsk_\w{20,}|gh[pousr]_\w{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/;
  const leaks = files.filter((f) => fs.existsSync(path.join(root, f)) && key.test(fs.readFileSync(path.join(root, f), "latin1")));
  expect(leaks).toEqual([]);
  for (const f of [".env", "backend/.env.local", "backend/.dev.vars", "backend/.dev.vars.production"]) {
    expect(git("check-ignore", f).trim()).toBe(f);
  }
  const frontend = files.filter((f) => f === "index.html" || f.startsWith("assets/"));
  for (const f of frontend) {
    expect(fs.readFileSync(path.join(root, f), "utf8")).not.toMatch(/GEMINI_API_KEY|generativelanguage/);
  }
});
