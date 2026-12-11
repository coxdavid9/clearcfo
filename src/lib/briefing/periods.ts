const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function financialPeriod(cell: unknown) {
  const text = cell instanceof Date && Number.isFinite(cell.getTime())
    ? cell.toISOString().slice(0, 7) : String(cell ?? "").trim();
  const iso = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(text);
  const quarter = /^q([1-4])[ -]?(\d{2}|\d{4})$/i.exec(text);
  const numeric = /^(0?[1-9]|1[0-2])\/(\d{2}|\d{4})$/.exec(text);
  const named = /^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[ -]?(\d{2}|\d{4})$/i.exec(text);
  const year = iso?.[1] ?? quarter?.[2] ?? numeric?.[2] ?? named?.[2];
  if (!year) return null;
  const month = iso ? Number(iso[2]) : quarter ? Number(quarter[1]) * 3 : numeric ? Number(numeric[1]) :
    months.indexOf(named![1].slice(0, 3).toLowerCase()) + 1;
  const fullYear = year.length === 2 ? "20" + year : year;
  const end = Number(fullYear) * 12 + month;
  const duration = quarter ? 3 : 1;
  return { start: end - duration + 1, end, duration, endMonth: `${fullYear}-${String(month).padStart(2, "0")}` };
}

export function comparableFinancialPeriods(cells: unknown[]): boolean {
  if (cells.length < 2) return false;
  let previous: ReturnType<typeof financialPeriod> = null;
  for (const cell of cells) {
    const period = financialPeriod(cell);
    if (!period || (previous && (period.duration !== previous.duration || period.start <= previous.end))) return false;
    previous = period;
  }
  return true;
}
