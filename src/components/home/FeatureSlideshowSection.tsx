"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  FileCheck2,
  FileSpreadsheet,
  GitCompareArrows,
  Landmark,
  Lock,
  Package,
  Pause,
  Play,
  QrCode,
  TrendingUp,
  Truck,
} from "lucide-react";
import styles from "./Homepage.module.css";

interface SlideItem {
  id: string;
  label: string;
  eyebrow: string;
  title: string;
  description: string;
  highlights: string[];
  route: string;
  icon: typeof TrendingUp;
  renderPreview: () => React.ReactNode;
}

const SLIDE_INTERVAL_MS = 5500;

const trendBars = [34, 48, 41, 62, 56, 78, 92];

const slides: SlideItem[] = [
  {
    id: "overview",
    label: "Overview",
    eyebrow: "Fast SSR Dashboard",
    title: "Business Overview & Health Score",
    description:
      "See revenue, net profit, inventory, orders, and your real-time 0–100 Business Health Score the moment you open Solicio—backed by Redis caching.",
    highlights: [
      "Current vs previous period comparisons",
      "Switch charts between Curve and Bar views",
      "Upstash Redis cache for instant reloads",
    ],
    route: "localhost:3000/dashboard · Overview",
    icon: TrendingUp,
    renderPreview: () => (
      <div className={styles.slideCanvas}>
        <div className={styles.slideMiniKpis}>
          <div className={styles.miniStat}>
            <span>Total revenue</span>
            <strong>₹6,20,000</strong>
            <em className={styles.slideDeltaGood}>↗ 14.2%</em>
          </div>
          <div className={styles.miniStat}>
            <span>Net profit</span>
            <strong>₹1,18,400</strong>
            <em className={styles.slideDeltaGood}>↗ 9.8%</em>
          </div>
          <div className={styles.miniStat}>
            <span>Inventory units</span>
            <strong>142</strong>
            <em className={styles.slideDeltaMuted}>Healthy</em>
          </div>
        </div>

        <div className={styles.slideSplit}>
          <div className={styles.slideCard}>
            <div className={styles.slideCardHead}>
              <span>Sales trend (7 days)</span>
              <span className={styles.statusTag} data-tone="good">Curve / Bar</span>
            </div>
            <div className={styles.slideBars} aria-hidden="true">
              {trendBars.map((h, i) => (
                <div key={i} className={styles.slideBarCol}>
                  <span className={styles.slideBarPrev} style={{ height: `${Math.max(18, h - 18)}%` }} />
                  <span className={styles.slideBarCurr} style={{ height: `${h}%` }} />
                </div>
              ))}
            </div>
          </div>

          <div className={styles.slideCard}>
            <div className={styles.slideCardHead}>
              <span>Health Score</span>
              <Activity size={14} aria-hidden="true" />
            </div>
            <div className={styles.slideScoreRow}>
              <div className={styles.slideScoreRing}>
                <strong>78</strong>
                <span>/100</span>
              </div>
              <div className={styles.slideScoreBars}>
                <div><span>Sales</span><b>82</b></div>
                <div><span>Movement</span><b>74</b></div>
                <div><span>Inventory</span><b>76</b></div>
                <div><span>Activity</span><b>80</b></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "books",
    label: "Books",
    eyebrow: "Easy Book Maintenance",
    title: "Five Connected Books of Accounts",
    description:
      "Purchase Register, Sales Register, Cash & Bank Book, Day Book, and GST Summary stay automatically updated on every voucher—zero manual bookkeeping.",
    highlights: [
      "GST-ready Purchase & Sales registers",
      "FY, Quarter, Last Month & custom date presets",
      "One-click CSV export for every book",
    ],
    route: "localhost:3000/dashboard · Books",
    icon: Landmark,
    renderPreview: () => (
      <div className={styles.slideCanvas}>
        <div className={styles.slideMiniTabs}>
          <span data-active="true">Purchase</span>
          <span>Sales</span>
          <span>Cash & bank</span>
          <span>Day book</span>
          <span>GST summary</span>
        </div>

        <div className={styles.slideMiniKpis}>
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

        <div className={styles.slideCard}>
          <table className={styles.miniTable}>
            <thead>
              <tr>
                <th>Voucher</th>
                <th>Party / GSTIN</th>
                <th className={styles.miniNum}>Total</th>
                <th>Tag</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><span className={styles.miniMono}>PUR-2026-001</span></td>
                <td>Apex Distributors<span className={styles.miniSub}>27AABCU9603R1ZN</span></td>
                <td className={styles.miniNum}>₹8,85,000</td>
                <td><span className={styles.statusTag} data-tone="good">Ready for 2B</span></td>
              </tr>
              <tr>
                <td><span className={styles.miniMono}>SAL-2026-004</span></td>
                <td>Lavya Enterprises<span className={styles.miniSub}>27AABCU9603R1ZN</span></td>
                <td className={styles.miniNum}>₹3,21,600</td>
                <td><span className={styles.statusTag} data-tone="good">IRN Generated</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    ),
  },
  {
    id: "gstr2b",
    label: "GSTR-2B",
    eyebrow: "Automated Reconciliation",
    title: "GSTR-2B Matching & Saved Decisions",
    description:
      "Import GST Portal JSON, CSV, or paste rows straight from Excel. Catch mismatches, credit notes, and missing bills—and save every monthly decision in MongoDB.",
    highlights: [
      "Handles docdata.b2b + cdnr credit/debit notes",
      "Fuzzy invoice matching & ±1 month window",
      "One-click Record bill for missing entries",
    ],
    route: "localhost:3000/dashboard · Books → GSTR-2B match",
    icon: GitCompareArrows,
    renderPreview: () => (
      <div className={styles.slideCanvas}>
        <div className={styles.slideMiniKpis}>
          <div className={styles.miniStat}>
            <span>Matched (exact + fuzzy)</span>
            <strong>14 bills</strong>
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

        <div className={styles.slideCard}>
          <table className={styles.miniTable}>
            <thead>
              <tr>
                <th>Status</th>
                <th>Invoice</th>
                <th className={styles.miniNum}>Tax Diff</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><span className={styles.statusTag} data-tone="good">Matched</span></td>
                <td><span className={styles.miniMono}>PUR-2026-001</span></td>
                <td className={styles.miniNum}>₹0.00</td>
                <td><span className={styles.miniSub}>Accept ITC</span></td>
              </tr>
              <tr>
                <td><span className={styles.statusTag} data-tone="good">Probable</span></td>
                <td><span className={styles.miniMono}>PUR/2026/3</span><span className={styles.miniSub}>±1 Mo · Fuzzy match</span></td>
                <td className={styles.miniNum}>₹0.00</td>
                <td><span className={styles.miniSub}>Verify</span></td>
              </tr>
              <tr>
                <td><span className={styles.statusTag} data-tone="warn">Missing</span></td>
                <td><span className={styles.miniMono}>SUP-2B-091</span></td>
                <td className={styles.miniNum}>−₹1,800</td>
                <td><span className={styles.statusTag} data-tone="good">Record bill →</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    ),
  },
  {
    id: "einvoice",
    label: "GST & IRN",
    eyebrow: "Rule 46 · Sandbox IRP",
    title: "Tally-Style Invoices, IRN QR & E-Way Bill",
    description:
      "Generate professional Rule 46 GST invoices in A4, A5, or 80mm thermal layouts, preview NIC Schema v1.1 IRN + QR codes, and create E-Way Bills over ₹50,000.",
    highlights: [
      "Classic (Tally), Modern & Simple ink-saver formats",
      "Export GSTR-1 JSON with b2b, b2cs & HSN summary",
      "Rule 138(10) E-Way Bill validity calculator",
    ],
    route: "localhost:3000/invoice/SAL-2026-004",
    icon: FileCheck2,
    renderPreview: () => (
      <div className={styles.slideCanvas}>
        <div className={styles.slideInvoiceBox}>
          <div className={styles.slideInvoiceTop}>
            <div>
              <strong>TAX INVOICE · CLASSIC A4</strong>
              <span className={styles.miniSub}>Solicio Traders · GSTIN 09AAACH7409R1ZZ</span>
            </div>
            <span className={styles.statusTag} data-tone="good">IRN Registered</span>
          </div>
          <div className={styles.slideInvoiceMid}>
            <div className={styles.slideInvoiceRows}>
              <div><span>Invoice No</span><b className={styles.miniMono}>SAL-2026-004</b></div>
              <div><span>Supply / POS</span><b>B2B · 27 — Maharashtra</b></div>
              <div><span>Grand Total</span><b>₹3,21,600.00</b></div>
              <div><span>Taxable + IGST</span><b>₹2,70,000 + ₹48,600</b></div>
            </div>
            <div className={styles.slideQrMock} aria-hidden="true">
              <QrCode size={48} strokeWidth={1.5} />
              <span>Sandbox QR</span>
            </div>
          </div>
          <div className={styles.slideInvoiceFoot}>
            <span><Truck size={13} aria-hidden="true" /> E-Way Bill ready (&gt; ₹50,000)</span>
            <span className={styles.statusTag} data-tone="warn">Simulated · Not filed</span>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "inventory",
    label: "Inventory",
    eyebrow: "FIFO Cost Layers",
    title: "Real-Time Stock & Composite Recipes",
    description:
      "Track exact quantities across simple and composite products, view zero-stock catalog items, and calculate accurate COGS with FIFO purchase layers.",
    highlights: [
      "Per-batch FIFO cost consumption on every sale",
      "Composite / bundled item recipes with live max qty",
      "HSN/SAC codes and NIC UQC unit validation",
    ],
    route: "localhost:3000/dashboard · Inventory",
    icon: Package,
    renderPreview: () => (
      <div className={styles.slideCanvas}>
        <div className={styles.slideMiniKpis}>
          <div className={styles.miniStat}>
            <span>Active SKUs</span>
            <strong>28 items</strong>
          </div>
          <div className={styles.miniStat}>
            <span>Valuation (FIFO)</span>
            <strong>₹3,28,500</strong>
          </div>
          <div className={styles.miniStat}>
            <span>Low-stock alerts</span>
            <strong>2 items</strong>
          </div>
        </div>

        <div className={styles.slideCard}>
          <table className={styles.miniTable}>
            <thead>
              <tr>
                <th>Product / HSN</th>
                <th className={styles.miniNum}>Stock</th>
                <th className={styles.miniNum}>FIFO Rate</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Sony Bravia 55&quot;<span className={styles.miniSub}>HSN 8528 · PCS</span></td>
                <td className={styles.miniNum}>10</td>
                <td className={styles.miniNum}>₹75,000</td>
                <td><span className={styles.statusTag} data-tone="good">Fast</span></td>
              </tr>
              <tr>
                <td>Basmati Rice 25kg<span className={styles.miniSub}>HSN 1006 · BAG</span></td>
                <td className={styles.miniNum}>4</td>
                <td className={styles.miniNum}>₹1,820</td>
                <td><span className={styles.statusTag} data-tone="risk">Low stock</span></td>
              </tr>
              <tr>
                <td>USB-C Dock (Saved)<span className={styles.miniSub}>HSN 8471 · PCS</span></td>
                <td className={styles.miniNum}>0</td>
                <td className={styles.miniNum}>₹2,400</td>
                <td><span className={styles.statusTag}>Visible</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    ),
  },
  {
    id: "ledger",
    label: "Ledger",
    eyebrow: "Audit-Safe Accounting",
    title: "Immutable Double-Entry Ledger",
    description:
      "Every posted transaction is immutable, tenant-isolated, and protected by idempotency keys. Mistakes are corrected cleanly via reversal entries—never deleted.",
    highlights: [
      "Reversal guard blocks active IRN-stamped sales",
      "Atomic MongoDB transactions across stock & books",
      "Instant voucher search across history",
    ],
    route: "localhost:3000/dashboard · Ledger",
    icon: BookOpen,
    renderPreview: () => (
      <div className={styles.slideCanvas}>
        <div className={styles.slideCard}>
          <div className={styles.slideCardHead}>
            <span>Chronological Audit Ledger</span>
            <span className={styles.statusTag} data-tone="good">
              <Lock size={11} aria-hidden="true" /> Immutable
            </span>
          </div>
          <table className={styles.miniTable}>
            <thead>
              <tr>
                <th>Entry No</th>
                <th>Type</th>
                <th className={styles.miniNum}>Amount</th>
                <th>Guard</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><span className={styles.miniMono}>SAL-2026-004</span></td>
                <td>Sale · Lavya</td>
                <td className={styles.miniNum}>₹2,70,000</td>
                <td><span className={styles.statusTag} data-tone="good">IRN locked</span></td>
              </tr>
              <tr>
                <td><span className={styles.miniMono}>PUR-2026-001</span></td>
                <td>Purchase · Apex</td>
                <td className={styles.miniNum}>₹7,50,000</td>
                <td><span className={styles.statusTag}>Reversible</span></td>
              </tr>
              <tr>
                <td><span className={styles.miniMono}>REV-2026-002</span></td>
                <td>SaleReturn (Reversal)</td>
                <td className={styles.miniNum}>−₹12,000</td>
                <td><span className={styles.statusTag} data-tone="warn">Audit trail</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    ),
  },
  {
    id: "alerts",
    label: "Alerts",
    eyebrow: "Proactive Insights",
    title: "Smart Alerts & Plain-English Fixes",
    description:
      "Stop discovering shortages or GST errors after the damage is done. Solicio flags ITC risks, slow-moving stock, low balances, and explains every error clearly.",
    highlights: [
      "Low-stock, dead-stock & receivable alerts",
      "Persistent error panels that never auto-hide",
      "Actionable next steps for every NIC/API code",
    ],
    route: "localhost:3000/dashboard · Alerts",
    icon: Bell,
    renderPreview: () => (
      <div className={styles.slideCanvas}>
        <div className={styles.slideAlertList}>
          <div className={styles.slideAlertItem}>
            <span className={styles.statusTag} data-tone="warn">
              <AlertTriangle size={12} aria-hidden="true" /> ITC Risk
            </span>
            <div>
              <strong>GSTR-2B tax mismatch on PUR-2026-002</strong>
              <span className={styles.miniSub}>Difference of ₹500 — verify with supplier before filing.</span>
            </div>
          </div>
          <div className={styles.slideAlertItem}>
            <span className={styles.statusTag} data-tone="risk">
              <Package size={12} aria-hidden="true" /> Low Stock
            </span>
            <div>
              <strong>Basmati Rice down to 4 bags</strong>
              <span className={styles.miniSub}>~3 days of stock left at current sales velocity.</span>
            </div>
          </div>
          <div className={styles.slideAlertItem}>
            <span className={styles.statusTag} data-tone="good">
              <FileSpreadsheet size={12} aria-hidden="true" /> Ready
            </span>
            <div>
              <strong>December GSTR-1 JSON ready to export</strong>
              <span className={styles.miniSub}>All B2B HSN codes validated against Schema v1.1.</span>
            </div>
          </div>
        </div>
      </div>
    ),
  },
];

export function FeatureSlideshowSection() {
  const prefersReducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);

  const isRunning = !paused && !hovered && !prefersReducedMotion;

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  const activeSlide = slides[index];
  const goPrev = () => setIndex((prev) => (prev - 1 + slides.length) % slides.length);
  const goNext = () => setIndex((prev) => (prev + 1) % slides.length);

  return (
    <section
      id="feature-tour"
      className={`${styles.section} ${styles.tintedSection}`}
      aria-labelledby="feature-tour-title"
      aria-roledescription="carousel"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") goPrev();
        if (e.key === "ArrowRight") goNext();
      }}
    >
      <div className={styles.container}>
        <div className={styles.sectionIntro}>
          <h2 id="feature-tour-title">Tour every module inside Solicio.</h2>
          <p>
            Swipe through real screens and workflows—from instant overview analytics and connected books to GSTR-2B matching and Tally-style invoices.
          </p>
        </div>

        <div
          className={styles.slideshowShell}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setHovered(true)}
          onBlur={() => setHovered(false)}
        >
          {/* Slide selector pills */}
          <div className={styles.slideshowTopBar}>
            <div className={styles.slideshowPills} role="tablist" aria-label="Solicio feature slides">
              {slides.map((slide, i) => {
                const Icon = slide.icon;
                const isActive = i === index;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    data-active={isActive}
                    onClick={() => setIndex(i)}
                    className={styles.slideshowPill}
                  >
                    <Icon size={14} aria-hidden="true" />
                    <span>{slide.label}</span>
                  </button>
                );
              })}
            </div>

            <div className={styles.slideshowControls}>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className={styles.slideshowIconBtn}
                aria-label={paused ? "Resume slideshow" : "Pause slideshow"}
                title={paused ? "Resume slideshow" : "Pause slideshow"}
              >
                {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
              </button>
              <button
                type="button"
                onClick={goPrev}
                className={styles.slideshowIconBtn}
                aria-label="Previous feature slide"
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={goNext}
                className={styles.slideshowIconBtn}
                aria-label="Next feature slide"
              >
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Active slide */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeSlide.id}
              className={styles.slideshowBody}
              role="tabpanel"
              aria-label={`${index + 1} of ${slides.length}: ${activeSlide.title}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: "easeOut" }}
            >
              <div className={styles.slideshowCopy}>
                <span className={styles.showcaseEyebrow}>
                  {String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")} · {activeSlide.eyebrow}
                </span>
                <h3>{activeSlide.title}</h3>
                <p>{activeSlide.description}</p>
                <ul className={styles.showcaseList}>
                  {activeSlide.highlights.map((item) => (
                    <li key={item}>
                      <CheckCircle2 size={17} aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className={styles.browserFrame}>
                <div className={styles.browserChrome} aria-hidden="true">
                  <span className={styles.browserDots}>
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className={styles.browserUrl}>{activeSlide.route}</span>
                  <span className={styles.sampleLabel}>Sample data</span>
                </div>
                {activeSlide.renderPreview()}
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Progress bar indicator */}
          <div className={styles.slideshowProgress} aria-hidden="true">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                tabIndex={-1}
                onClick={() => setIndex(i)}
                data-active={i === index}
                className={styles.slideshowTrack}
              >
                <span
                  key={i === index ? `${activeSlide.id}-${isRunning ? "run" : "stop"}` : slide.id}
                  className={styles.slideshowFill}
                  data-state={i < index ? "done" : i === index ? (isRunning ? "running" : "active") : "idle"}
                  style={{ animationDuration: `${SLIDE_INTERVAL_MS}ms` }}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
