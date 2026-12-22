import { Schema, model, models } from "mongoose";

const Gstr2bPortalInvoiceSchema = new Schema(
  {
    supplierGstin: { type: String, required: true },
    invoiceNo: { type: String, required: true },
    invoiceDate: { type: String, default: "" },
    docType: {
      type: String,
      enum: ["INV", "CRN", "DBN"],
      default: "INV",
    },
    pos: { type: String, default: "" },
    reverseCharge: {
      type: String,
      enum: ["Y", "N"],
      default: "N",
    },
    itcAvailable: {
      type: String,
      enum: ["Y", "N"],
      default: "Y",
    },
    taxableValue: { type: Number, default: 0 },
    cgst: { type: Number, default: 0 },
    sgst: { type: Number, default: 0 },
    igst: { type: Number, default: 0 },
    cess: { type: Number, default: 0 },
    totalTax: { type: Number, default: 0 },
    invoiceTotal: { type: Number, default: 0 },
  },
  { _id: false }
);

const Gstr2bDecisionSchema = new Schema(
  {
    key: { type: String, required: true },
    status: {
      type: String,
      enum: ["NONE", "ACCEPTED", "HOLD_ITC", "DISPUTED"],
      default: "NONE",
    },
    note: { type: String, default: "" },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const Gstr2bSnapshotSchema = new Schema(
  {
    email: { type: String, required: true },
    period: { type: String, required: true }, // YYYY-MM
    sourceLabel: { type: String, default: "Imported GSTR-2B" },
    mode: {
      type: String,
      enum: ["UPLOAD_JSON", "UPLOAD_CSV", "PASTE_EXCEL", "SAMPLE", "GSP_SYNC"],
      default: "UPLOAD_JSON",
    },
    importedAt: { type: Date, default: Date.now },
    portalInvoices: { type: [Gstr2bPortalInvoiceSchema], default: [] },
    decisions: { type: [Gstr2bDecisionSchema], default: [] },
  },
  { timestamps: true }
);

Gstr2bSnapshotSchema.index({ email: 1, period: 1 }, { unique: true });

if (process.env.NODE_ENV !== "production" && models.Gstr2bSnapshot) {
  delete models.Gstr2bSnapshot;
}

export const Gstr2bSnapshot =
  models.Gstr2bSnapshot || model("Gstr2bSnapshot", Gstr2bSnapshotSchema);
