"use client";

import { useMemo, useState } from "react";
import { Box, Layers, X } from "lucide-react";
import RecipeBuilder, { type RecipeItem, type RecipeProduct } from "./RecipeBuilder";
import { normalizeUQC, UQC_CODES } from "@/src/utils/gstCodes";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface AddProductModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (payload: {
    productType: "simple" | "composite";
    name: string;
    unit: string;
    uqc?: string;
    hsnCode?: string;
    isService?: boolean;
    sellingPrice?: number;
    gstRate?: number;
    cessRate?: number;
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
    uqc?: string;
    hsnCode?: string;
    isService?: boolean;
    sellingPrice?: number;
    gstRate?: number;
    cessRate?: number;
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
  const [uqc, setUqc] = useState(initialData?.uqc || (initialData?.unit ? normalizeUQC(initialData.unit) : "PCS"));
  const [customUnit, setCustomUnit] = useState("");
  const [hsnCode, setHsnCode] = useState(initialData?.hsnCode || "");
  const [isService, setIsService] = useState(Boolean(initialData?.isService));
  const [sellingPrice, setSellingPrice] = useState(
    initialData?.sellingPrice !== undefined ? String(initialData.sellingPrice) : ""
  );
  const [gstRate, setGstRate] = useState<number>(initialData?.gstRate ?? 0);
  const [cessRate, setCessRate] = useState<string>(
    initialData?.cessRate ? String(initialData.cessRate) : ""
  );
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
      uqc: uqc || normalizeUQC(unit),
      hsnCode: hsnCode.trim(),
      isService,
      sellingPrice: sellingPrice ? Number(sellingPrice) : undefined,
      gstRate,
      cessRate: cessRate ? Number(cessRate) : 0,
      recipe: productType === "composite" ? recipe : undefined,
    });

    setName("");
    setUnit("");
    setUqc("PCS");
    setCustomUnit("");
    setHsnCode("");
    setIsService(false);
    setSellingPrice("");
    setGstRate(0);
    setCessRate("");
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
                onChange={(e) => {
                  const next = e.target.value;
                  setUnit(next);
                  if (next && next !== "Custom") setUqc(normalizeUQC(next));
                }}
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

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Item classification</span>
              <select
                value={isService ? "service" : "goods"}
                onChange={(e) => setIsService(e.target.value === "service")}
                className={styles.select}
              >
                <option value="goods">Goods (HSN)</option>
                <option value="service">Service (SAC)</option>
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>{isService ? "SAC code" : "HSN code"} (4/6/8 digits)</span>
              <input
                placeholder={isService ? "e.g., 998314" : "e.g., 851713"}
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                className={styles.input}
                style={{ fontVariantNumeric: "tabular-nums" }}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>GST UQC code</span>
              <select
                value={uqc}
                onChange={(e) => setUqc(e.target.value)}
                className={styles.select}
              >
                {UQC_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Cess rate (%) (optional)</span>
              <input
                type="number"
                min="0"
                step="0.1"
                placeholder="0"
                value={cessRate}
                onChange={(e) => setCessRate(e.target.value)}
                className={styles.input}
              />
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
