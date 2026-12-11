/**
 * /assistant/log — 动作记录页（2026-12-11）。
 *
 * 独立成页而不是嵌在助手页里：答辩时可以直接跳到这一页回答「智能体在哪、
 * 它做了什么」，不需要先滚动过对话与证据面板。
 */

import { Link } from "react-router-dom";
import { AgentLog } from "../components/AgentLog";
import { useLanguage } from "../app/LanguageContext";
import { useResearch } from "../research/ResearchContext";
import { deriveResearchStage } from "../domain/researchStage";
import "./agent-log-page.css";

export function AgentLogPage() {
  const { language } = useLanguage();
  const zh = language === "zh";
  const t = (cn: string, en: string) => (zh ? cn : en);
  const research = useResearch();
  const stage = research.dataset && research.qualityReport
    ? deriveResearchStage({
        dataset: research.dataset,
        qualityReport: research.qualityReport,
        corrections: research.corrections,
        aspectOverrides: research.aspectOverrides,
        economicScenarios: research.economicScenarios,
        decisionConditions: research.decisionConditions,
      })
    : null;

  return (
    <section className="agent-log-page">
      <header className="agent-log-page__intro">
        <span className="section-kicker">{t("研究助手", "Research assistant")}</span>
        <h1>{t("动作记录", "Action log")}</h1>
        <p>
          {t(
            "这一页回答一个问题：在本次会话里，系统到底自己做了什么。记录只包含确定性程序调用与模型请求，不含推断，也不含对结果的评价。",
            "This page answers one question: what did the system actually do in this session. It lists deterministic program calls and model requests only — no inference, no judgement of the results.",
          )}
        </p>
        {stage && (
          <p className="agent-log-page__stage" data-testid="agent-log-stage">
            {t("当前阶段", "Current stage")}：{zh ? stage.current.titleZh : stage.current.titleEn} ·{" "}
            {t("下一步由你决定，系统不会自行跳转。", "The next step is yours; the system never moves on its own.")}
          </p>
        )}
        <p>
          <Link to="/assistant">{t("← 回到研究助手", "← Back to the research assistant")}</Link>
        </p>
      </header>
      <AgentLog />
    </section>
  );
}
