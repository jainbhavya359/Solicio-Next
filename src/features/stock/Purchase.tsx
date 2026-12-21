"use client";

import { useUser } from "@clerk/nextjs";
import axios from "axios";
import { useEffect, useId, useRef, useState } from "react";
import toast from "react-hot-toast";
import { ChevronDown, Minus, Package, Plus, ShoppingCart } from "lucide-react";
import AddProductModal from "./AddProductForm";
import type { RecipeItem, RecipeProduct } from "./RecipeBuilder";
import DocumentModal from "../documents/DocumentModal";
import { UNITS } from "../../utils/store";
import { formatLocalDateYMD } from "@/src/utils/dates";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface PurchaseProduct extends RecipeProduct {
  sellingPrice?: number;
  gstRate?: number;
  quantity?: number;
  availableQty?: number;
  productType?: "simple" | "composite";
  recipe?: RecipeItem[];
}

interface PurchaseParty {
  _id?: string;
  name: string;
  category?: "Individual" | "Company";
  gstin?: string;
  state?: string;
  paymentTerms?: string;
}

const formatIndianNumber = (value: string | number) => {
  if (value === null || value === undefined || value === "") return "";
  const parts = value.toString().split(".");
  if (parts[0] && parts[0] !== "-") {
    parts[0] = Number(parts[0]).toLocaleString("en-IN");
  }
  return parts.join(".");
};

const GST_RATES = [
  { label: "No GST", value: 0 },
  { label: "GST 5%", value: 5 },
  { label: "GST 12%", value: 12 },
  { label: "GST 18%", value: 18 },
  { label: "GST 28%", value: 28 },
];

const PAYMENT_TERMS = [
  { label: "Immediate", value: "IMMEDIATE" },
  { label: "Net 7", value: "NET_7" },
  { label: "Net 15", value: "NET_15" },
  { label: "Net 30", value: "NET_30" },
];

