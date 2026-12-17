import BriefingCashFlow from "./BriefingCashFlow";
import { formatCashEvidence } from "../lib/briefing/cash-evidence";
import { homepagePreview as data, homepageCashFlow } from "../lib/briefing/homepage-preview";

export default function HomepageBriefingPreview() {
  const { current, previous } = data;
  const money = (value: number) => formatCashEvidence(value, "USD");
  const margin = (period: typeof current) => (period.revenue - period.cogs) / period.revenue * 100;
  const revenueChange = (current.revenue / previous.revenue - 1) * 100;
  const inventoryChange = (current.inventory / previous.inventory - 1) * 100;
  const metrics = [
    { label: "Revenue", value: money(current.revenue), delta: `+${revenueChange.toFixed(0)}%`, down: false },
    { label: "Gross margin", value: `${margin(current).toFixed(0)}%`, delta: `${(margin(current) - margin(previous)).toFixed(0)} percentage points`, down: true },
    { label: "Net profit", value: money(current.netProfit), delta: formatCashEvidence(current.netProfit - previous.netProfit, "USD", true), down: true },
    { label: "Cash balance", value: money(current.cash), delta: formatCashEvidence(current.cash - previous.cash, "USD", true), down: true },
  ];
  const findings = [
    {
      title: "Inventory is building faster than sales",
      detail: `Inventory increased ${money(current.inventory - previous.inventory)} (${inventoryChange.toFixed(0)}%) versus a ${money(current.revenue - previous.revenue)} (${revenueChange.toFixed(0)}%) revenue increase.`,
      meaning: "Review stock aging and open purchase orders before buying more.",
    },
    {
      title: "Gross margin narrowed",
      detail: `Gross margin fell from ${margin(previous).toFixed(0)}% to ${margin(current).toFixed(0)}% while sales grew.`,
      meaning: "Compare prices and direct costs for your highest-volume products.",
    },
  ];
  return (
    <div aria-label="Fictional homepage briefing preview" className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-[0_16px_50px_-30px_rgba(15,23,42,0.35)]">
      <div className="border-t-4 border-blue-600 bg-slate-900 px-5 py-6 text-white sm:px-8 sm:py-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-200">CFO Briefing</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-4xl">{data.companyName}</h2>
            <p className="mt-3 text-sm text-slate-200">Reporting period · {data.period}<span className="block sm:inline"> · Comparison · {data.previousPeriod}</span></p>
            <p className="mt-2 text-xs text-slate-300">Sample data · Read-only preview</p>
          </div>
          <span className="w-fit rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">Fictional sample business</span>
        </div>
      </div>
      <div className="bg-slate-50 p-4 sm:p-8">
        <h3 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">Financial snapshot</h3>
        <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">
          {metrics.map(metric => (
            <div key={metric.label} className="min-w-0 rounded-xl border border-t-4 border-slate-200 border-t-blue-300 bg-white p-3 shadow-sm sm:p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-700 sm:text-sm">{metric.label}</p>
              <p className="mt-2 break-words text-xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-2xl">{metric.value}</p>
              <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-slate-700">
                <span className={`rounded px-1.5 py-0.5 font-semibold ${metric.down ? "bg-rose-50 text-rose-800" : "bg-blue-100 text-blue-900"}`}>{metric.delta}</span>
                <span>vs. {data.previousPeriod}</span>
              </p>
            </div>
          ))}
        </div>
        <div className="mt-5 grid items-start gap-4 xl:grid-cols-[0.85fr_1.15fr]">
          <section aria-labelledby="homepage-attention-heading" className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h3 id="homepage-attention-heading" className="text-lg font-bold text-slate-900">Needs your attention</h3>
            <div className="mt-4 space-y-3">
              {findings.map(finding => (
                <article key={finding.title} className="rounded-lg border border-slate-200 border-l-blue-600 bg-slate-50 p-3">
                  <h4 className="text-sm font-bold text-slate-900">{finding.title}</h4>
                  <p className="mt-2 text-sm leading-6 text-slate-700">{finding.detail}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{finding.meaning}</p>
                </article>
              ))}
            </div>
          </section>
          <BriefingCashFlow flow={homepageCashFlow} comparison={null} />
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-slate-500">Illustrative figures for a fictional business.</p>
          <a href="/demo" className="min-h-10 rounded-lg px-2 py-2 text-sm font-semibold text-blue-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600">Explore a full sample briefing →</a>
        </div>
      </div>
    </div>
  );
}
