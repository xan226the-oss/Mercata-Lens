/**
 * Six-stage research state derivation (2026-12-04).
 *
 * Purpose: make the S1–S6 task stages from
 * `docs/graduation/2026-11-02-对话流程与验收清单.md` observable in the product
 * without claiming autonomous orchestration.
 *
 * What this module DOES:
 * - Derives, deterministically and without any model call, where the current
 *   research session stands across S1–S6.
 * - Names the single blocking reason when a stage cannot proceed, and the page
 *   that resolves it.
 *
 * What this module DOES NOT do:
 * - It never moves the user. No navigation, no automatic rollback, no tool
 *   orchestration. The next step is a suggestion the user chooses to take.
 * - It never invents evidence. Every status is read from state the
 *   deterministic modules already own (dataset, quality report, annotations,
 *   corrections, economic scenarios, decision conditions).
 *
 * Boundary wording for defense: state awareness is implemented; autonomous
 * six-state orchestration is not.
 */

import { summarizeAspects, type AspectOverrides } from "./aspects";
import type { PainPointCorrections } from "./painPoints";
import type {
  AnalysisModule,
  EconomicInputs,
  EconomicScenario,
  QualityReport,
  ResearchDataset,
} from "./types";

export type StageId = "S1" | "S2" | "S3" | "S4" | "S5" | "S6";

/**
 * done    — the stage's own exit condition is met by current state.
 * active  — evidence is sufficient; only user authoring is outstanding.
 * blocked — evidence or parameters are missing, so the stage has no basis.
 */
export type StageStatus = "done" | "active" | "blocked";

export interface StageSnapshot {
  id: StageId;
  /** 1-based display order; also used to decide forward vs rollback wording. */
  order: number;
  titleZh: string;
  titleEn: string;
  /** Compact label for the progress strip. */
  shortZh: string;
  shortEn: string;
  status: StageStatus;
  /** Factual one-line reason derived from state. */
  detailZh: string;
  detailEn: string;
  /** Page that resolves this stage when it is not done. */
  nextPath: string;
  pageZh: string;
  pageEn: string;
}

export interface ResearchStageSnapshot {
  stages: StageSnapshot[];
  /** First stage that is not done; S6 when every stage is done. */
  currentId: StageId;
  current: StageSnapshot;
  /** True when the current stage cannot proceed on current evidence. */
  blocked: boolean;
  doneCount: number;
}

export interface StageInput {
  dataset: ResearchDataset | null;
  qualityReport: QualityReport | null;
  aspectOverrides: AspectOverrides;
  corrections: PainPointCorrections;
  economicScenarios: readonly EconomicScenario[];
  decisionConditions: {
    continueConditions: readonly string[];
    pauseConditions: readonly string[];
    stopConditions: readonly string[];
  };
}

const MODULE_LABELS: Record<AnalysisModule, { zh: string; en: string }> = {
  category: { zh: "类目概览", en: "category overview" },
  pain_points: { zh: "客户痛点", en: "pain points" },
  economics: { zh: "经济性", en: "economics" },
  opportunities: { zh: "机会比较", en: "opportunity comparison" },
};

const INPUT_KEYS: (keyof EconomicInputs)[] = [
  "salePriceCents",
  "sourcingCostCents",
  "inboundFreightCents",
  "referralFeeRate",
  "fulfillmentCostCents",
  "advertisingCostCents",
  "returnLossCents",
  "otherCostCents",
];

/** Route order used to tell a forward suggestion from a rollback suggestion. */
export const STAGE_PAGE_ORDER: Record<string, number> = {
  "/": 1,
  "/quality": 2,
  "/category": 3,
  "/pain-points": 4,
  "/opportunities": 5,
  "/decision": 6,
};

function countMissingInputs(scenarios: readonly EconomicScenario[]): number {
  return scenarios.reduce(
    (total, scenario) =>
      total + INPUT_KEYS.filter((key) => scenario.inputs[key] === null).length,
    0,
  );
}

function lockedModules(report: QualityReport): AnalysisModule[] {
  return (Object.keys(report.moduleAvailability) as AnalysisModule[]).filter(
    (module) => report.moduleAvailability[module] === "locked",
  );
}

/**
 * Derive S1–S6 from current session state. Pure: same input, same output.
 * No model call, no side effect, no navigation.
 */
