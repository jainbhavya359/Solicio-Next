import { createHash } from "crypto";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  buildAuditPackArtifacts,
  createAuditPackZip,
  escapeHtml,
  getDefaultIndianFyRange,
  validateAuditDateRange,
  type AuditPackInput,
} from "@/src/utils/auditPack";

function makeSampleInput(overrides: Partial<AuditPackInput> = {}): AuditPackInput {
  return {
    email: "owner@example.com",
    fromDate: "2026-04-01",
    toDate: "2026-12-25",
    generatedAt: new Date("2026-12-25T10:00:00.000Z"),
    company: {
      name: "Solicio Traders",
      legalName: "Solicio Traders <Pvt> Ltd",
      gstRegistered: true,
      gstin: "09AAACH7409R1ZZ",
      state: "Uttar Pradesh",
      stateCode: "09",
      city: "Noida",
      pincode: "201301",
    },
    purchaseDocs: [
      {
        voucherNo: "PUR-2026-001",
        date: "2026-05-10T00:00:00.000Z",
        type: "Bill",
        supplyType: "B2B",
        supplierInvoiceNo: "",
        placeOfSupply: "09",
        party: { name: "=SUM(A1)", taxId: "BADGSTIN" },
        items: [{ name: "Widget", hsnCode: "", quantity: 10, rate: 1000, taxableAmount: 10000, gstRate: 18, cgstAmount: 900, sgstAmount: 900 }],
        subtotal: 10000,
        tax: 1800,
        taxBreakup: { type: "INTRA", cgst: { amount: 900 }, sgst: { amount: 900 } },
        total: 11800,
      },
    ],
    salesDocs: [
      {
        voucherNo: "SAL-2026-001",
        date: "2026-05-15T00:00:00.000Z",
        type: "Invoice",
        supplyType: "B2B",
        placeOfSupply: "27",
        party: { name: "Acme Corp", taxId: "27AABCU9603R1ZN" },
        items: [{ name: "Widget", hsnCode: "8528", quantity: 5, rate: 1500, taxableAmount: 7500, gstRate: 18, igstAmount: 1350 }],
        subtotal: 7500,
        tax: 1350,
        taxBreakup: { type: "INTER", igst: { amount: 1350 } },
        total: 8850,
        eInvoice: { requested: true, status: "GENERATED", irn: "a".repeat(64) },
        eWayBill: { ewbNo: "123456789012", status: "GENERATED" },
      },
    ],
    payments: [
      {
        date: "2026-05-16T00:00:00.000Z",
        voucherNo: "REC-001",
        partyName: "Acme Corp",
        type: "RECEIVE",
        amount: 8850,
        notes: "@formula",
      },
    ],
    ledgerEntries: [
      {
        date: "2026-05-15T00:00:00.000Z",
        voucherType: "Sale",
        voucherNo: "SAL-2026-001",
        partyName: "Acme Corp",
        itemName: "Widget",
        unit: "PCS",
        creditQty: 5,
        rate: 1500,
        amount: 7500,
        costAmount: 5000,
        isReversal: false,
      },
      {
        date: "2026-05-16T00:00:00.000Z",
        voucherType: "Sale",
        voucherNo: "REV-SAL-001",
        partyName: "Acme Corp",
        itemName: "Widget",
        unit: "PCS",
        debitQty: 1,
        rate: 1500,
        amount: -1500,
        costAmount: -1000,
        isReversal: true,
        reversedEntryId: "orig-id-1",
      },
    ],
    stockLayers: [
      {
        productName: "Widget",
        unit: "PCS",
        qtyIn: 10,
        qtyRemaining: 6,
        rate: 1000,
        date: "2026-05-10T00:00:00.000Z",
        hsnCode: "8528",
      },
      {
        productName: "Free Sample",
        unit: "PCS",
        qtyIn: 2,
        qtyRemaining: 2,
        rate: 0,
        date: "2026-05-11T00:00:00.000Z",
      },
    ],
    closingStockValue: 6000,
    profitLossTotals: {
      sales: 6000,
      salesReturns: 0,
      purchases: 10000,
      purchaseReturns: 0,
      cogsSales: 4000,
      cogsReturns: 0,
      expenses: 500,
      taxesPaid: 0,
      inventoryWriteDowns: 0,
    },
    parties: [
      { name: "Acme Corp", type: "Customer", outstandingBalance: 1000 },
      { name: "Vendor X", type: "Supplier", outstandingBalance: -2500 },
    ],
    loans: [
      {
        loanType: "Working Capital",
        lender: "HDFC Bank",
        principalAmount: 200000,
        interestRate: 11.5,
        tenure: 24,
        emiAmount: 9368,
        totalPayable: 224832,
        totalInterest: 24832,
        status: "overdue",
      },
    ],
    licenses: [
      {
        licenseName: "Trade License",
        issuingAuthority: "Noida Authority",
        expiryDate: "2026-12-01T00:00:00.000Z",
      },
      {
        licenseName: "FSSAI",
        issuingAuthority: "FSSAI",
        expiryDate: "2027-01-10T00:00:00.000Z",
      },
    ],
    gstr2bSnapshots: [
      {
        period: "2026-05",
        sourceLabel: "Portal JSON",
        mode: "UPLOAD_JSON",
        portalInvoices: [
          {
            supplierGstin: "27AABCU9603R1ZN",
            invoiceNo: "SUP-99",
            docType: "INV",
            itcAvailable: "N",
            taxableValue: 5000,
            igst: 900,
            totalTax: 900,
            invoiceTotal: 5900,
          },
        ],
        decisions: [
          { key: "27AABCU9603R1ZN|SUP-99", status: "DISPUTED", note: "Rate mismatch" },
        ],
      },
    ],
    truncated: {
      purchases: false,
      sales: false,
      payments: false,
      ledger: false,
      stockLayers: false,
    },
    queryLimit: 10000,
    ...overrides,
  };
}

