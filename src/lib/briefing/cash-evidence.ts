export type CashComparison = {
  opening: { period: string; value: number } | null;
  closing: { period: string; value: number };
  currency?: string;
};

export type CashFlowLine = { label: string; value: number; sourceId?: string };
export type VerifiedCashFlow = {
  source: "QuickBooks CashFlow" | "Fictional statement";
  start: string;
  end: string;
  currency: string;
  basis: string | null;
  opening: number;
  closing: number;
  balanceSheetEndpoints?: boolean;
  movement: number;
  sections: CashFlowLine[];
  operatingDetails?: CashFlowLine[];
  financingDetails: CashFlowLine[];
};

export function formatCashEvidence(value: number, code?: string, signed = false): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code && /^[A-Z]{3}$/.test(code) ? code : "USD",
    signDisplay: signed ? "exceptZero" : "auto",
  }).format(value);
}

export function reportedAmount(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/^\((.+)\)$/, "-$1");
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) return null;
  const amount = Number(text.replace(/,/g, ""));
  return Number.isFinite(amount) ? amount : null;
}

const groups = {
  OperatingActivities: "Net cash from operations",
  InvestingActivities: "Net cash from investing",
  FinancingActivities: "Net cash from financing",
} as const;

const financingLabels = new Map([
  ["owner draw", "Owner draws"], ["owner draws", "Owner draws"],
  ["owner distribution", "Owner distributions"], ["owner distributions", "Owner distributions"],
  ["shareholder distributions", "Shareholder distributions"],
  ["loan principal repayment", "Loan principal repayments"],
  ["loan principal repayments", "Loan principal repayments"],
  ["principal repayments", "Loan principal repayments"],
  ["owner contributions", "Owner contributions"],
  ["loan proceeds", "Loan proceeds"],
]);

type ReportCell = { value?: string; id?: string };
type ReportRow = {
  group?: string;
  type?: string;
  ColData?: ReportCell[];
  Summary?: { ColData?: ReportCell[] };
  Rows?: { Row?: ReportRow[] };
};

function reportLine(row: ReportRow, index: number): CashFlowLine | null {
  const cells = row.Summary?.ColData ?? row.ColData;
  const rawLabel = cells?.[0]?.value;
  const label = typeof rawLabel === "string" ? rawLabel.trim() : "";
  const value = reportedAmount(cells?.[index]?.value);
  if (!label || value === null) return null;
  const sourceId = cells?.[0]?.id;
  return { label, value, ...(typeof sourceId === "string" && sourceId ? { sourceId } : {}) };
}

function currencyPrecision(code: string): number | null {
  if (!/^[A-Z]{3}$/.test(code) || !Intl.supportedValuesOf("currency").includes(code)) return null;
  return new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? null;
}

export function reportDateColumn(report: any, end: string, start?: string): number | null {
  const columns = report?.Columns?.Column;
  if (!Array.isArray(columns)) return null;
  const matches = columns.flatMap((column, index) => {
    const title = column?.ColTitle;
    if (index === 0 || (column?.ColType && column.ColType !== "Money") ||
        (title != null && (typeof title !== "string" || /^total$/i.test(title.trim())))) return [];
    const metadata = Array.isArray(column?.MetaData) ? column.MetaData : [];
    const starts = metadata.filter((entry: any) => entry?.Name === "StartDate");
    const ends = metadata.filter((entry: any) => entry?.Name === "EndDate");
    return ends.length === 1 && ends[0].Value === end &&
      (start === undefined || (starts.length === 1 && starts[0].Value === start)) ? [index] : [];
  });
  return matches.length === 1 ? matches[0] : null;
}

