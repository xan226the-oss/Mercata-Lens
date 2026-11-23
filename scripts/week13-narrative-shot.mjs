/* Week13 narrative-layer verification: screenshots for boundary-statement consolidation. */
import { chromium } from "@playwright/test";

const execPath = process.env.HOME + "/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const base = "http://localhost:5173";

const browser = await chromium.launch({ executablePath: execPath, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

// Decision page: locked-page status line gone when all steps available + evidence chip row
await page.goto(base + "/decision", { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await page.screenshot({ path: "docs/graduation/usability-2026-11/results/before-after/decision-evidencectx.png" });

// Opportunity page chip row + expanded method region
await page.goto(base + "/opportunities", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.getByRole("button", { name: /Method and evidence boundary/i }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: "docs/graduation/usability-2026-11/results/before-after/opportunities-evidencectx-open.png" });

// Pain points page (aspect view) — compact chips at top
await page.goto(base + "/pain-points", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: "docs/graduation/usability-2026-11/results/before-after/painpoints-evidencectx.png" });

console.log("evidence-context screenshots saved");
await browser.close();
