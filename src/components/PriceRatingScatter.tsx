/**
 * PriceRatingScatter: observed price against displayed rating (2026-12-04).
 *
 * The category page already states the median price and the price/rating
 * bands, but each is a separate one-dimensional summary. Reading them together
 * ("are the cheaper listings rated lower?") requires holding two tables in
 * memory. This plot puts both observed fields on one surface so the joint
 * shape is visible, with the median price drawn as a reference line.
 *
 * Presentational only: every coordinate comes straight from ProductRecord.
 * No trend line, no correlation, no quadrant verdict — the plot shows where
 * the sample's own products sit, nothing about the wider market.
 */

import type { ReactElement } from "react";
import type { ProductRecord } from "../domain/types";

interface PriceRatingScatterProps {
  products: readonly ProductRecord[];
  medianPrice: number | null;
}

const WIDTH = 680;
const HEIGHT = 300;
const PAD = { top: 18, right: 18, bottom: 46, left: 54 };
const PLOT_WIDTH = WIDTH - PAD.left - PAD.right;
const PLOT_HEIGHT = HEIGHT - PAD.top - PAD.bottom;

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const rating = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** Evenly spaced tick values across a closed domain, inclusive of both ends. */
function ticks(min: number, max: number, steps: number): number[] {
  const span = max - min;
  if (span <= 0) return [min];
  return Array.from({ length: steps + 1 }, (_, index) => min + (span * index) / steps);
}

/** Widen a domain slightly so points never sit exactly on the frame. */
function pad(min: number, max: number, ratio: number): [number, number] {
  if (min === max) return [min - 1, max + 1];
  const margin = (max - min) * ratio;
  return [min - margin, max + margin];
}

export function PriceRatingScatter({ products, medianPrice }: PriceRatingScatterProps): ReactElement | null {
  if (products.length === 0) return null;

  const prices = products.map((product) => product.priceUsd);
  const ratings = products.map((product) => product.rating);
  const [xMin, xMax] = pad(Math.min(...prices), Math.max(...prices), 0.08);
  // Ratings live on a bounded 0–5 scale; keep the axis inside it.
  const [rawYMin, rawYMax] = pad(Math.min(...ratings), Math.max(...ratings), 0.12);
  const yMin = Math.max(0, rawYMin);
  const yMax = Math.min(5, rawYMax);

  const scaleX = (value: number) => PAD.left + ((value - xMin) / (xMax - xMin)) * PLOT_WIDTH;
  const scaleY = (value: number) => PAD.top + PLOT_HEIGHT - ((value - yMin) / (yMax - yMin)) * PLOT_HEIGHT;
  const medianX = medianPrice === null ? null : scaleX(medianPrice);

  return (
    <section className="price-scatter" data-testid="price-rating-scatter" aria-labelledby="price-scatter-title">
      <div className="section-heading">
        <span className="section-kicker">Joint view</span>
        <h2 id="price-scatter-title">Observed price against displayed rating</h2>
        <p>
          One point per product in the active sample. Axes cover only the observed range in this sample, and the
          dashed line marks the sample median price. The plot shows where these products sit relative to each
          other; it does not describe the wider market and implies no relationship between price and rating.
        </p>
      </div>
      <svg
        className="price-scatter__svg"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Scatter plot of observed price against displayed rating for ${products.length} products in this sample.`}
      >
        <g className="price-scatter__grid" aria-hidden="true">
          {ticks(yMin, yMax, 4).map((value) => (
            <line key={`grid-y-${value}`} x1={PAD.left} x2={WIDTH - PAD.right} y1={scaleY(value)} y2={scaleY(value)} />
          ))}
        </g>
        <g className="price-scatter__axis" aria-hidden="true">
          <line x1={PAD.left} x2={WIDTH - PAD.right} y1={PAD.top + PLOT_HEIGHT} y2={PAD.top + PLOT_HEIGHT} />
          <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={PAD.top + PLOT_HEIGHT} />
          {ticks(xMin, xMax, 4).map((value) => (
            <text key={`tick-x-${value}`} x={scaleX(value)} y={PAD.top + PLOT_HEIGHT + 18} textAnchor="middle">
              {usd.format(value)}
            </text>
          ))}
          {ticks(yMin, yMax, 4).map((value) => (
            <text key={`tick-y-${value}`} x={PAD.left - 8} y={scaleY(value) + 4} textAnchor="end">
              {rating.format(value)}
            </text>
          ))}
          <text className="price-scatter__axis-label" x={PAD.left + PLOT_WIDTH / 2} y={HEIGHT - 8} textAnchor="middle">
            Observed price (USD)
          </text>
          <text
            className="price-scatter__axis-label"
            x={14}
            y={PAD.top + PLOT_HEIGHT / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${PAD.top + PLOT_HEIGHT / 2})`}
          >
            Displayed rating
          </text>
        </g>
        {medianX !== null ? (
          <g className="price-scatter__median" aria-hidden="true">
            <line x1={medianX} x2={medianX} y1={PAD.top} y2={PAD.top + PLOT_HEIGHT} />
            <text x={medianX} y={PAD.top - 4} textAnchor="middle">
              Median {usd.format(medianPrice as number)}
            </text>
          </g>
        ) : null}
        <g className="price-scatter__points">
          {products.map((product) => (
            <circle key={product.productId} cx={scaleX(product.priceUsd)} cy={scaleY(product.rating)} r={5}>
              <title>
                {`${product.productId} · ${usd.format(product.priceUsd)} · rating ${rating.format(product.rating)}${
                  product.brand ? ` · ${product.brand}` : ""
                }`}
              </title>
            </circle>
          ))}
        </g>
      </svg>
      <p className="price-scatter__legend">
        <span className="price-scatter__swatch" aria-hidden="true" />
        Product in this sample · dashed line: sample median price · hover a point for its product ID, price and
        rating.
      </p>
    </section>
  );
}