export function deriveResearchStage(input: StageInput): ResearchStageSnapshot {
  const { dataset, qualityReport, aspectOverrides, corrections, economicScenarios, decisionConditions } = input;

  // ---- S1 confirm product and market -------------------------------------
  const s1: StageSnapshot = dataset
    ? {
        id: "S1",
        order: 1,
        titleZh: "确认商品与市场",
        titleEn: "Confirm product and market",
        shortZh: "范围",
        shortEn: "Scope",
        status: "done",
        detailZh: `美国市场 · ${dataset.category} · ${dataset.products.length} 个商品 / ${dataset.reviews.length} 条评论`,
        detailEn: `US market · ${dataset.category} · ${dataset.products.length} products / ${dataset.reviews.length} reviews`,
        nextPath: "/",
        pageZh: "研究项目",
        pageEn: "Research project",
      }
    : {
        id: "S1",
        order: 1,
        titleZh: "确认商品与市场",
        titleEn: "Confirm product and market",
        shortZh: "范围",
        shortEn: "Scope",
        status: "blocked",
        detailZh: "尚未加载有效研究数据，研究范围无法确认。",
        detailEn: "No active research data is loaded, so scope cannot be confirmed.",
        nextPath: "/",
        pageZh: "研究项目",
        pageEn: "Research project",
      };

  // ---- S2 check review data ---------------------------------------------
  const locked = qualityReport ? lockedModules(qualityReport) : [];
  const s2: StageSnapshot = !qualityReport
    ? {
        id: "S2",
        order: 2,
        titleZh: "检查评论数据",
        titleEn: "Check review data",
        shortZh: "数据",
        shortEn: "Data",
        status: "blocked",
        detailZh: "尚未生成数据质量报告。",
        detailEn: "No data quality report has been produced yet.",
        nextPath: "/quality",
        pageZh: "数据质量",
        pageEn: "Data quality",
      }
    : locked.length > 0
      ? {
          id: "S2",
          order: 2,
          titleZh: "检查评论数据",
          titleEn: "Check review data",
          shortZh: "数据",
          shortEn: "Data",
          status: "blocked",
          detailZh: `以下模块未满足证据要求：${locked.map((m) => MODULE_LABELS[m].zh).join("、")}。`,
          detailEn: `These modules do not meet evidence requirements: ${locked.map((m) => MODULE_LABELS[m].en).join(", ")}.`,
          nextPath: "/quality",
          pageZh: "数据质量",
          pageEn: "Data quality",
        }
      : {
          id: "S2",
          order: 2,
          titleZh: "检查评论数据",
          titleEn: "Check review data",
          shortZh: "数据",
          shortEn: "Data",
          status: "done",
          detailZh:
            `有效 ${qualityReport.summary.validProducts} 个商品 / ${qualityReport.summary.validReviews} 条评论` +
            (qualityReport.warnings.length > 0 ? `，${qualityReport.warnings.length} 项警告` : "，无阻塞问题"),
          detailEn:
            `${qualityReport.summary.validProducts} valid products / ${qualityReport.summary.validReviews} valid reviews` +
            (qualityReport.warnings.length > 0 ? `, ${qualityReport.warnings.length} warning(s)` : ", no blocking issues"),
          nextPath: "/quality",
          pageZh: "数据质量",
          pageEn: "Data quality",
        };

  // ---- S3 identify preferences (topic annotations) ----------------------
  const aspects = dataset ? summarizeAspects(dataset, aspectOverrides) : null;
  const manualOverrideCount = Object.keys(aspectOverrides).length;
  const legacyCorrectionCount = Object.keys(corrections).length;
  const s3: StageSnapshot =
    aspects && aspects.annotatedReviewCount > 0
      ? {
          id: "S3",
          order: 3,
          titleZh: "识别用户偏好",
          titleEn: "Identify preferences",
          shortZh: "偏好",
          shortEn: "Preferences",
          status: "done",
          detailZh:
            `已标注 ${aspects.annotatedReviewCount}/${aspects.reviewCount} 条评论` +
            (manualOverrideCount + legacyCorrectionCount > 0
              ? `，人工复核 ${manualOverrideCount + legacyCorrectionCount} 条`
              : "，尚无人工复核"),
          detailEn:
            `${aspects.annotatedReviewCount}/${aspects.reviewCount} reviews annotated` +
            (manualOverrideCount + legacyCorrectionCount > 0
              ? `, ${manualOverrideCount + legacyCorrectionCount} manually reviewed`
              : ", no manual review yet"),
          nextPath: "/pain-points",
          pageZh: "客户痛点",
          pageEn: "Customer pain points",
        }
      : {
          id: "S3",
          order: 3,
          titleZh: "识别用户偏好",
          titleEn: "Identify preferences",
          shortZh: "偏好",
          shortEn: "Preferences",
          status: "blocked",
          detailZh: "当前数据没有主题标注，偏好识别没有依据。",
          detailEn: "The active data carries no topic annotations, so preferences have no basis.",
          nextPath: "/pain-points",
          pageZh: "客户痛点",
          pageEn: "Customer pain points",
        };

  // ---- S4 verify core risks (negative evidence) -------------------------
  const negativeTotal = aspects
    ? aspects.topics.reduce((sum, topic) => sum + topic.negative, 0)
    : 0;
  const negativeTopics = aspects ? aspects.topics.filter((topic) => topic.negative > 0).length : 0;
  const s4: StageSnapshot =
    negativeTotal > 0
      ? {
          id: "S4",
          order: 4,
          titleZh: "核验核心风险",
          titleEn: "Verify core risks",
          shortZh: "风险",
          shortEn: "Risks",
          status: "done",
          detailZh: `负面主题证据 ${negativeTotal} 条，涉及 ${negativeTopics} 个主题；频次不代表严重性。`,
          detailEn: `${negativeTotal} negative topic signals across ${negativeTopics} topics; frequency is not severity.`,
          nextPath: "/pain-points",
          pageZh: "客户痛点",
          pageEn: "Customer pain points",
        }
      : {
          id: "S4",
          order: 4,
          titleZh: "核验核心风险",
          titleEn: "Verify core risks",
          shortZh: "风险",
          shortEn: "Risks",
          status: "blocked",
          detailZh: "当前样本未发现负面主题证据，风险判断没有依据。",
          detailEn: "No negative topic evidence in the active sample, so risk judgment has no basis.",
          nextPath: "/pain-points",
          pageZh: "客户痛点",
          pageEn: "Customer pain points",
        };

  // ---- S5 judge solvability (cost assumptions) --------------------------
  const missingInputs = countMissingInputs(economicScenarios);
  const s5: StageSnapshot =
    missingInputs === 0 && economicScenarios.length > 0
      ? {
          id: "S5",
          order: 5,
          titleZh: "判断可解决性",
          titleEn: "Judge solvability",
          shortZh: "可解性",
          shortEn: "Solvability",
          status: "done",
          detailZh: "三情景成本假设齐备；这些是用户假设，不是市场成本。",
          detailEn: "All three cost scenarios are filled; these are user assumptions, not market costs.",
          nextPath: "/opportunities",
          pageZh: "机会比较",
          pageEn: "Opportunity comparison",
        }
      : {
          id: "S5",
          order: 5,
          titleZh: "判断可解决性",
          titleEn: "Judge solvability",
          shortZh: "可解性",
          shortEn: "Solvability",
          status: "blocked",
          detailZh: `成本假设缺失 ${missingInputs} 项（售价、采购、运费等），可解决性无法计算。`,
          detailEn: `${missingInputs} cost assumption field(s) are missing (price, sourcing, freight…), so solvability cannot be computed.`,
          nextPath: "/opportunities",
          pageZh: "机会比较",
          pageEn: "Opportunity comparison",
        };

  // ---- S6 form conditional judgment -------------------------------------
  const conditionCount =
    decisionConditions.continueConditions.length +
    decisionConditions.pauseConditions.length +
    decisionConditions.stopConditions.length;
  const upstreamIncomplete = [s1, s2, s3, s4, s5].filter((stage) => stage.status !== "done");
  const s6: StageSnapshot =
    upstreamIncomplete.length > 0
      ? {
          id: "S6",
          order: 6,
          titleZh: "形成条件性判断",
          titleEn: "Form conditional judgment",
          shortZh: "判断",
          shortEn: "Judgment",
          status: "blocked",
          detailZh: `上游阶段未完成（${upstreamIncomplete.map((stage) => stage.id).join("、")}），条件判断没有依据。`,
          detailEn: `Upstream stages are incomplete (${upstreamIncomplete.map((stage) => stage.id).join(", ")}), so a conditional judgment has no basis.`,
          nextPath: "/decision",
          pageZh: "决策与验证",
          pageEn: "Decision & validation plan",
        }
      : conditionCount > 0
        ? {
            id: "S6",
            order: 6,
            titleZh: "形成条件性判断",
            titleEn: "Form conditional judgment",
            shortZh: "判断",
            shortEn: "Judgment",
            status: "done",
            detailZh: `已填写 ${conditionCount} 条判断条件；输出仅限继续研究、证据不足或暂缓。`,
            detailEn: `${conditionCount} decision condition(s) authored; output stays limited to continue research, insufficient evidence or pause.`,
            nextPath: "/decision",
            pageZh: "决策与验证",
            pageEn: "Decision & validation plan",
          }
        : {
            id: "S6",
            order: 6,
            titleZh: "形成条件性判断",
            titleEn: "Form conditional judgment",
            shortZh: "判断",
            shortEn: "Judgment",
            status: "active",
            detailZh: "证据已具备，尚未填写继续、暂缓或停止条件。",
            detailEn: "Evidence is in place; no continue, pause or stop conditions have been authored yet.",
            nextPath: "/decision",
            pageZh: "决策与验证",
            pageEn: "Decision & validation plan",
          };

  const stages = [s1, s2, s3, s4, s5, s6];
  const current = stages.find((stage) => stage.status !== "done") ?? s6;
  const doneCount = stages.filter((stage) => stage.status === "done").length;

  return {
    stages,
    currentId: current.id,
    current,
    blocked: current.status === "blocked",
    doneCount,
  };
}
