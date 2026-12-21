import styles from "@/src/features/dashboard/Dashboard.module.css";

export function LicenseStatusBadge({ daysLeft }: { daysLeft: number }) {
  if (daysLeft <= 0) {
    return (
      <span className={styles.pill} data-tone="critical">
        Expired
      </span>
    );
  }

  if (daysLeft <= 30) {
    return (
      <span className={styles.pill} data-tone="warning">
        Expiring
      </span>
    );
  }

  return (
    <span className={styles.pill} data-tone="positive">
      Active
    </span>
  );
}
