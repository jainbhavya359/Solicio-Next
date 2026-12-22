"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useUser } from "@clerk/nextjs";
import {
  Building2,
  Calendar,
  Edit2,
  FileText,
  Hash,
  History,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
  User,
  Users,
} from "lucide-react";
import PartyModal, { type PartyRecord } from "./PartyModal";
import PaymentModal from "./PaymentModal";
import PartyLedgerModal from "./PartyLedgerModal";
import styles from "@/src/features/dashboard/Dashboard.module.css";

function getCreditStatus(
  lastTxDate: string | Date | undefined,
  terms: string | undefined,
  totalAmount: number
): { text: string; tone: "positive" | "warning" | "critical" } | null {
  if (!terms || terms === "Immediate" || terms === "Standard Terms" || totalAmount === 0 || !lastTxDate) {
    return null;
  }

  const match = terms.match(/Net (\d+)/);
  if (!match) return null;

  const creditDays = parseInt(match[1], 10);
  const txDate = new Date(lastTxDate);
  const dueDate = new Date(txDate.getTime() + creditDays * 86_400_000);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  dueDate.setHours(0, 0, 0, 0);

  const diffDays = Math.ceil((dueDate.getTime() - today.getTime()) / 86_400_000);
  if (diffDays < 0) {
    return { text: `Overdue ${Math.abs(diffDays)}d`, tone: "critical" };
  }
  if (diffDays === 0) {
    return { text: "Due today", tone: "warning" };
  }
  return { text: `${diffDays}d left`, tone: "positive" };
}

