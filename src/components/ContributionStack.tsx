/**
 * ContributionStack: how each weighted total is built (2026-12-04).
 *
 * A single "Weighted total: 65.75" number hides its own construction. This
 * component draws one stacked bar per hypothesis — five segments, one per fixed
 * dimension — so the reader can see which dimension carries the total and how
 * the three hypotheses differ in shape, not just in rank.
 *
 * Presentational only. Segment widths come from the domain contributions
 * (value × weight ÷ 100); nothing is recomputed here.
 */

import type { ReactElement } from "react";
import type { Opportunity, OpportunityScore } from "../domain/opportunities";

const DIMENSION_LABELS = {
  demand: "Demand",
  supply_gap: "Supply gap",
  economics: "Economics",
  differentiation: "Differentiation",
  risk: "Risk",
} as const;

interface ContributionStackProps {
  hypotheses: readonly Opportunity[];
  scores: readonly OpportunityScore[];
  /** Scale ceiling; 100 keeps the bars honest against the 0–100 dimension range. */
  ceiling?: number;
}

export function ContributionStack({ hypotheses, scores, ceiling = 100 }: ContributionStackProps): ReactElement {
  const rows = hypotheses
    .map((hypothesis) => ({
      hypothesis,
      score: scores.find((item) => item.opportunityId === hypothesis.id) ?? null,
    }))
    .filter((row): row is { hypothesis: Opportunity; score: Extract<OpportunityScore, { status: "complete" }> } =>
      row.score !== null && row.score.status === "complete",
    )
    .sort((left, right) => right.score.total - left.score.total);

  if (rows.length === 0) {
    return (
      <section className="contrib-stack" data-testid="contribution-stack">
        <div className="section-heading">
          <span className="section-kicker">Weighted total</span>
          <h3>How each total is built</h3>
        </div>
        <p className="contrib-stack__empty">
          No hypothesis has a complete weighted total under the current-session weights, so no stacked bar is drawn.
        </p>
      </section>
    );
  }

  const scale = Math.max(ceiling, ...rows.map((row) => row.score.total));

  return (
    <section className="contrib-stack" data-testid="contribution-stack" aria-labelledby="contrib-stack-title">
      <div className="section-heading">
        <span className="section-kicker">Weighted total</span>
        <h3 id="contrib-stack-title">How each total is built</h3>
        <p>
          One bar per hypothesis, split into the five fixed dimensions. Segment length is that dimension’s
          contribution; the bar scale tops out at {scale}.
        </p>
      </div>
      <ol className="contrib-stack__list">
        {rows.map((row, index) => (
          <li key={row.hypothesis.id} className="contrib-stack__row" data-testid={`contribution-row-${row.hypothesis.id}`}>
            <div className="contrib-stack__head">
              <span className="contrib-stack__rank" aria-hidden="true">{index + 1}</span>
              <strong className="contrib-stack__name">{row.hypothesis.name}</strong>
              <span className="contrib-stack__total">{row.score.total.toFixed(2)}</span>
            </div>
            <div className="contrib-stack__bar" aria-hidden="true">
              {row.score.contributions.map((contribution) => (
                <span
                  key={contribution.dimension}
                  className={`contrib-stack__seg contrib-stack__seg--${contribution.dimension}`}
                  style={{ width: `${(contribution.contribution / scale) * 100}%` }}
                />
              ))}
            </div>
            <ul className="contrib-stack__legend">
              {row.score.contributions.map((contribution) => (
                <li key={contribution.dimension}>
                  <span className={`contrib-stack__dot contrib-stack__seg--${contribution.dimension}`} aria-hidden="true" />
                  {DIMENSION_LABELS[contribution.dimension]} {contribution.contribution.toFixed(2)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p className="contrib-stack__note">
        Totals are current-session weighted comparisons between bounded hypotheses. They are not market ratings
        and not a purchase ranking.
      </p>
    </section>
  );
}
