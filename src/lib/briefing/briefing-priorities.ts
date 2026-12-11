import type { FinancialDriver } from "./engine";

const guidance: Record<FinancialDriver["category"], { reason: string; action: string }> = {
  Revenue: {
    reason: "A change in sales can affect how much the business has available to cover fixed costs.",
    action: "Review sales by customer or product to identify where changes in volume, pricing, or mix came from.",
  },
  Margin: {
    reason: "A smaller share of each sales dollar is available to cover overhead.",
    action: "Compare selling prices and direct costs for the highest-volume products with the comparison period.",
  },
  Cash: {
    reason: "Less cash on hand leaves less room to cover upcoming payments.",
    action: "Compare upcoming payments with available cash and expected collections.",
  },
  Inventory: {
    reason: "Slow-moving stock can leave less cash available to run the business.",
    action: "Review stock aging and open purchase orders before committing to the next inventory order.",
  },
  "Operating Expense": {
    reason: "Higher recurring costs leave less room for profit at the same sales level.",
    action: "Review the largest expense increases and separate recurring commitments from one-time costs.",
  },
  "Unusual Spend": {
    reason: "An unusual amount can affect how reliably this period represents normal operations.",
    action: "Check the underlying entries and supporting documents before treating the amount as recurring.",
  },
  MRO: {
    reason: "A recurring mismatch can change the outlook for the next period.",
    action: "Compare the latest month with the previous periods and confirm whether the pattern is still developing.",
  },
};

export function briefingGuidance(driver: FinancialDriver) {
  if (driver.id === "pnl-reconciliation") return {
    reason: "The difference affects how much confidence to place in this period’s earnings.",
    action: "Resolve the P&L variance with your bookkeeper before making decisions based on reported earnings.",
  };
  if (driver.id === "margin-baseline" || driver.id === "account-classification-review") return {
    reason: "The classification of direct costs affects the margin comparison.",
    action: "Verify that direct costs are recorded consistently in both periods before acting on the margin change.",
  };
  if (driver.id === "cash-decline" || /receivables|^excel-ar-detail/.test(driver.id)) return {
    reason: "Collection timing affects how much cash is available for upcoming payments.",
    action: "Review the receivables aging report and follow up on the oldest collectible invoices.",
  };
  return guidance[driver.category];
}
