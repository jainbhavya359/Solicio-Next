"use client";

import { useState } from "react";
import { AlertTriangle, Check, Copy, Lightbulb, X } from "lucide-react";
import type { ExplainedIssue } from "@/src/utils/errorExplainer";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface PersistentErrorPanelProps {
  heading?: string;
  issues: ExplainedIssue[];
  onDismiss?: () => void;
  severity?: "error" | "warning";
}

/**
 * Persistent, non-auto-dismissing error / warning explanation panel.
 * Stays on screen until the user explicitly dismisses it or resolves the underlying issue.
 */
export default function PersistentErrorPanel({
  heading,
  issues,
  onDismiss,
  severity,
}: PersistentErrorPanelProps) {
  const [copied, setCopied] = useState(false);

  if (!issues || issues.length === 0) return null;

  const effectiveSeverity =
    severity || (issues.every((i) => i.severity === "warning") ? "warning" : "error");
  const isWarning = effectiveSeverity === "warning";

  const copySummary = async () => {
    const text = issues
      .map(
        (i, idx) =>
          `${idx + 1}. ${i.code ? `[${i.code}] ` : ""}${i.title}\n   Why: ${i.explanation}\n   Fix: ${i.suggestedFix}`
      )
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts
    }
  };

  return (
    <div
      className={isWarning ? styles.degradedBanner : styles.errorBanner}
      role="alert"
      aria-live="assertive"
      style={{
        display: "grid",
        gap: 12,
        alignItems: "stretch",
        padding: "14px 16px",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 620, fontSize: "0.94rem" }}>
          <AlertTriangle size={17} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>
            {heading ||
              (issues.length === 1
                ? issues[0].title
                : `${issues.length} ${isWarning ? "items need attention" : "issues prevented this action"}`)}
          </span>
        </div>

        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            onClick={copySummary}
            className={styles.iconAction}
            title="Copy error details & fixes"
            aria-label="Copy error details"
            style={{ width: 30, height: 30 }}
          >
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          </button>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className={styles.iconAction}
              title="Dismiss"
              aria-label="Dismiss message"
              style={{ width: 30, height: 30 }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <ul style={{ display: "grid", gap: 10 }}>
        {issues.map((issue, idx) => (
          <li
            key={`${issue.code || "err"}-${issue.field || idx}`}
            style={{
              display: "grid",
              gap: 4,
              padding: "10px 12px",
              borderRadius: 10,
              background: "var(--surface)",
              border: "1px solid var(--line)",
              color: "var(--ink)",
              fontSize: "0.84rem",
              lineHeight: 1.45,
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <strong style={{ fontWeight: 610 }}>{issue.title}</strong>
              {issue.code && (
                <span className={styles.pill} data-tone={issue.severity === "warning" ? "warning" : "critical"}>
                  Code {issue.code}
                </span>
              )}
              {issue.field && (
                <span className={styles.fieldHint} style={{ fontFamily: "monospace", fontSize: "0.75rem" }}>
                  {issue.field}
                </span>
              )}
            </div>

            <p style={{ color: "var(--muted)" }}>{issue.explanation}</p>

            <p
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 6,
                marginTop: 2,
                color: "var(--brand)",
                fontWeight: 540,
              }}
            >
              <Lightbulb size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 3 }} />
              <span>
                <strong>Suggested fix:</strong> {issue.suggestedFix}
              </span>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
