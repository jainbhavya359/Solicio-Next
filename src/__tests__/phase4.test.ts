import { describe, expect, it } from "vitest";
import {
  computeEWayBillValidityDays,
  generateSandboxEwbNo,
  isEWayBillRequired,
  validateEWayBillInput,
} from "@/src/lib/gst/eWayBill";
import { buildGstr1Json, formatFilingPeriod } from "@/src/utils/gstr1";
import {
  buildSampleGstr2b,
  parseGstr2bJson,
  reconcilePurchaseBooksWithGstr2b,
} from "@/src/utils/gstr2b";
import type { PurchaseRegisterRow } from "@/src/utils/books";

describe("Phase 4 E-Way Bill, GSTR-1 Export & GSTR-2B Reconciliation", () => {
  it("applies E-Way Bill threshold, Rule 138(10) validity, and validation rules", () => {
    expect(isEWayBillRequired(50000)).toBe(false);
    expect(isEWayBillRequired(50001)).toBe(true);

    expect(computeEWayBillValidityDays(180, "R")).toBe(1);
    expect(computeEWayBillValidityDays(201, "R")).toBe(2);
    expect(computeEWayBillValidityDays(45, "O")).toBe(3);

    expect(
      validateEWayBillInput({
        transMode: "1",
        distanceKm: 150,
        vehicleNo: "MH12AB1234",
      })
    ).toHaveLength(0);

    expect(
      validateEWayBillInput({
        transMode: "1",
        distanceKm: 150,
        vehicleNo: "BAD",
      }).some((i) => i.field === "vehicleNo")
    ).toBe(true);

    expect(
      validateEWayBillInput({
        transMode: "2",
        distanceKm: 500,
      }).some((i) => i.field === "transDocNo")
    ).toBe(true);

    expect(
      validateEWayBillInput({
        transMode: "1",
        distanceKm: 100,
        transporterId: "INVALID",
      }).some((i) => i.field === "transporterId")
    ).toBe(true);

    const ewb = generateSandboxEwbNo("seed-1");
    expect(ewb).toMatch(/^2226\d{8}$/);
    expect(generateSandboxEwbNo("seed-1")).toBe(ewb);
  });

  it("builds valid GSTR-1 JSON grouping B2B, B2CS, HSN, and cancelled counts", () => {
    expect(formatFilingPeriod("2026-12-01")).toBe("122026");

    const gstr1 = buildGstr1Json({
      sellerGstin: "27AAPFU0939F1ZV",
      sellerStateCode: "27",
      fromDate: "2026-12-01",
      salesDocs: [
        {
          voucherNo: "SL-001",
          date: "2026-12-10T00:00:00Z",
          type: "Invoice",
          supplyType: "B2B",
          reverseCharge: "N",
          placeOfSupply: "27",
          party: { name: "Acme", taxId: "27AAPFU0939F1ZV", stateCode: "27" },
          items: [
            {
              hsnCode: "8517",
              uqc: "PCS",
              quantity: 2,
              taxableAmount: 10000,
              gstRate: 18,
              cgstAmount: 900,
              sgstAmount: 900,
              igstAmount: 0,
              cessAmount: 0,
              totalItemValue: 11800,
            },
          ],
          total: 11800,
          eInvoice: { status: "GENERATED", irn: "a".repeat(64) },
        },
        {
          voucherNo: "SL-002",
          date: "2026-12-12T00:00:00Z",
          type: "Invoice",
          supplyType: "B2C",
          placeOfSupply: "07",
          party: { name: "Walk-in" },
          items: [
            {
              hsnCode: "8517",
              uqc: "PCS",
              quantity: 1,
              taxableAmount: 5000,
              gstRate: 18,
              cgstAmount: 0,
              sgstAmount: 0,
              igstAmount: 900,
              cessAmount: 0,
              totalItemValue: 5900,
            },
          ],
          total: 5900,
        },
        {
          voucherNo: "SL-003",
          date: "2026-12-13T00:00:00Z",
          type: "Invoice",
          supplyType: "B2B",
          party: { name: "Cancelled Co", taxId: "27AAPFU0939F1ZV" },
          total: 1000,
          eInvoice: { status: "CANCELLED" },
        },
      ],
    });

    expect(gstr1.fp).toBe("122026");
    expect(gstr1.b2b).toHaveLength(1);
    expect(gstr1.b2b[0].inv).toHaveLength(1);
    expect(gstr1.b2b[0].inv[0].irn).toBe("a".repeat(64));
    expect(gstr1.b2cs).toHaveLength(1);
    expect(gstr1.b2cs[0].sply_ty).toBe("INTER");
    expect(gstr1.hsn.data).toHaveLength(1);
    expect(gstr1.hsn.data[0].qty).toBe(3);
    expect(gstr1.doc_issue).toEqual({ totalIssued: 3, cancelled: 1, netIssued: 2 });
  });

  it("parses official GSTR-2B portal JSON and reconciles all 4 statuses", () => {
    const portalFormat = parseGstr2bJson({
      data: {
        docdata: {
          b2b: [
            {
              ctin: "27AAPFU0939F1ZV",
              inv: [
                {
                  inum: "PUR-1",
                  dt: "2026-12-05",
                  val: 11800,
                  items: [{ txval: 10000, cgst: 900, sgst: 900, igst: 0, cess: 0 }],
                },
                {
                  inum: "PUR-2",
                  dt: "2026-12-06",
                  val: 12300,
                  items: [{ txval: 10000, cgst: 0, sgst: 0, igst: 2300, cess: 0 }],
                },
                {
                  inum: "PORTAL-ONLY",
                  dt: "2026-12-07",
                  val: 5900,
                  items: [{ txval: 5000, cgst: 0, sgst: 0, igst: 900, cess: 0 }],
                },
              ],
            },
          ],
        },
      },
    });

    expect(portalFormat).toHaveLength(3);

    const books: PurchaseRegisterRow[] = [
      {
        id: "1",
        voucherNo: "PUR-1",
        date: "2026-12-05T00:00:00Z",
        supplierName: "Alpha",
        supplierGstin: "27AAPFU0939F1ZV",
        supplyType: "B2B",
        placeOfSupply: "27 — Maharashtra",
        reverseCharge: "N",
        itemCount: 1,
        taxableValue: 10000,
        cgst: 900,
        sgst: 900,
        igst: 0,
        cess: 0,
        totalTax: 1800,
        invoiceTotal: 11800,
        gstr2bReadiness: "READY_TO_MATCH",
        eligibleForItc: true,
      },
      {
        id: "2",
        voucherNo: "PUR-2",
        date: "2026-12-06T00:00:00Z",
        supplierName: "Beta",
        supplierGstin: "27AAPFU0939F1ZV",
        supplyType: "B2B",
        placeOfSupply: "27 — Maharashtra",
        reverseCharge: "N",
        itemCount: 1,
        taxableValue: 10000,
        cgst: 0,
        sgst: 0,
        igst: 1800,
        cess: 0,
        totalTax: 1800,
        invoiceTotal: 11800,
        gstr2bReadiness: "READY_TO_MATCH",
        eligibleForItc: true,
      },
      {
        id: "3",
        voucherNo: "PUR-MISSING-2B",
        date: "2026-12-08T00:00:00Z",
        supplierName: "Gamma",
        supplierGstin: "27AAPFU0939F1ZV",
        supplyType: "B2B",
        placeOfSupply: "27 — Maharashtra",
        reverseCharge: "N",
        itemCount: 1,
        taxableValue: 2000,
        cgst: 180,
        sgst: 180,
        igst: 0,
        cess: 0,
        totalTax: 360,
        invoiceTotal: 2360,
        gstr2bReadiness: "READY_TO_MATCH",
        eligibleForItc: true,
      },
    ];

    const recon = reconcilePurchaseBooksWithGstr2b(books, portalFormat, 1);
    expect(recon.counts).toMatchObject({
      matched: 1,
      mismatched: 1,
      missingIn2b: 1,
      missingInBooks: 1,
    });
    expect(recon.totals.matchedItc).toBe(1800);
    expect(recon.totals.atRiskItc).toBe(860); // 500 mismatch + 360 missing
    expect(recon.totals.unclaimedPortalItc).toBe(900);

    // Sample generator includes extra portal-only invoice for instant demos
    const sample = buildSampleGstr2b(books);
    expect(sample.some((i) => i.invoiceNo === "DEMO-2B-ONLY-01")).toBe(true);
  });
});
