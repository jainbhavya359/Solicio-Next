"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  FileSpreadsheet,
  GraduationCap,
  Info,
  Landmark,
  Layers,
  ReceiptText,
  Scale,
  Search,
  ShieldCheck,
  TrendingDown,
  Truck,
  X,
  type LucideIcon,
} from "lucide-react";
import marketing from "./home/Homepage.module.css";
import styles from "./Business.module.css";

type TopicCategory =
  | "All"
  | "Books & Accounting"
  | "GST & e-Invoicing"
  | "Inventory & Costing"
  | "Cash Flow & Credit"
  | "Compliance & Licenses";

type GuideItem = {
  id: string;
  category: Exclude<TopicCategory, "All">;
  title: string;
  summary: string;
  takeaways: string[];
  note?: string;
  ctaLabel: string;
  ctaHref: string;
  icon: LucideIcon;
  keywords: string[];
};

const CATEGORIES: TopicCategory[] = [
  "All",
  "Books & Accounting",
  "GST & e-Invoicing",
  "Inventory & Costing",
  "Cash Flow & Credit",
  "Compliance & Licenses",
];

const GUIDES: GuideItem[] = [
  {
    id: "double-entry-books",
    category: "Books & Accounting",
    title: "Double-entry books & your Day Book",
    summary:
      "Every recorded bill updates your Purchase Register, Sales Register, Cash & Bank Book, and chronological Day Book automatically.",
    takeaways: [
      "Every transaction records balanced debits and credits so totals reconcile without duplicate manual entries.",
      "Posted entries are immutable for audit safety—if a bill has a mistake, create a reversal voucher instead of deleting history.",
      "Cash settlements flow directly into the Cash & Bank Book, while unpaid bills remain visible under receivables or payables.",
    ],
    ctaLabel: "Open books in Dashboard",
    ctaHref: "/dashboard",
    icon: BookOpen,
    keywords: ["day book", "ledger", "voucher", "reversal", "debit", "credit", "accounting", "registers"],
  },
  {
    id: "cgst-sgst-igst",
    category: "GST & e-Invoicing",
    title: "When CGST + SGST vs IGST applies",
    summary:
      "GST split depends on the origin state and the Place of Supply—not simply your own business address for every bill.",
    takeaways: [
      "Intra-state supply (origin state equals Place of Supply) splits tax evenly into CGST and SGST.",
      "Inter-state supply (origin state differs from Place of Supply) charges the full rate as IGST.",
      "For purchases, compare the supplier's state against the Place of Supply; for sales, compare your business state against the buyer's Place of Supply.",
      "B2B sales require the buyer's valid 15-character GSTIN, while unregistered sales are recorded as B2C.",
    ],
    ctaLabel: "Record a GST bill",
    ctaHref: "/inventory",
    icon: Scale,
    keywords: ["cgst", "sgst", "igst", "place of supply", "inter-state", "intra-state", "gstin", "b2b", "b2c", "tax"],
  },
  {
    id: "gstr1-and-gstr2b",
    category: "GST & e-Invoicing",
    title: "GSTR-1 export & GSTR-2B ITC matching",
    summary:
      "Keep your outward sales summary ready for GSTR-1 and match supplier invoices against GSTR-2B to protect eligible Input Tax Credit.",
    takeaways: [
      "GSTR-1 groups your sales into B2B invoices, B2CS consumer supplies, and HSN/SAC summaries ready for portal review.",
      "GSTR-2B reflects the ITC auto-populated from suppliers' filed returns—claiming credit on missing bills risks notices.",
      "During reconciliation, review mismatched totals, credit notes (CDNR), Reverse Charge (RCM) flags, and cross-period invoices from adjacent months.",
      "Export clean CSV/JSON summaries directly from Solicio's Books section to share with your accountant or CA.",
    ],
    ctaLabel: "Open Books & GST",
    ctaHref: "/dashboard",
    icon: FileSpreadsheet,
    keywords: ["gstr-1", "gstr1", "gstr-2b", "gstr2b", "itc", "input tax credit", "reconciliation", "cdnr", "rcm", "hsn", "json"],
  },
  {
    id: "einvoice-eway-bill",
    category: "GST & e-Invoicing",
    title: "Rule 46 invoices, e-Invoice (IRN) & E-Way Bill",
    summary:
      "Understand what makes a tax invoice GST-ready, how NIC v1.1 e-Invoice payloads work, and when an E-Way Bill is required.",
    takeaways: [
      "Rule 46 tax invoices require supplier/buyer details, sequential invoice number, date, HSN/SAC, taxable value, tax rates, and Place of Supply.",
      "A B2B e-Invoice includes a 64-character Invoice Reference Number (IRN), signed payload, and QR code validated through an IRP.",
      "Under Rule 138(10), goods movement with consignment value above ₹50,000 generally requires an E-Way Bill whose validity scales with distance.",
    ],
    note: "Solicio's IRN and E-Way Bill generators run in a local sandbox simulator for learning and testing—they do not file live documents on the government GST portal.",
    ctaLabel: "Review print & invoice settings",
    ctaHref: "/dashboard",
    icon: ReceiptText,
    keywords: ["rule 46", "irn", "e-invoice", "einvoice", "qr", "eway", "e-way bill", "nic", "50000", "tally", "print", "sandbox"],
  },
  {
    id: "fifo-inventory-cogs",
    category: "Inventory & Costing",
    title: "FIFO stock valuation & true profit margins",
    summary:
      "Costing sales from your oldest purchase batches first keeps inventory valuation and Cost of Goods Sold (COGS) accurate.",
    takeaways: [
      "When purchase prices fluctuate, FIFO (First-In, First-Out) matches outgoing units to the earliest available batch cost.",
      "Gross profit equals taxable sales minus FIFO COGS—not simply the latest purchase rate multiplied by quantity sold.",
      "Use HSN/SAC codes and valid UQC units (e.g., PCS, KGS, BOX) on every product so stock reports roll directly into GST summaries.",
      "Composite/bundled items track how many units can be assembled from live component stock.",
    ],
    ctaLabel: "Manage inventory",
    ctaHref: "/inventory",
    icon: Layers,
    keywords: ["fifo", "cogs", "valuation", "batch", "margin", "profit", "stock", "composite", "bundle", "uqc", "hsn"],
  },
  {
    id: "slow-moving-stock",
    category: "Inventory & Costing",
    title: "Spotting slow-moving stock & reorder risks",
    summary:
      "Cash tied up in idle inventory quietly slows growth. Review sales gaps and low-stock alerts before placing the next purchase order.",
    takeaways: [
      "Track products with long gaps between sales so you can clear aged stock with discounts or smaller reorders.",
      "Separate high-margin fast movers from items that only look busy due to low selling prices.",
      "Pair low-stock warnings with actual recent sales velocity before committing cash to restocking.",
    ],
    ctaLabel: "View business insights",
    ctaHref: "/businessInsights",
    icon: TrendingDown,
    keywords: ["slow-moving", "dead stock", "reorder", "alerts", "low stock", "turnover", "working capital", "insights"],
  },
  {
    id: "cash-flow-credit",
    category: "Cash Flow & Credit",
    title: "Cash flow, receivables & loan planning",
    summary:
      "A business can show a profit on paper and still run short of cash when credit sales stay unpaid or EMI commitments pile up.",
    takeaways: [
      "Monitor pending customer receivables separately from revenue—sales only strengthen cash flow once collected.",
      "GST collected on invoices is a liability until offset by eligible ITC or remitted, not spendable profit.",
      "Before taking a business loan, check how the monthly EMI fits alongside recurring expenses and slower sales months.",
    ],
    ctaLabel: "Open loans & credit tools",
    ctaHref: "/loan",
    icon: CreditCard,
    keywords: ["cash flow", "receivables", "emi", "loan", "credit", "interest", "debt", "profit", "liquidity"],
  },
  {
    id: "licenses-compliance",
    category: "Compliance & Licenses",
    title: "Keeping licenses & registrations current",
    summary:
      "Track statutory business registrations in one place so renewals never slip past their expiry date.",
    takeaways: [
      "Store license numbers, issuing authorities, and renewal dates for GST, Udyam/MSME, FSSAI, Trade License, or Shop & Establishment records.",
      "Set a habit of reviewing upcoming expiries at least 30 days ahead to avoid late fees or interrupted operations.",
      "Keep clean PDF copies alongside your Solicio license entries for faster bank, lender, or vendor verification.",
    ],
    ctaLabel: "Open license records",
    ctaHref: "/licenses",
    icon: ShieldCheck,
    keywords: ["license", "fssai", "udyam", "msme", "trade license", "shop act", "expiry", "renewal", "compliance"],
  },
];

