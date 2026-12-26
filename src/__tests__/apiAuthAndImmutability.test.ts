import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockAuth = vi.fn();
const mockCurrentUser = vi.fn();
const mockConnect = vi.fn();
const mockLoanFindOneAndDelete = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => mockAuth(),
  currentUser: () => mockCurrentUser(),
}));

vi.mock("@/src/dbConfig/dbConnection", () => ({
  default: () => mockConnect(),
}));

vi.mock("@/src/models/LoanModel", () => ({
  default: {
    findOneAndDelete: (...args: unknown[]) => mockLoanFindOneAndDelete(...args),
  },
}));

describe("API authorization & financial immutability guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConnect.mockResolvedValue({});
  });

  it("returns 401 when unauthenticated on /api/profit-loss", async () => {
    mockAuth.mockResolvedValue({ userId: null });
    const { GET } = await import("@/src/app/api/profit-loss/route");

    const req = new NextRequest(
      "http://localhost:3000/api/profit-loss?email=victim@test.com&from=2026-01-01&to=2026-01-31"
    );
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("returns 403 when claimed email differs from authenticated user email", async () => {
    mockAuth.mockResolvedValue({ userId: "user_123" });
    mockCurrentUser.mockResolvedValue({
      primaryEmailAddress: { emailAddress: "owner@business.com" },
      emailAddresses: [{ emailAddress: "owner@business.com" }],
    });

    const { GET } = await import("@/src/app/api/inventory/route");
    const req = new NextRequest(
      "http://localhost:3000/api/inventory?email=other@business.com"
    );
    const res = await GET(req);
    expect(res.status).toBe(403);
  });

  it("rejects DELETE on /api/financial-entry with 405 to preserve immutable ledger", async () => {
    mockAuth.mockResolvedValue({ userId: "user_123" });
    mockCurrentUser.mockResolvedValue({
      primaryEmailAddress: { emailAddress: "owner@business.com" },
      emailAddresses: [{ emailAddress: "owner@business.com" }],
    });

    const { DELETE } = await import("@/src/app/api/financial-entry/route");
    const req = new NextRequest("http://localhost:3000/api/financial-entry", {
      method: "DELETE",
    });
    const res = await DELETE(req);
    expect(res.status).toBe(405);
  });

  it("scopes /api/deleteLoan deletion by both _id and authenticated email", async () => {
    mockAuth.mockResolvedValue({ userId: "user_123" });
    mockCurrentUser.mockResolvedValue({
      primaryEmailAddress: { emailAddress: "owner@business.com" },
      emailAddresses: [{ emailAddress: "owner@business.com" }],
    });
    mockLoanFindOneAndDelete.mockResolvedValue(null);

    const { DELETE } = await import("@/src/app/api/deleteLoan/route");
    const req = new NextRequest(
      "http://localhost:3000/api/deleteLoan?id=507f1f77bcf86cd799439011"
    );
    const res = await DELETE(req);

    expect(mockLoanFindOneAndDelete).toHaveBeenCalledWith({
      _id: "507f1f77bcf86cd799439011",
      email: "owner@business.com",
    });
    expect(res.status).toBe(404);
  });
});
