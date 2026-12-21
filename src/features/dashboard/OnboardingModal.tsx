"use client";

import { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileCheck2,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  GST_STATES,
  isValidGSTIN,
  isValidPincode,
  resolveStateByCode,
  resolveStateFromGSTIN,
} from "@/src/utils/gstCodes";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export interface CompanyProfileData {
  name?: string;
  legalName?: string;
  logoUrl?: string;
  address?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  gstRegistered?: boolean;
  gstin?: string;
  eInvoiceEnabled?: boolean;
  onboardingCompleted?: boolean;
  phone?: string;
  contactEmail?: string;
  authorizedSignatory?: string;
  bankDetails?: {
    bankName?: string;
    accountHolder?: string;
    accountNumber?: string;
    ifscCode?: string;
    branch?: string;
    upiId?: string;
  };
}

export default function OnboardingModal({
  open,
  email,
  initialProfile,
  onSkip,
  onComplete,
}: {
  open: boolean;
  email: string;
  initialProfile?: CompanyProfileData | null;
  onSkip: () => void;
  onComplete: (profile: CompanyProfileData) => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState(initialProfile?.name || "");
  const [legalName, setLegalName] = useState(initialProfile?.legalName || "");
  const [phone, setPhone] = useState(initialProfile?.phone || "");
  const [contactEmail, setContactEmail] = useState(initialProfile?.contactEmail || email);
  const [address, setAddress] = useState(initialProfile?.address || "");
  const [addressLine2, setAddressLine2] = useState(initialProfile?.addressLine2 || "");
  const [city, setCity] = useState(initialProfile?.city || "");
  const [stateCode, setStateCode] = useState(initialProfile?.stateCode || "");
  const [pincode, setPincode] = useState(initialProfile?.pincode || "");

  const [gstRegistered, setGstRegistered] = useState<boolean>(
    initialProfile?.gstRegistered ?? false
  );
  const [gstin, setGstin] = useState(initialProfile?.gstin || "");
  const [eInvoiceEnabled, setEInvoiceEnabled] = useState<boolean>(
    initialProfile?.eInvoiceEnabled ?? false
  );
  const [authorizedSignatory, setAuthorizedSignatory] = useState(
    initialProfile?.authorizedSignatory || ""
  );
  const [bankName, setBankName] = useState(initialProfile?.bankDetails?.bankName || "");
  const [accountNumber, setAccountNumber] = useState(
    initialProfile?.bankDetails?.accountNumber || ""
  );
  const [ifscCode, setIfscCode] = useState(initialProfile?.bankDetails?.ifscCode || "");
  const [upiId, setUpiId] = useState(initialProfile?.bankDetails?.upiId || "");

  if (!open) return null;

  const gstinClean = gstin.trim().toUpperCase();
  const gstinValid = !gstinClean || isValidGSTIN(gstinClean);

  const handleGstinChange = (raw: string) => {
    const clean = raw.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15);
    setGstin(clean);
    const derived = resolveStateFromGSTIN(clean);
    if (derived) setStateCode(derived.code);
  };

  const handleNext = () => {
    if (!name.trim()) {
      toast.error("Please enter your business / trade name.");
      return;
    }
    if (pincode.trim() && !isValidPincode(pincode)) {
      toast.error("Please enter a valid 6-digit Indian pincode.");
      return;
    }
    setStep(2);
  };

  const handleFinish = async () => {
    if (gstRegistered) {
      if (!gstinClean) {
        toast.error("Please enter your 15-character GSTIN (or select Non-GST).");
        return;
      }
      if (!isValidGSTIN(gstinClean)) {
        toast.error("Please enter a valid 15-character GSTIN.");
        return;
      }
    }

    setSaving(true);
    try {
      const stateName = stateCode ? resolveStateByCode(stateCode)?.name : undefined;
      const res = await axios.post("/api/company-profile", {
        email,
        name: name.trim(),
        legalName: legalName.trim() || name.trim(),
        phone: phone.trim(),
        contactEmail: contactEmail.trim(),
        address: address.trim(),
        addressLine2: addressLine2.trim(),
        city: city.trim(),
        stateCode: stateCode || undefined,
        state: stateName,
        pincode: pincode.trim(),
        gstRegistered,
        gstin: gstRegistered ? gstinClean : undefined,
        eInvoiceEnabled: gstRegistered ? eInvoiceEnabled : false,
        authorizedSignatory: authorizedSignatory.trim() || undefined,
        bankDetails: {
          bankName: bankName.trim() || undefined,
          accountHolder: (legalName.trim() || name.trim()) || undefined,
          accountNumber: accountNumber.trim() || undefined,
          ifscCode: ifscCode.trim().toUpperCase() || undefined,
          upiId: upiId.trim() || undefined,
        },
        onboardingCompleted: true,
      });

      toast.success("Business setup saved! You can update these anytime in Settings.");
      onComplete(res.data?.profile || { onboardingCompleted: true, gstRegistered, eInvoiceEnabled });
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      toast.error(message || "Could not save business setup.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className={styles.modalCardWide} style={{ maxWidth: 680 }}>
        <div className={styles.modalHeader}>
          <div className={styles.panelHeaderLeft}>
            <span className={styles.iconTile} data-tone="positive">
              {step === 1 ? <Building2 size={20} aria-hidden="true" /> : <ShieldCheck size={20} aria-hidden="true" />}
            </span>
            <div>
              <h2 id="onboarding-title" className={styles.panelTitle}>
                {step === 1 ? "Set up your business profile" : "GST & e-Invoice preferences"}
              </h2>
              <p className={styles.panelSubtitle}>
                Step {step} of 2 · You can change any of these details later in Settings
              </p>
            </div>
          </div>
          <button type="button" onClick={onSkip} className={styles.iconAction} aria-label="Skip for now">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.modalBody} style={{ display: "grid", gap: 18 }}>
          {/* Progress bar */}
          <div style={{ display: "flex", gap: 8 }} aria-hidden="true">
            <div style={{ flex: 1, height: 4, borderRadius: 99, background: "var(--brand)" }} />
            <div
              style={{
                flex: 1,
                height: 4,
                borderRadius: 99,
                background: step === 2 ? "var(--brand)" : "var(--line)",
              }}
            />
          </div>

          {step === 1 ? (
            <div className={styles.formGrid}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Trade / display name *</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Solicio Traders"
                  className={styles.input}
                  autoFocus
                />
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Legal name (as on GST cert)</span>
                <input
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="Leave blank if same as trade name"
                  className={styles.input}
                />
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Business phone</span>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className={styles.input}
                />
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Invoice contact email</span>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="billing@business.com"
                  className={styles.input}
                />
              </label>

              <label className={`${styles.field} ${styles.fieldFull}`}>
                <span className={styles.fieldLabel}>Address line 1</span>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Shop / office no., building, street"
                  className={styles.input}
                />
              </label>

              <label className={`${styles.field} ${styles.fieldFull}`}>
                <span className={styles.fieldLabel}>Address line 2</span>
                <input
                  value={addressLine2}
                  onChange={(e) => setAddressLine2(e.target.value)}
                  placeholder="Area, landmark (optional)"
                  className={styles.input}
                />
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>City / Location</span>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Mumbai"
                  className={styles.input}
                />
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Pincode</span>
                <input
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="400001"
                  className={styles.input}
                />
              </label>

              <label className={`${styles.field} ${styles.fieldFull}`}>
                <span className={styles.fieldLabel}>State / UT (2-digit GST code)</span>
                <select
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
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
          ) : (
            <div style={{ display: "grid", gap: 16 }}>
              <div className={styles.field}>
                <span className={styles.fieldLabel}>Is your business GST-registered / compliant?</span>
                <div className={styles.twoCol} style={{ gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => setGstRegistered(true)}
                    className={styles.metricTile}
                    data-tone={gstRegistered ? "positive" : undefined}
                    style={{
                      textAlign: "left",
                      cursor: "pointer",
                      border: gstRegistered ? "1.5px solid var(--brand)" : "1px solid var(--line)",
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontWeight: 600, color: "var(--ink)" }}>
                      Yes, GST registered
                      {gstRegistered && <CheckCircle2 size={16} style={{ color: "var(--brand)" }} />}
                    </span>
                    <span className={styles.fieldHint}>
                      Enables GSTIN, HSN/SAC, CGST/SGST/IGST tax invoices & Rule 46 compliance.
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setGstRegistered(false);
                      setEInvoiceEnabled(false);
                    }}
                    className={styles.metricTile}
                    style={{
                      textAlign: "left",
                      cursor: "pointer",
                      border: !gstRegistered ? "1.5px solid var(--brand)" : "1px solid var(--line)",
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontWeight: 600, color: "var(--ink)" }}>
                      No, non-GST business
                      {!gstRegistered && <CheckCircle2 size={16} style={{ color: "var(--brand)" }} />}
                    </span>
                    <span className={styles.fieldHint}>
                      Generates clean commercial bills without charging GST.
                    </span>
                  </button>
                </div>
              </div>

              {gstRegistered && (
                <>
                  <div className={styles.formGrid}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>GSTIN *</span>
                      <input
                        value={gstin}
                        onChange={(e) => handleGstinChange(e.target.value)}
                        placeholder="27AAAAA0000A1Z5"
                        className={styles.input}
                        style={{ textTransform: "uppercase", fontVariantNumeric: "tabular-nums" }}
                      />
                      {gstinClean && !gstinValid && (
                        <span className={styles.fieldHint} style={{ color: "var(--risk)" }}>
                          Enter a valid 15-character GSTIN (invalid format or checksum).
                        </span>
                      )}
                      {gstinClean && gstinValid && (
                        <span className={styles.fieldHint} style={{ color: "var(--brand)" }}>
                          Valid GSTIN · State auto-detected
                        </span>
                      )}
                    </label>

                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Authorized signatory name</span>
                      <input
                        value={authorizedSignatory}
                        onChange={(e) => setAuthorizedSignatory(e.target.value)}
                        placeholder="e.g., Bhavya Jain"
                        className={styles.input}
                      />
                    </label>
                  </div>

                  {/* e-Invoice toggle */}
                  <div
                    className={styles.noticeCard}
                    data-tone={eInvoiceEnabled ? "positive" : undefined}
                    style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 14 }}
                  >
                    <div style={{ display: "flex", gap: 10 }}>
                      <FileCheck2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                      <div>
                        <p style={{ fontWeight: 600, color: "var(--ink)", fontSize: "0.92rem" }}>
                          Generate e-Invoice on GST portal for B2B sales?
                        </p>
                        <p className={styles.fieldHint} style={{ marginTop: 3 }}>
                          Marks B2B invoices as ready for IRP submission (IRN & QR code will be generated automatically once GSP API credentials are connected in Phase 2).
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={eInvoiceEnabled}
                      onChange={(e) => setEInvoiceEnabled(e.target.checked)}
                      aria-label="Enable e-Invoice for B2B sales"
                      style={{ width: 18, height: 18, accentColor: "var(--brand)", cursor: "pointer", marginTop: 2 }}
                    />
                  </div>

                  {/* Optional Bank Details for Rule 46 invoice */}
                  <div className={styles.fieldGroup}>
                    <h3 className={styles.fieldGroupTitle}>Bank / UPI details (optional — shown on invoices)</h3>
                    <div className={styles.formGrid}>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Bank name</span>
                        <input
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          placeholder="HDFC Bank"
                          className={styles.input}
                        />
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Account number</span>
                        <input
                          value={accountNumber}
                          onChange={(e) => setAccountNumber(e.target.value)}
                          placeholder="50100XXXXXXX"
                          className={styles.input}
                        />
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>IFSC code</span>
                        <input
                          value={ifscCode}
                          onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                          placeholder="HDFC0001234"
                          className={styles.input}
                        />
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>UPI ID</span>
                        <input
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          placeholder="business@upi"
                          className={styles.input}
                        />
                      </label>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className={styles.modalFooter} style={{ justifyContent: "space-between" }}>
          <button type="button" onClick={onSkip} className={styles.quietButton}>
            Set up later
          </button>

          <div className={styles.buttonRow}>
            {step === 2 && (
              <button type="button" onClick={() => setStep(1)} className={styles.quietButton}>
                <ArrowLeft size={15} aria-hidden="true" />
                Back
              </button>
            )}
            {step === 1 ? (
              <button type="button" onClick={handleNext} className={styles.primaryButton}>
                Next: GST setup
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className={styles.primaryButton}
              >
                {saving && <span className={styles.spinner} aria-hidden="true" />}
                {saving ? "Saving…" : "Complete setup"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
