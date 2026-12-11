/**
 * 自动重算判定单测 — 2026-12-11。
 *
 * 这一层锁的是「自主」二字的范围：只重算、不跳转、不虚构、不越权。
 * 依赖图与页面里的 useMemo 依赖必须一一对应；表一改，这里就红。
 */

import { describe, expect, it } from "vitest";
import {
  affectedSteps,
  datasetFingerprint,
  downstreamOf,
  planRecompute,
  DependencyGraph,
  STEP_LABELS,
  CHANGE_LABELS,
  type ChangeKind,
  type DerivedStep,
} from "./recompute";

const ALL: DerivedStep[] = ["quality", "category", "pain_points", "opportunities", "decision"];

describe("依赖图", () => {
  it("covers every step, and decision reads every change kind", () => {
    expect([...DependencyGraph.order].sort()).toEqual([...ALL].sort());
    for (const step of ALL) {
      expect(DependencyGraph.source[step].length).toBeGreaterThan(0);
    }
    // The decision report aggregates everything, so it must listen to every change.
    expect([...DependencyGraph.source.decision].sort()).toEqual(Object.keys(CHANGE_LABELS).sort());
  });

  it("keeps the order upstream-to-downstream", () => {
    for (const step of ALL) {
      for (const parent of DependencyGraph.upstream[step]) {
        expect(DependencyGraph.order.indexOf(parent)).toBeLessThan(DependencyGraph.order.indexOf(step));
      }
    }
  });

  it("matches what the pages actually read", () => {
    // Mirrors the useMemo dependencies in OpportunitiesPage / DecisionPage.
    expect(DependencyGraph.source.opportunities).toEqual(["dataset", "phrases", "aspects", "economics", "weights"]);
    expect(DependencyGraph.source.decision).toContain("conditions");
    expect(DependencyGraph.source.category).toEqual(["dataset"]);
  });

  it("never lets a change reach a step that does not read it", () => {
    for (const change of Object.keys(CHANGE_LABELS) as ChangeKind[]) {
      for (const step of affectedSteps(change)) {
        expect(DependencyGraph.source[step]).toContain(change);
      }
    }
  });

  it("lists direct dependants only, not the whole transitive chain", () => {
    expect(downstreamOf("pain_points")).toEqual(["opportunities"]);
    expect(downstreamOf("opportunities")).toEqual(["decision"]);
    expect(downstreamOf("decision")).toEqual([]);
  });
});

describe("planRecompute", () => {
  it("recomputes only steps whose results already exist", () => {
    // Pain points were opened, opportunities never were: nothing downstream to redo.
    const plan = planRecompute("phrases", ["quality", "category", "pain_points"]);
    expect(plan.map((item) => item.step)).toEqual(["pain_points"]);
  });

  it("returns steps in dependency order, never out of order", () => {
    const plan = planRecompute("dataset", ALL);
    expect(plan.map((item) => item.step)).toEqual(ALL);
  });

  it("names the change and the step in every reason", () => {
    const plan = planRecompute("economics", ALL);
    for (const item of plan) {
      expect(item.reasonZh).toContain(CHANGE_LABELS.economics.zh);
      expect(item.reasonZh).toContain(STEP_LABELS[item.step].zh);
      expect(item.reasonEn).toContain(CHANGE_LABELS.economics.en);
    }
  });

  it("does nothing when there is no completed result to recompute", () => {
    expect(planRecompute("dataset", [])).toEqual([]);
  });

  it("collapses a repeated step into one item", () => {
    const plan = planRecompute("aspects", ["pain_points", "pain_points", "decision"]);
    expect(plan.map((item) => item.step)).toEqual(["pain_points", "decision"]);
  });

  it("treats a conditions edit as decision-only", () => {
    expect(planRecompute("conditions", ALL).map((item) => item.step)).toEqual(["decision"]);
  });
});

describe("datasetFingerprint", () => {
  it("distinguishes datasets by structure, not identity", () => {
    const base = { sourceKind: "demo", category: "Cat Water Fountain", products: [1], reviews: [1, 2], importedAt: null };
    expect(datasetFingerprint(base)).toBe(datasetFingerprint({ ...base }));
    expect(datasetFingerprint({ ...base, reviews: [1] })).not.toBe(datasetFingerprint(base));
    expect(datasetFingerprint({ ...base, sourceKind: "user_upload" })).not.toBe(datasetFingerprint(base));
  });

  it("handles an empty dataset", () => {
    expect(datasetFingerprint(null)).toBe("none");
  });
});
