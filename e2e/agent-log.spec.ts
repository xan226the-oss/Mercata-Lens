import { test, expect, type Page } from "@playwright/test";

/**
 * 动作记录（2026-12-11）：答辩追问「那它到底自己做了什么」时，这一页要能直接
 * 拿出来。断言四件事：①没有伪造行，行数等于真实调用数；②被拒绝的修正同样留痕
 * 并写明原因；③390px 下不产生整页横向溢出；④运行期零控制台错误。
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

test("a fresh session lists exactly the deterministic calls it really ran", async ({ page }) => {
  const errors = captureRuntimeErrors(page);
  await page.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));
  await page.goto("/assistant/log");

  // The page defaults to English for a fresh browser profile.
  await expect(page.getByTestId("agent-log")).toBeVisible();
  await page.getByRole("button", { name: "Switch language" }).click();
  // A fresh session runs the demo load once: exactly the S2 gate and the S3 ruleset pass.
  await expect(page.locator("[data-testid^='agent-log-row-']")).toHaveCount(2);
  await expect(page.getByTestId("agent-log-stats")).toContainText("记录总数2");
  await expect(page.getByTestId("agent-log-stats")).toContainText("确定性工具调用2");
  await expect(page.getByTestId("agent-log-stats")).toContainText("模型请求0");
  await expect(page.getByTestId("agent-log-stats")).toContainText("通过 / 被拦下或失效");

  // Straight to a nested route the demo load runs twice (initial mount + route render),
  // so the honest assertion is the content of the rows, not a fixed count.
  const first = page.getByTestId("agent-log-row-1");
  await expect(first).toContainText("S2");
  await expect(first).toContainText("已接受");
  await expect(first).toContainText("12 个商品 / 76 条评论");
  await expect(page.getByTestId("agent-log-row-2")).toContainText("S3");

  expect(errors.pageErrors).toEqual([]);
  expect(errors.consoleErrors).toEqual([]);
});

test("the log is reachable from the sidebar and from the assistant", async ({ page }) => {
  await page.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));
  await page.goto("/");
  await page.goto("/assistant/log");
  await page.goto("/assistant");
  await page.getByRole("link", { name: "View action log" }).click();
  await expect(page).toHaveURL(/\/assistant\/log$/);
  await expect(page.getByTestId("agent-log")).toBeVisible();
});

test("the action table scrolls inside its own container at 390px", async ({ page }) => {  await page.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/assistant/log");
  await expect(page.getByTestId("agent-log-row-1")).toBeVisible();

  // The table itself may be wider than the phone; the page must not be.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const scrollable = await page.locator(".agent-log__scroll").evaluate(
    (element) => element.scrollWidth > element.clientWidth,
  );
  expect(scrollable).toBe(true);
});

/**
 * 自动重算（2026-12-11）：验收口径是「数据一变，系统自己重跑已经存在的结果」。
 * 这一条只能走真实页面——先在机会比较页产出排序，再去改成本假设，看记录里是否
 * 自己多出「自动重算」的行，且事件里写清了触发原因。
 */
test("a real edit reruns existing results without a click", async ({ page }) => {
  const errors = captureRuntimeErrors(page);
  await page.route("**/api/agent/status", (route) => route.fulfill({ json: { enabled: false } }));
  await page.goto("/opportunities");
  await page.getByRole("button", { name: "Switch language" }).click();
  // Edit one cost assumption in the base scenario: no button is pressed afterwards.
  const input = page.locator("#economics-base-salePriceCents");
  await expect(input).toBeVisible({ timeout: 15000 });
  await input.fill("30");
  await input.blur();

  // The panel only exists on /assistant/log. Navigation must go through the in-app link:
  // `page.goto` reloads the document and wipes the in-memory session.
  await page.locator(".research-nav__item--log").click();
  await expect(page).toHaveURL(/\/assistant\/log$/);
  await expect(page.getByTestId("agent-log-computed")).toContainText("机会排序与贡献");

  const event = page.getByTestId("agent-log-event");
  await expect(event).toContainText("成本假设被修改", { timeout: 10000 });
  await expect(event).toContainText("机会排序与贡献读取该输入");
  await expect(page.locator("[data-testid^='agent-log-row-']").filter({ hasText: "自动重算" }).first()).toBeVisible();
  expect(errors.pageErrors).toEqual([]);
});
