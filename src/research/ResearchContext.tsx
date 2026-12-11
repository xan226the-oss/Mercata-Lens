import {validateAnnotations, type AspectOverrides, type AspectOverride} from "../domain/aspects";
/**
 * Session research state provider.
 * Owns the active dataset, import flow, legacy pain-point corrections and
 * aspect overrides. State is React memory only; nothing persists across
 * reloads. Dataset/corrections changes bump the revision used to invalidate
 * stale assistant answers.
 * Documentation pass 2026-11-12.
 */

/**
 * Research context: demo loading + CSV import with a quality gate.
 * States: idle | loading | ready | error (for the demo load path);
 * import keeps its own success/error state without replacing current data
 * on failure. No save, no analysis, no AI.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  PainPointCorrection,
  PainPointCorrections,
} from "../domain/painPoints";
import type {
  ImportResult,
  ParseIssue,
  QualityReport,
  ResearchDataset,
  EconomicScenario,
} from "../domain/types";
import { createEconomicScenarios, cloneEconomicScenario } from "../data/economicScenarios";
import { tryLoadDemoDataset } from "../data/demoLoader";
import { importResearchCsv } from "../data/csvImport";
import { assessQuality } from "../domain/quality";
import {
  DEFAULT_OPPORTUNITY_WEIGHTS,
  validateWeights,
  type OpportunityWeights,
} from "../domain/opportunities";
import { PAIN_POINT_RULESET_VERSION } from "../domain/painPointRules";
import { summarizePainPoints } from "../domain/painPoints";
import { createLedger, type Ledger, type LedgerDraft } from "../domain/ledger";
import {
  CHANGE_LABELS,
  RECOMPUTE_DEFAULT_ENABLED,
  STEP_LABELS,
  affectedSteps,
  datasetFingerprint,
  planRecompute,
  type ChangeKind,
  type DerivedStep,
} from "../domain/recompute";

export type ResearchStatus = "idle" | "loading" | "ready" | "error";

export interface ImportOutcomeState {
  ok: boolean;
  issues: ParseIssue[];
  warnings: ParseIssue[];
  error: string | null;
  importedAt: string | null;
}

export interface ResearchContextValue {
  status: ResearchStatus;
  dataset: ResearchDataset | null;
  sourceKind: ResearchDataset["sourceKind"] | null;
  qualityReport: QualityReport | null;
  issues: ParseIssue[];
  error: string | null;
  /** Latest import attempt, including failure diagnostics. */
  importState: ImportOutcomeState;
  /** Re-run the demo load (replaces any upload). */
  loadDemo: () => void;
  /** Import two CSV texts; on failure the current research stays intact. */
  importCsv: (productsText: string, reviewsText: string) => void;
  aspectOverrides: AspectOverrides;
  applyAspectOverride: (reviewId:string, correction:AspectOverride)=>boolean;
  clearAspectOverride: (reviewId:string)=>void;
  corrections: PainPointCorrections;
  applyReviewCorrection: (
    reviewId: string,
    correction: PainPointCorrection,
  ) => boolean;
  clearReviewCorrection: (reviewId: string) => void;
  economicScenarios: EconomicScenario[];
  economicScenariosResetKey: number;
  replaceEconomicScenario: (scenario: EconomicScenario) => boolean;
  opportunityWeights: OpportunityWeights;
  opportunityWeightsResetKey: number;
  replaceOpportunityWeights: (weights: OpportunityWeights) => boolean;
  resetOpportunityWeights: () => void;
  decisionConditions: {
    continueConditions: string[];
    pauseConditions: string[];
    stopConditions: string[];
  };
  replaceDecisionConditions: (conditions: {
    continueConditions: string[];
    pauseConditions: string[];
    stopConditions: string[];
  }) => void;
  /** Deterministic tool-call log for the current session (2026-12-11). */
  ledger: Ledger;
  /** Increments on every recorded action; read-only panels use it to re-read entries. */
  ledgerVersion: number;
  /** Automatic recompute (2026-12-11): the agent, not the user, decides what is stale. */
  autoRecompute: boolean;
  setAutoRecompute: (enabled: boolean) => void;
  /** Steps whose result has existed at least once in this session. */
  computedSteps: readonly DerivedStep[];
  /** Notification when a change invalidated results; null when nothing happened. */
  lastRecompute: RecomputeEvent | null;
  /** Called by a page once it has actually rendered its derived result. */
  markComputed: (steps: readonly DerivedStep[]) => void;
}

