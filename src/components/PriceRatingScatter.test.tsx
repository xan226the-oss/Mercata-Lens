import { describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { PriceRatingScatter } from "./PriceRatingScatter";
import type { ProductRecord } from "../domain/types";

function product(overrides: Partial<ProductRecord> & Pick<ProductRecord, "productId" | "priceUsd" | "rating">): ProductRecord {
  return {
    title: `Title ${overrides.productId}`,
    brand: null,
    reviewCount: 10,
    category: "Cat Water Fountain",
    material: null,
    capacity: null,
    filterCost: null,
    sourceUrl: `https://example.com/${overrides.productId}`,
    observedAt: "2026-08-01",
    ...overrides,
  };
}

describe("PriceRatingScatter", () => {
  it("plots one point per product and marks the sample median price", () => {
    const products = [
      product({ productId: "p1", priceUsd: 10, rating: 4.1 }),
      product({ productId: "p2", priceUsd: 20, rating: 4.4 }),
      product({ productId: "p3", priceUsd: 30, rating: 4.8 }),
    ];
    const { container } = render(<PriceRatingScatter products={products} medianPrice={20} />);

    expect(screen.getByTestId("price-rating-scatter")).toBeInTheDocument();
    expect(container.querySelectorAll(".price-scatter__points circle")).toHaveLength(3);
    expect(container.querySelector(".price-scatter__median")).not.toBeNull();
    expect(screen.getByText(/Median \$20\.00/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /3 products in this sample/i })).toBeInTheDocument();
  });

  it("keeps every point inside the plot frame and carries a product-ID tooltip", () => {
    const products = [
      product({ productId: "p1", priceUsd: 9.99, rating: 3.9, brand: "Alpha" }),
      product({ productId: "p2", priceUsd: 59.99, rating: 4.9 }),
    ];
    const { container } = render(<PriceRatingScatter products={products} medianPrice={null} />);

    const circles = [...container.querySelectorAll(".price-scatter__points circle")];
    expect(circles).toHaveLength(2);
    for (const circle of circles) {
      const cx = Number(circle.getAttribute("cx"));
      const cy = Number(circle.getAttribute("cy"));
      expect(cx).toBeGreaterThan(54);
      expect(cx).toBeLessThan(680 - 18);
      expect(cy).toBeGreaterThan(18);
      expect(cy).toBeLessThan(300 - 46);
    }
    expect(circles[0].querySelector("title")?.textContent).toContain("p1");
    expect(circles[0].querySelector("title")?.textContent).toContain("Alpha");
    // No median line when the median is unavailable.
    expect(container.querySelector(".price-scatter__median")).toBeNull();
  });

  it("renders nothing for an empty sample and makes no market claim", () => {
    const { container } = render(<PriceRatingScatter products={[]} medianPrice={null} />);
    expect(container).toBeEmptyDOMElement();

    const { container: filled } = render(
      <PriceRatingScatter products={[product({ productId: "p1", priceUsd: 10, rating: 4 })]} medianPrice={10} />,
    );
    const text = filled.textContent ?? "";
    expect(text).not.toMatch(/market share|best price|recommended price|sales prediction|purchase advice|bestseller/i);
    expect(within(filled as HTMLElement).getByText(/does not describe the wider market/i)).toBeInTheDocument();
  });
});
