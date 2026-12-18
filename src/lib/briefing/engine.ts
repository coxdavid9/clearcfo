import { comparableFinancialPeriods, financialPeriod } from "./periods";
import { grossResult, MARGIN_EVIDENCE_VERSION, SNAPSHOT_EVIDENCE_VERSION, type InventoryTrendEvidence } from "./snapshot-evidence";
import { reportedAmount, type CashComparison, type VerifiedCashFlow } from "./cash-evidence";
import * as XLSX from "xlsx";
import { operatingLossDriver } from "./evidence-policy";
import { detectExpenseSpikeRecovery } from "../../lib/scenario-detection";
import type { EmergingConstraint } from "./emerging-constraints";

export type BriefingData = {
  companyName: string;
  revenue: number;
  revenueChange: number;
  grossMargin: number;
  marginChange: number;
  cash: number;
  cashChange: number;
  previousCash?: number;
  previousInventory?: number;
  hasInventoryRow?: boolean;
  liveCash?: number;
  liveCashChange?: number;
  liveCashChangePct?: number;
  liveCashAsOf?: string | null;
  cashAsOfDate?: string;
  dataAvailability?: { cash: boolean; inventory: boolean };
  cashDeltaLabel?: string;
  liveCashNote?: string;

  inventory: number;
  inventoryChange: number;
  inventoryMatchesPnl?: boolean;
  inventoryTrendEvidence?: InventoryTrendEvidence;
  operatingExpense?: number;
  grossProfit?: number;
  operatingIncome?: number;
  reportedNetIncome?: { current: number | null; previous: number | null };
  reportingCurrency?: string;
  snapshotEvidenceVersion?: 1;
  marginEvidenceVersion?: 1;
  snapshotAvailability?: { periodComparison?: boolean; revenue: boolean; revenueComparison: boolean; grossMargin: boolean; grossMarginComparison: boolean };
  previousOperatingExpense?: number;
  attention: number;
  alerts: string[];
  recommendation: string;
  impact: number;
  impactReason: string;
  trend: number[];
  periods: string[];
  health: string;
  confidence: number;
  source: "demo" | "upload" | "quickbooks";
  drivers: FinancialDriver[];
  managementQuestions?: Array<{ category: string; question: string }>;
  relationships: string[];
  detailDrivers: DetailDriver[];
  trendInsights: string[];
  trendSeries: { name: string; values: (number | null)[]; periods: string[] }[];
  unknowns: string[];
  mtdComparison?: MtdComparison | null;
  ratios?: FinancialRatio[];
  cashComparison?: CashComparison | null;
  excelCashEvidenceVersion?: 1;
  verifiedCashFlow?: VerifiedCashFlow | null;
  kpiBreakdowns?: KpiBreakdowns;
  emergingConstraints?: EmergingConstraint[];
};

// Balance-sheet health ratios for the latest synced period. All values are
// computed deterministically from synced QuickBooks data — never estimated.
export type FinancialRatio = {
  id: string;
  label: string;
  value: string;
  interpretation: string;
  health: "strong" | "watch" | "attention";
};

export type KpiBreakdownRow = { label: string; current: number; previous: number | null };
export type KpiBreakdown = {
  title: string;
  periodLabel: string;
  asOfLabel?: string;
  previousPeriodLabel?: string;
  variant: "bars" | "walk";
  rows: KpiBreakdownRow[];
  insight: string;
};
export type KpiBreakdowns = {
  revenue?: KpiBreakdown;
  margin?: KpiBreakdown;
  cash?: KpiBreakdown;
  inventory?: KpiBreakdown;
};

// Day-matched month-to-date comparison (e.g. Sep 1–18 vs Aug 1–18). Built
// from daily-granularity P&L data. Sums are computed from reported daily
// values only — never projected or filled in.
export type MtdMetricComparison = {
  current: number;
  previous: number;
  change: number;
};

export type MtdComparison = {
  currentLabel: string;
  previousLabel: string;
  revenue: MtdMetricComparison;
  grossProfit?: MtdMetricComparison;
  operatingExpense: MtdMetricComparison;
  netIncome: MtdMetricComparison;
};

export type DetailDriver = {
  name: string;
  current: number;
  previous: number;
  change: number;
  percentChange: number;
  direction: "up" | "down";
  impact: number;
  contributionPct?: number;
  category?: "Revenue" | "Operating Expense";
};

export type FinancialDriver = {
  id: string;
  category: "Revenue" | "Margin" | "Cash" | "Inventory" | "Operating Expense" | "Unusual Spend" | "MRO";
  title: string;
  observation: string;
  evidence: string[];
  direction: "up" | "down" | "mixed" | "watch";
  severity: "High" | "Medium" | "Watch";
  impact: number;
  confidence: number;
  managementQuestion: string;
  estimatedImpact?: number;
};

export type AIAction = {
  title: string;
  rationale: string;
  priority: "High" | "Medium" | "Watch";
  score?: number;
  estimatedImpact?: number | null;
};

export type AIAnalysis = {
  executiveSummary: string;
  primaryDriver: string;
  whyItMatters: string;
  managementQuestion: string;
  recommendedAction: string;
  priority: "High" | "Medium" | "Watch";
  confidence: number;
  evidence: string[];
  actions: AIAction[];
  unknowns?: string[];
};

export type ExpandedMetric =
  | "revenue"
  | "margin"
  | "cash"
  | "inventory"
  | "attention"
  | null;

export const demoDrivers: FinancialDriver[] = [
  {
    id: "inventory-growth",
    category: "Inventory",
    title: "Inventory is outpacing revenue",
    observation: "Inventory has grown faster than revenue, increasing working-capital pressure.",
    evidence: ["Inventory growth: +14.2%", "Revenue growth: +12.4%", "Inventory: $587,000"],
    direction: "up",
    severity: "Medium",
    impact: 3,
    confidence: 0.91,
    managementQuestion: "What is driving the inventory build, and how quickly can we convert it to sales?",
  },
  {
    id: "opex-growth",
    category: "Operating Expense",
    title: "Operating expenses are rising faster than revenue",
    observation: "Operating expenses are increasing faster than revenue, putting pressure on operating profit.",
    evidence: ["Operating expense growth: +9.8%", "Revenue growth: +6.3%"],
    direction: "up",
    severity: "Medium",
    impact: 4,
    confidence: 0.88,
    managementQuestion: "Which expense categories are driving the increase, and which are discretionary?",
  },
  {
    id: "cash-pressure",
    category: "Cash",
    title: "Cash is under pressure",
    observation: "Cash has declined while operating requirements remain elevated.",
    evidence: ["Cash change: -8.4%", "Current cash: $412,000"],
    direction: "down",
    severity: "High",
    impact: 5,
    confidence: 0.94,
    managementQuestion: "What near-term cash commitments could create additional pressure?",
  },
];

export const demoData: BriefingData = {
  companyName: "Your Business",
  revenue: 1245000,
  revenueChange: 12.4,
  grossMargin: 31.8,
  marginChange: -2.1,
  cash: 412000,
  cashChange: -8.4,
  inventory: 587000,
  inventoryChange: 14.2,
  attention: 3,
  alerts: [
    "Operating expenses increased 9.8% while revenue increased 6.3%.",
    "Cash declined 8.4% from the prior period.",
    "Inventory increased 14.2%, outpacing revenue growth of 12.4%.",
  ],
  recommendation: "Protect cash while identifying the largest controllable operating expense increases.",
  impact: 5,
  impactReason: "Higher operating costs and lower cash reduce flexibility.",
  trend: [93000, 98000, 102000, 105000, 109000, 111000, 114000, 118000, 121000, 119000, 123000, 124500],
  periods: ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep"],
  health: "watch",
  confidence: 0.89,
  source: "demo",
  drivers: demoDrivers,
  relationships: ["Operating expense growth is outpacing revenue growth.", "Inventory growth is tying up additional working capital."],
  detailDrivers: [],
  trendInsights: ["Revenue has generally trended upward over the available period.", "Recent growth has slowed slightly."],
  trendSeries: [{ name: "Revenue", values: [93000, 98000, 102000, 105000, 109000, 111000, 114000, 118000, 121000, 119000, 123000, 124500], periods: ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep"] }],
  unknowns: [],
  emergingConstraints: [],
};

export const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function formatPercentValue(value: number): string {
  if (!Number.isFinite(value)) return "0%";
  return `${Number.isInteger(value) ? value : Number(value.toFixed(1))}%`;
}

export function formatPoints(value: number): string {
  if (!Number.isFinite(value)) return "0 pts";
  return `${value > 0 ? "+" : ""}${Number(value.toFixed(1))} pts`;
}

export function percent(value: number): string {
  return formatPercentValue(value);
}

export function formatCurrency(value: number): string {
  return currency.format(Number.isFinite(value) ? value : 0);
}

function toNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[$,%(),]/g, "").trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function normalizeText(value: unknown): string {
  return String(value ?? "").trim();
}

function sheetRows(sheet: XLSX.WorkSheet): unknown[][] {
  return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null }) as unknown[][];
}

