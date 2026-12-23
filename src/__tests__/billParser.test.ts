import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeAndValidateParsedBill } from "@/src/lib/gst/billParser";
import {
  extractBillWithGemini,
  GeminiExtractionError,
} from "@/src/lib/ai/geminiBillExtractor";

describe("Seller Bill Parser & Gemini Flash Extractor", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("validates a complete seller bill and auto-matches party and products", () => {
    const result = normalizeAndValidateParsedBill(
      {
        supplier: {
          name: "Apex Tech Distributors Pvt. Ltd.",
          gstin: "27AABCU9603R1ZN",
          address: "Plot 42, MIDC Andheri East",
          city: "Mumbai",
          state: "Maharashtra",
          pincode: "400093",
        },
        invoice: {
          supplierInvoiceNo: "ATD/26-27/0418",
          date: "23-12-2026",
          supplyType: "B2B",
          placeOfSupply: "09 — Uttar Pradesh",
          reverseCharge: "N",
        },
        items: [
          {
            name: "Sony Bravia 55 4K TV",
            hsnCode: "8528",
            quantity: 2,
            uqc: "PCS",
            rate: 60000,
            discount: 0,
            taxableAmount: 120000,
            gstRate: 18,
          },
          {
            name: "Unknown New Charger",
            hsnCode: "8504",
            quantity: 5,
            uqc: "NOS",
            rate: 1000,
            discount: 0,
            taxableAmount: 5000,
            gstRate: 18,
          },
        ],
        totals: {
          subtotal: 125000,
          igst: 22500,
          cgst: 0,
          sgst: 0,
          cess: 0,
          otherCharges: 0,
          roundOff: 0,
          total: 147500,
        },
      },
      {
        existingParties: [
          { name: "Apex Tech", gstin: "27AABCU9603R1ZN" },
        ],
        existingProducts: [
          { name: "Sony Bravia", unit: "Pcs", hsnCode: "8528", gstRate: 18 },
        ],
      }
    );

    expect(result.matchedParty?.name).toBe("Apex Tech");
    expect(result.invoice.date).toBe("2026-12-23");
    expect(result.invoice.placeOfSupply).toBe("09");
    expect(result.items[0].matchedProduct?.name).toBe("Sony Bravia");
    expect(result.items[0].matchType).toBe("fuzzy");
    expect(result.items[1].matchedProduct).toBeNull();
    // Only 1 warning: unmatched product on line #2
    expect(result.warnings.map((w) => w.code)).toEqual(["UNMATCHED_PRODUCT"]);
  });

  it("flags invalid GSTIN, math mismatches, and duplicate supplier bills", () => {
    const result = normalizeAndValidateParsedBill(
      {
        supplier: { name: "Bad Co", gstin: "27INVALID123456" },
        invoice: { supplierInvoiceNo: "INV-99", date: "2026-12-23" },
        items: [
          { name: "Widget", hsnCode: "12", quantity: 1, uqc: "PCS", rate: 100, taxableAmount: 100, gstRate: 18 },
        ],
        totals: { subtotal: 500, igst: 90, total: 9999 },
      },
      {
        duplicateBill: { voucherNo: "PUR-20261223-001" },
      }
    );

    const codes = new Set(result.warnings.map((w) => w.code));
    expect(codes.has("INVALID_GSTIN")).toBe(true);
    expect(codes.has("DUPLICATE_BILL")).toBe(true);
    expect(codes.has("INVALID_HSN")).toBe(true);
    expect(codes.has("SUBTOTAL_MISMATCH")).toBe(true);
    expect(codes.has("TOTAL_MISMATCH")).toBe(true);
    expect(codes.has("UNMATCHED_PRODUCT")).toBe(true);
  });

  it("normalizes Gross Subtotal (before line discount) to Taxable Subtotal with zero false warnings", () => {
    const result = normalizeAndValidateParsedBill(
      {
        supplier: { name: "Apex Tech", gstin: "27AABCU9603R1ZN" },
        invoice: { supplierInvoiceNo: "ATD/26-27/0418", date: "2026-12-23", placeOfSupply: "09" },
        items: [
          { name: "Sony Bravia", hsnCode: "8528", quantity: 2, uqc: "PCS", rate: 60000, discount: 0, taxableAmount: 120000, gstRate: 18 },
          { name: "iPhone 17", hsnCode: "8517", quantity: 3, uqc: "PCS", rate: 75000, discount: 5000, taxableAmount: 220000, gstRate: 18 },
        ],
        totals: { subtotal: 345000, igst: 61200, total: 401200 },
      },
      {
        existingProducts: [
          { name: "Sony Bravia", unit: "Pcs", hsnCode: "8528", gstRate: 18 },
          { name: "iPhone 17", unit: "Pcs", hsnCode: "8517", gstRate: 18 },
        ],
      }
    );

    expect(result.totals.subtotal).toBe(340000);
    expect(result.warnings).toHaveLength(0);
  });

  it("throws clear GeminiExtractionError when GEMINI_API_KEY is missing", async () => {
    const prev = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      await expect(
        extractBillWithGemini({
          buffer: Buffer.from("fake"),
          mimeType: "application/pdf",
        })
      ).rejects.toMatchObject({
        statusCode: 503,
        errorCode: "GEMINI_KEY_MISSING",
      });
    } finally {
      if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
    }
  });

  it("sends API key via x-goog-api-key header and parses Gemini JSON response", async () => {
    const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      supplier: { name: "Apex Tech", gstin: "27AABCU9603R1ZN" },
                      invoice: { supplierInvoiceNo: "ATD/26-27/0418", date: "2026-12-23" },
                      items: [{ name: "Sony Bravia", quantity: 2, rate: 60000, gstRate: 18 }],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await extractBillWithGemini({
      buffer: Buffer.from("pdf-bytes"),
      mimeType: "application/pdf",
      apiKey: "test-key-123",
      model: "gemini-3.5-flash-lite",
    });

    expect(res.model).toBe("gemini-3.5-flash-lite");
    expect(res.raw.invoice?.supplierInvoiceNo).toBe("ATD/26-27/0418");

    const [url, init] = mockFetch.mock.calls[0];
    expect(String(url)).not.toContain("test-key-123");
    expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key-123");
  });

  it("maps HTTP 404 from Gemini into a clear GEMINI_MODEL_NOT_FOUND error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ error: { message: "Model not available" } }),
        { status: 404 }
      )
    );

    await expect(
      extractBillWithGemini({
        buffer: Buffer.from("img"),
        mimeType: "image/png",
        apiKey: "test-key",
        model: "old-model",
      })
    ).rejects.toMatchObject({
      statusCode: 404,
      errorCode: "GEMINI_MODEL_NOT_FOUND",
      message: "Model not available",
    });
  });

  it("maps HTTP 429 from Gemini into a friendly rate-limit error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("quota exceeded", { status: 429 })
    );

    await expect(
      extractBillWithGemini({
        buffer: Buffer.from("img"),
        mimeType: "image/png",
        apiKey: "test-key",
      })
    ).rejects.toBeInstanceOf(GeminiExtractionError);
  });
});
