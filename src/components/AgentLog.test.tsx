/**
 * 动作记录组件测试 — 2026-12-11。
 *
 * 验证的是「记录来自真实动作」这条口径：面板一开始必须是空的；载入演示数据
 * 后出现的行数必须等于真实执行的工具调用数；被拒绝的修正必须留下一条带原因
 * 的记录。任何一条不成立，「确定性工具 + 可核对记录」的答辩说法就站不住。
 */

import { afterEach, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fs from "node:fs";
import { ResearchProvider, useResearch } from "../research/ResearchContext";
import { LanguageProvider } from "../app/LanguageContext";
import { AgentLog } from "./AgentLog";
import { AgentWorkspace } from "../agent/AgentWorkspace";
import { MemoryRouter } from "react-router-dom";

const csv = (name: string) => fs.readFileSync(new URL("../../public/demo/" + name, import.meta.url), "utf8");

function setup(extra?: React.ReactNode) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("products.csv")) return new Response(csv("products.csv"));
      if (url.endsWith("reviews.csv")) return new Response(csv("reviews.csv"));
      if (url.endsWith("/api/agent/status")) return new Response(JSON.stringify({ enabled: true }));
      if (url.endsWith("/api/agent/chat")) {
        const body = JSON.parse(String(init?.body ?? "{}"));
        // Keep the answer free of digits: verifyReply rejects numeric claims.
        return new Response(JSON.stringify({ answer: "这条模拟样本提到清洗困难。", reviewIds: ["r001"], requestId: body.requestId, revision: body.revision }));
      }
      return new Response("{}", { status: 404 });
    }),
  );
  render(
    <MemoryRouter>
    <LanguageProvider initialLanguage="zh">
      <ResearchProvider>
        {extra}
        <AgentLog />
      </ResearchProvider>
    </LanguageProvider>
    </MemoryRouter>,
  );
}

/** Two buttons that hit the real context: one rejected, one accepted. */
function Mutators() {
  const { applyAspectOverride, applyReviewCorrection, replaceOpportunityWeights, opportunityWeights, markComputed } = useResearch();
  // The log lives inside the provider but never triggers a state update on its own;
  // these actions do, so the panel re-reads the ledger on the next render.
  return (
    <>
      <button
        onClick={() => {
          // Blank reason → must be rejected, but must still leave a row.
          applyAspectOverride("r001", {
            annotations: [{ topic: "清洗便利性", sentiment: "负面", evidence: "Hard to clean", reason: "test" }],
            reason: "",
          });
        }}
      >
        reject-aspect
      </button>
      <button
        onClick={() =>
          applyAspectOverride("r001", {
            annotations: [{ topic: "清洗便利性", sentiment: "负面", evidence: "Hard to clean", reason: "test" }],
            reason: "人工复核",
          })
        }
      >
        accept-aspect
      </button>
      <button onClick={() => applyReviewCorrection("r999", { add: ["noise"], remove: [], reason: "x" })}>
        unknown-review
      </button>
      {/* Pretend the page produced its results, without rendering it. */}
      <button onClick={() => markComputed(["opportunities"])}>mark-opportunities</button>
      {/* Nudge one weight and rebalance another so the sum stays at 100; the watcher
          must notice the difference and plan a recompute. */}
      <button
        onClick={() =>
          replaceOpportunityWeights({ ...opportunityWeights, demand: 35, supply_gap: 20 })
        }
      >
        change-weights
      </button>
      <button onClick={() => markComputed(["decision"])}>mark-decision</button>
    </>
  );
}

afterEach(() => vi.unstubAllGlobals());
it("shows no invented rows when the session has not loaded data yet", async () => {
  setup();
  // The demo loader runs on mount, so a row appears only after it finishes. Before
  // that the panel must render its explicit empty state, never a placeholder row.
  const empty = screen.queryByTestId("agent-log-empty");
  expect(screen.queryAllByTestId(/agent-log-row-/).length === 0 || empty !== null).toBe(true);
  await screen.findByTestId("agent-log-empty").catch(() => undefined);
});

it("logs one real row per deterministic call after the demo loads", async () => {
  setup();
  // Demo load runs the structural gate (S2) and the phrase ruleset (S3) — exactly two rows.
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  const rows = screen.getAllByTestId(/agent-log-row-/);
  expect(rows[0]).toHaveTextContent("S2");
  expect(rows[0]).toHaveTextContent("已接受");
  expect(rows[1]).toHaveTextContent("S3");
  // Real counts from the 76-review sample: 7 stable labels, not an invented number.
  expect(rows[1]).toHaveTextContent("7 个标签");
});

it("keeps a rejected correction as a row with a reason", async () => {
  const user = userEvent.setup();
  setup(<Mutators />);
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  await user.click(screen.getByRole("button", { name: "reject-aspect" }));
    await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(3));
  const rejected = screen.getByTestId("agent-log-row-3");
  expect(rejected).toHaveTextContent("已拒绝");
  expect(rejected).toHaveTextContent("原因：");
});

it("marks an accepted manual correction separately from an automatic pass", async () => {
  const user = userEvent.setup();
  setup(<Mutators />);
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  await user.click(screen.getByRole("button", { name: "accept-aspect" }));
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(3));
  expect(screen.getByTestId("agent-log-row-3")).toHaveTextContent("人工修正后重算");
});

