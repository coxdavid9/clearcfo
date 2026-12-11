import { formatCashEvidence, type CashComparison } from "./cash-evidence";
import type { BriefingData } from "./engine";
import { financialPeriod } from "./periods";

export const SNAPSHOT_EVIDENCE_VERSION = 1;

export function resolveSnapshotEvidence(data: BriefingData) {
  const hasSourceEvidence = data.snapshotEvidenceVersion === SNAPSHOT_EVIDENCE_VERSION;
  const demo = data.source === "demo";
  const reportingPeriod = data.periods.at(-1);
  const priorPeriod = data.periods.at(-2);
  const comparisonPeriod = demo || (hasSourceEvidence && data.snapshotAvailability?.periodComparison === true)
    ? priorPeriod : undefined;
  const flags = data.snapshotAvailability;
  const revenue = Number.isFinite(data.revenue) && (demo || (hasSourceEvidence && flags?.revenue === true)) ? data.revenue : null;
  const margin = revenue !== null && revenue !== 0 && Number.isFinite(data.grossMargin) &&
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
