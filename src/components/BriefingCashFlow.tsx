import type { CashComparison, VerifiedCashFlow } from "../lib/briefing/cash-evidence";
import { buildWaterfall } from "../lib/briefing/waterfall";

export function formatCashEvidence(value: number, code?: string, signed = false): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code && /^[A-Z]{3}$/.test(code) ? code : "USD",
    signDisplay: signed ? "exceptZero" : "auto",
  }).format(value);
}

function CashWaterfall({ flow, steps }: { flow: VerifiedCashFlow; steps: NonNullable<ReturnType<typeof buildWaterfall>> }) {
  const min = Math.min(0, ...steps.map(step => step.end));
  const max = Math.max(0, ...steps.map(step => step.end));
  const position = (value: number) => max === min ? 50 : 3 + 94 * (value - min) / (max - min);
  return (
    <>
      <p className="mt-1 text-sm text-slate-600">{flow.start} to {flow.end} · QuickBooks · {flow.currency}{flow.basis ? ` · ${flow.basis} basis` : ""}</p>
      <figure className="mt-4">
        <dl className="text-sm tabular-nums">
          {steps.map((step, index) => {
            const start = position(step.start);
            const end = position(step.end);
            const color = step.total ? "#0f172a" : step.value < 0 ? "#be123c" : "#2563eb";
            return (
              <div key={step.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-slate-100 py-2 xl:min-h-12 xl:grid-cols-[8rem_minmax(0,1fr)_8rem]">
                <dt className="text-slate-700">{step.label}</dt>
                <dd className="contents">
                  <svg aria-hidden="true" className="hidden h-5 w-full overflow-visible xl:block" viewBox="0 0 100 20" preserveAspectRatio="none">
                    <line x1={position(0)} x2={position(0)} y1="-14" y2="34" stroke="#cbd5e1" vectorEffect="non-scaling-stroke" />
                    {index < steps.length - 1 && <line x1={end} x2={end} y1="10" y2="58" stroke="#64748b" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />}
                    <rect x={Math.min(start, end)} y="5" width={Math.abs(end - start) || 0.5} height="10" fill={color} />
                  </svg>
                  <span className="text-right font-semibold text-slate-900">{formatCashEvidence(step.value, flow.currency, !step.total)}</span>
                </dd>
              </div>
            );
          })}
        </dl>
        <figcaption className="mt-3 text-sm text-slate-600">
          Net change {formatCashEvidence(flow.movement, flow.currency, true)}
          {!flow.operatingDetails?.length && steps.some(step => step.label === "Net cash from operations")
            ? " · Operating cash is shown as a reported subtotal." : ""}
        </figcaption>
      </figure>
    </>
  );
}

export default function BriefingCashFlow({
  flow,
  comparison,
}: {
  flow?: VerifiedCashFlow | null;
  comparison: CashComparison | null;
}) {
  const steps = flow ? buildWaterfall(flow) : null;
  const endpoints = flow ? {
    opening: { period: `before ${flow.start}`, value: flow.opening },
    closing: { period: flow.end, value: flow.closing },
    currency: flow.currency,
  } : comparison;
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="cash-flow-heading">
      <h3 id="cash-flow-heading" className="text-lg font-bold text-slate-900">Where did my cash go?</h3>
      {flow && steps ? <CashWaterfall flow={flow} steps={steps} /> : <>
        {endpoints && <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm tabular-nums">
          {endpoints.opening && <>
            <dt>Cash · {endpoints.opening.period}</dt>
            <dd>{formatCashEvidence(endpoints.opening.value, endpoints.currency)}</dd>
          </>}
          <dt>Cash · {endpoints.closing.period}</dt>
          <dd>{formatCashEvidence(endpoints.closing.value, endpoints.currency)}</dd>
          {endpoints.opening && <>
            <dt>Change in cash</dt>
            <dd>{formatCashEvidence(endpoints.closing.value - endpoints.opening.value, endpoints.currency, true)}</dd>
          </>}
        </dl>}
        <p className="mt-3 text-sm text-slate-600">{endpoints
          ? "The available records do not explain the full movement in cash."
          : "A verified cash comparison is unavailable for this briefing."}</p>
      </>}
    </section>
  );
}
