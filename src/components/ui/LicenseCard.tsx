"use client";

import { AlertTriangle, Building, Calendar, FileText, ShieldCheck, Trash2 } from "lucide-react";
import { LicenseStatusBadge } from "./LicenseStatusBadge";
import { formatLocalDateYMD } from "@/src/utils/dates";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface LicenseRecord {
  _id: string;
  licenseName?: string;
  licName?: string;
  issuingAuthority?: string;
  authority?: string;
  expiryDate?: string;
  date?: string;
}

export function LicenseCard({
  license,
  onDelete,
}: {
  license: LicenseRecord;
  onDelete: (id: string) => void;
}) {
  const expiryRaw = license.expiryDate || license.date;
  const expiry = expiryRaw ? new Date(expiryRaw) : null;
  const today = new Date();

  const daysLeft = expiry ? Math.ceil((expiry.getTime() - today.getTime()) / 86_400_000) : 999;
  const urgencyTone = daysLeft <= 0 ? "critical" : daysLeft <= 30 ? "warning" : undefined;

  return (
    <article className={styles.subCard}>
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTileSmall}>
            <FileText size={16} aria-hidden="true" />
          </span>
          <div style={{ minWidth: 0 }}>
            <h3 className={styles.panelTitle} style={{ fontSize: "1rem" }}>
              {license.licenseName || license.licName || "License"}
            </h3>
            <p className={styles.panelSubtitle} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Building size={12} aria-hidden="true" />
              {license.issuingAuthority || license.authority || "Issuing authority"}
            </p>
          </div>
        </div>
        <LicenseStatusBadge daysLeft={daysLeft} />
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 10, flex: 1 }}>
        <div className={styles.metricTileRow}>
          <span className={styles.metricLabel}>
            <Calendar size={14} aria-hidden="true" />
            Expiration
          </span>
          <span className={styles.detailVal}>
            {expiry && !Number.isNaN(expiry.getTime()) ? formatLocalDateYMD(expiry) : "—"}
          </span>
        </div>

        {urgencyTone && (
          <div className={styles.metricTileRow} data-tone={urgencyTone} style={{ justifyContent: "flex-start" }}>
            <AlertTriangle size={15} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: "0.85rem", fontWeight: 540 }}>
              {daysLeft <= 0 ? "License expired" : `${daysLeft} days remaining`}
            </span>
          </div>
        )}
      </div>

      <div className={styles.panelFooter}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <ShieldCheck size={14} aria-hidden="true" style={{ color: "var(--brand)" }} />
          Tracked
        </span>
        <button
          type="button"
          onClick={() => onDelete(license._id)}
          className={styles.iconAction}
          data-tone="danger"
          title="Remove license"
          aria-label={`Remove ${license.licenseName || license.licName || "license"}`}
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
