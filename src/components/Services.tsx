import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown, ArrowUpRight, BookOpen, ChartNoAxesColumn, CreditCard,
  LayoutGrid, Megaphone, Package, ShieldCheck, Users,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Service_data } from "@/src/utils/store";
import { HomePrimaryLink } from "./home/HomeControls";
import marketing from "./home/Homepage.module.css";
import styles from "./Services.module.css";

export type ServiceItem = {
  title: string;
  description: string;
  icon?: ReactNode;
  img?: string;
  to?: string;
  tag?: string;
};

const icons: Record<string, LucideIcon> = {
  "/businessInsights": ChartNoAxesColumn,
  "/inventory": Package,
  "/loan": CreditCard,
  "/business": BookOpen,
  "/licenses": ShieldCheck,
  "/marketing": Megaphone,
};

const shortcuts = [
  { href: "/inventory", task: "Record a sale or purchase", icon: Package },
  { href: "/businessInsights", task: "Review business alerts", icon: ChartNoAxesColumn },
  { href: "/licenses", task: "Check a license expiry", icon: ShieldCheck },
];

function ServiceCard({ item }: { item: ServiceItem }) {
  const Icon = item.to ? icons[item.to] : Users;
  const content = (
    <>
      <span className={styles.cardIcon} aria-hidden="true">
        {item.icon ?? (Icon ? (
          <Icon size={23} />
        ) : item.img ? (
          <Image src={item.img} alt="" width={24} height={24} unoptimized />
        ) : (
          <LayoutGrid size={23} />
        ))}
      </span>
      <div className={styles.cardText}>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
      </div>
      {item.to ? (
        <ArrowUpRight size={20} className={styles.cardArrow} aria-hidden="true" />
      ) : (
        <span className={styles.status}>Unavailable</span>
      )}
    </>
  );

  return (
    <li className={styles.card}>
      {item.to ? (
        <Link className={styles.cardBody} href={item.to} prefetch={false}>{content}</Link>
      ) : (
        <div className={styles.cardBody}>{content}</div>
      )}
    </li>
  );
}

export default function Services({ service_data = Service_data }: { service_data?: ServiceItem[] }) {
  const availableShortcuts = shortcuts.flatMap(({ href, task, icon }) => {
    const item = service_data.find(({ to }) => to === href);
    return item ? [{ href, task, icon, title: item.title }] : [];
  });

  return (
    <main id="features-main" tabIndex={-1}>
      <section className={`${marketing.container} ${marketing.hero}`} aria-labelledby="features-page-title">
        <div className={availableShortcuts.length ? marketing.heroGrid : undefined}>
          <div>
            <h1 id="features-page-title" className={styles.headline}>Tools for the way you work.</h1>
            <p className={marketing.heroDescription}>
              Manage stock and sales, see what needs attention, and find tools for the next stage of your business.
            </p>
            <div className={marketing.buttonRow}>
              <a href="#feature-directory" className={marketing.primaryButton}>
                Browse all tools <ArrowDown size={17} aria-hidden="true" />
              </a>
            </div>
          </div>

          {availableShortcuts.length > 0 && (
            <div className={`${marketing.previewStage} ${styles.quickStage}`}>
              <div className={marketing.previewLines} aria-hidden="true" />
              <nav aria-label="Common tasks" className={marketing.preview}>
                <div className={marketing.previewHeader}>
                  <span className={marketing.previewTitle}>
                    <span className={marketing.previewMark}><LayoutGrid size={16} aria-hidden="true" /></span>
                    Common tasks
                  </span>
                </div>
                <ul className={styles.quickLinks}>
                  {availableShortcuts.map(({ href, task, icon: Icon, title }) => (
                    <li key={href}>
                      <Link href={href} prefetch={false}>
                        <span className={styles.quickIcon}><Icon size={19} aria-hidden="true" /></span>
                        <span><strong>{task}</strong><small>{title}</small></span>
                        <ArrowUpRight size={17} className={styles.cardArrow} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
          )}
        </div>
      </section>

      <section id="feature-directory" className={marketing.section} aria-labelledby="feature-directory-title">
        <div className={marketing.container}>
          <h2 id="feature-directory-title" className={styles.catalogHeading}>Explore all tools.</h2>
          {service_data.length ? (
            <ul className={styles.catalog}>
              {service_data.map((item) => <ServiceCard key={item.title} item={item} />)}
            </ul>
          ) : (
            <p className={marketing.heroDescription}>There are no tools to display yet.</p>
          )}
        </div>
      </section>

      <section className={marketing.cta} aria-labelledby="features-cta-title">
        <div className={`${marketing.container} ${marketing.ctaInner}`}>
          <div>
            <h2 id="features-cta-title">Bring your business into one view.</h2>
            <p>Start by adding a product or recording a sale in Solicio.</p>
          </div>
          <div className={marketing.buttonRow}>
            <HomePrimaryLink className={marketing.primaryButton} label="Get started free" />
            <Link href="/contact" prefetch={false} className={marketing.secondaryButton}>
              Talk to us <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
