import { describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { TopicHeatmap, type HeatmapTopic } from "./TopicHeatmap";

const topics: HeatmapTopic[] = [
  { topic: "清洗便利性", group: "清洁与维护", en: "Ease of cleaning", reviewCount: 6, positive: 1, negative: 4, neutral: 1 },
  { topic: "积污残留", group: "清洁与维护", en: "Residue buildup", reviewCount: 2, positive: 0, negative: 2, neutral: 0 },
  { topic: "运行噪声", group: "声音与振动", en: "Operating noise", reviewCount: 3, positive: 2, negative: 0, neutral: 1 },
];

describe("TopicHeatmap", () => {
  it("renders one row per topic grouped by taxonomy group with all three sentiments", () => {
    render(<TopicHeatmap topics={topics} zh={false} />);

    const table = screen.getByRole("table", { name: /Review counts per topic across the three sentiments/i });
    expect(within(table).getAllByRole("rowgroup")).toHaveLength(2);
    expect(within(table).getByText("清洁与维护")).toBeInTheDocument();
    expect(within(table).getByText("声音与振动")).toBeInTheDocument();
    expect(within(table).getByText("Ease of cleaning")).toBeInTheDocument();
    expect(within(table).getByText("Residue buildup")).toBeInTheDocument();
    expect(within(table).getByText("Operating noise")).toBeInTheDocument();
    // 3 topics + 2 group header rows + 1 header row.
    expect(within(table).getAllByRole("row")).toHaveLength(6);
  });

  it("shares one intensity scale across cells and always prints the count", () => {
    const { container } = render(<TopicHeatmap topics={topics} zh={false} />);

    const negativeCells = [...container.querySelectorAll<HTMLTableCellElement>(".topic-heatmap__cell--negative")];
    expect(negativeCells).toHaveLength(3);
    // Peak cell across the whole matrix is 4 (cleaning, negative).
    expect(negativeCells[0].style.getPropertyValue("--cell-intensity")).toBe("1.000");
    expect(negativeCells[1].style.getPropertyValue("--cell-intensity")).toBe("0.500");
    expect(negativeCells[2].style.getPropertyValue("--cell-intensity")).toBe("0.000");
    for (const cell of negativeCells) {
      expect(cell.textContent?.trim()).toMatch(/^\d+$/);
    }
    expect(screen.getByText(/0 → 4 reviews \(one shared scale\)/)).toBeInTheDocument();
  });

  it("switches topic labels to Chinese and keeps the non-additive boundary", () => {
    render(<TopicHeatmap topics={topics} zh />);

    expect(screen.getByText("清洗便利性")).toBeInTheDocument();
    expect(screen.queryByText("Ease of cleaning")).not.toBeInTheDocument();
    expect(screen.getByText(/跨主题或跨情感不可相加/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/score|market share|sales prediction|opportunity ranking/i);
  });

  it("adds no interactive controls so the workbench button contract is unchanged", () => {
    const { container } = render(<TopicHeatmap topics={topics} zh={false} />);
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(container.querySelectorAll('input, select, textarea')).toHaveLength(0);
  });
});