// Some exports put periods down rows instead of across columns.
function financialSheetRows(sheet: XLSX.WorkSheet): unknown[][] {
  const rows = sheetRows(sheet);
  const header = rows.findIndex(row => /^(month|period|date)$/i.test(normalizeText(row[0])) &&
    row.slice(1).some(cell => /^(cash|total cash|inventory|net income|total revenue|gross profit)$/i.test(normalizeText(cell))));
  if (header < 0) return rows;
  const records = rows.slice(header + 1).filter(row => row[0] instanceof Date ||
    /^(?:[A-Za-z]{3,9}[ -]\d{2,4}|\d{4}-\d{2}|\d{1,2}\/\d{2,4}|Q[1-4][ -]\d{2,4})$/i.test(normalizeText(row[0])));
  return rows[header].map((label, index) => [label, ...records.map(row => {
    const cell = row[index];
    return index === 0 && cell instanceof Date ? cell.toISOString().slice(0, 7) : cell;
  })]);
}

function excelCashPoints(rows: unknown[][]) {
  const candidates = rows.filter(row => /^(?:total )?cash(?: (?:and cash equivalents|balance))?$/i.test(normalizeText(row[0])));
  if (!candidates.length) return null;
  const header = rows[findPeriodHeaderIndex(rows)];
  if (!header || candidates.length !== 1) return [];
  const [cashRow] = candidates;
  const points: { period: string; value: number | null }[] = [];
  let previous = "";
  for (const [index, cell] of header.slice(1).entries()) {
    const label = normalizeText(cell);
    if (/^total$/i.test(label) || (!label && cashRow[index + 1] == null)) continue;
    const period = financialPeriod(cell)?.endMonth;
    if (!period || period <= previous) return [];
    const raw = cashRow[index + 1];
    const value = reportedAmount(typeof raw === "string" ? raw.trim().replace(/^(-?\(?)[\$]/, "$1") : raw);
    points.push({ period: cell instanceof Date ? period : label, value });
    previous = period;
  }
  return points;
}

function compareExcelCash(points: NonNullable<ReturnType<typeof excelCashPoints>>): CashComparison | null {
  const closing = points.at(-1);
  const opening = points.at(-2);
  return closing && closing.value !== null ? {
    closing: { period: closing.period, value: closing.value },
    opening: opening && opening.value !== null ? { period: opening.period, value: opening.value } : null,
  } : null;
}

function findSheet(workbook: XLSX.WorkBook, names: string[]): XLSX.WorkSheet | null {
  const normalized = names.map((name) => name.toLowerCase());
  for (const sheetName of workbook.SheetNames) {
    if (normalized.includes(sheetName.trim().toLowerCase())) return workbook.Sheets[sheetName];
  }
  return null;
}

function findHeaderIndex(rows: unknown[][], candidates: string[]): number {
  const normalized = candidates.map((candidate) => candidate.toLowerCase());
  return rows.findIndex((row) => row.some((cell) => normalized.includes(normalizeText(cell).toLowerCase())));
}

export function findPeriodHeaderIndex(rows: unknown[][]): number {
  const monthYearText = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ -]?\d{2,4}$/i;
  const numericMonthYear = /^(?:0?[1-9]|1[0-2])\/\d{2,4}$/;
  const isoMonth = /^\d{4}-\d{2}$/;
  const quarter = /^q[1-4][ -]?\d{2,4}$/i;
  const isPeriodLike = (cell: unknown): boolean => {
    if (cell instanceof Date && !Number.isNaN(cell.getTime())) return true;
    const text = normalizeText(cell);
    if (!text) return false;
    return monthYearText.test(text) || numericMonthYear.test(text) || isoMonth.test(text) || quarter.test(text);
  };
  const structuralIndex = rows.findIndex((row) => row.slice(1).filter(isPeriodLike).length >= 3);
  if (structuralIndex >= 0) return structuralIndex;
  return findHeaderIndex(rows, ["Month", "Date", "Period", "Account", "Metric", "Customer", "Vendor", "Balance"]);
}

function valueFromRow(row: unknown[], labelCandidates: string[]): number {
  const normalized = labelCandidates.map((candidate) => candidate.toLowerCase());
  const labelIndex = row.findIndex((cell) => normalized.includes(normalizeText(cell).toLowerCase()));
  if (labelIndex < 0) return 0;
  for (let i = row.length - 1; i > labelIndex; i -= 1) {
    const value = toNumber(row[i]);
    if (value !== 0) return value;
  }
  return 0;
}

function periodLabels(rows: unknown[][], headerIndex: number): string[] {
  if (headerIndex < 0) return [];
  return rows[headerIndex].slice(1).map((cell) => normalizeText(cell)).filter(Boolean);
}

function rowValues(row: unknown[], count: number): number[] {
  return row.slice(1, count + 1).map(toNumber);
}

function findDataRow(rows: unknown[][], patterns: RegExp[]): unknown[] | null {
  return rows.find((row) => patterns.some((pattern) => pattern.test(normalizeText(row[0])))) || null;
}

