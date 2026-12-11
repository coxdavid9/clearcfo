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
  const y = (value: number) => 6 + 88 * (max - value) / (max - min || 1);
  return (
    <>
      <p className="mt-1 text-sm text-slate-600">{flow.start} to {flow.end} · QuickBooks · {flow.currency}{flow.basis ? ` · ${flow.basis} basis` : ""}</p>
      <figure className="mt-4">
        <svg aria-hidden="true" className="hidden h-36 w-full xl:block" viewBox={`0 0 ${steps.length * 48} 100`} preserveAspectRatio="none">
          <line x1="0" x2={steps.length * 48} y1={y(0)} y2={y(0)} stroke="#94a3b8" strokeWidth="0.7" />
          {steps.map((step, index) => {
            const x = index * 48 + 10;
            const top = Math.min(y(step.start), y(step.end));
            const height = Math.abs(y(step.start) - y(step.end));
            const color = step.total ? "#0f172a" : step.value < 0 ? "#be123c" : "#2563eb";
            return <g key={step.label}>
              {index < steps.length - 1 && <line x1={x + 28} x2={x + 48} y1={y(step.end)} y2={y(step.end)} stroke="#64748b" strokeDasharray="2 2" strokeWidth="0.7" />}
              <rect x={x} y={top} width="28" height={height || 1} fill={color} />
            </g>;
          })}
        </svg>
        <dl className="text-sm tabular-nums xl:grid xl:gap-1 xl:text-center xl:text-xs" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map(step => (
            <div key={step.label} className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-2 xl:block xl:border-0">
              <dt className="min-w-0 break-words text-slate-700">{step.label}</dt>
              <dd className="shrink-0 break-words font-semibold text-slate-900">{formatCashEvidence(step.value, flow.currency, !step.total)}</dd>
            </div>
          ))}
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
