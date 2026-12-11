export type CashComparison = {
  opening: { period: string; value: number } | null;
  closing: { period: string; value: number };
  currency?: string;
};

export type CashFlowLine = { label: string; value: number; sourceId?: string };
export type VerifiedCashFlow = {
  source: "QuickBooks CashFlow";
  start: string;
  end: string;
  currency: string;
  basis: string;
  opening: number;
  closing: number;
  movement: number;
  sections: CashFlowLine[];
  financingDetails: CashFlowLine[];
};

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
  if (header?.ReportName !== "CashFlow" || header.Currency !== currency ||
      !["Accrual", "Cash"].includes(basis) || header.ReportBasis !== basis ||
      !(header.StartPeriod <= start && header.EndPeriod >= end)) return null;
  const precision = currencyPrecision(currency);
  if (precision === null) return null;
  const minorUnits = (amount: number) => Math.sign(amount) * Math.round(Math.abs(amount) * 10 ** precision);
  const index = reportDateColumn(report, end, start);
  if (index === null) return null;
  const rows: ReportRow[] = report?.Rows?.Row;
  if (!Array.isArray(rows)) return null;
  const pick = (...groups: string[]) => {
    const matching = rows.filter(row => row?.group && groups.includes(row.group));
    return matching.length === 1 ? reportLine(matching[0], index) : null;
  };
  const opening = pick("CashBegin");
  const closing = pick("CashEnd");
  const movement = pick("NetCashIncrease", "CashIncrease");
  if (!opening || !closing || !movement) return null;
  const sections: CashFlowLine[] = [];
  for (const [group, label] of Object.entries(groups)) {
    const section = pick(group);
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
  if (![opening.value, closing.value, movement.value, context.opening, context.closing, ...sections.map(line => line.value)]
        .every(value => Number.isSafeInteger(minorUnits(value))) ||
      total(sections) !== minorUnits(movement.value) ||
      minorUnits(opening.value) + minorUnits(movement.value) !== minorUnits(closing.value) ||
      minorUnits(opening.value) !== minorUnits(context.opening) ||
      minorUnits(closing.value) !== minorUnits(context.closing)) return null;

  const financing = rows.find(row => row?.group === "FinancingActivities");
  const detailRows = financing?.Rows?.Row;
  // Direct detail lines only. If the source nests or aggregates its lines, keep
  // the reconciled section total and leave the financing breakdown unavailable.
  let financingDetails: CashFlowLine[] = [];
  if (Array.isArray(detailRows) && detailRows.every(row => row?.type === "Data" && !row.Rows && !row.Summary)) {
    const details = detailRows.map(row => reportLine(row, index));
    if (details.every((line): line is CashFlowLine => line !== null) &&
        total(details) === minorUnits(sections[2].value)) {
      financingDetails = details.flatMap(line => {
        const label = financingLabels.get(line.label.toLowerCase());
        return label ? [{ ...line, label }] : [];
      });
    }
  }
  return { source: "QuickBooks CashFlow", start, end, currency, basis,
    opening: opening.value, closing: closing.value, movement: movement.value, sections, financingDetails };
}
