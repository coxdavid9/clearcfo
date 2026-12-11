import { formatCashEvidence, type CashComparison } from "./cash-evidence";
import type { BriefingData } from "./engine";
import { financialPeriod } from "./periods";

export const SNAPSHOT_EVIDENCE_VERSION = 1;

export const MARGIN_EVIDENCE_VERSION = 1;

export function grossResult(revenue: number | null, cogs: number | null, reportedProfit: number | null = null) {
  const profit = reportedProfit ?? (revenue !== null && cogs !== null ? revenue - cogs : null);
  const margin = revenue !== null && revenue !== 0 && profit !== null ? profit / revenue * 100 : null;
  return { revenue, cogs, profit, margin };
}

export function hasCurrentMarginEvidence(data: BriefingData): boolean {
  return data.source === "demo" || data.marginEvidenceVersion === MARGIN_EVIDENCE_VERSION;
}

export function withVerifiedMarginEvidence(data: BriefingData): BriefingData {
  if (hasCurrentMarginEvidence(data)) return data;
  const dependent = /gross (margin|profit)|\bcogs\b|margin erosion|margin compression|operating (loss|income|result)|operating at a loss|P&L totals need reconciliation|days payable outstanding|inventory days/i;
  const excludedIds = new Set(["account-classification-review", "pnl-reconciliation", "operating-loss"]);
  const drivers = data.drivers.filter(driver => driver.category !== "Margin" && !excludedIds.has(driver.id));
  const isSafe = (text: string) => !dependent.test(text) && !data.drivers.some(driver =>
    !drivers.includes(driver) && driver.observation === text);
  return {
    ...data,
    grossMargin: Number.NaN,
    marginChange: Number.NaN,
    grossProfit: undefined,
    operatingIncome: undefined,
    kpiBreakdowns: data.kpiBreakdowns && { ...data.kpiBreakdowns, margin: undefined },
    trendSeries: (data.trendSeries ?? []).filter(series => series.name !== "Gross Margin"),
    drivers,
    ratios: data.ratios?.filter(ratio => ratio.id !== "dpo" && ratio.id !== "inventory-days"),
    emergingConstraints: data.emergingConstraints?.filter(constraint => constraint.id !== "margin_erosion"),
    mtdComparison: data.mtdComparison && { ...data.mtdComparison, grossProfit: undefined },
    managementQuestions: data.managementQuestions?.filter(item => isSafe(item.question)),
    alerts: data.alerts.filter(isSafe),
    relationships: (data.relationships ?? []).filter(isSafe),
    trendInsights: (data.trendInsights ?? []).filter(isSafe),
    unknowns: [...(data.unknowns ?? []).filter(isSafe), "Refresh this saved briefing to verify gross margin and its related calculations."],
    recommendation: isSafe(data.recommendation) ? data.recommendation : drivers[0]?.observation ?? "",
  };
}

export function resolveSnapshotEvidence(data: BriefingData) {
  const hasSourceEvidence = data.snapshotEvidenceVersion === SNAPSHOT_EVIDENCE_VERSION;
  const demo = data.source === "demo";
  const reportingPeriod = data.periods.at(-1);
  const priorPeriod = data.periods.at(-2);
  const comparisonPeriod = demo || (hasSourceEvidence && data.snapshotAvailability?.periodComparison === true)
    ? priorPeriod : undefined;
  const flags = data.snapshotAvailability;
  const revenue = Number.isFinite(data.revenue) && (demo || (hasSourceEvidence && flags?.revenue === true)) ? data.revenue : null;
  const margin = hasCurrentMarginEvidence(data) && revenue !== null && revenue !== 0 && Number.isFinite(data.grossMargin) &&
    (demo || (hasSourceEvidence && flags?.grossMargin === true)) ? data.grossMargin : null;
  return {
    reportingPeriod,
    comparisonPeriod,
    revenue,
    margin,
    revenueChange: revenue !== null && comparisonPeriod && (demo || flags?.revenueComparison === true) && Number.isFinite(data.revenueChange)
      ? data.revenueChange : null,
    marginChange: margin !== null && comparisonPeriod && (demo || flags?.grossMarginComparison === true) && Number.isFinite(data.marginChange)
      ? data.marginChange : null,
    netProfit: hasSourceEvidence && Number.isFinite(data.reportedNetIncome?.current) ? data.reportedNetIncome?.current ?? null : null,
    previousProfit: comparisonPeriod && hasSourceEvidence && Number.isFinite(data.reportedNetIncome?.previous)
      ? data.reportedNetIncome?.previous ?? null : null,
    gap: !demo && !hasSourceEvidence
      ? "This saved briefing does not include the source evidence needed for the snapshot. Sync QuickBooks or upload the workbook again to refresh it."
      : !demo && priorPeriod && !comparisonPeriod
        ? "A prior column is present, but the periods could not be matched. Use distinct, non-overlapping periods of the same length in chronological order."
        : !demo && !priorPeriod ? "A prior reporting period was not supplied." : null,
  };
}

export function verifyCashComparison(comparison: CashComparison | null | undefined): CashComparison | null {
  const closing = comparison?.closing;
  const end = financialPeriod(closing?.period);
  if (!comparison || !closing || !end || !Number.isFinite(closing.value)) return null;
  const opening = comparison.opening;
  if (!opening) return comparison;
  const start = financialPeriod(opening.period);
  const datedPair = start && start.end < end.end;
  return { ...comparison, opening: datedPair && Number.isFinite(opening.value) ? opening : null };
}

export function cashDeclineQuestion(comparison: CashComparison | null | undefined) {
  const pair = verifyCashComparison(comparison);
  if (!pair?.opening || pair.closing.value >= pair.opening.value) return null;
  const amount = formatCashEvidence(pair.opening.value - pair.closing.value, pair.currency);
  return `Cash fell ${amount} from ${pair.opening.period} to ${pair.closing.period}. What changed in collections, payments, or other cash movements over that period?`;
}
