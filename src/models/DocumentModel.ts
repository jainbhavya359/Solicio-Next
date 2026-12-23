import { Schema, model, models } from "mongoose";

const DocumentItemSchema = new Schema(
  {
    name: String,
    unit: String,
    uqc: String,
    hsnCode: String,
    isService: { type: Boolean, default: false },
    quantity: Number,
    rate: Number,
    grossAmount: Number,
    discount: { type: Number, default: 0 },
    taxableAmount: Number,
    amount: Number,
    gstRate: { type: Number, default: 0 },
    cessRate: { type: Number, default: 0 },
    cgstRate: { type: Number, default: 0 },
    cgstAmount: { type: Number, default: 0 },
    sgstRate: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstRate: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    cessAmount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    totalItemValue: Number,
  },
  { _id: false }
);

const HSNSummarySchema = new Schema(
  {
    hsnCode: String,
    gstRate: Number,
    taxableAmount: Number,
    cgstAmount: Number,
    sgstAmount: Number,
    igstAmount: Number,
    cessAmount: Number,
    totalTax: Number,
  },
  { _id: false }
);

const DocumentSchema = new Schema(
  {
    email: { type: String, required: true },

    type: {
      type: String,
      enum: ["Invoice", "Bill"],
      required: true,
    },
    docType: {
      type: String,
      enum: ["INV", "CRN", "DBN"],
      default: "INV",
    },

    voucherNo: {
      type: String,
      required: true,
      index: true,
    },

    // Original seller invoice number on Purchase Bills (used for duplicate prevention & GSTR-2B matching)
    supplierInvoiceNo: {
      type: String,
      default: undefined,
    },

    date: { type: Date, required: true },
    supplyType: {
      type: String,
      enum: ["B2B", "B2C", "SEZWP", "SEZWOP", "EXPWP", "EXPWOP"],
    },
    reverseCharge: {
      type: String,
      enum: ["Y", "N"],
      default: "N",
    },
    placeOfSupply: String, // 2-digit GST state code
    placeOfSupplyName: String,
    notes: String,

    /* ---------------- SELLER SNAPSHOT ---------------- */
    company: {
      name: String,
      legalName: String,
      gstin: String,
      gstRegistered: { type: Boolean, default: false },
      state: String,
      stateCode: String,
      city: String,
      pincode: String,
      address: String,
      addressLine2: String,
      phone: String,
      contactEmail: String,
      logoUrl: String,
      authorizedSignatory: String,
      bankDetails: {
        bankName: String,
        accountHolder: String,
        accountNumber: String,
        ifscCode: String,
        branch: String,
        upiId: String,
      },
    },

    /* ---------------- PARTY ---------------- */
    party: {
      type: {
        type: String,
        enum: ["Customer", "Supplier"],
        required: true,
      },

      category: {
        type: String,
        enum: ["Individual", "Company"],
        required: true,
      },

      name: { type: String, required: true },
      legalName: String,
      taxId: String,
      address: String,
      addressLine2: String,
      city: String,
      state: String,
      stateCode: String,
      pincode: String,
      phone: String,
      emailAddress: String,
      paymentTerms: String,
    },

    /* ---------------- ITEMS ---------------- */
    // Legacy single-item mirror for backward compatibility
    item: {
      name: String,
      unit: String,
      uqc: String,
      hsnCode: String,
      quantity: Number,
      rate: Number,
      amount: Number,
      gstRate: Number,
    },
    // Multi-item Rule 46 / IRP v1.1 line items
    items: { type: [DocumentItemSchema], default: [] },
    hsnSummary: { type: [HSNSummarySchema], default: [] },

    grossSubtotal: Number,
    discountTotal: { type: Number, default: 0 },
    subtotal: Number, // Total taxable value
    otherCharges: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },

    tax: { type: Number, default: 0 },

    taxBreakup: {
      type: {
        type: String, // NONE | IGST | CGST_SGST
      },
      cgst: {
        rate: Number,
        amount: Number,
      },
      sgst: {
        rate: Number,
        amount: Number,
      },
      igst: {
        rate: Number,
        amount: Number,
      },
      cess: {
        rate: Number,
        amount: Number,
      },
    },

    total: Number,

    /* ---------------- E-INVOICE METADATA (Sandbox Simulator / Live GSP) ---------------- */
    eInvoice: {
      requested: { type: Boolean, default: false },
      status: {
        type: String,
        enum: ["NOT_APPLICABLE", "SKIPPED", "READY", "GENERATED", "CANCELLED", "FAILED"],
        default: "NOT_APPLICABLE",
      },
      mode: {
        type: String,
        enum: ["SANDBOX_SIMULATED", "LIVE_GSP"],
      },
      irn: String,
      ackNo: String,
      ackDt: Date,
      signedInvoice: String,
      signedQrCode: String,
      cancelledAt: Date,
      cancelReason: String,
      cancelRemarks: String,
      lastError: String,
    },

    /* ---------------- E-WAY BILL METADATA (Sandbox Simulator / Live GSP) ---------------- */
    eWayBill: {
      status: {
        type: String,
        enum: ["NOT_GENERATED", "GENERATED", "CANCELLED"],
        default: "NOT_GENERATED",
      },
      mode: {
        type: String,
        enum: ["SANDBOX_SIMULATED", "LIVE_GSP"],
      },
      ewbNo: String,
      ewbDt: Date,
      ewbValidTill: Date,
      transMode: {
        type: String,
        enum: ["1", "2", "3", "4"], // 1=Road, 2=Rail, 3=Air, 4=Ship
      },
      distanceKm: Number,
      transporterId: String,
      transporterName: String,
      transDocNo: String,
      transDocDt: String,
      vehicleNo: String,
      vehicleType: {
        type: String,
        enum: ["R", "O"], // R=Regular, O=ODC
      },
      cancelledAt: Date,
      cancelReason: String,
    },

    sourceVoucher: {
      type: String,
      enum: ["Sale", "Purchase", "Expense", "TaxPayment", "StockWriteOff"],
      required: true,
    },
  },
  { timestamps: true }
);

DocumentSchema.index({ email: 1, voucherNo: 1 });
DocumentSchema.index(
  { email: 1, "party.taxId": 1, supplierInvoiceNo: 1 },
  { sparse: true }
);

if (process.env.NODE_ENV !== "production" && models.Document) {
  delete models.Document;
}

export const Document =
  models.Document || model("Document", DocumentSchema);
