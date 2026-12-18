# Fictional financial examples

## Oak Street Supply · public demo

The public demo uses `src/lib/briefing/public-demo-data.ts` independently of the Summit workbooks. The following fictional September 2026 transactions extend the existing August and September balances in USD.

All four headline trends cover April–September 2026. The six fictional income statements use the existing revenue and gross-margin figures and illustrative operating expenses and interest; no other income, taxes or noncash adjustments are assumed. Net profit is derived from revenue less COGS, operating expenses and interest.

| Period | Revenue | COGS | Operating expenses | Interest | Net profit |
| --- | ---: | ---: | ---: | ---: | ---: |
| Apr 2026 | $105,000 | $67,200 | $20,500 | $600 | $16,700 |
| May 2026 | $110,000 | $70,400 | $21,500 | $600 | $17,500 |
| Jun 2026 | $112,000 | $72,800 | $22,000 | $600 | $16,600 |
| Jul 2026 | $116,000 | $75,400 | $22,500 | $600 | $17,500 |
| Aug 2026 | $120,000 | $78,000 | $23,000 | $600 | $18,400 |
| Sep 2026 | $132,000 | $92,400 | $25,000 | $600 | $14,000 |

August and September profit and the September cash-flow statement are unchanged. Earlier cash balances are existing illustrative trend points, not reconstructed cash flows.

- Inventory rose from $80,000 to $112,000 and receivables rose from $46,000 to $61,000. Trade payables rose from $35,000 to $62,000. All three changes arose from ordinary trading. Operating cash was $14,000 − $32,000 − $15,000 + $27,000 = −$6,000.
- A $3,000 equipment purchase paid in cash at month-end accounts for investing. A $5,000 owner withdrawal and $2,000 loan principal payment account for financing. Interest is already in earnings.
- Opening cash of $58,000 less $6,000, $3,000 and $7,000 leaves $42,000. No missing balance is classified by inference.

## Summit Outdoor Equipment · Excel uploads

The 19-month demo retains the income statements, January 2025 closing cash and original working capital, borrowing and equipment purchase assumptions rounded to cents. January opens with $409,661.42 cash, unchanged working capital and $79,903.79 net equipment (the opening balance required by the accounting equation). Net equipment increases with purchases and falls with depreciation. Accrued expense changes enter operations. All subsequent cash balances roll forward from those movements. July 2026 ends at $694,290.87. The sample transactions are illustrative and do not form a full ledger.

The separate 12-month test workbook uses a transposed income statement and supplies only balance comparisons. Neither Excel layout authorizes the application to infer cash flows. The regression suite retains the original inconsistent February cash movement as a negative example.

## Harbor Trade Co. · homepage preview

The homepage has a separate fictional October 2026 example in
`src/lib/briefing/homepage-preview.ts`. September revenue of $80,000 less
$46,400 COGS, $22,200 operating expenses and $600 interest yields $10,800
net profit and a 42% gross margin. October revenue of $84,000 less $50,400
COGS, $23,400 expenses and $600 interest yields $9,600 profit and 40% margin.

Inventory rises $9,000, receivables rise $6,000 and trade payables rise $2,400.
Assume these are ordinary trading movements with no noncash adjustments.
Operating cash is $9,600 − $9,000 − $6,000 + $2,400 = −$3,000.
A $1,500 cash equipment purchase and $2,500 owner draw bring the change to
−$7,000. Opening cash of $38,000 therefore closes at $31,000.
The homepage uses the shared cash-waterfall renderer. The full Oak Street
sample remains an independent example.
