/* Week13 narrative-layer verification: screenshot the reworked pain-points page. */
import { chromium } from "@playwright/test";

const execPath = process.env.HOME + "/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const base = "http://localhost:5173";

const browser = await chromium.launch({ executablePath: execPath, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto(base + "/pain-points", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
// Aspect sentiment view (default) — insight card + ranked table with mix bars
await page.screenshot({ path: "docs/graduation/usability-2026-11/results/before-after/pain-points-narrative-after.png", fullPage: false });
// Scroll a bit further to capture the ranked table body
await page.evaluate(() => document.querySelector(".app-workspace")?.scrollTo(0, 560));
await page.waitForTimeout(300);
await page.screenshot({ path: "docs/graduation/usability-2026-11/results/before-after/pain-points-narrative-table.png", fullPage: false });
console.log("screenshots saved");
await browser.close();
