import crypto from "crypto";
import { isValidGSTIN } from "@/src/utils/gstCodes";

export const EWAY_BILL_THRESHOLD = 50_000;

export const TRANSPORT_MODES = [
  { code: "1", label: "Road" },
  { code: "2", label: "Rail" },
  { code: "3", label: "Air" },
  { code: "4", label: "Ship" },
] as const;

export type TransportModeCode = "1" | "2" | "3" | "4";
export type VehicleTypeCode = "R" | "O";

export interface EWayBillInput {
  transMode: TransportModeCode;
  distanceKm: number;
  transporterId?: string;
  transporterName?: string;
  transDocNo?: string;
  transDocDt?: string;
  vehicleNo?: string;
  vehicleType?: VehicleTypeCode;
}

export interface EWayBillValidationIssue {
  field: string;
  message: string;
}

const VEHICLE_NO_REGEX = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/;

export function isEWayBillRequired(invoiceTotal: number): boolean {
  return Number(invoiceTotal || 0) > EWAY_BILL_THRESHOLD;
}

/**
 * Indian GST E-Way Bill validity rule (Rule 138(10)):
 * - Regular cargo: 1 day for up to 200 km, plus 1 additional day per 200 km (or part thereof).
 * - Over-Dimensional Cargo (ODC): 1 day for up to 20 km, plus 1 additional day per 20 km (or part thereof).
 */
export function computeEWayBillValidityDays(
  distanceKm: number,
  vehicleType: VehicleTypeCode = "R"
): number {
  const safeDistance = Math.max(1, Math.ceil(Number(distanceKm) || 1));
  const kmPerDay = vehicleType === "O" ? 20 : 200;
  return Math.ceil(safeDistance / kmPerDay);
}

export function normalizeVehicleNo(raw?: string): string {
  return (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function validateEWayBillInput(input: EWayBillInput): EWayBillValidationIssue[] {
  const issues: EWayBillValidationIssue[] = [];

  if (!["1", "2", "3", "4"].includes(input.transMode)) {
    issues.push({
      field: "transMode",
      message: "Select a valid transport mode (Road, Rail, Air, or Ship).",
    });
  }

  const dist = Number(input.distanceKm);
  if (!Number.isFinite(dist) || dist <= 0 || dist > 4000) {
    issues.push({
      field: "distanceKm",
      message: "Distance must be between 1 km and 4,000 km.",
    });
  }

  if (input.transporterId?.trim() && !isValidGSTIN(input.transporterId.trim().toUpperCase())) {
    issues.push({
      field: "transporterId",
      message: "Transporter ID (if provided) must be a valid 15-character GSTIN.",
    });
  }

  if (input.transMode === "1") {
    const veh = normalizeVehicleNo(input.vehicleNo);
    if (!veh && !input.transporterId?.trim()) {
      issues.push({
        field: "vehicleNo",
        message: "Road transport requires either a Vehicle Number (e.g., MH12AB1234) or a Transporter ID.",
      });
    } else if (veh && !VEHICLE_NO_REGEX.test(veh)) {
      issues.push({
        field: "vehicleNo",
        message: "Vehicle number format looks invalid (expected e.g. MH12AB1234 or DL01C4567).",
      });
    }
  } else if (!input.transDocNo?.trim()) {
    issues.push({
      field: "transDocNo",
      message: "Rail, Air, and Ship transport require a LR / Airway Bill / Bill of Lading number.",
    });
  }

  return issues;
}

/**
 * Generates a deterministic 12-digit sandbox E-Way Bill number mirroring NIC format.
 */
export function generateSandboxEwbNo(seed: string): string {
  const hash = crypto.createHash("sha256").update(seed).digest("hex");
  const numeric = BigInt(`0x${hash.slice(0, 10)}`).toString().slice(-8).padStart(8, "0");
  return `2226${numeric}`;
}