export default function Purchase({
  visible,
  embedded = false,
  preSelectedProduct,
  reloadSetter,
  reload,
}: {
  visible?: boolean;
  embedded?: boolean;
  preSelectedProduct?: string | Partial<PurchaseProduct>;
  reloadSetter?: (val: boolean) => void;
  reload?: boolean | number;
}) {
  const fieldId = useId();
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const partyRef = useRef<HTMLDivElement | null>(null);

  const [products, setProducts] = useState<PurchaseProduct[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<PurchaseProduct | null>(null);
  const [showProducts, setShowProducts] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);

  const [parties, setParties] = useState<PurchaseParty[]>([]);
  const [showParties, setShowParties] = useState(false);

  const [showDocModal, setShowDocModal] = useState(false);
  const [lastVoucherNo, setLastVoucherNo] = useState("");

  const [partyCategory, setPartyCategory] = useState<"Individual" | "Company">("Individual");
  const [taxId, setTaxId] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [partyState, setPartyState] = useState("");
  const [gstRate, setGstRate] = useState(0);

  const [quantity, setQuantity] = useState(1);
  const [price, setPrice] = useState("");
  const [partyName, setPartyName] = useState("");
  const [date, setDate] = useState(() => formatLocalDateYMD(new Date()));
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowProducts(false);
      }
      if (partyRef.current && !partyRef.current.contains(e.target as Node)) {
        setShowParties(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!email) return;
    axios
      .get("/api/parties", { params: { email } })
      .then((res) => setParties(Array.isArray(res.data) ? res.data : []))
      .catch((err) => console.error("Failed to load parties", err));
  }, [email]);

  const filteredParties = parties.filter((p) =>
    p.name.toLowerCase().includes(partyName.toLowerCase())
  );

  useEffect(() => {
    if (!email) return;

    axios
      .get("/api/products", { params: { email } })
      .then((res) => {
        const list = (Array.isArray(res.data) ? res.data : res.data?.products ?? []) as PurchaseProduct[];
        setProducts(list);

        if (typeof preSelectedProduct === "string" && preSelectedProduct.length > 0) {
          const match = list.find(
            (p) => p.name.toLowerCase() === preSelectedProduct.toLowerCase()
          );
          if (match) {
            setSelectedProduct(match);
            setPrice(match.purchasePrice?.toString() ?? match.sellingPrice?.toString() ?? "");
            setGstRate(match.gstRate ?? 0);
          }
        } else if (preSelectedProduct && typeof preSelectedProduct === "object" && preSelectedProduct.name) {
          const fullMatch = list.find(
            (p) =>
              p.name?.toLowerCase() === preSelectedProduct.name?.toLowerCase() &&
              p.unit === preSelectedProduct.unit
          );
          setSelectedProduct(fullMatch || (preSelectedProduct as PurchaseProduct));
          setPrice(
            preSelectedProduct.purchasePrice?.toString() ??
              fullMatch?.purchasePrice?.toString() ??
              preSelectedProduct.sellingPrice?.toString() ??
              ""
          );
          setGstRate(fullMatch?.gstRate ?? preSelectedProduct.gstRate ?? 0);
        }
      })
      .catch(() => toast.error("Failed to load products"));
  }, [email, reload, preSelectedProduct]);

  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/,/g, "");
    if (/^\d*\.?\d*$/.test(raw)) {
      setPrice(raw);
    }
  };

  const addStock = async () => {
    if (!selectedProduct || Number(price) <= 0) {
      toast.error("Select a product and enter a valid purchase rate");
      return;
    }

    const payload = {
      email,
      transaction: { type: "Purchase", date },
      product: {
        name: selectedProduct.name,
        unit: selectedProduct.unit,
        quantity,
        rate: Number(price),
      },
      party: {
        type: "Supplier",
        category: partyCategory,
        name: partyName || "Cash",
        taxId: partyCategory === "Company" ? taxId : undefined,
        state: partyCategory === "Company" ? partyState : undefined,
        paymentTerms: partyCategory === "Company" ? paymentTerms : undefined,
      },
      meta: { notes, gstRate },
    };

    setLoading(true);
    try {
      const res = await axios.post("/api/stock", payload);
      if (res.data?.success) {
        toast.success("Purchase recorded");
        setQuantity(1);
        setPrice("");
        setPartyName("");
        setTaxId("");
        setPaymentTerms("");
        setNotes("");
        setSelectedProduct(null);
        reloadSetter?.(!reload);
        setLastVoucherNo(res.data.voucherNo);
        setShowDocModal(true);
      }
    } catch (error) {
      toast.error("Failed to add purchase");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  if (!visible) return null;

  const subtotal = Number(price || 0) * quantity;
  const gstAmount = (subtotal * gstRate) / 100;
  const totalAmount = subtotal + gstAmount;

  return (
    <section className={embedded ? undefined : styles.healthPanel} aria-label="Record purchase">
      {!embedded && (
        <div className={styles.panelHeader}>
          <div className={styles.panelHeaderLeft}>
            <span className={styles.iconTile}>
              <ShoppingCart size={19} aria-hidden="true" />
            </span>
            <div>
              <h2 className={styles.panelTitle}>Add purchase</h2>
              <p className={styles.panelSubtitle}>Record stock received from a supplier</p>
            </div>
          </div>
        </div>
      )}

      <div className={embedded ? undefined : styles.panelBody} style={{ display: "grid", gap: 18 }}>
        {/* Product Selector */}
        <div ref={dropdownRef} style={{ position: "relative" }}>
          <span className={styles.fieldLabel} style={{ display: "block", marginBottom: 6 }}>
            Product
          </span>
          <button
            type="button"
            onClick={() => setShowProducts((v) => !v)}
            className={styles.input}
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, color: selectedProduct ? "var(--ink)" : "var(--muted)" }}>
              <Package size={16} aria-hidden="true" />
              {selectedProduct ? `${selectedProduct.name} (${selectedProduct.unit})` : "Choose a product…"}
            </span>
            <ChevronDown size={16} aria-hidden="true" style={{ color: "var(--muted)" }} />
          </button>

          {showProducts && (
            <div
              className={styles.tableCard}
              style={{ position: "absolute", left: 0, right: 0, top: "100%", marginTop: 6, zIndex: 30, maxHeight: 260, overflowY: "auto" }}
            >
              {products.map((p) => (
                <button
                  key={`${p._id}-${p.unit}`}
                  type="button"
                  onClick={() => {
                    setSelectedProduct(p);
                    setPrice(p.purchasePrice?.toString() ?? p.sellingPrice?.toString() ?? "");
                    setGstRate(p.gstRate ?? 0);
                    setShowProducts(false);
                  }}
                  style={{
                    display: "flex",
                    width: "100%",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 14px",
                    border: 0,
                    borderBottom: "1px solid var(--line)",
                    background: "var(--surface)",
                    color: "var(--ink)",
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <span style={{ fontWeight: 550, textTransform: "capitalize" }}>{p.name}</span>
                  <span className={styles.fieldHint}>{p.unit}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setShowProducts(false);
                  setShowAddProduct(true);
                }}
                style={{
                  display: "flex",
                  width: "100%",
                  alignItems: "center",
                  gap: 8,
                  padding: "10px 14px",
                  border: 0,
                  background: "var(--wash)",
                  color: "var(--brand)",
                  fontWeight: 570,
                  cursor: "pointer",
                }}
              >
                <Plus size={15} aria-hidden="true" />
                Add new product
              </button>
            </div>
          )}
        </div>

        {/* Qty, Rate, Date, GST */}
        <div className={styles.formGrid}>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Quantity</span>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className={styles.iconAction}
                aria-label="Decrease quantity"
              >
                <Minus size={15} aria-hidden="true" />
              </button>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className={styles.input}
                style={{ textAlign: "center" }}
              />
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className={styles.iconAction}
                aria-label="Increase quantity"
              >
                <Plus size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          <label className={styles.field} htmlFor={`${fieldId}-rate`}>
            <span className={styles.fieldLabel}>Purchase rate (₹)</span>
            <input
              id={`${fieldId}-rate`}
              type="text"
              inputMode="decimal"
              value={formatIndianNumber(price)}
              onChange={handlePriceChange}
              placeholder="0.00"
              className={styles.input}
            />
          </label>

          <label className={styles.field} htmlFor={`${fieldId}-date`}>
            <span className={styles.fieldLabel}>Date</span>
            <input
              id={`${fieldId}-date`}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={styles.input}
            />
          </label>

          <label className={styles.field} htmlFor={`${fieldId}-gst`}>
            <span className={styles.fieldLabel}>GST rate</span>
            <select
              id={`${fieldId}-gst`}
              value={gstRate}
              onChange={(e) => setGstRate(Number(e.target.value))}
              className={styles.select}
            >
              {GST_RATES.map((g) => (
                <option key={g.value} value={g.value}>{g.label}</option>
              ))}
            </select>
          </label>
        </div>

        {/* Supplier Details */}
        <div className={styles.fieldGroup}>
          <div className={styles.toolbar}>
            <span data-insight-group className={styles.fieldGroupTitle}>Supplier details</span>
            <div className={styles.tabGroup}>
              {(["Individual", "Company"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPartyCategory(cat)}
                  className={styles.tabButton}
                  data-active={partyCategory === cat}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.formGrid}>
            <div ref={partyRef} className={styles.field} style={{ position: "relative" }}>
              <label htmlFor={`${fieldId}-party`} className={styles.fieldLabel}>
                Supplier name
              </label>
              <input
                id={`${fieldId}-party`}
                value={partyName}
                onFocus={() => setShowParties(true)}
                onChange={(e) => {
                  setPartyName(e.target.value);
                  setShowParties(true);
                }}
                placeholder="Cash or supplier name"
                className={styles.input}
              />
              {showParties && filteredParties.length > 0 && (
                <div
                  className={styles.tableCard}
                  style={{ position: "absolute", left: 0, right: 0, top: "100%", marginTop: 4, zIndex: 25, maxHeight: 180, overflowY: "auto" }}
                >
                  {filteredParties.map((p) => (
                    <button
                      key={p._id || p.name}
                      type="button"
                      onClick={() => {
                        setPartyName(p.name);
                        if (p.category) setPartyCategory(p.category);
                        if (p.gstin) setTaxId(p.gstin);
                        if (p.state) setPartyState(p.state);
                        if (p.paymentTerms) setPaymentTerms(p.paymentTerms);
                        setShowParties(false);
                      }}
                      style={{
                        display: "block",
                        width: "100%",
                        padding: "9px 12px",
                        border: 0,
                        borderBottom: "1px solid var(--line)",
                        background: "var(--surface)",
                        color: "var(--ink)",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {partyCategory === "Company" && (
              <>
                <label className={styles.field} htmlFor={`${fieldId}-tax`}>
                  <span className={styles.fieldLabel}>GSTIN</span>
                  <input
                    id={`${fieldId}-tax`}
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value.toUpperCase())}
                    placeholder="Supplier GSTIN"
                    className={styles.input}
                  />
                </label>
                <label className={styles.field} htmlFor={`${fieldId}-state`}>
                  <span className={styles.fieldLabel}>State</span>
                  <input
                    id={`${fieldId}-state`}
                    value={partyState}
                    onChange={(e) => setPartyState(e.target.value)}
                    placeholder="Maharashtra"
                    className={styles.input}
                  />
                </label>
                <label className={styles.field} htmlFor={`${fieldId}-terms`}>
                  <span className={styles.fieldLabel}>Payment terms</span>
                  <select
                    id={`${fieldId}-terms`}
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className={styles.select}
                  >
                    <option value="">Select terms</option>
                    {PAYMENT_TERMS.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </label>
              </>
            )}

            <label className={`${styles.field} ${styles.fieldFull}`} htmlFor={`${fieldId}-notes`}>
              <span className={styles.fieldLabel}>Notes</span>
              <input
                id={`${fieldId}-notes`}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional invoice reference or remarks"
                className={styles.input}
              />
            </label>
          </div>
        </div>

        {/* Summary & Submit */}
        <div className={styles.toolbar} style={{ paddingTop: 4 }}>
          <div className={styles.metricTileStage} style={{ flex: "1 1 200px", flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <span className={styles.metricLabel}>Total payable (incl. GST)</span>
            <strong className={styles.metricValue}>₹{totalAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong>
          </div>

          <button
            type="button"
            data-insight-primary={embedded || undefined}
            onClick={addStock}
            disabled={loading}
            className={styles.primaryButton}
            style={{ minHeight: 48, paddingInline: 24 }}
          >
            {loading ? "Saving…" : "Record purchase"}
          </button>
        </div>
      </div>

      {showAddProduct && (
        <AddProductModal
          open={showAddProduct}
          onClose={() => setShowAddProduct(false)}
          units={UNITS}
          products={products}
          onSave={async (payload) => {
            try {
              await axios.post(
                payload.productType === "simple" ? "/api/products" : "/api/composite-product",
                {
                  email,
                  name: payload.name,
                  unit: payload.unit,
                  sellingPrice: payload.sellingPrice,
                  gstRate: payload.gstRate,
                  recipe: payload.recipe,
                }
              );
              toast.success("Product created");
              setShowAddProduct(false);
              reloadSetter?.(!reload);
            } catch {
              toast.error("Failed to create product");
            }
          }}
        />
      )}

      {showDocModal && email && (
        <DocumentModal
          open={showDocModal}
          onClose={() => setShowDocModal(false)}
          voucherNo={lastVoucherNo}
          email={email}
        />
      )}
    </section>
  );
}
