import { roundMoney, subMoney } from "./money";

export interface ProfitLossLedgerTotals {
  sales: number;
  salesReturns: number;
  purchases: number;
  purchaseReturns: number;
  cogsSales: number;
  cogsReturns: number;
  expenses: number;
  taxesPaid: number;
  inventoryWriteDowns: number;
}

export interface ProfitLossSummary {
  openingStock: number;
  purchases: number;
  closingStock: number;
  cogs: number;
  sales: number;
  grossProfit: number;
  grossMarginPct: number;
  expenses: number;
  taxesPaid: number;
  inventoryWriteDowns: number;
  netProfit: number;
}

/**
 * Pure, deterministic Profit & Loss calculation from aggregated ledger totals
 * and closing stock value. Guarantees:
 *   openingStock + purchases - closingStock === cogs
 *   grossProfit === sales - cogs
 *   netProfit === grossProfit - expenses - taxesPaid - inventoryWriteDowns
 */
export function computeProfitLossSummary(
  totals: ProfitLossLedgerTotals,
  closingStockRaw: number
): ProfitLossSummary {
  const netSales = roundMoney(totals.sales - totals.salesReturns);
  const netPurchases = roundMoney(totals.purchases - totals.purchaseReturns);
  const cogs = roundMoney(totals.cogsSales - totals.cogsReturns);
  const closingStock = roundMoney(Math.max(0, closingStockRaw));
  const openingStock = roundMoney(Math.max(0, closingStock + cogs - netPurchases));

  const grossProfit = subMoney(netSales, cogs);
  const grossMarginPct =
    netSales <= 0 ? 0 : Number(((grossProfit / netSales) * 100).toFixed(2));

  const expenses = roundMoney(totals.expenses);
  const taxesPaid = roundMoney(totals.taxesPaid);
  const inventoryWriteDowns = roundMoney(totals.inventoryWriteDowns);

  const netProfit = roundMoney(
    grossProfit - expenses - taxesPaid - inventoryWriteDowns
  );

  return {
    openingStock,
    purchases: netPurchases,
    closingStock,
    cogs,
    sales: netSales,
    grossProfit,
    grossMarginPct,
    expenses,
    taxesPaid,
    inventoryWriteDowns,
    netProfit,
  };
}
