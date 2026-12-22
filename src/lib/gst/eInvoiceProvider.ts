import crypto from "crypto";
import { getOrSetCache } from "@/src/lib/cache/redis";
import { computeDeterministicIrn, type EInvoiceSchemaV11 } from "./eInvoiceSchema";

export type EInvoiceMode = "SANDBOX_SIMULATED" | "LIVE_GSP";

export interface GenerateIrnResult {
  mode: EInvoiceMode;
  irn: string;
  ackNo: string;
  ackDt: string; // ISO string
  signedInvoice: string;
  signedQrCode: string;
  authTokenSource: "HIT" | "MISS" | "BYPASS";
}

export interface CancelIrnResult {
  mode: EInvoiceMode;
  irn: string;
  cancelledAt: string; // ISO string
}

export interface EInvoiceProvider {
  readonly mode: EInvoiceMode;
  generateIrn(params: {
    businessEmail: string;
    financialYear: string;
    schema: EInvoiceSchemaV11;
  }): Promise<GenerateIrnResult>;
  cancelIrn(params: {
    businessEmail: string;
    irn: string;
    ackDt: Date | string;
    reasonCode: string;
    remarks: string;
  }): Promise<CancelIrnResult>;
}

const IRP_TOKEN_TTL_SECONDS = 5.5 * 3600; // 5h 30m (NIC tokens expire after 6 hours)
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * Local Sandbox IRP Simulator.
 *
 * Uses the exact same production architecture (6-hour cached AuthToken in Upstash Redis,
 * NIC SHA-256 IRN formula, structured QR payload, 24-hour cancellation rule) with zero
 * external API keys required. Outputs are explicitly marked `SANDBOX_SIMULATED`.
 */
export class MockSandboxIRPProvider implements EInvoiceProvider {
  readonly mode: EInvoiceMode = "SANDBOX_SIMULATED";

  private async getSimulatedAuthToken(businessEmail: string) {
    const key = `solicio:biz:${businessEmail.trim().toLowerCase()}:irp-token`;
    return getOrSetCache(key, IRP_TOKEN_TTL_SECONDS, async () => {
      return `sandbox-jwt-${crypto.randomBytes(12).toString("hex")}`;
    });
  }

  async generateIrn({
    businessEmail,
    financialYear,
    schema,
  }: {
    businessEmail: string;
    financialYear: string;
    schema: EInvoiceSchemaV11;
  }): Promise<GenerateIrnResult> {
    const { cacheStatus } = await this.getSimulatedAuthToken(businessEmail);

    const irn = computeDeterministicIrn({
      sellerGstin: schema.SellerDtls.Gstin,
      financialYear,
      docType: schema.DocDtls.Typ,
      docNo: schema.DocDtls.No,
    });

    const now = new Date();
    // 15-digit numeric AckNo mirroring NIC format
    const ackSuffix = BigInt(`0x${irn.slice(0, 10)}`).toString().slice(-11).padStart(11, "0");
    const ackNo = `1126${ackSuffix}`;
    const ackDt = now.toISOString();

    const qrData = {
      SellerGstin: schema.SellerDtls.Gstin,
      BuyerGstin: schema.BuyerDtls.Gstin,
      DocNo: schema.DocDtls.No,
      DocTyp: schema.DocDtls.Typ,
      DocDt: schema.DocDtls.Dt,
      TotInvVal: schema.ValDtls.TotInvVal,
      ItemCnt: schema.ItemList.length,
      MainHsnCode: schema.ItemList[0]?.HsnCd || "",
      Irn: irn,
      IrnDt: ackDt,
      Mode: "SANDBOX_SIMULATED",
    };

    const signedQrCode = JSON.stringify(qrData);
    const signedInvoice = Buffer.from(JSON.stringify(schema), "utf8").toString("base64url");

    return {
      mode: this.mode,
      irn,
      ackNo,
      ackDt,
      signedInvoice,
      signedQrCode,
      authTokenSource: cacheStatus,
    };
  }

  async cancelIrn({
    businessEmail,
    irn,
    ackDt,
  }: {
    businessEmail: string;
    irn: string;
    ackDt: Date | string;
    reasonCode: string;
    remarks: string;
  }): Promise<CancelIrnResult> {
    await this.getSimulatedAuthToken(businessEmail);

    const ackTime = new Date(ackDt).getTime();
    if (!Number.isFinite(ackTime)) {
      throw new Error("Invalid acknowledgement timestamp for IRN cancellation.");
    }

    if (Date.now() - ackTime > TWENTY_FOUR_HOURS_MS) {
      const err = new Error(
        "IRP cancellation window (24 hours) has expired. Issue a Credit Note (CRN) instead."
      ) as Error & { statusCode?: number; errorCode?: string };
      err.statusCode = 409;
      err.errorCode = "2270";
      throw err;
    }

    return {
      mode: this.mode,
      irn,
      cancelledAt: new Date().toISOString(),
    };
  }
}

/**
 * Factory selector.
 * Swap `EINVOICE_PROVIDER=gsp` with real GSP credentials later — zero API route or UI changes needed.
 */
export function getEInvoiceProvider(): EInvoiceProvider {
  const providerMode = (process.env.EINVOICE_PROVIDER || "sandbox").trim().toLowerCase();
  if (providerMode === "gsp") {
    throw new Error(
      "Live GSP adapter is not configured yet. Set EINVOICE_PROVIDER=sandbox to use the local IRP simulator, or wire your GSP client credentials here."
    );
  }
  return new MockSandboxIRPProvider();
}
