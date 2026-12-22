"use client";

import { useState } from "react";
import axios from "axios";
import Link from "next/link";
import { ArrowLeft, Ban, Copy, FileCheck2, Printer, ShieldCheck } from "lucide-react";
import PrintableDocument, { type PrintableDocData } from "./PrintableDocument";
import PersistentErrorPanel from "@/src/components/ui/PersistentErrorPanel";
import type { PrintSettings } from "@/src/utils/printSettings";
import {
  explainApiError,
  explainNicIssue,
  type ExplainedIssue,
  type RawValidationIssue,
} from "@/src/utils/errorExplainer";

interface StandaloneInvoiceViewProps {
  email: string;
  voucherNo: string;
  initialDoc: PrintableDocData;
  printSettings: PrintSettings;
}

export default function StandaloneInvoiceView({
  email,
  voucherNo,
  initialDoc,
  printSettings,
}: StandaloneInvoiceViewProps) {
  const [doc, setDoc] = useState<PrintableDocData>(initialDoc);
  const [busy, setBusy] = useState<"generate" | "cancel" | null>(null);
  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("2");
  const [cancelRemarks, setCancelRemarks] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [issues, setIssues] = useState<ExplainedIssue[]>([]);
  const [heading, setHeading] = useState<string | undefined>(undefined);

  const irnStatus = doc.eInvoice?.status || "NOT_APPLICABLE";
  const isSimulated = doc.eInvoice?.mode !== "LIVE_GSP";

  const handleGenerate = async () => {
    setBusy("generate");
    setIssues([]);
    setNotice(null);
    setHeading(undefined);
    try {
      const res = await axios.post("/api/einvoice/generate", { email, voucherNo });
      if (res.data?.document) setDoc(res.data.document);
      setNotice(
        res.data?.duplicate
          ? "IRN already registered for this invoice (code 2150)."
          : "Sandbox IRN & QR code generated (demo only — not filed with GST Portal)."
      );
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as {
          error?: string;
          errorCode?: string;
          issues?: RawValidationIssue[];
        } | undefined;
        if (data?.issues?.length) {
          setIssues(data.issues.map(explainNicIssue));
          setHeading("e-Invoice blocked — fix these required GST portal fields");
        } else {
          setIssues([
            explainApiError({
              message: data?.error,
              status: err.response?.status,
              errorCode: data?.errorCode,
              context: "generating e-Invoice",
            }),
          ]);
          setHeading("Could not generate e-Invoice");
        }
      } else {
        setIssues([explainApiError({ context: "generating e-Invoice" })]);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleCancel = async () => {
    setBusy("cancel");
    setIssues([]);
    setNotice(null);
    try {
      const res = await axios.post("/api/einvoice/cancel", {
        email,
        voucherNo,
        reasonCode: cancelReason,
        remarks: cancelRemarks,
      });
      if (res.data?.document) setDoc(res.data.document);
      setShowCancel(false);
      setNotice("Sandbox IRN cancelled.");
    } catch (err: unknown) {
      const data = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string; errorCode?: string } | undefined)
        : undefined;
      setIssues([
        explainApiError({
          message: data?.error,
          status: axios.isAxiosError(err) ? err.response?.status : undefined,
          errorCode: data?.errorCode,
          context: "cancelling IRN",
        }),
      ]);
      setHeading("IRN cancellation could not be completed");
    } finally {
      setBusy(null);
    }
  };

  const handleCopyIrn = async () => {
    if (!doc.eInvoice?.irn) return;
    try {
      await navigator.clipboard.writeText(doc.eInvoice.irn);
      setNotice("IRN copied to clipboard.");
    } catch {
      setNotice("Could not copy IRN.");
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-8 space-y-4">
      <div
        data-no-print="true"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft size={14} />
            Dashboard
          </Link>

          {isSimulated && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
              <ShieldCheck size={12} />
              Sandbox Demo — Not filed with GST Portal
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {doc.eInvoice?.irn && (
            <button
              type="button"
              onClick={handleCopyIrn}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Copy size={14} />
              Copy IRN
            </button>
          )}

          {irnStatus !== "GENERATED" && irnStatus !== "CANCELLED" && (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#26543d] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
            >
              <FileCheck2 size={14} />
              {busy === "generate" ? "Generating…" : "Generate e-Invoice (Sandbox)"}
            </button>
          )}

          {irnStatus === "GENERATED" && (
            <button
              type="button"
              onClick={() => setShowCancel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Ban size={14} />
              Cancel IRN (24h)
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer size={14} />
            Print / PDF
          </button>
        </div>
      </div>

      {notice && (
        <div
          data-no-print="true"
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
        >
          {notice}
        </div>
      )}

      {showCancel && (
        <div
          data-no-print="true"
          className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-rose-900">
            Cancel Sandbox IRN (allowed within 24 hours of acknowledgement)
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <select
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="1">1 — Duplicate</option>
              <option value="2">2 — Data entry mistake</option>
              <option value="3">3 — Order cancelled</option>
              <option value="4">4 — Others</option>
            </select>
            <input
              type="text"
              value={cancelRemarks}
              onChange={(e) => setCancelRemarks(e.target.value)}
              placeholder="Cancellation remarks (optional)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowCancel(false)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Keep IRN
            </button>
            <button
              type="button"
              onClick={handleCancel}
              disabled={busy !== null}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {busy === "cancel" ? "Cancelling…" : "Confirm cancel IRN"}
            </button>
          </div>
        </div>
      )}

      {issues.length > 0 && (
        <div data-no-print="true">
          <PersistentErrorPanel
            heading={heading}
            issues={issues}
            onDismiss={() => {
              setIssues([]);
              setHeading(undefined);
            }}
          />
        </div>
      )}

      <div className="rounded-xl bg-white shadow-sm border border-slate-200 overflow-hidden">
        <PrintableDocument type="Invoice" doc={doc} printSettings={printSettings} />
      </div>
    </div>
  );
}
