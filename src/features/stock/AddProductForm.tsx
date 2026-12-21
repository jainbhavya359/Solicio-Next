"use client";

import { useMemo, useState } from "react";
import { Box, Layers, X } from "lucide-react";
import RecipeBuilder, { type RecipeItem, type RecipeProduct } from "./RecipeBuilder";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface AddProductModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (payload: {
    productType: "simple" | "composite";
    name: string;
    unit: string;
    sellingPrice?: number;
    gstRate?: number;
    recipe?: RecipeItem[];
    _id?: string;
  }) => Promise<void>;
  units?: string[];
  products?: RecipeProduct[];
  initialData?: {
    _id?: string;
    productType?: "simple" | "composite";
    name?: string;
    unit?: string;
    sellingPrice?: number;
    gstRate?: number;
    recipe?: RecipeItem[];
  } | null;
}

const GST_RATES = [
  { label: "No GST (0%)", value: 0 },
  { label: "GST 5%", value: 5 },
  { label: "GST 12%", value: 12 },
  { label: "GST 18%", value: 18 },
  { label: "GST 28%", value: 28 },
];

export default function AddProductModal({
  open,
  onClose,
  onSave,
  units = [],
  products = [],
  initialData,
}: AddProductModalProps) {
  const [productType, setProductType] = useState<"simple" | "composite">(
    initialData?.productType || "simple"
  );
  const [name, setName] = useState(initialData?.name || "");
  const [unit, setUnit] = useState(initialData?.unit || "");
  const [customUnit, setCustomUnit] = useState("");
  const [sellingPrice, setSellingPrice] = useState(
    initialData?.sellingPrice !== undefined ? String(initialData.sellingPrice) : ""
  );
  const [gstRate, setGstRate] = useState<number>(initialData?.gstRate ?? 0);
  const [recipe, setRecipe] = useState<RecipeItem[]>(initialData?.recipe || []);

  const isEditing = Boolean(initialData);
  const safeUnits = Array.isArray(units) ? units : [];

  const availableIngredients = useMemo(
    () => (Array.isArray(products) ? products.filter((p) => !p?.isComposite) : []),
    [products]
  );

  const canSave = Boolean(name.trim() && unit && (productType === "simple" || recipe.length > 0));

  const handleCustomUnit = () => {
    const val = customUnit.trim();
    if (!val) return;
    setUnit(val);
    setCustomUnit("");
  };

  const handleSave = async () => {
    if (!canSave) return;

    await onSave({
      _id: initialData?._id,
      productType,
      name: name.trim(),
      unit,
      sellingPrice: sellingPrice ? Number(sellingPrice) : undefined,
      gstRate,
      recipe: productType === "composite" ? recipe : undefined,
    });

    setName("");
    setUnit("");
    setCustomUnit("");
    setSellingPrice("");
    setGstRate(0);
    setRecipe([]);
    setProductType("simple");
  };

  if (!open) return null;

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="add-product-title">
      <div className={styles.modalCardWide} style={{ maxWidth: 640 }}>
        <div className={styles.modalHeader}>
          <div>
            <h2 id="add-product-title" className={styles.panelTitle}>
              {isEditing ? "Edit product" : "Add new product"}
            </h2>
            <p className={styles.panelSubtitle}>
              Configure product type, unit, selling price, and GST rate
            </p>
          </div>
          <button type="button" onClick={onClose} className={styles.iconAction} aria-label="Close modal">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.modalBody}>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Product type</span>
            <div className={styles.tabGroup}>
              <button
                type="button"
                onClick={() => setProductType("simple")}
                className={styles.tabButton}
                data-active={productType === "simple"}
                style={{ flex: 1 }}
              >
                <Box size={15} aria-hidden="true" />
                Simple unit
              </button>
              <button
                type="button"
                onClick={() => setProductType("composite")}
                className={styles.tabButton}
                data-active={productType === "composite"}
                style={{ flex: 1 }}
              >
                <Layers size={15} aria-hidden="true" />
                Composite bundle
              </button>
            </div>
          </div>

          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Product name</span>
              <input
                placeholder="e.g., Cotton shirt"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={styles.input}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Unit</span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                disabled={isEditing}
                className={styles.select}
              >
                <option value="">Select unit</option>
                {safeUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>

            {unit === "Custom" && (
              <label className={`${styles.field} ${styles.fieldFull}`}>
                <span className={styles.fieldLabel}>Custom unit name</span>
                <input
                  placeholder="Enter singular unit name"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  onBlur={handleCustomUnit}
                  className={styles.input}
                />
              </label>
            )}

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Selling price (₹)</span>
              <input
                type="number"
                placeholder="0.00"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className={styles.input}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>GST rate</span>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className={styles.select}
              >
                {GST_RATES.map((rate) => (
                  <option key={rate.value} value={rate.value}>
                    {rate.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {productType === "composite" && (
            <div className={styles.fieldGroup}>
              <RecipeBuilder
                products={availableIngredients}
                value={recipe}
                onChange={setRecipe}
              />
            </div>
          )}
        </div>

        <div className={styles.modalFooter}>
          <button type="button" onClick={onClose} className={styles.quietButton}>
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={handleSave}
            className={styles.primaryButton}
          >
            {isEditing ? "Save changes" : "Add product"}
          </button>
        </div>
      </div>
    </div>
  );
}
