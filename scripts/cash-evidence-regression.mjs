import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import XLSX from "xlsx";

// Resolve the app's extensionless TypeScript imports without changing its bundler configuration.
registerHooks({
  resolve(id, context, next) {
    try {
      return next(id, context);
    } catch (error) {
      if (error.code !== "ERR_MODULE_NOT_FOUND" || !id.startsWith(".") || id.endsWith(".ts")) throw error;
      return next(id + ".ts", context);
    }
  },
});
const { reconcileQuickBooksCashFlow } = await import("../src/lib/briefing/cash-evidence.ts");
const { analyzeWorkbook } = await import("../src/lib/briefing/engine.ts");
const { buildQuickBooksBriefing } = await import("../src/lib/quickbooks-briefing.ts");

// Synthetic report in the supported QuickBooks format. No customer data.
const start = "2026-08-01";
const end = "2026-08-31";
const context = { start, end, opening: 100, closing: 107.5, currency: "USD", basis: "Accrual" };
const header = { StartPeriod: "2026-07-01", EndPeriod: end, Currency: "USD", ReportBasis: "Accrual" };
const column = (ColTitle, startDate, endDate) => ({ ColTitle, ColType: "Money", MetaData: [
  { Name: "StartDate", Value: startDate }, { Name: "EndDate", Value: endDate },
] });
const columns = [{ ColTitle: "Account" }, column("Jul 2026", "2026-07-01", "2026-07-31"), column("Aug 2026", start, end), { ColTitle: "Total" }];
const cells = (label, value, prior = "") => [{ value: label, id: label }, { value: prior }, { value: String(value) }];
const sectionLabels = {
  OperatingActivities: "Net cash provided by operating activities",
  InvestingActivities: "Net cash used in investing activities",
  FinancingActivities: "Net cash provided by (used in) financing activities",
};
const section = (group, value, detail, prior) => ({
  type: "Section", group, Summary: { ColData: cells(sectionLabels[group] ?? group, value, prior) },
  ...(detail ? { Rows: { Row: detail } } : {}),
});
const detail = (label, value) => ({ type: "Data", ColData: cells(label, value) });
const statement = { Header: { ...header, ReportName: "CashFlow" }, Columns: { Column: columns }, Rows: { Row: [
  section("OperatingActivities", 30.15),
  section("InvestingActivities", "(5.15)"),
  section("FinancingActivities", -17.5, [
    detail("Owner Draws", -10), detail("Loan Principal Repayments", -12.5),
    detail("Loan Proceeds", 5), detail("Owner Contributions", 2), detail("Debt Payments", -2),
  ]),
  section("CashIncrease", 7.5), section("CashBegin", 100), section("CashEnd", 107.5),
] } };
const reconcile = (change, args = context) => {
  const report = structuredClone(statement);
  change(report);
  return reconcileQuickBooksCashFlow(report, args);
};
const verified = reconcile(() => {});
assert.equal(verified.movement, 7.5);
assert.deepEqual(verified.financingDetails.map(line => [line.label, line.value, line.sourceId]), [
  ["Owner draws", -10, "Owner Draws"], ["Loan principal repayments", -12.5, "Loan Principal Repayments"],
  ["Loan proceeds", 5, "Loan Proceeds"], ["Owner contributions", 2, "Owner Contributions"],
]);
for (const invalid of [
  report => { report.Rows.Row[4].Summary.ColData[2].value = " "; },
  report => { report.Rows.Row[1].Summary.ColData[2].value = "(oops)"; },
  report => { report.Rows.Row[0].Summary.ColData[2].value = "30.16"; },
  report => { report.Rows.Row[5].Summary.ColData[2].value = "108"; },
  report => { report.Rows.Row.push(report.Rows.Row[0]); },
  report => { report.Columns.Column.push(report.Columns.Column[2]); },
  report => { report.Columns.Column[2].MetaData[1].Value = "2026-08-29"; },
  report => { report.Header.Currency = "CAD"; },
  report => { report.Header.Option = [{ Name: "NoReportData", Value: "true" }]; },
  report => { report.Columns.Column[2].ColType = "Account"; },
  report => { report.Columns.Column[2].ColTitle = 42; },
  report => { report.Rows.Row[0].Summary.ColData[0].value = 42; },
  // Intuit's published CashFlow example carries this label in OperatingActivities.Summary.
  // Keep the numeric tie to show that reconciliation alone cannot verify the classification.
  report => { report.Rows.Row[0].Summary.ColData[0].value = "Total Adjustments to reconcile Net Income to Net Cash provided by operations:"; },
  report => { report.Header.ReportBasis = "Cash"; },
]) assert.equal(reconcile(invalid), null);
assert.equal(reconcile(() => {}, { ...context, closing: 108 }), null);
assert.equal(reconcile(() => {}, { ...context, opening: 0 }), null);
assert.equal(reconcile(report => {
  report.Rows.Row[4].Summary.ColData[2].value = "0";
  report.Rows.Row[5].Summary.ColData[2].value = "7.50";
}, { ...context, opening: 0, closing: 7.5 }).opening, 0);
assert.equal(reconcile(report => {
  report.Rows.Row[0].Summary.ColData[2].value = "22.65";
  report.Rows.Row[3].Summary.ColData[2].value = "0";
  report.Rows.Row[5].Summary.ColData[2].value = "100";
}, { ...context, closing: 100 }).movement, 0);
assert.deepEqual(reconcile(report => {
  report.Rows.Row[2].Rows.Row.push(detail("Loan Principal Repayments", -12.5));
}).financingDetails, []);
assert.deepEqual(reconcile(report => {
  report.Rows.Row[2].Rows.Row[1].ColData[0].value = "Interest Expense";
}).financingDetails.map(line => line.label), ["Owner draws", "Loan proceeds", "Owner contributions"]);
assert.equal(reconcile(report => {
  for (const row of report.Rows.Row) {
    [row.Summary.ColData[1], row.Summary.ColData[2]] = [row.Summary.ColData[2], row.Summary.ColData[1]];
    for (const child of row.Rows?.Row ?? []) [child.ColData[1], child.ColData[2]] = [child.ColData[2], child.ColData[1]];
  }
  [report.Columns.Column[1], report.Columns.Column[2]] = [report.Columns.Column[2], report.Columns.Column[1]];
}).movement, 7.5);