export function reconcileQuickBooksCashFlow(
  report: any,
  context: { start: string; end: string; currency: string; basis: string; opening: number; closing: number },
): VerifiedCashFlow | null {
  const { start, end, currency, basis } = context;
  const header = report?.Header;
  const options = Array.isArray(header?.Option) ? header.Option : [];
  if (options.some((option: any) => option?.Name === "NoReportData" && option.Value === "true")) return null;
  // CashFlow can omit ReportBasis. Accept the cash movements alongside
  // matching accrual statements only, and leave the source basis unspecified.
  if (header?.ReportName !== "CashFlow" || header.Currency !== currency ||
      !["Accrual", "Cash"].includes(basis) ||
      (header.ReportBasis === undefined ? basis !== "Accrual" : header.ReportBasis !== basis) ||
      !(header.StartPeriod <= start && header.EndPeriod >= end)) return null;
  const precision = currencyPrecision(currency);
  if (precision === null) return null;
  const minorUnits = (amount: number) => Math.sign(amount) * Math.round(Math.abs(amount) * 10 ** precision);
  const index = reportDateColumn(report, end, start);
  if (index === null) return null;
  const rows: ReportRow[] = report?.Rows?.Row;
  if (!Array.isArray(rows)) return null;
  const groupsByName = new Map<string, ReportRow>();
  const supportedGroups = new Set([...Object.keys(groups), "CashBegin", "CashEnd", "CashIncrease", "NetCashIncrease"]);
  for (const row of rows) {
    if (!row?.group || !supportedGroups.has(row.group) || groupsByName.has(row.group)) return null;
    groupsByName.set(row.group, row);
  }
  const endpoint = (group: string, balanceSheetValue: number) => {
    const row = groupsByName.get(group);
    return row ? reportLine(row, index)?.value ?? null : balanceSheetValue;
  };
  const opening = endpoint("CashBegin", context.opening);
  const closing = endpoint("CashEnd", context.closing);
  if (groupsByName.has("CashIncrease") && groupsByName.has("NetCashIncrease")) return null;
  const movementRow = groupsByName.get("CashIncrease") ?? groupsByName.get("NetCashIncrease");
  const movement = movementRow && reportLine(movementRow, index);
  if (opening === null || closing === null || !movement) return null;
  const sections: CashFlowLine[] = [];
  for (const [group, label] of Object.entries(groups)) {
    const row = groupsByName.get(group);
    if (!row) continue;
    const section = reportLine(row, index);
    if (!section) return null;
    // Intuit's older CashFlow example places an adjustments subtotal in the
    // operating section Summary. Only label a subtotal as net cash when the
    // source explicitly describes it that way.
    const activity = group.replace("Activities", "").toLowerCase();
    const netCashLabel = new RegExp(`^net cash (?:provided by|used in|from)(?: used in)? ${activity} activities$`);
    if (!netCashLabel.test(section.label.toLowerCase().replace(/[()]/g, "").replace(/\s+/g, " "))) return null;
    sections.push({ ...section, label });
  }
  const total = (lines: CashFlowLine[]) => lines.reduce((sum, line) => sum + minorUnits(line.value), 0);
  if (!sections.length || ![opening, closing, movement.value, context.opening, context.closing, ...sections.map(line => line.value)]
        .every(value => Number.isSafeInteger(minorUnits(value))) ||
      total(sections) !== minorUnits(movement.value) ||
      minorUnits(opening) + minorUnits(movement.value) !== minorUnits(closing) ||
      minorUnits(opening) !== minorUnits(context.opening) ||
      minorUnits(closing) !== minorUnits(context.closing)) return null;

  const operations = groupsByName.get("OperatingActivities");
  const operatingRows = operations?.Rows?.Row ?? [];
  const operatingSubtotal = sections.find(line => line.label === groups.OperatingActivities);
  const operatingLines = operatingRows.map(row => reportLine(row, index));
  const netIncomeLines = operatingLines.filter(line => /^net income$/i.test(line?.label ?? ""));
  const adjustmentLines = operatingLines.filter(line =>
    /^(?:total )?(?:adjustments(?: to reconcile net income to net cash (?:provided by|from) (?:operating activities|operations))?):?$/i.test(line?.label ?? ""));
  const operatingDetails = [...netIncomeLines, ...adjustmentLines].filter((line): line is CashFlowLine => line !== null);
  const reconciledOperatingDetails = operatingSubtotal && netIncomeLines.length === 1 &&
    adjustmentLines.length <= 1 && operatingDetails.length === operatingLines.length &&
    operatingDetails.every(line => Number.isSafeInteger(minorUnits(line.value))) &&
    total(operatingDetails) === minorUnits(operatingSubtotal.value)
    ? operatingDetails.map((line, index) => ({ ...line, label: index === 0 ? "Net income" : "Operating adjustments" }))
    : null;

  const financing = groupsByName.get("FinancingActivities");
  const financingSubtotal = financing && reportLine(financing, index);
  const detailRows = financing?.Rows?.Row;
  // Direct detail lines only. If the source nests or aggregates its lines, keep
  // the reconciled section total and leave the financing breakdown unavailable.
  let financingDetails: CashFlowLine[] = [];
  if (financingSubtotal && Array.isArray(detailRows) && detailRows.every(row => row?.type === "Data" && !row.Rows && !row.Summary)) {
    const details = detailRows.map(row => reportLine(row, index));
    const sourceKeys = details.map(line => line?.sourceId ? `id:${line.sourceId}` : `label:${line?.label.toLowerCase()}`);
    if (details.every((line): line is CashFlowLine => line !== null) &&
        new Set(sourceKeys).size === sourceKeys.length &&
        total(details) === minorUnits(financingSubtotal.value)) {
      financingDetails = details.flatMap(line => {
        const label = financingLabels.get(line.label.toLowerCase());
        const inflow = label === "Loan proceeds" || label === "Owner contributions";
        const directionMatches = inflow ? line.value > 0 : line.value < 0;
        return label && directionMatches ? [{ ...line, label }] : [];
      });
    }
  }
  return { source: "QuickBooks CashFlow", start, end, currency, basis: header.ReportBasis ?? null,
    opening, closing, balanceSheetEndpoints: !groupsByName.has("CashBegin") || !groupsByName.has("CashEnd"),
    movement: movement.value, sections, financingDetails,
    ...(reconciledOperatingDetails ? { operatingDetails: reconciledOperatingDetails } : {}) };
}
