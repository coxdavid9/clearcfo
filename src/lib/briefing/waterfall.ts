import type { VerifiedCashFlow } from "./cash-evidence";

export function buildWaterfall(flow: VerifiedCashFlow) {
  const precision = new Intl.NumberFormat("en-US", { style: "currency", currency: flow.currency })
    .resolvedOptions().maximumFractionDigits ?? 2;
  const scale = 10 ** precision;
  const units = (value: number) => Math.sign(value) * Math.round(Math.abs(value) * scale);

  const movements = flow.sections.flatMap(section => {
    if (section.label === "Net cash from operations" && flow.operatingDetails?.length) {
      return flow.operatingDetails;
    }
    if (section.label !== "Net cash from financing" || !flow.financingDetails.length) return [section];

    const details = new Map<string, number>();
    for (const line of flow.financingDetails) {
      details.set(line.label, (details.get(line.label) ?? 0) + units(line.value));
    }
    const remainder = units(section.value) - [...details.values()].reduce((sum, value) => sum + value, 0);
    if (remainder !== 0) details.set("Other net financing cash", remainder);
    return [...details].map(([label, amount]) => ({ label, value: amount / scale }));
  });

  const opening = units(flow.opening);
  const closing = units(flow.closing);
  let balance = opening;
  const steps = movements.map(line => {
    const start = balance;
    const movement = units(line.value);
    balance += movement;
    return { label: line.label, value: movement / scale, start, end: balance, total: false };
  });
  if (balance !== closing || closing - opening !== units(flow.movement) ||
      ![opening, closing, ...steps.map(step => step.end)].every(Number.isSafeInteger)) return null;

  return [
    { label: "Opening cash", value: opening / scale, start: 0, end: opening, total: true },
    ...steps,
    { label: "Closing cash", value: closing / scale, start: 0, end: closing, total: true },
  ];
}
