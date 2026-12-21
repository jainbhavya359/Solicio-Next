"use client";

import { useUser } from "@clerk/nextjs";
import axios from "axios";
import { useEffect, useId, useRef, useState } from "react";
import toast from "react-hot-toast";
import { ChevronDown, Minus, Package, Plus, ReceiptText } from "lucide-react";
import DocumentModal from "../documents/DocumentModal";
import { formatLocalDateYMD } from "@/src/utils/dates";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface SaleProduct {
  _id?: string;
  name: string;
  unit: string;
  sellingPrice?: number;
  purchasePrice?: number;
  gstRate?: number;
  quantity?: number;
  availableQty?: number;
}

interface SaleParty {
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

export default function Sale({
  visible,
  embedded = false,
  preSelectedProduct,
  reloadSetter,
  reload,
}: {
  visible?: boolean;
  embedded?: boolean;
  preSelectedProduct?: string | Partial<SaleProduct>;
  reloadSetter?: (val: boolean) => void;
  reload?: boolean | number;
}) {
  const fieldId = useId();
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const partyRef = useRef<HTMLDivElement | null>(null);

  const [products, setProducts] = useState<SaleProduct[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<SaleProduct | null>(null);
  const [showProducts, setShowProducts] = useState(false);

  const [parties, setParties] = useState<SaleParty[]>([]);
  const [showParties, setShowParties] = useState(false);

  const [showDocModal, setShowDocModal] = useState(false);
  const [lastVoucherNo, setLastVoucherNo] = useState("");

  const [partyCategory, setPartyCategory] = useState<"Individual" | "Company">("Individual");
  const [taxId, setTaxId] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [partyState, setPartyState] = useState("");
  const [gstRate, setGstRate] = useState(0);

  const [partyName, setPartyName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [price, setPrice] = useState("");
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

    const fetchItems = async () => {
      try {
        const res = await axios.get("/api/products", { params: { email } });
        const list = (Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.products)
            ? res.data.products
            : []) as SaleProduct[];

        const filteredList = list.filter((p) => p?.name && p?.unit);
        setProducts(filteredList);

        if (typeof preSelectedProduct === "string" && preSelectedProduct.length > 0) {
          const match = filteredList.find(
            (p) => p.name.toLowerCase() === preSelectedProduct.toLowerCase()
          );
          if (match) {
            setSelectedProduct(match);
            setPrice(match.sellingPrice?.toString() ?? "");
            setGstRate(match.gstRate ?? 0);
          }
        } else if (preSelectedProduct && typeof preSelectedProduct === "object" && preSelectedProduct.name) {
          const fullMatch = filteredList.find(
            (p) =>
              p.name?.toLowerCase() === preSelectedProduct.name?.toLowerCase() &&
              p.unit === preSelectedProduct.unit
          );
          setSelectedProduct(fullMatch || (preSelectedProduct as SaleProduct));
          setPrice(
            preSelectedProduct.sellingPrice?.toString() ??
              fullMatch?.sellingPrice?.toString() ??
              ""
          );
          setGstRate(fullMatch?.gstRate ?? preSelectedProduct.gstRate ?? 0);
        }
      } catch {
        toast.error("Failed to load products");
      }
    };

    fetchItems();
  }, [email, reload, preSelectedProduct]);

  const increment = () => {
    if (!selectedProduct) return;
    const maxQty = selectedProduct.availableQty ?? selectedProduct.quantity ?? 0;
    setQuantity((q) => {
      if (q >= maxQty) {
        toast.error("Insufficient stock available");
        return q;
      }
      return q + 1;
    });
  };

  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/,/g, "");
    if (/^\d*\.?\d*$/.test(raw)) {
      setPrice(raw);
    }
  };

  const removeStock = async () => {
    if (!selectedProduct || Number(price) <= 0) {
      toast.error("Select a product and enter a valid selling rate");
      return;
    }

    const payload = {
      email,
      transaction: { type: "Sale", date },
      product: {
        name: selectedProduct.name,
        unit: selectedProduct.unit,
        quantity,
        rate: Number(price),
      },
      party: {
        type: "Customer",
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
      const res = await axios.post("/api/sellStock", payload);
      if (res.data?.success) {
        toast.success("Sale recorded");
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
    } catch {
      toast.error("Failed to record sale");
    } finally {
      setLoading(false);
    }
  };

  if (!visible) return null;

  const available = selectedProduct?.availableQty ?? selectedProduct?.quantity ?? 0;
  const subtotal = Number(price || 0) * quantity;
  const gstAmount = (subtotal * gstRate) / 100;
  const totalAmount = subtotal + gstAmount;

  return (
    <section className={embedded ? undefined : styles.healthPanel} aria-label="Record sale">
      {!embedded && (
        <div className={styles.panelHeader}>
          <div className={styles.panelHeaderLeft}>
            <span className={styles.iconTile}>
              <ReceiptText size={19} aria-hidden="true" />
            </span>
            <div>
              <h2 className={styles.panelTitle}>Record sale</h2>
              <p className={styles.panelSubtitle}>Record stock sold to a customer</p>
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
              {selectedProduct
                ? `${selectedProduct.name} (${available} ${selectedProduct.unit} available)`
                : "Choose a product…"}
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
                    setPrice(p.sellingPrice?.toString() ?? "");
                    setGstRate(p.gstRate ?? 0);
                    setQuantity(1);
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
                  <span className={styles.fieldHint}>
                    {p.availableQty ?? p.quantity ?? 0} {p.unit}
                  </span>
                </button>
              ))}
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
                onClick={() => setQuantity((q) => (q > 1 ? q - 1 : 1))}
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
                onClick={increment}
                className={styles.iconAction}
                aria-label="Increase quantity"
              >
                <Plus size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          <label className={styles.field} htmlFor={`${fieldId}-rate`}>
            <span className={styles.fieldLabel}>Selling rate (₹)</span>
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

        {/* Customer Details */}
        <div className={styles.fieldGroup}>
          <div className={styles.toolbar}>
            <span data-insight-group className={styles.fieldGroupTitle}>Customer details</span>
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
                Customer name
              </label>
              <input
                id={`${fieldId}-party`}
                value={partyName}
                onFocus={() => setShowParties(true)}
                onChange={(e) => {
                  setPartyName(e.target.value);
                  setShowParties(true);
                }}
                placeholder="Cash or customer name"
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
                    placeholder="Customer GSTIN"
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
                placeholder="Optional invoice notes"
                className={styles.input}
              />
            </label>
          </div>
        </div>

        {/* Summary & Submit */}
        <div className={styles.toolbar} style={{ paddingTop: 4 }}>
          <div className={styles.metricTileStage} style={{ flex: "1 1 200px", flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <span className={styles.metricLabel}>Total receivable (incl. GST)</span>
            <strong className={styles.metricValue}>₹{totalAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong>
          </div>

          <button
            type="button"
            data-insight-primary={embedded || undefined}
            onClick={removeStock}
            disabled={loading}
            className={styles.primaryButton}
            style={{ minHeight: 48, paddingInline: 24 }}
          >
            {loading ? "Saving…" : "Record sale"}
          </button>
        </div>
      </div>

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
