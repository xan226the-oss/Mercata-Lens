/**
 * 动作记录面板（agent action log） — 2026-12-11
 *
 * 面向答辩追问「那它到底自己做了什么」：把当前会话里真实执行过的确定性
 * 工具调用逐条列出，每条可核对到工具、输入、输出、判定与耗时。
 *
 * 设计取舍：
 * - 只陈述调用事实，不写「智能体自主决策 N 次」。被拒绝与失效的记录同样
 *   展示——门禁从不说不，才是没有门禁。
 * - 没有记录时明确显示「尚无记录」，不补默认值、不伪造一条演示记录。
 * - 计数卡片只做求和，不做推断；模型类与确定性类分开计数，避免把模型候选
 *   计成自动化成果。
 * - **记录器不是 React 状态**：面板把条目读进 state 并由 `ledgerVersion` 驱动
 *   刷新。纯读实例的写法会在回调里拿到闭包快照，面板停旧、新行不出现
 *   （2026-12-11 实测踩到，已由 344→357 单测中的 6 条锁住）。
 */

import { useLayoutEffect, useState } from "react";
import { CHANGE_LABELS, STEP_LABELS } from "../domain/recompute";
import {
  OUTCOME_LABELS,
  TOOL_LABELS,
  type LedgerEntry,
  type LedgerOutcome,
  type LedgerTool,
} from "../domain/ledger";
import { useLanguage } from "../app/LanguageContext";
import { useResearch } from "../research/ResearchContext";
import "./ledger.css";

/** Outcomes that represent a successful, usable result. */
const POSITIVE: ReadonlySet<LedgerOutcome> = new Set<LedgerOutcome>(["accepted", "corrected"]);