const QUICK_JUMPS = [
  { id: "cgst-sgst-igst", title: "CGST + SGST vs IGST rules", detail: "Origin state vs Place of Supply", icon: Scale },
  { id: "gstr1-and-gstr2b", title: "GSTR-2B ITC reconciliation", detail: "Protect eligible Input Tax Credit", icon: FileSpreadsheet },
  { id: "fifo-inventory-cogs", title: "How FIFO stock costing works", detail: "Accurate batch COGS & margins", icon: Layers },
];

const OFFICIAL_PORTALS = [
  {
    title: "GST Portal & Learning",
    domain: "gst.gov.in",
    href: "https://www.gst.gov.in/",
    description: "Official portal for GST registration, returns filing, notices, FAQs, and official taxpayer manuals.",
    icon: Landmark,
  },
  {
    title: "e-Invoice Portal (NIC)",
    domain: "einvoice1.gst.gov.in",
    href: "https://einvoice1.gst.gov.in/",
    description: "Official NIC Invoice Registration Portal for e-Invoice turnover applicability, JSON schemas, and guidelines.",
    icon: ReceiptText,
  },
  {
    title: "E-Way Bill System",
    domain: "ewaybillgst.gov.in",
    href: "https://ewaybillgst.gov.in/",
    description: "Official portal for Rule 138 E-Way Bill rules, distance-based validity charts, and transport documentation.",
    icon: Truck,
  },
  {
    title: "Skill India Digital Hub",
    domain: "skillindiadigital.gov.in",
    href: "https://www.skillindiadigital.gov.in/",
    description: "Government of India portal offering free foundational courses in accounting, entrepreneurship, and digital tools.",
    icon: GraduationCap,
  },
];

