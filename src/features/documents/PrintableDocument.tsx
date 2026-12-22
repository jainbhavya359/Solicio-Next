import { Building2, FileCheck2 } from "lucide-react";
import { numberToIndianWords, resolveStateByCode } from "@/src/utils/gstCodes";
import {
  DEFAULT_PRINT_SETTINGS,
  MULTI_COPY_LABELS,
  normalizePrintSettings,
  type PrintSettings,
} from "@/src/utils/printSettings";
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
  eWayBill?: {
    status?: string;
    mode?: "SANDBOX_SIMULATED" | "LIVE_GSP";
    ewbNo?: string;
    ewbDt?: string | Date;
    ewbValidTill?: string | Date;
    transMode?: string;
    distanceKm?: number;
    transporterId?: string;
    transporterName?: string;
    transDocNo?: string;
    vehicleNo?: string;
    vehicleType?: string;
    cancelReason?: string;
  };
}

function money(v?: number): string {
  return Number(v || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function ThermalReceipt({
  type,
  doc,
  settings,
  copyTitle,
}: {
  type: "Invoice" | "Bill";
  doc: PrintableDocData;
  settings: PrintSettings;
  copyTitle: string;
}) {
  const company = doc.company || {};
  const party = doc.party || {};
  const taxBreakup = doc.taxBreakup || {};
  const items: PrintableItem[] =
    Array.isArray(doc.items) && doc.items.length > 0 ? doc.items : doc.item ? [doc.item] : [];

  return (
    <div
      className="bg-white text-slate-900 mx-auto p-3 font-mono text-[10px] leading-snug border border-dashed border-slate-400 print:border-0"
      style={{ maxWidth: 300 }}
    >
      <div className="text-center border-b border-dashed border-slate-500 pb-2 mb-2">
        <p className="text-[8.5px] uppercase tracking-wider text-slate-500">{copyTitle}</p>
        <h1 className="text-[13px] font-bold text-slate-900">
          {company.legalName || company.name || "Business"}
        </h1>
        {company.address && <p>{company.address}</p>}
        {(company.city || company.pincode) && (
          <p>{[company.city, company.pincode].filter(Boolean).join(" - ")}</p>
        )}
        {settings.showSellerGstin && company.gstin && <p className="font-semibold">GSTIN: {company.gstin}</p>}
        {company.phone && <p>Tel: {company.phone}</p>}
      </div>

      <div className="border-b border-dashed border-slate-400 pb-1.5 mb-1.5 space-y-0.5">
        <div className="flex justify-between">
          <span>{type === "Invoice" ? "Inv:" : "Bill:"}</span>
          <strong>{doc.voucherNo}</strong>
        </div>
        <div className="flex justify-between">
          <span>Date:</span>
          <span>{doc.date ? new Date(doc.date).toLocaleDateString("en-IN") : "—"}</span>
        </div>
        <div className="flex justify-between">
          <span>{type === "Invoice" ? "Cust:" : "Supp:"}</span>
          <span className="truncate max-w-[170px]">{party.name || "Cash"}</span>
        </div>
        {settings.showBuyerGstin && party.taxId && (
          <div className="flex justify-between">
            <span>GSTIN:</span>
            <span>{party.taxId}</span>
          </div>
        )}
      </div>

      <div className="border-b border-dashed border-slate-500 pb-1.5 mb-1.5">
        <div className="flex justify-between font-bold border-b border-slate-300 pb-1 mb-1">
          <span>Item</span>
          <span>Qty × Rate</span>
          <span>Amt</span>
        </div>
        {items.map((it, idx) => (
          <div key={idx} className="mb-1">
            <div className="font-semibold capitalize">{it.name}</div>
            <div className="flex justify-between text-[9.5px] text-slate-700">
              <span>{settings.showTaxColumns && it.hsnCode ? `HSN ${it.hsnCode}` : ""}</span>
              <span>
                {it.quantity} × {money(it.rate)}
              </span>
              <span className="font-semibold text-slate-900">
                {money(it.totalItemValue ?? it.taxableAmount ?? it.amount)}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-0.5 border-b border-dashed border-slate-500 pb-2 mb-2">
        <div className="flex justify-between"><span>Taxable</span><span>₹{money(doc.subtotal)}</span></div>
        {taxBreakup.cgst?.amount ? <div className="flex justify-between"><span>CGST</span><span>₹{money(taxBreakup.cgst.amount)}</span></div> : null}
        {taxBreakup.sgst?.amount ? <div className="flex justify-between"><span>SGST</span><span>₹{money(taxBreakup.sgst.amount)}</span></div> : null}
        {taxBreakup.igst?.amount ? <div className="flex justify-between"><span>IGST</span><span>₹{money(taxBreakup.igst.amount)}</span></div> : null}
        {doc.roundOff ? <div className="flex justify-between"><span>Round Off</span><span>₹{money(doc.roundOff)}</span></div> : null}
        <div className="flex justify-between text-[12px] font-bold pt-1 border-t border-slate-400">
          <span>TOTAL</span>
          <span>₹{money(doc.total)}</span>
        </div>
      </div>

      {settings.showAmountInWords && (
        <p className="text-[8.5px] text-center mb-2">{numberToIndianWords(Number(doc.total || 0))}</p>
      )}

      {settings.showQrCode && doc.eInvoice?.signedQrCode && (
        <div className="flex flex-col items-center my-2">
          <QrCodeImage value={doc.eInvoice.signedQrCode} size={90} />
          {doc.eInvoice.mode === "SANDBOX_SIMULATED" && (
            <p className="text-[8px] mt-0.5 font-semibold">
              SANDBOX / SIMULATED — NOT FILED WITH GST PORTAL
            </p>
          )}
        </div>
      )}

      {settings.footerNote && (
        <p className="text-center text-[8.5px] text-slate-500 mt-1">{settings.footerNote}</p>
      )}
    </div>
  );
}

function SingleCopySheet({
  type,
  doc,
  settings,
  copyTitle,
}: {
  type: "Invoice" | "Bill";
  doc: PrintableDocData;
  settings: PrintSettings;
  copyTitle: string;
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
  const showTax = isGstDoc && settings.showTaxColumns;
  const items: PrintableItem[] =
    Array.isArray(doc.items) && doc.items.length > 0 ? doc.items : doc.item ? [doc.item] : [];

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
        ? "PURCHASE BILL"
        : "PURCHASE VOUCHER";

  const hasDiscounts = Number(doc.discountTotal || 0) > 0;
  const hasHSN = settings.showHsnSummary && Array.isArray(doc.hsnSummary) && doc.hsnSummary.length > 0 && isGstDoc;
  const bank = company.bankDetails;
  const hasBank = settings.showBankDetails && Boolean(bank?.bankName || bank?.accountNumber || bank?.upiId);

  const isModern = settings.template === "MODERN";
  const isSimple = settings.template === "SIMPLE";
  const isA5 = settings.paperSize === "A5";

  const outerFrameClass = isClassicFrame(settings.template);
  const accentHeaderClass = isModern
    ? "bg-[#192d23] text-[#dcebb2] border-b border-[#192d23]"
    : isSimple
      ? "bg-white text-slate-900 border-b border-slate-400"
      : "bg-slate-100 text-slate-900 border-b border-slate-800";
  const borderClass = isSimple ? "border-slate-300" : isModern ? "border-slate-200" : "border-slate-800";

  return (
    <div
      className={`bg-white text-slate-900 mx-auto ${isA5 ? "text-[9.5px]" : "text-[11px]"} leading-snug ${outerFrameClass}`}
    >
      {/* Top Title Bar */}
      <div className={`flex items-center justify-between px-4 py-2 ${accentHeaderClass}`}>
        <span className="text-[11px] font-bold tracking-widest uppercase">{headingLabel}</span>
        <span className="text-[9.5px] font-medium uppercase tracking-wider opacity-85">{copyTitle}</span>
      </div>

      {/* Seller Info + Invoice Metadata */}
      <div className={`grid grid-cols-1 sm:grid-cols-[1.35fr_0.95fr] border-b ${borderClass}`} data-print-avoid-break="true">
        <div className={`p-3.5 sm:border-r border-b sm:border-b-0 ${borderClass} space-y-1`}>
          <div className="flex items-center gap-2.5">
            {settings.showLogo &&
              (company.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={company.logoUrl} className={`${isA5 ? "h-8" : "h-10"} w-auto object-contain`} alt="Company Logo" />
              ) : (
                <div className={`${isA5 ? "w-8 h-8" : "w-9 h-9"} border ${borderClass} bg-slate-100 text-slate-900 flex items-center justify-center rounded shrink-0`}>
                  <Building2 className="w-4 h-4" />
                </div>
              ))}
            <div>
              <h1 className={`${isA5 ? "text-sm" : "text-base"} font-bold text-slate-900 leading-tight`}>
                {company.legalName || company.name || "Business Entity"}
              </h1>
              {company.legalName && company.name && company.legalName !== company.name && (
                <p className="text-[10px] text-slate-600">Trade Name: {company.name}</p>
              )}
            </div>
          </div>

          <div className="text-[10px] text-slate-700 space-y-0.5 pt-1">
            {(company.address || company.addressLine2) && (
              <p>{[company.address, company.addressLine2].filter(Boolean).join(", ")}</p>
            )}
            {(company.city || company.pincode || sellerStateLabel) && (
              <p>
                {[company.city, company.pincode].filter(Boolean).join(" - ")}
                {sellerStateLabel ? ` · State: ${sellerStateLabel}` : ""}
              </p>
            )}
            {settings.showSellerGstin && company.gstin && (
              <p className="text-slate-900">
                <strong>GSTIN/UIN:</strong>{" "}
                <span className="font-mono font-semibold">{company.gstin}</span>
              </p>
            )}
            {(company.phone || company.contactEmail) && (
              <p>
                {[company.phone ? `Phone: ${company.phone}` : "", company.contactEmail ? `Email: ${company.contactEmail}` : ""]
                  .filter(Boolean)
                  .join("  |  ")}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 text-[10px]">
          <div className="p-2 border-r border-b border-slate-200">
            <p className="text-[8.5px] font-semibold uppercase tracking-wider text-slate-500">
              {type === "Invoice" ? "Invoice No." : "Bill / Voucher No."}
            </p>
            <p className="font-mono font-bold text-slate-900 mt-0.5 break-all">{doc.voucherNo}</p>
          </div>
          <div className="p-2 border-b border-slate-200">
            <p className="text-[8.5px] font-semibold uppercase tracking-wider text-slate-500">Dated</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {doc.date
                ? new Date(doc.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                : "—"}
            </p>
          </div>
          <div className="p-2 border-r border-b border-slate-200">
            <p className="text-[8.5px] font-semibold uppercase tracking-wider text-slate-500">Supply Type</p>
            <p className="font-semibold text-slate-900 mt-0.5">{doc.supplyType || "B2C"}</p>
          </div>
          <div className="p-2 border-b border-slate-200">
            <p className="text-[8.5px] font-semibold uppercase tracking-wider text-slate-500">Reverse Charge</p>
            <p className="font-semibold text-slate-900 mt-0.5">{doc.reverseCharge === "Y" ? "Yes (RCM)" : "No"}</p>
          </div>
          <div className="p-2 border-r border-slate-200">
            <p className="text-[8.5px] font-semibold uppercase tracking-wider text-slate-500">Place of Supply</p>
            <p className="font-semibold text-slate-900 mt-0.5">{posLabel || "—"}</p>
          </div>
          <div className="p-2">
            <p className="text-[8.5px] font-semibold uppercase tracking-wider text-slate-500">Payment Terms</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {party.paymentTerms ? party.paymentTerms.replace(/_/g, " ") : "Immediate"}
            </p>
          </div>
        </div>
      </div>

      {/* e-Invoice IRN & QR */}
      {settings.showQrCode && type === "Invoice" && doc.eInvoice?.status && doc.eInvoice.status !== "NOT_APPLICABLE" && (
        <div
          data-print-avoid-break="true"
          className={`px-3.5 py-2 border-b ${borderClass} bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-[10px]`}
        >
          <div className="space-y-0.5 flex-1 min-w-[200px]">
            <div className="flex flex-wrap items-center gap-2 font-bold text-slate-900">
              <FileCheck2 className="w-3.5 h-3.5 text-slate-800" />
              <span>
                {doc.eInvoice.status === "GENERATED"
                  ? "e-Invoice Registered (IRN)"
                  : doc.eInvoice.status === "CANCELLED"
                    ? "e-Invoice IRN Cancelled"
                    : doc.eInvoice.status === "READY"
                      ? "Marked Ready for GST Portal e-Invoice"
                      : "e-Invoice Skipped"}
              </span>
              {doc.eInvoice.mode === "SANDBOX_SIMULATED" && (
                <span className="px-1.5 py-0.5 rounded border border-slate-700 text-[8px] font-bold uppercase tracking-wider text-slate-800">
                  Sandbox / Simulated — Not filed with GST Portal
                </span>
              )}
            </div>
            {doc.eInvoice.irn && (
              <p className="font-mono text-[9px] text-slate-800 break-all">
                <strong>IRN:</strong> {doc.eInvoice.irn}
              </p>
            )}
            <div className="flex flex-wrap gap-x-4 text-[9px] text-slate-700 font-mono">
              {doc.eInvoice.ackNo && <span><strong>Ack No:</strong> {doc.eInvoice.ackNo}</span>}
              {doc.eInvoice.ackDt && <span><strong>Ack Dt:</strong> {new Date(doc.eInvoice.ackDt).toLocaleString("en-IN")}</span>}
              {doc.eInvoice.status === "CANCELLED" && doc.eInvoice.cancelReason && (
                <span className="font-semibold"><strong>Cancel Reason:</strong> {doc.eInvoice.cancelReason}</span>
              )}
            </div>
          </div>
          {doc.eInvoice.signedQrCode && (
            <QrCodeImage value={doc.eInvoice.signedQrCode} size={isA5 ? 64 : 80} />
          )}
        </div>
      )}

      {/* E-Way Bill Summary */}
      {type === "Invoice" && doc.eWayBill?.status && doc.eWayBill.status !== "NOT_GENERATED" && (
        <div
          data-print-avoid-break="true"
          className="mt-2 p-2.5 border border-slate-300 bg-slate-50/70 rounded text-[9px] text-slate-800"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <span className="font-bold uppercase tracking-wide">
              E-Way Bill ({doc.eWayBill.status === "CANCELLED" ? "Cancelled" : "Active"})
            </span>
            {doc.eWayBill.mode === "SANDBOX_SIMULATED" && (
              <span className="px-1.5 py-0.5 rounded border border-slate-700 text-[8px] font-bold uppercase tracking-wider">
                Sandbox / Simulated
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 font-mono">
            {doc.eWayBill.ewbNo && (
              <span><strong>EWB No:</strong> {doc.eWayBill.ewbNo}</span>
            )}
            {doc.eWayBill.distanceKm && (
              <span><strong>Distance:</strong> {doc.eWayBill.distanceKm} km</span>
            )}
            {doc.eWayBill.vehicleNo && (
              <span><strong>Vehicle:</strong> {doc.eWayBill.vehicleNo}</span>
            )}
            {doc.eWayBill.transDocNo && (
              <span><strong>Doc No:</strong> {doc.eWayBill.transDocNo}</span>
            )}
            {doc.eWayBill.ewbValidTill && doc.eWayBill.status === "GENERATED" && (
              <span>
                <strong>Valid till:</strong>{" "}
                {new Date(doc.eWayBill.ewbValidTill).toLocaleString("en-IN")}
              </span>
            )}
            {doc.eWayBill.status === "CANCELLED" && doc.eWayBill.cancelReason && (
              <span><strong>Reason:</strong> {doc.eWayBill.cancelReason}</span>
            )}
          </div>
        </div>
      )}

      {/* Buyer / Supplier */}
      <div className={`grid grid-cols-1 sm:grid-cols-[1.35fr_0.95fr] border-b ${borderClass}`} data-print-avoid-break="true">
        <div className={`p-3 sm:border-r border-b sm:border-b-0 ${borderClass}`}>
          <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
            {type === "Invoice" ? "Buyer (Bill To)" : "Supplier (Bill From)"}
          </p>
          <p className="text-[12px] font-bold text-slate-900">{party.legalName || party.name || "Cash"}</p>
          <div className="text-[10px] text-slate-700 space-y-0.5 mt-0.5">
            {party.address && <p>{party.address}</p>}
            {(party.city || party.pincode || party.state) && (
              <p>{[party.city, party.pincode, party.state].filter(Boolean).join(", ")}</p>
            )}
            {settings.showBuyerGstin && party.taxId && (
              <p className="text-slate-900">
                <strong>GSTIN/UIN:</strong>{" "}
                <span className="font-mono font-semibold">{party.taxId}</span>
              </p>
            )}
          </div>
        </div>

        <div className="p-3 flex flex-col justify-between text-[10px]">
          <div>
            <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">Tax Regime</p>
            <p className="font-semibold text-slate-900">
              {!isGstDoc
                ? "Non-GST Commercial Bill"
                : taxBreakup.type === "CGST_SGST"
                  ? "Intra-State Supply (CGST + SGST)"
                  : taxBreakup.type === "IGST"
                    ? "Inter-State Supply (IGST)"
                    : "Nil / Exempt / Zero-Rated"}
            </p>
          </div>
          {settings.showRemarks && doc.notes && (
            <p className="text-[9.5px] text-slate-600 mt-1.5 pt-1.5 border-t border-slate-200">
              <strong>Remarks:</strong> {doc.notes}
            </p>
          )}
        </div>
      </div>

      {/* Line Items */}
      <table className={`w-full text-left border-collapse border-b ${borderClass}`}>
        <thead>
          <tr className={`${isSimple ? "bg-white" : "bg-slate-100"} border-b ${borderClass} text-slate-900`}>
            <th className="px-2 py-1.5 border-r border-slate-300 text-center w-8">#</th>
            <th className="px-2.5 py-1.5 border-r border-slate-300">Description of Goods / Services</th>
            {showTax && <th className="px-2 py-1.5 border-r border-slate-300 text-center w-16">HSN/SAC</th>}
            <th className="px-2 py-1.5 border-r border-slate-300 text-right w-18">Qty</th>
            <th className="px-2 py-1.5 border-r border-slate-300 text-right w-20">Rate (₹)</th>
            {hasDiscounts && <th className="px-2 py-1.5 border-r border-slate-300 text-right w-16">Disc.</th>}
            <th className="px-2 py-1.5 border-r border-slate-300 text-right w-22">Taxable</th>
            {showTax && <th className="px-2 py-1.5 border-r border-slate-300 text-right w-12">GST</th>}
            <th className="px-2.5 py-1.5 text-right w-24">Total (₹)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {items.map((it, idx) => {
            const taxable = it.taxableAmount ?? it.amount ?? 0;
            const lineTotal = it.totalItemValue ?? taxable;
            return (
              <tr key={idx} className="align-top">
                <td className="px-2 py-1.5 border-r border-slate-200 text-center text-slate-600 tabular-nums">{idx + 1}</td>
                <td className="px-2.5 py-1.5 border-r border-slate-200 font-semibold text-slate-900 capitalize">{it.name}</td>
                {showTax && (
                  <td className="px-2 py-1.5 border-r border-slate-200 text-center font-mono text-slate-700">{it.hsnCode || "—"}</td>
                )}
                <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums whitespace-nowrap">
                  {it.quantity} {it.uqc || it.unit}
                </td>
                <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums">{money(it.rate)}</td>
                {hasDiscounts && (
                  <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums">{money(it.discount)}</td>
                )}
                <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums">{money(taxable)}</td>
                {showTax && (
                  <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums">{it.gstRate ?? 0}%</td>
                )}
                <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums text-slate-900">{money(lineTotal)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* HSN Summary + Words | Totals */}
      <div className={`grid grid-cols-1 sm:grid-cols-[1.3fr_0.9fr] border-b ${borderClass}`} data-print-avoid-break="true">
        <div className={`sm:border-r border-b sm:border-b-0 ${borderClass} flex flex-col justify-between`}>
          {hasHSN ? (
            <div>
              <div className="px-3 py-1 bg-slate-100 border-b border-slate-300 text-[9px] font-bold uppercase tracking-wider text-slate-700">
                HSN / SAC Tax Summary
              </div>
              <table className="w-full text-[9.5px] border-collapse border-b border-slate-200">
                <thead className="text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-2 py-1 text-left">HSN/SAC</th>
                    <th className="px-2 py-1 text-right">Rate</th>
                    <th className="px-2 py-1 text-right">Taxable</th>
                    {taxBreakup.type === "CGST_SGST" ? (
                      <>
                        <th className="px-2 py-1 text-right">CGST</th>
                        <th className="px-2 py-1 text-right">SGST</th>
                      </>
                    ) : (
                      <th className="px-2 py-1 text-right">IGST</th>
                    )}
                    <th className="px-2 py-1 text-right">Tax</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {doc.hsnSummary!.map((h, i) => (
                    <tr key={i}>
                      <td className="px-2 py-1 font-mono">{h.hsnCode || "—"}</td>
                      <td className="px-2 py-1 text-right">{h.gstRate}%</td>
                      <td className="px-2 py-1 text-right">₹{money(h.taxableAmount)}</td>
                      {taxBreakup.type === "CGST_SGST" ? (
                        <>
                          <td className="px-2 py-1 text-right">₹{money(h.cgstAmount)}</td>
                          <td className="px-2 py-1 text-right">₹{money(h.sgstAmount)}</td>
                        </>
                      ) : (
                        <td className="px-2 py-1 text-right">₹{money(h.igstAmount)}</td>
                      )}
                      <td className="px-2 py-1 text-right font-semibold">₹{money(h.totalTax)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div />}

          {settings.showAmountInWords && (
            <div className="p-2.5 bg-slate-50/70">
              <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500">
                Amount Chargeable (in words)
              </p>
              <p className="text-[10.5px] font-bold text-slate-900 mt-0.5">
                {numberToIndianWords(Number(doc.total || 0))}
              </p>
            </div>
          )}
        </div>

        <div className="p-3 space-y-1 tabular-nums flex flex-col justify-between">
          <div className="space-y-1">
            <div className="flex justify-between text-slate-700"><span>Taxable Value</span><span>₹{money(doc.subtotal)}</span></div>
            {taxBreakup.cgst?.amount ? <div className="flex justify-between text-slate-700"><span>Add: CGST</span><span>₹{money(taxBreakup.cgst.amount)}</span></div> : null}
            {taxBreakup.sgst?.amount ? <div className="flex justify-between text-slate-700"><span>Add: SGST</span><span>₹{money(taxBreakup.sgst.amount)}</span></div> : null}
            {taxBreakup.igst?.amount ? <div className="flex justify-between text-slate-700"><span>Add: IGST</span><span>₹{money(taxBreakup.igst.amount)}</span></div> : null}
            {taxBreakup.cess?.amount ? <div className="flex justify-between text-slate-700"><span>Add: Cess</span><span>₹{money(taxBreakup.cess.amount)}</span></div> : null}
            {doc.otherCharges ? <div className="flex justify-between text-slate-700"><span>Other Charges</span><span>₹{money(doc.otherCharges)}</span></div> : null}
            {doc.roundOff ? <div className="flex justify-between text-slate-600"><span>Round Off</span><span>{doc.roundOff >= 0 ? "+" : ""}₹{money(doc.roundOff)}</span></div> : null}
          </div>

          <div className="border-t-2 border-slate-900 pt-1.5 mt-2 flex justify-between items-baseline">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-900">Grand Total</span>
            <span className={`${isA5 ? "text-sm" : "text-base"} font-bold text-slate-900`}>₹{money(doc.total)}</span>
          </div>
        </div>
      </div>

      {/* Footer: Bank Details + Declaration | Signatory */}
      {(hasBank || settings.showDeclaration || settings.showSignatory) && (
        <div className="grid grid-cols-1 sm:grid-cols-[1.3fr_0.9fr]" data-print-avoid-break="true">
          <div className={`p-3 sm:border-r border-b sm:border-b-0 ${borderClass} space-y-2 text-[9.5px] text-slate-700`}>
            {hasBank && (
              <div className="space-y-0.5">
                <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500">
                  Company&apos;s Bank Details
                </p>
                {bank?.bankName && <p>Bank Name: <strong className="text-slate-900">{bank.bankName}</strong>{bank.branch ? `, ${bank.branch}` : ""}</p>}
                {bank?.accountHolder && <p>A/c Holder: {bank.accountHolder}</p>}
                {bank?.accountNumber && <p>A/c No.: <span className="font-mono font-semibold text-slate-900">{bank.accountNumber}</span></p>}
                {bank?.ifscCode && <p>IFS Code: <span className="font-mono font-semibold text-slate-900">{bank.ifscCode}</span></p>}
                {bank?.upiId && <p>UPI ID: <span className="font-mono font-semibold text-slate-900">{bank.upiId}</span></p>}
              </div>
            )}

            {settings.showDeclaration && settings.declarationText && (
              <div>
                <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500">Declaration</p>
                <p className="text-[9px] text-slate-600">{settings.declarationText}</p>
              </div>
            )}
          </div>

          {settings.showSignatory && (
            <div className="p-3 flex flex-col justify-between text-right min-h-[92px]">
              <p className="text-[9.5px] text-slate-700">
                For <strong className="text-slate-900">{company.legalName || company.name || "Seller"}</strong>
              </p>
              <div className="pt-7">
                <p className="inline-block border-t border-slate-600 pt-1 min-w-[150px] text-center text-[9.5px] font-bold text-slate-900">
                  {company.authorizedSignatory || "Authorized Signatory"}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function isClassicFrame(template: PrintSettings["template"]) {
  if (template === "MODERN") return "border border-slate-300 rounded-lg overflow-hidden";
  if (template === "SIMPLE") return "border border-slate-400";
  return "border border-slate-800";
}

export default function PrintableDocument({
  type,
  doc,
  printSettings,
}: {
  type: "Invoice" | "Bill";
  doc: PrintableDocData;
  printSettings?: Partial<PrintSettings> | null;
}) {
  const settings = normalizePrintSettings(printSettings || DEFAULT_PRINT_SETTINGS);
  const copyLabels =
    settings.copies === 1
      ? [type === "Bill" && settings.copyLabel === DEFAULT_PRINT_SETTINGS.copyLabel
          ? "Accounts / Record Copy"
          : settings.copyLabel]
      : MULTI_COPY_LABELS.slice(0, settings.copies);

  return (
    <div
      data-solicio-print-sheet="true"
      className="bg-white max-w-4xl mx-auto p-4 md:p-6 print:p-0 space-y-6 print:space-y-0"
    >
      {copyLabels.map((label, idx) => (
        <div
          key={label}
          style={
            idx < copyLabels.length - 1
              ? { pageBreakAfter: "always", breakAfter: "page" }
              : undefined
          }
        >
          {settings.paperSize === "THERMAL_80" ? (
            <ThermalReceipt type={type} doc={doc} settings={settings} copyTitle={label} />
          ) : (
            <SingleCopySheet type={type} doc={doc} settings={settings} copyTitle={label} />
          )}

          {settings.paperSize !== "THERMAL_80" && settings.footerNote && (
            <p className="text-center text-[9px] text-slate-500 mt-1.5">{settings.footerNote}</p>
          )}
        </div>
      ))}
    </div>
  );
}
