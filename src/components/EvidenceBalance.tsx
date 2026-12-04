/**
 * EvidenceBalance: support vs opposition evidence, split by evidence kind (2026-12-04).
 *
 * The validation plan lists support and opposition evidence as two flat runs of
 * opaque IDs ("review:r001", "assumption:easy_clean:risk"). Reading them, nothing
 * reveals the structure that matters most for a bounded report: in the Demo set
 * every opposition reference is an assumption, while support mixes reviews,
 * economics and assumptions. A reader could easily assume the opposition rests on
 * observed reviews.
 *
 * This view makes that composition visible without changing the lists: each side
 * becomes one stacked bar segmented by kind, with counts printed alongside.
 *
 * Presentational only. Counts come from the same ID arrays the lists render, so
 * the two views cannot disagree. A longer bar is not "stronger evidence" — the
 * component states this, and the kind split is the point, not the totals.
 */

import type { ReactElement } from "react";

/** Evidence-kind prefixes used by the decision evidence IDs. */
const KIND_ORDER = ["review", "economics", "assumption"] as const;
type KnownKind = (typeof KIND_ORDER)[number];

const KIND_LABEL: Record<KnownKind, string> = {
  review: "Review record",
  economics: "Economics scenario",
  assumption: "Stated assumption",
};

const KIND_CLASS: Record<KnownKind, string> = {
  review: "evidence-balance__seg--review",
  economics: "evidence-balance__seg--economics",
  assumption: "evidence-balance__seg--assumption",
};

interface EvidenceBalanceProps {
  supportEvidenceIds: readonly string[];
  oppositionEvidenceIds: readonly string[];
}

interface KindCount {
  kind: KnownKind;
  label: string;
  count: number;
}

/** Split an ID list by its `kind:` prefix; unrecognised prefixes are not invented. */
function countByKind(ids: readonly string[]): KindCount[] {
  return KIND_ORDER.map((kind) => ({
    kind,
    label: KIND_LABEL[kind],
    count: ids.filter((id) => id.split(":", 1)[0] === kind).length,
  }));
}

function BalanceRow({ title, testId, ids }: { title: string; testId: string; ids: readonly string[] }): ReactElement {
  const counts = countByKind(ids);
  const total = counts.reduce((sum, entry) => sum + entry.count, 0);
  // IDs whose prefix is not one of the three known kinds are surfaced, never dropped silently.
  const unrecognised = ids.length - total;

  return (
    <div className="evidence-balance__row" data-testid={testId}>
      <div className="evidence-balance__head">
        <strong>{title}</strong>
        <span className="evidence-balance__total">
          {ids.length} reference{ids.length === 1 ? "" : "s"}
        </span>
      </div>
      {total === 0 ? (
        <p className="evidence-balance__empty">
          {ids.length === 0 ? "None recorded." : `${unrecognised} reference(s) use an unrecognised kind prefix.`}
        </p>
      ) : (
        <>
          <div className="evidence-balance__bar" aria-hidden="true">
            {counts
              .filter((entry) => entry.count > 0)
              .map((entry) => (
                <span
                  key={entry.kind}
                  className={`evidence-balance__seg ${KIND_CLASS[entry.kind]}`}
                  style={{ flexGrow: entry.count }}
                />
              ))}
          </div>
          <ul className="evidence-balance__legend">
            {counts.map((entry) => (
              <li key={entry.kind} className={entry.count === 0 ? "is-empty" : undefined}>
                <span className={`evidence-balance__swatch ${KIND_CLASS[entry.kind]}`} aria-hidden="true" />
                {entry.label}
                <strong>{entry.count}</strong>
              </li>
            ))}
          </ul>
          {unrecognised > 0 ? (
            <p className="evidence-balance__empty">{unrecognised} reference(s) use an unrecognised kind prefix.</p>
          ) : null}
        </>
      )}
    </div>
  );
}

export function EvidenceBalance({ supportEvidenceIds, oppositionEvidenceIds }: EvidenceBalanceProps): ReactElement {
  const oppositionCounts = countByKind(oppositionEvidenceIds);
  const oppositionObserved = oppositionCounts
    .filter((entry) => entry.kind === "review" || entry.kind === "economics")
    .reduce((sum, entry) => sum + entry.count, 0);
  const oppositionTotal = oppositionEvidenceIds.length;

  return (
    <section className="evidence-balance" data-testid="evidence-balance" aria-labelledby="evidence-balance-title">
      <div className="section-heading">
        <span className="section-kicker">Composition</span>
        <h3 id="evidence-balance-title">Support and opposition evidence by kind</h3>
        <p>
          Each bar splits one side of the evidence record by what the references actually are. Counts are the same
          IDs listed below, so the two views cannot disagree. A longer segment is not stronger evidence, and the
          totals are not a balance of argument — only the kind split is being shown.
        </p>
      </div>
      <div className="evidence-balance__rows">
        <BalanceRow title="Support evidence" testId="evidence-balance-support" ids={supportEvidenceIds} />
        <BalanceRow title="Opposition evidence" testId="evidence-balance-opposition" ids={oppositionEvidenceIds} />
      </div>
      {oppositionTotal > 0 && oppositionObserved === 0 ? (
        <p className="evidence-balance__note" data-testid="evidence-balance-note">
          Every opposition reference in this record is a stated assumption; none is a review record or an economics
          scenario. Treat the opposition as a challenge to be answered, not as observed counter-evidence.
        </p>
      ) : null}
    </section>
  );
}
