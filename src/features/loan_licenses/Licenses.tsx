"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useUser } from "@clerk/nextjs";
import axios from "axios";
import {
  AlertCircle,
  ArrowDown,
  ArrowUpRight,
  Building2,
  CalendarClock,
  FileCheck2,
  FileText,
  Info,
  Landmark,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AddLicenseCard } from "@/src/components/ui/AddLicenseCard";
import { formatLocalDateYMD } from "@/src/utils/dates";
import marketing from "@/src/components/home/Homepage.module.css";
import styles from "./Licenses.module.css";

type LicenseRecord = {
  _id: string;
  licenseName: string;
  licenseCategory?: string;
  issuingAuthority: string;
  licenseNumber?: string;
  issueDate?: string;
  expiryDate?: string;
  renewalRequired?: boolean;
  renewalFrequency?: "monthly" | "yearly" | "one-time";
  remarks?: string;
};

type StatusKey = "all" | "active" | "expiring" | "expired";

function getLicenseStatus(expiryDate?: string): { key: Exclude<StatusKey, "all">; label: string; daysLeft: number | null } {
  if (!expiryDate) return { key: "active", label: "Active", daysLeft: null };
  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) return { key: "active", label: "Active", daysLeft: null };

  const daysLeft = Math.ceil((expiry.getTime() - Date.now()) / 86_400_000);
  if (daysLeft <= 0) return { key: "expired", label: "Expired", daysLeft };
  if (daysLeft <= 30) return { key: "expiring", label: "Expiring soon", daysLeft };
  return { key: "active", label: "Active", daysLeft };
}

function formatDate(raw?: string): string {
  if (!raw) return "—";
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? "—" : formatLocalDateYMD(d);
}

const COMMON_REGISTRATIONS = [
  {
    title: "Udyam Registration (MSME)",
    tag: "MSME",
    description:
      "Official Ministry of MSME registration that enables access to priority-sector lending, subsidies, and government tenders.",
    href: "https://udyamregistration.gov.in/",
    linkLabel: "udyamregistration.gov.in",
    icon: Building2,
  },
  {
    title: "GST Registration",
    tag: "Tax",
    description:
      "Required for businesses crossing GST turnover thresholds or making inter-state taxable supplies, and essential for B2B ITC claims.",
    href: "https://www.gst.gov.in/",
    linkLabel: "gst.gov.in",
    icon: FileText,
  },
  {
    title: "FSSAI Registration / License",
    tag: "Food safety",
    description:
      "Mandatory for businesses involved in manufacturing, storing, distributing, retailing, or catering food products.",
    href: "https://foscos.fssai.gov.in/",
    linkLabel: "foscos.fssai.gov.in",
    icon: ShieldCheck,
  },
  {
    title: "Trade License & Shop Act",
    tag: "State / municipal",
    description:
      "Premises and workplace registrations governing operating hours, commercial location approval, and employee terms.",
    href: null,
    linkLabel: "Issued by your municipal body or state labour portal",
    icon: Landmark,
  },
];