/** One automatic-recompute event: which change, what was redone, what was skipped. */
export interface RecomputeEvent {
  id: number;
  change: ChangeKind;
  /** Steps that were recomputed because their result already existed. */
  recomputed: { step: DerivedStep; reasonZh: string; reasonEn: string }[];
  /** Steps the change would affect, but which never ran in this session. */
  untouched: DerivedStep[];
  at: string;
}

const EMPTY_IMPORT_STATE: ImportOutcomeState = {
  ok: false,
  issues: [],
  warnings: [],
  error: null,
  importedAt: null,
};

const ResearchContext = createContext<ResearchContextValue | null>(null);

/**
 * Root provider: demo autoload, import-replace flow, correction stores and
 * the revision counter that invalidates assistant answers. All state is
 * in-memory; leaving the page or reloading discards the session.
 */
export function ResearchProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ResearchStatus>("idle");
  // One ledger per provider instance; state is in-memory like everything else.
  // The tick forces a re-render when anything is recorded, otherwise the log panel
  // (which only reads) could keep showing a stale snapshot.
  // The Ledger instance itself is the state: replacing it on every write keeps the
  // canvas in sync, otherwise a read-only panel can keep a stale snapshot. Entries
  // are still held inside the instance, so numbering continues across writes.
  const [ledger] = useState(() => createLedger());
  // A separate up-counter: the Ledger keeps its own numbering, the counter only forces
  // the provider to re-render so read-only panels re-read the entries.
  const [ledgerVersion, setLedgerVersion] = useState(0);
  const record = useCallback((draft: LedgerDraft) => {
    const entry = ledger.record(draft);
    setLedgerVersion((current) => current + 1);
    return entry;
  }, [ledger]);

  // ---- automatic recompute (2026-12-11) ---------------------------------
  // The agent watches for input changes and decides what is stale; the user does not
  // press anything. `computedSteps` only holds steps whose result has actually existed,
  // so a change can never "recompute" something the session never produced.
  const [autoRecompute, setAutoRecompute] = useState(RECOMPUTE_DEFAULT_ENABLED);
  const [computedSteps, setComputedSteps] = useState<readonly DerivedStep[]>([]);
  const [lastRecompute, setLastRecompute] = useState<RecomputeEvent | null>(null);
  const fingerprint = useRef<string>("none");
  const phrasesRef = useRef<string>("{}");
  const aspectsRef = useRef<string>("{}");
  const economicsRef = useRef<string>("[]");
  const weightsRef = useRef<string>("{}");
  const conditionsRef = useRef<string>("{}");
  const eventSeq = useRef(0);

  const markComputed = useCallback((steps: readonly DerivedStep[]) => {
    setComputedSteps((current) => {
      const missing = steps.filter((step) => !current.includes(step));
      // Only touch state when the set actually grows; pages call this on every render.
      return missing.length === 0 ? current : [...current, ...missing];
    });
  }, []);

  /**
   * Runs the plan for one detected change: logs one ledger row per recomputed step and
   * publishes the event. Returns the plan so callers can stay declarative.
   */
  const runRecompute = useCallback(
    (change: ChangeKind, computed: readonly DerivedStep[]) => {
      const plan = planRecompute(change, computed);
      // Steps the change would touch but which never ran in this session. Reported so the
      // panel can say "nothing was recomputed because nothing had been computed yet".
      const untouched = affectedSteps(change).filter((step) => !computed.includes(step));
      if (plan.length === 0) {
        // Auto mode does not fabricate rows for results that never existed. The event is
        // still published so the UI can state why nothing happened.
        eventSeq.current += 1;
        setLastRecompute({ id: eventSeq.current, change, recomputed: [], untouched, at: new Date().toISOString() });
        return;
      }
      // Auto mode off: nothing is rerun and no ledger rows are written — the event only
      // reports that results went stale, which is what a manual workflow looks like.
      if (autoRecompute) {
        for (const item of plan) {
          record({
            stage: item.step === "quality" ? "S2" : item.step === "category" ? "S3" : item.step === "decision" ? "S6" : "S4",
            tool: "auto_recompute",
            outcome: "accepted",
            actionZh: `自动重算：${STEP_LABELS[item.step].zh}`,
            actionEn: `Automatic recompute: ${STEP_LABELS[item.step].en}`,
            targetZh: CHANGE_LABELS[change].zh,
            targetEn: CHANGE_LABELS[change].en,
            outputZh: item.reasonZh,
            outputEn: item.reasonEn,
            reasonZh: null,
            reasonEn: null,
            durationMs: 0,
          });
        }
      }
      eventSeq.current += 1;
      setLastRecompute({
        id: eventSeq.current,
        change,
        recomputed: autoRecompute ? plan : [],
        untouched,
        at: new Date().toISOString(),
      });
    },
    [autoRecompute, record],
  );
  const [dataset, setDataset] = useState<ResearchDataset | null>(null);
  const [qualityReport, setQualityReport] = useState<QualityReport | null>(null);
  const [issues, setIssues] = useState<ParseIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [importState, setImportState] = useState<ImportOutcomeState>(EMPTY_IMPORT_STATE);
  const [aspectOverrides,setAspectOverrides] = useState<AspectOverrides>({});
  const applyAspectOverride = useCallback((reviewId:string, correction:AspectOverride) => {
    const started = performance.now();
    const review=dataset?.reviews.find(r=>r.reviewId===reviewId);
    if(!review||!correction.reason.trim()||correction.reason.length>1000||!validateAnnotations(correction.annotations,review.reviewText)){
      // Rejections are logged too: a gate that never says no proves nothing.
      record({
        stage: "S3", tool: "aspect_tagging", outcome: "rejected",
        actionZh: "提交人工主题修正", actionEn: "Submit manual aspect correction",
        targetZh: reviewId, targetEn: reviewId,
        outputZh: "未写入当前会话", outputEn: "Not written to the session",
        reasonZh: "修正内容未通过原文逐字校验或缺少修改原因", reasonEn: "Correction failed verbatim evidence checks or has no reason",
        durationMs: Math.round((performance.now() - started) * 100) / 100,
      });
      return false;
    }
    setAspectOverrides(current=>({...current,[reviewId]:{annotations:correction.annotations.map(a=>({...a})),reason:correction.reason,source:correction.source??"manual"}}));
    record({
      stage: "S3", tool: "aspect_tagging", outcome: "corrected",
      actionZh: "写入人工主题修正并重算主题统计", actionEn: "Store manual aspect correction and recompute aspect statistics",
      targetZh: reviewId, targetEn: reviewId,
      outputZh: `${correction.annotations.length} 个主题标注（逐字引用已校验）`, outputEn: `${correction.annotations.length} annotations (verbatim quotes verified)`,
      reasonZh: null, reasonEn: null,
      durationMs: Math.round((performance.now() - started) * 100) / 100,
    });
    return true;
  },[dataset,record]);
  const clearAspectOverride=useCallback((reviewId:string)=>setAspectOverrides(current=>{const next={...current};delete next[reviewId];return next;}),[]);
  const [corrections, setCorrections] = useState<PainPointCorrections>({});
  const [economicScenarios, setEconomicScenarios] = useState<EconomicScenario[]>(() => createEconomicScenarios("demo"));
  const [economicScenariosResetKey, setEconomicScenariosResetKey] = useState(0);
  const [opportunityWeights, setOpportunityWeights] = useState<OpportunityWeights>(() => ({ ...DEFAULT_OPPORTUNITY_WEIGHTS }));
  const [opportunityWeightsResetKey, setOpportunityWeightsResetKey] = useState(0);
  const [decisionConditions, setDecisionConditions] = useState({
    continueConditions: [] as string[],
    pauseConditions: [] as string[],
    stopConditions: [] as string[],
  });

  const replaceOpportunityWeights = useCallback((weights: OpportunityWeights): boolean => {
    const validation = validateWeights(weights);
    if (!validation.valid) return false;
    setOpportunityWeights({ ...weights });
    return true;
  }, []);

  const resetOpportunityWeights = useCallback(() => {
    setOpportunityWeights({ ...DEFAULT_OPPORTUNITY_WEIGHTS });
    setOpportunityWeightsResetKey((current) => current + 1);
  }, []);

  const replaceDecisionConditions = useCallback((conditions: {
    continueConditions: string[];
    pauseConditions: string[];
    stopConditions: string[];
  }) => {
    const normalize = (values: readonly string[]) => values
      .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
    setDecisionConditions({
      continueConditions: normalize(conditions.continueConditions),
      pauseConditions: normalize(conditions.pauseConditions),
      stopConditions: normalize(conditions.stopConditions),
    });
  }, []);

  const replaceEconomicScenario = useCallback((scenario: EconomicScenario): boolean => {
    const started = performance.now();
    if (!["pessimistic", "base", "optimistic"].includes(scenario.id)) return false;
    setEconomicScenarios((current) => current.map((item) => item.id === scenario.id ? cloneEconomicScenario(scenario) : item));
    record({
      stage: "S5", tool: "evidence_gate", outcome: "accepted",
      actionZh: "写入成本假设并重算贡献", actionEn: "Store cost assumption and recompute contribution",
      targetZh: `scenario:${scenario.id}`, targetEn: `scenario:${scenario.id}`,
      outputZh: "该情景的三项成本已更新", outputEn: "Three cost inputs updated for this scenario",
      reasonZh: null, reasonEn: null,
      durationMs: Math.round((performance.now() - started) * 100) / 100,
    });
    return true;
  }, [record]);

  const applyReviewCorrection = useCallback(
    (reviewId: string, correction: PainPointCorrection): boolean => {
      const started = performance.now();
      const logged = (outcome: "corrected" | "rejected", detailZh: string, detailEn: string) => {
        record({
          stage: "S3", tool: "phrase_rules", outcome,
          actionZh: "提交规则标签人工修正", actionEn: "Submit manual rule-label correction",
          targetZh: reviewId, targetEn: reviewId,
          outputZh: detailZh, outputEn: detailEn,
          reasonZh: outcome === "rejected" ? (reviewId ? "标签修正未通过校验或缺少原因" : "评论不在当前样本内") : null,
          reasonEn: outcome === "rejected" ? (reviewId ? "Correction failed validation or has no reason" : "Review is not in the current sample") : null,
          durationMs: Math.round((performance.now() - started) * 100) / 100,
        });
      };
      if (!dataset?.reviews.some((review) => review.reviewId === reviewId)) {
        logged("rejected", "未写入", "Not written");
        return false;
      }
      if (correction.reason.trim() === "") {
        logged("rejected", "未写入", "Not written");
        return false;
      }
      setCorrections((current) => ({
        ...current,
        [reviewId]: {
          add: [...correction.add],
          remove: [...correction.remove],
          reason: correction.reason,
        },
      }));
      return true;
    },
    [dataset],
  );

  const clearReviewCorrection = useCallback((reviewId: string) => {
    setCorrections((current) => {
      if (!(reviewId in current)) return current;
      const next = { ...current };
      delete next[reviewId];
      return next;
    });
  }, []);

  /**
   * Logs the two gates that run on every successful dataset load: structural
   * import validation (S2) and the phrase-rules pass (S3). Both are recorded
   * with their real counts so the log can be checked against the pages.
   */
  const logLoaded = useCallback(
    (next: ResearchDataset, durationMs?: number) => {
      const quality = assessQuality(next);
      record({
        stage: "S2", tool: "evidence_gate", outcome: "accepted",
        actionZh: "校验导入数据并计算可用模块", actionEn: "Validate import and compute module availability",
        targetZh: `${next.products.length} 个商品 / ${next.reviews.length} 条评论`,
        targetEn: `${next.products.length} products / ${next.reviews.length} reviews`,
        outputZh: quality.blockingIssues.length === 0
          ? `无阻塞性问题；${quality.warnings.length} 条提示，研究数据已替换`
          : `${quality.blockingIssues.length} 项阻塞性问题（详见数据质量页）`,
        outputEn: quality.blockingIssues.length === 0
          ? `No blocking issue; ${quality.warnings.length} warning(s). Dataset replaced`
          : `${quality.blockingIssues.length} blocking issue(s), see Data quality`,
        reasonZh: null, reasonEn: null,
        durationMs: durationMs ?? 0,
      });
      const started = performance.now();
      const summary = summarizePainPoints(next, {});
      const matched = summary.reduce((total, item) => total + item.matchedReviewCount, 0);
      record({
        stage: "S3", tool: "phrase_rules", outcome: "accepted",
        actionZh: "按固定短语表匹配痛点标签并保留命中原文偏移", actionEn: "Match pain-point labels with the fixed phrase ruleset and keep source offsets",
        targetZh: `规则集 ${PAIN_POINT_RULESET_VERSION}`,
        targetEn: `Ruleset ${PAIN_POINT_RULESET_VERSION}`,
        outputZh: `${summary.length} 个标签 / ${matched} 次命中`,
        outputEn: `${summary.length} labels / ${matched} matches`,
        reasonZh: null, reasonEn: null,
        durationMs: Math.round((performance.now() - started) * 100) / 100,
      });
    },
    [ledger],
  );

  const loadDemo = useMemo(
    () => () => {
      setCorrections({});
      setAspectOverrides({});
      setDecisionConditions({ continueConditions: [], pauseConditions: [], stopConditions: [] });
      setEconomicScenarios(createEconomicScenarios("demo"));
      setOpportunityWeights({ ...DEFAULT_OPPORTUNITY_WEIGHTS });
      setOpportunityWeightsResetKey((current) => current + 1);
      setEconomicScenariosResetKey((current) => current + 1);
      setStatus("loading");
      setDataset(null);
      setQualityReport(null);
      setIssues([]);
      setError(null);
      setImportState(EMPTY_IMPORT_STATE);
      tryLoadDemoDataset()
        .then((result) => {
          if (result.ok) {
            setDataset(result.dataset);
            setQualityReport(assessQuality(result.dataset));
            setStatus("ready");
            logLoaded(result.dataset);
          } else {
            const issues = result.issues;
            setIssues(issues);
            setError(
              issues.length > 0
                ? `Demo data failed validation (${issues.length} issue(s)).`
                : `Failed to load demo data${result.error ? `: ${result.error}` : "."}`,
            );
            setStatus("error");
          }
        })
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : String(err);
          setError(`Failed to load demo data: ${message}`);
          setStatus("error");
        });
    },
    [logLoaded],
  );

  const importCsv = useMemo(
    () => (productsText: string, reviewsText: string) => {
      const started = performance.now();
      const elapsed = () => Math.round((performance.now() - started) * 100) / 100;
      const result: ImportResult = importResearchCsv(productsText, reviewsText);
      if (!result.ok) {
        // Keep current dataset / quality / badge; only surface the error.
        setImportState({
          ok: false,
          issues: result.issues,
          warnings: [],
          error: `Import failed with ${result.issues.length} blocking issue(s). Current research remains unchanged.`,
          importedAt: null,
        });
        record({
          stage: "S2", tool: "evidence_gate", outcome: "rejected",
          actionZh: "校验并尝试替换研究数据", actionEn: "Validate and attempt to replace the research dataset",
          targetZh: "导入文件", targetEn: "Import files",
          outputZh: `当前研究保持不变`, outputEn: "Current research left unchanged",
          reasonZh: `${result.issues.length} 项阻塞性问题`, reasonEn: `${result.issues.length} blocking issue(s)`,
          durationMs: elapsed(),
        });
        return;
      }
      const nextQuality = assessQuality(result.dataset);
      setCorrections({});
      setAspectOverrides({});
      setDecisionConditions({ continueConditions: [], pauseConditions: [], stopConditions: [] });
      setEconomicScenarios(createEconomicScenarios("user_upload"));
      setOpportunityWeights({ ...DEFAULT_OPPORTUNITY_WEIGHTS });
      setOpportunityWeightsResetKey((current) => current + 1);
      setEconomicScenariosResetKey((current) => current + 1);
      setDataset(result.dataset);
      setQualityReport(nextQuality);
      setImportState({
        ok: true,
        issues: [],
        warnings: result.warnings,
        error: null,
        importedAt: result.dataset.importedAt,
      });
      setStatus("ready");
      logLoaded(result.dataset, elapsed());
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ledger],
  );

  // Auto-load once per provider, not once per `loadDemo` identity. `loadDemo` is rebuilt
  // whenever the ledger writes a row (its deps include `logLoaded`/`record`), so the
  // effect below used to re-run and load the demo twice per fresh session — visible as
  // duplicated gate/ruleset rows in the action log (2026-12-11).
  const autoLoaded = useRef(false);
  useEffect(() => {
    if (autoLoaded.current) return;
    autoLoaded.current = true;
    // Baseline the fingerprints first: the initial load is not a "change".
    fingerprint.current = datasetFingerprint(null);
    loadDemo();
  }, [loadDemo]);

  /**
   * Change watchers. Each ref holds the last observed value; when it differs, the
   * corresponding change kind is announced. Two-phase on purpose: the state that the
   * watcher reads is updated by the same render, so we compare against refs, not props.
   */
  useEffect(() => {
    const next = datasetFingerprint(dataset);
    if (next === fingerprint.current) return;
    const wasLoaded = fingerprint.current !== "none";
    fingerprint.current = next;
    // The very first successful load is not a recompute: nothing existed before.
    if (!wasLoaded) return;
    runRecompute("dataset", computedSteps);
  }, [dataset, computedSteps, runRecompute]);

  useEffect(() => {
    const next = JSON.stringify(Object.keys(corrections).sort());
    if (next === phrasesRef.current) return;
    phrasesRef.current = next;
    if (next === "[]") return;
    runRecompute("phrases", computedSteps);
  }, [corrections, computedSteps, runRecompute]);

  useEffect(() => {
    const next = JSON.stringify(Object.keys(aspectOverrides).sort());
    if (next === aspectsRef.current) return;
    const wasEmpty = aspectsRef.current === "{}";
    aspectsRef.current = next;
    // Seeding overrides at load time is a baseline; a real correction follows (2026-12-11).
    if (wasEmpty) return;
    runRecompute("aspects", computedSteps);
  }, [aspectOverrides, computedSteps, runRecompute]);

  useEffect(() => {
    const next = JSON.stringify(economicScenarios.map((scenario) => [scenario.id, scenario.inputs]));
    if (next === economicsRef.current) return;
    const wasEmpty = economicsRef.current === "[]";
    economicsRef.current = next;
    // Same baseline rule as the weights watcher: the seeded scenarios are not an edit.
    if (wasEmpty) return;
    runRecompute("economics", computedSteps);
  }, [economicScenarios, computedSteps, runRecompute]);

  useEffect(() => {
    const next = JSON.stringify(opportunityWeights);
    if (next === weightsRef.current) return;
    const wasEmpty = weightsRef.current === "{}";
    weightsRef.current = next;
    // `weightsRef` starts empty, so the provider's first commit (defaults) is a baseline,
    // not a change. Anything after that is a real edit (2026-12-11).
    if (wasEmpty) return;
    runRecompute("weights", computedSteps);
  }, [opportunityWeights, computedSteps, runRecompute]);

  useEffect(() => {
    const next = JSON.stringify([
      decisionConditions.continueConditions,
      decisionConditions.pauseConditions,
      decisionConditions.stopConditions,
    ]);
    if (next === conditionsRef.current) return;
    conditionsRef.current = next;
    if (next === '[[],[],[]]') return;
    runRecompute("conditions", computedSteps);
  }, [decisionConditions, computedSteps, runRecompute]);

  const sourceKind = dataset?.sourceKind ?? null;

  const value = useMemo<ResearchContextValue>(
    () => ({
      status,
      dataset,
      sourceKind,
      qualityReport,
      issues,
      error,
      importState,
      loadDemo,
      importCsv,
      aspectOverrides, applyAspectOverride, clearAspectOverride,
      corrections,
      applyReviewCorrection,
      clearReviewCorrection,
      economicScenarios,
      economicScenariosResetKey,
      replaceEconomicScenario,
      opportunityWeights: { ...opportunityWeights },
      opportunityWeightsResetKey,
      replaceOpportunityWeights,
      resetOpportunityWeights,
      decisionConditions: {
        continueConditions: [...decisionConditions.continueConditions],
        pauseConditions: [...decisionConditions.pauseConditions],
        stopConditions: [...decisionConditions.stopConditions],
      },
      replaceDecisionConditions,
      ledger,
      ledgerVersion,
      autoRecompute,
      setAutoRecompute,
      computedSteps,
      lastRecompute,
      markComputed,
    }),
    [ledger, ledgerVersion, autoRecompute, computedSteps, lastRecompute, markComputed, aspectOverrides, applyAspectOverride, clearAspectOverride, status, dataset, sourceKind, qualityReport, issues, error, importState, loadDemo, importCsv, corrections, applyReviewCorrection, clearReviewCorrection, economicScenarios, economicScenariosResetKey, replaceEconomicScenario, opportunityWeights, opportunityWeightsResetKey, replaceOpportunityWeights, resetOpportunityWeights, decisionConditions, replaceDecisionConditions],
  );

  return <ResearchContext.Provider value={value}>{children}</ResearchContext.Provider>;
}

export function useResearch(): ResearchContextValue {
  const ctx = useContext(ResearchContext);
  if (!ctx) {
    throw new Error("useResearch must be used within a ResearchProvider");
  }
  return ctx;
}