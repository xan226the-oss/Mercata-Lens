/**
 * 动作记录（agent action ledger） — 2026-12-11
 *
 * 解决什么问题：评委问「那它到底自己做了什么」。此前的回答只能指向
 * 代码与文档（状态推导、校验、回退），界面里的人看到的仍是一串报告。
 *
 * 本模块把智能体在一次研究会话里真实执行过的**确定性工具调用**记录成
 * 可逐条核对的事件，每条带：调用的工具、输入、输出、判定结果、耗时、
 * 执行阶段，以及拒绝/失效的原因。只登记接口，不虚构事件 —— 页面在这些
 * 事件真正发生时调用，没有任何事件时页面必须说明「没有记录」。
 *
 * 何谓确定性工具：纯函数或受控网关，没有模型参与判断，结果可复现。
 * 与模型回答的区别：模型解释是**候选**，需要人工抽查原文；工具结论是
 * **可复算的结果**，但仍不是市场事实。
 *
 * 本模块不做：不统计「智能体自主决策次数」，不推断，不生成文案结论。
 */

/** 六阶段编号，与 `src/domain/researchStage.ts` 的 StageId 对齐。 */
export type LedgerStage = "S1" | "S2" | "S3" | "S4" | "S5" | "S6";

/** 工具分类，决定图例与筛选口径。 */
export type LedgerTool =
  /** 识别（把原文映射到受控目录），模型候选 */
  | "aspect_tagging"
  /** 规则匹配（固定短语表 + 否定守卫），确定性 */
  | "phrase_rules"
  /** 证据门禁（数据可用性检查），确定性 */
  | "evidence_gate"
  /** 引用校验（来源与范围核对），确定性 */
  | "citation_check"
  /** 范围转述（不生成市场结论），确定性 */
  | "scope_notice"
  /**
   * 自动重算（上游输入变化 → 系统自行判定过期的下游结果并重跑）。
   * 2026-12-11：唯一一类由**数据变化**而非用户点击触发的调用。
   */
  | "auto_recompute";

/** 判定结果。gate_* 只用于记录「拦截」事实，不代表质量结论。 */
export type LedgerOutcome =
  /** 接受并写入当前会话状态 */
  | "accepted"
  /** 被拒绝 —— 原因必须写明（校验失败、越界引用、含数字等） */
  | "rejected"
  /** 证据不足，未生成结论 */
  | "insufficient"
  /** 人工修正后重新计算 */
  | "corrected"
  /** 因研究数据或标签变更而失效 */
  | "invalidated";

/** 一条可核对的动作记录。字段刻意保持「输入—输出」形状，便于答辩逐条念。 */
export interface LedgerEntry {
  /** 本会话内稳定序号，从 1 开始，界面按序展示。 */
  seq: number;
  /** 发生时刻，ISO 8601。用于回答「什么时候发生的」。 */
  at: string;
  stage: LedgerStage;
  tool: LedgerTool;
  /** 一行说明这次调用做了什么（现在时，不含结论形容词）。 */
  actionZh: string;
  actionEn: string;
  /** 调用对象：评论 ID、样本标识、问题摘要等。不含自由文本。 */
  targetZh: string;
  targetEn: string;
  /** 输出摘要：数字必须来自程序计算结果。 */
  outputZh: string;
  outputEn: string;
  outcome: LedgerOutcome;
  /** 拒绝/失效时的原因。accepted 时为 null。 */
  reasonZh: string | null;
  reasonEn: string | null;
  /** 本次调用耗时（毫秒）。纯函数通常 < 1ms，模型识别为真实往返耗时。 */
  durationMs: number;
}

/** 创建一条记录的入参；seq 与 at 由记录器填写，调用方不手写时间。 */
export type LedgerDraft = Omit<LedgerEntry, "seq" | "at">;

/** 记录的硬上限：超出后丢弃最早的记录，避免长会话无限增长。 */
export const LEDGER_LIMIT = 200;

