"use client";

import { useEffect, useState } from "react";
import type { AIAnalysis, BriefingData } from "../lib/briefing/engine";
import { withVerifiedMarginEvidence } from "../lib/briefing/snapshot-evidence";
import { getActiveCompanyId, isQuickBooksCacheUsable } from "../lib/company-scoped-cache";

const CACHE_KEY = "clearcfo_qb_briefing_cache";
const AI_CACHE_KEY = "clearcfo_qb_ai_analysis_cache";
const ANALYSIS_VERSION = 8;

type Props = { enabled?: boolean };

function briefingSignature(briefing: BriefingData, companyId: string | null): string {
  return JSON.stringify({ analysisVersion: ANALYSIS_VERSION, companyId, verifiedCashFlow: briefing.verifiedCashFlow, cashComparison: briefing.cashComparison, operatingIncome: briefing.operatingIncome, revenue: briefing.revenue, revenueChange: briefing.revenueChange, margin: briefing.grossMargin, marginChange: briefing.marginChange, cash: briefing.cash, cashChange: briefing.cashChange, liveCash: briefing.liveCash ?? null, liveCashAsOf: briefing.liveCashAsOf ?? null, inventory: briefing.inventory, inventoryChange: briefing.inventoryChange, operatingExpense: briefing.operatingExpense, previousOperatingExpense: briefing.previousOperatingExpense, drivers: briefing.drivers, detailDrivers: briefing.detailDrivers, relationships: briefing.relationships, unknowns: briefing.unknowns, trend: briefing.trend, periods: briefing.periods });
}

function normalizePercentageText(value: string): string {
  return value.replace(/(-?\d+)\.0%\b/g, "$1%");
}

function normalizeAnalysis(analysis: AIAnalysis): AIAnalysis {
  return {
    ...analysis,
    executiveSummary: normalizePercentageText(analysis.executiveSummary),
    primaryDriver: normalizePercentageText(analysis.primaryDriver),
    whyItMatters: normalizePercentageText(analysis.whyItMatters),
    managementQuestion: normalizePercentageText(analysis.managementQuestion),
    recommendedAction: normalizePercentageText(analysis.recommendedAction),
    evidence: analysis.evidence.map(normalizePercentageText),
    unknowns: analysis.unknowns?.map(normalizePercentageText),
    actions: analysis.actions.map((action) => ({ ...action, title: normalizePercentageText(action.title), rationale: normalizePercentageText(action.rationale) })),
  };
}