export default function Licenses() {
  const { user, isLoaded } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? "";

  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusKey>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchLicenses = useCallback(async () => {
    if (!email) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const res = await axios.get<LicenseRecord[]>("/api/licenses", { params: { email } });
      setLicenses(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if (axios.isAxiosError<{ error?: string }>(err)) {
        setLoadError(err.response?.data?.error || "Could not load your saved licenses.");
      } else {
        setLoadError("Could not load your saved licenses.");
      }
    } finally {
      setLoading(false);
    }
  }, [email]);

  useEffect(() => {
    if (isLoaded) {
      void fetchLicenses();
    }
  }, [isLoaded, fetchLicenses]);

  const enriched = useMemo(
    () =>
      licenses.map((lic) => ({
        ...lic,
        statusInfo: getLicenseStatus(lic.expiryDate),
      })),
    [licenses]
  );

  const counts = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    for (const item of enriched) {
      if (item.statusInfo.key === "expired") expired++;
      else if (item.statusInfo.key === "expiring") expiring++;
      else active++;
    }
    return { all: enriched.length, active, expiring, expired };
  }, [enriched]);

  const visibleLicenses = useMemo(() => {
    if (statusFilter === "all") return enriched;
    return enriched.filter((item) => item.statusInfo.key === statusFilter);
  }, [enriched, statusFilter]);

  async function handleDelete(id: string) {
    setDeletingId(id);
    setLoadError(null);
    try {
      await axios.delete("/api/licenses", { params: { id, email: email || undefined } });
      setConfirmDeleteId(null);
      await fetchLicenses();
    } catch (err) {
      if (axios.isAxiosError<{ error?: string }>(err)) {
        setLoadError(err.response?.data?.error || "Could not remove that license record.");
      } else {
        setLoadError("Could not remove that license record.");
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main id="licenses-main" tabIndex={-1}>
      {/* Hero */}
      <section className={`${marketing.container} ${marketing.hero}`} aria-labelledby="licenses-page-title">
        <div className={marketing.heroGrid}>
          <div>
            <p className={marketing.heroLabel}>Licenses &amp; compliance · Indian SMBs</p>
            <h1 id="licenses-page-title" className={styles.headline}>
              Keep business licenses on schedule.
            </h1>
            <p className={marketing.heroDescription}>
              Record registrations, license numbers, issuing authorities, and renewal dates in one place—and see which records are active, expiring within 30 days, or overdue.
            </p>
            <div className={marketing.buttonRow}>
              <a href="#add-license" className={marketing.primaryButton}>
                Add a license <ArrowDown size={17} aria-hidden="true" />
              </a>
              <a href="#your-records" className={marketing.secondaryButton}>
                Your records ({counts.all})
              </a>
            </div>
          </div>

          <div className={`${marketing.previewStage} ${styles.snapshotStage}`}>
            <div className={marketing.previewLines} aria-hidden="true" />
            <div className={marketing.preview} aria-label="License status summary">
              <div className={marketing.previewHeader}>
                <span className={marketing.previewTitle}>
                  <span className={marketing.previewMark}>
                    <ShieldCheck size={16} aria-hidden="true" />
                  </span>
                  License status
                </span>
                <span className={marketing.sampleLabel}>Live records</span>
              </div>
              <div className={styles.snapshotBody}>
                <div className={styles.snapshotGrid}>
                  <div className={styles.statTile}>
                    <span className={styles.statLabel}>Active</span>
                    <span className={styles.statValue}>{loading ? "—" : counts.active}</span>
                  </div>
                  <div className={styles.statTile} data-tone="warning">
                    <span className={styles.statLabel}>Expiring ≤30d</span>
                    <span className={styles.statValue}>{loading ? "—" : counts.expiring}</span>
                  </div>
                  <div className={styles.statTile} data-tone="critical">
                    <span className={styles.statLabel}>Expired</span>
                    <span className={styles.statValue}>{loading ? "—" : counts.expired}</span>
                  </div>
                </div>
              </div>
              <div className={styles.snapshotFoot}>
                <span>{counts.all === 0 ? "No licenses recorded yet" : `${counts.all} total saved`}</span>
                <Link href="/dashboard" prefetch={false} className={styles.regLink} style={{ paddingTop: 0, marginTop: 0 }}>
                  Dashboard <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Add License */}
      <section id="add-license" className={marketing.section} aria-labelledby="add-license-title">
        <div className={marketing.container}>
          <div className={styles.workspaceGrid}>
            <div>
              <div className={marketing.sectionIntro}>
                <h2 id="add-license-title">Track every renewal clearly.</h2>
                <p>
                  Keep key details for your statutory registrations organized and linked to your business account.
                </p>
              </div>

              <div className={styles.benefitList}>
                <div className={styles.benefitItem}>
                  <span className={styles.iconTile} aria-hidden="true">
                    <CalendarClock size={20} />
                  </span>
                  <div>
                    <h3>Expiry status at a glance</h3>
                    <p>Every record is automatically labeled Active, Expiring soon (within 30 days), or Expired based on its expiry date.</p>
                  </div>
                </div>

                <div className={styles.benefitItem}>
                  <span className={styles.iconTile} aria-hidden="true">
                    <FileCheck2 size={20} />
                  </span>
                  <div>
                    <h3>Structured registration details</h3>
                    <p>Store license numbers, categories, issuing authorities, renewal frequencies, and remarks for quick checks.</p>
                  </div>
                </div>

                <div className={styles.benefitItem}>
                  <span className={styles.iconTile} aria-hidden="true">
                    <LayoutDashboard size={20} />
                  </span>
                  <div>
                    <h3>Synced with your Dashboard</h3>
                    <p>Licenses saved here appear directly in your Dashboard compliance section and are scoped to your signed-in business.</p>
                  </div>
                </div>
              </div>

              <p className={styles.honestNote}>
                <Info size={16} aria-hidden="true" />
                <span>
                  Solicio stores license metadata and renewal dates only. Document PDF uploads and automated email/SMS reminders are not included yet.
                </span>
              </p>
            </div>

            <AddLicenseCard email={email} onCreated={fetchLicenses} />
          </div>
        </div>
      </section>

      {/* Saved License Records */}
      <section id="your-records" className={marketing.section} aria-labelledby="your-records-title">
        <div className={marketing.container}>
          <div className={marketing.sectionIntro}>
            <h2 id="your-records-title">Your saved licenses.</h2>
            <p>Sorted by nearest expiry date so upcoming renewals appear first.</p>
          </div>

          <div className={styles.recordsToolbar}>
            <div className={styles.filters} role="group" aria-label="Filter licenses by status">
              {(
                [
                  { key: "all", label: `All (${counts.all})` },
                  { key: "active", label: `Active (${counts.active})` },
                  { key: "expiring", label: `Expiring (${counts.expiring})` },
                  { key: "expired", label: `Expired (${counts.expired})` },
                ] as const
              ).map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={statusFilter === key}
                  onClick={() => setStatusFilter(key)}
                  className={`${styles.filterPill} ${statusFilter === key ? styles.filterPillActive : ""}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void fetchLicenses()}
              disabled={loading}
              className={styles.refreshButton}
            >
              <RefreshCw size={15} className={loading ? styles.spin : undefined} aria-hidden="true" />
              Refresh
            </button>
          </div>

          {loadError && (
            <div className={`${styles.alertBox} ${styles.alertError}`} role="alert" style={{ marginTop: 16 }}>
              <AlertCircle size={17} aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          )}

          {loading ? (
            <div className={styles.stateBox} role="status">
              <Loader2 size={24} className={styles.spin} aria-hidden="true" />
              <p>Loading your license records…</p>
            </div>
          ) : visibleLicenses.length === 0 ? (
            <div className={styles.stateBox}>
              <FileCheck2 size={26} aria-hidden="true" />
              <h3>
                {counts.all === 0 ? "No licenses recorded yet" : `No ${statusFilter} licenses`}
              </h3>
              <p>
                {counts.all === 0
                  ? "Use the form above to add GST, Udyam, FSSAI, Trade License, or any other registration you want to track."
                  : "Try switching the status filter above to see your other saved records."}
              </p>
              {counts.all === 0 ? (
                <a href="#add-license" className={marketing.secondaryButton}>
                  Add your first license
                </a>
              ) : (
                <button
                  type="button"
                  className={marketing.secondaryButton}
                  onClick={() => setStatusFilter("all")}
                >
                  Show all records
                </button>
              )}
            </div>
          ) : (
            <div className={styles.recordsGrid}>
              {visibleLicenses.map((lic) => {
                const { key, label, daysLeft } = lic.statusInfo;
                const isConfirming = confirmDeleteId === lic._id;
                const isDeleting = deletingId === lic._id;

                return (
                  <article key={lic._id} className={styles.recordCard}>
                    <div className={styles.recordTop}>
                      <div className={styles.recordTitleGroup}>
                        <span className={styles.iconTile} aria-hidden="true">
                          <FileText size={19} />
                        </span>
                        <div>
                          <h3>{lic.licenseName}</h3>
                          <p className={styles.recordAuthority}>{lic.issuingAuthority}</p>
                        </div>
                      </div>
                      <span className={styles.statusPill} data-tone={key}>
                        {label}
                      </span>
                    </div>

                    <dl className={styles.metaGrid}>
                      <div className={styles.metaTile}>
                        <dt>Category</dt>
                        <dd>{lic.licenseCategory || "Business"}</dd>
                      </div>
                      <div className={styles.metaTile}>
                        <dt>License number</dt>
                        <dd>{lic.licenseNumber || "—"}</dd>
                      </div>
                      <div className={styles.metaTile}>
                        <dt>Issue date</dt>
                        <dd>{formatDate(lic.issueDate)}</dd>
                      </div>
                      <div className={styles.metaTile}>
                        <dt>Expiry date</dt>
                        <dd>{formatDate(lic.expiryDate)}</dd>
                      </div>
                    </dl>

                    {lic.remarks && <p className={styles.remarks}>{lic.remarks}</p>}

                    <div className={styles.recordFooter}>
                      <span>
                        {daysLeft === null
                          ? "No expiry date"
                          : daysLeft <= 0
                          ? `Expired ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? "" : "s"} ago`
                          : `${daysLeft} day${daysLeft === 1 ? "" : "s"} remaining`}
                        {lic.renewalRequired === false
                          ? " · No renewal"
                          : lic.renewalFrequency
                          ? ` · ${lic.renewalFrequency}`
                          : ""}
                      </span>

                      <div className={styles.deleteActions}>
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              className={styles.dangerButton}
                              disabled={isDeleting}
                              onClick={() => void handleDelete(lic._id)}
                            >
                              {isDeleting ? "Removing…" : "Confirm remove"}
                            </button>
                            <button
                              type="button"
                              className={styles.ghostButton}
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className={styles.ghostButton}
                            onClick={() => setConfirmDeleteId(lic._id)}
                            aria-label={`Remove ${lic.licenseName}`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Common Registrations */}
      <section id="common-registrations" className={marketing.section} aria-labelledby="common-reg-title">
        <div className={marketing.container}>
          <div className={marketing.sectionIntro}>
            <h2 id="common-reg-title">Common Indian business registrations.</h2>
            <p>Quick links to official portals for registrations frequently tracked by SMBs.</p>
          </div>

          <div className={styles.regGrid}>
            {COMMON_REGISTRATIONS.map(({ title, tag, description, href, linkLabel, icon: Icon }) => (
              <div key={title} className={styles.regCard}>
                <div className={styles.regTop}>
                  <span className={styles.iconTile} aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  <span className={styles.regBadge}>{tag}</span>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" className={styles.regLink}>
                    Visit {linkLabel} <ArrowUpRight size={15} aria-hidden="true" />
                  </a>
                ) : (
                  <span className={styles.regNote}>{linkLabel}</span>
                )}
              </div>
            ))}
          </div>

          <p className={styles.disclaimer}>
            Reference only—applicability varies by state, turnover, and business activity. Solicio does not file government applications or provide legal advice.
          </p>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className={marketing.cta} aria-labelledby="licenses-cta-title">
        <div className={`${marketing.container} ${marketing.ctaInner}`}>
          <div>
            <h2 id="licenses-cta-title">See compliance alongside your books.</h2>
            <p>Open your dashboard to review licenses, GST readiness, inventory, and cash flow in one place.</p>
          </div>
          <div className={marketing.buttonRow}>
            <Link href="/dashboard" prefetch={false} className={marketing.primaryButton}>
              Open dashboard <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <Link href="/business" prefetch={false} className={marketing.secondaryButton}>
              Business guides <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
