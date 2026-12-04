/* 2026-12-04 six-stage indicator verification: screenshots + asserted copy.
   Run with the dev server already listening on 5173. */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const execPath = process.env.HOME + "/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const base = "http://localhost:5173";
const outDir = "docs/graduation/stage-indicator-2026-12-04";
fs.mkdirSync(outDir, { recursive: true });

/* Tiny synthetic upload: 2 products (< 3) and 4 reviews (< 10) import with
   warnings only, which locks category / pain points / opportunities. */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mercata-stage-"));
const productsCsv = path.join(tmp, "products.csv");
const reviewsCsv = path.join(tmp, "reviews.csv");
fs.writeFileSync(
  productsCsv,
  [
    "product_id,title,brand,price_usd,rating,review_count,category,material,capacity,filter_cost,source_url,observed_at",
    "t01,Tiny Fountain One,TinyBrand,29.99,4.1,12,Cat Water Fountain,Stainless Steel,2.5L,7.99,https://example.com/demo/product/t01,2026-11-01",
    "t02,Tiny Fountain Two,TinyBrand,39.99,3.9,8,Cat Water Fountain,Plastic,2L,5.99,https://example.com/demo/product/t02,2026-11-01",
  ].join("\n"),
);
fs.writeFileSync(
  reviewsCsv,
  [
    "review_id,product_id,rating,review_text,review_date,verified_purchase,source_url",
    "t101,t01,2,Hard to clean corners.,2026-11-02,true,https://example.com/demo/review/t101",
    "t102,t01,4,Quiet pump at night.,2026-11-03,true,https://example.com/demo/review/t102",
    "t103,t02,3,Filter costs add up.,2026-11-04,false,https://example.com/demo/review/t103",
    "t104,t02,5,Easy to refill.,2026-11-05,true,https://example.com/demo/review/t104",
  ].join("\n"),
);

const browser = await chromium.launch({ executablePath: execPath, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

async function report(name) {
  const chip = await page.getByTestId("stage-current").innerText();
  const detail = await page.getByTestId("stage-detail").innerText();
  const next = (await page.getByTestId("stage-next").count()) > 0
    ? await page.getByTestId("stage-next").innerText()
    : "(no next link)";
  console.log(`[${name}] chip="${chip}" | next="${next}" | detail="${detail}"`);
  await page.screenshot({ path: path.join(outDir, `${name}.png`) });
}

// 1. Home: demo data satisfies S1–S5, only S6 conditions are outstanding.
await page.goto(base + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await report("01-home-forward");

// 2. Decision page: the resolving page for S6, so no next link is offered.
await page.goto(base + "/decision", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await report("02-decision-s6");

// 3. Assistant: the strip sits above the dialogue workspace.
await page.goto(base + "/assistant", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await report("03-assistant");

// 4. Upload the tiny sample on Home (the import panel lives there), then view
//    Decision: S2 blocks and the link rolls back to Data quality.
await page.goto(base + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.setInputFiles("#products-csv-input", productsCsv);
await page.setInputFiles("#reviews-csv-input", reviewsCsv);
await page.getByTestId("import-button").click();
await page.waitForTimeout(1200);
await report("04-home-after-import");
/* Session state lives in memory, so a full page load would reset to demo data.
   Navigate client-side to a downstream (locked) page to show rollback wording. */
await page.evaluate(() => {
  window.history.pushState({}, "", "/decision");
  window.dispatchEvent(new PopStateEvent("popstate"));
});
await page.waitForTimeout(1200);
await report("05-decision-rollback");

console.log(`screenshots saved to ${outDir}`);
await browser.close();
