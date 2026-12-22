"use client";

import { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import axios from "axios";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  Edit2,
  Layers,
  Minus,
  Package,
  Plus,
  Search,
  Trash2,
  TrendingUp,
} from "lucide-react";
import AddProductModal from "./AddProductForm";
import type { RecipeItem, RecipeProduct } from "./RecipeBuilder";
import PersistentErrorPanel from "@/src/components/ui/PersistentErrorPanel";
import { explainApiError, type ExplainedIssue } from "@/src/utils/errorExplainer";
import { UNITS } from "../../utils/store";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface StockItem {
  product: string;
  unit: string;
  price: number;
  quantity: number;
  stockValue: number;
  daysSinceLastSale: number | null;
  category: "fast" | "warning" | "warming" | "slow" | "dead" | "never-sold";
}

export interface StockReportData {
  summary?: {
    totalStockValue: number;
    productCount: number;
    totalQuantity: number;
    slowStockPct: number;
  };
  breakdown?: StockItem[];
}

export interface SelectedStockProduct {
  name: string;
  unit: string;
  price: number;
  quantity: number;
}

interface ProductRecord extends RecipeProduct {
  productType?: "simple" | "composite";
  sellingPrice?: number;
  gstRate?: number;
  cessRate?: number;
  hsnCode?: string;
  uqc?: string;
  isService?: boolean;
  quantity?: number;
  availableQty?: number;
  lastSaleAt?: string | null;
  recipe?: RecipeItem[];
}

interface StockReportProps {
  focusProduct?: { name: string; unit?: string };
  data?: StockReportData;
  visible: boolean;
  embedded?: boolean;
  productSetter: (product: SelectedStockProduct) => void;
  purchaseSetter: (val: boolean) => void;
  saleSetter: (val: boolean) => void;
  reloadKey?: number;
  reloadSetter?: (val: number) => void;
}

const statusMap: Record<string, string> = {
  fast: "Fast moving",
  warning: "Low stock",
  warming: "Regular sales",
  slow: "Slow moving",
  dead: "Dead stock",
  "never-sold": "Never sold",
};

function categoryTone(category: string): "positive" | "warning" | "critical" | undefined {
  if (category === "fast") return "positive";
  if (category === "warning" || category === "warming" || category === "slow") return "warning";
  if (category === "dead") return "critical";
  return undefined;
}