function changePercent(current: number, previous: number): number {
  // A percentage change is not meaningful when the prior period is zero or absent.
  // Return NaN (matching the QuickBooks implementation) so callers render
  // "comparison unavailable" instead of a fabricated 0%.
  if (previous === 0) return Number.NaN;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function safeTrend(values: number[], labels: string[]): { values: number[]; labels: string[] } {
  const length = Math.min(values.length, labels.length || values.length);
  return { values: values.slice(Math.max(0, values.length - length)), labels: labels.slice(Math.max(0, labels.length - length)) };
}

function buildDrivers(
  revenue: number,
  previousRevenue: number,
  revenueChange: number,
  marginChange: number,
  cash: number,
  previousCash: number,
  cashChange: number,
  inventory: number,
  previousInventory: number,
  inventoryChange: number,
  expense: number,
  previousExpense: number,
  expenseChange: number,
): FinancialDriver[] {
  const drivers: FinancialDriver[] = [];
  const expenseDelta = expense - previousExpense;
  const revenueDelta = revenue - previousRevenue;
  const cashDelta = cash - previousCash;
  const inventoryDelta = inventory - previousInventory;

  if (expenseChange > 0 && expenseChange > revenueChange + 2) {
    const usePercentage = Math.abs(previousExpense) >= 1000;
    const magnitude = Math.abs(expenseDelta);
    drivers.push({
      id: "opex-growth",
      category: "Operating Expense",
      title: "Operating expenses are rising faster than revenue",
      observation: usePercentage
        ? `Operating expenses increased ${formatPercentValue(expenseChange)} while revenue changed ${formatPercentValue(revenueChange)}.`
        : `Operating expenses increased ${formatCurrency(magnitude)} (${formatCurrency(previousExpense)} to ${formatCurrency(expense)}) while revenue ${revenueDelta >= 0 ? "increased" : "decreased"} ${formatCurrency(Math.abs(revenueDelta))} (${formatCurrency(previousRevenue)} to ${formatCurrency(revenue)}).`,
      evidence: [
        `Operating expenses: ${formatCurrency(previousExpense)} → ${formatCurrency(expense)} (${expenseDelta >= 0 ? "+" : ""}${formatCurrency(expenseDelta)})`,
        `Revenue: ${formatCurrency(previousRevenue)} → ${formatCurrency(revenue)} (${revenueDelta >= 0 ? "+" : ""}${formatCurrency(revenueDelta)})`,
        ...(usePercentage ? [`Operating expense change: ${formatPercentValue(expenseChange)}`, `Revenue change: ${formatPercentValue(revenueChange)}`] : []),
      ],
      direction: "up",
      severity: magnitude >= 10000 || expenseChange > 20 ? "High" : "Medium",
      impact: Math.min(10, Math.max(1, Math.round(Math.max(magnitude / 10000, Math.abs(revenueDelta) / 25000)))),
      confidence: 0.9,
      managementQuestion: "Which expense categories are driving the dollar increase, and which are recurring versus one-time?",
    });
  }
  if (cashChange < -5) {
    drivers.push({
      id: "cash-pressure",
      category: "Cash",
      title: "Cash is under pressure",
      observation: `Cash declined ${formatCurrency(Math.abs(cashDelta))} (${formatCurrency(previousCash)} to ${formatCurrency(cash)}) from the prior period.`,
      evidence: [`Cash: ${formatCurrency(previousCash)} → ${formatCurrency(cash)} (${cashDelta >= 0 ? "+" : ""}${formatCurrency(cashDelta)})`, `Cash change: ${formatPercentValue(cashChange)}`],
      direction: "down",
      severity: cashChange < -15 ? "High" : "Medium",
      impact: 5,
      confidence: 0.94,
      managementQuestion: "What near-term cash commitments could create additional pressure?",
    });
  }
  if (inventoryChange > revenueChange + 2) {
    drivers.push({
      id: "inventory-growth",
      category: "Inventory",
      title: "Inventory is outpacing revenue",
      observation: `Inventory ${inventoryDelta >= 0 ? "increased" : "decreased"} ${formatCurrency(Math.abs(inventoryDelta))} (${formatCurrency(previousInventory)} to ${formatCurrency(inventory)}) while revenue ${revenueDelta >= 0 ? "increased" : "decreased"} ${formatCurrency(Math.abs(revenueDelta))} (${formatCurrency(previousRevenue)} to ${formatCurrency(revenue)}).`,
      evidence: [`Inventory: ${formatCurrency(previousInventory)} → ${formatCurrency(inventory)} (${inventoryDelta >= 0 ? "+" : ""}${formatCurrency(inventoryDelta)})`, `Revenue: ${formatCurrency(previousRevenue)} → ${formatCurrency(revenue)} (${revenueDelta >= 0 ? "+" : ""}${formatCurrency(revenueDelta)})`],
      direction: "up",
      severity: "Medium",
      impact: 3,
      confidence: 0.9,
      managementQuestion: "What is driving the inventory build, and how quickly can it be converted to sales?",
    });
  }
  if (marginChange < -2) {
    drivers.push({ id: "margin-pressure", category: "Margin", title: "Gross margin has weakened", observation: `Gross margin changed ${formatPoints(marginChange)} from the prior period.`, evidence: [`Margin change: ${formatPoints(marginChange)}`], direction: "down", severity: marginChange < -5 ? "High" : "Medium", impact: 4, confidence: 0.88, managementQuestion: "Is the margin change coming from pricing, product mix, or direct costs?" });
  }
  return drivers;
}

function buildAlerts(revenueChange: number, cashChange: number, inventoryChange: number, expenseChange: number): string[] {
  const alerts: string[] = [];
  if (expenseChange > 0 && expenseChange > revenueChange + 2) alerts.push(`Operating expenses increased ${formatPercentValue(expenseChange)} while revenue changed ${formatPercentValue(revenueChange)}.`);
  if (cashChange < -5) alerts.push(`Cash declined ${formatPercentValue(Math.abs(cashChange))} from the prior period.`);
  if (inventoryChange > revenueChange + 2) alerts.push(`Inventory ${inventoryChange >= 0 ? "increased" : "decreased"} ${formatPercentValue(Math.abs(inventoryChange))}, outpacing revenue change of ${formatPercentValue(revenueChange)}.`);
  return alerts;
}

function healthFrom(alerts: string[], drivers: FinancialDriver[]): string {
  if (drivers.some((driver) => driver.severity === "High")) return "attention";
  if (alerts.length) return "watch";
  return "strong";
}

function buildSustainedTrendDrivers(
  revenueValues: number[],
  grossMargins: (number | null)[],
  labels: string[],
  workbook: XLSX.WorkBook,
): FinancialDriver[] {
  const drivers: FinancialDriver[] = [];
  const revenue = revenueValues.slice(-6);
  const marginWindow = grossMargins.slice(-6);
  const periods = labels.slice(-6);
  if (revenue.length < 4 || periods.length < 4) return drivers;

  const moves = revenue.slice(1).map((value, index) => value - (revenue[index] ?? 0));
  const declineMoves = moves.filter((value) => value < 0).length;
  let consecutiveDeclines = 0;
  for (let index = moves.length - 1; index >= 0 && moves[index] < 0; index -= 1) consecutiveDeclines += 1;

  const peakRevenue = Math.max(...revenue);
  const latestRevenue = revenue[revenue.length - 1] ?? 0;
  const revenueDrop = Math.max(0, peakRevenue - latestRevenue);
  const revenueOffPeak = peakRevenue !== 0 ? (revenueDrop / Math.abs(peakRevenue)) * 100 : 0;

  if (consecutiveDeclines >= 3 || declineMoves >= 4) {
    drivers.push({
      id: "excel-revenue-decline-streak",
      category: "Revenue",
      title: "Revenue is in a sustained decline",
      observation: `Revenue declined from a trailing-6-period peak of ${formatCurrency(peakRevenue)} to ${formatCurrency(latestRevenue)} (${formatPercentValue(-revenueOffPeak)} from peak).`,
      evidence: [
        `Revenue peak: ${formatCurrency(peakRevenue)}`,
        `Revenue latest: ${formatCurrency(latestRevenue)}`,
        `Revenue declined in ${declineMoves} of the last ${moves.length} moves`,
      ],
      direction: "down",
      severity: revenueOffPeak >= 15 ? "High" : "Medium",
      impact: Math.min(10, Math.max(1, Math.round(revenueDrop / 25000))),
      confidence: 0.93,
      managementQuestion: "What is driving the sustained revenue decline, and which demand or customer trends need action?",
    });
  }

  const inventorySheet = findSheet(workbook, ["Inventory_Summary"]);
  if (inventorySheet) {
    const inventoryRows = sheetRows(inventorySheet);
    const inventoryHeaderIndex = findPeriodHeaderIndex(inventoryRows);
    const inventoryLabels = periodLabels(inventoryRows, inventoryHeaderIndex);
    const inventoryRow = findDataRow(inventoryRows, [/ending inventory/i, /^inventory$/i, /total inventory/i]);
    if (inventoryRow && inventoryLabels.length >= 5 && inventoryLabels.length <= labels.length &&
      validatedExcelPeriods(inventoryRows, inventoryHeaderIndex, inventoryLabels) &&
      inventoryLabels.every((label, index) => financialPeriod(label)?.start === financialPeriod(labels.at(index - inventoryLabels.length))?.start) &&
      inventoryLabels.every((_, index) => reportedExcelCell(inventoryRow, index + 1) !== null)) {
      const inventoryTrend = safeTrend(rowValues(inventoryRow, inventoryLabels.length), inventoryLabels);
      const inventory = inventoryTrend.values.slice(-6);
      const alignedRevenue = revenueValues.slice(-inventory.length);
      const inventoryMoves = inventory.slice(1).map((value, index) => value - (inventory[index] ?? 0));
      const risingMoves = inventoryMoves.slice(-5).filter((value) => value > 0).length;
      const revenueWindowDrop = alignedRevenue.length >= 2
        ? (alignedRevenue[alignedRevenue.length - 1] ?? 0) < (alignedRevenue[0] ?? 0)
        : false;
      if (inventory.length >= 5 && risingMoves >= 4 && revenueWindowDrop) {
        const inventoryThen = inventory[0] ?? 0;
        const inventoryNow = inventory[inventory.length - 1] ?? 0;
        const revenueThen = alignedRevenue[0] ?? 0;
        drivers.push({
          id: "excel-inventory-into-soft-demand",
          category: "Inventory",
          title: "Inventory is building while demand softens",
          observation: `Ending inventory rose from ${formatCurrency(inventoryThen)} to ${formatCurrency(inventoryNow)} while revenue fell from ${formatCurrency(revenueThen)} to ${formatCurrency(latestRevenue)} over the same trailing window.`,
          evidence: [
            `Ending inventory: ${formatCurrency(inventoryThen)} → ${formatCurrency(inventoryNow)}`,
            `Revenue: ${formatCurrency(revenueThen)} → ${formatCurrency(latestRevenue)}`,
            `Inventory rose in ${risingMoves} of the last 5 moves`,
          ],
          direction: "up",
          severity: "High",
          impact: Math.min(10, Math.max(1, Math.round(Math.abs(inventoryNow - inventoryThen) / 25000))),
          confidence: 0.92,
          managementQuestion: "What is driving the inventory build while demand is weakening, and where can purchasing or production be slowed?",
        });
      }
    }
  }

  const margins = marginWindow.filter((value): value is number => value !== null);
  const latestMargin = marginWindow.at(-1);
  if (margins.length >= 4 && latestMargin != null && comparableFinancialPeriods(periods)) {
    const trailingHigh = Math.max(...margins);
    const compression = trailingHigh - latestMargin;
    if (compression >= 2) {
      drivers.push({
        id: "excel-sustained-margin-compression",
        category: "Margin",
        title: "Gross margin remains below its trailing high",
        observation: `Gross margin is ${formatPoints(-compression)} below its trailing-6-period high (${formatPercentValue(latestMargin)} latest vs ${formatPercentValue(trailingHigh)} high).`,
        evidence: [
          `Trailing-6-period high: ${formatPercentValue(trailingHigh)}`,
          `Latest gross margin: ${formatPercentValue(latestMargin)}`,
        ],
        direction: "down",
        severity: compression >= 5 ? "High" : "Medium",
        impact: Math.min(10, Math.max(1, Math.round(compression))),
        confidence: 0.9,
        managementQuestion: "What is sustaining the margin compression, and is it coming from pricing, mix, or direct costs?",
      });
    }
  }
  return drivers;
}

function reportedExcelCell(row: unknown[] | null, column: number) {
  const raw = row?.[column];
  return reportedAmount(typeof raw === "string" ? raw.trim().replace(/^(-?\(?)[\$]/, "$1") : raw);
}

function validatedExcelPeriods(rows: unknown[][], headerIndex: number, labels: string[]) {
  const columns = (rows[headerIndex] ?? []).slice(1).filter(cell => normalizeText(cell) && !/^total$/i.test(normalizeText(cell)));
  return columns.length === labels.length && comparableFinancialPeriods(columns) &&
    labels.every((label, index) => financialPeriod(label)?.start === financialPeriod(rows[headerIndex]?.[index + 1])?.start);
}

// The headline card needs actual dated cells from a named inventory balance
// row; SKU detail estimates and the legacy zero fallback are not sufficient.
function reportedExcelInventoryTrend(rows: unknown[][], pattern: RegExp): InventoryTrendEvidence | undefined {
  const headerIndex = findPeriodHeaderIndex(rows);
  if (headerIndex < 0) return undefined;
  const columns = (rows[headerIndex] ?? []).slice(1).map(normalizeText);
  while (columns.at(-1) === "") columns.pop();
  if (/^total$/i.test(columns.at(-1) ?? "")) columns.pop();
  if (!columns.length || !columns.every(label => Boolean(financialPeriod(label))) ||
      (columns.length > 1 && !comparableFinancialPeriods(columns))) return undefined;
  const inventoryRows = rows.filter(row => pattern.test(normalizeText(row[0])));
  if (inventoryRows.length !== 1) return undefined;
  return { periods: columns, values: columns.map((_, index) => reportedExcelCell(inventoryRows[0], index + 1)) };
}

function buildBriefingFromRows(rows: unknown[][], sheetName: string, workbookForSeries: XLSX.WorkBook, cashPoints: NonNullable<ReturnType<typeof excelCashPoints>>): BriefingData {
  const headerIndex = findPeriodHeaderIndex(rows);
  const labels = periodLabels(rows, headerIndex);
  const revenueRow = findDataRow(rows, [/^revenue$/i, /total revenue/i, /sales/i]);
  const grossProfitRow = findDataRow(rows, [/gross profit/i]);
  const cogsRow = findDataRow(rows, [/^cogs$/i, /cost of goods sold/i, /cost of sales/i, /cost of revenue/i]);
  const inventoryRow = findDataRow(rows, [/^inventory$/i, /total inventory/i, /inventory asset/i]);
  const operatingIncomeRow = findDataRow(rows, [/^operating income$/i, /^net operating income$/i, /^operating profit(?: \/ loss)?$/i, /^operating loss$/i]);
  const expenseRow = findDataRow(rows, [/^operating expenses$/i, /total operating expenses/i, /^total opex$/i, /^total expenses$/i, /^expenses$/i]);
  const revenueValues = revenueRow ? rowValues(revenueRow, labels.length) : [];
  const inventoryValues = inventoryRow ? rowValues(inventoryRow, labels.length) : [];
  const expenseValues = expenseRow ? rowValues(expenseRow, labels.length) : [];
  const currentIndex = Math.max(0, labels.length - 1);
  const previousIndex = Math.max(0, currentIndex - 1);
  const hasPreviousPeriod = currentIndex > 0;
  const revenue = revenueValues[currentIndex] ?? valueFromRow(revenueRow || [], ["Revenue", "Total Revenue", "Sales"]);
  const previousRevenue = hasPreviousPeriod ? revenueValues[previousIndex] ?? 0 : 0;
  const cashComparison = compareExcelCash(cashPoints);
  const cash = cashComparison?.closing.value ?? Number.NaN;
  const previousCash = cashComparison?.opening?.value;
  const inventory = inventoryValues[currentIndex] ?? valueFromRow(inventoryRow || [], ["Inventory"]);
  const previousInventory = hasPreviousPeriod ? inventoryValues[previousIndex] ?? 0 : 0;
  const expense = expenseValues[currentIndex] ?? valueFromRow(expenseRow || [], ["Operating Expenses", "Total Operating Expenses", "Expenses"]);

  // Preserve a reported zero and a negative result. A missing final cell must
  // remain unknown rather than falling back to an earlier nonzero period.
  const numericCell = (value: unknown): number | undefined => {
    if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
    if (typeof value !== "string" || !value.trim()) return undefined;
    const raw = value.trim();
    const parsed = Number(raw.replace(/[$,()]/g, ""));
    return Number.isFinite(parsed) ? (/^\(.*\)$/.test(raw) ? -Math.abs(parsed) : parsed) : undefined;
  };
  const valueIndex = labels.length ? currentIndex + 1 : 1;
  const periodColumns = (rows[headerIndex] ?? []).flatMap((cell, index) =>
    index > 0 && normalizeText(cell) && !/^total$/i.test(normalizeText(cell)) ? [index] : []);
  const sourceColumnIsAligned = (index: number) => periodColumns[index] === index + 1 &&
    Boolean(financialPeriod(rows[headerIndex]?.[index + 1]));
  const netIncomeRows = rows.filter(row => /^(net income|net profit|net loss|net profit \/ loss)$/i.test(normalizeText(row[0])));
  const netIncomeAt = (column: number | undefined) => {
    if (column === undefined || netIncomeRows.length !== 1) return null;
    return reportedExcelCell(netIncomeRows[0], column);
  };
  const currentColumnIsAligned = periodColumns.at(-1) === valueIndex && Boolean(financialPeriod(rows[headerIndex]?.[valueIndex]));
  const priorColumnIsAligned = hasPreviousPeriod && currentColumnIsAligned &&
    periodColumns.at(-2) === valueIndex - 1 && comparableFinancialPeriods(periodColumns.map(index => rows[headerIndex][index]));
  const comparisonRevenue = priorColumnIsAligned ? reportedExcelCell(revenueRow, valueIndex - 1) ?? undefined : undefined;
  const snapshotRevenue = reportedExcelCell(revenueRow, valueIndex);
  const grossAt = (column: number) => grossResult(
    reportedExcelCell(revenueRow, column), reportedExcelCell(cogsRow, column), reportedExcelCell(grossProfitRow, column),
  );
  const grossMargins = labels.map((_, index) => sourceColumnIsAligned(index) ? grossAt(index + 1).margin : null);
  const currentGross = labels.length === 0 || currentColumnIsAligned ? grossAt(valueIndex) : null;
  const previousMargin = priorColumnIsAligned ? grossMargins[currentIndex - 1] : null;
  const grossProfit = currentGross?.profit ?? undefined;
  const suppliedExpense = reportedExcelCell(expenseRow, valueIndex);
  const previousExpense = priorColumnIsAligned ? reportedExcelCell(expenseRow, valueIndex - 1) ?? NaN : NaN;
  const operatingIncome = operatingIncomeRow
    ? numericCell(operatingIncomeRow[valueIndex])
    : grossProfit !== undefined && suppliedExpense !== null ? grossProfit - suppliedExpense : undefined;
  const revenueChange = changePercent(snapshotRevenue ?? NaN, comparisonRevenue ?? NaN);
  const margin = currentGross?.margin ?? Number.NaN;
  const marginChange = previousMargin != null && Number.isFinite(margin) ? margin - previousMargin : Number.NaN;
  const cashChange = previousCash === undefined ? Number.NaN : changePercent(cash, previousCash);
  const inventoryChange = priorColumnIsAligned
    ? changePercent(reportedExcelCell(inventoryRow, valueIndex) ?? NaN, reportedExcelCell(inventoryRow, valueIndex - 1) ?? NaN) : NaN;
  const expenseChange = changePercent(suppliedExpense ?? NaN, previousExpense);
  const drivers = buildDrivers(revenue, previousRevenue, revenueChange, marginChange, cash, previousCash ?? Number.NaN, cashChange, inventory, previousInventory, inventoryChange, expense, previousExpense, expenseChange);
  const lossDriver = operatingLossDriver(operatingIncome, revenue);
  if (lossDriver) drivers.push(lossDriver);
  const verifiedSeries = (row: unknown[] | null) => labels.map((_, index) => reportedExcelCell(row, index + 1) ?? NaN);
  const verifiedExpenses = verifiedSeries(expenseRow);
  const expenseSpike = priorColumnIsAligned && verifiedExpenses.every(Number.isFinite)
    ? detectExpenseSpikeRecovery(verifiedExpenses) : null;
  if (expenseSpike) {
    const spikeStart = labels[expenseSpike.index] || `period ${expenseSpike.index + 1}`;
    const spikeEnd = labels[expenseSpike.index + expenseSpike.length - 1] || spikeStart;
    const spikeLabel = expenseSpike.length === 1 ? spikeStart : `${spikeStart}–${spikeEnd}`;
    drivers.push({
      id: "excel-expense-spike-recovery",
      category: "Unusual Spend",
      title: "Operating expenses spiked and have returned toward baseline",
      observation: `Operating expenses spiked in ${spikeLabel} to ${formatCurrency(expenseSpike.peak)} versus a baseline of ${formatCurrency(expenseSpike.baseline)} (about ${formatPercentValue(((expenseSpike.peak - expenseSpike.baseline) / expenseSpike.baseline) * 100)} above baseline), then returned toward that baseline.`,
      evidence: [`Spike period: ${spikeLabel}`, `Peak operating expenses: ${formatCurrency(expenseSpike.peak)}`, `Baseline operating expenses: ${formatCurrency(expenseSpike.baseline)}`, `Estimated excess spend: ${formatCurrency(expenseSpike.excess)}`],
      direction: "up",
      severity: expenseSpike.excess >= 50000 ? "High" : "Medium",
      impact: Math.min(10, Math.max(2, Math.round(expenseSpike.excess / 25000))),
      confidence: 0.9,
      managementQuestion: "What caused the expense spike, and was it a one-time cost or something that could recur?",
    });
  }
  const verifiedRevenue = verifiedSeries(revenueRow);
  const sustainedDrivers = priorColumnIsAligned && verifiedRevenue.every(Number.isFinite)
    ? buildSustainedTrendDrivers(verifiedRevenue, grossMargins, labels, workbookForSeries) : [];
  const allDrivers = [...drivers, ...sustainedDrivers].sort((a, b) => b.impact - a.impact).slice(0, 8);
  const alerts = buildAlerts(revenueChange, cashChange, inventoryChange, expenseChange);
  const trend = safeTrend(revenueValues, labels);
  return {
    companyName: sheetName,
    revenue,
    revenueChange,
    grossMargin: margin,
    marginChange,
    cash,
    cashChange,
    previousCash,
    previousInventory,
    cashComparison,
    excelCashEvidenceVersion: 1,
    hasInventoryRow: Boolean(inventoryRow),
    inventory,
    inventoryChange,
    operatingExpense: suppliedExpense ?? undefined,
    grossProfit,
    reportedNetIncome: currentColumnIsAligned
      ? { current: netIncomeAt(valueIndex), previous: netIncomeAt(priorColumnIsAligned ? valueIndex - 1 : undefined) }
      : undefined,
    snapshotEvidenceVersion: SNAPSHOT_EVIDENCE_VERSION,
    marginEvidenceVersion: MARGIN_EVIDENCE_VERSION,
    snapshotAvailability: {
      periodComparison: priorColumnIsAligned,
      revenue: snapshotRevenue !== null && (labels.length === 0 || currentColumnIsAligned) && snapshotRevenue === revenue,
      revenueComparison: comparisonRevenue !== undefined && comparisonRevenue === previousRevenue,
      grossMargin: Number.isFinite(margin),
      grossMarginComparison: previousMargin != null,
    },
    operatingIncome,
    previousOperatingExpense: previousExpense,
    attention: alerts.length,
    alerts,
    recommendation: allDrivers[0]?.observation || "Review the latest financial signals and determine the most important management action.",
    impact: allDrivers[0]?.impact || 0,
    impactReason: allDrivers[0]?.observation || "No major exceptions were detected.",
    trend: trend.values,
    periods: trend.labels,
    health: healthFrom(alerts, allDrivers),
    confidence: 0.8,
    source: "upload",
    drivers: allDrivers,
    relationships: [],
    detailDrivers: [],
    trendInsights: [],
    trendSeries: (() => {
      const series: { name: string; values: (number | null)[]; periods: string[] }[] = [
        { name: "Revenue", values: trend.values, periods: trend.labels },
        {
          name: "Gross Margin",
          values: grossMargins,
          periods: labels,
        },
      ];
      const inventorySheet = findSheet(workbookForSeries, ["Inventory_Summary"]);
      if (inventorySheet) {
        const inventoryRows = sheetRows(inventorySheet);
        const inventoryHeaderIndex = findPeriodHeaderIndex(inventoryRows);
        const inventoryLabels = periodLabels(inventoryRows, inventoryHeaderIndex);
        const inventoryRow = findDataRow(inventoryRows, [/ending inventory/i, /^inventory$/i, /total inventory/i]);
        if (inventoryRow && inventoryLabels.length) {
          const inventoryValues = rowValues(inventoryRow, inventoryLabels.length);
          const aligned = safeTrend(inventoryValues, inventoryLabels);
          series.push({ name: "Inventory", values: aligned.values, periods: aligned.labels });
        }
      }
      const balanceSheet = findSheet(workbookForSeries, ["Balance Sheet", "Balance_Sheet", "BalanceSheet"]);
      if (balanceSheet) {
        const balanceRows = financialSheetRows(balanceSheet);
        const balanceHeaderIndex = findPeriodHeaderIndex(balanceRows);
        const balanceLabels = periodLabels(balanceRows, balanceHeaderIndex);
        const balanceInventoryRow = findDataRow(balanceRows, [/^inventory$/i, /total inventory/i, /inventory asset/i]);
        if (balanceInventoryRow && balanceLabels.length && !series.some((item) => item.name === "Inventory")) {
          const inventoryValues = rowValues(balanceInventoryRow, balanceLabels.length);
          const aligned = safeTrend(inventoryValues, balanceLabels);
          series.push({ name: "Inventory", values: aligned.values, periods: aligned.labels });
        }
      }
      if (cashPoints.length) {
        series.push({ name: "Cash Position", values: cashPoints.map(point => point.value), periods: cashPoints.map(point => point.period) });
      }
      if (!series.some((item) => item.name === "Inventory") && inventoryValues.length >= 2) {
        const aligned = safeTrend(inventoryValues, labels);
        series.push({ name: "Inventory", values: aligned.values, periods: aligned.labels });
      }
      return series;
    })(),
    unknowns: operatingIncome === undefined ? ["Operating income could not be established from the supplied P&L cells."] : [],
  };
}

function detailRowsFromSheet(sheet: XLSX.WorkSheet, inventory = false): Array<{ label: string; current: number; previous: number }> {
  const rows = financialSheetRows(sheet);
  if (!rows.length) return [];
  const headerIndex = findPeriodHeaderIndex(rows);
  const labels = periodLabels(rows, headerIndex);
  if (!labels.length) return [];

  const header = rows[headerIndex] || [];
  const unitCostIndex = inventory
    ? header.findIndex((cell) => /unit.?cost|cost per unit|^unit price$/i.test(normalizeText(cell)))
    : -1;
  const periodIndexes = unitCostIndex >= 0
    ? header.map((cell, index) => index > unitCostIndex && normalizeText(cell) ? index : -1).filter((index) => index >= 0)
    : [];

  const comparable = validatedExcelPeriods(rows, headerIndex, labels);
  return rows
    .filter((row) => row.length >= 2)
    .map((row) => {
      const label = normalizeText(row[0]);
      if (unitCostIndex >= 0 && periodIndexes.length >= 2) {
        const unitCost = reportedExcelCell(row, unitCostIndex) ?? NaN;
        const currentQuantity = reportedExcelCell(row, periodIndexes[periodIndexes.length - 1]) ?? NaN;
        const previousQuantity = comparable ? reportedExcelCell(row, periodIndexes[periodIndexes.length - 2]) ?? NaN : NaN;
        return {
          label,
          current: unitCost * currentQuantity,
          previous: unitCost * previousQuantity,
        };
      }

      return {
        label,
        current: reportedExcelCell(row, labels.length) ?? NaN,
        previous: comparable ? reportedExcelCell(row, labels.length - 1) ?? NaN : NaN,
      };
    })
    .filter((row) => row.label && Number.isFinite(row.current) && row.current !== 0)
    .filter((row) => !/^total|^net income|^gross profit|^operating income|^revenue|^sales|^cogs/i.test(row.label));
}

function inventoryDetailSeriesFromWorkbook(workbook: XLSX.WorkBook, primarySheetName: string): { values: number[]; periods: string[] } | null {
  const balanceSheetNames = new Set(["Balance Sheet", "Balance_Sheet", "BalanceSheet"]);
  for (const sheetName of workbook.SheetNames) {
    if (sheetName === primarySheetName || balanceSheetNames.has(sheetName) || sheetName.trim().toLowerCase() === "inventory_summary") continue;
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = sheetRows(sheet);
    if (classifyExcelSheet(sheetName, rows) !== "inventory") continue;

    const headerIndex = findPeriodHeaderIndex(rows);
    const labels = periodLabels(rows, headerIndex);
    if (!validatedExcelPeriods(rows, headerIndex, labels)) continue;
    const header = rows[headerIndex] || [];
    const unitCostIndex = header.findIndex((cell) => /unit.?cost|cost per unit|^unit price$/i.test(normalizeText(cell)));
    const periodIndexes = unitCostIndex >= 0
      ? header.map((cell, index) => index > unitCostIndex && normalizeText(cell) ? index : -1).filter((index) => index >= 0)
      : [];

    const values = labels.map((_, periodIndex) => {
      return rows
        .filter((row) => row.length >= 2)
        .filter((row) => {
          const label = normalizeText(row[0]);
          return label && !/^total|^net income|^gross profit|^operating income|^revenue|^sales|^cogs/i.test(label)
            && !/total|subtotal|ending|balance|units/i.test(label)
            && !label.includes("%");
        })
        .reduce((sum, row) => {
          if (unitCostIndex >= 0 && periodIndexes.length >= 2) {
            const periodColumn = periodIndexes[periodIndex] ?? periodIndexes[periodIndexes.length - 1];
            return sum + toNumber(row[unitCostIndex]) * toNumber(row[periodColumn]);
          }
          return sum + toNumber(row[periodIndex + 1]);
        }, 0);
    });

    if (values.some((value) => value !== 0)) return { values, periods: labels };
  }
  return null;
}

function classifyExcelSheet(sheetName: string, rows: unknown[][]): "customer" | "vendor" | "ar" | "inventory" | "expense" | "other" {
  const text = `${sheetName} ${rows.slice(0, 8).flat().map(normalizeText).join(" ")}`.toLowerCase();
  const hasCash = rows.some((row) => /cash/i.test(normalizeText(row[0])));
  const hasReceivable = rows.some((row) => /receivable|accounts receivable|a\/r/i.test(normalizeText(row[0])));
  const hasInventory = rows.some((row) => /inventory|stock/i.test(normalizeText(row[0])));
  // A balance-sheet-shaped sheet must not be treated as transactional detail.
  if (hasCash && (hasReceivable || hasInventory)) return "other";
  if (/customer|client|sales by customer|income by customer/.test(text)) return "customer";
  if (/vendor|supplier|expense by vendor|spend by vendor/.test(text)) return "vendor";
  if (/receivable|accounts receivable|a\/r|ar aging|aged receivable/.test(text)) return "ar";
  if (/inventory|stock|item valuation/.test(text)) return "inventory";
  if (/expense|operating cost|op\.? ex\.?/.test(text)) return "expense";
  return "other";
}

function detailedExcelAnalysis(workbook: XLSX.WorkBook, primarySheetName: string): {
  drivers: FinancialDriver[];
  details: DetailDriver[];
  relationships: string[];
  questions: Array<{ category: string; question: string }>;
  unknowns: string[];
} {
  const drivers: FinancialDriver[] = [];
  const details: DetailDriver[] = [];
  const relationships: string[] = [];
  const questions: Array<{ category: string; question: string }> = [];
  const questionSources = new Map<string, { sheetName: string; candidateCount: number }>();
  const unknowns: string[] = [];

  const addQuestion = (category: string, question: string, sheetName: string, candidateCount: number) => {
    const existing = questionSources.get(category);
    const existingGranular = existing && /sku|item|detail/i.test(existing.sheetName);
    const isMoreGranular = /sku|item|detail/i.test(sheetName) && !existingGranular;
    const isBetterFallback = !existing || (!existingGranular && candidateCount > existing.candidateCount);
    if (!isMoreGranular && !isBetterFallback) return;
    if (existing) {
      const index = questions.findIndex((entry) => entry.category === category);
      if (index >= 0) questions[index] = { category, question };
    } else {
      questions.push({ category, question });
    }
    questionSources.set(category, { sheetName, candidateCount });
  };

  const balanceSheetNames = new Set(["Balance Sheet", "Balance_Sheet", "BalanceSheet"]);
  for (const sheetName of workbook.SheetNames) {
    if (sheetName === primarySheetName || balanceSheetNames.has(sheetName)) continue;
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = sheetRows(sheet);
    const type = classifyExcelSheet(sheetName, rows);
    const candidates = detailRowsFromSheet(sheet, type === "inventory")
      .filter((row) => !/total|subtotal|ending|balance|units/i.test(row.label) && !row.label.includes("%"))
      .sort((a, b) => Math.abs(b.current - b.previous) - Math.abs(a.current - a.previous));
    if (!candidates.length) continue;

    if (type === "customer") {
      const increases = candidates.filter((row) => row.current > row.previous).slice(0, 5);
      const decreases = candidates.filter((row) => row.current < row.previous).slice(0, 3);
      const movement = [...increases, ...decreases].reduce((sum, row) => sum + Math.abs(row.current - row.previous), 0);
      for (const row of [...increases, ...decreases].slice(0, 6)) {
        details.push({ name: row.label, current: row.current, previous: row.previous, change: row.current - row.previous, percentChange: changePercent(row.current, row.previous), direction: row.current >= row.previous ? "up" : "down", impact: Math.abs(row.current - row.previous) });
      }
      if (increases.length || decreases.length) {
        const top3 = [...increases, ...decreases].sort((a, b) => Math.abs(b.current - b.previous) - Math.abs(a.current - a.previous)).slice(0, 3);
        drivers.push({
          id: `excel-customer-mix-${sheetName}`, category: "Revenue", title: "Customer revenue movement is concentrated",
          observation: `The largest reported customer movements are ${top3.map((row) => `${row.label} (${row.current - row.previous >= 0 ? "+" : "-"}${formatCurrency(Math.abs(row.current - row.previous))})`).join(", ")}.`,
          evidence: [...increases.slice(0, 3), ...decreases.slice(0, 2)].map((row) => `${row.label}: ${formatCurrency(row.current - row.previous)} change`),
          direction: increases.length >= decreases.length ? "up" : "mixed", severity: movement > 50000 ? "High" : "Medium",
          impact: Math.min(10, Math.max(1, Math.round(movement / 10000))), confidence: 0.86,
          managementQuestion: `Are ${top3.map((row) => `${row.label} (${row.current - row.previous >= 0 ? "+" : "-"}${formatCurrency(Math.abs(row.current - row.previous))})`).join(", ")} movements recurring, or are they tied to one-time orders or timing?`,
        });
        relationships.push("Customer-level revenue movement can be reviewed alongside total revenue to determine whether growth is broad-based or concentrated.");
        addQuestion("Revenue", `The largest customer movements are ${top3.map((row) => `${row.label} (${row.current - row.previous >= 0 ? "+" : "-"}${formatCurrency(Math.abs(row.current - row.previous))})`).join(", ")} — are they expected to continue, or are they tied to one-time orders or timing?`, sheetName, candidates.length);
      }
    }

    if (type === "expense") {
      const increases = candidates.filter((row) => row.current > row.previous).slice(0, 5);
      if (increases.length) {
        const totalIncrease = increases.reduce((sum, row) => sum + Math.max(0, row.current - row.previous), 0);
        for (const row of increases) {
          details.push({ name: row.label, current: row.current, previous: row.previous, change: row.current - row.previous, percentChange: changePercent(row.current, row.previous), direction: "up", impact: Math.abs(row.current - row.previous) });
        }
        const top3 = increases.slice(0, 3);
        drivers.push({
          id: `excel-expense-detail-${sheetName}`, category: "Operating Expense", title: "Specific expense accounts are driving the movement",
          observation: `The largest reported expense increases are ${top3.map((row) => `${row.label} (+${formatCurrency(row.current - row.previous)})`).join(", ")}.`,
          evidence: increases.slice(0, 4).map((row) => `${row.label}: +${formatCurrency(row.current - row.previous)}`),
          direction: "up", severity: totalIncrease > 50000 ? "High" : "Medium", impact: Math.min(10, Math.max(1, Math.round(totalIncrease / 10000))),
          confidence: 0.88, managementQuestion: `Are ${top3.map((row) => `${row.label} (+${formatCurrency(row.current - row.previous)})`).join(", ")} increases recurring, discretionary, or timing-related?`,
        });
        relationships.push("The largest expense-account movements should be compared with revenue growth to determine whether operating costs are scaling with the business.");
        addQuestion("Expenses", `The largest expense increases are ${top3.map((row) => `${row.label} (+${formatCurrency(row.current - row.previous)})`).join(", ")} — are they recurring, discretionary, or timing-related?`, sheetName, candidates.length);
      }
    }

    if (type === "vendor") {
      const increases = candidates.filter((row) => row.current > row.previous).slice(0, 5);
      if (increases.length) {
        const totalIncrease = increases.reduce((sum, row) => sum + Math.max(0, row.current - row.previous), 0);
        for (const row of increases) {
          details.push({ name: row.label, current: row.current, previous: row.previous, change: row.current - row.previous, percentChange: changePercent(row.current, row.previous), direction: "up", impact: Math.abs(row.current - row.previous) });
        }
        const top3 = increases.slice(0, 3);
        drivers.push({
          id: `excel-vendor-spend-${sheetName}`, category: "Operating Expense", title: "Vendor spend has identifiable concentration",
          observation: `The largest reported vendor increases are ${top3.map((row) => `${row.label} (+${formatCurrency(row.current - row.previous)})`).join(", ")}.`,
          evidence: increases.slice(0, 4).map((row) => `${row.label}: +${formatCurrency(row.current - row.previous)}`),
          direction: "up", severity: totalIncrease > 50000 ? "High" : "Medium", impact: Math.min(10, Math.max(1, Math.round(totalIncrease / 10000))),
          confidence: 0.84, managementQuestion: `What is driving ${top3.map((row) => `${row.label} (+${formatCurrency(row.current - row.previous)})`).join(", ")} vendor spend increases, and are they expected to persist?`,
        });
        relationships.push("Vendor-level spend detail can identify whether expense growth is concentrated in a small number of suppliers.");
        addQuestion("Vendors", `The largest vendor spend increases are ${top3.map((row) => `${row.label} (+${formatCurrency(row.current - row.previous)})`).join(", ")} — are they recurring, and are they expected to persist?`, sheetName, candidates.length);
      }
    }

    if (type === "ar") {
      const balances = candidates.sort((a, b) => b.current - a.current).slice(0, 5);
      const total = balances.reduce((sum, row) => sum + Math.max(0, row.current), 0);
      drivers.push({
        id: `excel-ar-detail-${sheetName}`, category: "Cash", title: "Accounts receivable detail is available",
        observation: `The largest reported receivable balances are ${balances.slice(0, 3).map((row) => `${row.label} (${formatCurrency(row.current)})`).join(", ")}.`,
        evidence: balances.slice(0, 4).map((row) => `${row.label}: ${formatCurrency(row.current)}`),
        direction: "watch", severity: "Watch", impact: Math.min(2, Math.max(1, Math.round(total / 50000))), confidence: 0.8,
        managementQuestion: "When are the largest balances expected to convert to cash, and which need collection action?",
      });
      relationships.push("Receivables detail provides a direct bridge between reported sales activity and the timing of cash collection.");
      addQuestion("Cash", `The largest receivable balances are ${balances.slice(0, 3).map((row) => `${row.label} (${formatCurrency(row.current)})`).join(", ")} — when are they expected to convert to cash, and which need collection action?`, sheetName, candidates.length);
      for (const row of balances.filter(item => Number.isFinite(item.previous))) details.push({ name: row.label, current: row.current, previous: row.previous, change: row.current - row.previous, percentChange: changePercent(row.current, row.previous), direction: row.current >= row.previous ? "up" : "down", impact: Math.abs(row.current - row.previous) });
    }

    if (type === "inventory") {
      const balances = candidates.sort((a, b) => b.current - a.current).slice(0, 5);
      if (balances.length) {
        drivers.push({
          id: `excel-inventory-detail-${sheetName}`, category: "Inventory", title: "Inventory detail is available",
          observation: `The largest reported inventory balances are ${balances.slice(0, 3).map((row) => `${row.label} (${formatCurrency(row.current)})`).join(", ")}.`,
          evidence: balances.slice(0, 4).map((row) => `${row.label}: ${formatCurrency(row.current)}`),
          direction: "watch", severity: "Watch", impact: Math.min(2, Math.max(1, Math.round(balances[0].current / 50000))), confidence: 0.8,
          managementQuestion: "Are the largest-stock items moving at the expected rate, and should purchasing slow for any of them?",
        });
        relationships.push("Inventory detail can be compared with revenue growth to identify stock that may be building faster than demand.");
        addQuestion("Inventory", `The largest inventory balances are ${balances.slice(0, 3).map((row) => `${row.label} (${formatCurrency(row.current)})`).join(", ")} — are those items moving at the expected rate, and should purchasing slow for any of them?`, sheetName, candidates.length);
        for (const row of balances.filter(item => Number.isFinite(item.previous))) details.push({ name: row.label, current: row.current, previous: row.previous, change: row.current - row.previous, percentChange: changePercent(row.current, row.previous), direction: row.current >= row.previous ? "up" : "down", impact: Math.abs(row.current - row.previous) });
      }
    }
  }

  if (!drivers.length) unknowns.push("No customer, vendor, receivables, inventory, or expense-detail sheet with usable period values was identified in the uploaded workbook.");

  return {
    drivers: drivers.sort((a, b) => b.impact - a.impact).slice(0, 8),
    details: details.sort((a, b) => b.impact - a.impact).slice(0, 12),
    relationships: relationships.slice(0, 8),
    questions: questions.slice(0, 8),
    unknowns: unknowns.slice(0, 10),
  };
}

export function analyzeWorkbook(workbook: XLSX.WorkBook): BriefingData {
  const fallbackSheetName = workbook.SheetNames[0] || "Financial Data";
  const sheet = findSheet(workbook, ["P&L", "Profit and Loss", "Income Statement", "Monthly P&L"]) || workbook.Sheets[fallbackSheetName];
  const sheetName = sheet
    ? workbook.SheetNames.find((name) => workbook.Sheets[name] === sheet) || fallbackSheetName
    : fallbackSheetName;
  if (!sheet) throw new Error("No financial worksheet was found.");
  const rows = financialSheetRows(sheet);
  if (!rows.length) throw new Error("The financial worksheet is empty.");

  const balanceSheet = findSheet(workbook, ["Balance Sheet", "Balance_Sheet", "BalanceSheet"]);
  const balanceRows = balanceSheet ? financialSheetRows(balanceSheet) : null;
  const cashPoints = (balanceRows && excelCashPoints(balanceRows)) ?? excelCashPoints(rows) ?? [];
  const base = buildBriefingFromRows(rows, sheetName, workbook, cashPoints);
  const inventorySheet = findSheet(workbook, ["Inventory_Summary"]);
  let inventoryOverride: { inventory: number; previousInventory: number; inventoryChange: number } | null = null;
  if (inventorySheet) {
    const inventoryRows = sheetRows(inventorySheet);
    const inventoryHeaderIndex = findPeriodHeaderIndex(inventoryRows);
    const inventoryLabels = periodLabels(inventoryRows, inventoryHeaderIndex);
    const inventoryRow = findDataRow(inventoryRows, [/ending inventory/i, /^inventory$/i, /total inventory/i]);
    if (inventoryRow && inventoryLabels.length >= 2) {
      const current = reportedExcelCell(inventoryRow, inventoryLabels.length) ?? NaN;
      const previous = validatedExcelPeriods(inventoryRows, inventoryHeaderIndex, inventoryLabels)
        ? reportedExcelCell(inventoryRow, inventoryLabels.length - 1) ?? NaN : NaN;
      inventoryOverride = { inventory: current, previousInventory: previous, inventoryChange: changePercent(current, previous) };
    }
  }
  let balanceInventory: { inventory: number; previousInventory: number; inventoryChange: number } | null = null;
  let periodMismatchUnknown: string | null = null;
  if (balanceRows) {
    const balanceHeaderIndex = findPeriodHeaderIndex(balanceRows);
    const balanceLabels = periodLabels(balanceRows, balanceHeaderIndex);
    const pnlHeaderIndex = findPeriodHeaderIndex(rows);
    const pnlLabels = periodLabels(rows, pnlHeaderIndex);
    if (balanceLabels.length && pnlLabels.length) {
      const balanceRange = `${balanceLabels[0]}–${balanceLabels[balanceLabels.length - 1]}`;
      const pnlRange = `${pnlLabels[0]}–${pnlLabels[pnlLabels.length - 1]}`;
      if (balanceRange !== pnlRange) {
        periodMismatchUnknown = `The balance sheet covers ${balanceRange} while the P&L covers ${pnlRange}; See the reported periods for each balance comparison.`;
      }
    }
    const balanceInventoryRow = findDataRow(balanceRows, [/^inventory$/i, /total inventory/i, /inventory asset/i]);
    if (balanceInventoryRow && balanceLabels.length >= 2) {
      const current = reportedExcelCell(balanceInventoryRow, balanceLabels.length) ?? NaN;
      const previous = validatedExcelPeriods(balanceRows, balanceHeaderIndex, balanceLabels)
        ? reportedExcelCell(balanceInventoryRow, balanceLabels.length - 1) ?? NaN : NaN;
      balanceInventory = { inventory: current, previousInventory: previous, inventoryChange: changePercent(current, previous) };
    }
  }
  const inventorySummaryRows = inventorySheet ? sheetRows(inventorySheet) : null;
  const summaryInventoryPattern = /^(?:ending inventory|inventory|total inventory)$/i;
  const balanceInventoryPattern = /^(?:inventory|total inventory|inventory asset|total inventory asset)$/i;
  const inventoryEvidence = inventorySummaryRows?.some(row => summaryInventoryPattern.test(normalizeText(row[0])))
    ? reportedExcelInventoryTrend(inventorySummaryRows, summaryInventoryPattern)
    : balanceRows
      ? reportedExcelInventoryTrend(balanceRows, balanceInventoryPattern)
      : reportedExcelInventoryTrend(rows, balanceInventoryPattern);
  const hasBalanceSheet = Boolean(balanceSheet);
  const inventoryDetailSeries = !inventoryOverride && !hasBalanceSheet
    ? inventoryDetailSeriesFromWorkbook(workbook, sheetName)
    : null;
  const inventoryDetailFallback = inventoryDetailSeries && inventoryDetailSeries.values.length >= 2
    ? {
        inventory: inventoryDetailSeries.values[inventoryDetailSeries.values.length - 1] ?? 0,
        previousInventory: inventoryDetailSeries.values[inventoryDetailSeries.values.length - 2] ?? 0,
        inventoryChange: changePercent(
          inventoryDetailSeries.values[inventoryDetailSeries.values.length - 1] ?? 0,
          inventoryDetailSeries.values[inventoryDetailSeries.values.length - 2] ?? 0,
        ),
      }
    : null;
  const dataAvailability = {
    cash: Boolean(base.cashComparison),
    inventory: Boolean(balanceInventory) || Boolean(base.hasInventoryRow) || Boolean(inventoryOverride) || Boolean(inventoryDetailFallback),
  };
  const detailed = detailedExcelAnalysis(workbook, sheetName);

  const resolvedInventory = inventoryOverride ?? balanceInventory ?? inventoryDetailFallback ?? { inventory: base.inventory, previousInventory: base.previousInventory ?? base.inventory, inventoryChange: base.inventoryChange };
  const inventoryPeriodRows = inventoryOverride && inventorySheet ? sheetRows(inventorySheet) : balanceInventory ? balanceRows : null;
  const inventoryPeriods = inventoryPeriodRows ? periodLabels(inventoryPeriodRows, findPeriodHeaderIndex(inventoryPeriodRows)) : inventoryDetailSeries?.periods;
  const pnlPeriods = base.periods.slice(-2);
  const inventoryMatchesPnl = !inventoryPeriods || (pnlPeriods.length === 2 && pnlPeriods.every((label, index) => {
    const pnlPeriod = financialPeriod(label);
    const inventoryPeriod = financialPeriod(inventoryPeriods.slice(-2)[index]);
    return pnlPeriod && inventoryPeriod && pnlPeriod.start === inventoryPeriod.start && pnlPeriod.end === inventoryPeriod.end;
  }));
  const coreDriverIds = new Set(["opex-growth", "cash-pressure", "inventory-growth", "margin-pressure"]);
  const resolvedPreviousRevenue = Number.isFinite(base.revenueChange) && base.revenueChange !== -100
    ? base.revenue / (1 + base.revenueChange / 100)
    : base.revenue;
  const resolvedCoreDrivers = buildDrivers(
    base.revenue,
    resolvedPreviousRevenue,
    base.revenueChange,
    base.marginChange,
    base.cash,
    base.previousCash ?? Number.NaN,
    base.cashChange,
    resolvedInventory.inventory,
    resolvedInventory.previousInventory,
    inventoryMatchesPnl ? resolvedInventory.inventoryChange : NaN,
    base.operatingExpense ?? 0,
    base.previousOperatingExpense ?? 0,
    changePercent(base.operatingExpense ?? NaN, base.previousOperatingExpense ?? NaN),
  );
  const preservedBaseDrivers = base.drivers.filter((driver) => !coreDriverIds.has(driver.id));
  const allDrivers = [...resolvedCoreDrivers, ...preservedBaseDrivers, ...detailed.drivers]
    .map((driver) => driver.severity === "Watch" ? { ...driver, impact: Math.min(2, driver.impact) } : driver)
    .sort((a, b) => b.impact - a.impact)
    .slice(0, 8);

  const isInformationalDetailDriver = (driver: FinancialDriver) =>
    driver.severity === "Watch" && /detail is available|detail$/i.test(driver.title);
  const sustainedAlerts = allDrivers
    .filter((driver) => !isInformationalDetailDriver(driver))
    .map((driver) => driver.observation);
  const finalAlerts = Array.from(new Set([
    ...base.alerts.filter((alert) => !/detail is available|detail/i.test(alert)),
    ...sustainedAlerts,
  ]));
  return {
    ...base,
    previousInventory: resolvedInventory.previousInventory,
    dataAvailability,
    inventory: resolvedInventory.inventory,
    inventoryChange: resolvedInventory.inventoryChange,
    inventoryTrendEvidence: inventoryEvidence,
    inventoryMatchesPnl: base.snapshotAvailability?.periodComparison === true && inventoryMatchesPnl,
    trendSeries: inventoryDetailFallback && inventoryDetailSeries
      ? [...base.trendSeries, { name: "Inventory", values: inventoryDetailSeries.values, periods: inventoryDetailSeries.periods }]
      : base.trendSeries,
    drivers: allDrivers,
    alerts: finalAlerts,
    attention: finalAlerts.length,
    recommendation: allDrivers[0]?.observation || base.recommendation,
    impact: allDrivers[0]?.impact || base.impact,
    impactReason: allDrivers[0]?.observation || base.impactReason,
    managementQuestions: detailed.questions,
    relationships: [...base.relationships, ...detailed.relationships].slice(0, 8),
    detailDrivers: detailed.details,
    unknowns: Array.from(new Set([
      ...base.unknowns,
      ...detailed.unknowns,
      ...(!dataAvailability.cash ? ["A current cash balance could not be verified from the uploaded workbook."] : []),
      ...(inventoryDetailFallback ? ["Inventory is estimated from SKU detail — no inventory summary or balance sheet was provided."] : []),
      ...(periodMismatchUnknown ? [periodMismatchUnknown] : []),
    ])).slice(0, 10),
  };
}

export function buildDeterministicExecutiveSummary(data: BriefingData): string {
  const severityRank: Record<FinancialDriver["severity"], number> = { High: 3, Medium: 2, Watch: 1 };
  const meaningfulDrivers = data.drivers
    .filter((driver) => !(driver.severity === "Watch" && /detail is available|detail$/i.test(driver.title)))
    .sort((a, b) => (severityRank[b.severity] - severityRank[a.severity]) || (b.impact - a.impact));
  if (!data.alerts.length && !meaningfulDrivers.length) return "No major exceptions were detected in the latest financial data.";
  return meaningfulDrivers.length
    ? meaningfulDrivers.slice(0, 2).map((driver) => driver.observation).join(" ")
    : data.alerts.slice(0, 2).join(" ");
}

export function scoreAIAction(action: AIAction, data: BriefingData): number {
  const severityWeight = action.priority === "High" ? 3 : action.priority === "Medium" ? 2 : 1;
  return severityWeight + data.alerts.length;
}
