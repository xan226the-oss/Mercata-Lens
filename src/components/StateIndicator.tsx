/**
 * StateIndicator: the visible half of the six-stage model (2026-12-04).
 *
 * Shows which of S1–S6 the session currently satisfies, the single reason a
 * stage cannot proceed, and the page that resolves it. It reads state only —
 * it never navigates on its own, never calls a model, and never changes
 * research data. The next step is a link the user chooses to follow.
 *
 * Boundary: state awareness is implemented; autonomous six-state
 * orchestration is not. Keep this sentence true when editing copy.
 */

import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { useLanguage } from "../app/LanguageContext";
import { useResearch } from "../research/ResearchContext";
import {
  deriveResearchStage,
  STAGE_PAGE_ORDER,
  type StageStatus,
} from "../domain/researchStage";
import "./stage.css";

const STATUS_LABEL: Record<StageStatus, { zh: string; en: string }> = {
  done: { zh: "已完成", en: "Done" },
  active: { zh: "待填写", en: "To author" },
  blocked: { zh: "缺依据", en: "Blocked" },
};

export function StateIndicator() {
  const {
    dataset,
    qualityReport,
    aspectOverrides,
    corrections,
    economicScenarios,
    decisionConditions,
  } = useResearch();
  const { language } = useLanguage();
  const location = useLocation();
  const zh = language === "zh";

  const snapshot = useMemo(
    () =>
      deriveResearchStage({
        dataset,
        qualityReport,
        aspectOverrides,
        corrections,
        economicScenarios,
        decisionConditions,
      }),
    [dataset, qualityReport, aspectOverrides, corrections, economicScenarios, decisionConditions],
  );

  const { current, stages } = snapshot;
  const allDone = snapshot.doneCount === stages.length;
  const pageOrder = STAGE_PAGE_ORDER[location.pathname] ?? 0;
  // A suggestion is a rollback when the blocking stage sits upstream of the page in view.
  const isRollback = pageOrder > 0 && current.order < pageOrder;
  const showNext = !allDone && location.pathname !== current.nextPath;

  return (
    <nav
      className="stage-bar"
      aria-label={zh ? "研究阶段进度" : "Research stage progress"}
      data-testid="stage-indicator"
      title={zh
        ? "系统只提示下一步，不会替你跳转；阶段状态由确定性程序推导。"
        : "The system only suggests the next step and never moves you; stage status is derived deterministically."}
    >
      <ol className="stage-bar__steps">
        {stages.map((stage) => (
          <li
            key={stage.id}
            className={`stage-bar__step stage-bar__step--${stage.status}${
              stage.id === snapshot.currentId ? " stage-bar__step--current" : ""
            }`}
            data-testid={`stage-${stage.id}`}
            data-status={stage.status}
            aria-current={stage.id === snapshot.currentId ? "step" : undefined}
          >
            <span className="stage-bar__num" aria-hidden="true">{stage.order}</span>
            <span className="stage-bar__short">{zh ? stage.shortZh : stage.shortEn}</span>
            <span className="stage-bar__sr">
              {zh
                ? `${stage.id} ${stage.titleZh}：${STATUS_LABEL[stage.status].zh}`
                : `${stage.id} ${stage.titleEn}: ${STATUS_LABEL[stage.status].en}`}
            </span>
          </li>
        ))}
      </ol>

      <div className="stage-bar__now" role="status">
        <span className={`stage-bar__chip stage-bar__chip--${current.status}`} data-testid="stage-current">
          {allDone
            ? zh ? "六阶段齐备" : "All six stages in place"
            : `${current.id} · ${zh ? STATUS_LABEL[current.status].zh : STATUS_LABEL[current.status].en}`}
        </span>
        <span className="stage-bar__detail" data-testid="stage-detail">
          {zh ? current.detailZh : current.detailEn}
        </span>
        {showNext && (
          <Link className="stage-bar__next" to={current.nextPath} data-testid="stage-next">
            {isRollback
              ? zh ? `回到「${current.pageZh}」` : `Return to "${current.pageEn}"`
              : zh ? `前往「${current.pageZh}」` : `Go to "${current.pageEn}"`}
          </Link>
        )}
      </div>
    </nav>
  );
}