const pnl = { Header: header, Columns: { Column: columns }, Rows: { Row: [
  section("Income", 150, undefined, "100"), section("Expenses", 115, undefined, "80"),
] } };
const bank = section("BankAccounts", 107.5, undefined, "100");
bank.Summary.ColData[0].value = "Total Bank Accounts";
const balance = { Header: header, Columns: { Column: columns }, Rows: { Row: [section("Assets", 107.5, [bank])] } };
const qb = (report, balanceSheet = balance) => buildQuickBooksBriefing(pnl, balanceSheet, "Fixture", { cashFlowStatement: report });
assert.equal(qb(statement).verifiedCashFlow.movement, 7.5);
assert.equal(qb(null).verifiedCashFlow, null);
assert.equal(qb(null).cashComparison.opening.value, 100);
const unsupported = structuredClone(statement);
unsupported.Rows.Row[0].Summary.ColData[0].value = "Total Adjustments to reconcile Net Income to Net Cash provided by operations:";
assert.equal(qb(unsupported).verifiedCashFlow, null);
assert.deepEqual(qb(unsupported).cashComparison, qb(null).cashComparison);
const otherScope = structuredClone(balance);
const cashEquivalentTotal = section("Cash", 109, [bank], "100");
cashEquivalentTotal.Summary.ColData[0].value = "Total Cash and Cash Equivalents";
otherScope.Rows.Row[0].Rows.Row[0] = cashEquivalentTotal;
assert.equal(qb(statement, otherScope).verifiedCashFlow, null, "Matching bank-only balances do not override wider cash scope");
assert.equal(qb(statement, otherScope).cashComparison.closing.value, 109);
const ambiguousFinancing = structuredClone(statement);
ambiguousFinancing.Rows.Row[2].Rows.Row = [detail("Opening Balance Equity", -17.5)];
assert.deepEqual(qb(ambiguousFinancing).verifiedCashFlow.financingDetails, []);
const noOpening = structuredClone(balance);
noOpening.Rows.Row[0].Rows.Row[0].Summary.ColData[1].value = "";
assert.equal(qb(statement, noOpening).verifiedCashFlow, null);
assert.equal(qb(statement, noOpening).cashComparison.opening, null);

// Reduced fixture preserving the structure and amounts of the minor-version 75
// sandbox exports. The originals and account identifiers stay outside the repo.
const monthlyColumns = [
  columns[0], column("Aug 2026", "2026-08-01", "2026-08-31"), column("Sep 2026", "2026-09-01", "2026-09-30"),
  column("Oct 2026", "2026-10-01", "2026-10-31"), column("Nov 2026", "2026-11-01", "2026-11-30"),
];
const monthlyCells = (label, amounts) => [{ value: label }, ...amounts.map(value => ({ value }))];
const monthlySection = (group, label, amounts, children) => ({
  type: "Section", group, Summary: { ColData: monthlyCells(label, amounts) },
  ...(children ? { Rows: { Row: children } } : {}),
});
const monthlyLine = (label, amounts) => ({ type: "Data", ColData: monthlyCells(label, amounts) });
const monthlyHeader = { ...header, StartPeriod: "2026-09-01", EndPeriod: "2026-11-30" };
const sandboxPnl = { Header: monthlyHeader, Columns: { Column: monthlyColumns.filter((_, i) => i !== 1) }, Rows: { Row: [
  monthlySection("Income", "Total Income", ["0.00", "55.00", "0.00"]),
  monthlySection("Expenses", "Total Expenses", ["1034.00", "0.00", "0.00"]),
] } };
const sandboxBalance = { Header: { ...monthlyHeader, StartPeriod: "2026-08-01" }, Columns: { Column: monthlyColumns }, Rows: { Row: [
  monthlySection("TotalAssets", "TOTAL ASSETS", [], [
    monthlySection("CurrentAssets", "Total Current Assets", [], [
      monthlySection("BankAccounts", "Total Bank Accounts", ["2101.00", "-37736.48", "-37681.48", "-37681.48"]),
      monthlySection("OtherCurrentAssets", "Total Other Current Assets", ["2658.77", "596.25", "596.25", "596.25"], [
        monthlyLine("Undeposited Funds", ["2062.52", "0.00", "0.00", "0.00"]),
      ]),
    ]),
  ]),
] } };
const sandboxCash = { Header: { ...monthlyHeader, ReportName: "CashFlow" }, Columns: sandboxPnl.Columns, Rows: { Row: [
  monthlySection("OperatingActivities", sectionLabels.OperatingActivities, ["-1900.00", "55.00", "0.00"]),
  monthlySection("FinancingActivities", sectionLabels.FinancingActivities, ["-40000.00", "0.00", "0.00"], [
    monthlyLine("Owners Equity", ["-40000.00", "", ""]),
  ]),
  monthlySection("CashIncrease", "Net cash increase for period", ["-41900.00", "55.00", "0.00"]),
] } };
delete sandboxCash.Header.ReportBasis;
const buildSandbox = (lastPeriod, cashReport = sandboxCash, balanceReport = sandboxBalance, pnlReport = sandboxPnl) =>
  buildQuickBooksBriefing({ ...pnlReport, Columns: { Column: pnlReport.Columns.Column.slice(0, lastPeriod + 1) } },
    balanceReport, "Fixture", { cashFlowStatement: cashReport });

