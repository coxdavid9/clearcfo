"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import OnboardingFlow from "./OnboardingFlow";
import BusinessSwitcher from "./BusinessSwitcher";
import PlanSelection from "./PlanSelection";
import EmergingConstraintsCard from "./EmergingConstraintsCard";
import BriefingCashFlow from "./BriefingCashFlow";
import { formatCashEvidence } from "../lib/briefing/cash-evidence";
import { cashDeclineQuestion, resolveSnapshotEvidence, resolveInventorySnapshotEvidence, verifyCashComparison, hasCurrentMarginEvidence, withVerifiedMarginEvidence, SNAPSHOT_EVIDENCE_VERSION } from "../lib/briefing/snapshot-evidence";
import { comparableFinancialPeriods } from "../lib/briefing/periods";
import { briefingGuidance } from "../lib/briefing/briefing-priorities";
import {
  type BriefingData,
  demoData,
  formatPercentValue,
  analyzeWorkbook,
  buildDeterministicExecutiveSummary,
} from "../lib/briefing/engine";
import { publicDemoBriefing } from "../lib/briefing/public-demo-data";
import {
  getActiveCompanyId,
  isExcelCacheUsable,
  saveExcelBriefingCache,
  saveAnalysisInput,
  evictQuickBooksCache,
  isQuickBooksCacheUsable,
  saveQuickBooksBriefingCache,
} from "../lib/company-scoped-cache";


function displayChange(value: number, metricKey?: string): string {
  if (!Number.isFinite(value)) return "—";
  if (metricKey === "margin") {
    return `${value > 0 ? "+" : ""}${Number(value.toFixed(1))} pts`;
  }
  return `${value > 0 ? "+" : ""}${formatPercentValue(value)}`;
}

function formatTrendValue(metricKey: string, value: number, reportingCurrency?: string): string {
  return metricKey === "margin" ? `${value.toFixed(1)}%` : formatCashEvidence(value, reportingCurrency);
}