export default function AIAnalysisPanel({ enabled = true }: Props) {
  const [briefing, setBriefing] = useState<BriefingData | null>(null);
  const [briefingCompanyId, setBriefingCompanyId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AIAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const loadCache = async () => {
      try {
        // The cached briefing and analysis belong to exactly one business;
        // never show another business's analysis here.
        const activeCompanyId = await getActiveCompanyId();
        if (!isQuickBooksCacheUsable(activeCompanyId)) return;
        const cachedBriefing = window.localStorage.getItem(CACHE_KEY);
        if (cachedBriefing) {
          const parsed = JSON.parse(cachedBriefing) as BriefingData;
          if (parsed?.companyName && Array.isArray(parsed.alerts)) {
            setBriefing(withVerifiedMarginEvidence(parsed));
            setBriefingCompanyId(activeCompanyId);
          }
        }
        const cachedAnalysis = window.localStorage.getItem(AI_CACHE_KEY);
        const cachedSignature = window.localStorage.getItem(`${AI_CACHE_KEY}_signature`);
        if (cachedAnalysis && cachedSignature && cachedBriefing) {
          const parsedBriefing = JSON.parse(cachedBriefing) as BriefingData;
          if (cachedSignature === briefingSignature(withVerifiedMarginEvidence(parsedBriefing), activeCompanyId)) setAnalysis(normalizeAnalysis(JSON.parse(cachedAnalysis) as AIAnalysis));
        }
      } catch {
        // Ignore malformed local cache and allow a fresh analysis.
      }
    };
    void loadCache();
    const handleSync = (event: Event) => {
      const payload = (event as CustomEvent)?.detail;
      const nextBriefing = payload?.briefing as BriefingData | undefined;
      if (nextBriefing?.companyName && typeof payload.companyId === "string") {
        setBriefing(withVerifiedMarginEvidence(nextBriefing));
        setBriefingCompanyId(payload.companyId);
        setAnalysis(null);
        setError("");
        setExpanded(false);
        window.localStorage.removeItem(AI_CACHE_KEY);
        window.localStorage.removeItem(`${AI_CACHE_KEY}_signature`);
      } else {
        void loadCache();
      }
    };
    window.addEventListener("clearcfo:quickbooks-sync", handleSync);
    return () => window.removeEventListener("clearcfo:quickbooks-sync", handleSync);
  }, [enabled]);

  async function generateAnalysis() {
    if (!briefing || loading) return;
    setLoading(true);
    setError("");
    setExpanded(true);

    const companyId = await getActiveCompanyId();
    if (!companyId || companyId !== briefingCompanyId || !isQuickBooksCacheUsable(companyId)) {
      setLoading(false);
      setError("The current business needs a fresh briefing before analysis.");
      return;
    }
    const body = JSON.stringify({
      companyId,
      source: briefing.source,
      dataAvailability: briefing.dataAvailability,
      companyName: briefing.companyName,
      financialSnapshot: { reportingCurrency: briefing.reportingCurrency,
        operatingIncome: briefing.operatingIncome,
        grossProfit: briefing.grossProfit,
        revenue: briefing.revenue,
        revenueChange: briefing.revenueChange,
        grossMargin: briefing.grossMargin,
        marginChange: briefing.marginChange,
        cash: briefing.cash,
        cashChange: briefing.cashChange,
        liveCashNote: briefing.liveCashNote ?? null,
        liveCash: briefing.liveCash ?? null,
        liveCashAsOf: briefing.liveCashAsOf ?? null,
        inventory: briefing.inventory,
        inventoryChange: briefing.inventoryChange,
        operatingExpense: briefing.operatingExpense,
        previousOperatingExpense: briefing.previousOperatingExpense,
      },
      detectedIssues: briefing.alerts,
      financialDrivers: briefing.drivers,
      driverRelationships: briefing.relationships,
      detailDrivers: briefing.detailDrivers,
      financialRatios: briefing.ratios ?? [],
      monthToDate: briefing.mtdComparison ?? null,
      varianceMovers: (briefing.detailDrivers ?? []).slice(0, 10),
      cashComparison: briefing.source === "upload" ? briefing.cashComparison ?? null : null,
      currentRecommendation: briefing.recommendation,
      businessHealth: briefing.health,
      analysisConfidence: briefing.confidence,
      recentRevenueTrend: briefing.trend.slice(-12),
      periods: briefing.periods.slice(-12),
      multiPeriodInsights: briefing.trendInsights,
      knownUnknowns: briefing.unknowns,
    });

    try {
      let response: Response;
      let lastError = "";
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          response = await fetch("/api/cfo-analysis", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
            cache: "no-store",
          });
          const payload = await response.json();
          if (!response.ok) {
            lastError = payload?.error || "ClearCFO could not generate the AI analysis.";
            if (attempt === 0 && [408, 429, 500, 502, 503, 504].includes(response.status)) {
              await new Promise((resolve) => setTimeout(resolve, 1200));
              continue;
            }
            throw new Error(lastError);
          }
          if (!payload?.analysis) throw new Error("ClearCFO received an empty AI analysis.");
          const nextAnalysis = normalizeAnalysis(payload.analysis as AIAnalysis);
          setAnalysis(nextAnalysis);
          window.localStorage.setItem(AI_CACHE_KEY, JSON.stringify(nextAnalysis));
          window.localStorage.setItem(`${AI_CACHE_KEY}_signature`, briefingSignature(briefing, companyId));
          return;
        } catch (err) {
          lastError = err instanceof Error ? err.message : "ClearCFO could not reach the AI analysis service.";
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 1200));
            continue;
          }
          throw new Error(lastError);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "ClearCFO could not generate the AI analysis.");
    } finally {
      setLoading(false);
    }
  }

  if (!enabled || !briefing) return null;

  return (
    <section className="mx-auto mt-8 w-full max-w-6xl px-5 pb-8 sm:px-8 sm:pb-12 lg:pb-16" aria-labelledby="ai-analysis-heading">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_25px_80px_-35px_rgba(15,23,42,0.25)] sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">AI Analysis</p>
            <h2 id="ai-analysis-heading" className="mt-2 text-2xl font-bold tracking-tight text-slate-900">What should management do next?</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">ClearCFO uses the financial signals above to turn the data into a prioritized management view.</p>
          </div>
          {!analysis ? (
            <button type="button" onClick={() => void generateAnalysis()} disabled={loading} className="self-start rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">{loading ? "Analyzing…" : "View AI Analysis"}</button>
          ) : (
            <button type="button" onClick={() => setExpanded((current) => !current)} className="self-start rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-all duration-200 hover:border-blue-300 hover:bg-slate-50">{expanded ? "Hide AI Analysis" : "View AI Analysis"}</button>
          )}
        </div>

        {loading && <div className="mt-6 rounded-2xl bg-slate-50 p-5 text-sm text-slate-600">Analyzing financial signals…</div>}
        {error && <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm leading-6 text-red-700"><p>{error}</p><button type="button" onClick={() => void generateAnalysis()} disabled={loading} className="mt-3 font-semibold text-red-800 underline underline-offset-2 disabled:opacity-50">Try again</button></div>}

        {analysis && expanded && (
          <div className="mt-6 space-y-5">
            <div className="rounded-2xl bg-slate-50 p-5"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Executive summary</p><p className="mt-2 text-sm leading-6 text-slate-700">{analysis.executiveSummary}</p></div>
            <div className="grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border border-slate-200 p-5"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Primary driver</p><p className="mt-2 text-sm leading-6 text-slate-700">{analysis.primaryDriver}</p></div><div className="rounded-2xl border border-slate-200 p-5"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Why it matters</p><p className="mt-2 text-sm leading-6 text-slate-700">{analysis.whyItMatters}</p></div></div>
            <div className="rounded-2xl border border-slate-200 p-5"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Management question</p><p className="mt-2 text-sm leading-6 text-slate-700">{analysis.managementQuestion}</p></div>
            <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-5"><p className="text-xs font-bold uppercase tracking-wide text-blue-600">Recommended action</p><p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{analysis.recommendedAction}</p></div>
            {analysis.evidence?.length > 0 && <div className="rounded-2xl border border-slate-200 p-5"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Evidence</p><ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">{analysis.evidence.map((item, index) => <li key={`${item}-${index}`}>• {item}</li>)}</ul></div>}
            {analysis.actions?.length > 0 && <div><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Priority actions</p><div className="mt-3 space-y-3">{analysis.actions.map((action, index) => <div key={`${action.title}-${index}`} className="rounded-2xl border border-slate-200 p-5"><div className="flex items-center justify-between gap-3"><p className="font-semibold text-slate-900">{action.title}</p><span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{action.priority}</span></div><p className="mt-2 text-sm leading-6 text-slate-600">{action.rationale}</p></div>)}</div></div>}
            {(analysis.unknowns ?? []).length > 0 && <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5"><p className="text-xs font-bold uppercase tracking-wide text-amber-700">Known unknowns</p><ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700">{(analysis.unknowns ?? []).map((item, index) => <li key={`${item}-${index}`}>• {item}</li>)}</ul></div>}
          </div>
        )}
      </div>
    </section>
  );
}