for (const [period, opening, closing, movement] of [
  [1, 4163.52, -37736.48, -41900], [2, -37736.48, -37681.48, 55], [3, -37681.48, -37681.48, 0],
]) {
  const bridge = buildSandbox(period).verifiedCashFlow;
  assert.ok(bridge);
  assert.deepEqual([bridge.opening, bridge.closing, bridge.movement], [opening, closing, movement]);
  assert.equal(bridge.basis, null);
  assert.equal(bridge.sections.length, 2);
  assert.deepEqual(bridge.financingDetails, []);
}
assert.equal(buildSandbox(3).verifiedCashFlow.end, "2026-11-30");
const missingDeposits = structuredClone(sandboxBalance);
missingDeposits.Rows.Row[0].Rows.Row[0].Rows.Row[1].Rows.Row[0].ColData[1].value = "";
assert.equal(buildSandbox(1, sandboxCash, missingDeposits).verifiedCashFlow, null);
const blankSubtotal = structuredClone(sandboxCash);
blankSubtotal.Rows.Row[1].Summary.ColData[3].value = "";
assert.equal(buildSandbox(3, blankSubtotal).verifiedCashFlow, null);
const unknownSection = structuredClone(sandboxCash);
unknownSection.Rows.Row.push(monthlySection("Unrecognized", "Unrecognized amounts", ["0", "0", "0"]));
assert.equal(buildSandbox(3, unknownSection).verifiedCashFlow, null);
const incompatibleBasis = structuredClone(sandboxCash);
incompatibleBasis.Header.ReportBasis = "Cash";
assert.equal(buildSandbox(3, incompatibleBasis).verifiedCashFlow, null);
const badEndpoint = structuredClone(sandboxCash);
badEndpoint.Rows.Row.push(monthlySection("CashBegin", "Beginning Cash", ["", "", ""]));
assert.equal(buildSandbox(3, badEndpoint).verifiedCashFlow, null);

for (const file of ["ClearCFO_Demo_Financials.xlsx", "ClearCFO_Multi_Period_Test_Financials.xlsx"]) {
  const workbook = XLSX.read(readFileSync(new URL("../demo-data/" + file, import.meta.url)), { cellDates: true });
  const result = analyzeWorkbook(workbook);
  const sourceCash = XLSX.utils.sheet_to_json(workbook.Sheets["Balance Sheet"], { header: 1 }).slice(1).map(row => row[1]);
  assert.equal(result.dataAvailability.cash, true);
  assert.equal(result.cashComparison.closing.value, sourceCash.at(-1));
  assert.equal(result.cashComparison.opening.value, sourceCash.at(-2));
  assert.deepEqual(result.trendSeries.find(series => series.name === "Cash Position").values, sourceCash);
  assert.equal(result.verifiedCashFlow, undefined);
  if (workbook.Sheets["Cash Flow"]) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets["Cash Flow"], { header: 1 }).slice(1);
    const balances = XLSX.utils.sheet_to_json(workbook.Sheets["Balance Sheet"], { header: 1 }).slice(1);
    const income = XLSX.utils.sheet_to_json(workbook.Sheets["Monthly P&L"], { header: 1 }).slice(1);
    const cents = n => Math.round(n * 100);
    const reconciles = row => cents(row[12] + row[9]) === cents(row[10]);
    assert.equal(rows.length, 19);
    assert.equal(balances.length, rows.length);
    assert.equal(income.length, rows.length);
    rows.forEach((row, index) => {
      const b = balances[index], prior = balances[index - 1];
      assert.deepEqual(row[0], b[0]);
      assert.deepEqual(row[0], income[index][0]);
      assert.equal(cents(row[1]), cents(income[index][23]));
      assert.equal(cents(row[6]), cents(row[1] + row[2] + row[3] + row[4] + row[5] + row[11]));
      assert.equal(cents(row[9]), cents(row[6] + row[7] + row[8]));
      assert.ok(reconciles(row));
      assert.equal(row[10], b[1]);
      assert.equal(cents(b[5]), cents(b[1] + b[2] + b[3] + b[4] + b[14]));
      assert.equal(cents(b[5]), cents(b[6] + b[7] + b[8] + b[10] + b[11]));
      assert.equal(b[5], b[13]);
      if (prior) {
        assert.equal(row[12], prior[1]);
        assert.equal(cents(b[14]), cents(prior[14] - row[7] - row[2]));
        for (const [line, column, sign] of [[3,2,-1],[4,3,-1],[5,6,1],[11,7,1],[8,8,1]]) {
          assert.equal(cents(row[line]), cents(sign * (b[column] - prior[column])));
        }
      }
    });
    // Negative fixture reproduces the original February 2025 mismatch.
    const broken = [...rows[1]];
    broken[9] = 5068.05;
    broken[10] = 439050.13;
    assert.equal(reconciles(broken), false);
  }
}
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Metric", "Jul 2026", "Aug 2026"], ["Revenue", 15, 20]]), "P&L");
for (const [opening, closing, available] of [[0, 0, true], [null, 0, true], [12, "n/a", false]]) {
  workbook.Sheets["Balance Sheet"] = XLSX.utils.aoa_to_sheet([["Metric", "Jul 2026", "Aug 2026"], ["Cash", opening, closing]]);
  workbook.SheetNames = ["P&L", "Balance Sheet"];
  const result = analyzeWorkbook(workbook);
  assert.equal(result.dataAvailability.cash, available);
  assert.equal(result.cashComparison?.opening?.value ?? null, available ? opening : null);
}
console.log("PASS QuickBooks cash reconciliation, financing evidence, missing endpoints, and both Excel layouts");

