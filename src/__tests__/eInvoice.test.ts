import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "@/src/lib/gst/crypto";
import {
  buildEInvoiceSchemaV11,
  computeDeterministicIrn,
  formatNicDate,
  getIndianFinancialYear,
  type DocumentForEInvoice,
} from "@/src/lib/gst/eInvoiceSchema";
import { MockSandboxIRPProvider } from "@/src/lib/gst/eInvoiceProvider";

function makeValidB2BDoc(): DocumentForEInvoice {
  return {
    voucherNo: "SL/26-27/0001",
    date: "2026-12-21T00:00:00Z",
    type: "Invoice",
    docType: "INV",
    supplyType: "B2B",
    reverseCharge: "N",
    placeOfSupply: "27",
    company: {
      name: "Solicio Traders",
      legalName: "Solicio Private Limited",
      gstin: "27AAPFU0939F1ZV",
      gstRegistered: true,
      state: "Maharashtra",
      stateCode: "27",
      city: "Mumbai",
      pincode: "400001",
      address: "123 Trading Lane",
    },
    party: {
      name: "Buyer Corp",
      legalName: "Buyer Corporation Ltd",
      taxId: "27AAPFU0939F1ZV",
      state: "Maharashtra",
      stateCode: "27",
      city: "Pune",
      pincode: "411001",
      address: "456 Business Park",
    },
    items: [
      {
        name: "Smartphone",
        unit: "Pcs",
        uqc: "PCS",
        hsnCode: "851713",
        isService: false,
        quantity: 2,
        rate: 10000,
        grossAmount: 20000,
        discount: 0,
        taxableAmount: 20000,
        gstRate: 18,
        cgstAmount: 1800,
        sgstAmount: 1800,
        igstAmount: 0,
        cessAmount: 0,
        totalItemValue: 23600,
      },
    ],
    subtotal: 20000,
    otherCharges: 0,
    roundOff: 0,
    tax: 3600,
    total: 23600,
  };
}

describe("Phase 2 e-Invoice crypto, Schema v1.1 & Sandbox IRP", () => {
  it("encrypts and decrypts credentials with AES-256-GCM and rejects tampering", () => {
    const key = "test-master-secret-key-at-least-32-chars-long";
    const enc = encryptSecret("my-irp-api-password", key);

    expect(enc.startsWith("v1:")).toBe(true);
    expect(enc).not.toContain("my-irp-api-password");
    expect(decryptSecret(enc, key)).toBe("my-irp-api-password");

    // Flip a real byte inside the GCM auth tag -> verification must fail
    const parts = enc.split(":");
    const tagBuf = Buffer.from(parts[2], "base64");
    tagBuf[0] ^= 0xff;
    parts[2] = tagBuf.toString("base64");
    expect(() => decryptSecret(parts.join(":"), key)).toThrow();
    expect(() => encryptSecret("secret", "")).toThrow(/GST_CREDENTIALS_ENCRYPTION_KEY/);
  });

  it("computes Indian financial year and NIC DD/MM/YYYY date accurately", () => {
    expect(getIndianFinancialYear("2026-03-31T00:00:00Z")).toBe("2025-26");
    expect(getIndianFinancialYear("2026-04-01T00:00:00Z")).toBe("2026-27");
    expect(formatNicDate("2026-12-21T00:00:00Z")).toBe("21/12/2026");
  });

  it("generates deterministic 64-character SHA-256 IRN", () => {
    const irn1 = computeDeterministicIrn({
      sellerGstin: "27AAPFU0939F1ZV",
      financialYear: "2026-27",
      docType: "INV",
      docNo: "SL/26-27/0001",
    });
    const irn2 = computeDeterministicIrn({
      sellerGstin: "27aapfu0939f1zv",
      financialYear: "2026-27",
      docType: "inv",
      docNo: "sl/26-27/0001",
    });
    expect(irn1).toHaveLength(64);
    expect(irn1).toBe(irn2);
  });

  it("builds a valid NIC e-Invoice Schema v1.1 payload from a complete B2B doc", () => {
    const result = buildEInvoiceSchemaV11(makeValidB2BDoc());
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
    expect(result.payload.Version).toBe("1.1");
    expect(result.payload.DocDtls.Dt).toBe("21/12/2026");
    expect(result.payload.ValDtls.AssVal).toBe(20000);
    expect(result.payload.ValDtls.CgstVal).toBe(1800);
    expect(result.payload.ValDtls.SgstVal).toBe(1800);
    expect(result.payload.ValDtls.TotInvVal).toBe(23600);
  });

  it("reports NIC-style validation error codes for incomplete or invalid invoices", () => {
    const bad = makeValidB2BDoc();
    bad.voucherNo = "WAY-TOO-LONG-INVOICE-NUMBER-123";
    bad.company!.gstin = "BADGSTIN";
    bad.items![0].hsnCode = "12";
    bad.total = 99999;

    const result = buildEInvoiceSchemaV11(bad);
    expect(result.valid).toBe(false);
    const codes = new Set(result.issues.map((i) => i.code));
    expect(codes.has("3029")).toBe(true);
    expect(codes.has("3028")).toBe(true);
    expect(codes.has("2148")).toBe(true);
    expect(codes.has("2176")).toBe(true);
  });

  it("generates IRN/QR in sandbox mode and enforces the 24-hour cancellation rule", async () => {
    const provider = new MockSandboxIRPProvider();
    const { payload, financialYear } = buildEInvoiceSchemaV11(makeValidB2BDoc());

    const gen = await provider.generateIrn({
      businessEmail: "student@example.com",
      financialYear,
      schema: payload,
    });
    expect(gen.mode).toBe("SANDBOX_SIMULATED");
    expect(gen.irn).toHaveLength(64);
    expect(gen.ackNo.length).toBe(15);
    expect(JSON.parse(gen.signedQrCode).Irn).toBe(gen.irn);

    // Within 24h -> allowed
    const okCancel = await provider.cancelIrn({
      businessEmail: "student@example.com",
      irn: gen.irn,
      ackDt: new Date().toISOString(),
      reasonCode: "2",
      remarks: "Test cancel",
    });
    expect(okCancel.irn).toBe(gen.irn);

    // Older than 24h -> rejected with 409 / 2270
    const oldDate = new Date(Date.now() - 26 * 3600 * 1000).toISOString();
    await expect(
      provider.cancelIrn({
        businessEmail: "student@example.com",
        irn: gen.irn,
        ackDt: oldDate,
        reasonCode: "2",
        remarks: "Too late",
      })
    ).rejects.toMatchObject({ statusCode: 409, errorCode: "2270" });
  });
});
