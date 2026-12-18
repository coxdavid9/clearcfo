import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { publicDemoBriefing as data, publicDemoIncomeStatements } from "../src/lib/briefing/public-demo-data.ts";

const previousRevenue = data.revenue / (1 + data.revenueChange / 100);
const previousMargin = data.grossMargin - data.marginChange;
const previousGrossProfit = previousRevenue * previousMargin / 100;
assert.ok(Math.abs(previousRevenue - 120000) < 0.001);
assert.ok(Math.abs(previousGrossProfit - 42000) < 0.001);
assert.equal(data.revenue, 132000);
assert.equal(data.grossProfit, 39600);
assert.ok(Math.abs((data.grossProfit / data.revenue * 100) - data.grossMargin) < 0.001);
assert.equal(data.cash - (data.previousCash ?? 0), -16000);
assert.equal(data.inventory - (data.previousInventory ?? 0), 32000);
assert.equal(data.inventoryChange, 40);
assert.equal(data.drivers.length, 3);
assert.equal(data.source, "demo");
assert.equal(data.companyName.includes("fictional"), true);
assert.equal(data.trendSeries.length, 5);
const expectedPeriods = ["Apr 2026", "May 2026", "Jun 2026", "Jul 2026", "Aug 2026", "Sep 2026"];
assert.deepEqual(data.periods, expectedPeriods);

for (const [name, value] of [["Revenue", data.revenue], ["Gross Margin", data.grossMargin], ["Net profit", data.reportedNetIncome.current], ["Cash Position", data.cash], ["Inventory", data.inventory]]) {
  const series = data.trendSeries.find(s => s.name === name);
  assert.ok(series, `Missing real briefing KPI series: ${name}`);
  assert.equal(series.values.at(-1), value, `Latest KPI disagrees with its trend: ${name}`);
  assert.deepEqual(series.periods, expectedPeriods, `Mismatched reporting periods: ${name}`);
  assert.equal(series.values.length, expectedPeriods.length, `Missing chart points: ${name}`);
  assert.ok(series.values.every(Number.isFinite), `Nonfinite chart point: ${name}`);
}
const profit = data.trendSeries.find(series => series.name === "Net profit");
const revenue = data.trendSeries.find(series => series.name === "Revenue");
const margin = data.trendSeries.find(series => series.name === "Gross Margin");
assert.deepEqual(publicDemoIncomeStatements.map(row => row.period), expectedPeriods);
assert.deepEqual(revenue.values, [105000, 110000, 112000, 116000, 120000, 132000]);
assert.deepEqual(margin.values, [36, 36, 35, 35, 35, 30]);
assert.deepEqual(profit.values, [16700, 17500, 16600, 17500, 18400, 14000]);
for (const [index, row] of publicDemoIncomeStatements.entries()) {
  assert.equal(row.revenue, revenue.values[index]);
  assert.equal(row.cogs, row.revenue - row.revenue * margin.values[index] / 100);
  assert.equal(profit.values[index], row.revenue - row.cogs - row.operatingExpense - row.interest);
}
assert.equal(profit.values.at(-2), data.reportedNetIncome.previous);
assert.equal(profit.values.at(-1), data.reportedNetIncome.current);
assert.equal(publicDemoIncomeStatements.at(-2).operatingExpense, data.previousOperatingExpense);
assert.equal(publicDemoIncomeStatements.at(-1).operatingExpense, data.operatingExpense);
assert.deepEqual(data.trendSeries.find(series => series.name === "Cash Position").values,
  [66000, 62000, 60000, 59000, 58000, 42000]);
for (const key of ["revenue", "inventory"]) {
  const breakdown = data.kpiBreakdowns?.[key];
  assert.ok(breakdown, `Missing ${key} breakdown`);
  assert.equal(breakdown.rows.reduce((sum, row) => sum + row.current, 0), key === "revenue" ? 132000 : 112000);
  assert.equal(breakdown.rows.reduce((sum, row) => sum + row.previous, 0), key === "revenue" ? 120000 : 80000);
}
console.log("PASS: Sample briefing is internally consistent across KPIs, trends, and drill-downs");

const page = fs.readFileSync("src/app/demo/page.tsx", "utf8");
const component = fs.readFileSync("src/components/CFOBriefing.tsx", "utf8");
const realPage = fs.readFileSync("src/app/customer/briefing/page.tsx", "utf8");
const proxy = fs.readFileSync("proxy.ts", "utf8");
assert(realPage.includes('import CFOBriefing from "../../../components/CFOBriefing"'), "Real route must use CFOBriefing component.");
assert(page.includes('import CFOBriefing from "../../components/CFOBriefing"'), "Public demo must use the exact same CFOBriefing component.");
assert(page.includes("<CFOBriefing demoMode />"), "Public page must set read-only demo mode.");
assert(page.includes("fictional"), "Visitors must be told the data is fictional.");
assert(page.includes("robots: { index: false, follow: false }"), "Demo should be unindexed until promotion.");
assert(!page.includes("GuidedDemo"), "The invented marketing UI must not return.");
assert(!page.includes("sessionAware"), "Public demo navbar must not access customer session or company data.");
assert(!proxy.includes('"/demo/:path*"'), "Demo must be publicly accessible.");