// A rejected report column must not reappear as a label-only fallback.
const wrongEnd = structuredClone(balance);
wrongEnd.Columns.Column[2].MetaData.find(meta => meta.Name === "EndDate").Value = "2026-08-15";
assert.equal(qb(statement, wrongEnd).verifiedCashFlow, null);
assert.equal(qb(statement, wrongEnd).cashComparison, null);
const wrongOpening = structuredClone(balance);
wrongOpening.Columns.Column[1].MetaData.find(meta => meta.Name === "EndDate").Value = "2026-07-15";
assert.equal(qb(statement, wrongOpening).verifiedCashFlow, null);
assert.equal(qb(statement, wrongOpening).cashComparison.opening, null);

const duplicateFinancing = reconcile(report => {
  report.Rows.Row[2].Rows.Row = [detail("Owner Draws", -10), detail("Owner Draws", -10), detail("Loan Proceeds", 2.5)];
});
assert.deepEqual(duplicateFinancing.financingDetails, []);
const anonymousDuplicate = reconcile(report => {
  report.Rows.Row[2].Rows.Row = [detail("Owner Draws", -10), detail("Owner Draws", -10), detail("Loan Proceeds", 2.5)];
  for (const row of report.Rows.Row[2].Rows.Row) delete row.ColData[0].id;
});
assert.deepEqual(anonymousDuplicate.financingDetails, []);
const reversedFinancing = reconcile(report => {
  report.Rows.Row[2].Rows.Row = [detail("Owner Draws", 10), detail("Loan Proceeds", -25), detail("Loan Principal Repayments", -2.5)];
});
assert.deepEqual(reversedFinancing.financingDetails.map(line => line.label), ["Loan principal repayments"]);
const offsettingFinancing = reconcile(report => {
  report.Rows.Row[0].Summary.ColData[2].value = "12.65";
  report.Rows.Row[2].Summary.ColData[2].value = "0";
  report.Rows.Row[2].Rows.Row = [detail("Owner Draws", -20), detail("Loan Proceeds", 20)];
});
assert.deepEqual(offsettingFinancing.financingDetails.map(line => [line.label, line.value]), [["Owner draws", -20], ["Loan proceeds", 20]]);

const excel = (cashRows, periods = ["Jul 2026", "Aug 2026"], balanceRows) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Metric", ...periods], ["Revenue", 100, 110], ...cashRows]), "P&L");
  if (balanceRows) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Metric", ...periods], ...balanceRows]), "Balance Sheet");
  return analyzeWorkbook(wb);
};
const assertNoCashPressure = result => {
  assert.ok(!result.alerts.some(alert => /cash declined/i.test(alert)));
  assert.ok(!result.drivers.some(driver => driver.id === "cash-pressure"));
  assert.ok(Number.isNaN(result.cashChange));
};
for (const missing of [null, "", "N/A", "1,2"]) {
  const result = excel([["Cash", 5000, missing]]);
  assertNoCashPressure(result);
  assert.equal(result.dataAvailability.cash, false);
  assert.equal(JSON.parse(JSON.stringify(result)).cash, null);
  assert.equal(result.trendSeries.find(series => series.name === "Cash Position")?.values.at(-1), null);
}
const noPrior = excel([["Cash", null, 5000]]);
assertNoCashPressure(noPrior);
assert.equal(noPrior.previousCash, undefined);
assert.equal(noPrior.cash, 5000);
assert.equal(excel([["Cash", 5000, 0]]).cashChange, -100, "A reported zero remains a real movement");
for (const label of ["Total Cash Receipts", "Total Cash Payments", "Cash and Cash Equivalents Used"]) {
  assert.equal(excel([[label, 5000, 4000]]).cashComparison, null);
}
assert.equal(excel([["Cash", 5000, 4000], ["Total Cash", 7000, 6000]]).cashComparison, null);
assert.equal(excel([["Cash", 5000, 4000]], ["Aug 2026", "Jul 2026"]).cashComparison, null);
assert.equal(excel([["Cash", 5000, 4000]], ["Jul 2026", "2026-07"]).cashComparison, null);
assert.equal(excel([["Cash", 5000, 4000]], ["Jul 2026", "Unknown"]).cashComparison, null);
const override = excel([["Cash", 5000, 0]], undefined, [["Cash", 4000, 4500]]);
assert.equal(override.cash, 4500);
assert.equal(override.cashChange, 12.5);
assert.ok(!override.alerts.some(alert => /cash declined/i.test(alert)));
const missingOverride = excel([["Cash", 5000, 0]], undefined, [["Cash", 4000, "N/A"]]);
assertNoCashPressure(missingOverride);
assert.equal(missingOverride.cashComparison, null);
console.log("PASS: cash dates, authoritative Excel balances, and financing direction and uniqueness");

