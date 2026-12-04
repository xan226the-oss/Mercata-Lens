/**
 * StateIndicator component tests (2026-12-04).
 * The research context is mocked so each stage state can be exercised without
 * loading data. What matters here: the strip names the current stage, gives one
 * reason, and only ever offers a link — it never navigates by itself.
 */

import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { StateIndicator } from "./StateIndicator";
import { buildTestDataset } from "../fixtures/testDataset";
import { createEconomicScenarios } from "../data/economicScenarios";
import type { AspectOverrides } from "../domain/aspects";
import type { QualityReport } from "../domain/types";

const { researchValue } = vi.hoisted(() => ({
  researchValue: {
    dataset: null as unknown,
    qualityReport: null as unknown,
    aspectOverrides: {} as Record<string, unknown>,
    corrections: {} as Record<string, unknown>,
    economicScenarios: [] as unknown[],
    decisionConditions: {
      continueConditions: [] as string[],
      pauseConditions: [] as string[],
      stopConditions: [] as string[],
    },
  },
}));

vi.mock("../research/ResearchContext", () => ({ useResearch: () => researchValue }));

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

function setState(partial: Partial<typeof researchValue>) {
  Object.assign(researchValue, {
    dataset,
    qualityReport: availableQuality,
    aspectOverrides: {},
    corrections: {},
    economicScenarios: createEconomicScenarios("demo"),
    decisionConditions: { continueConditions: [], pauseConditions: [], stopConditions: [] },
    ...partial,
  });
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <StateIndicator />
    </MemoryRouter>,
  );
}

describe("StateIndicator", () => {
  it("renders six stage markers and marks the current one", () => {
    setState({});
    renderAt("/");
    expect(screen.getByTestId("stage-indicator")).toBeInTheDocument();
    for (const id of ["S1", "S2", "S3", "S4", "S5", "S6"]) {
      expect(screen.getByTestId(`stage-${id}`)).toBeInTheDocument();
    }
    const current = screen.getByTestId("stage-S3");
    expect(current).toHaveAttribute("data-status", "blocked");
    expect(current).toHaveAttribute("aria-current", "step");
    expect(screen.getByTestId("stage-current")).toHaveTextContent("S3 · Blocked");
    expect(screen.getByTestId("stage-detail")).toHaveTextContent(/no topic annotations/i);
  });

  it("offers a forward link when the blocking stage is downstream of the page in view", () => {
    setState({});
    renderAt("/");
    expect(screen.getByTestId("stage-next")).toHaveTextContent('Go to "Customer pain points"');
  });

  it("uses rollback wording when the blocking stage sits upstream", () => {
    setState({
      qualityReport: {
        ...availableQuality,
        moduleAvailability: { ...availableQuality.moduleAvailability, opportunities: "locked" },
      },
    });
    renderAt("/decision");
    expect(screen.getByTestId("stage-current")).toHaveTextContent("S2 · Blocked");
    expect(screen.getByTestId("stage-next")).toHaveTextContent('Return to "Data quality"');
  });

  it("hides the next link when the user is already on the resolving page", () => {
    setState({
      qualityReport: {
        ...availableQuality,
        moduleAvailability: { ...availableQuality.moduleAvailability, opportunities: "locked" },
      },
    });
    renderAt("/quality");
    expect(screen.queryByTestId("stage-next")).not.toBeInTheDocument();
  });

  it("reports a complete session without offering a next step", () => {
    setState({
      aspectOverrides: negativeOverride as unknown as Record<string, unknown>,
      decisionConditions: { continueConditions: ["supplier confirms spare filters"], pauseConditions: [], stopConditions: [] },
    });
    renderAt("/decision");
    expect(screen.getByTestId("stage-current")).toHaveTextContent("All six stages in place");
    expect(screen.queryByTestId("stage-next")).not.toBeInTheDocument();
  });
});
