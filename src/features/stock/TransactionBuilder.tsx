"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useUser } from "@clerk/nextjs";
import axios from "axios";
import toast from "react-hot-toast";
import { v4 as uuidv4 } from "uuid";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  Minus,
  Package,
  Plus,
  ReceiptText,
  ShoppingCart,
  Trash2,
  UserRound,
} from "lucide-react";
import AddProductModal from "./AddProductForm";
import SellerBillUpload from "./SellerBillUpload";
import type { RecipeItem, RecipeProduct } from "./RecipeBuilder";
import DocumentModal from "../documents/DocumentModal";
import PersistentErrorPanel from "@/src/components/ui/PersistentErrorPanel";
import {
  explainApiError,
  explainNicIssue,
  type ExplainedIssue,
} from "@/src/utils/errorExplainer";
import type { CompanyProfileData } from "../dashboard/OnboardingModal";
import { UNITS } from "../../utils/store";
import { formatLocalDateYMD } from "@/src/utils/dates";
import { computeInvoiceTotals, type InvoiceLineInput } from "@/src/utils/gst";
import {
  GST_RATES,
  GST_STATES,
  SUPPLY_TYPES,
  UQC_CODES,
  isValidGSTIN,
  normalizeUQC,
  numberToIndianWords,
  resolveStateByCode,
  resolveStateCode,
  resolveStateFromGSTIN,
  type SupplyType,
} from "@/src/utils/gstCodes";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export interface TransactionProduct extends RecipeProduct {
  purchasePrice?: number;
  sellingPrice?: number;
  gstRate?: number;
  cessRate?: number;
  hsnCode?: string;
  uqc?: string;
  isService?: boolean;
  quantity?: number;
  availableQty?: number;
  productType?: "simple" | "composite";
  recipe?: RecipeItem[];
}

interface PartyRecord {
  _id?: string;
  name: string;
  legalName?: string;
  type?: string;
  category?: "Individual" | "Company";
  buyerType?: SupplyType;
  gstin?: string;
  address?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  placeOfSupply?: string;
  pincode?: string;
  phone?: string;
  emailAddress?: string;
  paymentTerms?: string;
}

interface DraftLine {
  id: string;
  product: TransactionProduct | null;
  search: string;
  openPicker: boolean;
  hsnCode: string;
  uqc: string;
  quantity: string;
  rate: string;
  discount: string;
  gstRate: number;
  cessRate: number;
}

const PAYMENT_TERMS = [
  { label: "Immediate", value: "IMMEDIATE" },
  { label: "Net 7", value: "NET_7" },
  { label: "Net 15", value: "NET_15" },
  { label: "Net 30", value: "NET_30" },
];

function createEmptyLine(): DraftLine {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    product: null,
    search: "",
    openPicker: false,
    hsnCode: "",
    uqc: "PCS",
    quantity: "1",
    rate: "",
    discount: "0",
    gstRate: 0,
    cessRate: 0,
  };
}

