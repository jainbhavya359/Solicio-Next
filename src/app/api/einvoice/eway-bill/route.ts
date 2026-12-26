import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import {
  computeEWayBillValidityDays,
  generateSandboxEwbNo,
  normalizeVehicleNo,
  validateEWayBillInput,
  type TransportModeCode,
  type VehicleTypeCode,
} from "@/src/lib/gst/eWayBill";

async function _POST(req: NextRequest) {
  try {
    const body = await req.json();
    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const voucherNo = typeof body?.voucherNo === "string" ? body.voucherNo.trim() : "";
    if (!voucherNo) {
      return NextResponse.json({ error: "voucherNo is required" }, { status: 400 });
    }

    const transMode = String(body?.transMode || "1") as TransportModeCode;
    const vehicleType = String(body?.vehicleType || "R") === "O" ? "O" : ("R" as VehicleTypeCode);
    const distanceKm = Number(body?.distanceKm || 0);
    const transporterId = typeof body?.transporterId === "string" ? body.transporterId.trim().toUpperCase() : "";
    const transporterName = typeof body?.transporterName === "string" ? body.transporterName.trim() : "";
    const transDocNo = typeof body?.transDocNo === "string" ? body.transDocNo.trim() : "";
    const transDocDt = typeof body?.transDocDt === "string" ? body.transDocDt.trim() : "";
    const vehicleNo = normalizeVehicleNo(body?.vehicleNo);

    const issues = validateEWayBillInput({
      transMode,
      distanceKm,
      transporterId,
      transporterName,
      transDocNo,
      transDocDt,
      vehicleNo,
      vehicleType,
    });

    if (issues.length > 0) {
      return NextResponse.json(
        { error: "Please fix the E-Way Bill transport details.", issues },
        { status: 422 }
      );
    }

    await connect();
    const doc = await Document.findOne({ email, voucherNo });
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    if (doc.type !== "Invoice" || doc.sourceVoucher !== "Sale") {
      return NextResponse.json(
        { error: "E-Way Bills can only be generated for Sales Invoices." },
        { status: 400 }
      );
    }

    if (doc.eInvoice?.status === "CANCELLED") {
      return NextResponse.json(
        { error: "Cannot generate an E-Way Bill for a cancelled IRN invoice." },
        { status: 409 }
      );
    }

    const now = new Date();
    const validityDays = computeEWayBillValidityDays(distanceKm, vehicleType);
    const validTill = new Date(now.getTime() + validityDays * 86_400_000);
    const ewbNo = generateSandboxEwbNo(`${email}|${voucherNo}|${vehicleNo}|${distanceKm}|${now.toISOString().slice(0, 10)}`);

    doc.eWayBill = {
      status: "GENERATED",
      mode: "SANDBOX_SIMULATED",
      ewbNo,
      ewbDt: now,
      ewbValidTill: validTill,
      transMode,
      distanceKm: Math.ceil(distanceKm),
      transporterId: transporterId || undefined,
      transporterName: transporterName || undefined,
      transDocNo: transDocNo || undefined,
      transDocDt: transDocDt || undefined,
      vehicleNo: vehicleNo || undefined,
      vehicleType,
    };
    await doc.save();

    return NextResponse.json({
      success: true,
      mode: "SANDBOX_SIMULATED",
      validityDays,
      document: doc.toObject(),
    });
  } catch (err) {
    console.error("E-Way Bill generate error:", err);
    return NextResponse.json(
      { error: "Failed to generate E-Way Bill" },
      { status: 500 }
    );
  }
}

async function _DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const voucherNo = typeof body?.voucherNo === "string" ? body.voucherNo.trim() : "";
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "Cancelled by seller";

    if (!voucherNo) {
      return NextResponse.json({ error: "voucherNo is required" }, { status: 400 });
    }

    await connect();
    const doc = await Document.findOne({ email, voucherNo });
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    if (doc.eWayBill?.status !== "GENERATED") {
      return NextResponse.json(
        { error: "Only generated E-Way Bills can be cancelled." },
        { status: 400 }
      );
    }

    doc.eWayBill.status = "CANCELLED";
    doc.eWayBill.cancelledAt = new Date();
    doc.eWayBill.cancelReason = reason;
    await doc.save();

    return NextResponse.json({
      success: true,
      mode: "SANDBOX_SIMULATED",
      document: doc.toObject(),
    });
  } catch (err) {
    console.error("E-Way Bill cancel error:", err);
    return NextResponse.json(
      { error: "Failed to cancel E-Way Bill" },
      { status: 500 }
    );
  }
}

export const POST = withTraceDock(_POST, { route: "/api/einvoice/eway-bill" });
export const DELETE = withTraceDock(_DELETE, { route: "/api/einvoice/eway-bill" });
