import type { CashComparison, VerifiedCashFlow } from "../lib/briefing/cash-evidence";

export function formatCashEvidence(value: number, code?: string, signed = false): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code && /^[A-Z]{3}$/.test(code) ? code : "USD",
    signDisplay: signed ? "exceptZero" : "auto",
  }).format(value);
}

export default function BriefingCashFlow({
  flow,
  comparison,
}: {
  flow?: VerifiedCashFlow | null;
  comparison: CashComparison | null;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="cash-flow-heading">
      <h3 id="cash-flow-heading" className="text-lg font-bold text-slate-900">Where did my cash go?</h3>
      {comparison && <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm tabular-nums">
        {comparison.opening && <>
          <dt>Cash · {comparison.opening.period}</dt>
          <dd>{formatCashEvidence(comparison.opening.value, comparison.currency)}</dd>
        </>}
        <dt>Cash · {comparison.closing.period}</dt>
        <dd>{formatCashEvidence(comparison.closing.value, comparison.currency)}</dd>
        {comparison.opening && <>
          <dt>Change in cash</dt>
          <dd>{formatCashEvidence(comparison.closing.value - comparison.opening.value, comparison.currency, true)}</dd>
        </>}
      </dl>}
      <p className="mt-3 text-sm text-slate-600">{flow || comparison
        ? "The available records do not explain the full movement in cash."
        : "A verified cash comparison is unavailable for this briefing."}</p>
    </section>
  );
}
