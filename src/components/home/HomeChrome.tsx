import Link from "next/link";
import { TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { HomeAccountAction, HomeMenu, ThemeToggle } from "./HomeControls";
import styles from "./Homepage.module.css";

const homeNavigation = [
  { href: "#features", label: "Features" },
  { href: "#gst-books", label: "Books & GST" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#insights", label: "Insights" },
];

const featuresNavigation = [
  { href: "/", label: "Home" },
  { href: "#feature-directory", label: "All tools" },
  { href: "/#gst-books", label: "Books & GST" },
  { href: "/contact", label: "Contact" },
];

const insightsNavigation = [
  { href: "/features", label: "Features" },
  { href: "#insights-overview", label: "Overview" },
  { href: "#inventory-valuation", label: "Valuation" },
  { href: "/dashboard", label: "Dashboard" },
];

const inventoryNavigation = [
  { href: "/features", label: "Features" },
  { href: "#inventory-workspace", label: "Inventory" },
  { href: "/businessInsights", label: "Business insights" },
  { href: "/dashboard", label: "Dashboard" },
];

const loanNavigation = [
  { href: "/features", label: "Features" },
  { href: "#credit-simulator", label: "Credit simulator" },
  { href: "#record-loan", label: "Record a loan" },
  { href: "/dashboard", label: "Dashboard" },
];

const businessNavigation = [
  { href: "/features", label: "Features" },
  { href: "#knowledge-guides", label: "Guides" },
  { href: "#official-resources", label: "Official portals" },
  { href: "/dashboard", label: "Dashboard" },
];

const licensesNavigation = [
  { href: "/features", label: "Features" },
  { href: "#add-license", label: "Add license" },
  { href: "#your-records", label: "Your records" },
  { href: "/dashboard", label: "Dashboard" },
];

const contactNavigation = [
  { href: "/features", label: "Features" },
  { href: "#contact-form", label: "Send a message" },
  { href: "#faqs", label: "FAQs" },
  { href: "/dashboard", label: "Dashboard" },
];

// Apply a saved choice before the page is painted on a direct visit.
const restoreTheme = `
  try {
    const theme = localStorage.getItem("solicio-home-theme");
    if (theme === "light" || theme === "dark") {
      document.currentScript.parentElement.dataset.theme = theme;
    }
  } catch {}
`;

const pages = {
  home: { id: "solicio-home", main: "home-main", links: homeNavigation, features: "#features" },
  features: { id: "solicio-features", main: "features-main", links: featuresNavigation, features: "#feature-directory" },
  insights: { id: "solicio-insights", main: "insights-main", links: insightsNavigation, features: "/features" },
  inventory: { id: "solicio-inventory", main: "inventory-main", links: inventoryNavigation, features: "/features" },
  loan: { id: "solicio-loan", main: "loan-main", links: loanNavigation, features: "/features" },
  business: { id: "solicio-business", main: "business-main", links: businessNavigation, features: "/features" },
  licenses: { id: "solicio-licenses", main: "licenses-main", links: licensesNavigation, features: "/features" },
  contact: { id: "solicio-contact", main: "contact-main", links: contactNavigation, features: "/features" },
};

type MarketingPage = keyof typeof pages;

function Brand({ page }: { page: MarketingPage }) {
  const wordmark = (
    <>
      <span className={styles.brandMark}><TrendingUp size={20} aria-hidden="true" /></span>
      Solicio
    </>
  );

  return page === "home" ? (
    <a className={styles.brand} href="#solicio-home" aria-label="Solicio, back to top">{wordmark}</a>
  ) : (
    <Link className={styles.brand} href="/" prefetch={false} aria-label="Solicio home">{wordmark}</Link>
  );
}

function NavigationLinks({ page }: { page: MarketingPage }) {
  return pages[page].links.map(({ href, label }) => href.startsWith("#") ? (
    <a key={href} href={href}>{label}</a>
  ) : (
    <Link key={href} href={href} prefetch={false}>{label}</Link>
  ));
}

function MarketingHeader({ page }: { page: MarketingPage }) {
  return (
    <header className={styles.header}>
      <div className={`${styles.container} ${styles.headerInner}`}>
        <Brand page={page} />
        <nav aria-label="Main navigation" className={styles.desktopNav}>
          <NavigationLinks page={page} />
        </nav>
        <div className={styles.headerActions}>
          <ThemeToggle />
          <div className={styles.desktopAccount}><HomeAccountAction /></div>
          <HomeMenu>
            <NavigationLinks page={page} />
            <HomeAccountAction />
          </HomeMenu>
        </div>
      </div>
    </header>
  );
}

function MarketingFooter({ page }: { page: MarketingPage }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.footerMain}>
          <div>
            <Brand page={page} />
            <p>Inventory, books, GST, and cash flow for small businesses.</p>
          </div>
          <nav aria-label="Footer navigation" className={styles.footerLinks}>
            {pages[page].features.startsWith("/") ? (
              <Link href={pages[page].features} prefetch={false}>Features</Link>
            ) : (
              <a href={pages[page].features}>Features</a>
            )}
            {page === "home" ? (
              <a href="#gst-books">Books & GST</a>
            ) : (
              <Link href="/#gst-books" prefetch={false}>Books & GST</Link>
            )}
            <Link href="/dashboard" prefetch={false}>Dashboard</Link>
            <Link href="/about" prefetch={false}>About</Link>
            <Link href="/contact" prefetch={false}>Contact</Link>
          </nav>
        </div>
        <p className={styles.copyright}>© {new Date().getFullYear()} Solicio</p>
      </div>
    </footer>
  );
}

export function MarketingShell({ page, children }: { page: MarketingPage; children: ReactNode }) {
  return (
    <div
      id={pages[page].id}
      className={styles.home}
      data-solicio-theme-root
      suppressHydrationWarning
    >
      <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      <a className={styles.skipLink} href={`#${pages[page].main}`}>Skip to content</a>
      <MarketingHeader page={page} />
      {children}
      <MarketingFooter page={page} />
    </div>
  );
}
