"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export default function UniversalSearchBox({
  placeholder,
  onSubmit,
  autoFocus,
}: {
  placeholder?: string;
  onSubmit?: (value: string) => void;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const handleSubmit = () => {
    if (value.trim()) {
      onSubmit?.(value.trim());
    }
  };

  const handleClear = () => {
    setValue("");
    onSubmit?.("");
    inputRef.current?.focus();
  };

  return (
    <div className={styles.searchBar}>
      <Search size={18} aria-hidden="true" style={{ color: "var(--muted)", flexShrink: 0 }} />
      <input
        ref={inputRef}
        data-shortcut="search"
        value={value}
        placeholder={placeholder || "Search ledger records…"}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
        className={styles.searchInput}
        aria-label={placeholder || "Search ledger records"}
      />
      {value && (
        <button
          type="button"
          onClick={handleClear}
          className={styles.searchClear}
          aria-label="Clear search"
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        onClick={handleSubmit}
        className={styles.searchSubmit}
        disabled={!value.trim()}
      >
        Search
      </button>
    </div>
  );
}
