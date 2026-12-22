import { Building2, FileCheck2, ShieldCheck } from "lucide-react";
import { numberToIndianWords, resolveStateByCode } from "@/src/utils/gstCodes";
import QrCodeImage from "./QrCodeImage";

interface PrintableItem {
  name?: string;
  unit?: string;
  uqc?: string;
  hsnCode?: string;
  quantity?: number;
  rate?: number;
  grossAmount?: number;
  discount?: number;
  taxableAmount?: number;
  amount?: number;
  gstRate?: number;
  cgstRate?: number;
  cgstAmount?: number;
  sgstRate?: number;
  sgstAmount?: number;
  igstRate?: number;
  igstAmount?: number;
  cessAmount?: number;
  totalItemValue?: number;
}

interface PrintableHSNRow {
  hsnCode?: string;
  gstRate?: number;
  taxableAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  cessAmount?: number;
  totalTax?: number;
}

export interface PrintableDocData {
  voucherNo?: string;
  date?: string | Date;
  docType?: string;
  supplyType?: string;
  reverseCharge?: string;
  placeOfSupply?: string;
  placeOfSupplyName?: string;
  notes?: string;
  company?: {
    name?: string;
    legalName?: string;
    gstin?: string;
    gstRegistered?: boolean;
    state?: string;
    stateCode?: string;
    city?: string;
    pincode?: string;
    address?: string;
    addressLine2?: string;
    phone?: string;
    contactEmail?: string;
    logoUrl?: string;
    authorizedSignatory?: string;
    bankDetails?: {
      bankName?: string;
      accountHolder?: string;
      accountNumber?: string;
      ifscCode?: string;
      branch?: string;
      upiId?: string;
    };
  };
  party?: {
    name?: string;
    legalName?: string;
    taxId?: string;
    address?: string;
    addressLine2?: string;
    city?: string;
    state?: string;
    stateCode?: string;
    pincode?: string;
    phone?: string;
    emailAddress?: string;
    paymentTerms?: string;
  };
  item?: PrintableItem;
  items?: PrintableItem[];
  hsnSummary?: PrintableHSNRow[];
  grossSubtotal?: number;
  discountTotal?: number;
  subtotal?: number;
  otherCharges?: number;
  roundOff?: number;
  tax?: number;
  taxBreakup?: {
    type?: string;
    cgst?: { rate?: number; amount?: number };
    sgst?: { rate?: number; amount?: number };
    igst?: { rate?: number; amount?: number };
    cess?: { rate?: number; amount?: number };
  };
  total?: number;
  eInvoice?: {
    requested?: boolean;
    status?: string;
    mode?: "SANDBOX_SIMULATED" | "LIVE_GSP";
    irn?: string;
    ackNo?: string;
    ackDt?: string | Date;
    signedQrCode?: string;
    cancelledAt?: string | Date;
    cancelReason?: string;
  };
}

