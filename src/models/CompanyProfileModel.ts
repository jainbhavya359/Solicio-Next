// models/CompanyProfileModel.ts
import { Schema, model, models } from "mongoose";

const CompanyProfileSchema = new Schema(
  {
    email: { type: String, required: true, unique: true },

    name: { type: String, required: true }, // Trade / display name
    legalName: String, // Legal name as on GST registration certificate
    logoUrl: String,

    address: String,
    addressLine2: String,
    city: String,
    state: String,
    stateCode: String, // 2-digit GST state code (e.g., "27")
    pincode: String,

    gstRegistered: { type: Boolean, default: false },
    gstin: String, // 15-char GSTIN (required when gstRegistered is true)
    eInvoiceEnabled: { type: Boolean, default: false }, // Opt-in for B2B e-Invoice on GST portal
    onboardingCompleted: { type: Boolean, default: false },

    phone: String,
    contactEmail: String,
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
  { timestamps: true }
);

if (process.env.NODE_ENV !== "production" && models.CompanyProfile) {
  delete models.CompanyProfile;
}

export const CompanyProfile =
  models.CompanyProfile ||
  model("CompanyProfile", CompanyProfileSchema);
