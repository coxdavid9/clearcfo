import type { BriefingData } from "./engine";

/**
 * Fictitious accounting scenario, intentionally isolated from every customer
 * workspace, QuickBooks connection, billing flow, local cache and Supabase.
 * This fixture powers the REAL CFOBriefing component on the public demo page.
 * The figures below are illustrative, not an AI-generated customer analysis.
 */
// All historical income statements are fictional. Interest is separate from
// operating expenses; there is no other income, tax or noncash adjustment.
export const publicDemoIncomeStatements = [
  { period: "Apr 2026", revenue: 105000, cogs: 67200, operatingExpense: 20500, interest: 600 },
  { period: "May 2026", revenue: 110000, cogs: 70400, operatingExpense: 21500, interest: 600 },
  { period: "Jun 2026", revenue: 112000, cogs: 72800, operatingExpense: 22000, interest: 600 },
  { period: "Jul 2026", revenue: 116000, cogs: 75400, operatingExpense: 22500, interest: 600 },
  { period: "Aug 2026", revenue: 120000, cogs: 78000, operatingExpense: 23000, interest: 600 },
  { period: "Sep 2026", revenue: 132000, cogs: 92400, operatingExpense: 25000, interest: 600 },
];
const months = publicDemoIncomeStatements.map(row => row.period);
const revenueTrend = publicDemoIncomeStatements.map(row => row.revenue);
const marginTrend = publicDemoIncomeStatements.map(row => 100 * (row.revenue - row.cogs) / row.revenue);
const profitTrend = publicDemoIncomeStatements.map(row =>
  row.revenue - row.cogs - row.operatingExpense - row.interest);
const inventoryTrend = [68000, 74000, 77000, 79000, 80000, 112000];