function money(v?: number): string {
  return Number(v || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function PrintableDocument({
  type,
  doc,
}: {
  type: "Invoice" | "Bill";
  doc: PrintableDocData;
}) {
  const company = doc.company || {};
  const party = doc.party || {};
  const taxBreakup = doc.taxBreakup || {};
  const isGstDoc = Boolean(
    company.gstRegistered ||
      company.gstin ||
      (doc.tax && doc.tax > 0) ||
      (taxBreakup.type && taxBreakup.type !== "NONE")
  );

  // Support both multi-item Rule 46 docs and legacy single-item docs
  const items: PrintableItem[] =
    Array.isArray(doc.items) && doc.items.length > 0
      ? doc.items
      : doc.item
        ? [doc.item]
        : [];

  const sellerStateLabel = company.stateCode
    ? `${company.stateCode} — ${resolveStateByCode(company.stateCode)?.name || company.state || ""}`
    : company.state || "";
  const posLabel = doc.placeOfSupply
    ? `${doc.placeOfSupply} — ${doc.placeOfSupplyName || resolveStateByCode(doc.placeOfSupply)?.name || ""}`
    : doc.placeOfSupplyName || party.state || "";

  const headingLabel =
    type === "Invoice"
      ? isGstDoc
        ? "TAX INVOICE"
        : "COMMERCIAL INVOICE"
      : isGstDoc
        ? "PURCHASE BILL (GST)"
        : "PURCHASE BILL";

  const hasDiscounts = Number(doc.discountTotal || 0) > 0;
  const hasHSN = Array.isArray(doc.hsnSummary) && doc.hsnSummary.length > 0 && isGstDoc;
  const bank = company.bankDetails;
  const hasBank = Boolean(bank?.bankName || bank?.accountNumber || bank?.upiId);

  return (
    <div className="bg-white p-6 md:p-8 max-w-4xl mx-auto text-slate-900 print:p-0 print:m-0 text-[12px] leading-relaxed">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-start gap-6 border-b-2 border-slate-900 pb-5 mb-5">
        <div className="space-y-2 max-w-md">
          <div className="flex items-center gap-3">
            {company.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={company.logoUrl} className="h-12 w-auto object-contain" alt="Company Logo" />
            ) : (
              <div className="w-11 h-11 bg-[#192d23] text-[#dcebb2] flex items-center justify-center rounded-lg shrink-0">
                <Building2 className="w-6 h-6" />
              </div>
            )}
            <div>
              <h1 className="text-xl font-bold text-slate-900 leading-tight">
                {company.legalName || company.name || "Business Entity"}
              </h1>
              {company.legalName && company.name && company.legalName !== company.name && (
                <p className="text-[11px] text-slate-500">Trade name: {company.name}</p>
              )}
            </div>
          </div>

          <div className="text-[11px] text-slate-600 space-y-0.5">
            {(company.address || company.addressLine2) && (
              <p>
                {[company.address, company.addressLine2].filter(Boolean).join(", ")}
              </p>
            )}
            {(company.city || company.pincode || sellerStateLabel) && (
              <p>
                {[company.city, company.pincode].filter(Boolean).join(" - ")}
                {sellerStateLabel ? ` · ${sellerStateLabel}` : ""}
              </p>
            )}
            {company.gstin && (
              <p className="font-semibold text-slate-900">
                GSTIN: <span className="font-mono">{company.gstin}</span>
              </p>
            )}
            {(company.phone || company.contactEmail) && (
              <p>
                {[company.phone ? `Tel: ${company.phone}` : "", company.contactEmail || ""]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>
        </div>

        <div className="text-right space-y-1.5">
          <div className="inline-block px-3 py-1 rounded-md bg-[#192d23] text-[#dcebb2] text-[11px] font-bold tracking-wider">
            {headingLabel}
          </div>
          <div className="text-[11px] text-slate-600 space-y-0.5 pt-1">
            <p>
              <span className="text-slate-400">Invoice / Bill No:</span>{" "}
              <strong className="font-mono text-slate-900">{doc.voucherNo}</strong>
            </p>
            <p>
              <span className="text-slate-400">Date:</span>{" "}
              <strong className="text-slate-900">
                {doc.date
                  ? new Date(doc.date).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })
                  : "—"}
              </strong>
            </p>
            {doc.supplyType && (
              <p>
                <span className="text-slate-400">Supply type:</span>{" "}
                <strong className="text-slate-900">{doc.supplyType}</strong>
              </p>
            )}
            {posLabel && (
              <p>
                <span className="text-slate-400">Place of supply:</span>{" "}
                <strong className="text-slate-900">{posLabel}</strong>
              </p>
            )}
            <p>
              <span className="text-slate-400">Reverse charge:</span>{" "}
              <strong className="text-slate-900">{doc.reverseCharge === "Y" ? "Yes" : "No"}</strong>
            </p>
          </div>
        </div>
      </div>

      {/* e-Invoice IRN & QR Block (Phase 2 Sandbox / Live GSP) */}
      {type === "Invoice" && doc.eInvoice?.status && doc.eInvoice.status !== "NOT_APPLICABLE" && (
        <div
          className={`mb-4 px-3.5 py-3 rounded-lg border flex flex-wrap items-center justify-between gap-4 text-[11px] ${
            doc.eInvoice.status === "CANCELLED"
              ? "border-rose-200 bg-rose-50"
              : doc.eInvoice.mode === "SANDBOX_SIMULATED"
                ? "border-amber-200 bg-amber-50/70"
                : "border-emerald-200 bg-emerald-50"
          }`}
        >
          <div className="space-y-1 flex-1 min-w-[220px]">
            <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
              <FileCheck2 className="w-4 h-4 text-emerald-700" />
              <span>
                {doc.eInvoice.status === "GENERATED"
                  ? "e-Invoice IRN Generated"
                  : doc.eInvoice.status === "CANCELLED"
                    ? "e-Invoice IRN Cancelled"
                    : doc.eInvoice.status === "READY"
                      ? "Ready for GST Portal e-Invoice (not yet submitted)"
                      : "e-Invoice skipped for this B2B sale"}
              </span>
              {doc.eInvoice.mode === "SANDBOX_SIMULATED" && (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-amber-200/80 text-amber-950">
                  Sandbox / Simulated — Not Govt Registered
                </span>
              )}
            </div>

            {doc.eInvoice.irn && (
              <p className="font-mono text-[10px] text-slate-800 break-all">
                <strong>IRN:</strong> {doc.eInvoice.irn}
              </p>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[10px] text-slate-700 font-mono">
              {doc.eInvoice.ackNo && (
                <span>
                  <strong>Ack No:</strong> {doc.eInvoice.ackNo}
                </span>
              )}
              {doc.eInvoice.ackDt && (
                <span>
                  <strong>Ack Dt:</strong>{" "}
                  {new Date(doc.eInvoice.ackDt).toLocaleString("en-IN")}
                </span>
              )}
              {doc.eInvoice.status === "CANCELLED" && doc.eInvoice.cancelReason && (
                <span className="text-rose-800">
                  <strong>Reason:</strong> {doc.eInvoice.cancelReason}
                </span>
              )}
            </div>
          </div>

          {doc.eInvoice.signedQrCode && (
            <div className="text-center">
              <QrCodeImage value={doc.eInvoice.signedQrCode} size={96} />
              <p className="text-[9px] text-slate-500 mt-0.5">Scan IRN payload</p>
            </div>
          )}
        </div>
      )}

      {/* Counterparty */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            {type === "Invoice" ? "Billed to (Buyer)" : "Purchased from (Supplier)"}
          </p>
          <p className="text-sm font-bold text-slate-900">{party.legalName || party.name || "Cash"}</p>
          <div className="text-[11px] text-slate-600 space-y-0.5 mt-1">
            {party.address && <p>{party.address}</p>}
            {(party.city || party.pincode || party.state) && (
              <p>
                {[party.city, party.pincode, party.state].filter(Boolean).join(", ")}
              </p>
            )}
            {party.taxId && (
              <p className="font-semibold text-slate-900">
                GSTIN: <span className="font-mono">{party.taxId}</span>
              </p>
            )}
            {party.paymentTerms && <p>Terms: {party.paymentTerms.replace(/_/g, " ")}</p>}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 p-3.5 flex flex-col justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Tax regime
            </p>
            <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              {!isGstDoc
                ? "Non-GST commercial bill"
                : taxBreakup.type === "CGST_SGST"
                  ? "Intra-state (CGST + SGST)"
                  : taxBreakup.type === "IGST"
                    ? "Inter-state (IGST)"
                    : "Nil / Exempt / Zero-rated"}
            </p>
          </div>
          {doc.notes && (
            <p className="text-[11px] text-slate-500 mt-2 border-t border-slate-100 pt-2">
              Note: {doc.notes}
            </p>
          )}
        </div>
      </div>

      {/* Multi-item Table */}
      <div className="overflow-x-auto border border-slate-300 rounded-lg mb-5">
        <table className="w-full text-left border-collapse text-[11px]">
          <thead className="bg-slate-900 text-white">
            <tr>
              <th className="px-2.5 py-2.5 w-8 text-center">#</th>
              <th className="px-2.5 py-2.5">Description of goods / services</th>
              {isGstDoc && <th className="px-2.5 py-2.5 text-center">HSN/SAC</th>}
              <th className="px-2.5 py-2.5 text-right">Qty</th>
              <th className="px-2.5 py-2.5 text-right">Rate (₹)</th>
              {hasDiscounts && <th className="px-2.5 py-2.5 text-right">Disc. (₹)</th>}
              <th className="px-2.5 py-2.5 text-right">Taxable (₹)</th>
              {isGstDoc && <th className="px-2.5 py-2.5 text-right">GST %</th>}
              <th className="px-2.5 py-2.5 text-right">Total (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((it, idx) => {
              const taxable = it.taxableAmount ?? it.amount ?? 0;
              const lineTotal = it.totalItemValue ?? taxable;
              return (
                <tr key={idx} className="align-top">
                  <td className="px-2.5 py-2 text-center text-slate-500 tabular-nums">{idx + 1}</td>
                  <td className="px-2.5 py-2">
                    <div className="font-semibold text-slate-900 capitalize">{it.name}</div>
                  </td>
                  {isGstDoc && (
                    <td className="px-2.5 py-2 text-center font-mono text-slate-700">
                      {it.hsnCode || "—"}
                    </td>
                  )}
                  <td className="px-2.5 py-2 text-right tabular-nums whitespace-nowrap">
                    {it.quantity} {it.uqc || it.unit}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{money(it.rate)}</td>
                  {hasDiscounts && (
                    <td className="px-2.5 py-2 text-right tabular-nums">{money(it.discount)}</td>
                  )}
                  <td className="px-2.5 py-2 text-right tabular-nums">{money(taxable)}</td>
                  {isGstDoc && (
                    <td className="px-2.5 py-2 text-right tabular-nums">{it.gstRate ?? 0}%</td>
                  )}
                  <td className="px-2.5 py-2 text-right font-semibold tabular-nums text-slate-900">
                    {money(lineTotal)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Totals & Tax Summary */}
      <div className="grid grid-cols-1 md:grid-cols-[1.2fr_0.8fr] gap-5 items-start mb-5">
        <div className="space-y-3">
          {/* HSN Summary Table */}
          {hasHSN && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="bg-slate-100 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                HSN / SAC tax summary
              </div>
              <table className="w-full text-[10px] border-collapse">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-2.5 py-1.5 text-left">HSN/SAC</th>
                    <th className="px-2.5 py-1.5 text-right">Taxable</th>
                    {taxBreakup.type === "CGST_SGST" ? (
                      <>
                        <th className="px-2.5 py-1.5 text-right">CGST</th>
                        <th className="px-2.5 py-1.5 text-right">SGST</th>
                      </>
                    ) : (
                      <th className="px-2.5 py-1.5 text-right">IGST</th>
                    )}
                    <th className="px-2.5 py-1.5 text-right">Total tax</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {doc.hsnSummary!.map((h, i) => (
                    <tr key={i}>
                      <td className="px-2.5 py-1.5 font-mono">{h.hsnCode || "—"}</td>
                      <td className="px-2.5 py-1.5 text-right">₹{money(h.taxableAmount)}</td>
                      {taxBreakup.type === "CGST_SGST" ? (
                        <>
                          <td className="px-2.5 py-1.5 text-right">₹{money(h.cgstAmount)}</td>
                          <td className="px-2.5 py-1.5 text-right">₹{money(h.sgstAmount)}</td>
                        </>
                      ) : (
                        <td className="px-2.5 py-1.5 text-right">₹{money(h.igstAmount)}</td>
                      )}
                      <td className="px-2.5 py-1.5 text-right font-semibold">₹{money(h.totalTax)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Amount in words */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Amount chargeable (in words)
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5">
              {numberToIndianWords(Number(doc.total || 0))}
            </p>
          </div>
        </div>

        {/* Right Totals Box */}
        <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5 tabular-nums">
          <div className="flex justify-between text-slate-600">
            <span>Taxable value</span>
            <span>₹{money(doc.subtotal)}</span>
          </div>
          {taxBreakup.cgst?.amount ? (
            <div className="flex justify-between text-slate-600">
              <span>CGST</span>
              <span>₹{money(taxBreakup.cgst.amount)}</span>
            </div>
          ) : null}
          {taxBreakup.sgst?.amount ? (
            <div className="flex justify-between text-slate-600">
              <span>SGST</span>
              <span>₹{money(taxBreakup.sgst.amount)}</span>
            </div>
          ) : null}
          {taxBreakup.igst?.amount ? (
            <div className="flex justify-between text-slate-600">
              <span>IGST</span>
              <span>₹{money(taxBreakup.igst.amount)}</span>
            </div>
          ) : null}
          {taxBreakup.cess?.amount ? (
            <div className="flex justify-between text-slate-600">
              <span>Cess</span>
              <span>₹{money(taxBreakup.cess.amount)}</span>
            </div>
          ) : null}
          {doc.otherCharges ? (
            <div className="flex justify-between text-slate-600">
              <span>Other charges</span>
              <span>₹{money(doc.otherCharges)}</span>
            </div>
          ) : null}
          {doc.roundOff ? (
            <div className="flex justify-between text-slate-500">
              <span>Round off</span>
              <span>
                {doc.roundOff >= 0 ? "+" : ""}₹{money(doc.roundOff)}
              </span>
            </div>
          ) : null}
          <div className="border-t-2 border-slate-900 pt-2 mt-2 flex justify-between items-baseline">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-900">Grand total</span>
            <span className="text-lg font-bold text-slate-900">₹{money(doc.total)}</span>
          </div>
        </div>
      </div>

      {/* Bank details & Signatory */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-slate-200 pt-4 mt-4 items-end">
        <div className="text-[11px] text-slate-600 space-y-0.5">
          {hasBank ? (
            <>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Bank / Payment details
              </p>
              {bank?.bankName && <p>Bank: <strong className="text-slate-900">{bank.bankName}</strong>{bank.branch ? ` (${bank.branch})` : ""}</p>}
              {bank?.accountHolder && <p>A/c Holder: {bank.accountHolder}</p>}
              {bank?.accountNumber && <p>A/c No: <span className="font-mono text-slate-900">{bank.accountNumber}</span></p>}
              {bank?.ifscCode && <p>IFSC: <span className="font-mono text-slate-900">{bank.ifscCode}</span></p>}
              {bank?.upiId && <p>UPI: <span className="font-mono text-slate-900">{bank.upiId}</span></p>}
            </>
          ) : (
            <p className="text-[10px] text-slate-400">
              Computer-generated invoice issued via Solicio. Subject to seller jurisdiction.
            </p>
          )}
        </div>

        <div className="text-right">
          <p className="text-[10px] text-slate-500">
            For <strong className="text-slate-900">{company.legalName || company.name || "Seller"}</strong>
          </p>
          <div className="h-10" />
          <div className="inline-block border-t border-slate-400 pt-1 min-w-[180px] text-center">
            <p className="text-[11px] font-semibold text-slate-900">
              {company.authorizedSignatory || "Authorized Signatory"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
