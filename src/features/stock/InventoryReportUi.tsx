import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { formatLocalDateYMD } from "@/src/utils/dates";
import { useInsightQuery } from "../Insights/useInsightQuery";
import workspace from "../Insights/BusinessInsights.module.css";
import styles from "./Inventory.module.css";

type DateRange = { from: string; to: string };

function initialRange(throughToday: boolean): DateRange {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), 1);
  const end = throughToday ? today : new Date(today.getFullYear(), today.getMonth() + 1, 0);
  return { from: formatLocalDateYMD(start), to: formatLocalDateYMD(end) };
}

export function useInventoryPeriod<T>(path: string, email: string, revision: number, throughToday = false) {
  const [dates, setDates] = useState(() => initialRange(throughToday));
  const [range, setRange] = useState(dates);
  const [attempt, setAttempt] = useState(0);
  const result = useInsightQuery<T>(`${path}?${new URLSearchParams(range)}`, email, revision + attempt);
  const refresh = () => setAttempt(value => value + 1);

  function apply() {
    if (!dates.from || !dates.to || dates.from > dates.to) return;
    setRange(dates);
    refresh();
  }

  return { dates, setDates, range, result, apply, refresh };
}

export function InventoryDateFilters({ dates, onChange, onApply }: {
  dates: DateRange;
  onChange: (dates: DateRange) => void;
  onApply: () => void;
}) {
  return (
    <form className={workspace.dateFilters} onSubmit={event => { event.preventDefault(); onApply(); }}>
      <label>
        From date
        <input type="date" required max={dates.to || undefined} value={dates.from}
          onChange={event => onChange({ ...dates, from: event.target.value })} />
      </label>
      <label>
        To date
        <input type="date" required min={dates.from || undefined} value={dates.to}
          onChange={event => onChange({ ...dates, to: event.target.value })} />
      </label>
      <button type="submit" className={workspace.quietButton}>Apply dates</button>
    </form>
  );
}

const reportDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export function PeriodLabel({ from, to }: DateRange) {
  return <>{reportDate.format(new Date(from))} to {reportDate.format(new Date(to))}</>;
}

export function InventoryDialog({ title, children, tools, onClose, printable = false, closeDisabled = false }: {
  title: string;
  children: ReactNode;
  tools?: ReactNode;
  onClose: () => void;
  printable?: boolean;
  closeDisabled?: boolean;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      data-inventory-dialog={printable ? "statement" : "entry"}
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); if (!closeDisabled) onClose(); }}
    >
      <header className={styles.dialogHeader}>
        <h2 id={titleId}>{title}</h2>
        <div className={styles.dialogTools}>
          {tools}
          <button type="button" className={workspace.closeButton} aria-label={`Close ${title.toLowerCase()}`} onClick={onClose} disabled={closeDisabled}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className={styles.dialogBody}>{children}</div>
    </dialog>
  );
}