/**
 * 会话级记录器。纯内存、无持久化 —— 刷新即清空，与当前会话数据的
 * 生命周期一致（研究数据本身也不持久化）。
 */
export interface Ledger {
  record(draft: LedgerDraft): LedgerEntry;
  entries(): readonly LedgerEntry[];
  /** 按工具与结果统计的行数，只做求和；不做推断。 */
  counts(): { tool: Record<LedgerTool, number>; outcome: Record<LedgerOutcome, number> };
  /**
   * 复制一份指向同一日志的快照，供 React 更新状态用：实例身份变化触发重渲染，
   * 序号与历史记录都保留在原闭包里（不复制、不重置）。
   */
  snapshot(): Ledger;
}

/** 工具的中英文名与「确定性/模型」属性，界面图例与答辩口径同源。 */
export const TOOL_LABELS: Record<
  LedgerTool,
  { zh: string; en: string; kindZh: string; kindEn: string; model: boolean }
> = {
  aspect_tagging: {
    zh: "主题识别",
    en: "Aspect tagging",
    kindZh: "模型候选（需人工确认）",
    kindEn: "Model candidate (needs human confirmation)",
    model: true,
  },
  phrase_rules: {
    zh: "短语规则匹配",
    en: "Phrase rules",
    kindZh: "确定性",
    kindEn: "Deterministic",
    model: false,
  },
  evidence_gate: {
    zh: "证据门禁",
    en: "Evidence gate",
    kindZh: "确定性",
    kindEn: "Deterministic",
    model: false,
  },
  citation_check: {
    zh: "引用校验",
    en: "Citation check",
    kindZh: "确定性",
    kindEn: "Deterministic",
    model: false,
  },
  scope_notice: {
    zh: "范围转述",
    en: "Scope notice",
    kindZh: "确定性",
    kindEn: "Deterministic",
    model: false,
  },
  auto_recompute: {
    zh: "自动重算",
    en: "Automatic recompute",
    kindZh: "确定性（由输入变化触发）",
    kindEn: "Deterministic (triggered by input change)",
    model: false,
  },
};

/** 结果的展示名。语义刻意保持中性：rejected 不是「做错了」，是「被拦住了」。 */
export const OUTCOME_LABELS: Record<LedgerOutcome, { zh: string; en: string }> = {
  accepted: { zh: "已接受", en: "Accepted" },
  rejected: { zh: "已拒绝", en: "Rejected" },
  insufficient: { zh: "证据不足", en: "Insufficient" },
  corrected: { zh: "人工修正后重算", en: "Recalculated" },
  invalidated: { zh: "已失效", en: "Invalidated" },
};

/**
 * 建一个记录器。`now` 与 `at` 可注入，便于测试得到确定序号与时间，
 * 避免测试里出现真实时钟抖动。
 */
export function createLedger(options: { now?: () => number; limit?: number } = {}): Ledger {
  const now = options.now ?? Date.now;
  const limit = options.limit ?? LEDGER_LIMIT;
  const log: LedgerEntry[] = [];
  let seq = 0;

  return {
    record(draft) {
      seq += 1;
      const entry: LedgerEntry = { ...draft, seq, at: new Date(now()).toISOString() };
      log.push(entry);
      if (log.length > limit) log.splice(0, log.length - limit);
      return entry;
    },
    entries() {
      return log;
    },
    counts() {
      const tool = Object.fromEntries(
        (Object.keys(TOOL_LABELS) as LedgerTool[]).map((id) => [id, 0]),
      ) as Record<LedgerTool, number>;
      const outcome = Object.fromEntries(
        (Object.keys(OUTCOME_LABELS) as LedgerOutcome[]).map((id) => [id, 0]),
      ) as Record<LedgerOutcome, number>;
      for (const entry of log) {
        tool[entry.tool] += 1;
        outcome[entry.outcome] += 1;
      }
      return { tool, outcome };
    },
    snapshot() {
      // Same closures, new identity — cheap, and it keeps sequence numbering intact.
      return { record: this.record, entries: this.entries, counts: this.counts, snapshot: this.snapshot };
    },
  };
}
