import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./BusinessInsights.module.css";

export function InsightPanel({
  id,
  title,
  description,
  icon: Icon,
  children,
  wide,
}: {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={styles.panel} data-wide={wide || undefined}>
      <div className={styles.panelHeading}>
        <span className={styles.iconTile}><Icon size={21} aria-hidden="true" /></span>
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      <div className={styles.panelBody}>{children}</div>
    </section>
  );
}
