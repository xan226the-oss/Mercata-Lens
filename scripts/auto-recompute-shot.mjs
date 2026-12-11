/* 2026-12-11: screenshots of automatic recompute — produce a result on a research page,
   edit an upstream input, then open the action log through the sidebar (in-app nav, so the
   in-memory session survives). The full-page shot keeps the panel in its real context;
   the zoomed shot is only for reading the panel at 390px. */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const execPath = process.env.HOME + "/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const base = "http://127.0.0.1:5173";
const outDir = "docs/graduation/agent-log-2026-12-11";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath: execPath, headless: true });

for (const viewport of [{ width: 1440, height: 1000, suffix: "" }, { width: 390, height: 844, suffix: "-390" }]) {
  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
  await page.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));
  await page.goto(base + "/opportunities", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Switch language" }).click();
  const input = page.locator("#economics-base-salePriceCents");
  await input.waitFor({ state: "visible" });
  await input.fill("30");
  await input.blur();
  // In-app navigation: a full page load would wipe the in-memory session.
  await page.locator(".research-nav__item--log").click();
  await page.waitForURL(/\/assistant\/log$/);
  await page.waitForTimeout(700);

  // Clip in absolute page coordinates (verified below); the element itself is scrolled
  // into view by Playwright's own screenshot of the panel.
  const zoom = await page.evaluate(() => {
    const el = document.querySelector("[data-testid='agent-log']");
    const auto = el.querySelector(".agent-log__auto");
    const r = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.round(r.x)),
      y: Math.round(r.top + window.scrollY),
      width: Math.round(r.width),
      height: Math.round(auto.getBoundingClientRect().bottom - r.top + 24),
    };
  });
  const height = await page.evaluate((box) => Math.max(document.body.scrollHeight, box.y + box.height), zoom);

  // Full phone screen with the recompute block in view.
  await page.setViewportSize({ width: viewport.width, height: Math.ceil(zoom.y + zoom.height + 40) });
  await page.waitForTimeout(400);
  console.log("full", viewport.suffix || "desktop", "docHeight", height, "page", await page.evaluate(() => document.documentElement.scrollHeight));
  await page.screenshot({ path: path.join(outDir, `auto-recompute${viewport.suffix}.png`) });
  await page.screenshot({
    path: path.join(outDir, `auto-recompute${viewport.suffix}-detail.png`),
    clip: zoom,
    fullPage: true,
  });
  console.log("captured", viewport.suffix || "desktop", `${viewport.width}x${zoom.height}`);
  await page.close();
}

await browser.close();