export function AgentLog() {
  const { ledger, ledgerVersion, autoRecompute, setAutoRecompute, lastRecompute, computedSteps } = useResearch();
  const { language } = useLanguage();
  const zh = language === "zh";
  const t = (cn: string, en: string) => (zh ? cn : en);

  // Entries are pulled whenever the provider bumps the version, so a new row always
  // reaches the DOM before the next assertion or screenshot.
  const [entries, setEntries] = useState<readonly LedgerEntry[]>(() => [...ledger.entries()]);
  const [counts, setCounts] = useState(() => ledger.counts());
  useLayoutEffect(() => {
    setEntries([...ledger.entries()]);
    setCounts(ledger.counts());
    // `ledger` is a stable instance; the version counter is what actually changes.
    // Layout effect (not useEffect) so the rows are painted in the same frame as the
    // action that caused them — screenshots and assertions never see a stale table.
  }, [ledger, ledgerVersion]);

  const tools = Object.keys(TOOL_LABELS) as LedgerTool[];
  const outcomes = Object.keys(OUTCOME_LABELS) as LedgerOutcome[];
  const deterministic = tools.filter((tool) => !TOOL_LABELS[tool].model).reduce((sum, tool) => sum + counts.tool[tool], 0);
  const modelCalls = tools.filter((tool) => TOOL_LABELS[tool].model).reduce((sum, tool) => sum + counts.tool[tool], 0);
  const passed = outcomes.filter((outcome) => POSITIVE.has(outcome)).reduce((sum, outcome) => sum + counts.outcome[outcome], 0);
  const stopped = outcomes.filter((outcome) => !POSITIVE.has(outcome)).reduce((sum, outcome) => sum + counts.outcome[outcome], 0);

  /** 判定与工具两列的展示名；确定性/模型属性直接跟着工具名走。 */
  const outcomeLabel = (outcome: LedgerOutcome) => (zh ? OUTCOME_LABELS[outcome].zh : OUTCOME_LABELS[outcome].en);
  const toolLabel = (tool: LedgerTool) => (zh ? TOOL_LABELS[tool].zh : TOOL_LABELS[tool].en);

  return (
    <section className="agent-log" aria-labelledby="agent-log-heading" data-testid="agent-log">
      <div className="agent-log__head">
        <span className="section-kicker">{t("动作记录", "Action log")}</span>
        <h2 id="agent-log-heading">{t("本次会话中，系统实际执行了什么", "What the system actually executed in this session")}</h2>
        <p>
          {t(
            "以下每条记录都对应一次真实发生的程序调用，输入、输出与耗时均可核对。模型解释只作为候选，工具结果可复算，二者都不是市场事实。系统不会自行推进研究阶段。",
            "Each row is a program call that actually happened; inputs, outputs and timing can be checked. Model explanations are candidates, tool results are recomputable, and neither is a market fact. The system never advances the research stage on its own.",
          )}
        </p>
      </div>

      <div className="agent-log__auto" data-testid="agent-log-auto">
        <label className="agent-log__switch">
          <input
            type="checkbox"
            checked={autoRecompute}
            onChange={(event) => setAutoRecompute(event.target.checked)}
          />
          <span>
            <strong>
              {autoRecompute ? t("自动重算已开启", "Automatic recompute is on") : t("自动重算已关闭", "Automatic recompute is off")}
            </strong>
            <span className="agent-log__switch-note">
              {autoRecompute
              ? t(
                  "数据或标签一变，系统自己判定哪些结果过期并重算，不需要点击。不自动跳转页面。",
                  "When data or labels change, the system decides what went stale and recomputes it — no click needed. It never changes the page for you.",
                )
              : t(
                  "已关闭：数据或标签变化时只提示结果过期，不重算、不记录。",
                  "Off: changes only report that results went stale — nothing is rerun or logged.",
                )}
            </span>
          </span>
        </label>
        <p className="agent-log__computed" data-testid="agent-log-computed">
          {t("本会话已产生结果：", "Results produced so far: ")}
          {computedSteps.length === 0
            ? t("无（打开某个研究页后才算产生）", "none (open a research page first)")
            : computedSteps.map((step) => t(STEP_LABELS[step].zh, STEP_LABELS[step].en)).join(" · ")}
        </p>
        {lastRecompute && (
          <div className="agent-log__event" role="status" data-testid="agent-log-event">
            <strong>{t("最近一次自动重算", "Last automatic recompute")}</strong>
            <span>
              {t("触发：", "Triggered by: ")}
              {t(CHANGE_LABELS[lastRecompute.change].zh, CHANGE_LABELS[lastRecompute.change].en)}
            </span>
            {lastRecompute.recomputed.length > 0 ? (
              <ul>
                {lastRecompute.recomputed.map((item) => (
                  <li key={item.step}>{t(item.reasonZh, item.reasonEn)}</li>
                ))}
              </ul>
            ) : (
              <span>
                {t(
                  "本次没有已存在的下游结果需要重算。",
                  "Nothing downstream existed yet, so nothing was recomputed.",
                )}
              </span>
            )}
            {lastRecompute.untouched.length > 0 && (
              <span className="agent-log__untouched">
                {t("未重算（从未产生过结果）：", "Not recomputed (never produced): ")}
                {lastRecompute.untouched.map((step) => t(STEP_LABELS[step].zh, STEP_LABELS[step].en)).join(" · ")}
              </span>
            )}
          </div>
        )}
      </div>

      <dl className="agent-log__stats" data-testid="agent-log-stats">
        <div>
          <dt>{t("记录总数", "Entries")}</dt>
          <dd>{entries.length}</dd>
        </div>
        <div>
          <dt>{t("确定性工具调用", "Deterministic calls")}</dt>
          <dd>{deterministic}</dd>
        </div>
        <div>
          <dt>{t("模型请求", "Model requests")}</dt>
          <dd>{modelCalls}</dd>
        </div>
        <div>
          <dt>{t("通过 / 被拦下或失效", "Passed / stopped or stale")}</dt>
          <dd>
            {passed} / {stopped}
          </dd>
        </div>
      </dl>

      {entries.length === 0 ? (
        <p className="agent-log__empty" role="status" data-testid="agent-log-empty">
          {t(
            "尚无记录。载入数据、提交标签修正或在对话中提问后，这里会出现对应的调用记录——在此之前不会显示任何示例。",
            "No entries yet. Loading data, submitting a label correction or asking a question adds real rows here — no sample rows are shown before that.",
          )}
        </p>
      ) : (
        <div className="agent-log__scroll">
          <table className="agent-log__table">
            <caption>{t("按发生顺序排列的工具调用记录", "Tool calls in the order they happened")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("序号", "No.")}</th>
                <th scope="col">{t("阶段", "Stage")}</th>
                <th scope="col">{t("工具", "Tool")}</th>
                <th scope="col">{t("输入", "Input")}</th>
                <th scope="col">{t("输出", "Output")}</th>
                <th scope="col">{t("判定", "Outcome")}</th>
                <th scope="col">{t("耗时", "Time")}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.seq} data-testid={`agent-log-row-${entry.seq}`}>
                  <td className="agent-log__seq">{entry.seq}</td>
                  <td className="agent-log__stage">{entry.stage}</td>
                  <td>
                    <span className="agent-log__tool">{toolLabel(entry.tool)}</span>
                    <span className="agent-log__kind">
                      {zh ? TOOL_LABELS[entry.tool].kindZh : TOOL_LABELS[entry.tool].kindEn}
                    </span>
                    <span className="agent-log__action">{zh ? entry.actionZh : entry.actionEn}</span>
                  </td>
                  <td className="agent-log__io">{zh ? entry.targetZh : entry.targetEn}</td>
                  <td className="agent-log__io">
                    {zh ? entry.outputZh : entry.outputEn}
                    {(entry.reasonZh || entry.reasonEn) && (
                      <span className="agent-log__reason">
                        {t("原因：", "Reason: ")}
                        {zh ? entry.reasonZh : entry.reasonEn}
                      </span>
                    )}
                  </td>
                  <td>
                    <span className={`agent-log__badge agent-log__badge--${entry.outcome}`}>
                      {outcomeLabel(entry.outcome)}
                    </span>
                  </td>
                  <td className="agent-log__ms">{entry.durationMs < 1 ? "<1 ms" : `${Math.round(entry.durationMs)} ms`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="agent-log__scope">
        {t(
          "记录仅存于当前会话内存，刷新页面即清空；与当前研究数据同生命周期。这里只登记调用事实，不评价解释质量。",
          "The log lives in session memory only and is cleared on reload, matching the research data. It records calls, not the quality of explanations.",
        )}
      </p>
    </section>
  );
}
