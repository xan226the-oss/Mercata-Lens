/**
 * SidebarProgress: compact six-stage progress for the sidebar (2026-12-04).
 *
 * Deliberately minimal: six segments plus a count. The reason text and the next
 * step stay in the stage indicator at the top of the workspace — repeating them
 * here would be the noise the narrative-layer pass removed.
 */

import { useMemo } from "react";
import { useLanguage } from "../app/LanguageContext";
import { useResearch } from "../research/ResearchContext";
import { deriveResearchStage } from "../domain/researchStage";

export function SidebarProgress() {
  const { dataset, qualityReport, aspectOverrides, corrections, economicScenarios, decisionConditions } = useResearch();
  const { language } = useLanguage();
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

  return (
    <div className="sidebar-progress" data-testid="sidebar-progress">
      <div className="sidebar-progress__row">
        <span className="sidebar-progress__label">{zh ? "研究阶段" : "Research stages"}</span>
        <span className="sidebar-progress__count" data-testid="sidebar-progress-count">
          {snapshot.doneCount} / {snapshot.stages.length}
        </span>
      </div>
      <div className="sidebar-progress__bar" aria-hidden="true">
        {snapshot.stages.map((stage) => (
          <span key={stage.id} className={`sidebar-progress__seg sidebar-progress__seg--${stage.status}`} />
        ))}
      </div>
    </div>
  );
}
