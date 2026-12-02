"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useUser } from "@clerk/nextjs";
import { motion } from "framer-motion";
import {
  FileText,
  Calendar,
  ShoppingBag,
  Archive,
  TrendingUp,
  DollarSign,
  BarChart3,
  Plus,
} from "lucide-react";
import ProfitLossWheel from "./ProfitLossWheel";
import FinancialEntryModal from "./FinancialEntryModal";
import { formatLocalDateYMD } from "@/src/utils/dates";
import type { ProfitLossSummary } from "@/src/utils/profitLoss";
import type { LucideIcon } from "lucide-react";

interface ProfitLossResponse {
  period: { from: string; to: string };
  summary: ProfitLossSummary;
}

export default function ProfitLossReport() {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const curr = new Date();
  const firstDay = formatLocalDateYMD(new Date(curr.getFullYear(), curr.getMonth(), 1));
  const lastDay = formatLocalDateYMD(new Date(curr.getFullYear(), curr.getMonth() + 1, 0));

  const [from, setFrom] = useState(firstDay);
  const [to, setTo] = useState(lastDay);
  const [data, setData] = useState<ProfitLossResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [financialModalType, setFinancialModalType] = useState<"Expense" | "TaxPayment" | "StockWriteOff" | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!email) return;
    setLoading(true);
    setError(null);
    try {
      const res = await axios.get("/api/profit-loss", {
        params: { email, from, to },
        signal,
      });
      setData(res.data);
    } catch (err) {
      if (axios.isCancel(err)) return;
      console.error("Failed to load P&L", err);
      setError("Failed to generate Profit & Loss statement.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [email, from, to]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center">
        <div className="relative w-12 h-12">
          <div className="absolute inset-0 border-4 border-indigo-100 rounded-full" />
          <div className="absolute inset-0 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
        <p className="mt-4 text-xs font-bold text-slate-400 uppercase tracking-widest">Generating Statement...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-4 text-center">
        <p className="text-sm font-medium text-rose-600">
          {error || "No Profit & Loss data available."}
        </p>
        <button
          onClick={() => load()}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold uppercase tracking-wider hover:bg-slate-800 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  const s = data.summary;

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-12 max-w-7xl mx-auto"
    >
      {/* HEADER & FILTERS */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8">
        <div className="flex-1 min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-100 text-indigo-700 text-[10px] sm:text-xs font-bold uppercase tracking-wider mb-2 sm:mb-3">
            <FileText className="w-3 h-3" />
            Financial Report
          </div>
          <div className="hidden sm:block">
            <h2 className="text-4xl font-bold text-slate-900 tracking-tight">
              Profit & <span className="text-indigo-600">Loss</span> Statement
            </h2>
            <p className="text-lg text-slate-500 mt-2 max-w-2xl">
              Detailed breakdown of revenue, costs, and expenses to determine the net profit for the selected period.
            </p>
          </div>
          {/* Mobile Title */}
          <h2 className="block sm:hidden text-2xl font-black text-slate-900 tracking-tight">
            Profit & <span className="text-indigo-600">Loss</span>
          </h2>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-2 bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-sm w-full sm:w-auto">
          <div className="flex items-center justify-between w-full sm:w-auto gap-4 sm:gap-0">
            <div className="flex flex-col px-2 sm:px-3">
              <span className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5 sm:mb-1">From</span>
              <div className="flex items-center gap-2">
                <Calendar className="w-3 h-3 sm:w-4 sm:h-4 text-indigo-500" />
                <input
                  type="date"
                  value={from}
                  onChange={e => setFrom(e.target.value)}
                  className="text-xs sm:text-sm font-bold text-slate-700 border-none bg-transparent p-0 focus:ring-0 cursor-pointer w-[80px] sm:w-auto"
                />
              </div>
            </div>
            <div className="w-px h-8 sm:h-10 bg-slate-100" />
            <div className="flex flex-col px-2 sm:px-3">
              <span className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5 sm:mb-1">To</span>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={to}
                  onChange={e => setTo(e.target.value)}
                  className="text-xs sm:text-sm font-bold text-slate-700 border-none bg-transparent p-0 focus:ring-0 cursor-pointer w-[80px] sm:w-auto"
                />
              </div>
            </div>
          </div>
          <button
            onClick={() => load()}
            className="w-full sm:w-auto ml-0 sm:ml-2 h-9 sm:h-10 px-4 sm:px-6 rounded-lg sm:rounded-xl bg-slate-900 text-white text-[10px] sm:text-xs font-bold uppercase tracking-widest hover:bg-slate-800 transition-colors shadow-sm"
          >
            Update
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-8 items-start">
        <div className="space-y-4 sm:space-y-8">
          {/* TRADING ACCOUNT */}
          <motion.section
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="rounded-2xl sm:rounded-[2rem] border border-slate-200 bg-white p-4 sm:p-8 shadow-sm group hover:border-indigo-100 transition-all"
          >
            <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-8">
              <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-indigo-50 text-indigo-600">
                <ShoppingBag className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">Trading Account</h3>
                <p className="text-[10px] sm:text-xs font-medium text-slate-400 uppercase tracking-widest">Gross Profit Calculation</p>
              </div>
            </div>

            <div className="space-y-1">
              <LedgerRow label="Opening Stock" value={s.openingStock} icon={Archive} />
              <LedgerRow label="Purchases" value={s.purchases} icon={ShoppingBag} />
              <LedgerRow label="Closing Stock" value={s.closingStock} icon={Archive} />
              <div className="py-2"><div className="h-px bg-slate-100" /></div>
              <LedgerRow label="Cost of Goods Sold (COGS)" value={s.cogs} bold icon={BarChart3} />
              <div className="py-2 sm:py-4"><div className="h-px bg-slate-200 border-dashed border-t" /></div>
              <LedgerRow label="Gross Profit" value={s.grossProfit} highlight="profit" icon={TrendingUp} />
              <LedgerRow label="Gross Margin" value={`${s.grossMarginPct}%`} subtle icon={TrendingUp} />
            </div>
          </motion.section>

          {/* PROFIT & LOSS */}
          <motion.section
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            className="rounded-2xl sm:rounded-[2rem] border border-slate-200 bg-white p-4 sm:p-8 shadow-sm group hover:border-emerald-100 transition-all"
          >
            <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-8">
              <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-emerald-50 text-emerald-600">
                <TrendingUp className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">Profit & Loss Account</h3>
                <p className="text-[10px] sm:text-xs font-medium text-slate-400 uppercase tracking-widest">Net Profit Calculation</p>
              </div>
            </div>

            <div className="space-y-1">
              <LedgerRow label="Operating Expenses" value={s.expenses} icon={DollarSign} onAdd={() => setFinancialModalType("Expense")} />
              <LedgerRow label="Taxes Paid" value={s.taxesPaid || 0} icon={DollarSign} onAdd={() => setFinancialModalType("TaxPayment")} />
              <LedgerRow label="Inventory Write-downs" value={s.inventoryWriteDowns} icon={Archive} onAdd={() => setFinancialModalType("StockWriteOff")} />
              <div className="py-2 sm:py-4"><div className="h-px bg-slate-200 border-dashed border-t" /></div>
              <div className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-emerald-50 border border-emerald-100">
                <LedgerRow label="Net Profit" value={s.netProfit} highlight="net" icon={TrendingUp} noBorder />
              </div>
            </div>
          </motion.section>
        </div>

        <div className="sticky top-8">
          <ProfitLossWheel summary={s} />
        </div>
      </div>

      <FinancialEntryModal
        isOpen={financialModalType !== null}
        onClose={() => setFinancialModalType(null)}
        type={financialModalType || "Expense"}
        onSuccess={load}
      />
    </motion.section>
  );
}

/* ---------------- UTIL ---------------- */

function LedgerRow({
  label,
  value,
  bold,
  subtle,
  highlight,
  icon: Icon,
  noBorder,
  onAdd
}: {
  label: string;
  value: number | string;
  bold?: boolean;
  subtle?: boolean;
  highlight?: "profit" | "net";
  icon?: LucideIcon;
  noBorder?: boolean;
  onAdd?: () => void;
}) {
  return (
    <div className={`group/row flex items-center justify-between py-2 sm:py-3 transition-all ${!noBorder ? "border-b border-transparent hover:border-slate-50" : ""}`}>
      <div className="flex items-center gap-2 sm:gap-3">
        {Icon && (
          <div className={`p-1.5 sm:p-2 rounded-lg ${highlight === 'net' ? 'bg-emerald-600 text-white' : 'bg-slate-50 text-slate-400 group-hover/row:bg-white group-hover/row:shadow-sm'
            } transition-all`}>
            <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
        )}
        <span
          className={`text-xs sm:text-sm ${bold || highlight
            ? "font-bold text-slate-900"
            : subtle
              ? "font-medium text-slate-400 uppercase tracking-widest text-[9px] sm:text-[10px]"
              : "font-medium text-slate-600"
            }`}
        >
          {label}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <span
          className={`${highlight === "profit"
            ? "font-bold text-indigo-600 text-sm sm:text-lg"
            : highlight === "net"
              ? "font-black text-emerald-700 text-lg sm:text-2xl"
              : "font-bold text-slate-900 text-xs sm:text-sm"
            }`}
        >
          {typeof value === "number"
            ? `₹${value.toLocaleString('en-IN')}`
            : value}
        </span>
        {onAdd && (
          <button
            onClick={onAdd}
            className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 transition-all opacity-0 group-hover/row:opacity-100 shadow-sm"
            title="Manage Entries"
          >
            <Plus className="w-3 h-3 sm:w-4 sm:h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
