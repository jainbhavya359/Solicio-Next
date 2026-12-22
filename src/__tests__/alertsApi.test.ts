import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, PATCH } from "@/src/app/api/alerts/route";
import { defaults } from "@/src/lib/alerts/types";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), update: vi.fn(), briefing: vi.fn(), connect: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth, currentUser: vi.fn() }));
vi.mock("@/src/dbConfig/dbConnection", () => ({ default: mocks.connect }));
vi.mock("@/src/lib/alerts/engines", () => ({ briefing: mocks.briefing }));
vi.mock("@/src/models/AlertActivityModel", () => ({ AlertActivity: { updateOne: mocks.update } }));

const email = "owner@example.com";
const url = "http://localhost/api/alerts";
const patch = (body: Record<string, unknown>) => PATCH(new NextRequest(url, {
  method: "PATCH", body: JSON.stringify({ email, ...body }),
}));
describe("Alerts API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ userId: "owner", sessionClaims: { email } });
  });
  it("requires an authenticated business for reading and writing", async () => {
    mocks.auth.mockResolvedValue({ userId: null });
    expect((await GET(new NextRequest(url))).status).toBe(401);
    expect((await patch({ settings: defaults })).status).toBe(401);
    expect(mocks.connect).not.toHaveBeenCalled();
  });
  it("rejects cross-business claims before connecting", async () => {
    expect((await GET(new NextRequest(url + "?email=other@example.com"))).status).toBe(403);
    expect((await patch({ email: "other@example.com", settings: defaults })).status).toBe(403);
    expect(mocks.connect).not.toHaveBeenCalled();
  });
  it("validates thresholds and action inputs", async () => {
    for (const body of [
      { settings: { ...defaults, slowDays: -1 } }, { state: "dismissed", id: "a", reason: {} },
      { state: "snoozed", days: 999, id: "a" }, { state: "open", id: "settings" },
    ]) expect((await patch(body)).status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
    expect((await patch({ settings: defaults })).status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith({ email, key: "settings" }, expect.anything(), { upsert: true });
  });
  it("only stores current server evidence and scopes restores by business", async () => {
    const signal = { id: "a", title: "Real data" };
    mocks.briefing.mockResolvedValue({ signals: [signal] });
    expect((await patch({ id: "b", state: "reviewed" })).status).toBe(409);
    expect((await patch({ id: "a", state: "reviewed", signal: { title: "Fake" } })).status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith({ email, key: "a" },
      { $set: expect.objectContaining({ signal, state: "reviewed" }) }, { upsert: true });
    expect((await patch({ id: "a", state: "open" })).status).toBe(200);
    expect(mocks.update).toHaveBeenLastCalledWith({ email, key: "a" }, expect.anything());
  });
});
