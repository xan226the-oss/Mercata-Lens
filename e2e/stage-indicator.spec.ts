import { test, expect, type Page } from "@playwright/test";
import path from "node:path";

/**
 * Six-stage indicator (2026-12-04): the strip must name the current stage, give
 * one reason, and offer a next step the user chooses to take. It must never move
 * the user by itself, and it must stay silent about a next step when the user is
 * already on the resolving page.
 */

function captureRuntimeErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      const location = message.location();
      if (new URL(location.url || page.url()).pathname === "/favicon.ico") return;
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  return { consoleErrors, pageErrors };
}

test("demo data leaves only S6 outstanding and the next step is a user click", async ({ page }) => {
  const errors = captureRuntimeErrors(page);
  await page.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));
  await page.goto("/");

  await expect(page.getByTestId("stage-indicator")).toBeVisible();
  for (const id of ["S1", "S2", "S3", "S4", "S5", "S6"]) {
    await expect(page.getByTestId(`stage-${id}`)).toBeVisible();
  }
  await expect(page.getByTestId("stage-S1")).toHaveAttribute("data-status", "done");
  await expect(page.getByTestId("stage-S5")).toHaveAttribute("data-status", "done");
  await expect(page.getByTestId("stage-current")).toHaveText("S6 · To author");
  await expect(page.getByTestId("stage-detail")).toContainText("no continue, pause or stop conditions");

  // The strip does not navigate on its own; the link only moves the user when clicked.
  await expect(page).toHaveURL(/\/$/);
  await page.getByTestId("stage-next").click();
  await expect(page).toHaveURL(/\/decision$/);
  await expect(page.getByRole("heading", { name: "Decision & validation plan" })).toBeVisible();

  // Already on the resolving page: no redundant next step.
  await expect(page.getByTestId("stage-next")).toHaveCount(0);
  expect(errors.consoleErrors).toEqual([]);
  expect(errors.pageErrors).toEqual([]);
});

test("an under-sized upload blocks S2 and names the modules that fail evidence requirements", async ({ page }) => {
  const errors = captureRuntimeErrors(page);
  await page.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));
  await page.goto("/");
  await expect(page.getByTestId("source-badge")).toHaveText("Demo data");

  await page.getByRole("button", { name: "Products CSV" }).setInputFiles(path.join(process.cwd(), "e2e/fixtures/small-products.csv"));
  await page.getByRole("button", { name: "Reviews CSV" }).setInputFiles(path.join(process.cwd(), "e2e/fixtures/small-reviews.csv"));
  await page.getByTestId("import-button").click();
  await expect(page.getByTestId("source-badge")).toHaveText("User upload");

  await expect(page.getByTestId("stage-current")).toHaveText("S2 · Blocked");
  await expect(page.getByTestId("stage-detail")).toContainText("category overview");
  await expect(page.getByTestId("stage-detail")).toContainText("pain points");
  await expect(page.getByTestId("stage-S2")).toHaveAttribute("aria-current", "step");
  // Evidence gating is unchanged: dependent steps stay locked in the sidebar.
  await expect(page.getByTestId("step-locked-/category")).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByTestId("step-locked-/decision")).toHaveAttribute("aria-disabled", "true");

  await page.getByTestId("stage-next").click();
  await expect(page).toHaveURL(/\/quality$/);
  await expect(page.getByTestId("stage-next")).toHaveCount(0);
  expect(errors.consoleErrors).toEqual([]);
  expect(errors.pageErrors).toEqual([]);
});
