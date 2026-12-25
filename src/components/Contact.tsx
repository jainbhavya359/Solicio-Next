"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  LayoutGrid,
  Loader2,
  Mail,
  MessageSquare,
  Send,
  ShieldCheck,
} from "lucide-react";
import marketing from "./home/Homepage.module.css";
import styles from "./Contact.module.css";

export type FaqItem = {
  _id?: string;
  message: string;
  answer: string;
};

const DEFAULT_FAQS: FaqItem[] = [
  {
    _id: "faq-gst-sandbox",
    message: "Does Solicio file e-Invoices or E-Way Bills directly on the GST portal?",
    answer:
      "No. Solicio generates Rule 46 invoices, NIC v1.1 e-Invoice JSON payloads, and simulates IRN/QR and E-Way Bill flows in a local sandbox for learning and testing. Live government portal filing requires an approved GSP/ASP integration.",
  },
  {
    _id: "faq-gstr2b",
    message: "How does GSTR-2B reconciliation work?",
    answer:
      "Open Books in your Dashboard to upload or paste your GSTR-2B JSON/CSV/TSV records. Solicio matches them against your Purchase Register—including fuzzy invoice numbers, credit notes (CDNR), RCM flags, and adjacent months—so you can review ITC mismatches before filing.",
  },
  {
    _id: "faq-fifo",
    message: "How are inventory value and profit calculated?",
    answer:
      "Solicio uses FIFO (First-In, First-Out) purchase layers to match outgoing sales to your earliest available batch cost, keeping Cost of Goods Sold (COGS) and gross margins accurate even when supplier rates change.",
  },
  {
    _id: "faq-data-isolation",
    message: "Is my business data separated from other accounts?",
    answer:
      "Yes. Protected routes and API endpoints verify your authenticated Clerk session and scope database queries to your business account.",
  },
  {
    _id: "faq-licenses",
    message: "Can I upload PDF copies of my licenses?",
    answer:
      "Not yet. The Licenses section currently tracks registration metadata (license name, category, issuing authority, license number, issue/expiry dates, renewal frequency, and notes) along with Active, Expiring, and Expired status indicators.",
  },
];

const HELP_SHORTCUTS = [
  { href: "/business", title: "Business knowledge guides", detail: "GST, books, FIFO & cash flow", icon: BookOpen },
  { href: "/features", title: "Explore all tools", detail: "See every module inside Solicio", icon: LayoutGrid },
  { href: "/licenses", title: "Licenses & compliance", detail: "Track registration expiry dates", icon: ShieldCheck },
];

