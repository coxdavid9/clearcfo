import assert from "node:assert/strict";
import { homepagePreview as data, homepageCashFlow as flow } from "../src/lib/briefing/homepage-preview.ts";
import { buildWaterfall } from "../src/lib/briefing/waterfall.ts";
import { publicDemoBriefing as demo } from "../src/lib/briefing/public-demo-data.ts";

for (const period of [data.current, data.previous]) {
  assert.equal(period.revenue - period.cogs - period.expenses - period.interest, period.netProfit);
}
const sum = lines => lines.reduce((total, line) => total + line.value, 0);
assert.equal(sum(flow.operatingDetails), flow.sections[0].value);
assert.equal(sum(flow.financingDetails), flow.sections[2].value);
assert.equal(sum(flow.sections), flow.movement);
assert.equal(flow.opening + flow.movement, flow.closing);
assert.equal(flow.closing, data.current.cash);
assert.equal(flow.opening, data.previous.cash);
const steps = buildWaterfall(flow);
assert.ok(steps);
assert.equal(steps.at(-1).value, data.current.cash);
assert.equal(steps.filter(step => !step.total).reduce((total, step) => total + step.value, 0), -7000);
assert.notEqual(data.current.revenue, demo.revenue);
assert.notEqual(data.current.netProfit, demo.reportedNetIncome.current);
assert.notEqual(data.current.cash, demo.cash);
assert.notEqual(data.companyName, demo.companyName);
assert.match(data.companyName, /fictional/);
console.log("PASS: Separate homepage example reconciles profit, cash movements and displayed endpoints");
