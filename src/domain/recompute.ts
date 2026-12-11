/**
 * 自动重算（automatic recompute） — 2026-12-11
 *
 * 解决什么问题：此前所有分析都只在页面渲染时按需计算，数据或标签一变，没有
 * 任何东西主动重跑。评委追问「那它到底自己做了什么」时，界面能指出的只有
 * 用户点击触发的调用。
 *
 * 本模块补上**唯一一处可以诚实地称为「自主」的行为**：会话里上游输入变化后，
 * 系统自己判定哪些下游结果已经过期、需要重算，并为每一项写明依据。
 *
 * 边界（答辩必须说清，写在这里以免日后被夸大）：
 * - 触发是**数据变化**，不是模型推理，也不需要用户点击。
 * - 判定是纯函数 `planRecompute`：输入变化 → 受影响范围，可复现、可核对。
 * - **不自动跳转页面**：页面仍由用户自己走。
 * - 只在**结果已经存在**时才重算。从未算过的东西不叫重算，也不登记。
 * - 重算之后的数值由既有确定性模块给出；本模块不新增任何业务计算。
 */

/**
 * 下游结果的种类。顺序即依赖顺序：越靠后越依赖前面。
 * 这里的顺序同时就是自动重算的执行顺序，见 `DependencyGraph.order`。
 */
export type DerivedStep = "quality" | "category" | "pain_points" | "opportunities" | "decision";

/** 一次可重算单元的说明，用于界面与记录。 */
export const STEP_LABELS: Record<DerivedStep, { zh: string; en: string }> = {
  quality: { zh: "数据质量检查", en: "Data quality check" },
  category: { zh: "类目描述统计", en: "Category descriptive statistics" },
  pain_points: { zh: "痛点规则统计", en: "Pain-point rule statistics" },
  opportunities: { zh: "机会排序与贡献", en: "Opportunity ranking and contribution" },
  decision: { zh: "结论与验证计划", en: "Decision and validation plan" },
};

/** 数据或标签变化的种类；不同变化影响不同步骤，判定要能说出是哪一种。 */
export type ChangeKind = "dataset" | "phrases" | "aspects" | "economics" | "weights" | "conditions";

export const CHANGE_LABELS: Record<ChangeKind, { zh: string; en: string }> = {
  dataset: { zh: "研究数据被替换", en: "Research data replaced" },
  phrases: { zh: "规则标签被人工修正", en: "Rule labels corrected by hand" },
  aspects: { zh: "主题标注被人工修正", en: "Aspect annotations corrected by hand" },
  economics: { zh: "成本假设被修改", en: "Cost assumptions edited" },
  weights: { zh: "机会权重被调整", en: "Opportunity weights changed" },
  conditions: { zh: "验证条件被填写", en: "Validation conditions authored" },
};

/**
 * 依赖图的全部知识。答辩时它就是「编排规则」的完整内容——它很短，正因为短，
 * 才敢说自己不是黑箱。改动这张表必须同时改 `recompute.test.ts` 的对照断言。
 */
export const DependencyGraph: {
  order: readonly DerivedStep[];
  upstream: Record<DerivedStep, readonly DerivedStep[]>;
  source: Record<DerivedStep, readonly ChangeKind[]>;
} = {
  order: ["quality", "category", "pain_points", "opportunities", "decision"],
  upstream: {
    quality: [],
    category: ["quality"],
    pain_points: ["quality"],
    opportunities: ["category", "pain_points"],
    decision: ["opportunities"],
  },
  // 每一种下游结果真正读到的输入。与页面里的 useMemo 依赖一一对应，不是推测。
  source: {
    quality: ["dataset"],
    category: ["dataset"],
    pain_points: ["dataset", "phrases", "aspects"],
    // OpportunitiesPage / DecisionPage 都读 aspectPainPoints(dataset, aspectOverrides)
    // 与 corrections，所以主题标注与规则标签都会改它们。
    opportunities: ["dataset", "phrases", "aspects", "economics", "weights"],
    decision: ["dataset", "phrases", "aspects", "economics", "weights", "conditions"],
  },
};

/** 某个变化影响哪些步骤，按 `DependencyGraph.order` 排序后返回。 */
export function affectedSteps(change: ChangeKind): DerivedStep[] {
  return DependencyGraph.order.filter((step) => DependencyGraph.source[step].includes(change));
}

/** 一个待重算步骤，带「为什么」——每条都要能对得上依赖图里的一行。 */
export interface RecomputeItem {
  step: DerivedStep;
  reasonZh: string;
  reasonEn: string;
}

/**
 * 判定这次变化需要重算哪些步骤。
 *
 * @param change 发生了什么变化
 * @param alreadyComputed 本会话里已经产生过结果的步骤；没算过的不重算
 */
export function planRecompute(
  change: ChangeKind,
  alreadyComputed: readonly DerivedStep[],
): RecomputeItem[] {
  const computed = new Set(alreadyComputed);
  const changeZh = CHANGE_LABELS[change].zh;
  const changeEn = CHANGE_LABELS[change].en;
  return affectedSteps(change)
    .filter((step) => computed.has(step))
    .map((step) => ({
      step,
      reasonZh: `${changeZh}；${STEP_LABELS[step].zh}读取该输入，已重算`,
      reasonEn: `${changeEn}; ${STEP_LABELS[step].en} reads it and was recomputed`,
    }));
}

/**
 * 上游结果变了，它自己的下游是否也要重算（先重上游、再重下游的顺序由调用方保证）。
 */
export function downstreamOf(step: DerivedStep): DerivedStep[] {
  return DependencyGraph.order.filter((candidate) => DependencyGraph.upstream[candidate].includes(step));
}

/**
 * 数据指纹：判断「研究数据是否真换了」，而不是按对象身份判断。
 * 只用结构与计数，不读评论正文，避免产生大字符串。
 */
export function datasetFingerprint(dataset: {
  sourceKind: string;
  category?: string | null;
  products: readonly unknown[];
  reviews: readonly unknown[];
  importedAt?: string | null;
} | null): string {
  if (!dataset) return "none";
  return [
    dataset.sourceKind,
    dataset.category ?? "-",
    dataset.products.length,
    dataset.reviews.length,
    dataset.importedAt ?? "-",
  ].join("|");
}

/** 自动重算的默认开关：开启。关掉后只提示「已过期」，不重算。 */
export const RECOMPUTE_DEFAULT_ENABLED = true;
