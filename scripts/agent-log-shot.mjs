/* 2026-12-11: screenshots of the action-log page (desktop + 390px). */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const execPath = process.env.HOME + "/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const base = "http://127.0.0.1:5173";
const outDir = "docs/graduation/agent-log-2026-12-11";
fs.mkdirSync(outDir, { recursive: true });

// Chromium honours the host proxy env and would send localhost to the proxy.
const browser = await chromium.launch({ executablePath: execPath, headless: true });

for (const viewport of [{ width: 1440, height: 1000, suffix: "" }, { width: 390, height: 844, suffix: "-390" }]) {
  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
  await page.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));
  await page.goto(base + "/assistant/log", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Switch language" }).click();
  await page.waitForTimeout(600);
  const target = page.locator(".agent-log-page").first();
  const height = await target.evaluate((element) => Math.ceil(element.getBoundingClientRect().height));
  await page.setViewportSize({ width: viewport.width, height: Math.max(viewport.height, height + 160) });
  await page.waitForTimeout(300);
  await target.screenshot({ path: path.join(outDir, `action-log${viewport.suffix}.png`) });
  console.log("captured", viewport.suffix || "desktop", height);
  await page.close();
}

await browser.close();
