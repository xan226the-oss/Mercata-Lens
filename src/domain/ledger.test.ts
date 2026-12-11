/**
 * 动作记录（ledger）单测 — 2026-12-11。
 *
 * 这一层锁的是答辩口径：记录必须是可核对的调用事实，不能变成营销式计数。
 * 因此测试重点在「序号连续、上限生效、计数只做求和、被拦下的也留痕」。
 */

import { describe, expect, it } from "vitest";
import { createLedger, LEDGER_LIMIT, OUTCOME_LABELS, TOOL_LABELS, type LedgerDraft } from "./ledger";

const draft = (over: Partial<LedgerDraft> = {}): LedgerDraft => ({
  stage: "S3",
  tool: "phrase_rules",
  actionZh: "按固定短语表匹配",
  actionEn: "Match with fixed phrase rules",
  targetZh: "规则集 1.0.0",
  targetEn: "Ruleset 1.0.0",
  outputZh: "7 个标签",
  outputEn: "7 labels",
  outcome: "accepted",
  reasonZh: null,
  reasonEn: null,
  durationMs: 0.4,
  ...over,
});

describe("createLedger", () => {
  it("assigns contiguous sequence numbers starting at 1", () => {
    const ledger = createLedger();
    ledger.record(draft());
    ledger.record(draft());
    ledger.record(draft());
    expect(ledger.entries().map((entry) => entry.seq)).toEqual([1, 2, 3]);
  });

  it("stamps time from the injected clock, not from wall time", () => {
    const ledger = createLedger({ now: () => Date.UTC(2026, 11, 11, 1, 47) });
    const entry = ledger.record(draft());
    expect(entry.at).toBe("2026-12-11T01:47:00.000Z");
  });

  it("keeps rejections and stale entries — a gate that never says no proves nothing", () => {
    const ledger = createLedger();
    ledger.record(draft({ outcome: "rejected", reasonZh: "未通过原文校验", reasonEn: "Failed verbatim check" }));
    ledger.record(draft({ tool: "aspect_tagging", outcome: "invalidated", reasonZh: "数据已变更", reasonEn: "Data changed" }));
    expect(ledger.entries().map((entry) => entry.outcome)).toEqual(["rejected", "invalidated"]);
    expect(ledger.entries()[0].reasonZh).toBe("未通过原文校验");
  });

  it("drops the oldest entries past the limit but keeps numbering monotonic", () => {
    const ledger = createLedger({ limit: 3 });
    for (let index = 0; index < 5; index += 1) ledger.record(draft());
    expect(ledger.entries().map((entry) => entry.seq)).toEqual([3, 4, 5]);
  });

  it("never exceeds the default limit in a long session", () => {
    const ledger = createLedger();
    for (let index = 0; index < LEDGER_LIMIT + 12; index += 1) ledger.record(draft());
    expect(ledger.entries()).toHaveLength(LEDGER_LIMIT);
    expect(ledger.entries().at(-1)?.seq).toBe(LEDGER_LIMIT + 12);
  });

  it("counts tools and outcomes by summation only, including zero buckets", () => {
    const ledger = createLedger();
    ledger.record(draft({ tool: "evidence_gate", outcome: "accepted" }));
    ledger.record(draft({ tool: "aspect_tagging", outcome: "rejected" }));
    const counts = ledger.counts();
    expect(counts.tool.evidence_gate).toBe(1);
    expect(counts.tool.aspect_tagging).toBe(1);
    expect(counts.tool.citation_check).toBe(0);
    expect(counts.outcome.rejected).toBe(1);
    expect(counts.outcome.corrected).toBe(0);
    expect(Object.keys(counts.tool)).toHaveLength(Object.keys(TOOL_LABELS).length);
    expect(Object.keys(counts.outcome)).toHaveLength(Object.keys(OUTCOME_LABELS).length);
  });

  it("labels every tool with whether a model is involved", () => {
    const modelTools = Object.entries(TOOL_LABELS)
      .filter(([, label]) => label.model)
      .map(([id]) => id);
    // Only aspect tagging involves a model; everything else must remain deterministic
    // so the defence answer "deterministic tools, model only as a candidate" stays true.
    expect(modelTools).toEqual(["aspect_tagging"]);
  });
});