const { buildWaterfall } = await import("../src/lib/briefing/waterfall.ts");
const detailedFlow = reconcile(report => {
  report.Rows.Row[0].Rows = { Row: [detail("Net Income", -1.25), detail("Adjustments", 31.4)] };
});
assert.deepEqual(detailedFlow.operatingDetails.map(({ label, value }) => [label, value]), [
  ["Net income", -1.25], ["Operating adjustments", 31.4],
]);
assert.deepEqual(buildWaterfall(detailedFlow).map(({ label, value }) => [label, value]), [
  ["Opening cash", 100], ["Net income", -1.25], ["Operating adjustments", 31.4],
  ["Net cash from investing", -5.15], ["Owner draws", -10], ["Loan principal repayments", -12.5],
  ["Loan proceeds", 5], ["Owner contributions", 2], ["Other net financing cash", -2], ["Closing cash", 107.5],
]);
assert.equal(buildWaterfall(detailedFlow).at(-2).end, 10750);
assert.equal(buildWaterfall({ ...detailedFlow, closing: 108 }), null);
assert.equal(buildWaterfall({ ...detailedFlow, movement: 8 }), null);
const badDetails = reconcile(report => {
  report.Rows.Row[0].Rows = { Row: [detail("Net Income", 0), detail("Adjustments", 1)] };
});
assert.equal(badDetails.operatingDetails, undefined);
assert.equal(buildWaterfall(badDetails)[1].label, "Net cash from operations");
assert.ok(buildWaterfall(buildSandbox(3).verifiedCashFlow).every(step => Number.isFinite(step.end)));

const incomePnl = structuredClone(pnl);
incomePnl.Rows.Row.push(section("NetOperatingIncome", 35, undefined, "20"));
incomePnl.Rows.Row.push({ type: "Section", group: "NetIncome", Summary: { ColData: cells("Net Income", -5, "0") } });
const briefing = buildQuickBooksBriefing(incomePnl, balance, "Fixture");
assert.deepEqual(briefing.reportedNetIncome, { current: -5, previous: 0 });
assert.notEqual(briefing.operatingIncome, briefing.reportedNetIncome.current);
incomePnl.Rows.Row.at(-1).Summary.ColData[2].value = "";
assert.equal(buildQuickBooksBriefing(incomePnl, balance, "Fixture").reportedNetIncome.current, null);
incomePnl.Rows.Row[0].Summary.ColData[2].value = "";
const missingRevenue = buildQuickBooksBriefing(incomePnl, balance, "Fixture");
assert.equal(missingRevenue.snapshotAvailability.revenue, false);
assert.equal(missingRevenue.snapshotAvailability.revenueComparison, true);
assert.equal(missingRevenue.snapshotAvailability.grossMargin, false);

const netWorkbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(netWorkbook, XLSX.utils.aoa_to_sheet([
  ["Account", "Jul 2026", "Aug 2026"], ["Revenue", 500, 400],
  ["COGS", 100, 100], ["Operating Income", 60, 10], ["Net Income", 0, "(23.45)"],
]), "P&L");
assert.deepEqual(analyzeWorkbook(netWorkbook).reportedNetIncome, { current: -23.45, previous: 0 });
console.log("PASS: Waterfall steps reconcile and the snapshot uses reported net income");

for (const [previous, current, priorAvailable, currentAvailable] of [
  ["", "", false, false],
  ["0", "0", true, true],
  ["", "35", false, true],
  ["35", "", true, false],
]) {
  const cogsPnl = structuredClone(pnl);
  const cogs = section("COGS", current, undefined, previous);
  cogs.Summary.ColData[0].value = "Total Cost of Goods Sold";
  cogsPnl.Rows.Row.splice(1, 0, cogs);
  const margin = buildQuickBooksBriefing(cogsPnl, balance, "Fixture");
  assert.equal(margin.snapshotAvailability.grossMargin, currentAvailable, `Current COGS: ${JSON.stringify(current)}`);
  assert.equal(margin.snapshotAvailability.grossMarginComparison, priorAvailable, `Prior COGS: ${JSON.stringify(previous)}`);
  if (current === "0") assert.equal(margin.grossMargin, 100);
}

for (const [prior, current, comparable] of [
  ["Jul 2026", "Aug 2026", true],
  ["Aug 2026", "Aug 2026", false],
  ["August 2026", "2026-08", false],
  ["Sep 2026", "Aug 2026", false],
]) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Account", prior, current], ["Revenue", 100, 200],
    ["COGS", 55, 80], ["Net Income", 10, 30],
  ]), "P&L");
  const result = analyzeWorkbook(workbook);
  assert.equal(result.snapshotAvailability.periodComparison, comparable, `${prior} → ${current}`);
  assert.equal(result.snapshotAvailability.revenueComparison, comparable);
  assert.equal(result.snapshotAvailability.grossMarginComparison, comparable);
  assert.deepEqual(result.reportedNetIncome, { current: 30, previous: comparable ? 10 : null });
}

const eurPnl = structuredClone(pnl);
eurPnl.Header.Currency = "EUR";
const eurBalance = structuredClone(balance);
eurBalance.Header.Currency = "EUR";
eurBalance.Columns.Column.splice(3, 0, column("Sep 2026", "2026-09-01", "2026-09-30"));
const eurBank = eurBalance.Rows.Row[0].Rows.Row[0];
eurBank.Summary.ColData[1].value = "5000";
eurBank.Summary.ColData[2].value = "3000";
eurBank.Summary.ColData[3] = { value: "4000" };
const eurBriefing = buildQuickBooksBriefing(eurPnl, eurBalance, "Fixture");
assert.equal(eurBriefing.liveCash, 4000);
assert.match(eurBriefing.liveCashNote, /^Live: €4,000\.00 · as of/);
assert.equal(eurBriefing.drivers.find(driver => driver.id === "cash-pressure")?.observation,
  "Cash declined 40% from Jul 2026 to Aug 2026.");
console.log("PASS: Blank and zero COGS, ambiguous Excel periods, live cash currency, and dated cash pressure");