export default function StockReport({
  focusProduct,
  data,
  visible,
  embedded = false,
  productSetter,
  purchaseSetter,
  saleSetter,
  reloadKey,
  reloadSetter,
}: StockReportProps) {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<StockItem | null>(null);
  const [itemToEdit, setItemToEdit] = useState<ProductRecord | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [localReload, setLocalReload] = useState(0);
  const [actionErrors, setActionErrors] = useState<ExplainedIssue[]>([]);

  const summary = data?.summary;
  const breakdown: StockItem[] = data?.breakdown || [];
  const existingKeys = new Set(
    breakdown.map((item) => `${item.product.trim().toLowerCase()}::${item.unit.trim().toLowerCase()}`)
  );

  // Ensure saved products with zero stock or no purchase/sale history are always visible.
  const unsyncedProducts: StockItem[] = products
    .filter((p) => {
      if (!p?.name || !p?.unit) return false;
      const key = `${p.name.trim().toLowerCase()}::${p.unit.trim().toLowerCase()}`;
      return !existingKeys.has(key);
    })
    .map((p) => {
      const qty = p.productType === "composite" ? (p.availableQty ?? 0) : (p.quantity ?? 0);
      const price = Number(p.sellingPrice ?? 0);
      return {
        product: p.name,
        unit: p.unit,
        price,
        quantity: qty,
        stockValue: Number((qty * price).toFixed(2)),
        daysSinceLastSale: null,
        category: "never-sold" as const,
      };
    });

  const [focused, setFocused] = useState(!!focusProduct);
  const allItems: StockItem[] = [...breakdown, ...unsyncedProducts];
  const items = focused && focusProduct ? allItems.filter(s =>
    s.product === focusProduct.name && (!focusProduct.unit || s.unit === focusProduct.unit)
  ) : allItems;
  const displayProductCount = summary ? Math.max(summary.productCount, items.length) : items.length;
  const loading = !data && items.length === 0;

  useEffect(() => {
    if (!email || !visible) return;
    axios
      .get("/api/products", { params: { email } })
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : res.data?.products ?? [];
        setProducts(list);
      })
      .catch(() => console.error("Failed to sync products for builder context"));
  }, [email, visible, reloadKey, localReload]);

  if (!visible) return null;

  const adjustQty = (stock: StockItem, delta: number) => {
    const product: SelectedStockProduct = {
      name: stock.product,
      unit: stock.unit,
      price: stock.price,
      quantity: stock.quantity,
    };
    productSetter(product);
    if (delta > 0) {
      purchaseSetter(true);
      saleSetter(false);
    } else {
      purchaseSetter(false);
      saleSetter(true);
    }
  };

  const handleEditProduct = (stock: StockItem) => {
    const p = products.find((item) => item.name === stock.product && item.unit === stock.unit);
    if (p) {
      setItemToEdit(p);
      setShowAddProduct(true);
    } else {
      toast.error("Product details not found in cache. Try refreshing.");
    }
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    try {
      const res = await axios.delete("/api/products", {
        params: {
          email,
          name: itemToDelete.product,
          unit: itemToDelete.unit,
        },
      });

      if (res.data.success) {
        toast.success("Product removed");
        setActionErrors([]);
        setShowDeleteModal(false);
        setItemToDelete(null);
        setLocalReload((c) => c + 1);
        reloadSetter?.(Date.now());
      }
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      setShowDeleteModal(false);
      setActionErrors([
        explainApiError({
          message,
          status: axios.isAxiosError(err) ? err.response?.status : undefined,
          context: "removing product",
        }),
      ]);
    }
  };

  return (
    <section className={styles.sectionStack} aria-label="Stock report">
      <div className={styles.toolbar} style={embedded ? { justifyContent: "flex-end" } : undefined}>
        {!embedded && (
          <div className={styles.panelHeaderLeft}>
            <span className={styles.iconTile}>
              <Layers size={19} aria-hidden="true" />
            </span>
            <div>
              <h2 className={styles.panelTitle}>Stock report</h2>
              <p className={styles.panelSubtitle}>
                Current stock levels, unit costs, valuation, and sales velocity
              </p>
            </div>
          </div>
        )}

        <button
          type="button"
          data-insight-primary={embedded || undefined}
          data-shortcut="product"
          onClick={() => {
            setItemToEdit(null);
            setShowAddProduct(true);
          }}
          className={styles.primaryButton}
        >
          <Plus size={16} aria-hidden="true" />
          Add product
        </button>
      </div>

      {actionErrors.length > 0 && (
        <PersistentErrorPanel
          issues={actionErrors}
          onDismiss={() => setActionErrors([])}
        />
      )}

      {summary && (
        embedded ? (
          <dl data-insight-stock-metrics>
            <div>
              <dt>Stock value</dt>
              <dd>₹{summary.totalStockValue.toLocaleString("en-IN")}</dd>
            </div>
            <div>
              <dt>Active products</dt>
              <dd>{displayProductCount}</dd>
            </div>
            <div>
              <dt>Units in stock</dt>
              <dd>{summary.totalQuantity.toLocaleString("en-IN")}</dd>
            </div>
            <div>
              <dt>Slow-moving share</dt>
              <dd>{summary.slowStockPct}%</dd>
            </div>
          </dl>
        ) : (
          <div className={styles.kpiGrid}>
            <article className={styles.kpiTile}>
              <span className={styles.iconTileSmall} data-tone="positive">
                <TrendingUp size={16} aria-hidden="true" />
              </span>
              <div>
                <p className={styles.kpiLabel}>Total stock value</p>
                <p className={styles.kpiValue}>₹{summary.totalStockValue.toLocaleString("en-IN")}</p>
              </div>
            </article>
            <article className={styles.kpiTile}>
              <span className={styles.iconTileSmall}>
                <Package size={16} aria-hidden="true" />
              </span>
              <div>
                <p className={styles.kpiLabel}>Active products</p>
                <p className={styles.kpiValue}>{displayProductCount}</p>
              </div>
            </article>
            <article className={styles.kpiTile}>
              <span className={styles.iconTileSmall}>
                <Layers size={16} aria-hidden="true" />
              </span>
              <div>
                <p className={styles.kpiLabel}>Total units</p>
                <p className={styles.kpiValue}>{summary.totalQuantity.toLocaleString("en-IN")}</p>
              </div>
            </article>
            <article className={styles.kpiTile}>
              <span className={styles.iconTileSmall} data-tone={summary.slowStockPct > 25 ? "warning" : undefined}>
                <AlertTriangle size={16} aria-hidden="true" />
              </span>
              <div>
                <p className={styles.kpiLabel}>Slow-moving share</p>
                <p className={styles.kpiValue}>{summary.slowStockPct}%</p>
              </div>
            </article>
          </div>
        )
      )}

      {focused && focusProduct && (
        <button type="button" className={styles.quietButton} onClick={() => setFocused(false)}>
          Showing {focusProduct.name} · Show all products
        </button>
      )}
      {loading ? (
        <div className={styles.loadingBox} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <span>Loading stock levels…</span>
        </div>
      ) : items.length === 0 ? (
        <div className={styles.emptyCard}>
          <Search size={26} aria-hidden="true" />
          <p style={{ fontWeight: 570, color: "var(--ink)" }}>{focused ? "Product unavailable" : "No products in inventory yet"}</p>
          {!focused && <p>Add your first product to start tracking stock, purchases, and sales.</p>}
        </div>
      ) : (
        <div className={styles.tableCard}>
          <div className={styles.resultsTableWrap} role={embedded ? "region" : undefined} aria-label={embedded ? "Inventory by product" : undefined} tabIndex={embedded ? 0 : undefined}>
            <table className={styles.resultsTable}>
              <thead>
                <tr>
                  <th>Product</th>
                  <th style={{ textAlign: "right" }}>In stock</th>
                  <th style={{ textAlign: "right" }}>Avg rate</th>
                  <th style={{ textAlign: "right" }}>Stock value</th>
                  <th>Last sale</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((stock) => {
                  const lastSaleLabel =
                    stock.daysSinceLastSale == null
                      ? "Never sold"
                      : stock.daysSinceLastSale === 0
                        ? "Today"
                        : `${stock.daysSinceLastSale}d ago`;
                  return (
                    <tr key={`${stock.product}-${stock.unit}`}>
                      <td>
                        <div style={{ fontWeight: 570, textTransform: "capitalize" }}>{stock.product}</div>
                        <div className={styles.fieldHint}>{stock.unit}</div>
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 580 }}>
                        {stock.quantity} <span className={styles.fieldHint}>{stock.unit}</span>
                      </td>
                      <td style={{ textAlign: "right", color: "var(--muted)" }}>
                        ₹{Number(stock.price || 0).toLocaleString("en-IN")}
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 600, color: "var(--brand)" }}>
                        ₹{Number(stock.stockValue || 0).toLocaleString("en-IN")}
                      </td>
                      <td style={{ color: "var(--muted)", whiteSpace: "nowrap" }}>{lastSaleLabel}</td>
                      <td>
                        <span className={styles.pill} data-tone={categoryTone(stock.category)}>
                          {statusMap[stock.category] || stock.category}
                        </span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div className={styles.resultsActions}>
                          <button
                            type="button"
                            onClick={() => handleEditProduct(stock)}
                            className={styles.iconAction}
                            title="Edit product"
                            aria-label={`Edit ${stock.product}`}
                          >
                            <Edit2 size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustQty(stock, -1)}
                            className={styles.iconAction}
                            title="Record sale"
                            aria-label={`Record sale for ${stock.product}`}
                          >
                            <Minus size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustQty(stock, 1)}
                            className={styles.iconAction}
                            title="Add purchase"
                            aria-label={`Add purchase for ${stock.product}`}
                          >
                            <Plus size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setItemToDelete(stock);
                              setShowDeleteModal(true);
                            }}
                            className={styles.iconAction}
                            data-tone="danger"
                            title="Remove product"
                            aria-label={`Remove ${stock.product}`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAddProduct && (
        <AddProductModal
          key={itemToEdit?._id ?? "new"}
          open={showAddProduct}
          onClose={() => {
            setShowAddProduct(false);
            setItemToEdit(null);
          }}
          initialData={itemToEdit}
          units={UNITS}
          products={products}
          onSave={async (payload) => {
            try {
              if (payload._id) {
                await axios.put("/api/products", {
                  _id: payload._id,
                  email,
                  name: payload.name,
                  unit: payload.unit,
                  uqc: payload.uqc,
                  hsnCode: payload.hsnCode,
                  isService: payload.isService,
                  sellingPrice: payload.sellingPrice,
                  gstRate: payload.gstRate,
                  cessRate: payload.cessRate,
                });
                toast.success("Product updated");
              } else {
                await axios.post(
                  payload.productType === "simple" ? "/api/products" : "/api/composite-product",
                  {
                    email,
                    name: payload.name,
                    unit: payload.unit,
                    uqc: payload.uqc,
                    hsnCode: payload.hsnCode,
                    isService: payload.isService,
                    sellingPrice: payload.sellingPrice,
                    gstRate: payload.gstRate,
                    cessRate: payload.cessRate,
                    recipe: payload.recipe,
                  }
                );
                toast.success("Product created");
              }
              setShowAddProduct(false);
              setItemToEdit(null);
              setActionErrors([]);
              setLocalReload((c) => c + 1);
              reloadSetter?.(Date.now());
            } catch (err: unknown) {
              const message = axios.isAxiosError(err)
                ? (err.response?.data as { error?: string } | undefined)?.error
                : undefined;
              setShowAddProduct(false);
              setActionErrors([
                explainApiError({
                  message,
                  status: axios.isAxiosError(err) ? err.response?.status : undefined,
                  context: "saving product",
                }),
              ]);
            }
          }}
        />
      )}

      {showDeleteModal && itemToDelete && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="delete-product-title">
          <div className={styles.modalCard} style={{ textAlign: "center", display: "grid", gap: 14 }}>
            <span className={styles.iconTile} data-tone="critical" style={{ marginInline: "auto" }}>
              <AlertTriangle size={20} aria-hidden="true" />
            </span>
            <div>
              <h3 id="delete-product-title" className={styles.modalTitle}>Remove product?</h3>
              <p className={styles.panelSubtitle} style={{ marginTop: 6 }}>
                Remove <strong style={{ color: "var(--ink)", textTransform: "capitalize" }}>{itemToDelete.product}</strong> ({itemToDelete.unit})? Only zero-quantity products without recipe dependencies can be removed.
              </p>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                  setItemToDelete(null);
                }}
                className={styles.quietButton}
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className={styles.modalDanger}
                style={{ flex: 1 }}
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
