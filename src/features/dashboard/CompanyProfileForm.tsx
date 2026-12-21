"use client";

import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Building2, FileCheck2, Save, ShieldCheck } from "lucide-react";
import {
  GST_STATES,
  isValidGSTIN,
  isValidPincode,
  resolveStateByCode,
  resolveStateFromGSTIN,
} from "@/src/utils/gstCodes";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface CompanyProfileFormProps {
  email: string;
}

export default function CompanyProfileForm({ email }: CompanyProfileFormProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    legalName: "",
    logoUrl: "",
    address: "",
    addressLine2: "",
    city: "",
    stateCode: "",
    pincode: "",
    gstRegistered: false,
    gstin: "",
    eInvoiceEnabled: false,
    phone: "",
    contactEmail: "",
    authorizedSignatory: "",
    bankName: "",
    accountHolder: "",
    accountNumber: "",
    ifscCode: "",
    branch: "",
    upiId: "",
  });

  useEffect(() => {
    if (!email) return;

    const fetchProfile = async () => {
      try {
        setLoading(true);
        const res = await axios.get("/api/company-profile", { params: { email } });
        if (res.data) {
          setFormData({
            name: res.data.name || "",
            legalName: res.data.legalName || "",
            logoUrl: res.data.logoUrl || "",
            address: res.data.address || "",
            addressLine2: res.data.addressLine2 || "",
            city: res.data.city || "",
            stateCode: res.data.stateCode || "",
            pincode: res.data.pincode || "",
            gstRegistered: Boolean(res.data.gstRegistered ?? res.data.gstin),
            gstin: res.data.gstin || "",
            eInvoiceEnabled: Boolean(res.data.eInvoiceEnabled),
            phone: res.data.phone || "",
            contactEmail: res.data.contactEmail || "",
            authorizedSignatory: res.data.authorizedSignatory || "",
            bankName: res.data.bankDetails?.bankName || "",
            accountHolder: res.data.bankDetails?.accountHolder || "",
            accountNumber: res.data.bankDetails?.accountNumber || "",
            ifscCode: res.data.bankDetails?.ifscCode || "",
            branch: res.data.bankDetails?.branch || "",
            upiId: res.data.bankDetails?.upiId || "",
          });
        }
      } catch (error) {
        console.error("Failed to load company profile", error);
        toast.error("Failed to load company profile");
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [email]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === "gstin") {
      const clean = value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15);
      const derived = resolveStateFromGSTIN(clean);
      setFormData((prev) => ({
        ...prev,
        gstin: clean,
        stateCode: derived?.code || prev.stateCode,
      }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    if (!formData.name.trim()) {
      toast.error("Business / trade name is required");
      setSaving(false);
      return;
    }
    if (formData.pincode.trim() && !isValidPincode(formData.pincode)) {
      toast.error("Please enter a valid 6-digit Indian pincode");
      setSaving(false);
      return;
    }
    if (formData.gstRegistered && formData.gstin.trim() && !isValidGSTIN(formData.gstin)) {
      toast.error("Please enter a valid 15-character GSTIN");
      setSaving(false);
      return;
    }

    try {
      const stateName = formData.stateCode
        ? resolveStateByCode(formData.stateCode)?.name
        : undefined;

      await axios.post("/api/company-profile", {
        email,
        name: formData.name.trim(),
        legalName: formData.legalName.trim() || formData.name.trim(),
        logoUrl: formData.logoUrl.trim(),
        address: formData.address.trim(),
        addressLine2: formData.addressLine2.trim(),
        city: formData.city.trim(),
        stateCode: formData.stateCode || undefined,
        state: stateName,
        pincode: formData.pincode.trim(),
        gstRegistered: formData.gstRegistered,
        gstin: formData.gstRegistered ? formData.gstin.trim().toUpperCase() : undefined,
        eInvoiceEnabled: formData.gstRegistered ? formData.eInvoiceEnabled : false,
        phone: formData.phone.trim(),
        contactEmail: formData.contactEmail.trim(),
        authorizedSignatory: formData.authorizedSignatory.trim(),
        onboardingCompleted: true,
        bankDetails: {
          bankName: formData.bankName.trim() || undefined,
          accountHolder: formData.accountHolder.trim() || undefined,
          accountNumber: formData.accountNumber.trim() || undefined,
          ifscCode: formData.ifscCode.trim().toUpperCase() || undefined,
          branch: formData.branch.trim() || undefined,
          upiId: formData.upiId.trim() || undefined,
        },
      });
      toast.success("Company & GST settings saved");
    } catch (error: unknown) {
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { error?: string } | undefined)?.error
        : undefined;
      console.error("Failed to save company profile", error);
      toast.error(message || "Failed to save changes");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.loadingBox} role="status">
        <span className={styles.spinner} aria-hidden="true" />
        <span>Loading company profile…</span>
      </div>
    );
  }

  return (
    <section className={styles.healthPanel} aria-label="Company profile">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <Building2 size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Company & GST profile</h2>
            <p className={styles.panelSubtitle}>
              Business details, GST compliance, e-Invoice preferences, and bank details used on invoices
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className={styles.panelBody} style={{ display: "grid", gap: 20 }}>
        {/* GST Compliance & e-Invoice */}
        <div className={styles.fieldGroup}>
          <h3 className={styles.fieldGroupTitle} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <ShieldCheck size={15} aria-hidden="true" />
            GST compliance & e-Invoicing
          </h3>

          <div className={styles.twoCol} style={{ gap: 10 }}>
            <label
              className={styles.metricTileRow}
              style={{ cursor: "pointer", justifyContent: "space-between" }}
            >
              <div>
                <p style={{ fontWeight: 580, color: "var(--ink)", fontSize: "0.9rem" }}>GST registered business</p>
                <p className={styles.fieldHint}>Generate Rule 46 GST tax invoices</p>
              </div>
              <input
                type="checkbox"
                checked={formData.gstRegistered}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    gstRegistered: e.target.checked,
                    eInvoiceEnabled: e.target.checked ? prev.eInvoiceEnabled : false,
                  }))
                }
                style={{ width: 18, height: 18, accentColor: "var(--brand)" }}
              />
            </label>

            <label
              className={styles.metricTileRow}
              style={{
                cursor: formData.gstRegistered ? "pointer" : "not-allowed",
                justifyContent: "space-between",
                opacity: formData.gstRegistered ? 1 : 0.55,
              }}
            >
              <div>
                <p style={{ fontWeight: 580, color: "var(--ink)", fontSize: "0.9rem", display: "flex", alignItems: "center", gap: 5 }}>
                  <FileCheck2 size={14} aria-hidden="true" />
                  B2B e-Invoice on GST portal
                </p>
                <p className={styles.fieldHint}>Default opt-in for B2B sales (Phase 2 submits to IRP)</p>
              </div>
              <input
                type="checkbox"
                disabled={!formData.gstRegistered}
                checked={formData.gstRegistered && formData.eInvoiceEnabled}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, eInvoiceEnabled: e.target.checked }))
                }
                style={{ width: 18, height: 18, accentColor: "var(--brand)" }}
              />
            </label>
          </div>

          {formData.gstRegistered && (
            <div className={styles.formGrid}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>GSTIN</span>
                <input
                  type="text"
                  name="gstin"
                  value={formData.gstin}
                  onChange={handleChange}
                  placeholder="27AAAAA0000A1Z5"
                  className={styles.input}
                  style={{ textTransform: "uppercase", fontVariantNumeric: "tabular-nums" }}
                />
                {formData.gstin && !isValidGSTIN(formData.gstin) && (
                  <span className={styles.fieldHint} style={{ color: "var(--risk)" }}>
                    Invalid GSTIN format or check digit.
                  </span>
                )}
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Authorized signatory</span>
                <input
                  type="text"
                  name="authorizedSignatory"
                  value={formData.authorizedSignatory}
                  onChange={handleChange}
                  placeholder="Name shown on invoice footer"
                  className={styles.input}
                />
              </label>
            </div>
          )}
        </div>

        <div className={styles.twoCol}>
          <div className={styles.fieldGroup}>
            <h3 className={styles.fieldGroupTitle}>Business information</h3>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Trade / display name *</span>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Solicio Traders"
                className={styles.input}
                required
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Legal name (as on GST certificate)</span>
              <input
                type="text"
                name="legalName"
                value={formData.legalName}
                onChange={handleChange}
                placeholder="Solicio Private Limited"
                className={styles.input}
              />
            </label>

            <div className={styles.formGrid}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Contact phone</span>
                <input
                  type="text"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="+91 98765 43210"
                  className={styles.input}
                />
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Billing email</span>
                <input
                  type="email"
                  name="contactEmail"
                  value={formData.contactEmail}
                  onChange={handleChange}
                  placeholder="billing@business.com"
                  className={styles.input}
                />
              </label>
            </div>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Logo URL</span>
              <input
                type="text"
                name="logoUrl"
                value={formData.logoUrl}
                onChange={handleChange}
                placeholder="https://example.com/logo.png"
                className={styles.input}
              />
            </label>
          </div>

          <div className={styles.fieldGroup}>
            <h3 className={styles.fieldGroupTitle}>Address details</h3>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Address line 1</span>
              <input
                type="text"
                name="address"
                value={formData.address}
                onChange={handleChange}
                placeholder="123 Trading Lane, Floor 2"
                className={styles.input}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Address line 2</span>
              <input
                type="text"
                name="addressLine2"
                value={formData.addressLine2}
                onChange={handleChange}
                placeholder="Area / landmark (optional)"
                className={styles.input}
              />
            </label>

            <div className={styles.formGrid}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>City</span>
                <input
                  type="text"
                  name="city"
                  value={formData.city}
                  onChange={handleChange}
                  placeholder="Mumbai"
                  className={styles.input}
                />
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Pincode</span>
                <input
                  type="text"
                  name="pincode"
                  value={formData.pincode}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      pincode: e.target.value.replace(/\D/g, "").slice(0, 6),
                    }))
                  }
                  placeholder="400001"
                  className={styles.input}
                />
              </label>
            </div>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>State / UT (GST state code)</span>
              <select
                name="stateCode"
                value={formData.stateCode}
                onChange={handleChange}
                className={styles.select}
              >
                <option value="">Select state…</option>
                {GST_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Bank Details */}
        <div className={styles.fieldGroup}>
          <h3 className={styles.fieldGroupTitle}>Bank & UPI details (optional — shown on Tax Invoices)</h3>
          <div className={styles.formGrid3}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Bank name</span>
              <input
                name="bankName"
                value={formData.bankName}
                onChange={handleChange}
                placeholder="HDFC Bank"
                className={styles.input}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Account holder</span>
              <input
                name="accountHolder"
                value={formData.accountHolder}
                onChange={handleChange}
                placeholder="Solicio Pvt Ltd"
                className={styles.input}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Account number</span>
              <input
                name="accountNumber"
                value={formData.accountNumber}
                onChange={handleChange}
                placeholder="50100XXXXXXX"
                className={styles.input}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>IFSC code</span>
              <input
                name="ifscCode"
                value={formData.ifscCode}
                onChange={handleChange}
                placeholder="HDFC0001234"
                className={styles.input}
                style={{ textTransform: "uppercase" }}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Branch</span>
              <input
                name="branch"
                value={formData.branch}
                onChange={handleChange}
                placeholder="Andheri West"
                className={styles.input}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>UPI ID</span>
              <input
                name="upiId"
                value={formData.upiId}
                onChange={handleChange}
                placeholder="business@upi"
                className={styles.input}
              />
            </label>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" disabled={saving} className={styles.primaryButton}>
            {saving ? <span className={styles.spinner} aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
            <span>{saving ? "Saving…" : "Save profile"}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
