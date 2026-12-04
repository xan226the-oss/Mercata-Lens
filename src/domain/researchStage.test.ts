/**
 * Six-stage derivation tests (2026-12-04).
 * These lock the honest boundary: state is derived from deterministic inputs,
 * blocked stages name a reason, and nothing here moves the user.
 */

import { describe, expect, it } from "vitest";
import { deriveResearchStage, type StageInput } from "./researchStage";
import { buildTestDataset } from "../fixtures/testDataset";
import { createEconomicScenarios } from "../data/economicScenarios";
import type { AspectOverrides } from "./aspects";
import type { QualityReport } from "./types";

const dataset = buildTestDataset();

const availableQuality: QualityReport = {
  blockingIssues: [],
  warnings: [],
  moduleAvailability: {
    category: "available",
    pain_points: "available",
    economics: "available",
    opportunities: "available",
  },
  summary: { validProducts: 3, validReviews: 4, duplicateProducts: 0, duplicateReviews: 0 },
};

/** One valid manual annotation: evidence must be a verbatim substring of the review text. */
const negativeOverride: AspectOverrides = {
  r002: {
    annotations: [
      {
        topic: "清洗便利性",
        sentiment: "负面",
        evidence: "Hard to clean corners.",
        reason: "Test annotation with verbatim evidence.",
      },
    ],
    reason: "Test correction reason.",
    source: "manual",
  },
};

function input(overrides: Partial<StageInput> = {}): StageInput {
  return {
    dataset,
    qualityReport: availableQuality,
    aspectOverrides: {},
    corrections: {},
    economicScenarios: createEconomicScenarios("demo"),
    decisionConditions: { continueConditions: [], pauseConditions: [], stopConditions: [] },
    ...overrides,
  };
}

function statusOf(result: ReturnType<typeof deriveResearchStage>, id: string) {
  return result.stages.find((stage) => stage.id === id)?.status;
}

describe("deriveResearchStage", () => {
  it("blocks S1 and reports no data when no dataset is loaded", () => {
    const result = deriveResearchStage(input({ dataset: null, qualityReport: null }));
    expect(result.currentId).toBe("S1");
    expect(result.blocked).toBe(true);
    expect(result.current.detailEn).toMatch(/No active research data/);
    expect(result.current.nextPath).toBe("/");
  });

  it("blocks S2 and names the locked modules when evidence requirements fail", () => {
    const result = deriveResearchStage(
      input({
        qualityReport: {
          ...availableQuality,
          moduleAvailability: { ...availableQuality.moduleAvailability, opportunities: "locked" },
        },
      }),
    );
    expect(statusOf(result, "S2")).toBe("blocked");
    expect(result.currentId).toBe("S2");
    expect(result.current.detailEn).toMatch(/opportunity comparison/);
    expect(result.current.nextPath).toBe("/quality");
  });

  it("blocks S3 when the active data carries no topic annotations", () => {
    const result = deriveResearchStage(input());
    expect(statusOf(result, "S1")).toBe("done");
    expect(statusOf(result, "S2")).toBe("done");
    expect(statusOf(result, "S3")).toBe("blocked");
    expect(result.currentId).toBe("S3");
    expect(result.current.nextPath).toBe("/pain-points");
  });

  it("marks S3 and S4 done once annotated negative evidence exists", () => {
    const result = deriveResearchStage(input({ aspectOverrides: negativeOverride }));
    expect(statusOf(result, "S3")).toBe("done");
    expect(statusOf(result, "S4")).toBe("done");
    expect(result.stages.find((stage) => stage.id === "S3")?.detailZh).toMatch(/人工复核 1 条/);
  });

  it("blocks S5 and counts missing cost assumptions for uploaded data", () => {
    const result = deriveResearchStage(
      input({ aspectOverrides: negativeOverride, economicScenarios: createEconomicScenarios("user_upload") }),
    );
    expect(statusOf(result, "S5")).toBe("blocked");
    expect(result.currentId).toBe("S5");
    expect(result.current.detailEn).toMatch(/cost assumption field\(s\) are missing/);
    expect(result.current.nextPath).toBe("/opportunities");
  });

  it("leaves S6 active — not blocked — when only user conditions are outstanding", () => {
    const result = deriveResearchStage(input({ aspectOverrides: negativeOverride }));
    expect(statusOf(result, "S6")).toBe("active");
    expect(result.currentId).toBe("S6");
    expect(result.blocked).toBe(false);
    expect(result.current.nextPath).toBe("/decision");
  });

  it("blocks S6 while any upstream stage is incomplete", () => {
    const result = deriveResearchStage(input());
    expect(statusOf(result, "S6")).toBe("blocked");
    expect(result.stages.find((stage) => stage.id === "S6")?.detailEn).toMatch(/Upstream stages are incomplete/);
  });

  it("completes all six stages when conditions are authored on complete evidence", () => {
    const result = deriveResearchStage(
      input({
        aspectOverrides: negativeOverride,
        decisionConditions: { continueConditions: ["supplier confirms spare filters"], pauseConditions: [], stopConditions: [] },
      }),
    );
    expect(result.doneCount).toBe(6);
    expect(result.currentId).toBe("S6");
    expect(result.blocked).toBe(false);
    expect(result.current.detailEn).toMatch(/1 decision condition\(s\) authored/);
  });

  it("is pure: repeated calls agree and the input is not mutated", () => {
    const stageInput = input({ aspectOverrides: negativeOverride });
    const snapshot = JSON.stringify(stageInput);
    const first = deriveResearchStage(stageInput);
    const second = deriveResearchStage(stageInput);
    expect(first).toEqual(second);
    expect(JSON.stringify(stageInput)).toBe(snapshot);
  });
});
