"use client";

import { useMemo, useState } from "react";
import { Box, Plus, Sparkles, Trash2 } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export type RecipeProduct = {
  _id: string;
  name: string;
  unit: string;
  purchasePrice?: number;
  isComposite?: boolean;
};

export type RecipeItem = {
  productId: string;
  productName: string;
  unit: string;
  qtyRequired: number;
};

export default function RecipeBuilder({
  products = [],
  value = [],
  onChange,
}: {
  products?: RecipeProduct[];
  value?: RecipeItem[];
  onChange: (items: RecipeItem[]) => void;
}) {
  const safeValue = Array.isArray(value) ? value : [];

  const [selectedProductId, setSelectedProductId] = useState("");
  const [qty, setQty] = useState("");

  const safeProducts = useMemo(
    () => (Array.isArray(products) ? products : []),
    [products]
  );

  const selectedProduct = useMemo(
    () => safeProducts.find((p) => p._id === selectedProductId),
    [safeProducts, selectedProductId]
  );

  const addIngredient = () => {
    if (!selectedProduct) return;
    const amount = Number(qty);
    if (!amount || amount <= 0) return;
    if (safeValue.some((v) => v.productId === selectedProduct._id)) return;

    onChange([
      ...safeValue,
      {
        productId: selectedProduct._id,
        productName: selectedProduct.name,
        unit: selectedProduct.unit,
        qtyRequired: amount,
      },
    ]);
    setSelectedProductId("");
    setQty("");
  };

  const removeIngredient = (id: string) => {
    onChange(safeValue.filter((v) => v.productId !== id));
  };

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <h4 className={styles.fieldGroupTitle}>
        <Sparkles size={15} aria-hidden="true" style={{ color: "var(--brand)" }} />
        Recipe ingredients
      </h4>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 120px auto", gap: 10, alignItems: "end" }}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Ingredient</span>
          <select
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className={styles.select}
          >
            <option value="">Select product</option>
            {safeProducts.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.unit})
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Qty {selectedProduct ? `(${selectedProduct.unit})` : ""}</span>
          <input
            type="number"
            min={0}
            step="any"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="0"
            className={styles.input}
          />
        </label>

        <button
          type="button"
          onClick={addIngredient}
          disabled={!selectedProduct || !qty}
          className={styles.primaryButton}
          style={{ minHeight: 42, paddingInline: 14 }}
          aria-label="Add ingredient"
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>

      {safeValue.length > 0 ? (
        <ul style={{ display: "grid", gap: 8 }}>
          {safeValue.map((item) => (
            <li key={item.productId} className={styles.metricTileRow}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <span className={styles.iconTileSmall}>
                  <Box size={14} aria-hidden="true" />
                </span>
                <span style={{ minWidth: 0 }}>
                  <strong style={{ display: "block", fontSize: "0.9rem", fontWeight: 560 }}>
                    {item.productName}
                  </strong>
                  <span className={styles.fieldHint}>
                    {item.qtyRequired} {item.unit}
                  </span>
                </span>
              </span>

              <button
                type="button"
                onClick={() => removeIngredient(item.productId)}
                className={styles.iconAction}
                data-tone="danger"
                aria-label={`Remove ${item.productName}`}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.emptyCard} style={{ padding: 20 }}>
          Add the ingredients required to assemble this composite product.
        </div>
      )}
    </div>
  );
}
