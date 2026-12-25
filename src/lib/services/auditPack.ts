import connect from "@/src/dbConfig/dbConnection";
import { CompanyProfile } from "@/src/models/CompanyProfileModel";
import { Document } from "@/src/models/DocumentModel";
import { Gstr2bSnapshot } from "@/src/models/Gstr2bSnapshotModel";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import License from "@/src/models/LicensesModel";
import Loan from "@/src/models/LoanModel";
import { Party } from "@/src/models/PartyModel";
import { Payment } from "@/src/models/PaymentModel";
import { Products } from "@/src/models/ProductModel";
import { StockLayer } from "@/src/models/StockLayerModel";
import { buildHalfOpenDateRange } from "@/src/utils/dates";
import { addMoney, roundMoney } from "@/src/utils/money";
import type { ProfitLossLedgerTotals } from "@/src/utils/profitLoss";
import type {
  AuditCompanyInfo,
  AuditDocumentRow,
  AuditGstr2bSnapshotRow,
  AuditLedgerRow,
  AuditLicenseRow,
  AuditLoanRow,
  AuditPackInput,
  AuditPartyRow,
  AuditPaymentRow,
  AuditStockLayerRow,
} from "@/src/utils/auditPack";

export const AUDIT_QUERY_LIMIT = 10_000;

function listYearMonthsInRange(fromDate: string, toDate: string): string[] {
  const fromMatch = /^(\d{4})-(\d{2})/.exec(fromDate);
  const toMatch = /^(\d{4})-(\d{2})/.exec(toDate);
  if (!fromMatch || !toMatch) return [];

  let year = Number(fromMatch[1]);
  let month = Number(fromMatch[2]);
  const endYear = Number(toMatch[1]);
  const endMonth = Number(toMatch[2]);

  const periods: string[] = [];
  let guard = 0;
  while ((year < endYear || (year === endYear && month <= endMonth)) && guard < 120) {
    periods.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    guard += 1;
  }
  return periods;
}

export { validateAuditDateRange } from "@/src/utils/auditPack";