const { resolveSnapshotEvidence, cashDeclineQuestion, verifyCashComparison } = await import("../src/lib/briefing/snapshot-evidence.ts");
const { comparableFinancialPeriods } = await import("../src/lib/briefing/periods.ts");
const historical = JSON.parse(JSON.stringify(briefing));
delete historical.snapshotEvidenceVersion;
delete historical.snapshotAvailability;
historical.grossMargin = 100;
assert.equal(resolveSnapshotEvidence(historical).margin, null);
assert.equal(resolveSnapshotEvidence(historical).revenue, null);
assert.match(resolveSnapshotEvidence(historical).gap, /saved briefing/);

for (const [periods, comparable] of [
  [["Aug 2026", "Q3 2026"], false],
  [["Q2 2026", "Jul 2026"], false],
  [["Q2 2026", "Q3 2026"], true],
  [["Dec 2025", "Jan 2026"], true],
  [["Aug 2026", "2026-08"], false],
]) {
  assert.equal(comparableFinancialPeriods(periods), comparable);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Account", ...periods], ["Revenue", 100, 200], ["COGS", 55, 0], ["Net Income", -5, 0],
  ]), "P&L");
  const saved = JSON.parse(JSON.stringify(analyzeWorkbook(workbook)));
  const snapshot = resolveSnapshotEvidence(saved);
  assert.equal(snapshot.comparisonPeriod, comparable ? periods[0] : undefined);
  assert.equal(snapshot.margin, 100);
  assert.equal(snapshot.netProfit, 0);
  assert.equal(snapshot.previousProfit, comparable ? -5 : null);
  assert.equal(snapshot.marginChange, comparable ? 55 : null);
  if (!comparable) assert.match(snapshot.gap, /non-overlapping/);
}

const mismatchedPeriods = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(mismatchedPeriods, XLSX.utils.aoa_to_sheet([
  ["Account", "Jul 2026", "Aug 2026"], ["Revenue", 100, 200], ["COGS", 50, ""],
]), "P&L");
XLSX.utils.book_append_sheet(mismatchedPeriods, XLSX.utils.aoa_to_sheet([
  ["Account", "Sep 2026", "Oct 2026"], ["Cash", 100, 0],
]), "Balance Sheet");
const savedExcel = JSON.parse(JSON.stringify(analyzeWorkbook(mismatchedPeriods)));
assert.equal(resolveSnapshotEvidence(savedExcel).margin, null);
assert.deepEqual(savedExcel.trendSeries.find(series => series.name === "Gross Margin").values, [50, null]);
assert.equal(verifyCashComparison(savedExcel.cashComparison).closing.value, 0);
assert.match(cashDeclineQuestion(savedExcel.cashComparison), /^Cash fell \$100\.00 from Sep 2026 to Oct 2026\./);
assert.equal(cashDeclineQuestion({ ...savedExcel.cashComparison, opening: null }), null);
assert.equal(cashDeclineQuestion({
  ...savedExcel.cashComparison, opening: { period: "October 2026", value: 100 },
}), null);
assert.equal(cashDeclineQuestion({
  opening: { period: "Aug 2026", value: 100 }, closing: { period: "Q3 2026", value: 50 },
}), "Cash fell $50.00 from Aug 2026 to Q3 2026. What changed in collections, payments, or other cash movements over that period?");

const misalignedPnl = structuredClone(pnl);
misalignedPnl.Columns.Column[2].MetaData[0].Value = "2026-08-05";
const misalignedSnapshot = resolveSnapshotEvidence(buildQuickBooksBriefing(misalignedPnl, balance, "Fixture"));
assert.equal(misalignedSnapshot.revenue, null);
assert.equal(misalignedSnapshot.comparisonPeriod, undefined);
console.log("PASS: Saved evidence, missing values, point-in-time cash, and aligned non-overlapping reporting periods");

const { withVerifiedMarginEvidence } = await import("../src/lib/briefing/snapshot-evidence.ts");
for (const [priorCost, currentCost, expectedPrior, expectedCurrent, expectedChange] of [
  ["", "", null, null, null],
  ["0", "", 100, null, null],
  ["", "0", null, 100, null],
  ["", "60", null, 60, null],
  ["0", "60", 100, 60, -40],
  ["60", "0", 40, 100, 60],
  ["0", "0", 100, 100, 0],
]) {
  const report = structuredClone(pnl);
  report.Rows.Row[0].Summary.ColData[2].value = "150";
  const subtotal = section("COGS", currentCost, undefined, priorCost);
  subtotal.Summary.ColData[0].value = "Total Cost of Goods Sold";
  report.Rows.Row.push(subtotal);
  report.Rows.Row.push({ type: "Section", group: "NetIncome", Summary: { ColData: cells("Net Income", 1500, "50") } });
  const saved = JSON.parse(JSON.stringify(buildQuickBooksBriefing(report, balance, "Fixture")));
  const snapshot = resolveSnapshotEvidence(saved);
  const trend = saved.trendSeries.find(series => series.name === "Gross Margin");
  const walk = saved.kpiBreakdowns.margin;
  assert.equal(snapshot.margin, expectedCurrent);
  assert.equal(snapshot.marginChange, expectedChange);
  assert.deepEqual(trend.values, [expectedPrior, expectedCurrent]);
  if (expectedCurrent === null) {
    assert.equal(walk, undefined);
    assert.equal(saved.grossProfit, undefined);
    assert.equal(saved.operatingIncome, undefined);
    assert.ok(!saved.drivers.some(driver => ["account-classification-review", "pnl-reconciliation", "operating-loss"].includes(driver.id)));
  } else {
    assert.equal(walk.rows[1].current, Number(currentCost));
    assert.equal(walk.rows[1].previous, priorCost === "" ? null : Number(priorCost));
    assert.equal(walk.rows[2].previous, priorCost === "" ? null : 100 - Number(priorCost));
    assert.equal(saved.grossProfit, 150 - Number(currentCost));
    assert.match(walk.insight, /reported revenue/);
    assert.equal(saved.drivers.some(driver => driver.id === "margin-baseline"), priorCost === "0" && currentCost === "60");
  }
}