export default function Business() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<TopicCategory>("All");
  const [expandedId, setExpandedId] = useState<string>(GUIDES[0].id);

  const filteredGuides = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDES.filter((guide) => {
      if (category !== "All" && guide.category !== category) return false;
      if (!q) return true;
      const haystack = [guide.title, guide.summary, guide.category, ...guide.takeaways, ...guide.keywords]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query, category]);

  function handleQuickJump(id: string) {
    setCategory("All");
    setQuery("");
    setExpandedId(id);
  }

  return (
    <main id="business-main" tabIndex={-1}>
      {/* Hero */}
      <section className={`${marketing.container} ${marketing.hero}`} aria-labelledby="business-page-title">
        <div className={marketing.heroGrid}>
          <div>
            <p className={marketing.heroLabel}>Business knowledge · Indian SMBs</p>
            <h1 id="business-page-title" className={styles.headline}>
              Practical guides for clean books.
            </h1>
            <p className={marketing.heroDescription}>
              Plain-English references for GST billing, GSTR-2B reconciliation, FIFO inventory costing, cash flow, and compliance—connected directly to the workflows inside Solicio.
            </p>
            <div className={marketing.buttonRow}>
              <a href="#knowledge-guides" className={marketing.primaryButton}>
                Browse guides <ArrowDown size={17} aria-hidden="true" />
              </a>
              <Link href="/dashboard" prefetch={false} className={marketing.secondaryButton}>
                Open dashboard <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className={`${marketing.previewStage} ${styles.quickStage}`}>
            <div className={marketing.previewLines} aria-hidden="true" />
            <nav aria-label="Popular guides" className={marketing.preview}>
              <div className={marketing.previewHeader}>
                <span className={marketing.previewTitle}>
                  <span className={marketing.previewMark}>
                    <BookOpen size={16} aria-hidden="true" />
                  </span>
                  Start here
                </span>
                <span className={marketing.sampleLabel}>{GUIDES.length} guides</span>
              </div>
              <ul className={styles.quickLinks}>
                {QUICK_JUMPS.map(({ id, title, detail, icon: Icon }) => (
                  <li key={id}>
                    <a href={`#${id}`} onClick={() => handleQuickJump(id)}>
                      <span className={styles.quickIcon}>
                        <Icon size={19} aria-hidden="true" />
                      </span>
                      <span>
                        <strong>{title}</strong>
                        <small>{detail}</small>
                      </span>
                      <ArrowUpRight size={17} className={styles.cardArrow} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      </section>

      {/* Searchable Guides */}
      <section id="knowledge-guides" className={marketing.section} aria-labelledby="knowledge-guides-title">
        <div className={marketing.container}>
          <div className={marketing.sectionIntro}>
            <h2 id="knowledge-guides-title">Guides aligned with how Solicio works.</h2>
            <p>
              Search by keyword or filter by topic to understand the rules behind your registers, stock valuation, and tax reports.
            </p>
          </div>

          <div className={styles.controls}>
            <div className={styles.searchRow}>
              <div className={styles.searchField}>
                <Search size={18} className={styles.searchIcon} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search guides (e.g., GSTR-2B, FIFO, IGST, E-Way Bill, EMI)..."
                  aria-label="Search business guides"
                  className={styles.searchInput}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className={styles.clearButton}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              <span className={styles.resultCount} aria-live="polite">
                Showing {filteredGuides.length} of {GUIDES.length} guides
              </span>
            </div>

            <div className={styles.filters} role="group" aria-label="Filter guides by topic">
              {CATEGORIES.map((item) => {
                const active = category === item;
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(item)}
                    className={`${styles.filterPill} ${active ? styles.filterPillActive : ""}`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredGuides.length > 0 ? (
            <div className={styles.guideGrid}>
              {filteredGuides.map((guide) => {
                const Icon = guide.icon;
                const isExpanded = expandedId === guide.id || query.trim().length > 0;
                return (
                  <article
                    key={guide.id}
                    id={guide.id}
                    className={`${styles.guideCard} ${isExpanded ? styles.guideCardExpanded : ""}`}
                  >
                    <div className={styles.guideTop}>
                      <span className={styles.topicBadge}>{guide.category}</span>
                      <span className={styles.guideIcon} aria-hidden="true">
                        <Icon size={21} />
                      </span>
                    </div>

                    <h3>{guide.title}</h3>
                    <p className={styles.guideSummary}>{guide.summary}</p>

                    {isExpanded && (
                      <>
                        <ul className={styles.takeaways}>
                          {guide.takeaways.map((point) => (
                            <li key={point}>
                              <CheckCircle2 size={16} className={styles.checkIcon} aria-hidden="true" />
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                        {guide.note && (
                          <p className={styles.noteBox}>
                            <Info size={16} aria-hidden="true" />
                            <span>{guide.note}</span>
                          </p>
                        )}
                      </>
                    )}

                    <div className={styles.guideFooter}>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedId(expandedId === guide.id ? "" : guide.id)}
                        className={styles.toggleButton}
                      >
                        {isExpanded ? "Hide key points" : "Read key points"}
                        <ChevronDown
                          size={15}
                          aria-hidden="true"
                          className={`${styles.chevron} ${isExpanded ? styles.chevronOpen : ""}`}
                        />
                      </button>

                      <Link href={guide.ctaHref} prefetch={false} className={styles.guideAction}>
                        {guide.ctaLabel}
                        <ArrowUpRight size={16} className={styles.cardArrow} aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <h3>No guides match &ldquo;{query}&rdquo;</h3>
              <p>Try searching for terms like GST, GSTR-2B, FIFO, IRN, loans, or licenses.</p>
              <button
                type="button"
                className={marketing.secondaryButton}
                onClick={() => {
                  setQuery("");
                  setCategory("All");
                }}
              >
                Reset search &amp; filters
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Official Portals */}
      <section id="official-resources" className={marketing.section} aria-labelledby="official-resources-title">
        <div className={marketing.container}>
          <div className={marketing.sectionIntro}>
            <h2 id="official-resources-title">Official portals &amp; references.</h2>
            <p>
              Always verify current tax rates, filing deadlines, and statutory notifications directly on official government portals.
            </p>
          </div>

          <div className={styles.resourceGrid}>
            {OFFICIAL_PORTALS.map(({ title, domain, href, description, icon: Icon }) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.resourceCard}
              >
                <span className={styles.resourceIcon} aria-hidden="true">
                  <Icon size={22} />
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <span className={styles.resourceDomain}>{domain}</span>
                </div>
                <ArrowUpRight size={18} className={styles.cardArrow} aria-hidden="true" />
              </a>
            ))}
          </div>

          <p className={styles.disclaimer}>
            Educational reference only—Solicio does not provide tax, legal, or audit advice. Consult a qualified Chartered Accountant (CA) for statutory filings.
          </p>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className={marketing.cta} aria-labelledby="business-cta-title">
        <div className={`${marketing.container} ${marketing.ctaInner}`}>
          <div>
            <h2 id="business-cta-title">Ready to put these workflows to work?</h2>
            <p>Open your dashboard to record a bill, review your books, or check GST readiness.</p>
          </div>
          <div className={marketing.buttonRow}>
            <Link href="/dashboard" prefetch={false} className={marketing.primaryButton}>
              Open dashboard <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <Link href="/features" prefetch={false} className={marketing.secondaryButton}>
              Explore all tools <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
