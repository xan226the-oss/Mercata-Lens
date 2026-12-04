/**
 * HypothesisMatrix: the three hypotheses side by side (2026-12-04).
 *
 * The card layout answers "what is this hypothesis?" well but hides the
 * comparison: to see whether one hypothesis is stronger on cleaning risk you
 * have to scroll three cards. This matrix puts the five fixed dimensions in
 * rows and the hypotheses in columns, with a 0–100 value bar per cell and the
 * evidence kind marked, so the comparison is one glance.
 *
 * Presentational only: values come from the same domain objects the cards use.
 * No scoring, no ranking and no market claim happens here.
 */

import type { ReactElement } from "react";
import type {
  Opportunity,
  OpportunityDimension,
  OpportunityId,
  OpportunityScore,
} from "../domain/opportunities";

const DIMENSION_LABELS: Record<OpportunityDimension, string> = {
  demand: "Demand",
  supply_gap: "Supply gap",
  economics: "Economics",
  differentiation: "Differentiation",
  risk: "Risk",
};

const DIMENSION_ORDER: OpportunityDimension[] = [
  "demand",
  "supply_gap",
  "economics",
  "differentiation",
  "risk",
];

/** Single-letter evidence-kind mark; the legend below spells it out. */
const KIND_MARK = { observed: "O", derived: "D", assumption: "A" } as const;

interface HypothesisMatrixProps {
  hypotheses: readonly Opportunity[];
  scores: readonly OpportunityScore[];
  winnerId: OpportunityId | null;
}

export function HypothesisMatrix({ hypotheses, scores, winnerId }: HypothesisMatrixProps): ReactElement {
  return (
    <section className="hyp-matrix" data-testid="hypothesis-matrix" aria-labelledby="hyp-matrix-title">
      <div className="section-heading">
        <span className="section-kicker">Side by side</span>
        <h3 id="hyp-matrix-title">Dimension values across the three hypotheses</h3>
        <p>
          Each cell is the 0–100 dimension value for that hypothesis, with its evidence kind. Values are
          current-session inputs, not market measurements.
        </p>
      </div>
      <div className="hyp-matrix__scroll">
        <table className="hyp-matrix__table">
          <thead>
            <tr>
              <th scope="col">Dimension</th>
              {hypotheses.map((hypothesis) => (
                <th
                  key={hypothesis.id}
                  scope="col"
                  className={hypothesis.id === winnerId ? "is-winner" : undefined}
                >
                  {hypothesis.name}
                  {hypothesis.id === winnerId ? <span className="hyp-matrix__lead">lead</span> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DIMENSION_ORDER.map((dimension) => (
              <tr key={dimension}>
                <th scope="row">{DIMENSION_LABELS[dimension]}</th>
                {hypotheses.map((hypothesis) => {
                  const entry = hypothesis.dimensions.find((item) => item.dimension === dimension);
                  const value = entry?.value ?? null;
                  const score = scores.find((item) => item.opportunityId === hypothesis.id);
                  const contribution =
                    score?.status === "complete"
                      ? score.contributions.find((item) => item.dimension === dimension)?.contribution ?? null
                      : null;
                  return (
                    <td key={hypothesis.id} className={hypothesis.id === winnerId ? "is-winner" : undefined}>
                      {value === null || !entry ? (
                        <span className="hyp-matrix__missing">Missing</span>
                      ) : (
                        <>
                          <div className="hyp-matrix__cell">
                            <span className="hyp-matrix__value">{value}</span>
                            <span className="hyp-matrix__kind" aria-hidden="true">
                              {KIND_MARK[entry.evidenceKind]}
                            </span>
                          </div>
                          <span className="hyp-matrix__bar" aria-hidden="true">
                            <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
                          </span>
                          {contribution !== null ? (
                            <span className="hyp-matrix__contribution">
                              contributes {contribution.toFixed(2)}
                            </span>
                          ) : null}
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hyp-matrix__legend">
        Evidence kind: <strong>O</strong> observed · <strong>D</strong> derived · <strong>A</strong> assumption.
        Contribution is value × weight ÷ 100 under the current-session weights.
      </p>
    </section>
  );
}
