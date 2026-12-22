"use client";

import { useState } from "react";
import {
  CheckCircle2,
  FileJson,
  GitCompareArrows,
  Landmark,
  Printer,
  Truck,
} from "lucide-react";
import styles from "./Homepage.module.css";

type ShowcaseTab = "books" | "gstr2b" | "gstr1" | "print";

const tabs: Array<{
  id: ShowcaseTab;
  label: string;
  icon: typeof Landmark;
}> = [
  { id: "books", label: "Books of accounts", icon: Landmark },
  { id: "gstr2b", label: "GSTR-2B match", icon: GitCompareArrows },
  { id: "gstr1", label: "GSTR-1 & E-Way Bill", icon: FileJson },
  { id: "print", label: "Tally-style printing", icon: Printer },
];

export function GstBooksShowcase() {
  const [active, setActive] = useState<ShowcaseTab>("books");

  return (
    <section
      id="gst-books"
      className={styles.section}
      aria-labelledby="gst-books-title"
    >
      <div className={styles.container}>
        <div className={styles.sectionIntro}>
          <h2 id="gst-books-title">Built for real Indian GST workflows.</h2>
          <p>
            Maintain clean books automatically, reconcile GSTR-2B without spreadsheets, export GSTR-1 JSON in one click, and print Rule 46 invoices just like Tally.
          </p>
        </div>

        <div className={styles.showcaseTabs} role="tablist" aria-label="GST and Books capabilities">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active === id}
              data-active={active === id}
              onClick={() => setActive(id)}
              className={styles.showcaseTab}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {active === "books" && (
          <div className={styles.showcaseFrame} role="tabpanel">
            <div className={styles.showcaseCopy}>
              <span className={styles.showcaseEyebrow}>Easy book maintenance</span>
              <h3>Five connected books, updated on every bill.</h3>
              <p>
                Every sale, purchase, payment, and reversal automatically feeds your books—no duplicate entry and no end-of-month Excel cleanup.
              </p>
              <ul className={styles.showcaseList}>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Purchase & Sales Registers tagged for GSTR-2B and e-Invoice</li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Cash & Bank Book with automatic immediate settlements</li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Chronological Day Book with reversal-safe audit trail</li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Output vs Eligible ITC GST summary + HSN/SAC tables & CSV exports</li>
              </ul>
            </div>

            <div className={styles.showcaseVisual} aria-label="Sample Books of Accounts preview">
              <div className={styles.showcaseVisualHead}>
                <span>Books of accounts · FY 2026–27</span>
                <span className={styles.sampleLabel}>Sample data</span>
              </div>
              <div className={styles.showcaseVisualBody}>
                <div className={styles.miniStatRow}>
                  <div className={styles.miniStat}>
                    <span>Output GST</span>
                    <strong>₹1,24,200</strong>
                  </div>
                  <div className={styles.miniStat}>
                    <span>Eligible ITC</span>
                    <strong>₹1,35,000</strong>
                  </div>
                  <div className={styles.miniStat}>
                    <span>Excess ITC</span>
                    <strong>₹10,800</strong>
                  </div>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table className={styles.miniTable}>
                    <thead>
                      <tr>
                        <th>Voucher</th>
                        <th>Party</th>
                        <th className={styles.miniNum}>Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><span className={styles.miniMono}>PUR-2026-001</span><span className={styles.miniSub}>Purchase · B2B</span></td>
                        <td>Apex Distributors<span className={styles.miniSub}>27AABCU9603R1ZN</span></td>
                        <td className={styles.miniNum}>₹8,85,000</td>
                        <td><span className={styles.statusTag} data-tone="good">Ready for 2B</span></td>
                      </tr>
                      <tr>
                        <td><span className={styles.miniMono}>SAL-2026-004</span><span className={styles.miniSub}>Sale · B2B</span></td>
                        <td>Lavya Enterprises<span className={styles.miniSub}>27AABCU9603R1ZN</span></td>
                        <td className={styles.miniNum}>₹3,21,600</td>
                        <td><span className={styles.statusTag} data-tone="good">IRN Generated</span></td>
                      </tr>
                      <tr>
                        <td><span className={styles.miniMono}>EXP-2026-012</span><span className={styles.miniSub}>Cash & bank</span></td>
                        <td>Warehouse Rent</td>
                        <td className={styles.miniNum}>₹42,000</td>
                        <td><span className={styles.statusTag}>In Day Book</span></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {active === "gstr2b" && (
          <div className={styles.showcaseFrame} role="tabpanel">
            <div className={styles.showcaseCopy}>
              <span className={styles.showcaseEyebrow}>Smart ITC protection</span>
              <h3>Reconcile GSTR-2B in seconds, and save every month.</h3>
              <p>
                Drag and drop GST Portal JSON, CSV, or copy-paste directly from Excel. Solicio matches bills across ±1 month, handles supplier credit notes, and persists decisions in MongoDB.
              </p>
              <ul className={styles.showcaseList}>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Parses <code>docdata.b2b</code> & <code>cdnr</code> credit/debit notes + RCM & ineligible flags</li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Fuzzy invoice matching (<code>PUR-2026-001</code> ≈ <code>PUR/2026/1</code>)</li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> One-click <strong>Record bill</strong> pre-fills missing supplier invoices</li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Server-side pagination for large monthly datasets</li>
              </ul>
            </div>

            <div className={styles.showcaseVisual} aria-label="Sample GSTR-2B Reconciliation preview">
              <div className={styles.showcaseVisualHead}>
                <span>GSTR-2B Reconciliation · ±1 Month</span>
                <span className={styles.sampleLabel}>Sample data</span>
              </div>
              <div className={styles.showcaseVisualBody}>
                <div className={styles.miniStatRow}>
                  <div className={styles.miniStat}>
                    <span>Matched ITC</span>
                    <strong>₹1,35,000</strong>
                  </div>
                  <div className={styles.miniStat}>
                    <span>ITC at risk</span>
                    <strong>₹500</strong>
                  </div>
                  <div className={styles.miniStat}>
                    <span>Missing in Books</span>
                    <strong>1 bill</strong>
                  </div>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table className={styles.miniTable}>
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Match</th>
                        <th className={styles.miniNum}>Diff</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><span className={styles.miniMono}>PUR-2026-001</span><span className={styles.miniSub}>Apex Distributors</span></td>
                        <td><span className={styles.statusTag} data-tone="good">Matched</span></td>
                        <td className={styles.miniNum}>₹0.00</td>
                        <td><span className={styles.miniSub}>Accept ITC</span></td>
                      </tr>
                      <tr>
                        <td><span className={styles.miniMono}>PUR/2026/3</span><span className={styles.miniSub}>≈ PUR-2026-003 · ±1 Mo</span></td>
                        <td><span className={styles.statusTag} data-tone="good">Probable</span></td>
                        <td className={styles.miniNum}>₹0.00</td>
                        <td><span className={styles.miniSub}>Verify</span></td>
                      </tr>
                      <tr>
                        <td><span className={styles.miniMono}>SUP-2B-091</span><span className={styles.miniSub}>Not in Purchase Book</span></td>
                        <td><span className={styles.statusTag} data-tone="warn">Missing</span></td>
                        <td className={styles.miniNum}>−₹1,800</td>
                        <td><span className={styles.statusTag} data-tone="good">Record bill →</span></td>
                      </tr>
                      <tr>
                        <td><span className={styles.miniMono}>CRN-2026-01</span><span className={styles.miniSub}>Credit note (cdnr)</span></td>
                        <td><span className={styles.statusTag} data-tone="risk">CRN</span></td>
                        <td className={styles.miniNum}>−₹360</td>
                        <td><span className={styles.miniSub}>Adjust ITC</span></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {active === "gstr1" && (
          <div className={styles.showcaseFrame} role="tabpanel">
            <div className={styles.showcaseCopy}>
              <span className={styles.showcaseEyebrow}>Filing & dispatch ready</span>
              <h3>GSTR-1 JSON, e-Invoice IRN, and E-Way Bills together.</h3>
              <p>
                Generate clean GSTR-1 Offline Tool JSON straight from your Sales Register, validate NIC Schema v1.1 invoices with QR codes, and track E-Way Bills for shipments over ₹50,000.
              </p>
              <ul className={styles.showcaseList}>
                <li><CheckCircle2 size={17} aria-hidden="true" /> One-click GSTR-1 JSON grouped into <code>b2b</code>, <code>b2cs</code>, and <code>hsn.data</code></li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Sandbox IRN + scannable QR code & 24-hour cancellation rule</li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Reversal guard prevents deleting active IRN-stamped sales</li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> E-Way Bill generator with Rule 138(10) distance validity</li>
              </ul>
            </div>

            <div className={styles.showcaseVisual} aria-label="Sample GSTR-1 and E-Way Bill preview">
              <div className={styles.showcaseVisualHead}>
                <span>Compliance Pipeline · Sandbox-ready</span>
                <span className={styles.sampleLabel}>Zero API keys needed</span>
              </div>
              <div className={styles.showcaseVisualBody}>
                <div className={styles.miniCardGrid}>
                  <div className={styles.miniCard}>
                    <h4>GSTR-1 JSON Export</h4>
                    <p>Downloads <code>gstr1-GSTIN-MMYYYY.json</code> with B2B IRNs, B2CS buckets, HSN totals, and cancelled counts.</p>
                  </div>
                  <div className={styles.miniCard}>
                    <h4>NIC Schema v1.1 Check</h4>
                    <p>Pre-validates GSTIN checksums, 6-digit pincodes, HSN codes, 16-char invoice numbers, and paise-exact math.</p>
                  </div>
                  <div className={styles.miniCard}>
                    <h4><Truck size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} aria-hidden="true" />E-Way Bill (&gt; ₹50,000)</h4>
                    <p>Calculates 200 km/day (Regular) or 20 km/day (ODC) validity for Road, Rail, Air, or Ship dispatch.</p>
                  </div>
                  <div className={styles.miniCard}>
                    <h4>Plain-English Error Fixes</h4>
                    <p>Persistent error panels explain every NIC error code (like <code>2148</code>, <code>2172</code>, <code>3028</code>) and how to fix it.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {active === "print" && (
          <div className={styles.showcaseFrame} role="tabpanel">
            <div className={styles.showcaseCopy}>
              <span className={styles.showcaseEyebrow}>Tally-style configuration</span>
              <h3>Print every bill exactly the way your business wants.</h3>
              <p>
                Configure your default layout once in Settings—or tweak it live inside any invoice preview before printing to PDF or thermal paper.
              </p>
              <ul className={styles.showcaseList}>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Choose <strong>A4 Standard</strong>, <strong>A5 Half-page</strong>, or <strong>80mm Thermal</strong> receipt</li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> 3 templates: <strong>Classic (Tally Box)</strong>, <strong>Modern Clean</strong>, <strong>Simple Ink-Saver</strong></li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> 1–3 copies per print (Original / Duplicate / Triplicate)</li>
                <li><CheckCircle2 size={17} aria-hidden="true" /> Toggle logo, GSTIN, HSN table, amount in words, bank/UPI, QR, and signatory</li>
              </ul>
            </div>

            <div className={styles.showcaseVisual} aria-label="Sample Tally-style invoice preview">
              <div className={styles.showcaseVisualHead}>
                <span>Rule 46 Tax Invoice · Print Formats</span>
                <span className={styles.sampleLabel}>Configurable</span>
              </div>
              <div className={styles.showcaseVisualBody}>
                <div className={styles.miniStatRow}>
                  <div className={styles.miniStat}>
                    <span>Paper sizes</span>
                    <strong>A4 · A5 · 80mm</strong>
                  </div>
                  <div className={styles.miniStat}>
                    <span>Templates</span>
                    <strong>Classic · Modern</strong>
                  </div>
                  <div className={styles.miniStat}>
                    <span>Copies</span>
                    <strong>1 / 2 / 3 sets</strong>
                  </div>
                </div>
                <div className={styles.miniCard}>
                  <h4>Included on every printed invoice</h4>
                  <p>
                    Seller & Buyer GSTINs · Place of Supply · Reverse Charge · HSN/SAC Tax Summary · CGST / SGST / IGST / Cess breakup · Round-off · Amount in Indian words · Bank & UPI details · Declaration · Authorized signatory · IRN & QR code when generated.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
