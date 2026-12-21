"use client";

import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Building2, Save } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface CompanyProfileFormProps {
  email: string;
}

export default function CompanyProfileForm({ email }: CompanyProfileFormProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    logoUrl: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    gstin: "",
    phone: "",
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
            logoUrl: res.data.logoUrl || "",
            address: res.data.address || "",
            city: res.data.city || "",
            state: res.data.state || "",
            pincode: res.data.pincode || "",
            gstin: res.data.gstin || "",
            phone: res.data.phone || "",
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

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    if (!formData.name.trim()) {
      toast.error("Business name is required");
      setSaving(false);
      return;
    }

    try {
      await axios.post("/api/company-profile", {
        email,
        ...formData,
      });
      toast.success("Company profile saved");
    } catch (error) {
      console.error("Failed to save company profile", error);
      toast.error("Failed to save changes");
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
            <h2 className={styles.panelTitle}>Company profile</h2>
            <p className={styles.panelSubtitle}>
              Business details, branding, and GST information used on invoices and bills
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className={styles.panelBody} style={{ display: "grid", gap: 20 }}>
        <div className={styles.twoCol}>
          <div className={styles.fieldGroup}>
            <h3 className={styles.fieldGroupTitle}>Business information</h3>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Business name *</span>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Solicio Pvt Ltd"
                className={styles.input}
                required
              />
            </label>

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

            <label className={styles.field}>
              <span className={styles.fieldLabel}>GSTIN / Tax ID</span>
              <input
                type="text"
                name="gstin"
                value={formData.gstin}
                onChange={handleChange}
                placeholder="22AAAAA0000A1Z5"
                className={styles.input}
              />
            </label>
          </div>

          <div className={styles.fieldGroup}>
            <h3 className={styles.fieldGroupTitle}>Address details</h3>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Street address</span>
              <input
                type="text"
                name="address"
                value={formData.address}
                onChange={handleChange}
                placeholder="123 Trading Lane, Floor 2"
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
                  onChange={handleChange}
                  placeholder="400001"
                  className={styles.input}
                />
              </label>
            </div>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>State / Province</span>
              <input
                type="text"
                name="state"
                value={formData.state}
                onChange={handleChange}
                placeholder="Maharashtra"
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
