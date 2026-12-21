"use client";

export default function ConfirmReversalModal({
  open,
  onClose,
  onConfirm,
  voucherNo,
  itemName,
  loading = false,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  voucherNo: string;
  itemName: string;
  loading?: boolean;
  error?: string | null;
}) {
  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        background: "color-mix(in srgb, #101b14 62%, transparent)",
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reversal-modal-title"
    >
      <div
        style={{
          width: "min(100%, 440px)",
          borderRadius: 21,
          border: "1px solid var(--line, #d6dfd5)",
          background: "var(--surface, #fff)",
          color: "var(--ink, #192820)",
          padding: 24,
        }}
      >
        <h3
          id="reversal-modal-title"
          style={{ fontSize: "1.2rem", fontWeight: 600, letterSpacing: "-0.025em" }}
        >
          Reverse ledger entry?
        </h3>

        <p style={{ marginTop: 6, fontSize: "0.9rem", color: "var(--muted, #4c5c51)" }}>
          This creates a compensating reversal entry and keeps the original record for audit.
        </p>

        <div
          style={{
            margin: "14px 0",
            padding: "12px 14px",
            borderRadius: 12,
            background: "var(--wash, #edf2e9)",
            fontSize: "0.9rem",
            display: "grid",
            gap: 4,
          }}
        >
          <div>
            <strong style={{ fontWeight: 590 }}>Voucher:</strong> {voucherNo}
          </div>
          <div>
            <strong style={{ fontWeight: 590 }}>Item:</strong> {itemName}
          </div>
        </div>

        <p
          style={{
            fontSize: "0.85rem",
            color: "var(--warm-ink, #70480e)",
            background: "var(--warm, #f5e7cc)",
            padding: "10px 12px",
            borderRadius: 10,
            marginBottom: 16,
          }}
        >
          This action cannot be undone.
        </p>

        {error && (
          <div
            role="alert"
            style={{
              background: "var(--risk-bg, #f9e7ea)",
              color: "var(--risk, #8b3540)",
              fontSize: "0.88rem",
              borderRadius: 10,
              padding: "10px 12px",
              marginBottom: 16,
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              minHeight: 40,
              padding: "8px 16px",
              borderRadius: 999,
              border: "1px solid var(--line, #d6dfd5)",
              background: "var(--surface, #fff)",
              color: "var(--ink, #192820)",
              fontSize: "0.88rem",
              fontWeight: 550,
              cursor: "pointer",
            }}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={loading || !!error}
            style={{
              minHeight: 40,
              padding: "8px 16px",
              borderRadius: 999,
              border: 0,
              background: "var(--risk, #8b3540)",
              color: "light-dark(#fff, #1f0e11)",
              fontSize: "0.88rem",
              fontWeight: 580,
              cursor: loading || !!error ? "not-allowed" : "pointer",
              opacity: loading || !!error ? 0.5 : 1,
            }}
          >
            {loading ? "Reversing…" : "Reverse entry"}
          </button>
        </div>
      </div>
    </div>
  );
}
