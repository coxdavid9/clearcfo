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
  report => { report.Rows.Row.splice(4, 1); },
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
  report => { delete report.Header.ReportBasis; },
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
    assert.ok(rows.slice(1).some((row, index) => Math.abs(row[10] - rows[index][10] - row[9]) > 0.01));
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