const savedOldWalk = JSON.parse(JSON.stringify(briefing));
delete savedOldWalk.marginEvidenceVersion;
savedOldWalk.grossMargin = 100;
savedOldWalk.snapshotAvailability.grossMargin = true;
savedOldWalk.kpiBreakdowns.margin = { insight: "Gross margin is 100% because no COGS was recorded." };
savedOldWalk.drivers.push({ id: "account-classification-review", category: "Unusual Spend", observation: "There were no direct costs." });
savedOldWalk.relationships.push("There were no direct costs.");
const safeSaved = withVerifiedMarginEvidence(savedOldWalk);
assert.equal(resolveSnapshotEvidence(safeSaved).margin, null);
assert.equal(safeSaved.kpiBreakdowns.margin, undefined);
assert.equal(safeSaved.relationships.includes("There were no direct costs."), false);
assert.equal(safeSaved.operatingIncome, undefined);
assert.equal(safeSaved.cashComparison.closing.value, 107.5);

for (const [priorCost, currentCost, profit, delta] of [["0", "", null, null], ["", "0", 100, null], ["0", "25", 75, -25]]) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Account", "Jul 2026", "Aug 2026"], ["Revenue", 100, 100],
    ["COGS", priorCost, currentCost], ["Operating Expenses", 40, 40],
  ]), "P&L");
  const saved = JSON.parse(JSON.stringify(analyzeWorkbook(workbook)));
  assert.equal(resolveSnapshotEvidence(saved).margin, profit);
  assert.equal(resolveSnapshotEvidence(saved).marginChange, delta);
  assert.equal(saved.trendSeries.find(series => series.name === "Gross Margin").values.at(-1), profit);
  assert.equal(saved.operatingIncome, profit == null ? undefined : profit - 40);
}
console.log("PASS: Gross margin snapshot, trends, walk, narratives and dependent calculations share reported evidence");

const ratioBalance = structuredClone(balance);
ratioBalance.Rows.Row[0].Summary.ColData[0].value = "Total Assets";
ratioBalance.Rows.Row[0].Rows.Row.push(
  { type: "Data", ColData: cells("Accounts Payable", 100, "100") },
  { type: "Data", ColData: cells("Inventory", 200, "200") },
);
const daily = (cogs, revenue = "200") => ({ Columns: { Column: [{ ColTitle: "Account" }, { ColTitle: "Day 1" }] }, Rows: { Row: [
  { type: "Section", group: "Income", Summary: { ColData: [{ value: "Total Income" }, { value: revenue }] } },
  { type: "Section", group: "COGS", Summary: { ColData: [{ value: "Total Cost of Goods Sold" }, { value: cogs }] } },
] } });
for (const [cost, expectedDpo, expectedMtdProfit] of [["", false, undefined], ["0", true, 200]]) {
  const report = structuredClone(pnl);
  const expense = section("COGS", cost, undefined, "0");
  expense.Summary.ColData[0].value = "Total Cost of Goods Sold";
  report.Rows.Row.push(expense);
  const result = buildQuickBooksBriefing(report, ratioBalance, "Fixture", { mtdCurrent: daily(cost), mtdPrevious: daily("0") });
  assert.equal(result.ratios.some(ratio => ratio.id === "dpo"), expectedDpo);
  assert.equal(result.mtdComparison.grossProfit?.current, expectedMtdProfit);
}
console.log("PASS: Missing COGS suppresses dependent payables ratio and MTD gross profit");

const zeroRevenueBaseline = buildQuickBooksBriefing(pnl, balance, "Fixture", {
  mtdCurrent: daily("50"),
  mtdPrevious: daily("0", "0"),
}).mtdComparison.grossProfit;
assert.equal(zeroRevenueBaseline.current, 150);
assert.equal(zeroRevenueBaseline.previous, 0);
assert.ok(Number.isNaN(zeroRevenueBaseline.change));
const blankRevenueBaseline = buildQuickBooksBriefing(pnl, balance, "Fixture", {
  mtdCurrent: daily("50"),
  mtdPrevious: daily("0", ""),
}).mtdComparison.grossProfit;
assert.equal(blankRevenueBaseline, undefined);

const euroPnl = structuredClone(pnl);
euroPnl.Header.Currency = "EUR";
const euroCogs = section("COGS", "40", undefined, "25");
euroCogs.Summary.ColData[0].value = "Total Cost of Goods Sold";
euroPnl.Rows.Row.push(euroCogs);
const euroBriefing = buildQuickBooksBriefing(euroPnl, balance, "Fixture");
assert.equal(euroBriefing.reportingCurrency, "EUR");
assert.match(euroBriefing.kpiBreakdowns.margin.insight, /COGS of €40\.00/);
assert.doesNotMatch(euroBriefing.kpiBreakdowns.margin.insight, /\$/);
console.log("PASS: MTD zero revenue remains reported and the margin walk uses report currency");


for (const [periods, priorRevenue, comparable] of [
  [["Aug 2026", "Q3 2026"], 200, false],
  [["Aug 2026", "Aug 2026"], 200, false],
  [["Aug 2026", "Sep 2026"], "", false],
  [["Aug 2026", "Sep 2026"], 200, true],
]) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Account", ...periods], ["Revenue", priorRevenue, 100], ["COGS", 20, 25],
    ["Operating Expenses", 25, 100], ["Operating Income", 155, -25],
  ]), "P&L");
  const briefing = analyzeWorkbook(workbook);
  assert.equal(briefing.drivers.some(driver => driver.id === "opex-growth"), comparable);
  assert.equal(briefing.alerts.some(alert => /Operating expenses increased/.test(alert)), comparable);
  if (!comparable) assert.doesNotMatch(briefing.recommendation, /Operating expenses increased/);
  assert.ok(briefing.drivers.some(driver => driver.id === "operating-loss"));
}

