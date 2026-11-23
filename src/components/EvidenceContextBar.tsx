/**
 * EvidenceContextBar: one consistent, collapsible evidence-caliber line for every page.
 * 2026-11-23 week13 narrative layer, direction 2 — boundary statements were previously
 * five stacked same-weight paragraphs/banners; now a compact chip row with a single
 * expandable "method" region per page.
 * Documentation pass 2026-11-23.
 */

import { useId, useState } from "react";
import { useLanguage } from "../app/LanguageContext";

export interface EvidenceChip {
  id: string;
  label: string;
  /** True when the chip conveys a real caveat the user must notice (renders tinted). */
  caution?: boolean;
}

export function EvidenceContextBar({
  chips,
  method,
  defaultOpen = false,
}: {
  chips: EvidenceChip[];
  /** One-sentence-per-li method and boundary notes, collapsed by default. */
  method: readonly string[];
  defaultOpen?: boolean;
}) {
  const { language } = useLanguage();
  const zh = language === "zh";
  const t = (cn: string, en: string) => (zh ? cn : en);
  const [open, setOpen] = useState(defaultOpen);
  const detailsId = useId();

  return (
    <div className="evidence-ctx" data-testid="evidence-context">
      <div className="evidence-ctx__row">
        {chips.map((chip) => (
          <span
            key={chip.id}
            className={`evidence-ctx__chip${chip.caution ? " evidence-ctx__chip--caution" : ""}`}
            data-testid={`evidence-chip-${chip.id}`}
          >
            {chip.label}
          </span>
        ))}
        {method.length > 0 && (
          <button
            type="button"
            className="evidence-ctx__toggle"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? t("收起口径说明", "Hide method notes") : t("口径与方法", "Method and evidence boundary")}
          </button>
        )}
      </div>
      {open && (
        <ul id={detailsId} className="evidence-ctx__method">
          {method.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