describe("Audit Working Papers Pack", () => {
  it("computes Indian FY default ranges correctly before and after April 1", () => {
    expect(getDefaultIndianFyRange(new Date("2026-02-15T10:00:00Z"))).toEqual({
      from: "2025-04-01",
      to: "2026-02-15",
    });
    expect(getDefaultIndianFyRange(new Date("2026-04-01T10:00:00Z"))).toEqual({
      from: "2026-04-01",
      to: "2026-04-01",
    });
  });

  it("validates date range format and ordering", () => {
    expect(validateAuditDateRange("2026-04-01", "2026-12-25")).toBeNull();
    expect(validateAuditDateRange("bad", "2026-12-25")).toMatch(/YYYY-MM-DD/);
    expect(validateAuditDateRange("2026-12-25", "2026-04-01")).toMatch(/later/);
  });

  it("escapes HTML and neutralizes CSV formula injection", () => {
    expect(escapeHtml("<script>alert('x')</script>")).toBe("&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;");
    const { files } = buildAuditPackArtifacts(makeSampleInput());
    const cover = strFromU8(files["00-Cover-and-Index.html"]);
    expect(cover).toContain("Solicio Traders &lt;Pvt&gt; Ltd");
    expect(cover).not.toContain("<Pvt>");

    const purchasesCsv = strFromU8(files["03-Purchase-Register.csv"]);
    expect(purchasesCsv).toContain("\"'=SUM(A1)\"");

    const cashCsv = strFromU8(files["04-Cash-and-Bank-Book.csv"]);
    expect(cashCsv).toContain("\"'@formula\"");
  });

  it("detects expected audit exceptions across all domains", () => {
    const { summary } = buildAuditPackArtifacts(
      makeSampleInput({
        truncated: {
          purchases: true,
          sales: false,
          payments: false,
          ledger: false,
          stockLayers: false,
        },
      })
    );
    const codes = new Set(summary.exceptions.map((e) => e.code));
    expect(codes.has("DATA_TRUNCATED")).toBe(true);
    expect(codes.has("REVERSAL_ENTRY")).toBe(true);
    expect(codes.has("MISSING_SUPPLIER_INV_NO")).toBe(true);
    expect(codes.has("INVALID_GSTIN")).toBe(true);
    expect(codes.has("MISSING_HSN")).toBe(true);
    expect(codes.has("SANDBOX_EINVOICE")).toBe(true);
    expect(codes.has("GSTR2B_OPEN_DECISIONS")).toBe(true);
    expect(codes.has("GSTR2B_INELIGIBLE_ITC")).toBe(true);
    expect(codes.has("LICENSE_EXPIRED")).toBe(true);
    expect(codes.has("LICENSE_EXPIRING")).toBe(true);
    expect(codes.has("OVERDUE_LOAN")).toBe(true);
    expect(codes.has("ZERO_COST_STOCK")).toBe(true);
  });

  it("produces a valid ZIP archive with matching SHA-256 checksums for every file", () => {
    const { files, manifest } = buildAuditPackArtifacts(makeSampleInput());
    const zipBytes = createAuditPackZip(files);
    const unzipped = unzipSync(zipBytes);

    expect(unzipped["manifest.json"]).toBeDefined();
    const parsedManifest = JSON.parse(strFromU8(unzipped["manifest.json"]));
    expect(parsedManifest.files.length).toBe(manifest.files.length);

    for (const entry of parsedManifest.files) {
      const extracted = unzipped[entry.name];
      expect(extracted, `Missing file in ZIP: ${entry.name}`).toBeDefined();
      expect(extracted.byteLength).toBe(entry.bytes);
      const actualHash = createHash("sha256").update(extracted).digest("hex");
      expect(actualHash).toBe(entry.sha256);
    }

    const gstr1 = JSON.parse(strFromU8(unzipped["02-GSTR1.json"]));
    expect(gstr1.gstin).toBe("09AAACH7409R1ZZ");
    expect(gstr1.b2b.length).toBe(1);
  });
});
