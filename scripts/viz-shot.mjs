/* 2026-12-04: element-level screenshots of the new visualisations. */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const execPath = process.env.HOME + "/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const base = "http://localhost:5173";
const outDir = "docs/graduation/ui-audit-2026-12-04/viz";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath: execPath, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));

/**
 * Element screenshot with a viewport tall enough to hold the whole element.
 *
 * locator.screenshot() stitches tiles when the element is taller than the
 * viewport; for the tall matrices that stitching left a blank band at the top
 * and dropped the header rows, so the captured image did not match the rendered
 * page. Growing the viewport first means the element is captured in one pass.
 */
async function shootOn(target, name) {
  const height = await target.evaluate((element) => Math.ceil(element.getBoundingClientRect().height));
  const page = target.page();
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.width, height: Math.max(size.height, height + 120) });
  await page.waitForTimeout(300);
  await target.screenshot({ path: path.join(outDir, `${name}.png`) });
  await page.setViewportSize(size);
  console.log(`captured ${name}`);
}

async function shoot(route, selector, name) {
  await page.goto(base + route, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const target = page.locator(selector).first();
  if ((await target.count()) === 0) {
    console.log(`missing ${selector} on ${route}`);
    return;
  }
  await shootOn(target, name);
}

await shoot("/opportunities", ".hyp-matrix", "opportunities-matrix");
await shoot("/opportunities", ".contrib-stack", "opportunities-stack");
await shoot("/opportunities", ".econ-bars", "opportunities-economics");
await shoot("/decision", ".evidence-balance", "decision-evidence-balance");
await shoot("/decision", ".assumption-ledger", "decision-assumption-ledger");
await shoot("/category", ".price-scatter", "category-scatter");
await shoot("/category", ".category-brand-share", "category-brand-share");
await shoot("/category", ".category-attribute-coverage", "category-attribute-coverage");
await shoot("/pain-points", ".topic-heatmap", "pain-points-heatmap");
await shoot("/pain-points", ".aspect-workbench", "pain-points-workbench");

// 2026-12-04: narrow-viewport check for the two new visualisations. The e2e suite
// already asserts no horizontal overflow, but the plot and matrix need a visual
// read at 390px to confirm they stay legible rather than merely not overflowing.
const narrow = await browser.newPage({ viewport: { width: 390, height: 900 } });
await narrow.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));
for (const [route, selector, name] of [
  ["/category", ".price-scatter", "category-scatter-390"],
  ["/pain-points", ".topic-heatmap", "pain-points-heatmap-390"],
  ["/decision", ".evidence-balance", "decision-evidence-balance-390"],
  ["/decision", ".assumption-ledger", "decision-assumption-ledger-390"],
]) {
  await narrow.goto(base + route, { waitUntil: "networkidle" });
  await narrow.waitForTimeout(1200);
  const target = narrow.locator(selector).first();
  if ((await target.count()) === 0) {
    console.log(`missing ${selector} on ${route} @390`);
    continue;
  }
  await shootOn(target, name);
}
await narrow.close();

await browser.close();
