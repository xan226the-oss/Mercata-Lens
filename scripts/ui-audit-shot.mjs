/* 2026-12-04 UI audit: capture every research route at desktop width. */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const execPath = process.env.HOME + "/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const base = "http://localhost:5173";
const outDir = process.env.OUT_DIR || "docs/graduation/ui-audit-2026-12-04";
fs.mkdirSync(outDir, { recursive: true });

const routes = [
  ["01-home", "/"],
  ["02-quality", "/quality"],
  ["03-category", "/category"],
  ["04-pain-points", "/pain-points"],
  ["05-opportunities", "/opportunities"],
  ["06-decision", "/decision"],
  ["07-assistant", "/assistant"],
];

const viewport = process.env.VIEWPORT ? JSON.parse(process.env.VIEWPORT) : { width: 1440, height: 900 };
const suffix = process.env.SUFFIX || "";
const browser = await chromium.launch({ executablePath: execPath, headless: true });
const page = await browser.newPage({ viewport });
await page.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));

for (const [name, route] of routes) {
  await page.goto(base + route, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(outDir, `${name}${suffix}.png`), fullPage: process.env.FULL_PAGE === "1" });
  console.log(`captured ${name}`);
}

await browser.close();
