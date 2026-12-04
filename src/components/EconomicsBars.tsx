/**
 * EconomicsBars: per-unit price / costs / contribution per scenario (2026-12-04).
 *
 * The scenario cards state the same three numbers as sentences. This component
 * draws them: one bar per scenario whose length is the sale price, split into
 * domain-calculated total costs and the remaining contribution. A negative
 * contribution is shown in the danger tone instead of being hidden by a number.
 *
 * Presentational only. Costs and contribution come from `calculateContribution`;
 * the sale price is the scenario input, never a market price.
 */

import type { ReactElement } from "react";
import type { EconomicResult } from "../domain/economics";
import type { EconomicScenario } from "../domain/types";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

interface EconomicsBarsProps {
  results: readonly { scenario: EconomicScenario; result: EconomicResult }[];
  /** Scenario ids whose live draft is invalid; their bar is suppressed. */
  invalidScenarioIds?: ReadonlySet<string>;
}

export function EconomicsBars({ results, invalidScenarioIds }: EconomicsBarsProps): ReactElement {
  return (
    <section className="econ-bars" data-testid="economics-bars" aria-labelledby="econ-bars-title">
      <div className="section-heading">
        <span className="section-kicker">Per-unit view</span>
        <h3 id="econ-bars-title">Sale price, total costs and contribution</h3>
        <p>
          Bar length is the scenario sale price. Costs and contribution are calculated from current-session
          assumptions; none of these values is a market price.
        </p>
      </div>
      <ul className="econ-bars__list">
        {results.map(({ scenario, result }) => {
          const draftInvalid = invalidScenarioIds?.has(scenario.id) ?? false;
          if (draftInvalid || result.status !== "complete") {
            return (
              <li key={scenario.id} className="econ-bars__row econ-bars__row--incomplete" data-testid={`economics-bar-${scenario.id}`}>
                <div className="econ-bars__head">
                  <strong>{scenario.label}</strong>
                  <span className="econ-bars__state">
                    {draftInvalid ? "Draft invalid" : result.status === "incomplete" ? "Inputs missing" : "Inputs invalid"}
                  </span>
                </div>
                <div className="econ-bars__bar econ-bars__bar--empty" aria-hidden="true" />
                <p className="econ-bars__hint">
                  {result.status === "incomplete"
                    ? `Missing fields: ${result.missingFields.length}. Fill them in the editor below to draw this bar.`
                    : "Correct the scenario inputs to draw this bar."}
                </p>
              </li>
            );
          }
          const priceCents = scenario.inputs.salePriceCents ?? 0;
          const costsCents = result.totalCostCents;
          const contributionCents = result.contributionCents;
          // Scale to the larger of price and costs so an overrun stays visible
          // instead of being clamped away.
          const scale = Math.max(priceCents, costsCents, 1);
          const negative = contributionCents < 0;
          const withinPrice = Math.min(priceCents, costsCents);
          const overrun = Math.max(0, costsCents - priceCents);
          return (
            <li key={scenario.id} className="econ-bars__row" data-testid={`economics-bar-${scenario.id}`}>
              <div className="econ-bars__head">
                <strong>{scenario.label}</strong>
                <span className={`econ-bars__margin${negative ? " is-negative" : ""}`}>
                  {result.marginRate === null ? "Margin unavailable" : `Margin ${percent.format(result.marginRate)}`}
                </span>
              </div>
              <div className="econ-bars__bar" aria-hidden="true">
                <span className="econ-bars__seg econ-bars__seg--costs" style={{ width: `${(withinPrice / scale) * 100}%` }} />
                {overrun > 0 ? (
                  <span className="econ-bars__seg econ-bars__seg--overrun" style={{ width: `${(overrun / scale) * 100}%` }} />
                ) : null}
                {!negative && contributionCents > 0 ? (
                  <span className="econ-bars__seg econ-bars__seg--contribution" style={{ width: `${(contributionCents / scale) * 100}%` }} />
                ) : null}
                <span className="econ-bars__marker" style={{ left: `${(priceCents / scale) * 100}%` }} />
              </div>
              <div className="econ-bars__values">
                <span><em>Sale price</em> {usd.format(priceCents / 100)}</span>
                <span><em>Total costs</em> {usd.format(costsCents / 100)}</span>
                <span className={negative ? "is-negative" : undefined}>
                  <em>Contribution</em> {usd.format(contributionCents / 100)}
                </span>
              </div>
              {negative ? (
                <p className="econ-bars__hint econ-bars__hint--negative">
                  Costs exceed the sale price by {usd.format(overrun / 100)}; the red segment is that overrun.
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