export async function loadAuditPackData(
  email: string,
  fromDate: string,
  toDate: string
): Promise<AuditPackInput> {
  const { startInclusive, endExclusive } = buildHalfOpenDateRange(fromDate, toDate);
  const periods = listYearMonthsInRange(fromDate, toDate);

  await connect();

  const [
    companyRaw,
    purchaseDocsRaw,
    salesDocsRaw,
    paymentsRaw,
    ledgerEntriesRaw,
    postPeriodCogsRows,
    stockLayersRaw,
    productsRaw,
    partiesRaw,
    loansRaw,
    licensesRaw,
    gstr2bRaw,
  ] = await Promise.all([
    CompanyProfile.findOne({ email }).lean(),
    Document.find({
      email,
      type: "Bill",
      sourceVoucher: "Purchase",
      date: { $gte: startInclusive, $lt: endExclusive },
    })
      .sort({ date: 1, createdAt: 1 })
      .limit(AUDIT_QUERY_LIMIT + 1)
      .lean(),
    Document.find({
      email,
      type: "Invoice",
      sourceVoucher: "Sale",
      date: { $gte: startInclusive, $lt: endExclusive },
    })
      .sort({ date: 1, createdAt: 1 })
      .limit(AUDIT_QUERY_LIMIT + 1)
      .lean(),
    Payment.find({
      email,
      date: { $gte: startInclusive, $lt: endExclusive },
    })
      .sort({ date: 1, createdAt: 1 })
      .limit(AUDIT_QUERY_LIMIT + 1)
      .lean(),
    LedgerEntry.find({
      email,
      date: { $gte: startInclusive, $lt: endExclusive },
    })
      .sort({ date: 1, createdAt: 1 })
      .limit(AUDIT_QUERY_LIMIT + 1)
      .lean(),
    LedgerEntry.aggregate([
      {
        $match: {
          email,
          voucherType: { $in: ["Sale", "SaleReturn"] },
          date: { $gte: endExclusive },
        },
      },
      {
        $group: {
          _id: { voucherType: "$voucherType", isReversal: "$isReversal" },
          costAmount: { $sum: { $ifNull: ["$costAmount", 0] } },
        },
      },
    ]),
    StockLayer.find({
      email,
      date: { $lt: endExclusive },
      qtyRemaining: { $gt: 0 },
    })
      .sort({ productName: 1, date: 1 })
      .limit(AUDIT_QUERY_LIMIT + 1)
      .lean(),
    Products.find({ email }, { name: 1, unit: 1, hsnCode: 1 }).lean(),
    Party.find({ email }).sort({ name: 1 }).lean(),
    Loan.find({ email }).sort({ loanStartDate: -1 }).lean(),
    License.find({ email }).sort({ expiryDate: 1 }).lean(),
    periods.length > 0
      ? Gstr2bSnapshot.find({ email, period: { $in: periods } }).sort({ period: 1 }).lean()
      : Promise.resolve([]),
  ]);

  const truncated = {
    purchases: purchaseDocsRaw.length > AUDIT_QUERY_LIMIT,
    sales: salesDocsRaw.length > AUDIT_QUERY_LIMIT,
    payments: paymentsRaw.length > AUDIT_QUERY_LIMIT,
    ledger: ledgerEntriesRaw.length > AUDIT_QUERY_LIMIT,
    stockLayers: stockLayersRaw.length > AUDIT_QUERY_LIMIT,
  };

  const purchaseDocs = purchaseDocsRaw.slice(0, AUDIT_QUERY_LIMIT) as unknown as AuditDocumentRow[];
  const salesDocs = salesDocsRaw.slice(0, AUDIT_QUERY_LIMIT) as unknown as AuditDocumentRow[];
  const payments = paymentsRaw.slice(0, AUDIT_QUERY_LIMIT) as unknown as AuditPaymentRow[];
  const ledgerEntries = ledgerEntriesRaw.slice(0, AUDIT_QUERY_LIMIT) as unknown as AuditLedgerRow[];
  const stockLayersTrimmed = stockLayersRaw.slice(0, AUDIT_QUERY_LIMIT) as unknown as AuditStockLayerRow[];

  const hsnByProduct = new Map<string, string>();
  for (const prod of productsRaw as Array<{ name?: string; unit?: string; hsnCode?: string }>) {
    if (prod.name && prod.hsnCode) {
      hsnByProduct.set(`${prod.name.toLowerCase()}|${(prod.unit || "").toLowerCase()}`, prod.hsnCode);
    }
  }

  let postPeriodNetCogs = 0;
  for (const row of postPeriodCogsRows) {
    const { voucherType, isReversal } = row._id as {
      voucherType: string;
      isReversal: boolean;
    };
    const cost = Number(row.costAmount || 0);
    if (voucherType === "Sale") {
      postPeriodNetCogs = addMoney(postPeriodNetCogs, cost);
    } else if (voucherType === "SaleReturn") {
      postPeriodNetCogs = addMoney(postPeriodNetCogs, isReversal ? cost : -cost);
    }
  }

  let closingLayerCurrentValue = 0;
  const stockLayers: AuditStockLayerRow[] = stockLayersTrimmed.map((l) => {
    const qty = Number(l.qtyRemaining || 0);
    const rate = Number(l.rate || 0);
    closingLayerCurrentValue = addMoney(closingLayerCurrentValue, roundMoney(qty * rate));
    return {
      productName: l.productName,
      unit: l.unit,
      qtyIn: l.qtyIn,
      qtyRemaining: qty,
      rate,
      date: l.date,
      hsnCode: hsnByProduct.get(`${l.productName.toLowerCase()}|${(l.unit || "").toLowerCase()}`) || "",
    };
  });
  const closingStockValue = roundMoney(Math.max(0, closingLayerCurrentValue + postPeriodNetCogs));

  // Match /api/financial-report sign conventions exactly:
  // Reversal rows for Sale/Purchase/Expense/TaxPayment/StockWriteOff already carry signed values in LedgerEntry.
  const profitLossTotals: ProfitLossLedgerTotals = {
    sales: 0,
    salesReturns: 0,
    purchases: 0,
    purchaseReturns: 0,
    cogsSales: 0,
    cogsReturns: 0,
    expenses: 0,
    taxesPaid: 0,
    inventoryWriteDowns: 0,
  };

  for (const e of ledgerEntries) {
    const amt = Number(e.amount || 0);
    const cost = Number(e.costAmount || 0);
    const isRev = Boolean(e.isReversal);

    switch (e.voucherType) {
      case "Sale":
        profitLossTotals.sales = addMoney(profitLossTotals.sales, amt);
        profitLossTotals.cogsSales = addMoney(profitLossTotals.cogsSales, cost);
        break;
      case "SaleReturn":
        profitLossTotals.salesReturns = addMoney(profitLossTotals.salesReturns, isRev ? -amt : amt);
        profitLossTotals.cogsReturns = addMoney(profitLossTotals.cogsReturns, isRev ? -cost : cost);
        break;
      case "Purchase":
        profitLossTotals.purchases = addMoney(profitLossTotals.purchases, amt);
        break;
      case "PurchaseReturn":
        profitLossTotals.purchaseReturns = addMoney(profitLossTotals.purchaseReturns, isRev ? -amt : amt);
        break;
      case "Expense":
        profitLossTotals.expenses = addMoney(profitLossTotals.expenses, amt);
        break;
      case "TaxPayment":
        profitLossTotals.taxesPaid = addMoney(profitLossTotals.taxesPaid, amt);
        break;
      case "StockWriteOff":
        profitLossTotals.inventoryWriteDowns = addMoney(profitLossTotals.inventoryWriteDowns, amt);
        break;
      default:
        break;
    }
  }

  return {
    email,
    fromDate,
    toDate,
    generatedAt: new Date(),
    company: (companyRaw || null) as unknown as AuditCompanyInfo | null,
    purchaseDocs,
    salesDocs,
    payments,
    ledgerEntries,
    stockLayers,
    closingStockValue: roundMoney(closingStockValue),
    profitLossTotals,
    parties: partiesRaw as unknown as AuditPartyRow[],
    loans: loansRaw as unknown as AuditLoanRow[],
    licenses: licensesRaw as unknown as AuditLicenseRow[],
    gstr2bSnapshots: gstr2bRaw as unknown as AuditGstr2bSnapshotRow[],
    truncated,
    queryLimit: AUDIT_QUERY_LIMIT,
  };
}