function KpiDrilldown({ breakdown, reportingCurrency }: {
  breakdown?: NonNullable<BriefingData["kpiBreakdowns"]>[keyof NonNullable<BriefingData["kpiBreakdowns"]>];
  reportingCurrency?: string;
}) {
  if (!breakdown) return null;
  const walkMoney = (value: number) => formatCashEvidence(value, reportingCurrency);
  const total = breakdown.rows.reduce((sum, row) => sum + Math.max(0, row.current), 0);
  return (
    <div className="mt-5 min-h-[220px] border-t border-slate-200 pt-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">{breakdown.title}</p>
        <p className="text-xs font-medium text-slate-400">{breakdown.asOfLabel || breakdown.periodLabel}</p>
      </div>
      {breakdown.variant === "bars" ? (
        breakdown.rows.length ? (
          <div className="mt-4 space-y-4">
            {breakdown.rows.map((row) => {
              const share = total > 0 ? Math.round((Math.max(0, row.current) / total) * 100) : 0;
              return (
                <div key={row.label}>
                  <div className="flex items-center justify-between gap-3 text-sm"><p className="font-medium text-slate-800">{row.label}</p><p className="font-semibold tabular-nums text-slate-900">{walkMoney(row.current)}</p></div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${share}%` }} /></div>
                  <p className="mt-1 text-[10px] font-medium text-slate-400">{share}% of breakdown</p>
                </div>
              );
            })}
          </div>
        ) : null
      ) : (
        <div className="mt-4 space-y-2">
          {breakdown.previousPeriodLabel && (
            <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] gap-3 text-right text-xs text-slate-600">
              <span />
              <span>{breakdown.periodLabel}</span>
              <span>{breakdown.previousPeriodLabel}</span>
            </div>
          )}
          {breakdown.rows.map(row => (
            <div key={row.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-slate-100 py-2 text-sm last:border-0"
              style={breakdown.previousPeriodLabel ? { gridTemplateColumns: "minmax(0,1fr) 5.5rem 5.5rem" } : undefined}>
              <p className="font-medium text-slate-700">{row.label}</p>
              <p className="text-right font-semibold tabular-nums text-slate-900">{walkMoney(row.current)}</p>
              {breakdown.previousPeriodLabel && <p className="text-right tabular-nums text-slate-600">{row.previous == null ? "Unavailable" : walkMoney(row.previous)}</p>}
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-3"><p className="text-sm leading-6 text-slate-700">{breakdown.insight}</p></div>
    </div>
  );
}
export default function CFOBriefing({ demoMode = false }: { demoMode?: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [trendsOpen, setTrendsOpen] = useState(false);
  const trendsRef = useRef<HTMLDetailsElement>(null);
  const companyIdRef = useRef<string | null>(null);
  const [savedData, setData] = useState<BriefingData>(demoMode ? publicDemoBriefing : demoData);
  const data = useMemo(() => withVerifiedMarginEvidence(savedData), [savedData]);
  const [liveSource, setLiveSource] = useState<"demo" | "upload" | "quickbooks">("demo");
  const [hasValidAnalysis, setHasValidAnalysis] = useState(demoMode);
  const [isLoading, setIsLoading] = useState(!demoMode);
  const [uploading, setUploading] = useState(false);
  const [selectedFileLabel, setSelectedFileLabel] = useState("");
  const [error, setError] = useState("");
  const [syncNotice, setSyncNotice] = useState("");
  const [lastSyncedLabel, setLastSyncedLabel] = useState("");
  const [onboardingStep, setOnboardingStep] = useState<"welcome" | "connect" | "building">("welcome");
  const [onboardingSource, setOnboardingSource] = useState<"quickbooks" | "excel">("quickbooks");
  const [readyBanner, setReadyBanner] = useState(false);
  const [billingLoading, setBillingLoading] = useState(!demoMode);
  const [billingLocked, setBillingLocked] = useState(false);
  const [billingCancelled, setBillingCancelled] = useState(false);
  const [billingInfo, setBillingInfo] = useState<{plan:"core"|"pro"|null;interval:"month"|"year"|null;status:string|null;trialEndsAt:string|null}>({plan:null,interval:null,status:null,trialEndsAt:null});

  const onboardingSyncing = () => {
    try { return sessionStorage.getItem("clearcfo_onboarding_syncing") === "1"; } catch { return false; }
  };
  const markBriefingReady = () => {
    const wasSyncing = onboardingSyncing();
    try { sessionStorage.removeItem("clearcfo_onboarding_syncing"); } catch {}
    if (wasSyncing) {
      try {
        if (localStorage.getItem("clearcfo_briefing_ready_seen") !== "1") setReadyBanner(true);
      } catch {}
    }
  };
  const marginBaseline = data.drivers.some((driver) => driver.id === "margin-baseline");
  const zeroCogsNote = data.drivers.some((driver) => driver.id === "account-classification-review");
  const snapshotEvidence = resolveSnapshotEvidence(data);
  const inventorySnapshot = useMemo(() => resolveInventorySnapshotEvidence(data), [data]);
  const profitAvailable = snapshotEvidence.netProfit != null && snapshotEvidence.previousProfit != null &&
    !!snapshotEvidence.comparisonPeriod && !!snapshotEvidence.reportingPeriod;
  const [activeMetricKey, setActiveMetricKey] = useState<"revenue" | "margin" | "profit" | "cash" | "inventory">("revenue");
  const activeMetric = useMemo(() => {
    if (activeMetricKey === "profit") {
      // Only the public fixture has a fully reconciled six-month income history.
      // Preserve the source-backed current/prior comparison for customer data.
      if (demoMode && profitAvailable) {
        const series = data.trendSeries.find((series) => series.name === "Net profit");
        if (series) return series;
      }
      return {
        name: "Net profit",
        values: profitAvailable ? [snapshotEvidence.previousProfit, snapshotEvidence.netProfit] : [],
        periods: profitAvailable ? data.periods.slice(-2) : [],
      };
    }
    if (activeMetricKey === "inventory" && inventorySnapshot) return inventorySnapshot.series;
    const metricLabels: Record<string, string> = {
      revenue: "Revenue",
      margin: "Gross Margin",
      cash: "Cash Position",
      inventory: "Inventory",
    };
    const label = metricLabels[activeMetricKey] || "Revenue";
    return data.trendSeries?.find((series) => series.name === label) || {
      name: label,
      values: [],
      periods: [],
    };
  }, [activeMetricKey, demoMode, data.trendSeries, data.periods, profitAvailable, snapshotEvidence.previousProfit, snapshotEvidence.netProfit, inventorySnapshot]);

  const legacyMargin = activeMetricKey === "margin" && !hasCurrentMarginEvidence(data);
  const sourceTrendPeriods = activeMetric.periods || [];
  const trendIsComparable = demoMode || sourceTrendPeriods.length < 2 || comparableFinancialPeriods(sourceTrendPeriods);
  const trendValues = legacyMargin || !trendIsComparable ? [] : activeMetric.values || [];
  const trendPeriods = trendIsComparable ? sourceTrendPeriods : [];
  const activeMetricDefinition = useMemo(() => {
    const metricsByKey = {
      revenue: { change: data.revenueChange, current: data.revenue },
      margin: { change: data.marginChange, current: data.grossMargin },
      cash: { change: data.cashChange, current: data.cash },
      inventory: { change: data.inventoryChange, current: data.inventory },
    } as const;
    return metricsByKey[activeMetricKey as keyof typeof metricsByKey] || metricsByKey.revenue;
  }, [activeMetricKey, data.revenueChange, data.marginChange, data.cashChange, data.inventoryChange, data.revenue, data.grossMargin, data.cash, data.inventory]);
  const trendChange = activeMetricKey === "profit"
    ? profitAvailable ? Number(snapshotEvidence.netProfit) - Number(snapshotEvidence.previousProfit) : Number.NaN
    : activeMetricKey === "margin" ? snapshotEvidence.marginChange ?? Number.NaN
    : activeMetricKey === "revenue" ? snapshotEvidence.revenueChange ?? Number.NaN
    : activeMetricKey === "inventory" && inventorySnapshot ? inventorySnapshot.change ?? Number.NaN : activeMetricDefinition.change;

  const trendPoints = useMemo(() => {
    const finiteValues = trendValues
      .map((value) => (value === null || value === undefined ? null : Number(value)))
      .filter((value): value is number => Number.isFinite(value));
    if (!finiteValues.length) return [];

    const width = 720;
    const height = 220;
    const left = 18;
    const right = 18;
    const top = 22;
    const bottom = 30;
    const min = Math.min(...finiteValues);
    const max = Math.max(...finiteValues);
    const range = max - min;

    return trendValues.flatMap((value, index) => {
      if (value === null || value === undefined) return [];
      const numericValue = Number(value);
      if (!Number.isFinite(numericValue)) return [];
      const x = trendValues.length === 1 ? width / 2 : left + (index / (trendValues.length - 1)) * (width - left - right);
      const normalized = range === 0 ? 0.5 : (numericValue - min) / range;
      const y = top + (1 - normalized) * (height - top - bottom);
      return [{ x, y, value: numericValue, index }];
    });
  }, [trendValues]);

  const trendSegments = useMemo(() => {
    const segments: Array<typeof trendPoints> = [];
    let current: typeof trendPoints = [];
    let previousIndex = -2;

    for (const point of trendPoints) {
      if (point.index !== previousIndex + 1 && current.length) {
        segments.push(current);
        current = [];
      }
      current.push(point);
      previousIndex = point.index;
    }

    if (current.length) segments.push(current);
    return segments;
  }, [trendPoints]);

  const trendLabelIndices = useMemo(() => {
    const last = Math.max(0, trendPeriods.length - 1);
    if (trendPeriods.length <= 6) return Array.from({ length: trendPeriods.length }, (_, i) => i);
    return Array.from(new Set([0, Math.round(last / 3), Math.round((last * 2) / 3), last]));
  }, [trendPeriods.length]);
  const { reportingPeriod, comparisonPeriod } = snapshotEvidence;
  const verifiedComparison = verifyCashComparison(data.cashComparison);
  const cashQuestion = cashDeclineQuestion(verifiedComparison);
  const deterministicManagementQuestions = useMemo(() => {
    const money = (value: number) => formatCashEvidence(value, data.reportingCurrency);
    const questions: Array<{ category: string; question: string }> = [];
    const priorFromChange = (current: number, change: number): number | null => {
      if (!Number.isFinite(current) || !Number.isFinite(change) || change === -100) return null;
      const prior = current / (1 + change / 100);
      return Number.isFinite(prior) ? prior : null;
    };
    const changeDescription = (current: number, change: number): string => {
      const prior = priorFromChange(current, change);
      if (prior === null) return "the prior-period comparison is unavailable";
      const delta = current - prior;
      const percentText = formatPercentValue(Math.abs(change));
      if (Math.abs(change) >= 100 || Math.abs(prior) < 1000) {
        return `${delta >= 0 ? "up" : "down"} ${money(Math.abs(delta))} (${percentText}) from ${money(prior)}`;
      }
      return `${delta >= 0 ? "up" : "down"} ${percentText}`;
    };
    if (snapshotEvidence.revenueChange !== null) {
      questions.push({
        category: "Revenue",
        question: `Revenue is ${money(data.revenue)} and moved ${changeDescription(data.revenue, data.revenueChange)} versus the prior period. What changed in customer volume, pricing, or mix to produce that movement?`,
      });
    }
    const currentExpense = data.operatingExpense ?? 0;
    const previousExpense = data.previousOperatingExpense ?? 0;
    if (comparisonPeriod && Number.isFinite(data.operatingExpense) && Number.isFinite(data.previousOperatingExpense) && (currentExpense !== 0 || previousExpense !== 0)) {
      const delta = currentExpense - previousExpense;
      questions.push({
        category: "Expenses",
        question: `Operating expenses moved from ${money(previousExpense)} to ${money(currentExpense)} (${delta >= 0 ? "+" : ""}${money(delta)}). Which expense accounts make up that change, and which costs are recurring?`,
      });
    } else if (snapshotEvidence.revenueChange !== null) {
      questions.push({
        category: "Expenses",
        question: "Which expense accounts are responsible for the largest change in operating costs, and which increases are recurring versus one-time?",
      });
    }
    if (cashQuestion) questions.push({ category: "Cash", question: cashQuestion });
    if (snapshotEvidence.marginChange !== null && snapshotEvidence.marginChange < -2) {
      questions.push({
        category: "Margin",
        question: `Gross margin declined ${Math.abs(data.marginChange).toFixed(1)} percentage points. Was the movement driven by pricing, product mix, or direct-cost changes?`,
      });
    }
    if (comparisonPeriod && snapshotEvidence.revenueChange !== null &&
      (data.source !== "upload" || data.inventoryMatchesPnl === true) &&
      Number.isFinite(data.inventoryChange) && data.inventoryChange !== 0) {
      questions.push({
        category: "Inventory",
        question: `Inventory is ${money(data.inventory)} and moved ${changeDescription(data.inventory, data.inventoryChange)} versus the prior period. Is inventory moving in line with sales, and are any items becoming slow-moving?`,
      });
    }
    return questions.slice(0, 5);
  }, [data.reportingCurrency, comparisonPeriod, data.revenue, data.revenueChange, data.operatingExpense, data.previousOperatingExpense, data.cash, data.cashChange, data.marginChange, data.inventory, data.inventoryChange, data.source, data.inventoryMatchesPnl, cashQuestion, snapshotEvidence.revenueChange, snapshotEvidence.marginChange]);

  const deterministicAnalysis = buildDeterministicExecutiveSummary(data);
  const demoTakeaway = "September sales rose 10%, but gross profit fell $2,400. Inventory and unpaid invoices tied up $47,000, partly offset by a $27,000 increase in unpaid supplier bills. Check when those bills come due before placing the next order.";


  function formatSyncedAt(raw: string | null): string {
    try {
      const time = raw ? new Date(raw).getTime() : NaN;
      return Number.isFinite(time) ? new Date(time).toLocaleString() : "";
    } catch {
      return "";
    }
  }

  async function loadQuickBooksBriefing() {
    try {
      let statusPayload: any = null;
      let statusOk = false;
      try {
        const statusResponse = await fetch("/api/quickbooks/status", { cache: "no-store" });
        statusOk = statusResponse.ok;
        statusPayload = await statusResponse.json();
      } catch {
        // A transient non-JSON status response must not error the whole page:
        // fall through to the cached briefing below.
      }
      const activeCompanyId = statusOk ? (statusPayload?.activeCompanyId || statusPayload?.connection?.companyId || null) : null;
      companyIdRef.current = activeCompanyId;
      const cachedBriefing = window.localStorage.getItem("clearcfo_qb_briefing_cache");
      let cached: BriefingData | null = null;
      let cachedSyncedAt: string | null = null;
      let excelCached: BriefingData | null = null;
      let excelUploadedAt: string | null = null;
      try {
        const storedExcelBriefing = window.localStorage.getItem("clearcfo_excel_briefing");
        if (isExcelCacheUsable(activeCompanyId) && storedExcelBriefing) {
          const parsed = JSON.parse(storedExcelBriefing) as BriefingData;
          if (parsed?.companyName && Array.isArray(parsed.alerts)) excelCached = parsed;
        }
        excelUploadedAt = window.localStorage.getItem("clearcfo_excel_uploaded_at");
      } catch {
        excelCached = null;
        excelUploadedAt = null;
      }
      try {
        if (cachedBriefing) cached = JSON.parse(cachedBriefing) as BriefingData;
        cachedSyncedAt = window.localStorage.getItem("clearcfo_qb_last_synced_at");
      } catch {
        cached = null;
        cachedSyncedAt = null;
      }

      let serverBriefing: BriefingData | null = null;
      let serverSyncedAt: string | null = null;
      try {
        const latestResponse = await fetch("/api/briefing/latest", { cache: "no-store" });
        if (latestResponse.ok) {
          const latestPayload = await latestResponse.json();
          if (latestPayload?.briefing?.companyName && Array.isArray(latestPayload.briefing.trend)) {
            serverBriefing = latestPayload.briefing as BriefingData;
            serverSyncedAt = typeof latestPayload.syncedAt === "string" ? latestPayload.syncedAt : null;
          }
        }
      } catch {
        // Server storage is optional; preserve the existing local-cache fallback.
      }

      const serverTime = serverSyncedAt ? new Date(serverSyncedAt).getTime() : NaN;
      const cachedTime = cachedSyncedAt ? new Date(cachedSyncedAt).getTime() : NaN;
      const useServerBriefing = Boolean(serverBriefing) && (
        !cached ||
        !Number.isFinite(cachedTime) ||
        (Number.isFinite(serverTime) && serverTime > cachedTime)
      );
      if (useServerBriefing && serverBriefing) {
        cached = serverBriefing;
        cachedSyncedAt = serverSyncedAt;
      }

      const selectedServerBriefing = useServerBriefing && Boolean(serverBriefing);
      if (!isQuickBooksCacheUsable(activeCompanyId)) {
        cached = selectedServerBriefing ? serverBriefing : null;
      }
      if (selectedServerBriefing && cached && activeCompanyId) {
        saveQuickBooksBriefingCache(cached, activeCompanyId);
        if (serverSyncedAt) window.localStorage.setItem("clearcfo_qb_last_synced_at", serverSyncedAt);
      }
      if (!statusOk || !statusPayload?.connection?.connected) {
        if (statusOk) {
          evictQuickBooksCache();
        }
        if (excelCached) {
          setData(excelCached);
          setLiveSource("upload");
          setHasValidAnalysis(true);
          setError("");
          setSyncNotice("");
          setLastSyncedLabel(excelUploadedAt || "");
          saveAnalysisInput(excelCached, activeCompanyId);
          return;
        }
        if (!statusOk && cached?.companyName && Array.isArray(cached.alerts)) {
          setData(cached);
          setLiveSource("quickbooks");
          setHasValidAnalysis(true);
          saveAnalysisInput(cached, activeCompanyId);
          setLastSyncedLabel(formatSyncedAt(cachedSyncedAt));
        } else {
          setLiveSource("demo");
          setHasValidAnalysis(false);
          setError("");
          setSyncNotice("");
          setLastSyncedLabel("");
        }
        return;
      }
      try {
        const response = await fetch("/api/quickbooks/sync", { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok || !payload?.briefing) {
          throw new Error(payload?.error || "ClearCFO could not load your QuickBooks financial data.");
        }

        const briefing = payload.briefing as BriefingData;
        setData(briefing);
        setLiveSource("quickbooks");
        setHasValidAnalysis(true);
        setError("");
        setSyncNotice("");
        setLastSyncedLabel(formatSyncedAt(payload.syncedAt || null));
        window.localStorage.setItem("clearcfo_qb_initial_sync", "complete");
        saveQuickBooksBriefingCache(briefing, payload.companyId);
        if (payload.syncedAt) window.localStorage.setItem("clearcfo_qb_last_synced_at", payload.syncedAt);
        saveAnalysisInput(briefing, companyIdRef.current);
        markBriefingReady();
      } catch (syncErr) {
        if (cached?.companyName && Array.isArray(cached.alerts)) {
          setData(cached);
          setLiveSource("quickbooks");
          setHasValidAnalysis(true);
          saveAnalysisInput(cached, activeCompanyId);
          const staleLabel = formatSyncedAt(window.localStorage.getItem("clearcfo_qb_last_synced_at"));
          setLastSyncedLabel(staleLabel);
          setSyncNotice(staleLabel ? `Couldn't refresh your QuickBooks data — showing your last synced briefing from ${staleLabel}.` : "Couldn't refresh your QuickBooks data — showing your last synced briefing.");
          return;
        }
        throw syncErr;
      }
    } catch (err) {
      setHasValidAnalysis(false);
      try { sessionStorage.removeItem("clearcfo_onboarding_syncing"); } catch {}
      setOnboardingStep("connect");
      setError(err instanceof Error ? err.message : "ClearCFO could not load your QuickBooks financial data.");
    }
  }

  useEffect(() => {
    if (demoMode) return; // The public demo must never call billing or customer APIs.
    let cancelled = false;
    if (new URLSearchParams(window.location.search).get("billing") === "cancelled") setBillingCancelled(true);
    void fetch("/api/billing/status", { cache: "no-store" }).then(async (response) => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Unable to check billing status.");
      if (cancelled) return;
      setBillingInfo({
        plan: payload?.plan === "core" || payload?.plan === "pro" ? payload.plan : null,
        interval: payload?.interval === "month" || payload?.interval === "year" ? payload.interval : null,
        status: typeof payload?.status === "string" ? payload.status : null,
        trialEndsAt: typeof payload?.trialEndsAt === "string" ? payload.trialEndsAt : null,
      });
      setBillingLocked(payload?.hasAccess !== true);
      setBillingLoading(false);
    }).catch((error) => {
      if (cancelled) return;
      setBillingLocked(true);
      setBillingLoading(false);
      setError(error instanceof Error ? error.message : "Unable to check billing status.");
    });
    return () => { cancelled = true; };
  }, [demoMode]);

  useEffect(() => {
    if (demoMode) return; // The public demo must never load QuickBooks, caches or onboarding.
    if (billingLoading || billingLocked) return;
    try {
      const syncing = sessionStorage.getItem("clearcfo_onboarding_syncing") === "1";
      const seen = localStorage.getItem("clearcfo_onboarding_seen") === "1";
      if (syncing) setOnboardingStep("building");
      else setOnboardingStep(seen ? "connect" : "welcome");
    } catch {}
    const handleOnboardingConnect = () => setOnboardingStep("connect");
    const handleOnboardingWelcome = () => setOnboardingStep("welcome");
    window.addEventListener("clearcfo:onboarding-connect", handleOnboardingConnect);
    window.addEventListener("clearcfo:onboarding-welcome", handleOnboardingWelcome);
    void loadQuickBooksBriefing().finally(() => {
      setIsLoading(false);
      (window as unknown as { __clearcfoBriefingReady?: boolean }).__clearcfoBriefingReady = true;
      window.dispatchEvent(new CustomEvent("clearcfo:briefing-ready"));
    });
    const handleSync = (event: Event) => {
      const payload = (event as CustomEvent)?.detail;
      if (payload?.briefing && payload?.companyId === companyIdRef.current && companyIdRef.current) {
        const briefing = payload.briefing as BriefingData;
        setData(briefing);
        setLiveSource("quickbooks");
        setHasValidAnalysis(true);
        setError("");
        setSyncNotice("");
        setLastSyncedLabel(formatSyncedAt(window.localStorage.getItem("clearcfo_qb_last_synced_at")));
        saveAnalysisInput(briefing, companyIdRef.current);
        markBriefingReady();
        return;
      }
      void loadQuickBooksBriefing();
    };
    const handleDisconnect = () => {
      evictQuickBooksCache();
      setLiveSource("demo");
      setHasValidAnalysis(false);
      setIsLoading(false);
      (window as unknown as { __clearcfoBriefingReady?: boolean }).__clearcfoBriefingReady = true;
      window.dispatchEvent(new CustomEvent("clearcfo:briefing-ready"));
      setError("");
      setSyncNotice("");
      setLastSyncedLabel("");
    };
    window.addEventListener("clearcfo:quickbooks-sync", handleSync);
    window.addEventListener("clearcfo:quickbooks-disconnected", handleDisconnect);
    return () => {
      window.removeEventListener("clearcfo:quickbooks-sync", handleSync);
      window.removeEventListener("clearcfo:quickbooks-disconnected", handleDisconnect);
      window.removeEventListener("clearcfo:onboarding-connect", handleOnboardingConnect);
      window.removeEventListener("clearcfo:onboarding-welcome", handleOnboardingWelcome);
    };
  }, [demoMode, billingLoading, billingLocked]);

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    setUploading(true);
    setHasValidAnalysis(false);
    setError("");
    setOnboardingSource("excel");
    setOnboardingStep("building");
    try { sessionStorage.setItem("clearcfo_onboarding_syncing", "1"); } catch {}
    try {
      const workbook = XLSX.utils.book_new();
      const usedSheetNames = new Set<string>();

      const appendSheet = (sheet: XLSX.WorkSheet, requestedName: string) => {
        // First file wins on sheet-name collisions; later sheets are suffixed.
        const baseName = requestedName.replace(/[\\/?*\[\]:]/g, " ").trim().slice(0, 31) || "Sheet";
        let sheetName = baseName;
        let suffix = 2;
        while (usedSheetNames.has(sheetName)) {
          const suffixText = ` (${suffix++})`;
          sheetName = `${baseName.slice(0, Math.max(1, 31 - suffixText.length))}${suffixText}`;
        }
        usedSheetNames.add(sheetName);
        XLSX.utils.book_append_sheet(workbook, sheet, sheetName);
      };

      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const parsed = XLSX.read(buffer, { cellDates: true });
        const isCsv = /\.csv$/i.test(file.name);
        if (isCsv) {
          const sheet = parsed.Sheets[parsed.SheetNames[0]];
          if (sheet) appendSheet(sheet, file.name.replace(/\.[^.]+$/, ""));
          continue;
        }
        for (const sheetName of parsed.SheetNames) {
          const sheet = parsed.Sheets[sheetName];
          if (sheet) appendSheet(sheet, sheetName);
        }
      }

      if (!workbook.SheetNames.length) {
        throw new Error("We couldn't find a readable worksheet in the selected files. Please check the file format and sheet names.");
      }

      const companyId = await getActiveCompanyId();
      if (!companyId) throw new Error("We could not verify your business. Refresh the page before uploading.");
      companyIdRef.current = companyId;
      const analyzed = analyzeWorkbook(workbook);
      setData(analyzed);
      setLiveSource("upload");
      setSelectedFileLabel(files.length === 1 ? files[0].name : `${files.length} files: ${files.map((file) => file.name).join(", ")}`);
      setHasValidAnalysis(true);
      setSyncNotice("");
      const uploadedAt = new Date().toISOString();
      setLastSyncedLabel(uploadedAt);
      saveExcelBriefingCache(analyzed, uploadedAt, companyId);
      saveAnalysisInput(analyzed, companyId);
      markBriefingReady();
    } catch (err) {
      setHasValidAnalysis(false);
      try { sessionStorage.removeItem("clearcfo_onboarding_syncing"); } catch {}
      setOnboardingStep("connect");
      setError(err instanceof Error ? err.message : "We couldn't read that workbook. Please check the file format and sheet names.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  const emptyState = (
    <OnboardingFlow
      step={onboardingStep}
      source={onboardingSource}
      error={error}
      onUpload={() => fileRef.current?.click()}
      onBack={onboardingStep === "connect" && localStorage.getItem("clearcfo_onboarding_seen") === "1" ? () => {
        localStorage.removeItem("clearcfo_onboarding_seen");
        setOnboardingStep("welcome");
      } : undefined}
    />
  );

  const verifiedCashFlow = data.verifiedCashFlow;
  const cashComparison = verifiedComparison ?? (demoMode && data.previousCash !== undefined ? {
    opening: { period: comparisonPeriod ?? "Prior period", value: data.previousCash },
    closing: { period: reportingPeriod ?? "Reporting period", value: data.cash },
    currency: "USD",
  } : null);
  const cashPoint = cashComparison?.closing ?? (verifiedCashFlow && Number.isFinite(verifiedCashFlow.closing)
    ? { period: verifiedCashFlow.end, value: verifiedCashFlow.closing } : null);
  const cashPrior = cashComparison?.opening;
  const cashDelta = cashComparison?.closing && cashPrior ? cashComparison.closing.value - cashPrior.value : null;
  const money = (value: number, signed = false) => formatCashEvidence(value, data.reportingCurrency, signed);
  const { netProfit, previousProfit } = snapshotEvidence;
  const revenueComparable = snapshotEvidence.revenueChange !== null;
  const marginComparable = snapshotEvidence.marginChange !== null;
  const trendCurrency = activeMetricKey === "cash" ? data.cashComparison?.currency ?? data.reportingCurrency : data.reportingCurrency;
  const cashCurrency = cashComparison?.currency ?? verifiedCashFlow?.currency ?? data.reportingCurrency;
  const snapshot = [
    { key: "revenue", label: "Revenue", value: snapshotEvidence.revenue !== null ? money(snapshotEvidence.revenue) : "Unavailable",
      delta: revenueComparable && Number.isFinite(data.revenueChange) ? displayChange(data.revenueChange) : null },
    { key: "margin", label: "Gross margin", value: snapshotEvidence.margin !== null ? formatPercentValue(snapshotEvidence.margin) : "Unavailable",
      delta: marginComparable && Number.isFinite(data.marginChange) ? `${data.marginChange > 0 ? "+" : ""}${Number(data.marginChange.toFixed(1))} percentage points` : null },
    { key: profitAvailable ? "profit" : null, label: "Net profit", value: netProfit == null ? "Unavailable" : money(netProfit),
      delta: netProfit != null && previousProfit != null && comparisonPeriod ? money(netProfit - previousProfit, true) : null },
    { key: "cash", label: "Cash balance",
      value: cashPoint ? formatCashEvidence(cashPoint.value, cashCurrency) : "Unavailable",
      delta: cashDelta == null ? null : formatCashEvidence(cashDelta, cashCurrency, true),
      period: cashPoint?.period, comparison: cashPrior?.period },
    ...(inventorySnapshot ? [{ key: "inventory" as const, label: "Inventory", value: money(inventorySnapshot.value),
      delta: inventorySnapshot.change === null ? null : displayChange(inventorySnapshot.change),
      period: inventorySnapshot.period, comparison: inventorySnapshot.comparison }] : []),
  ] as const;
  const liveCashNote = data.liveCashAsOf && typeof data.liveCash === "number" && Number.isFinite(data.liveCash)
    ? `Live: ${formatCashEvidence(data.liveCash, data.reportingCurrency ?? cashComparison?.currency)} · as of ${data.liveCashAsOf}`
    : data.liveCashNote;
  const mtd = data.mtdComparison;
  const attentionCandidates = useMemo(() => {
    const driverCandidates = data.drivers
      .filter(driver => {
        if (driver.id === "cash-pressure") {
          return data.source === "upload" ? Boolean(cashQuestion)
            : data.source === "demo" || data.snapshotEvidenceVersion === SNAPSHOT_EVIDENCE_VERSION;
        }
        if (driver.id === "margin-pressure") return marginComparable;
        return true;
      })
      .map((driver) => ({
      id: driver.id,
      title: driver.title,
      observation: driver.id === "cash-pressure" && data.source === "upload" && verifiedComparison?.opening
        ? `${driver.observation.replace(/ from the prior period\.$/, ".")} Cash comparison · ${verifiedComparison.opening.period} to ${verifiedComparison.closing.period}.`
        : driver.observation,
      severity: driver.severity,
      estimatedImpact: driver.estimatedImpact,
      ...briefingGuidance(driver),
    }));
    const ratioCandidates = (data.ratios || [])
      .filter((ratio) => ratio.health !== "strong")
      .map((ratio) => ({
        id: `ratio-${ratio.id}`,
        title: ratio.label,
        observation: ratio.value,
        reason: ratio.interpretation,
        action: "Review the balance-sheet balances behind the flagged ratios with your bookkeeper.",
        severity: ratio.health === "attention" ? "High" : "Medium",
        estimatedImpact: undefined,
      }));
    const severityRank: Record<string, number> = { High: 3, Medium: 2, Watch: 1 };
    return [...driverCandidates, ...ratioCandidates].sort((a, b) =>
      (b.estimatedImpact ?? -1) - (a.estimatedImpact ?? -1) || severityRank[b.severity] - severityRank[a.severity]);
  }, [data.drivers, data.ratios, data.source, data.snapshotEvidenceVersion, cashQuestion, marginComparable, verifiedComparison?.opening?.period, verifiedComparison?.closing.period]);
  const [showAllAttention, setShowAllAttention] = useState(false);
  const visibleAttention = showAllAttention ? attentionCandidates : attentionCandidates.slice(0, 3);
  const nextSteps = [...new Set(attentionCandidates.map(item => item.action))].slice(0, 3);
  const positiveDevelopments = [
    revenueComparable && data.revenueChange >= 5
      ? `Revenue grew ${formatPercentValue(data.revenueChange)} versus ${comparisonPeriod}.` : null,
    marginComparable && data.marginChange >= 2 && !marginBaseline && !zeroCogsNote
      ? `Gross margin improved ${data.marginChange.toFixed(1)} percentage points versus ${comparisonPeriod}.` : null,
    netProfit != null && previousProfit != null && comparisonPeriod && previousProfit <= 0 && netProfit > 0
      ? `Net profit reached ${money(netProfit)} after ${comparisonPeriod} closed at ${money(previousProfit)}.` : null,
  ];

  function openDrilldown(key: "revenue" | "margin" | "profit" | "cash" | "inventory") {
    setActiveMetricKey(key);
    if (trendsRef.current) trendsRef.current.open = true;
    requestAnimationFrame(() => {
      const heading = document.getElementById("trend-heading");
      heading?.focus({ preventScroll: true });
      if (heading && heading.getBoundingClientRect().bottom + 280 > window.innerHeight) {
        trendsRef.current?.scrollIntoView({ block: "start" });
      }
    });
  }

  if (!demoMode && billingLoading) {
    return <main className="min-h-screen bg-slate-50 px-5 py-10"><div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm"><p className="text-sm font-semibold text-slate-500">Checking your ClearCFO plan…</p></div></main>;
  }
  if (!demoMode && billingLocked) return <PlanSelection cancelled={billingCancelled} locked status={billingInfo.status} />;

  if (isLoading) {
    return (
      <div className="px-5 py-8 sm:px-8 sm:py-12 lg:py-16">
        <div className="mx-auto w-full max-w-6xl animate-pulse" aria-label="Loading your CFO Briefing">
          <div className="h-8 w-64 rounded-lg bg-slate-200" />
          <div className="mt-2 h-4 w-96 max-w-full rounded bg-slate-100" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((index) => <div key={index} className="h-28 rounded-2xl bg-slate-100" />)}
          </div>
          <div className="mt-4 h-64 rounded-2xl bg-slate-100" />
        </div>
      </div>
    );
  }

  if (!hasValidAnalysis) {
    return (
      <div className="px-5 py-8 sm:px-8 sm:py-12 lg:py-16">
        {!demoMode && <input ref={fileRef} type="file" multiple accept=".xlsx,.xls,.csv" className="hidden" onChange={handleUpload} />}
        {error && <div className="mx-auto mb-4 w-full max-w-6xl rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800">{error}</div>}
        <div className="mx-auto w-full max-w-6xl">{emptyState}</div>
      </div>
    );
  }

  return (
    <div className="px-3 py-5 sm:px-8 sm:py-10 lg:py-12">
      <div className="mx-auto w-full max-w-7xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_16px_50px_-30px_rgba(15,23,42,0.35)]">
        <input ref={fileRef} type="file" multiple accept=".xlsx,.xls,.csv" className="hidden" onChange={handleUpload} />
        <div className="border-t-4 border-blue-600 bg-slate-900 px-5 py-6 text-white sm:px-8 sm:py-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-200">CFO Briefing</p>
              <h2 className="mt-2 break-words text-2xl font-bold tracking-tight text-white sm:text-4xl">{data.companyName}</h2>
              <p className="mt-3 text-sm text-slate-200">Reporting period · {reportingPeriod || "Unavailable"} <span className="block sm:inline"><span className="hidden sm:inline"> · </span>Comparison · {comparisonPeriod || "Unavailable"}</span></p>
              <p className="mt-2 text-xs text-slate-300">{demoMode ? "Sample data · Read-only preview" : liveSource === "quickbooks" ? `QuickBooks · Synced ${lastSyncedLabel || "just now"}` : liveSource === "upload" ? `Last uploaded: ${lastSyncedLabel ? new Date(lastSyncedLabel).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "unknown"}` : "Demo data"}</p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-3 sm:justify-end">
              {demoMode ? <span className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">Fictional sample business</span> : <BusinessSwitcher />}
              {selectedFileLabel && liveSource === "upload" ? <p className="max-w-full truncate text-xs text-slate-200 sm:max-w-xs" title={selectedFileLabel}>{selectedFileLabel}</p> : null}
              {!demoMode && <button type="button" onClick={() => fileRef.current?.click()} className={liveSource === "quickbooks" ? "text-sm font-semibold text-blue-100 underline-offset-4 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30" : "rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-all duration-200 hover:border-blue-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"}>{uploading ? "Analyzing…" : "Upload Excel"}</button>}
            </div>
          </div>
        </div>

        <div className="bg-slate-50 px-4 py-6 sm:p-8">
          {!demoMode && readyBanner && (
            <div className="mb-6 rounded-2xl border border-blue-100 bg-blue-50/50 p-5 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-slate-900">Your CFO Briefing is ready.</p>
                  <p className="mt-1 text-sm leading-6 text-slate-600">Start with your financial snapshot.</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" onClick={() => document.getElementById("kpi-heading")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700">View financial snapshot</button>
                  <button type="button" onClick={() => { localStorage.setItem("clearcfo_briefing_ready_seen", "1"); localStorage.setItem("clearcfo_onboarding_done", "1"); setReadyBanner(false); }} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Got it</button>
                </div>
              </div>
            </div>
          )}
          {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {syncNotice && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{syncNotice}</div>}

          {!demoMode && billingInfo.status === "trialing" && billingInfo.trialEndsAt ? (
            <div className="mb-6 rounded-2xl border border-blue-100 bg-blue-50/60 px-5 py-4 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-semibold text-slate-800">Trial ends in {Math.max(0, Math.ceil((new Date(billingInfo.trialEndsAt).getTime() - Date.now()) / 86400000))} days — {billingInfo.plan === "pro" ? "Pro" : "Core"} {billingInfo.interval === "year" ? (billingInfo.plan === "pro" ? "$790/year" : "$390/year") : (billingInfo.plan === "pro" ? "$79/mo" : "$39/mo")} starts {new Date(billingInfo.trialEndsAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.</p>
                <button type="button" onClick={async()=>{const r=await fetch("/api/billing/portal",{method:"POST"});const d=await r.json().catch(()=>({}));if(d?.url)window.location.href=d.url;}} className="shrink-0 text-sm font-semibold text-blue-700 hover:text-blue-800">Manage billing</button>
              </div>
            </div>
          ) : null}
          <section aria-labelledby="kpi-heading">
            <h3 id="kpi-heading" className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">Financial snapshot</h3>
            <div className={`mt-3 grid grid-cols-2 gap-2 lg:gap-3 ${inventorySnapshot ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
              {snapshot.map(metric => (
                <div key={metric.label} className={`flex min-w-0 flex-col rounded-xl border border-t-4 border-slate-200 p-3 shadow-sm ${inventorySnapshot ? "sm:p-4 xl:p-5" : "sm:p-5"} ${metric.key === "inventory" ? "col-span-2 lg:col-span-1" : ""} ${trendsOpen && metric.key === activeMetricKey ? "border-t-blue-600 bg-blue-50/70" : "border-t-blue-300 bg-white"}`}>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-700 sm:text-sm">{metric.label}</p>
                  <p className={`mt-2 break-words font-bold tracking-tight tabular-nums ${metric.value === "Unavailable" ? "text-base text-slate-600 sm:text-lg" : inventorySnapshot ? "text-xl text-slate-900 sm:text-xl xl:text-2xl" : "text-xl text-slate-900 sm:text-2xl xl:text-3xl"}`}>{metric.value}</p>
                  {(metric.key === "cash" || metric.key === "inventory") && metric.period && <p className="mt-1 text-xs text-slate-600">As of {metric.period}</p>}
                  {metric.delta && <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-700"><span className={`rounded px-1.5 py-0.5 font-semibold tabular-nums ${metric.key === "inventory" ? inventorySnapshot?.watch ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-800" : metric.delta.startsWith("-") ? "bg-rose-50 text-rose-800" : metric.delta.startsWith("+") ? "bg-blue-100 text-blue-900" : "bg-slate-100 text-slate-800"}`}>{metric.delta}</span><span>vs. {metric.key === "cash" || metric.key === "inventory" ? metric.comparison : comparisonPeriod}</span></p>}
                  {metric.key === "inventory" && inventorySnapshot?.watch && <p className="mt-2 text-xs font-medium text-amber-800">Outpacing sales growth</p>}
                  {metric.key === "margin" && (marginBaseline || zeroCogsNote) && <p className="mt-2 text-xs text-amber-800">Check how direct costs were recorded before comparing margins.</p>}
                  {metric.key && <button type="button" aria-controls="snapshot-trends" aria-pressed={trendsOpen && metric.key === activeMetricKey} onClick={() => metric.key && openDrilldown(metric.key)} className="mt-auto min-h-10 self-start pt-2 text-left text-sm font-semibold text-blue-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600" aria-label={`View ${metric.label.toLowerCase()} trend`}>View trend <span aria-hidden="true">→</span></button>}
                </div>
              ))}
            </div>
            {liveCashNote && <p className="mt-4 border-l-2 border-blue-600 pl-3 text-sm font-medium text-slate-700">{liveCashNote}</p>}
          </section>

          <details id="snapshot-trends" ref={trendsRef} onToggle={event => setTrendsOpen(event.currentTarget.open)} className="scroll-mt-28 mt-3 rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm sm:px-5">
            <summary className="cursor-pointer text-sm font-semibold text-blue-700 focus-visible:outline-blue-600">Financial trends</summary>
            <div className="mt-3 flex flex-wrap gap-2" aria-label="Financial trends">
              {(["revenue", "margin", "profit", "cash", "inventory"] as const).map((key, index) => key === "profit" && !profitAvailable ? null : (
                <button key={key} type="button" aria-pressed={activeMetricKey === key} onClick={() => setActiveMetricKey(key)} className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 aria-pressed:border-blue-700 aria-pressed:bg-blue-50 aria-pressed:text-blue-800">
                  {["Revenue", "Gross margin", "Net profit", "Cash balance", "Inventory"][index]}
                </button>
              ))}
            </div>
          <section className="mt-3 min-w-0" aria-labelledby="trend-heading">
            <div className="flex items-start justify-between gap-4"><div><h3 id="trend-heading" tabIndex={-1} className="scroll-mt-44 text-sm font-semibold text-slate-900">{activeMetric.name} trend</h3><p className="mt-1 text-xs text-slate-500">Trailing {trendValues.length ? trendValues.length : "—"} periods</p></div><div className="text-right"><p className={`text-sm font-bold ${activeMetricKey === "inventory" ? inventorySnapshot?.watch ? "text-amber-800" : "text-slate-600" : Number.isFinite(trendChange) ? trendChange >= 0 ? "text-emerald-600" : "text-red-600" : "text-slate-500"}`}>{activeMetricKey === "profit" && Number.isFinite(trendChange) ? money(trendChange, true) : displayChange(trendChange, activeMetricKey)}</p><p className="text-xs text-slate-400">latest trend</p></div></div>
            <div className="relative mt-3 h-60 overflow-hidden rounded-xl border border-slate-100 bg-slate-50/60">
              {trendPoints.length ? (
                <>
                  <div className="pointer-events-none absolute left-2 top-2 bottom-8 flex flex-col justify-between text-[10px] font-medium text-slate-400">
                    <span>{formatTrendValue(activeMetricKey, Math.max(...trendPoints.map((point) => point.value)), trendCurrency)}</span>
                    <span>{formatTrendValue(activeMetricKey, (Math.min(...trendPoints.map((point) => point.value)) + Math.max(...trendPoints.map((point) => point.value))) / 2, trendCurrency)}</span>
                    <span>{formatTrendValue(activeMetricKey, Math.min(...trendPoints.map((point) => point.value)), trendCurrency)}</span>
                  </div>
                  <div className="h-full pl-14">
                    <svg viewBox="0 0 720 220" className="h-full w-full" role="img" aria-label={`${activeMetric.name} trend over available periods`} preserveAspectRatio="none">
                      <line x1="18" y1="22" x2="702" y2="22" stroke="currentColor" className="text-slate-200" strokeWidth="1" /><line x1="18" y1="106" x2="702" y2="106" stroke="currentColor" className="text-slate-200" strokeWidth="1" /><line x1="18" y1="190" x2="702" y2="190" stroke="currentColor" className="text-slate-200" strokeWidth="1" />
                      {trendSegments.map((segment, segmentIndex) => <polyline key={`trend-segment-${segmentIndex}`} points={segment.map((point) => `${point.x},${point.y}`).join(" ")} fill="none" stroke="currentColor" className={activeMetricKey === "cash" ? "text-emerald-600" : activeMetricKey === "inventory" ? "text-violet-600" : activeMetricKey === "margin" ? "text-indigo-600" : "text-blue-600"} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />)}
                      {trendPoints.map((point) => <circle key={`${trendPeriods[point.index] || point.index}-${point.index}`} cx={point.x} cy={point.y} r="4" fill="currentColor" className={activeMetricKey === "cash" ? "text-emerald-600" : activeMetricKey === "inventory" ? "text-violet-600" : activeMetricKey === "margin" ? "text-indigo-600" : "text-blue-600"}><title>{`${trendPeriods[point.index] || "Period"}: ${formatTrendValue(activeMetricKey, point.value, trendCurrency)}`}</title></circle>)}
                    </svg>
                  </div>
                </>
              ) : (
                <div className="flex h-full items-center justify-center px-6 text-center">
                  <p className="max-w-md text-sm leading-6 text-slate-500">{activeMetricKey === "revenue" || activeMetricKey === "margin" || activeMetricKey === "profit" ? `No ${activeMetric.name} trend available — upload a P&L with one column per month.` : `No ${activeMetric.name} trend available — connect QuickBooks or upload a file with a balance sheet.`}</p>
                </div>
              )}
            </div>
            <div className="ml-14 mt-2 flex justify-between gap-0.5 text-center text-[10px] font-medium text-slate-600" aria-label="Trend periods">
              {trendLabelIndices.map(index => (
                <span key={index} className="min-w-0 break-words">{trendPeriods[index]}</span>
              ))}
            </div>
            {activeMetricKey === "margin" && snapshotEvidence.margin === null && (
            <p className="mt-4 text-sm text-slate-600">Margin details are unavailable for the reporting period.</p>
          )}
            <KpiDrilldown reportingCurrency={data.reportingCurrency} breakdown={activeMetricKey === "profit" || (activeMetricKey === "margin" && snapshotEvidence.margin === null) ? undefined : activeMetricKey === "cash" && data.source === "quickbooks" && data.kpiBreakdowns?.cash
              ? { ...data.kpiBreakdowns.cash, insight: "Balances shown by reported account." }
              : data.kpiBreakdowns?.[activeMetricKey]} />
          </section>
          </details>

          <div className="mt-7 space-y-4 lg:space-y-5">
            <BriefingCashFlow flow={verifiedCashFlow} comparison={cashComparison} />
            <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby="attention-heading">
              <h3 id="attention-heading" className="text-lg font-bold text-slate-900">Needs your attention</h3>
              {attentionCandidates.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {visibleAttention.map(item => (
                    <article key={item.id} className="rounded-lg border border-slate-200 border-l-2 border-l-blue-500 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${item.severity === "High" ? "bg-red-100 text-red-800" : item.severity === "Medium" ? "bg-amber-100 text-amber-900" : "bg-slate-200 text-slate-700"}`}>{item.severity}</span>
                      </div>
                      <p className="mt-2 text-sm text-slate-800">{item.observation}</p>
                      {item.estimatedImpact !== undefined && <p className="mt-1 text-xs font-semibold text-slate-700">Estimated impact · {money(Math.round(item.estimatedImpact))}</p>}
                      <p className="mt-2 text-sm leading-5 text-slate-600">{item.reason}</p>
                    </article>
                  ))}
                  {attentionCandidates.length > 3 && <button type="button" onClick={() => setShowAllAttention(value => !value)} aria-expanded={showAllAttention} className="min-h-9 text-sm font-semibold text-blue-700 underline">{showAllAttention ? "Show top 3" : `Show all ${attentionCandidates.length} findings`}</button>}
                </div>
              ) : <p className="mt-3 text-sm text-slate-600">No material issues were flagged in the available data.</p>}
            </section>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-5">
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby="positives-heading">
              <h3 id="positives-heading" className="text-lg font-bold text-slate-900">What’s going well</h3>
              {positiveDevelopments.some(Boolean)
                ? <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700">{positiveDevelopments.map(item => item && <li key={item}>{item}</li>)}</ul>
                : <p className="mt-3 text-sm text-slate-600">No material improvements were identified in the available comparisons.</p>}
            </section>
            <section className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 shadow-sm sm:p-6" aria-labelledby="next-steps-heading">
              <h3 id="next-steps-heading" className="text-lg font-bold text-slate-900">Your next steps</h3>
              {nextSteps.length > 0
                ? <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">{nextSteps.map(action => <li key={action}>{action}</li>)}</ol>
                : <p className="mt-3 text-sm text-slate-600">No priority actions were identified in the available data.</p>}
            </section>
          </div>

          <details className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
            <summary className="cursor-pointer rounded text-lg font-bold text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600">Detailed financial analysis</summary>
          {mtd && <section className="mt-6 rounded-xl border border-blue-100 bg-blue-50/60 px-5 py-4" aria-label="Month to date">
            <p className="text-sm font-semibold text-slate-800">{mtd.currentLabel} so far — revenue {money(mtd.revenue.current)}, expenses {money(mtd.operatingExpense.current)}, net income {money(mtd.netIncome.current)}.</p>
            {mtd.revenue.current === 0 && mtd.operatingExpense.current === 0 && mtd.netIncome.current === 0 && <p className="mt-1 text-xs text-slate-500">{new Date().getDate()} days in, nothing posted yet — {data.periods[data.periods.length - 1] || "the latest complete month"} is the latest complete month above.</p>}
          </section>}

          <EmergingConstraintsCard constraints={data.emergingConstraints || []} />

          {[{ title: "Financial ratios", items: data.ratios?.map(ratio => `${ratio.label} · ${ratio.value} · ${ratio.interpretation}`) },
            { title: "Account and balance movements", items: data.detailDrivers.map(item => `${item.name} · ${money(item.previous)} to ${money(item.current)}`) },
            { title: "Other observations", items: [...new Set([...data.trendInsights, ...data.relationships])] },
            { title: "Data gaps", items: [snapshotEvidence.gap, ...data.unknowns].filter(Boolean) },
          ].map(section => section.items?.length ? (
            <section key={section.title} className="mt-5 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-bold text-slate-900">{section.title}</h3>
              <ul className="mt-2 space-y-2 text-sm leading-6 text-slate-700">{section.items.map((item, index) => <li key={index}>{item}</li>)}</ul>
            </section>
          ) : null)}

          <section className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-6" aria-labelledby="questions-heading">
            <p id="questions-heading" className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">MANAGEMENT QUESTIONS</p>
            <p className="mt-1 text-xs text-slate-500">{demoMode ? "Examples based on fictional data. The real service builds these questions from uploaded or connected records." : liveSource === "upload" ? "Questions generated from your uploaded financial data." : "Questions generated from the financial data ClearCFO received from QuickBooks."}</p>
            <div className="mt-4 space-y-3">{(data.managementQuestions?.length
              ? [...data.managementQuestions, ...(data.source === "upload" && cashQuestion ? [{ category: "Cash", question: cashQuestion }] : [])]
              : deterministicManagementQuestions).map((item, index) => <div key={`mq-${item.category}-${index}`} className="rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700"><span className="font-semibold text-slate-900">{item.category}:</span> {item.question}</div>)}</div>
          </section>

          <section className="mt-6 flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-7">
            <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">{demoMode ? "What ClearCFO would tell you" : "AI Analysis"}</p><h3 className="mt-2 text-xl font-bold text-slate-900">Turn the signals into a decision.</h3><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{demoMode ? demoTakeaway : deterministicAnalysis}</p>{demoMode && <p className="mt-3 text-xs font-medium leading-5 text-slate-500">Illustrative analysis based on fictional data. With QuickBooks connected or an Excel file uploaded, ClearCFO generates this from your numbers automatically.</p>}</div>
            {!demoMode && <a href="/customer/analysis" className="self-start rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700">View AI Analysis →</a>}
          </section>
          </details>
        </div>
      </div>
    </div>
  );
}
