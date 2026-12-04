import type { ReactElement } from "react";
/**
 * Evidence-readiness gate indicator.
 * Documentation pass 2026-11-12.
 */


export interface EvidenceGate {
  id: string;
  label: string;
  status: "passed" | "warning" | "blocked";
  detail: string;
}

export function EvidenceStatus({ gates }: { gates: EvidenceGate[] }): ReactElement {
  /* 2026-12-04 visual upgrade: a segmented readiness bar answers "can I proceed?"
     before the reader parses three rows of text. Counts stay exact; the bar is
     decorative and repeats no copy that tests rely on. */
  const passed = gates.filter((gate) => gate.status === "passed").length;
  const warning = gates.filter((gate) => gate.status === "warning").length;
  const blocked = gates.filter((gate) => gate.status === "blocked").length;
  return (
    <section className="evidence-status" aria-labelledby="evidence-status-title">
      <div className="section-heading">
        <span className="section-kicker">Evidence readiness</span>
        <h2 id="evidence-status-title">What the current dataset supports</h2>
      </div>
      {gates.length > 0 ? (
        <div className="evidence-status__summary" data-testid="evidence-summary">
          <p className="evidence-status__counts">
            <strong>{passed} of {gates.length}</strong> gates passed
            {warning > 0 ? ` · ${warning} warning` : ""}
            {blocked > 0 ? ` · ${blocked} blocked` : ""}
          </p>
          <div className="evidence-status__bar" aria-hidden="true">
            {passed > 0 ? <span className="evidence-status__seg evidence-status__seg--passed" style={{ flexGrow: passed }} /> : null}
            {warning > 0 ? <span className="evidence-status__seg evidence-status__seg--warning" style={{ flexGrow: warning }} /> : null}
            {blocked > 0 ? <span className="evidence-status__seg evidence-status__seg--blocked" style={{ flexGrow: blocked }} /> : null}
          </div>
        </div>
      ) : null}
      <ul className="evidence-gates">
        {gates.map((gate) => (
          <li className={`evidence-gate evidence-gate--${gate.status}`} data-testid={`evidence-${gate.id}`} key={gate.id}>
            <span className="evidence-gate__icon" aria-hidden="true">
              {gate.status === "passed" ? "✓" : gate.status === "warning" ? "!" : "×"}
            </span>
            <span className="evidence-gate__copy">
              <strong>{gate.label}</strong>
              <small>{gate.detail}</small>
            </span>
            <span className="evidence-gate__state">{gate.status}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
