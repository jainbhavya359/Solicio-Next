import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

const {
  mockRequireAuth,
  mockConnect,
  mockDocFindOne,
  mockLedgerFindOne,
  mockStartSession,
  mockSession,
} = vi.hoisted(() => {
  const session = {
    startTransaction: vi.fn(),
    abortTransaction: vi.fn(),
    commitTransaction: vi.fn(),
    endSession: vi.fn(),
    inTransaction: vi.fn(() => true),
  };
  return {
    mockRequireAuth: vi.fn(),
    mockConnect: vi.fn(),
    mockDocFindOne: vi.fn(),
    mockLedgerFindOne: vi.fn(),
    mockStartSession: vi.fn(async () => session),
    mockSession: session,
  };
});

vi.mock("@/src/lib/auth/session", () => ({
  requireAuthenticatedBusiness: mockRequireAuth,
}));

vi.mock("@/src/dbConfig/dbConnection", () => ({
  default: mockConnect,
}));

vi.mock("@/src/models/DocumentModel", () => ({
  Document: { findOne: mockDocFindOne },
}));

vi.mock("@/src/models/LedgerEntryModel", () => ({
  LedgerEntry: { findOne: mockLedgerFindOne },
}));

vi.mock("@/src/lib/cache/redis", () => ({
  CACHE_KEYS: {
    products: (e: string) => `p:${e}`,
    inventory: (e: string) => `i:${e}`,
    parties: (e: string) => `pa:${e}`,
  },
  invalidateCache: vi.fn(),
  bumpLedgerCacheVersion: vi.fn(),
}));

import { GET as getStatus } from "@/src/app/api/einvoice/status/route";
import { POST as reverseLedger } from "@/src/app/api/ledger/reverse/route";

describe("Phase 3 e-Invoice status & immutability guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(mongoose, "startSession").mockImplementation(
      mockStartSession as unknown as typeof mongoose.startSession
    );
    mockRequireAuth.mockResolvedValue({
      ok: true,
      email: "seller@example.com",
      userId: "user_1",
    });
  });

  it("rejects unauthenticated requests on GET /api/einvoice/status", async () => {
    mockRequireAuth.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    });
    const req = new NextRequest("http://localhost/api/einvoice/status?voucherNo=SAL-1");
    const res = await getStatus(req);
    expect(res.status).toBe(401);
  });

  it("requires voucherNo on GET /api/einvoice/status", async () => {
    const req = new NextRequest("http://localhost/api/einvoice/status?email=seller@example.com");
    const res = await getStatus(req);
    expect(res.status).toBe(400);
  });

  it("reports sandbox mode and 24-hour cancellation eligibility accurately", async () => {
    mockDocFindOne.mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        voucherNo: "SAL-20261222-001",
        type: "Invoice",
        sourceVoucher: "Sale",
        eInvoice: {
          status: "GENERATED",
          mode: "SANDBOX_SIMULATED",
          irn: "a".repeat(64),
          ackNo: "112600000000001",
          ackDt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
        },
      }),
    });

    const req = new NextRequest(
      "http://localhost/api/einvoice/status?email=seller@example.com&voucherNo=SAL-20261222-001"
    );
    const res = await getStatus(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.isSimulated).toBe(true);
    expect(body.mode).toBe("SANDBOX_SIMULATED");
    expect(body.canCancel).toBe(true);
    expect(body.cancelHoursRemaining).toBeGreaterThan(20);
    expect(mockDocFindOne).toHaveBeenCalledWith({
      email: "seller@example.com",
      voucherNo: "SAL-20261222-001",
    });

    // After 24h window -> canCancel must be false
    mockDocFindOne.mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        voucherNo: "SAL-20261220-001",
        type: "Invoice",
        sourceVoucher: "Sale",
        eInvoice: {
          status: "GENERATED",
          mode: "SANDBOX_SIMULATED",
          irn: "b".repeat(64),
          ackNo: "112600000000002",
          ackDt: new Date(Date.now() - 30 * 3_600_000).toISOString(),
        },
      }),
    });
    const oldReq = new NextRequest(
      "http://localhost/api/einvoice/status?email=seller@example.com&voucherNo=SAL-20261220-001"
    );
    const oldBody = await (await getStatus(oldReq)).json();
    expect(oldBody.canCancel).toBe(false);
    expect(oldBody.cancelHoursRemaining).toBe(0);
  });

  it("blocks reversing a Sale ledger entry when its invoice has an active IRN", async () => {
    mockLedgerFindOne.mockReturnValue({
      session: vi.fn().mockResolvedValue({
        _id: "507f1f77bcf86cd799439011",
        voucherType: "Sale",
        voucherNo: "SAL-20261222-001",
        isReversal: false,
      }),
    });
    mockDocFindOne.mockReturnValue({
      session: vi.fn().mockResolvedValue({
        eInvoice: { status: "GENERATED", irn: "c".repeat(64) },
      }),
    });

    const req = new NextRequest("http://localhost/api/ledger/reverse", {
      method: "POST",
      body: JSON.stringify({
        email: "seller@example.com",
        ledgerId: "507f1f77bcf86cd799439011",
        reason: "Mistake",
      }),
    });

    const res = await reverseLedger(req);
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body.errorCode).toBe("IRN_ACTIVE");
    expect(mockSession.abortTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
  });
});
