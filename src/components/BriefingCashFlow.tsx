import { useEffect, useRef, useState } from "react";
import { formatCashEvidence, type CashComparison, type VerifiedCashFlow } from "../lib/briefing/cash-evidence";
import { buildWaterfall } from "../lib/briefing/waterfall";

function CashWaterfall({ flow, steps }: { flow: VerifiedCashFlow; steps: NonNullable<ReturnType<typeof buildWaterfall>> }) {
  const chart = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const element = chart.current;
    if (!element) return;
    const measure = () => setOverflows(element.scrollWidth > element.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [steps.length]);

  const min = Math.min(0, ...steps.map(step => step.end));
  const max = Math.max(0, ...steps.map(step => step.end));
  const position = (value: number) => max === min ? 50 : 4 + 92 * (max - value) / (max - min);
  return (
    <>
      <p className="mt-1 text-sm text-slate-600">{flow.start} to {flow.end} · {flow.source === "Fictional statement" ? "Fictional statement" : "QuickBooks"} · {flow.currency}{flow.basis ? ` · ${flow.basis} basis` : ""}</p>
      <figure className="mt-4">
        <div ref={chart} className="hidden overflow-x-auto rounded focus-visible:outline-blue-600 xl:block" tabIndex={0} role="region" aria-label="Cash waterfall" aria-describedby={overflows ? "cash-waterfall-scroll-hint" : undefined}>
          <dl className="grid pb-2 text-center text-xs tabular-nums" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(5.5rem, 1fr))` }}>
            {steps.map((step, index) => {
              const start = position(step.start);
              const end = position(step.end);
              const incoming = index > 0 ? position(steps[index - 1].end) : null;
              const color = step.total ? "bg-slate-900" : step.value < 0 ? "bg-rose-700" : "bg-blue-600";
              return (
                <div key={index}>
                  <dt>
                    <div aria-hidden="true" className="relative h-40 bg-slate-50">
                      <div className="absolute inset-x-0 border-t border-slate-300" style={{ top: `${position(0)}%` }} />
                      {incoming !== null && <div className="absolute left-0 w-1/4 border-t border-dashed border-slate-500" style={{ top: `${incoming}%` }} />}
                      {index < steps.length - 1 && <div className="absolute right-0 w-1/4 border-t border-dashed border-slate-500" style={{ top: `${end}%` }} />}
                      <div className={`absolute left-1/4 w-1/2 ${color}`} style={{ top: `${Math.min(start, end)}%`, height: `${Math.abs(end - start)}%`, minHeight: 2 }} />
                    </div>
                    <span className="mt-2 block px-1 text-slate-700">{step.label}</span>
                  </dt>
                  <dd className="break-words px-1 font-semibold text-slate-900">{formatCashEvidence(step.value, flow.currency, !step.total)}</dd>
                </div>
              );
            })}
          </dl>
        </div>
        {overflows && <p id="cash-waterfall-scroll-hint" className="mt-2 hidden text-xs font-medium text-slate-600 xl:block">
          <span aria-hidden="true">↔ </span>Scroll horizontally to view all cash movements.
        </p>}
        <dl className="text-sm tabular-nums xl:hidden">
          {steps.map((step, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-slate-100 py-2">
              <dt className="text-slate-700">{step.label}</dt>
              <dd className="text-right font-semibold text-slate-900">{formatCashEvidence(step.value, flow.currency, !step.total)}</dd>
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
  const endpoints = comparison ?? (flow && Number.isFinite(flow.opening) && Number.isFinite(flow.closing) ? {
    opening: { period: `before ${flow.start}`, value: flow.opening },
    closing: { period: flow.end, value: flow.closing },
    currency: flow.currency,
  } : null);
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-blue-200 bg-white shadow-sm" aria-labelledby="cash-flow-heading">
      <div className="border-b border-blue-100 bg-blue-50 px-4 py-4 sm:px-6">
        <h3 id="cash-flow-heading" className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">Where did my cash go?</h3>
      </div>
      <div className="px-4 py-4 sm:px-6 sm:py-5">
      {flow && steps ? <CashWaterfall flow={flow} steps={steps} /> : <>
        {endpoints && <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm tabular-nums [&>dd]:text-right [&>dd]:font-semibold [&>dt]:text-slate-700">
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
      </div>
    </section>
  );
}
