/**
 * AssumptionLedger: evidence-reference composition per hypothesis dimension (2026-12-04).
 *
 * The validation plan lists assumptions as one flat run of long sentences, so a
 * reader cannot tell whether they are spread evenly or concentrated in one
 * hypothesis or one dimension. The ranking result already carries, per dimension,
 * the exact evidence IDs that dimension rests on — this view lays that out as a
 * matrix instead of prose.
 *
 * Presentational only. Every cell is derived from `contribution.evidenceIds` in the
 * ranking result; nothing is scored, re-weighted or re-ranked here. A row with more
 * assumption references is not a weaker hypothesis, and the component says so.
 */

import type { ReactElement } from "react";
import type { OpportunityDimension, OpportunityId, RankingResult } from "../domain/opportunities";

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

/** Same three prefixes the decision evidence IDs use. */
const KIND_MARK = { review: "R", economics: "E", assumption: "A" } as const;
type KnownKind = keyof typeof KIND_MARK;

const KIND_CLASS: Record<KnownKind, string> = {
  review: "assumption-ledger__mark--review",
  economics: "assumption-ledger__mark--economics",
  assumption: "assumption-ledger__mark--assumption",
};

interface AssumptionLedgerProps {
  ranking: RankingResult;
  hypothesisNames: Readonly<Record<OpportunityId, string>>;
}

/** Group one dimension's evidence IDs by their `kind:` prefix. */
function kindsOf(evidenceIds: readonly string[]): Array<{ kind: KnownKind; count: number }> {
  return (Object.keys(KIND_MARK) as KnownKind[])
    .map((kind) => ({ kind, count: evidenceIds.filter((id) => id.split(":", 1)[0] === kind).length }))
    .filter((entry) => entry.count > 0);
}

export function AssumptionLedger({ ranking, hypothesisNames }: AssumptionLedgerProps): ReactElement | null {
  // An incomplete ranking has no per-dimension rows to read; the plan already
  // says the ranking inputs are incomplete, so there is nothing to add here.
  if (ranking.status === "incomplete" || ranking.scores.length === 0) return null;

  return (
    <section className="assumption-ledger" data-testid="assumption-ledger" aria-labelledby="assumption-ledger-title">
      <div className="section-heading">
        <span className="section-kicker">Assumption spread</span>
        <h3 id="assumption-ledger-title">Evidence references behind each hypothesis dimension</h3>
        <p>
          Each cell shows what kind of evidence the dimension&rsquo;s references are. A row with more assumption
          references is not a weaker hypothesis — it shows where a reader should challenge the input first.
        </p>
      </div>
      <div className="assumption-ledger__scroll">
        <table className="assumption-ledger__table">
          <thead>
            <tr>
              <th scope="col">Hypothesis</th>
              {DIMENSION_ORDER.map((dimension) => (
                <th key={dimension} scope="col">
                  {DIMENSION_LABELS[dimension]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranking.scores.map((score) => (
              <tr key={score.opportunityId ?? "unresolved"}>
                <th scope="row">{score.opportunityId ? hypothesisNames[score.opportunityId] ?? score.opportunityId : "Unresolved candidate"}</th>
                {DIMENSION_ORDER.map((dimension) => {
                  const entry = score.contributions.find((item) => item.dimension === dimension);
                  const kinds = kindsOf(entry?.evidenceIds ?? []);
                  return (
                    <td key={dimension} className={kinds.length === 0 ? "assumption-ledger__cell--bare" : undefined}>
                      {kinds.length === 0 ? (
                        <span className="assumption-ledger__none">No reference</span>
                      ) : (
                        <span className="assumption-ledger__marks">
                          {kinds.map((item) => (
                            <span key={item.kind} className={`assumption-ledger__mark ${KIND_CLASS[item.kind]}`}>
                              <span aria-hidden="true">{KIND_MARK[item.kind]}</span>
                              <span className="assumption-ledger__count">{item.count}</span>
                            </span>
                          ))}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="assumption-ledger__legend">
        <strong>R</strong> review record · <strong>E</strong> economics scenario · <strong>A</strong> stated
        assumption. The number is how many references of that kind the dimension carries.
      </p>
    </section>
  );
}
