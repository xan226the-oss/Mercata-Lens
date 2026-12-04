import type { ReactElement } from "react";
import type { DecisionReport } from "../domain/decision";
import type { OpportunityId } from "../domain/opportunities";
import { AssumptionLedger } from "./AssumptionLedger";
import { EvidenceBalance } from "./EvidenceBalance";
/**
 * Validation plan checklist attached to the bounded decision output.
 * Documentation pass 2026-11-12.
 */


export interface ValidationPlanProps {
  report: DecisionReport;
  onEvidenceClick?: (evidenceId: string) => void;
  /** 2026-12-04: display names for the assumption ledger; falls back to the raw ID. */
  hypothesisNames?: Readonly<Record<OpportunityId, string>>;
}

function EvidenceList({ title, ids, onEvidenceClick }: { title: string; ids: readonly string[]; onEvidenceClick?: (id: string) => void }): ReactElement {
  return (
    <section className="validation-plan__evidence" aria-labelledby={`${title.toLowerCase().replaceAll(" ", "-")}-title`}>
      <h3 id={`${title.toLowerCase().replaceAll(" ", "-")}-title`}>{title}</h3>
      {ids.length === 0 ? <p>None recorded.</p> : <ul>{ids.map((id) => <li key={id}>{onEvidenceClick ? <button type="button" onClick={() => onEvidenceClick(id)}>{id}</button> : <span>{id}</span>}</li>)}</ul>}
    </section>
  );
}

function TextList({ title, values, testId }: { title: string; values: readonly string[]; testId?: string }): ReactElement {
  return <section className="validation-plan__list" data-testid={testId}><h3>{title}</h3>{values.length === 0 ? <p>None recorded.</p> : <ul>{values.map((value, index) => <li key={`${value}-${index}`}>{value}</li>)}</ul>}</section>;
}

export function ValidationPlan({ report, onEvidenceClick, hypothesisNames }: ValidationPlanProps): ReactElement {
  return (
    <section className="validation-plan" aria-labelledby="validation-plan-title">
      <div className="validation-plan__header"><span className="section-kicker">Evidence boundaries</span><h2 id="validation-plan-title" data-testid="validation-plan-title">Validation plan</h2><p>Actions remain local and evidence-led. They do not constitute sourcing, pricing, launch, or purchase advice.</p></div>
      {/* 2026-12-04 visual upgrade: the plan below is six blocks of prose and flat ID lists.
          These two views surface the structure already present in the report — what kind of
          evidence each side rests on, and which dimensions carry references at all — without
          changing the lists, the counts, or any judgement. */}
      <EvidenceBalance supportEvidenceIds={report.supportEvidenceIds} oppositionEvidenceIds={report.oppositionEvidenceIds} />
      {hypothesisNames ? <AssumptionLedger ranking={report.ranking} hypothesisNames={hypothesisNames} /> : null}
      <div className="validation-plan__grid">
        <section className="validation-plan__actions"><h3>Next actions</h3>{report.nextActions.length === 0 ? <p>None recorded.</p> : <ol>{report.nextActions.map((action, index) => <li key={`${action.owner}-${action.action}-${index}`}><strong>{action.owner}</strong><span>{action.action}</span><small>Evidence expected: {action.evidenceExpected}</small></li>)}</ol>}</section>
        <EvidenceList title="Support evidence" ids={report.supportEvidenceIds} onEvidenceClick={onEvidenceClick} />
        <EvidenceList title="Opposition evidence" ids={report.oppositionEvidenceIds} onEvidenceClick={onEvidenceClick} />
        <TextList title="Assumptions" values={report.assumptions} testId="decision-assumptions" />
        <TextList title="Missing data" values={report.missingData} testId="decision-missing-data" />
        <TextList title="Limitations" values={report.limitations} testId="decision-limitations" />
      </div>
      <div className="validation-plan__conditions" data-testid="decision-conditions-summary">
        <TextList title="Continue conditions" values={report.continueConditions} />
        <TextList title="Pause conditions" values={report.pauseConditions} />
        <TextList title="Stop conditions" values={report.stopConditions} />
      </div>
    </section>
  );
}