assert(component.includes("demoMode ? publicDemoBriefing : demoData"), "Sample data must come from isolated demo fixture.");
assert(component.includes("if (demoMode) return; // The public demo must never call billing"), "Demo must bypass all billing API calls.");
assert(component.includes("if (demoMode) return; // The public demo must never load QuickBooks"), "Demo must bypass QuickBooks, onboarding and cache reads.");
assert(component.includes("!demoMode && billingLoading"), "Demo must never show a plan-loading state.");
assert(component.includes("!demoMode && billingLocked"), "Demo must never show a paywall.");
assert(component.includes('demoMode ? <span') && component.includes("<BusinessSwitcher />"), "Demo must replace live company switcher with a noninteractive label.");
assert(component.includes("!demoMode && <button") && component.includes("Upload Excel"), "Uploads must not be available in demo mode.");
assert(component.includes('!demoMode && <a href="/customer/analysis"'), "Demo must not open the authenticated AI page.");
console.log("PASS: Public preview reuses customer UI, while demo mode disables customer APIs and sensitive actions");

const hero = fs.readFileSync("src/components/Hero.tsx", "utf8");
const pricing = fs.readFileSync("src/components/Pricing.tsx", "utf8");
const sampleSource = fs.readFileSync("src/lib/briefing/public-demo-data.ts", "utf8");
const homepageSignupHref = pricing.match(/<a href="([^"]+)" className={`mt-4 rounded-xl py-3/);
assert(homepageSignupHref, "Could not identify homepage Get Started destination.");
assert.equal(homepageSignupHref[1], "/signup");
assert.equal((page.match(/href="\/signup"/g) || []).length, 2, "Top and bottom demo trial CTAs must point to Get Started destination.");
assert.equal((page.match(/<TrialLine button \/>/g) || []).length, 2, "Demo must contain exactly two trial CTAs.");
assert.equal((page.match(/<TrialLine \/>/g) || []).length, 2, "Card-required fine print must appear below both CTAs.");
assert(pricing.includes("{days}-day free trial · No card required"), "Fine print must match homepage pricing copy.");
assert(page.includes("This is a sample CFO Briefing built on fictional data. Connect QuickBooks or upload an Excel file, and ClearCFO generates this briefing from your real numbers automatically at every sync."), "Missing requested explanation under title.");
assert(hero.includes('href="/demo"') && hero.includes("See a sample briefing"), "Homepage hero must link to the actual sample briefing.");
assert(page.includes("Questions? Ask about ClearCFO") && page.includes('href="/contact"'), "Contact CTA must be secondary and near bottom trial CTA.");
const exactTakeaway = "September sales rose 10%, but gross profit fell $2,400. Inventory and unpaid invoices tied up $47,000, partly offset by a $27,000 increase in unpaid supplier bills. Check when those bills come due before placing the next order.";
assert.equal(component.split(exactTakeaway).length - 1, 1, "The complete summary must appear exactly once, in the takeaway.");
assert(component.includes("{demoMode ? demoTakeaway : deterministicAnalysis}"), "Demo takeaway must retain original paragraph.");
assert(sampleSource.includes('observation: "Cash fell $16,000, from $58,000 to $42,000, while receivables grew by $15,000."'), "Attention card text must omit unsupported-causation line.");
assert(component.includes('demoMode ? "What ClearCFO would tell you" : "AI Analysis"'), "Demo heading must be updated without changing live UI.");
assert(!component.includes("Inventory absorbed"), "The demo should describe balances without attributing unsupported cash movements.");
for (const heading of ["Financial snapshot", "Needs your attention", "What’s going well", "Your next steps", "Detailed financial analysis"]) {
  assert(component.includes(heading), `Missing redesigned briefing section: ${heading}`);
}
const flow = data.verifiedCashFlow;
const total = lines => lines.reduce((sum, line) => sum + line.value, 0);
assert.equal(flow.source, "Fictional statement");
assert.equal(data.snapshotEvidenceVersion, 1);
assert.equal(data.reportedNetIncome.current, data.operatingIncome - 600);
assert.equal(data.reportedNetIncome.previous, Math.round(previousGrossProfit) - data.previousOperatingExpense - 600);
assert.deepEqual(flow.operatingDetails.map(line => line.value),
  [data.reportedNetIncome.current, data.previousInventory - data.inventory, 46000 - 61000, 27000]);
assert.deepEqual(flow.financingDetails.map(line => line.value), [-5000, -2000]);
assert.deepEqual(flow.sections.map(line => line.value),
  [total(flow.operatingDetails), -3000, total(flow.financingDetails)]);
assert.equal(total(flow.sections), flow.movement);
assert.equal(flow.opening, data.previousCash);
assert.equal(flow.opening + flow.movement, data.cash);
assert.equal(flow.closing, data.cash);
assert(component.includes("Illustrative analysis based on fictional data. With QuickBooks connected or an Excel file uploaded, ClearCFO generates this from your numbers automatically."), "Demo analysis disclaimer must match exact replacement.");
assert(!page.includes("Request a walkthrough") && !page.includes("Talk to ClearCFO about your business"), "Top contact CTA must be replaced with trial CTA, and contact demoted.");
console.log("PASS: Demo trial conversion CTAs, real-layout copy, and one-time takeaway.");

