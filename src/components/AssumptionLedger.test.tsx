import { describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { AssumptionLedger } from "./AssumptionLedger";
import type { OpportunityId, OpportunityScore, RankingResult } from "../domain/opportunities";

const NAMES: Record<OpportunityId, string> = {
  easy_clean: "Easy-clean design",
  quiet_durable: "Quiet and durable design",
  low_consumables: "Low consumables cost design",
};

function completeScore(
  opportunityId: OpportunityId,
  evidence: Partial<Record<"demand" | "supply_gap" | "economics" | "differentiation" | "risk", string[]>>,
): OpportunityScore {
  const dimensions = ["demand", "supply_gap", "economics", "differentiation", "risk"] as const;
  return {
    opportunityId,
    status: "complete",
    total: 60,
    contributions: dimensions.map((dimension) => ({
      dimension,
      value: 60,
      weight: 20,
      contribution: 12,
      evidenceIds: evidence[dimension] ?? [],
      reasoning: "Curated demo assumption.",
      evidenceKind: "assumption" as const,
    })),
    issues: [],
  };
}

const WINNER: RankingResult = {
  status: "winner",
  winnerId: "easy_clean",
  scores: [
    completeScore("easy_clean", {
      demand: ["assumption:easy_clean:demand"],
      supply_gap: ["assumption:easy_clean:supply_gap"],
      economics: ["economics:base", "assumption:easy_clean:economics", "review:r001"],
      differentiation: ["assumption:easy_clean:differentiation"],
      risk: [],
    }),
    completeScore("quiet_durable", { demand: ["assumption:quiet_durable:demand"] }),
    completeScore("low_consumables", {}),
  ],
  issues: [],
};

describe("AssumptionLedger", () => {
  it("lays out one row per hypothesis and one column per dimension", () => {
    render(<AssumptionLedger ranking={WINNER} hypothesisNames={NAMES} />);

    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader")).toHaveLength(6);
    expect(within(table).getByText("Easy-clean design")).toBeInTheDocument();
    expect(within(table).getByText("Quiet and durable design")).toBeInTheDocument();
    expect(within(table).getByText("Low consumables cost design")).toBeInTheDocument();
    expect(within(table).getAllByRole("row")).toHaveLength(4);
  });

  it("marks each cell by the kinds of reference it carries, with counts", () => {
    const { container } = render(<AssumptionLedger ranking={WINNER} hypothesisNames={NAMES} />);

    const rows = container.querySelectorAll("tbody tr");
    // easy_clean / economics carries one economics, one review and one assumption reference.
    const economicsCell = rows[0].querySelectorAll("td")[2];
    expect(economicsCell.querySelectorAll(".assumption-ledger__mark")).toHaveLength(3);
    expect(economicsCell.querySelector(".assumption-ledger__mark--economics")).toHaveTextContent("1");
    expect(economicsCell.querySelector(".assumption-ledger__mark--review")).toHaveTextContent("1");
    expect(economicsCell.querySelector(".assumption-ledger__mark--assumption")).toHaveTextContent("1");

    // easy_clean / risk carries none, so it reads as bare rather than as zero references.
    const riskCell = rows[0].querySelectorAll("td")[4];
    expect(riskCell).toHaveTextContent("No reference");
    expect(riskCell.className).toContain("assumption-ledger__cell--bare");

    // low_consumables has no references at all.
    expect(rows[2].querySelectorAll(".assumption-ledger__cell--bare")).toHaveLength(5);
  });

  it("renders nothing for an incomplete ranking so it cannot imply a result", () => {
    const incomplete: RankingResult = { status: "incomplete", winnerId: null, scores: [], issues: [] };
    const { container } = render(<AssumptionLedger ranking={incomplete} hypothesisNames={NAMES} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("falls back to the raw ID when no display name is known", () => {
    const partial = { easy_clean: "Easy-clean design" } as Record<OpportunityId, string>;
    render(<AssumptionLedger ranking={WINNER} hypothesisNames={partial} />);
    expect(screen.getByText("quiet_durable")).toBeInTheDocument();
  });

  it("makes no ranking or market claim and adds no controls", () => {
    const { container } = render(<AssumptionLedger ranking={WINNER} hypothesisNames={NAMES} />);
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/market share|best price|recommended|sales prediction|purchase advice|bestseller|score/i);
    expect(text).toMatch(/A row with more assumption references is not a weaker hypothesis/);
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(container.querySelectorAll("input, select, textarea")).toHaveLength(0);
  });
});