export default function PartiesDirectory({ initialSearch = "", settlement, clearSettlement }: {
  initialSearch?: string;
  settlement?: "PAY" | "RECEIVE";
  clearSettlement?: () => void;
}) {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const [records, setParties] = useState<PartyRecord[]>([]);
  const parties = settlement ? records.filter(p => settlement === "PAY"
    ? (p.totalPurchases ?? 0) > (p.totalPaid ?? 0)
    : (p.totalSales ?? 0) > (p.totalReceived ?? 0)) : records;
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [showModal, setShowModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [selectedParty, setSelectedParty] = useState<PartyRecord | null>(null);

  const fetchParties = useCallback(async () => {
    if (!email) return;
    setLoading(true);
    try {
      const res = await axios.get<PartyRecord[]>("/api/parties", {
        params: { email, search, t: Date.now() },
      });
      setParties(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [email, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchParties();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchParties]);

  const totalToTake = parties.reduce(
    (sum, party) => sum + ((party.totalSales || 0) - (party.totalReceived || 0)),
    0
  );
  const totalToGive = parties.reduce(
    (sum, party) => sum + ((party.totalPurchases || 0) - (party.totalPaid || 0)),
    0
  );
  const netBalance = totalToTake - totalToGive;
  const totalReceived = parties.reduce((sum, party) => sum + (party.totalReceived || 0), 0);
  const totalPaid = parties.reduce((sum, party) => sum + (party.totalPaid || 0), 0);
  const currentBalance = totalReceived - totalPaid;

  return (
    <div className={styles.sectionStack}>
      {settlement && <div className={styles.toolbar}>
        <strong>{settlement === "PAY" ? "Choose a supplier to pay" : "Choose a customer to record a receipt"}</strong>
        <button type="button" className={styles.quietButton} onClick={clearSettlement}>Show all parties</button>
      </div>}
      <div className={styles.toolbar}>
        <div className={styles.searchBar} style={{ flex: "1 1 260px", maxWidth: 420 }}>
          <Search size={17} aria-hidden="true" style={{ color: "var(--muted)", flexShrink: 0 }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers or suppliers…"
            className={styles.searchInput}
            aria-label="Search parties"
            data-shortcut={settlement === "PAY" ? "payment" : settlement === "RECEIVE" ? "receipt" : undefined}
          />
        </div>

        <button
          type="button"
          data-shortcut="contact"
          onClick={() => {
            setSelectedParty(null);
            setShowModal(true);
          }}
          className={styles.primaryButton}
        >
          <Plus size={16} aria-hidden="true" />
          New contact
        </button>
      </div>

      {/* Summary KPIs */}
      <div className={styles.kpiGrid}>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall} data-tone="positive">
            <TrendingUp size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>To take (receivables)</p>
            <p className={styles.kpiValue} style={{ color: "var(--brand)" }}>
              ₹{totalToTake.toLocaleString("en-IN")}
            </p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall} data-tone="critical">
            <TrendingDown size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>To give (payables)</p>
            <p className={styles.kpiValue} style={{ color: "var(--risk)" }}>
              ₹{totalToGive.toLocaleString("en-IN")}
            </p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall}>
            <Users size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Net position</p>
            <p className={styles.kpiValue}>
              {netBalance >= 0 ? "+" : "-"}₹{Math.abs(netBalance).toLocaleString("en-IN")}
            </p>
          </div>
        </article>
        <article className={styles.kpiTile} style={{ background: "var(--stage)", borderColor: "var(--chart)", color: "var(--stage-ink)" }}>
          <span className={styles.iconTileSmall} style={{ background: "var(--surface)", color: "var(--brand)" }}>
            <FileText size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel} style={{ color: "var(--stage-ink)" }}>Net cash settled</p>
            <p className={styles.kpiValue} style={{ color: "var(--stage-ink)" }}>
              ₹{currentBalance.toLocaleString("en-IN")}
            </p>
          </div>
        </article>
      </div>

      {/* Directory Grid */}
      {loading ? (
        <div className={styles.threeCol}>
          {[0, 1, 2].map((i) => (
            <div key={i} className={styles.skeleton} style={{ height: 220 }} />
          ))}
        </div>
      ) : parties.length === 0 ? (
        <div className={styles.emptyCard}>
          <Users size={28} aria-hidden="true" />
          <p style={{ fontWeight: 570, color: "var(--ink)" }}>{settlement ? "No matching outstanding balances" : "No contacts found"}</p>
          {!settlement && <p>Add customers and suppliers to track balances and payment settlements.</p>}
        </div>
      ) : (
        <div className={styles.threeCol}>
          {parties.map((party) => {
            const toTake = (party.totalSales || 0) - (party.totalReceived || 0);
            const toGive = (party.totalPurchases || 0) - (party.totalPaid || 0);
            const creditStatus =
              party.category === "Company"
                ? getCreditStatus(
                    party.lastTransactionDate,
                    party.paymentTerms,
                    party.type === "Customer" ? party.totalSales || 0 : party.totalPurchases || 0
                  )
                : null;

            return (
              <article key={party._id} className={styles.subCard}>
                <div className={styles.panelHeader}>
                  <div className={styles.panelHeaderLeft}>
                    <span className={styles.iconTile}>
                      {party.category === "Company" ? (
                        <Building2 size={18} aria-hidden="true" />
                      ) : (
                        <User size={18} aria-hidden="true" />
                      )}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <h3 className={styles.panelTitle} style={{ fontSize: "1.02rem" }}>
                        {party.name}
                      </h3>
                      <p className={styles.panelSubtitle}>
                        {party.category} · {party.type}
                      </p>
                    </div>
                  </div>
                  {creditStatus && (
                    <span className={styles.pill} data-tone={creditStatus.tone}>
                      <Calendar size={12} aria-hidden="true" />
                      {creditStatus.text}
                    </span>
                  )}
                </div>

                <div className={styles.panelBody} style={{ display: "grid", gap: 10, flex: 1 }}>
                  <div style={{ display: "grid", gap: 6, fontSize: "0.86rem", color: "var(--muted)" }}>
                    {party.phone && (
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Phone size={14} aria-hidden="true" />
                        <span>{party.phone}</span>
                      </div>
                    )}
                    {party.emailAddress && (
                      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                        <Mail size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {party.emailAddress}
                        </span>
                      </div>
                    )}
                    {party.gstin && (
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Hash size={14} aria-hidden="true" />
                        <span style={{ color: "var(--ink)", fontWeight: 540 }}>{party.gstin}</span>
                      </div>
                    )}
                    {party.state && (
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <MapPin size={14} aria-hidden="true" />
                        <span>{party.state}</span>
                      </div>
                    )}
                  </div>

                  <div className={styles.healthBreakdownGrid} style={{ marginTop: "auto" }}>
                    <div className={styles.metricTile}>
                      <span className={styles.metricLabel}>To take</span>
                      <span className={styles.metricValue} style={{ color: toTake > 0 ? "var(--brand)" : "var(--ink)" }}>
                        ₹{toTake.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className={styles.metricTile}>
                      <span className={styles.metricLabel}>To give</span>
                      <span className={styles.metricValue} style={{ color: toGive > 0 ? "var(--risk)" : "var(--ink)" }}>
                        ₹{toGive.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>

                <div className={styles.panelFooter} style={{ flexWrap: "wrap", gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedParty(party);
                      setShowLedgerModal(true);
                    }}
                    className={styles.quietButton}
                    style={{ minHeight: 34, padding: "4px 10px", fontSize: "0.8rem" }}
                  >
                    <History size={13} aria-hidden="true" />
                    History
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedParty(party);
                      setShowModal(true);
                    }}
                    className={styles.quietButton}
                    style={{ minHeight: 34, padding: "4px 10px", fontSize: "0.8rem" }}
                  >
                    <Edit2 size={13} aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedParty(party);
                      setShowPaymentModal(true);
                    }}
                    className={styles.primaryButton}
                    style={{ minHeight: 34, padding: "4px 12px", fontSize: "0.8rem", marginLeft: "auto" }}
                  >
                    {settlement === "PAY" ? "Record payment" : settlement === "RECEIVE" ? "Record receipt" : "Settle"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PartyModal
        open={showModal}
        onClose={() => {
          setShowModal(false);
          setSelectedParty(null);
        }}
        email={email || ""}
        onSave={fetchParties}
        initialData={selectedParty}
      />

      {showPaymentModal && selectedParty && (
        <PaymentModal
          initialType={settlement}
          open={showPaymentModal}
          onClose={() => setShowPaymentModal(false)}
          party={selectedParty}
          email={email || ""}
          onSave={fetchParties}
        />
      )}

      {showLedgerModal && selectedParty && (
        <PartyLedgerModal
          open={showLedgerModal}
          onClose={() => setShowLedgerModal(false)}
          party={selectedParty}
          email={email || ""}
        />
      )}
    </div>
  );
}