const { buildWaterfall } = await import("../src/lib/briefing/waterfall.ts");
assert.deepEqual(buildWaterfall(flow).map(step => step.value),
  [58000, 14000, -32000, -15000, 27000, -3000, -5000, -2000, 42000]);
assert.equal(buildWaterfall({ ...flow, closing: 42001 }), null);

const snapshot = component.indexOf('id="kpi-heading"');
const trends = component.indexOf('id="snapshot-trends"');
const chart = component.indexOf('id="trend-heading"');
const attention = component.indexOf('id="attention-heading"');
assert(snapshot >= 0 && snapshot < trends && trends < chart && chart < attention,
  "KPI trends must open directly below the snapshot before attention cards.");
assert(component.includes('aria-controls="snapshot-trends"'));
assert(component.includes('trendsOpen && metric.key === activeMetricKey ? "border-t-blue-600'),
  "The blue snapshot card must match the visible chart.");
assert(component.includes('aria-pressed={trendsOpen && metric.key === activeMetricKey}'));
assert.deepEqual(data.periods.slice(-2), ["Aug 2026", "Sep 2026"]);
assert.equal(data.reportedNetIncome.current - data.reportedNetIncome.previous, -4400);
assert.deepEqual([...data.trendInsights, ...data.relationships],
  ["Operations used $6,000 in cash despite $14,000 in net profit."]);
assert(component.includes('key: profitAvailable ? "profit" : null'));
assert(component.includes('trendPeriods.length <= 6'));

assert.match(component, /if \(demoMode && profitAvailable\) \{\s*const series = data\.trendSeries\.find\(\(series\) => series\.name === "Net profit"\);\s*if \(series\) return series;/,
  "Public demo must select the reconciled historical profit series.");
assert.match(component, /values: profitAvailable \? \[snapshotEvidence\.previousProfit, snapshotEvidence\.netProfit\] : \[\],\s*periods: profitAvailable \? data\.periods\.slice\(-2\) : \[\]/,
  "Customer net profit must keep its source-backed two-period fallback.");

registerHooks({
  resolve(id, context, next) {
    try { return next(id, context); }
    catch (error) {
      if (error.code !== "ERR_MODULE_NOT_FOUND" || !id.startsWith(".") || id.endsWith(".ts")) throw error;
      return next(id + ".ts", context);
    }
  },
});
const { resolveInventorySnapshotEvidence } = await import("../src/lib/briefing/snapshot-evidence.ts");
const inventoryKpi = resolveInventorySnapshotEvidence(data);
assert.equal(inventoryKpi.value, 112000);
assert.equal(inventoryKpi.period, "Sep 2026");
assert.equal(inventoryKpi.comparison, "Aug 2026");
assert.equal(inventoryKpi.change, 40);
assert.equal(inventoryKpi.watch, true);
assert.deepEqual(inventoryKpi.series, data.trendSeries.find(series => series.name === "Inventory"));
const simulated = (values, periods = ["Aug 2026", "Sep 2026"], extra = {}) =>
  resolveInventorySnapshotEvidence({ ...data, inventoryTrendEvidence: { periods, values }, ...extra });
assert.equal(resolveInventorySnapshotEvidence({ ...data, inventoryTrendEvidence: undefined }), null);
assert.equal(simulated([0, 0]), null);
assert.equal(simulated([80000, null]), null);
assert.equal(simulated([80000, NaN]), null);
assert.equal(simulated([80000, 112000], ["Sep 2026", "Aug 2026"]), null);
assert.equal(simulated([80000, 112000], ["Sep 2026", "Sep 2026"]), null);
assert.equal(simulated([80000, 0]).value, 0);
assert.equal(simulated([80000, 0]).change, -100);
assert.equal(simulated([80000, 0]).watch, false);
assert.equal(simulated([null, 112000]).change, null);
assert.equal(simulated([0, 112000]).change, null);
assert.equal(simulated([112000], ["Sep 2026"]).value, 112000);
assert.equal(simulated([80000, 112000], ["Jul 2026", "Aug 2026"]).watch, false);
assert.equal(simulated([80000, 112000], ["Aug 2026", "Sep 2026"], { revenueChange: 50 }).watch, false);
assert.ok(component.includes('inventorySnapshot ? "lg:grid-cols-5" : "lg:grid-cols-4"'));
assert.match(component, /\.\.\.\(inventorySnapshot \? \[\{ key: "inventory" as const, label: "Inventory"/);
assert.ok(component.includes('if (activeMetricKey === "inventory" && inventorySnapshot) return inventorySnapshot.series'));
assert.ok(component.includes('metric.key === "inventory" ? "col-span-2 lg:col-span-1"'));
console.log("PASS: Inventory headline card is conditional, uses reported periods, and warns only for period-aligned growth above sales.");

assert.ok(component.includes('function openDrilldown(key: "revenue" | "margin" | "profit" | "cash" | "inventory")'));
