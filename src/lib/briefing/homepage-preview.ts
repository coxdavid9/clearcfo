import type { VerifiedCashFlow } from "./cash-evidence";

// A separate fictional trading business. Amounts are USD, accrual basis.
// Gross profit less operating expenses and interest equals net profit.
export const homepagePreview = {
  companyName: "Harbor Trade Co. (fictional)",
  period: "Oct 2026",
  previousPeriod: "Sep 2026",
  current: { revenue: 84000, cogs: 50400, expenses: 23400, interest: 600, netProfit: 9600, cash: 31000, inventory: 54000, receivables: 28000, payables: 18400 },
  previous: { revenue: 80000, cogs: 46400, expenses: 22200, interest: 600, netProfit: 10800, cash: 38000, inventory: 45000, receivables: 22000, payables: 16000 },
};

const { current, previous } = homepagePreview;
export const homepageCashFlow: VerifiedCashFlow = {
  source: "Fictional statement",
  start: "2026-10-01",
  end: "2026-10-31",
  currency: "USD",
  basis: "Accrual",
  opening: previous.cash,
  closing: current.cash,
  movement: current.cash - previous.cash,
  operatingDetails: [
    { label: "Net income", value: current.netProfit },
    { label: "Increase in inventory", value: previous.inventory - current.inventory },
    { label: "Increase in receivables", value: previous.receivables - current.receivables },
    { label: "Increase in payables", value: current.payables - previous.payables },
  ],
  sections: [
    { label: "Net cash from operations", value: -3000 },
    { label: "Net cash from investing", value: -1500 },
    { label: "Net cash from financing", value: -2500 },
  ],
  financingDetails: [{ label: "Owner draws", value: -2500 }],
};