function formatINR(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface TransactionPrefill {
  partyName?: string;
  partyGstin?: string;
  date?: string;
  supplyType?: SupplyType;
  reverseCharge?: "Y" | "N";
  notes?: string;
  rate?: number;
  gstRate?: number;
}

export default function TransactionBuilder({
  mode,
  visible = true,
  embedded = false,
  preSelectedProduct,
  prefill,
  reloadSetter,
  reload,
}: {
  mode: "purchase" | "sale";
  visible?: boolean;
  embedded?: boolean;
  preSelectedProduct?: string | Partial<TransactionProduct>;
  prefill?: TransactionPrefill;
  reloadSetter?: (val: boolean) => void;
  reload?: boolean | number;
}) {
  const isSale = mode === "sale";
  const fieldId = useId();
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const partyBoxRef = useRef<HTMLDivElement | null>(null);
  const [products, setProducts] = useState<TransactionProduct[]>([]);
  const [parties, setParties] = useState<PartyRecord[]>([]);
  const [company, setCompany] = useState<CompanyProfileData | null>(null);

  const [lines, setLines] = useState<DraftLine[]>([createEmptyLine()]);
  const [txDate, setTxDate] = useState(() => formatLocalDateYMD(new Date()));
  const [supplyType, setSupplyType] = useState<SupplyType>("B2C");
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState("");
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [reverseCharge, setReverseCharge] = useState<"N" | "Y">("N");
  const [otherCharges, setOtherCharges] = useState("");
  const [applyRoundOff, setApplyRoundOff] = useState(true);
  const [notes, setNotes] = useState("");
  const [generateEInvoice, setGenerateEInvoice] = useState(false);

  // Party state
  const [partyName, setPartyName] = useState("");
  const [showParties, setShowParties] = useState(false);
  const [showPartyDetails, setShowPartyDetails] = useState(false);
  const [partyCategory, setPartyCategory] = useState<"Individual" | "Company">("Individual");
  const [partyGstin, setPartyGstin] = useState("");
  const [partyAddress, setPartyAddress] = useState("");
  const [partyCity, setPartyCity] = useState("");
  const [partyStateCode, setPartyStateCode] = useState("");
  const [partyPincode, setPartyPincode] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("IMMEDIATE");

  // Modals & submit state
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [targetLineIdForNewProduct, setTargetLineIdForNewProduct] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showDocModal, setShowDocModal] = useState(false);
  const [lastVoucherNo, setLastVoucherNo] = useState("");
  const [formErrors, setFormErrors] = useState<ExplainedIssue[]>([]);

  // Load products, parties, and company profile in parallel
  useEffect(() => {
    if (!email || !visible) return;
    const controller = new AbortController();

    Promise.all([
      axios.get("/api/products", { params: { email }, signal: controller.signal }),
      axios.get("/api/parties", { params: { email }, signal: controller.signal }),
      axios.get("/api/company-profile", { params: { email }, signal: controller.signal }),
    ])
      .then(([prodRes, partyRes, compRes]) => {
        const prodList = Array.isArray(prodRes.data) ? prodRes.data : prodRes.data?.products ?? [];
        setProducts(prodList);
        const partyList = Array.isArray(partyRes.data) ? partyRes.data : [];
        setParties(partyList);
        const profile = (compRes.data || null) as CompanyProfileData | null;
        setCompany(profile);
        if (profile) {
          setGenerateEInvoice(Boolean(profile.eInvoiceEnabled));
          const sellerCode = resolveStateCode({
            stateCode: profile.stateCode,
            gstin: profile.gstin,
            stateName: profile.state,
          });
          if (sellerCode) {
            setPlaceOfSupply((prev) => prev || sellerCode);
          }
        }
      })
      .catch((err) => {
        if (axios.isCancel(err)) return;
        console.error("Failed loading transaction metadata:", err);
      });

    return () => controller.abort();
  }, [email, visible, reload]);

  // Apply optional GSTR-2B "Record Missing Bill" prefill once per prefill payload
  const appliedPrefillRef = useRef<string | null>(null);
  useEffect(() => {
    if (!prefill) return;
    const key = `${prefill.partyGstin || ""}|${prefill.date || ""}|${prefill.notes || ""}|${prefill.rate || 0}`;
    if (appliedPrefillRef.current === key) return;
    appliedPrefillRef.current = key;

    if (prefill.partyGstin) {
      const cleanGstin = prefill.partyGstin.trim().toUpperCase();
      setPartyGstin(cleanGstin);
      setPartyCategory("Company");
      setShowPartyDetails(true);
      const st = resolveStateFromGSTIN(cleanGstin);
      if (st?.code) {
        setPartyStateCode(st.code);
        setPlaceOfSupply(st.code);
      }
      const existingParty = parties.find(
        (p) => p.gstin && p.gstin.toUpperCase() === cleanGstin
      );
      setPartyName(existingParty?.name || prefill.partyName || cleanGstin);
    } else if (prefill.partyName) {
      setPartyName(prefill.partyName);
    }

    if (prefill.date && /^\d{4}-\d{2}-\d{2}/.test(prefill.date)) {
      setTxDate(prefill.date.slice(0, 10));
    }
    if (prefill.supplyType) setSupplyType(prefill.supplyType);
    if (prefill.reverseCharge) setReverseCharge(prefill.reverseCharge);
    if (prefill.notes) setNotes(prefill.notes);

    if (prefill.rate !== undefined || prefill.gstRate !== undefined) {
      setLines((prev) =>
        prev.map((line, i) =>
          i === 0
            ? {
                ...line,
                rate: prefill.rate !== undefined ? String(Math.abs(prefill.rate)) : line.rate,
                gstRate: prefill.gstRate !== undefined ? prefill.gstRate : line.gstRate,
              }
            : line
        )
      );
    }
  }, [prefill, parties]);

  // Apply preSelectedProduct cleanly when clicking + / - from StockReport
  useEffect(() => {
    if (!preSelectedProduct || products.length === 0) return;
    const targetName =
      typeof preSelectedProduct === "string"
        ? preSelectedProduct
        : preSelectedProduct.name;
    if (!targetName) return;

    const matched = products.find(
      (p) => p.name.toLowerCase() === targetName.toLowerCase()
    );
    if (!matched) return;

    const unitRate = isSale
      ? matched.sellingPrice ?? ""
      : matched.purchasePrice ?? matched.sellingPrice ?? "";

    setLines((prev) => {
      if (prev.length === 1 && !prev[0].product) {
        return [
          {
            ...prev[0],
            product: matched,
            search: matched.name,
            openPicker: false,
            hsnCode: matched.hsnCode || "",
            uqc: matched.uqc || normalizeUQC(matched.unit),
            rate: unitRate !== "" ? String(unitRate) : "",
            gstRate: matched.gstRate ?? 0,
            cessRate: matched.cessRate ?? 0,
          },
        ];
      }
      return prev;
    });
  }, [preSelectedProduct, products, isSale]);

  // Close party dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (partyBoxRef.current && !partyBoxRef.current.contains(e.target as Node)) {
        setShowParties(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const isSellerGstRegistered = company
    ? Boolean(company.gstRegistered ?? company.gstin)
    : true;

  const sellerStateCode = resolveStateCode({
    stateCode: company?.stateCode,
    gstin: company?.gstin,
    stateName: company?.state,
  });

  const filteredParties = useMemo(() => {
    const q = partyName.trim().toLowerCase();
    const preferredType = isSale ? "Customer" : "Supplier";
    return parties
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.gstin || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aMatch = a.type === preferredType ? 0 : 1;
        const bMatch = b.type === preferredType ? 0 : 1;
        return aMatch - bMatch;
      })
      .slice(0, 8);
  }, [parties, partyName, isSale]);

  const selectParty = (p: PartyRecord) => {
    setPartyName(p.name);
    setPartyCategory(p.category === "Company" ? "Company" : "Individual");
    const gstinVal = (p.gstin || "").trim().toUpperCase();
    setPartyGstin(gstinVal);
    setPartyAddress(p.address || "");
    setPartyCity(p.city || "");
    setPartyPincode(p.pincode || "");
    setPaymentTerms(
      p.paymentTerms
        ? p.paymentTerms.toUpperCase().replace(/\s+/g, "_")
        : "IMMEDIATE"
    );
    const derivedCode = resolveStateCode({
      stateCode: p.placeOfSupply || p.stateCode,
      gstin: gstinVal,
      stateName: p.state,
    });
    if (derivedCode) {
      setPartyStateCode(derivedCode);
      setPlaceOfSupply(derivedCode);
    }
    if (p.buyerType) setSupplyType(p.buyerType);
    else if (gstinVal) setSupplyType("B2B");
    else setSupplyType("B2C");
    setShowParties(false);
  };

  const handlePartyGstinChange = (raw: string) => {
    const clean = raw.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15);
    setPartyGstin(clean);
    const derived = resolveStateFromGSTIN(clean);
    if (derived) {
      setPartyStateCode(derived.code);
      setPlaceOfSupply(derived.code);
    }
    if (clean.length === 15) {
      setSupplyType("B2B");
      setPartyCategory("Company");
    }
  };

  const updateLine = (id: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const pickProductForLine = (lineId: string, p: TransactionProduct) => {
    const defaultRate = isSale
      ? p.sellingPrice ?? ""
      : p.purchasePrice ?? p.sellingPrice ?? "";

    updateLine(lineId, {
      product: p,
      search: p.name,
      openPicker: false,
      hsnCode: p.hsnCode || "",
      uqc: p.uqc || normalizeUQC(p.unit),
      rate: defaultRate !== "" ? String(defaultRate) : "",
      gstRate: isSellerGstRegistered ? (p.gstRate ?? 0) : 0,
      cessRate: isSellerGstRegistered ? (p.cessRate ?? 0) : 0,
    });
  };

  const addLine = () => setLines((prev) => [...prev, createEmptyLine()]);

  const removeLine = (id: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : [createEmptyLine()]));
  };

  const validLines = useMemo<InvoiceLineInput[]>(
    () =>
      lines
        .filter((l) => l.product && Number(l.quantity) > 0 && Number(l.rate) >= 0)
        .map((l) => ({
          name: l.product!.name,
          unit: l.product!.unit,
          uqc: l.uqc || normalizeUQC(l.product!.unit),
          hsnCode: l.hsnCode.trim(),
          isService: Boolean(l.product!.isService),
          quantity: Number(l.quantity),
          rate: Number(l.rate || 0),
          discount: Number(l.discount || 0),
          gstRate: isSellerGstRegistered ? Number(l.gstRate || 0) : 0,
          cessRate: isSellerGstRegistered ? Number(l.cessRate || 0) : 0,
        })),
    [lines, isSellerGstRegistered]
  );

  const liveTotals = useMemo(
    () =>
      isSale
        ? computeInvoiceTotals({
            lines: validLines,
            companyState: company?.state,
            companyStateCode: sellerStateCode || undefined,
            companyGSTIN: company?.gstin,
            partyState: partyStateCode ? resolveStateByCode(partyStateCode)?.name : undefined,
            partyStateCode: partyStateCode || undefined,
            partyGSTIN: partyGstin || undefined,
            placeOfSupply: placeOfSupply || partyStateCode || sellerStateCode || undefined,
            supplyType,
            otherCharges: Number(otherCharges || 0),
            applyRoundOff,
            isGstRegistered: isSellerGstRegistered,
          })
        : computeInvoiceTotals({
            // For Purchase bills, the SUPPLIER is the origin state and POS/buyer is the destination.
            lines: validLines,
            companyState: partyStateCode ? resolveStateByCode(partyStateCode)?.name : company?.state,
            companyStateCode: (partyStateCode || sellerStateCode) || undefined,
            companyGSTIN: partyGstin || company?.gstin,
            partyState: company?.state,
            partyStateCode: sellerStateCode || undefined,
            partyGSTIN: company?.gstin,
            placeOfSupply: placeOfSupply || sellerStateCode || partyStateCode || undefined,
            supplyType,
            otherCharges: Number(otherCharges || 0),
            applyRoundOff,
            isGstRegistered: isSellerGstRegistered,
          }),
    [
      isSale,
      validLines,
      company?.state,
      company?.gstin,
      sellerStateCode,
      partyStateCode,
      partyGstin,
      placeOfSupply,
      supplyType,
      otherCharges,
      applyRoundOff,
      isSellerGstRegistered,
    ]
  );

  // Stock warnings for Sale
  const stockIssues = useMemo(() => {
    if (!isSale) return new Map<string, string>();
    const map = new Map<string, string>();
    for (const l of lines) {
      if (!l.product) continue;
      const available =
        l.product.productType === "composite"
          ? (l.product.availableQty ?? 0)
          : (l.product.quantity ?? 0);
      const qty = Number(l.quantity || 0);
      if (qty > available) {
        map.set(l.id, `Only ${available} ${l.product.unit} available`);
      }
    }
    return map;
  }, [isSale, lines]);

  const isB2BEInvoiceEligible =
    isSale &&
    isSellerGstRegistered &&
    ["B2B", "SEZWP", "SEZWOP", "EXPWP", "EXPWOP"].includes(supplyType);

  // Live pre-save e-Invoice readiness warnings so users fix missing fields before creating an immutable invoice
  const preSaveEInvoiceWarnings = useMemo<ExplainedIssue[]>(() => {
    if (!isB2BEInvoiceEligible || !generateEInvoice) return [];
    const warnings: ExplainedIssue[] = [];
    const isExport = supplyType === "EXPWP" || supplyType === "EXPWOP";

    if (!isExport) {
      if (!partyGstin) {
        warnings.push({ ...explainNicIssue({ code: "3030" }), severity: "warning" });
      }
      if (partyAddress.trim().length < 3) {
        warnings.push({ ...explainNicIssue({ code: "2172", field: "BuyerDtls.Addr1" }), severity: "warning" });
      }
      if (partyCity.trim().length < 3) {
        warnings.push({ ...explainNicIssue({ code: "2172", field: "BuyerDtls.Loc" }), severity: "warning" });
      }
      if (!/^[1-9][0-9]{5}$/.test(partyPincode.trim())) {
        warnings.push({ ...explainNicIssue({ code: "2172", field: "BuyerDtls.Pin" }), severity: "warning" });
      }
    }

    validLines.forEach((line, idx) => {
      if (!/^([0-9]{4}|[0-9]{6}|[0-9]{8})$/.test((line.hsnCode || "").trim())) {
        warnings.push({
          ...explainNicIssue({
            code: "2148",
            field: `ItemList[${idx}].HsnCd`,
            message: `Line #${idx + 1} (${line.name}) is missing a valid 4, 6, or 8-digit HSN/SAC code.`,
          }),
          severity: "warning",
        });
      }
    });

    return warnings;
  }, [
    isB2BEInvoiceEligible,
    generateEInvoice,
    supplyType,
    partyGstin,
    partyAddress,
    partyCity,
    partyPincode,
    validLines,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    const form = e.currentTarget as HTMLFormElement;
    e.preventDefault();
    if (!email) return;
    setFormErrors([]);

    if (validLines.length === 0) {
      setFormErrors([
        {
          title: "No valid line items added",
          explanation: "Every invoice or purchase bill needs at least one product with quantity > 0.",
          suggestedFix: "Select a product in Item #1, enter a valid quantity and rate, then try saving again.",
          severity: "error",
        },
      ]);
      return;
    }

    if (stockIssues.size > 0) {
      setFormErrors([
        {
          title: "Insufficient stock available",
          explanation: Array.from(stockIssues.values()).join(". "),
          suggestedFix:
            "Lower the quantity on the highlighted item(s), or record a Purchase bill first to replenish stock.",
          severity: "error",
        },
      ]);
      return;
    }

    if (partyGstin && !isValidGSTIN(partyGstin)) {
      setFormErrors([explainNicIssue({ code: "3030" })]);
      return;
    }

    if (isSale && supplyType === "B2B" && !partyGstin) {
      setFormErrors([explainNicIssue({ code: "3030" })]);
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isSale ? "/api/sellStock" : "/api/stock";
      const idempotencyKey = uuidv4();
      const posName = placeOfSupply ? resolveStateByCode(placeOfSupply)?.name : undefined;

      const res = await axios.post(
        endpoint,
        {
          email,
          idempotencyKey,
          transaction: { date: txDate },
          items: validLines,
          party: {
            name: partyName.trim() || "Cash",
            category: partyCategory,
            taxId: partyGstin || undefined,
            address: partyAddress.trim() || undefined,
            city: partyCity.trim() || undefined,
            state: (partyStateCode ? resolveStateByCode(partyStateCode)?.name : posName) || undefined,
            stateCode: partyStateCode || undefined,
            pincode: partyPincode.trim() || undefined,
            paymentTerms,
          },
          meta: {
            supplyType,
            supplierInvoiceNo: !isSale && supplierInvoiceNo.trim() ? supplierInvoiceNo.trim() : undefined,
            placeOfSupply: placeOfSupply || undefined,
            reverseCharge,
            otherCharges: Number(otherCharges || 0),
            applyRoundOff,
            notes: notes.trim(),
            generateEInvoice: isB2BEInvoiceEligible ? generateEInvoice : false,
          },
        },
        { headers: { "x-idempotency-key": idempotencyKey } }
      );

      if (res.data?.success) {
        const voucherNo = res.data.voucherNo as string;
        toast.success(
          isSale
            ? res.data.eInvoiceStatus === "READY"
              ? `Invoice ${voucherNo} saved (marked Ready for GST e-Invoice)`
              : `Sale invoice ${voucherNo} recorded`
            : `Purchase bill ${voucherNo} recorded`
        );
        setLastVoucherNo(voucherNo);
        setShowDocModal(true);

        // Reset draft cleanly
        delete form.dataset.edited;
        setLines([createEmptyLine()]);
        setPartyName("");
        setPartyGstin("");
        setPartyAddress("");
        setPartyCity("");
        setPartyPincode("");
        setOtherCharges("");
        setSupplierInvoiceNo("");
        setNotes("");
        setReverseCharge("N");
        reloadSetter?.(!reload);
      }
    } catch (err: unknown) {
      const data = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string; errorCode?: string } | undefined)
        : undefined;
      setFormErrors([
        explainApiError({
          message: data?.error,
          status: axios.isAxiosError(err) ? err.response?.status : undefined,
          errorCode: data?.errorCode,
          context: isSale ? "saving sales invoice" : "saving purchase bill",
        }),
      ]);
    } finally {
      setSubmitting(false);
    }
  };

  if (!visible) return null;

  return (
    <section
      className={embedded ? undefined : styles.subCard}
      data-insight-group={embedded ? (isSale ? "sale" : "purchase") : undefined}
      aria-label={isSale ? "Create sales invoice" : "Record purchase bill"}
    >
      {!embedded && (
        <div className={styles.panelHeader}>
          <div className={styles.panelHeaderLeft}>
            <span className={styles.iconTile} data-tone={isSale ? "positive" : undefined}>
              {isSale ? <ReceiptText size={19} aria-hidden="true" /> : <ShoppingCart size={19} aria-hidden="true" />}
            </span>
            <div>
              <h2 className={styles.panelTitle}>
                {isSale ? "New sales invoice" : "New purchase bill"}
              </h2>
              <p className={styles.panelSubtitle}>
                {isSale
                  ? isSellerGstRegistered
                    ? "Multi-item Rule 46 GST tax invoice with FIFO stock & automatic tax breakup"
                    : "Multi-item commercial sales bill with automatic FIFO stock deduction"
                  : "Record supplier bills with multi-item FIFO stock layers & GST input summary"}
              </p>
            </div>
          </div>

          <span className={styles.pill} data-tone={isSellerGstRegistered ? "positive" : undefined}>
            {isSellerGstRegistered ? "GST registered" : "Non-GST mode"}
          </span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        data-voucher-form="true"
        data-has-draft={lines.some(line => !!line.product) || !!partyName}
        aria-busy={submitting}
        className={embedded ? undefined : styles.panelBody}
        style={{ display: "grid", gap: 16 }}
      >
        {formErrors.length > 0 && (
          <PersistentErrorPanel
            issues={formErrors}
            onDismiss={() => setFormErrors([])}
          />
        )}

        {preSaveEInvoiceWarnings.length > 0 && (
          <PersistentErrorPanel
            severity="warning"
            heading="Missing fields for GST e-Invoice (fix now to avoid rejection after saving)"
            issues={preSaveEInvoiceWarnings}
          />
        )}

        {!isSale && email && (
          <SellerBillUpload
            email={email}
            onParsed={({ parsed }) => {
              // Populate header & supplier details
              if (parsed.invoice.date) setTxDate(parsed.invoice.date);
              if (parsed.invoice.supplierInvoiceNo) {
                setSupplierInvoiceNo(parsed.invoice.supplierInvoiceNo);
              }
              setSupplyType(parsed.invoice.supplyType);
              setPlaceOfSupply(parsed.invoice.placeOfSupply || "");
              setReverseCharge(parsed.invoice.reverseCharge);

              setPartyName(parsed.supplier.name);
              setPartyCategory(parsed.supplier.gstin ? "Company" : "Individual");
              setPartyGstin(parsed.supplier.gstin);
              setPartyAddress(parsed.supplier.address);
              setPartyCity(parsed.supplier.city);
              setPartyStateCode(parsed.supplier.stateCode);
              setPartyPincode(parsed.supplier.pincode);
              setShowPartyDetails(true);
              if (parsed.totals.otherCharges > 0) {
                setOtherCharges(String(parsed.totals.otherCharges));
              }

              // Populate extracted multi-item rows
              if (parsed.items.length > 0) {
                setLines(
                  parsed.items.map((item, idx) => {
                    const matched = item.matchedProduct
                      ? products.find(
                          (p) =>
                            p.name.toLowerCase() === item.matchedProduct!.name.toLowerCase() &&
                            p.unit.toLowerCase() === item.matchedProduct!.unit.toLowerCase()
                        ) ?? null
                      : null;

                    return {
                      id: `scan-${Date.now()}-${idx}`,
                      product: matched,
                      search: matched?.name || item.extractedName,
                      openPicker: false,
                      hsnCode: item.hsnCode || matched?.hsnCode || "",
                      uqc: item.uqc || matched?.uqc || "PCS",
                      quantity: String(item.quantity || 1),
                      rate: String(item.rate || 0),
                      discount: String(item.discount || 0),
                      gstRate: item.gstRate ?? matched?.gstRate ?? 0,
                      cessRate: item.cessRate ?? matched?.cessRate ?? 0,
                    };
                  })
                );
              }

              // Surface extraction warnings (unmatched products, GSTIN check, math diff, duplicate bill)
              setFormErrors(
                parsed.warnings.map((w) => ({
                  code: w.code,
                  field: w.field,
                  title: w.title,
                  explanation: w.explanation,
                  suggestedFix: w.suggestedFix,
                  severity: w.severity,
                }))
              );
            }}
          />
        )}

        <div className={styles.invoiceBuilderGrid}>
          {/* LEFT COLUMN: Metadata, Party, Line Items */}
          <div className={styles.invoiceMainCol}>
            {/* Document Metadata Strip */}
            <div className={styles.fieldGroup}>
              <h3 className={styles.fieldGroupTitle}>
                {isSale ? "Invoice details" : "Bill details"}
              </h3>
              <div className={styles.formGrid3}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Date</span>
                  <input
                    id={`${fieldId}-date`}
                    data-shortcut={isSale ? "sale" : "purchase"}
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className={styles.input}
                    required
                  />
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Supply type</span>
                  <select
                    value={supplyType}
                    onChange={(e) => setSupplyType(e.target.value as SupplyType)}
                    className={styles.select}
                  >
                    {SUPPLY_TYPES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Place of supply</span>
                  <select
                    value={placeOfSupply}
                    onChange={(e) => setPlaceOfSupply(e.target.value)}
                    className={styles.select}
                  >
                    <option value="">Seller state (default)</option>
                    {GST_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                {!isSale && (
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Supplier invoice no</span>
                    <input
                      type="text"
                      value={supplierInvoiceNo}
                      onChange={(e) => setSupplierInvoiceNo(e.target.value)}
                      placeholder="e.g. ATD/26-27/0418"
                      className={styles.input}
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Party Card */}
            <div className={styles.fieldGroup}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <h3 className={styles.fieldGroupTitle} style={{ display: "flex", alignItems: "center", gap: 6, margin: 0 }}>
                  <UserRound size={15} aria-hidden="true" />
                  {isSale ? "Customer (billed to)" : "Supplier (billed from)"}
                </h3>
                <div className={styles.buttonRow}>
                  <button
                    type="button"
                    onClick={() => {
                      setPartyName("Cash");
                      setPartyGstin("");
                      setPartyCategory("Individual");
                      setSupplyType("B2C");
                      setPaymentTerms("IMMEDIATE");
                      setShowParties(false);
                    }}
                    className={styles.quietButton}
                    style={{ minHeight: 30, padding: "4px 10px", fontSize: "0.78rem" }}
                  >
                    Cash {isSale ? "sale" : "purchase"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPartyDetails((v) => !v)}
                    className={styles.quietButton}
                    style={{ minHeight: 30, padding: "4px 10px", fontSize: "0.78rem" }}
                  >
                    {showPartyDetails ? "Hide" : "More"} details
                    {showPartyDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>
                </div>
              </div>

              <div className={styles.formGrid}>
                <div ref={partyBoxRef} style={{ position: "relative" }} className={styles.field}>
                  <span className={styles.fieldLabel}>{isSale ? "Customer name" : "Supplier name"}</span>
                  <input
                    value={partyName}
                    onFocus={() => setShowParties(true)}
                    onChange={(e) => {
                      setPartyName(e.target.value);
                      setShowParties(true);
                    }}
                    placeholder={`Search or type ${isSale ? "customer" : "supplier"} (or Cash)`}
                    className={styles.input}
                  />
                  {showParties && filteredParties.length > 0 && (
                    <div className={styles.pickerDropdown}>
                      {filteredParties.map((p) => (
                        <button
                          key={p._id || p.name}
                          type="button"
                          onClick={() => selectParty(p)}
                          className={styles.pickerOption}
                        >
                          <div>
                            <div style={{ fontWeight: 570 }}>{p.name}</div>
                            <div className={styles.fieldHint}>
                              {p.gstin ? `GSTIN: ${p.gstin}` : p.type || "Party"}
                              {p.state ? ` · ${p.state}` : ""}
                            </div>
                          </div>
                          <span className={styles.pill}>{p.type || "Party"}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>
                    {isSale ? "Buyer" : "Supplier"} GSTIN {supplyType === "B2B" && isSellerGstRegistered ? "*" : "(optional)"}
                  </span>
                  <input
                    value={partyGstin}
                    onChange={(e) => handlePartyGstinChange(e.target.value)}
                    placeholder="27AAAAA0000A1Z5"
                    className={styles.input}
                    style={{ textTransform: "uppercase", fontVariantNumeric: "tabular-nums" }}
                  />
                  {partyGstin && !isValidGSTIN(partyGstin) && (
                    <span className={styles.fieldHint} style={{ color: "var(--risk)" }}>
                      Invalid GSTIN format or check digit
                    </span>
                  )}
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Payment terms</span>
                  <select
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className={styles.select}
                  >
                    {PAYMENT_TERMS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Reverse charge</span>
                  <select
                    value={reverseCharge}
                    onChange={(e) => setReverseCharge(e.target.value as "N" | "Y")}
                    className={styles.select}
                  >
                    <option value="N">No (Regular)</option>
                    <option value="Y">Yes (RCM applicable)</option>
                  </select>
                </label>
              </div>

              {showPartyDetails && (
                <div className={styles.formGrid3}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Party category</span>
                    <select
                      value={partyCategory}
                      onChange={(e) => setPartyCategory(e.target.value as "Individual" | "Company")}
                      className={styles.select}
                    >
                      <option value="Individual">Individual</option>
                      <option value="Company">Company</option>
                    </select>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>City</span>
                    <input
                      value={partyCity}
                      onChange={(e) => setPartyCity(e.target.value)}
                      placeholder="City"
                      className={styles.input}
                    />
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Pincode</span>
                    <input
                      value={partyPincode}
                      onChange={(e) => setPartyPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="400001"
                      className={styles.input}
                    />
                  </label>
                  <label className={`${styles.field} ${styles.fieldFull}`}>
                    <span className={styles.fieldLabel}>Billing address</span>
                    <input
                      value={partyAddress}
                      onChange={(e) => setPartyAddress(e.target.value)}
                      placeholder="Street address, building, area"
                      className={styles.input}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Line Items Section */}
            <div className={styles.fieldGroup}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <h3 className={styles.fieldGroupTitle} style={{ display: "flex", alignItems: "center", gap: 6, margin: 0 }}>
                  <Package size={15} aria-hidden="true" />
                  Line items ({lines.length})
                </h3>
                <div className={styles.buttonRow}>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetLineIdForNewProduct(lines[lines.length - 1]?.id ?? null);
                      setShowAddProduct(true);
                    }}
                    className={styles.quietButton}
                    style={{ minHeight: 32, padding: "4px 11px", fontSize: "0.8rem" }}
                  >
                    <Plus size={14} aria-hidden="true" />
                    New product
                  </button>
                  <button
                    type="button"
                    data-shortcut="addItem"
                    onClick={addLine}
                    className={styles.primaryButton}
                    style={{ minHeight: 32, padding: "4px 12px", fontSize: "0.8rem" }}
                  >
                    <Plus size={14} aria-hidden="true" />
                    Add item
                  </button>
                </div>
              </div>

              <div style={{ display: "grid", gap: 12 }}>
                {lines.map((line, index) => {
                  const q = line.search.trim().toLowerCase();
                  const filteredProds = products
                    .filter((p) =>
                      !q
                        ? true
                        : p.name.toLowerCase().includes(q) ||
                          (p.hsnCode || "").toLowerCase().includes(q)
                    )
                    .slice(0, 8);

                  const computedLine = liveTotals.items.find(
                    (it) =>
                      line.product &&
                      it.name === line.product.name &&
                      it.unit === line.product.unit &&
                      it.quantity === Number(line.quantity) &&
                      it.rate === Number(line.rate || 0)
                  );
                  const availableQty = line.product
                    ? line.product.productType === "composite"
                      ? (line.product.availableQty ?? 0)
                      : (line.product.quantity ?? 0)
                    : null;
                  const stockErr = stockIssues.get(line.id);

                  return (
                    <div key={line.id} className={styles.lineItemCard}>
                      <div className={styles.lineItemHeader}>
                        <span className={styles.fieldLabel} style={{ color: "var(--ink)" }}>
                          Item #{index + 1}
                          {line.product && availableQty !== null && (
                            <span
                              className={styles.pill}
                              data-tone={stockErr ? "critical" : availableQty > 0 ? "positive" : "warning"}
                              style={{ marginLeft: 8 }}
                            >
                              {availableQty} {line.product.unit} in stock
                            </span>
                          )}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          {computedLine && (
                            <strong style={{ color: "var(--brand)", fontVariantNumeric: "tabular-nums", fontSize: "0.95rem" }}>
                              {formatINR(computedLine.totalItemValue)}
                            </strong>
                          )}
                          <button
                            type="button"
                            onClick={() => removeLine(line.id)}
                            className={styles.iconAction}
                            data-tone="danger"
                            aria-label={`Remove item ${index + 1}`}
                            title="Remove line item"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Product Search */}
                      <div style={{ position: "relative" }} className={styles.field}>
                        <input
                          value={line.search}
                          onFocus={() => updateLine(line.id, { openPicker: true })}
                          onBlur={() => setTimeout(() => updateLine(line.id, { openPicker: false }), 150)}
                          onChange={(e) =>
                            updateLine(line.id, {
                              search: e.target.value,
                              openPicker: true,
                              ...(e.target.value === "" ? { product: null } : {}),
                            })
                          }
                          placeholder="Search product by name or HSN…"
                          className={styles.input}
                        />
                        {line.openPicker && filteredProds.length > 0 && (
                          <div className={styles.pickerDropdown}>
                            {filteredProds.map((p) => {
                              const avail =
                                p.productType === "composite"
                                  ? (p.availableQty ?? 0)
                                  : (p.quantity ?? 0);
                              return (
                                <button
                                  key={p._id || `${p.name}-${p.unit}`}
                                  type="button"
                                  onMouseDown={(ev) => {
                                    ev.preventDefault();
                                    pickProductForLine(line.id, p);
                                  }}
                                  className={styles.pickerOption}
                                >
                                  <div>
                                    <div style={{ fontWeight: 570, textTransform: "capitalize" }}>{p.name}</div>
                                    <div className={styles.fieldHint}>
                                      {p.unit}
                                      {p.hsnCode ? ` · HSN ${p.hsnCode}` : ""}
                                      {` · GST ${p.gstRate ?? 0}%`}
                                    </div>
                                  </div>
                                  <div style={{ textAlign: "right" }}>
                                    <div style={{ fontWeight: 580, fontVariantNumeric: "tabular-nums" }}>
                                      ₹{Number(isSale ? p.sellingPrice ?? 0 : p.purchasePrice ?? p.sellingPrice ?? 0).toLocaleString("en-IN")}
                                    </div>
                                    <div className={styles.fieldHint}>
                                      {avail} {p.unit}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {stockErr && (
                        <div className={styles.degradedBanner} style={{ padding: "8px 12px", fontSize: "0.82rem" }} role="alert">
                          <AlertTriangle size={14} aria-hidden="true" />
                          {stockErr}
                        </div>
                      )}

                      <div className={styles.lineItemGrid}>
                        <div className={styles.field}>
                          <span className={styles.fieldLabel}>Qty ({line.product?.unit || "unit"})</span>
                          <div className={styles.qtyStepper}>
                            <button
                              type="button"
                              className={styles.qtyStepperBtn}
                              aria-label="Decrease quantity"
                              onClick={() => {
                                const next = Math.max(1, Number(line.quantity || 1) - 1);
                                updateLine(line.id, { quantity: String(next) });
                              }}
                            >
                              <Minus size={14} aria-hidden="true" />
                            </button>
                            <input
                              type="number"
                              min="0.001"
                              step="any"
                              value={line.quantity}
                              onChange={(e) => updateLine(line.id, { quantity: e.target.value })}
                              className={styles.qtyStepperInput}
                            />
                            <button
                              type="button"
                              className={styles.qtyStepperBtn}
                              aria-label="Increase quantity"
                              onClick={() => {
                                const next = Number(line.quantity || 0) + 1;
                                updateLine(line.id, { quantity: String(next) });
                              }}
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>Rate (₹)</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="0.00"
                            value={line.rate}
                            onChange={(e) => updateLine(line.id, { rate: e.target.value })}
                            className={styles.input}
                            style={{ fontVariantNumeric: "tabular-nums" }}
                          />
                        </label>

                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>Discount (₹)</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="0"
                            value={line.discount}
                            onChange={(e) => updateLine(line.id, { discount: e.target.value })}
                            className={styles.input}
                            style={{ fontVariantNumeric: "tabular-nums" }}
                          />
                        </label>

                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>GST %</span>
                          <select
                            value={isSellerGstRegistered ? line.gstRate : 0}
                            disabled={!isSellerGstRegistered}
                            onChange={(e) => updateLine(line.id, { gstRate: Number(e.target.value) })}
                            className={styles.select}
                          >
                            {GST_RATES.map((r) => (
                              <option key={r.value} value={r.value}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        {isSellerGstRegistered && (
                          <>
                            <label className={styles.field}>
                              <span className={styles.fieldLabel}>HSN / SAC</span>
                              <input
                                value={line.hsnCode}
                                onChange={(e) =>
                                  updateLine(line.id, {
                                    hsnCode: e.target.value.replace(/\D/g, "").slice(0, 8),
                                  })
                                }
                                placeholder="e.g., 8517"
                                className={styles.input}
                                style={{ fontVariantNumeric: "tabular-nums" }}
                              />
                            </label>
                            <label className={styles.field}>
                              <span className={styles.fieldLabel}>UQC</span>
                              <select
                                value={line.uqc}
                                onChange={(e) => updateLine(line.id, { uqc: e.target.value })}
                                className={styles.select}
                              >
                                {UQC_CODES.map((u) => (
                                  <option key={u.code} value={u.code}>
                                    {u.code}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Notes */}
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Notes / narration (optional)</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isSale ? "Delivery terms, PO number, warranty note…" : "Supplier bill reference, transport note…"}
                className={styles.textarea}
              />
            </label>
          </div>

          {/* RIGHT COLUMN: Sticky Invoice Summary */}
          <aside className={styles.invoiceSummarySticky} aria-label="Invoice summary">
            <h3 className={styles.fieldGroupTitle} style={{ margin: 0 }}>
              {isSale ? "Invoice summary" : "Bill summary"}
            </h3>

            <div style={{ display: "grid", gap: 8, fontSize: "0.88rem" }}>
              <div className={styles.detailRow}>
                <span>Gross subtotal</span>
                <span className={styles.detailVal}>{formatINR(liveTotals.grossSubtotal)}</span>
              </div>
              {liveTotals.discountTotal > 0 && (
                <div className={styles.detailRow}>
                  <span>Line discounts</span>
                  <span className={styles.detailVal}>− {formatINR(liveTotals.discountTotal)}</span>
                </div>
              )}
              <div className={styles.detailRow}>
                <span>Taxable value</span>
                <span className={styles.detailVal}>{formatINR(liveTotals.subtotal)}</span>
              </div>

              {liveTotals.taxType === "CGST_SGST" && (
                <>
                  <div className={styles.detailRow}>
                    <span>CGST</span>
                    <span className={styles.detailVal}>{formatINR(liveTotals.cgstTotal)}</span>
                  </div>
                  <div className={styles.detailRow}>
                    <span>SGST</span>
                    <span className={styles.detailVal}>{formatINR(liveTotals.sgstTotal)}</span>
                  </div>
                </>
              )}
              {liveTotals.taxType === "IGST" && (
                <div className={styles.detailRow}>
                  <span>IGST</span>
                  <span className={styles.detailVal}>{formatINR(liveTotals.igstTotal)}</span>
                </div>
              )}
              {liveTotals.cessTotal > 0 && (
                <div className={styles.detailRow}>
                  <span>Cess</span>
                  <span className={styles.detailVal}>{formatINR(liveTotals.cessTotal)}</span>
                </div>
              )}

              <label className={styles.field} style={{ marginTop: 4 }}>
                <span className={styles.fieldLabel}>Other charges / freight (₹)</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={otherCharges}
                  onChange={(e) => setOtherCharges(e.target.value)}
                  className={styles.input}
                  style={{ minHeight: 36, fontVariantNumeric: "tabular-nums" }}
                />
              </label>

              <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "0.84rem", color: "var(--muted)", cursor: "pointer" }}>
                <span>Round off to nearest ₹1</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>
                    {liveTotals.roundOff >= 0 ? "+" : ""}
                    {liveTotals.roundOff.toFixed(2)}
                  </span>
                  <input
                    type="checkbox"
                    checked={applyRoundOff}
                    onChange={(e) => setApplyRoundOff(e.target.checked)}
                    style={{ accentColor: "var(--brand)" }}
                  />
                </span>
              </label>
            </div>

            <div className={styles.summaryTotalCard}>
              <span style={{ fontSize: "0.78rem", fontWeight: 560, opacity: 0.85 }}>
                Grand total ({validLines.length} {validLines.length === 1 ? "item" : "items"})
              </span>
              <strong style={{ fontSize: "clamp(1.5rem, 2.5vw, 1.95rem)", fontWeight: 650, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>
                {formatINR(liveTotals.total)}
              </strong>
              <span style={{ fontSize: "0.74rem", opacity: 0.85, lineHeight: 1.35 }}>
                {numberToIndianWords(liveTotals.total)}
              </span>
            </div>

            {isB2BEInvoiceEligible && (
              <label
                className={styles.noticeCard}
                data-tone={generateEInvoice ? "positive" : undefined}
                style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, cursor: "pointer", padding: 12 }}
              >
                <div style={{ display: "flex", gap: 8 }}>
                  <FileCheck2 size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <div>
                    <p style={{ fontWeight: 600, fontSize: "0.84rem", color: "var(--ink)" }}>
                      Generate e-Invoice on GST portal
                    </p>
                    <p className={styles.fieldHint}>
                      Marks this B2B invoice as Ready for IRP (Phase 2 submits automatically).
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={generateEInvoice}
                  onChange={(e) => setGenerateEInvoice(e.target.checked)}
                  style={{ width: 17, height: 17, accentColor: "var(--brand)", marginTop: 2 }}
                />
              </label>
            )}

            <button
              type="submit"
              data-shortcut="saveVoucher"
              data-insight-primary={embedded || undefined}
              disabled={submitting || validLines.length === 0 || stockIssues.size > 0}
              className={styles.primaryButton}
              style={{ width: "100%", justifyContent: "center", minHeight: 44 }}
            >
              {submitting && <span className={styles.spinner} aria-hidden="true" />}
              <span>
                {submitting
                  ? "Saving…"
                  : isSale
                    ? "Save sales invoice"
                    : "Save purchase bill"}
              </span>
            </button>
          </aside>
        </div>
      </form>

      {showAddProduct && (
        <AddProductModal
          open={showAddProduct}
          onClose={() => {
            setShowAddProduct(false);
            setTargetLineIdForNewProduct(null);
          }}
          units={UNITS}
          products={products}
          onSave={async (payload) => {
            try {
              const res = await axios.post(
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
              const created: TransactionProduct | undefined = res.data?.product;
              toast.success("Product created");
              if (created) {
                setProducts((prev) => [created, ...prev]);
                if (targetLineIdForNewProduct) {
                  pickProductForLine(targetLineIdForNewProduct, created);
                }
              }
              setShowAddProduct(false);
              setTargetLineIdForNewProduct(null);
            } catch (err: unknown) {
              const msg = axios.isAxiosError(err)
                ? (err.response?.data as { error?: string } | undefined)?.error
                : undefined;
              toast.error(msg || "Failed to add product");
            }
          }}
        />
      )}

      {showDocModal && email && lastVoucherNo && (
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