export default function Contact({ faqs = [] }: { faqs?: FaqItem[] }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const remoteFaqs = Array.isArray(faqs) ? faqs.filter((q) => q?.message && q?.answer) : [];
  const displayedFaqs = remoteFaqs.length > 0 ? remoteFaqs : DEFAULT_FAQS;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!name.trim() || !email.trim() || !message.trim()) {
      setError("Please fill in your name, email address, and message.");
      return;
    }

    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
    if (!backendUrl) {
      setError(
        "The contact service is not configured in this environment (missing NEXT_PUBLIC_BACKEND_URL). Please check the FAQs on the right or try again later."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${backendUrl.replace(/\/$/, "")}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          subject: subject.trim(),
          message: message.trim(),
        }),
      });

      if (!res.ok) {
        setError("We could not send your message right now. Please try again in a moment.");
        return;
      }

      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
      setSuccess("Thanks for reaching out—your message has been submitted.");
    } catch {
      setError("Could not reach the contact server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main id="contact-main" tabIndex={-1}>
      {/* Hero */}
      <section className={`${marketing.container} ${marketing.hero}`} aria-labelledby="contact-page-title">
        <div className={marketing.heroGrid}>
          <div>
            <p className={marketing.heroLabel}>Contact &amp; support · Solicio</p>
            <h1 id="contact-page-title" className={styles.headline}>
              Questions, feedback, or ideas.
            </h1>
            <p className={marketing.heroDescription}>
              Reach out about workflows, bug reports, GST features, or suggestions to make Solicio more useful for your business.
            </p>
            <div className={marketing.buttonRow}>
              <a href="#contact-form" className={marketing.primaryButton}>
                Send a message <ArrowDown size={17} aria-hidden="true" />
              </a>
              <a href="#faqs" className={marketing.secondaryButton}>
                Browse FAQs
              </a>
            </div>
          </div>

          <div className={`${marketing.previewStage} ${styles.quickStage}`}>
            <div className={marketing.previewLines} aria-hidden="true" />
            <nav aria-label="Self-service help" className={marketing.preview}>
              <div className={marketing.previewHeader}>
                <span className={marketing.previewTitle}>
                  <span className={marketing.previewMark}>
                    <MessageSquare size={16} aria-hidden="true" />
                  </span>
                  Quick help
                </span>
              </div>
              <ul className={styles.quickLinks}>
                {HELP_SHORTCUTS.map(({ href, title, detail, icon: Icon }) => (
                  <li key={href}>
                    <Link href={href} prefetch={false}>
                      <span className={styles.iconTile}>
                        <Icon size={19} aria-hidden="true" />
                      </span>
                      <span>
                        <strong>{title}</strong>
                        <small>{detail}</small>
                      </span>
                      <ArrowUpRight size={17} className={styles.cardArrow} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      </section>

      {/* Form + FAQs */}
      <section id="contact-form" className={marketing.section} aria-labelledby="contact-form-title">
        <div className={marketing.container}>
          <div className={styles.contactGrid}>
            <form className={styles.formCard} onSubmit={handleSubmit} noValidate>
              <div className={styles.formHeader}>
                <span className={styles.iconTile} aria-hidden="true">
                  <Mail size={20} />
                </span>
                <div>
                  <h2 id="contact-form-title">Send a message</h2>
                  <p>Share enough context so we can respond accurately.</p>
                </div>
              </div>

              {error && (
                <div className={`${styles.alertBox} ${styles.alertError}`} role="alert">
                  <AlertCircle size={17} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {success && (
                <div className={`${styles.alertBox} ${styles.alertSuccess}`} role="status">
                  <CheckCircle2 size={17} aria-hidden="true" />
                  <span>{success}</span>
                </div>
              )}

              <div className={styles.formFields}>
                <div className={styles.twoCol}>
                  <div className={styles.field}>
                    <label htmlFor="contact-name" className={styles.label}>
                      Your name
                    </label>
                    <input
                      id="contact-name"
                      className={styles.input}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Rohan Sharma"
                      required
                    />
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="contact-email" className={styles.label}>
                      Email address
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      className={styles.input}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@business.com"
                      required
                    />
                  </div>
                </div>

                <div className={styles.field}>
                  <label htmlFor="contact-subject" className={styles.label}>
                    Subject
                  </label>
                  <input
                    id="contact-subject"
                    className={styles.input}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Question about GSTR-2B matching"
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="contact-message" className={styles.label}>
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    className={styles.textarea}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us what you need help with or what we can improve..."
                    required
                  />
                </div>
              </div>

              <button type="submit" className={styles.submitButton} disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 size={17} className={styles.spin} aria-hidden="true" />
                    Sending message…
                  </>
                ) : (
                  <>
                    <Send size={16} aria-hidden="true" />
                    Send message
                  </>
                )}
              </button>
            </form>

            <div id="faqs" className={styles.faqColumn}>
              <div className={styles.faqHeading}>
                <h2>Frequently asked questions.</h2>
                <p>Common answers about Solicio&apos;s books, GST tools, inventory costing, and records.</p>
              </div>

              <div className={styles.faqList}>
                {displayedFaqs.map((q) => (
                  <details key={q._id ?? q.message} className={styles.faqItem}>
                    <summary>
                      <span>{q.message}</span>
                      <ChevronDown size={18} className={styles.faqChevron} aria-hidden="true" />
                    </summary>
                    <p className={styles.faqAnswer}>{q.answer}</p>
                  </details>
                ))}
              </div>

              <p className={styles.faqSourceNote}>
                Looking for detailed guides on GST rules, FIFO costing, or double-entry books? Visit{" "}
                <Link href="/business" prefetch={false} style={{ color: "var(--brand)", fontWeight: 560 }}>
                  Business Knowledge
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className={marketing.cta} aria-labelledby="contact-cta-title">
        <div className={`${marketing.container} ${marketing.ctaInner}`}>
          <div>
            <h2 id="contact-cta-title">Explore Solicio in your own workspace.</h2>
            <p>Jump back into your dashboard to record bills, reconcile GSTR-2B, or check stock health.</p>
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