export const publicDemoBriefing: BriefingData = {
  companyName: "Oak Street Supply (fictional)",
  source: "demo",
  revenue: 132000,
  revenueChange: 10,
  grossProfit: 39600,
  grossMargin: 30,
  marginChange: -5,
  operatingExpense: 25000,
  previousOperatingExpense: 23000,
  operatingIncome: 14600,
  snapshotEvidenceVersion: 1,
  reportingCurrency: "USD",
  // Interest expense of $600 in both periods is separate from loan principal.
  reportedNetIncome: { current: 14000, previous: 18400 },
  verifiedCashFlow: {
    source: "Fictional statement",
    start: "2026-09-01", end: "2026-09-30", currency: "USD", basis: "Accrual",
    opening: 58000, closing: 42000, movement: -16000,
    sections: [
      { label: "Net cash from operations", value: -6000 },
      { label: "Net cash from investing", value: -3000 },
      { label: "Net cash from financing", value: -7000 },
    ],
    operatingDetails: [
      { label: "Net income", value: 14000 },
      { label: "Increase in inventory", value: -32000 },
      { label: "Increase in receivables", value: -15000 },
      { label: "Increase in payables", value: 27000 },
    ],
    financingDetails: [
      { label: "Owner draws", value: -5000 },
      { label: "Loan principal", value: -2000 },
    ],
  },
  cash: 42000,
  previousCash: 58000,
  cashChange: (42000 - 58000) / 58000 * 100,
  cashAsOfDate: "Sep 30, 2026",
  inventory: 112000,
  previousInventory: 80000,
  inventoryChange: 40,
  inventoryTrendEvidence: { periods: months, values: inventoryTrend },
  attention: 3,
  alerts: [
    "Inventory grew 40.0% while monthly revenue grew 10.0%.",
    "Cash declined by $16,000 while receivables rose by $15,000.",
    "Gross margin declined by 5 percentage points.",
  ],
  recommendation: "Review inventory purchasing, receivable collections and the gross-margin drivers before changing operations.",
  impact: 0,
  impactReason: "Financial movements warrant investigation; potential savings cannot be estimated from these totals alone.",
  trend: revenueTrend,
  periods: months,
  health: "watch",
  confidence: 0.8,
  drivers: [
    {
      id: "inventory-building", category: "Inventory", severity: "High", direction: "up",
      title: "Inventory is building faster than sales",
      observation: "Inventory increased $32,000 (40.0%) versus a $12,000 (10.0%) revenue increase.",
      evidence: ["Inventory: $80,000 → $112,000", "Revenue: $120,000 → $132,000"],
      impact: 0, confidence: 0.95,
      managementQuestion: "Are buying levels aligned with demand and stock turnover?",
    },
    {
      id: "cash-decline", category: "Cash", severity: "Medium", direction: "down",
      title: "Cash fell despite stronger sales",
      observation: "Cash fell $16,000, from $58,000 to $42,000, while receivables grew by $15,000.",
      evidence: ["Cash: $58,000 → $42,000", "Receivables: $46,000 → $61,000"],
      impact: 0, confidence: 0.95,
      managementQuestion: "Which invoices are due before the next supplier payments?",
    },
    {
      id: "margin-narrowing", category: "Margin", severity: "Medium", direction: "down",
      title: "Gross margin narrowed",
      observation: "Gross margin decreased from 35.0% to 30.0% even though revenue rose.",
      evidence: ["Gross profit: $42,000 → $39,600", "Cost of goods sold: $78,000 → $92,400"],
      impact: 0, confidence: 0.95,
      managementQuestion: "Was the margin change driven by pricing, direct costs, or product mix?",
    },
  ],
  managementQuestions: [
    { category: "Inventory", question: "Inventory increased $32,000 while sales increased $12,000. What does the stock-aging report and purchasing schedule show?" },
    { category: "Cash", question: "Cash fell by $16,000 while receivables increased by $15,000. Which upcoming supplier payments depend on collecting those invoices?" },
    { category: "Margin", question: "Gross margin fell from 35.0% to 30.0%. Which products, prices or cost categories contributed to the change?" },
  ],
  relationships: [
    "Operations used $6,000 in cash despite $14,000 in net profit.",
  ],
  detailDrivers: [],
  trendInsights: [],
  trendSeries: [
    { name: "Revenue", values: revenueTrend, periods: months },
    { name: "Gross Margin", values: marginTrend, periods: months },
    { name: "Net profit", values: profitTrend, periods: months },
    { name: "Cash Position", values: [66000, 62000, 60000, 59000, 58000, 42000], periods: months },
    { name: "Inventory", values: inventoryTrend, periods: months },
  ],
  unknowns: [
    "We do not have inventory aging or item-level sales history.",
    "Invoice due dates and supplier payment schedules are unavailable.",
    "We do not have product-level pricing and cost mix.",
  ],
  dataAvailability: { cash: true, inventory: true },
  kpiBreakdowns: {
    revenue: {
      title: "Revenue by channel (illustrative)", periodLabel: "September 2026", variant: "bars",
      rows: [
        { label: "Wholesale", previous: 72000, current: 78000 },
        { label: "Retail", previous: 48000, current: 54000 },
      ],
      insight: "Wholesale and retail together account for all $132,000 in illustrated September sales.",
    },
    margin: {
      title: "Gross profit bridge (illustrative)", periodLabel: "September 2026", variant: "walk",
      rows: [
        { label: "Revenue", previous: 120000, current: 132000 },
        { label: "Cost of goods sold", previous: 78000, current: 92400 },
        { label: "Gross profit", previous: 42000, current: 39600 },
      ],
      insight: "Sales rose, but cost of goods sold rose faster; the example does not isolate the underlying business cause.",
    },
    cash: {
      title: "Cash at period end (illustrative)", periodLabel: "September 2026", variant: "walk",
      rows: [{ label: "Month-end cash balance", previous: 58000, current: 42000 }],
      insight: "Cash fell $16,000. The $2,000 principal payment reduced debt, while $600 of interest reduced profit.",
    },
    inventory: {
      title: "Inventory composition (illustrative)", periodLabel: "September 2026", variant: "bars",
      rows: [
        { label: "Finished goods", previous: 47000, current: 68000 },
        { label: "Materials", previous: 33000, current: 44000 },
      ],
      insight: "The example does not contain inventory aging or usage. These balances alone cannot identify slow-moving stock.",
    },
  },
  emergingConstraints: [],
};