const euroLossReport = structuredClone(euroPnl);
euroLossReport.Rows.Row.push(section("Expenses", 165, undefined, "130"));
const euroLoss = buildQuickBooksBriefing(euroLossReport, eurBalance, "Fixture");
const lossFinding = euroLoss.drivers.find(driver => driver.id === "operating-loss");
assert.match(lossFinding.observation, /operating loss of €5\.00/);
assert.deepEqual(lossFinding.evidence, ["Operating result: -€5.00"]);
console.log("PASS: Rejected comparisons cannot drive Excel findings or recommendations, and EUR losses use EUR throughout");

for (const [inventoryPeriods, matches] of [
  [["Jul 2026", "Aug 2026"], false],
  [["Aug 2026", "Sep 2026"], true],
]) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Account", "Aug 2026", "Sep 2026"], ["Revenue", 100, 150], ["COGS", 25, 40],
  ]), "P&L");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Account", ...inventoryPeriods], ["Inventory", 100, 250],
  ]), "Balance Sheet");
  const briefing = analyzeWorkbook(workbook);
  assert.equal(briefing.inventoryMatchesPnl, matches);
  assert.equal(briefing.inventoryChange, 150);
  assert.deepEqual(briefing.trendSeries.find(series => series.name === "Inventory").periods, inventoryPeriods);
}

for (const [expense, reportedOperatingIncome, expectedIncome] of [
  ["", null, undefined],
  ["0", null, -10],
  ["", "-12", -12],
  ["0", "0", 0],
]) {
  const report = structuredClone(pnl);
  const costs = section("COGS", 160, undefined, "75");
  costs.Summary.ColData[0].value = "Total Cost of Goods Sold";
  report.Rows.Row[1] = section("Expenses", expense, undefined, "0");
  report.Rows.Row.push(costs);
  if (reportedOperatingIncome !== null) {
    const operating = section("NetOperatingIncome", reportedOperatingIncome, undefined, "0");
    operating.Summary.ColData[0].value = "Net Operating Income";
    report.Rows.Row.push(operating);
  }
  const briefing = buildQuickBooksBriefing(report, balance, "Fixture");
  assert.equal(briefing.operatingIncome, expectedIncome);
  assert.equal(briefing.drivers.some(driver => driver.id === "operating-loss"), expectedIncome < 0);
}
console.log("PASS: Excel inventory questions require aligned sales periods and QuickBooks operating losses require reported evidence");

const { resolveInventorySnapshotEvidence: inventorySnapshotFor } = await import("../src/lib/briefing/snapshot-evidence.ts");
assert.equal(inventorySnapshotFor(buildQuickBooksBriefing(pnl, balance, "No inventory")), null);
for (const [prior, current, expected, change, watch] of [
  ["100", "250", 250, 150, true],
  ["100", "", null, null, false],
  ["100", "invalid", null, null, false],
  ["100", "0", 0, -100, false],
  ["0", "0", null, null, false],
  ["0", "250", 250, null, false],
  ["", "250", 250, null, false],
]) {
  const report = structuredClone(balance);
  report.Rows.Row[0].Rows.Row.push({ type: "Data", ColData: cells("Inventory", current, prior) });
  const data = JSON.parse(JSON.stringify(buildQuickBooksBriefing(pnl, report, "Inventory fixture")));
  const snap = inventorySnapshotFor(data);
  assert.equal(snap?.value ?? null, expected, "QuickBooks inventory: " + current);
  assert.equal(snap?.change ?? null, change);
  assert.equal(snap?.watch ?? false, watch);
  if (snap) assert.equal(snap.period, "Aug 2026");
}
const ambiguousInventory = structuredClone(balance);
ambiguousInventory.Rows.Row[0].Rows.Row.push(
  { type: "Data", ColData: cells("Inventory", 200, "100") },
  { type: "Data", ColData: cells("Inventory Asset", 50, "25") },
);
assert.equal(inventorySnapshotFor(buildQuickBooksBriefing(pnl, ambiguousInventory, "Ambiguous")), null);
for (const [prior, current, expected, change, watch] of [
  [100, 250, 250, 150, true], [100, "", null, null, false],
  [100, 0, 0, -100, false], [0, 0, null, null, false],
  [0, 250, 250, null, false], ["", 250, 250, null, false],
]) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Account", "Jul 2026", "Aug 2026"], ["Revenue", 100, 150], ["COGS", 30, 50],
  ]), "P&L");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Account", "Jul 2026", "Aug 2026"], ["Inventory", prior, current],
  ]), "Balance Sheet");
  const snap = inventorySnapshotFor(JSON.parse(JSON.stringify(analyzeWorkbook(workbook))));
  assert.equal(snap?.value ?? null, expected, "Excel inventory: " + current);
  assert.equal(snap?.change ?? null, change);
  assert.equal(snap?.watch ?? false, watch);
}
console.log("PASS: Inventory headline evidence excludes absent, malformed, ambiguous, and all-zero balances; preserves genuine reported zero and missing comparisons.");

const wrongInventoryCurrency = structuredClone(balance);
wrongInventoryCurrency.Header.Currency = "CAD";
wrongInventoryCurrency.Rows.Row[0].Rows.Row.push({ type: "Data", ColData: cells("Inventory", 250, "100") });
assert.equal(inventorySnapshotFor(buildQuickBooksBriefing(pnl, wrongInventoryCurrency, "Currency mismatch")), null);
