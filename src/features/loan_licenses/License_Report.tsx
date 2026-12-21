"use client";

import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import axios from "axios";
import { FileCheck, ShieldCheck } from "lucide-react";
import { LicenseCard } from "../../components/ui/LicenseCard";
import styles from "@/src/features/dashboard/Dashboard.module.css";

type License = {
  _id: string;
  licName: string;
  authority: string;
  date?: string;
  email?: string;
  licenseName?: string;
  expiryDate?: string;
  issuingAuthority?: string;
};

export default function LicenseReport() {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? "";

  const [licenses, setLicenses] = useState<License[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLicenses = useCallback(async () => {
    if (!email) return;
    try {
      const res = await axios.get<License[]>("/api/licenses", { params: { email } });
      setLicenses(res.data);
    } catch (err) {
      console.error("Failed to fetch licenses:", err);
    } finally {
      setLoading(false);
    }
  }, [email]);

  useEffect(() => {
    fetchLicenses();
  }, [fetchLicenses]);

  const deleteLicense = async (id: string) => {
    try {
      await axios.delete("/api/licenses", { params: { id } });
      fetchLicenses();
    } catch (err) {
      console.error("Delete failed:", err);
    }
  };

  if (loading) {
    return (
      <div className={styles.loadingBox} role="status">
        <span className={styles.spinner} aria-hidden="true" />
        <span>Loading licenses…</span>
      </div>
    );
  }

  return (
    <section className={styles.sectionStack} aria-label="Business licenses">
      <div className={styles.toolbar}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <ShieldCheck size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Regulatory compliance</h2>
            <p className={styles.panelSubtitle}>Active business licenses and renewal dates</p>
          </div>
        </div>
        <span className={styles.pill} data-tone="positive">
          {licenses.length} credential{licenses.length === 1 ? "" : "s"}
        </span>
      </div>

      {licenses.length === 0 ? (
        <div className={styles.emptyCard}>
          <FileCheck size={28} aria-hidden="true" />
          <p style={{ fontWeight: 570, color: "var(--ink)" }}>No licenses registered</p>
          <p>Add registrations and permits to track renewal dates and avoid lapses.</p>
        </div>
      ) : (
        <div className={styles.threeCol}>
          {licenses.map((lic) => (
            <LicenseCard key={lic._id} license={lic} onDelete={deleteLicense} />
          ))}
        </div>
      )}
    </section>
  );
}