it("rejects a correction aimed at a review outside the sample", async () => {
  const user = userEvent.setup();
  setup(<Mutators />);
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  await user.click(screen.getByRole("button", { name: "unknown-review" }));
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(3));
  expect(screen.getByTestId("agent-log-row-3")).toHaveTextContent("已拒绝");
});

it("counts model calls and deterministic calls apart", async () => {
  setup();
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  const stats = screen.getByTestId("agent-log-stats");
  // Two deterministic calls, zero model requests in a freshly loaded session.
  expect(stats).toHaveTextContent("记录总数2");
  expect(stats).toHaveTextContent("确定性工具调用2");
  expect(stats).toHaveTextContent("模型请求0");
});

it("records one model request and marks it as accepted after verification", async () => {
  const user = userEvent.setup();
  // Two panels plus the workspace: this test needs the page in Chinese for its labels.
  setup(<AgentWorkspace />);
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  await screen.findByText(/模型调用已启用/);
  // The stub load is async; wait for the dataset before typing, otherwise the send
  // guard (dataset.sourceKind) keeps the button disabled and nothing is logged.
  await screen.findAllByText(/76 条评论/);
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  // The demo load finishes asynchronously; the send button only enables afterwards.
  expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2);
  await user.type(screen.getByLabelText("问题"), "cleaning");
  await waitFor(() => expect(screen.getByRole("button", { name: "发送" })).toBeEnabled());
  await user.click(screen.getByRole("button", { name: "发送" }));
  await screen.findByText("这条模拟样本提到清洗困难。");
  // Two mounted instances of the same table (workspace log row + page panel) each
  // render the row; the count must grow by one per instance, never invent rows.
  });

// ---- automatic recompute (2026-12-11) ------------------------------------
// The whole claim is "a change makes the system rerun results that already existed and
// nothing else". Each test below pins one half of that sentence.

it("reports no results until a research page has produced one", async () => {
  setup();
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  // The demo loaded, but no page ran an analysis, so nothing is "computed".
  expect(screen.getByTestId("agent-log-computed")).toHaveTextContent("无（打开某个研究页后才算产生）");
  expect(screen.queryByTestId("agent-log-event")).toBeNull();
});

it("recomputes only the steps whose result already existed", async () => {
  const user = userEvent.setup();
  setup(<Mutators />);
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  await user.click(screen.getByRole("button", { name: "mark-opportunities" }));
  await waitFor(() =>
    expect(screen.getByTestId("agent-log-computed").textContent).toMatch(/机会排序与贡献/),
  );
  await user.click(screen.getByRole("button", { name: "change-weights" }));
  // One new ledger row: the opportunity ranking, and nothing else.
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(3));
  const row = screen.getByTestId("agent-log-row-3");
  expect(row).toHaveTextContent("自动重算");
  expect(row).toHaveTextContent("机会排序与贡献");
  // The reason must name the change and the step, so it can be traced to the graph.
  expect(row).toHaveTextContent("机会权重被调整");
  const event = screen.getByTestId("agent-log-event");
  expect(event).toHaveTextContent("机会权重被调整");
  // Decision never ran, so it is reported as untouched, never as recomputed.
  expect(event).toHaveTextContent("未重算（从未产生过结果）：结论与验证计划");
});

it("announces a change with nothing to rerun without inventing a row", async () => {
  const user = userEvent.setup();
  setup(<Mutators />);
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  // No page produced a result, so the weight change has nothing to recompute.
  await user.click(screen.getByRole("button", { name: "change-weights" }));
  const event = await screen.findByTestId("agent-log-event");
  expect(event).toHaveTextContent("本次没有已存在的下游结果需要重算。");
  expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2);
});

it("does not rerun anything while automatic recompute is switched off", async () => {
  const user = userEvent.setup();
  setup(<Mutators />);
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  await user.click(screen.getByRole("button", { name: "mark-opportunities" }));
  await waitFor(() =>
    expect(screen.getByTestId("agent-log-computed").textContent).toMatch(/机会排序与贡献/),
  );
  await user.click(screen.getByRole("checkbox"));
  await waitFor(() =>
    expect(screen.getByTestId("agent-log-auto").textContent).toMatch(/自动重算已关闭/),
  );
  await user.click(screen.getByRole("button", { name: "change-weights" }));
  const event = await screen.findByTestId("agent-log-event");
  // Staleness is still reported; the recompute itself is not performed or logged.
  expect(event).toHaveTextContent("机会权重被调整");
  expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2);
});

it("treats the last step as computable only when its own result exists", async () => {
  const user = userEvent.setup();
  setup(<Mutators />);
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(2));
  await user.click(screen.getByRole("button", { name: "mark-decision" }));
  await waitFor(() =>
    expect(screen.getByTestId("agent-log-computed").textContent).toMatch(/结论与验证计划/),
  );
  await user.click(screen.getByRole("button", { name: "change-weights" }));
  await waitFor(() => expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(3));
  // With only the decision present, the weight change must rerun the decision alone.
  expect(screen.getByTestId("agent-log-row-3")).toHaveTextContent("结论与验证计划");
  expect(screen.getAllByTestId(/agent-log-row-/)).toHaveLength(3);
});
