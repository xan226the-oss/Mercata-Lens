import { describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { EvidenceBalance } from "./EvidenceBalance";

const SUPPORT = [
  "review:r001",
  "review:r011",
  "review:r037",
  "economics:base",
  "assumption:easy_clean:demand",
  "assumption:quiet_durable:demand",
  "assumption:low_consumables:demand",
];
const OPPOSITION = ["assumption:easy_clean:risk", "assumption:quiet_durable:risk", "assumption:low_consumables:risk"];

describe("EvidenceBalance", () => {
  it("splits each side by evidence kind and counts match the ID lists exactly", () => {
    render(<EvidenceBalance supportEvidenceIds={SUPPORT} oppositionEvidenceIds={OPPOSITION} />);

    const support = screen.getByTestId("evidence-balance-support");
    expect(within(support).getByText("Support evidence")).toBeInTheDocument();
    expect(within(support).getByText("7 references")).toBeInTheDocument();
    const supportLegend = within(support).getAllByRole("listitem");
    expect(supportLegend).toHaveLength(3);
    expect(supportLegend[0]).toHaveTextContent("Review record");
    expect(supportLegend[0]).toHaveTextContent("3");
    expect(supportLegend[1]).toHaveTextContent("Economics scenario");
    expect(supportLegend[1]).toHaveTextContent("1");
    expect(supportLegend[2]).toHaveTextContent("Stated assumption");
    expect(supportLegend[2]).toHaveTextContent("3");

    const opposition = screen.getByTestId("evidence-balance-opposition");
    expect(within(opposition).getByText("3 references")).toBeInTheDocument();
    const oppositionLegend = within(opposition).getAllByRole("listitem");
    expect(oppositionLegend[0]).toHaveTextContent("0");
    expect(oppositionLegend[2]).toHaveTextContent("3");
  });

  it("sizes segments by count and marks zero-count kinds as empty", () => {
    const { container } = render(<EvidenceBalance supportEvidenceIds={SUPPORT} oppositionEvidenceIds={OPPOSITION} />);

    const supportSegs = container.querySelectorAll<HTMLElement>(
      '[data-testid="evidence-balance-support"] .evidence-balance__seg',
    );
    expect(supportSegs).toHaveLength(3);
    expect(supportSegs[0].style.flexGrow).toBe("3");
    expect(supportSegs[1].style.flexGrow).toBe("1");
    expect(supportSegs[2].style.flexGrow).toBe("3");

    // Only the assumption kind has segments on the opposition side.
    const oppositionSegs = container.querySelectorAll(
      '[data-testid="evidence-balance-opposition"] .evidence-balance__seg',
    );
    expect(oppositionSegs).toHaveLength(1);

    const emptyItems = container.querySelectorAll(".evidence-balance__legend li.is-empty");
    expect(emptyItems).toHaveLength(2);
  });

  it("names the all-assumption opposition case instead of leaving it implicit", () => {
    render(<EvidenceBalance supportEvidenceIds={SUPPORT} oppositionEvidenceIds={OPPOSITION} />);
    const note = screen.getByTestId("evidence-balance-note");
    expect(note).toHaveTextContent(/Every opposition reference in this record is a stated assumption/);
    expect(note).toHaveTextContent(/not as observed counter-evidence/);
  });

  it("stays silent when the opposition does contain observed evidence", () => {
    render(<EvidenceBalance supportEvidenceIds={SUPPORT} oppositionEvidenceIds={["review:r002", ...OPPOSITION]} />);
    expect(screen.queryByTestId("evidence-balance-note")).not.toBeInTheDocument();
  });

  it("handles empty and unrecognised-prefix records without inventing a kind", () => {
    const { rerender } = render(<EvidenceBalance supportEvidenceIds={[]} oppositionEvidenceIds={[]} />);
    expect(screen.getAllByText("None recorded.")).toHaveLength(2);

    rerender(<EvidenceBalance supportEvidenceIds={["mystery:x1", "mystery:x2"]} oppositionEvidenceIds={[]} />);
    expect(screen.getByText("2 reference(s) use an unrecognised kind prefix.")).toBeInTheDocument();
    expect(screen.queryByTestId("evidence-balance-note")).not.toBeInTheDocument();
  });

  it("makes no market or recommendation claim", () => {
    render(<EvidenceBalance supportEvidenceIds={SUPPORT} oppositionEvidenceIds={OPPOSITION} />);
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/market share|best price|recommended|sales prediction|purchase advice|bestseller|score/i);
    expect(text).toMatch(/A longer segment is not stronger evidence/);
  });

  it("adds no interactive controls", () => {
    const { container } = render(<EvidenceBalance supportEvidenceIds={SUPPORT} oppositionEvidenceIds={OPPOSITION} />);
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(container.querySelectorAll("input, select, textarea")).toHaveLength(0);
  });
});
