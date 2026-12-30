import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Package, Search, X } from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import type { NavSection } from '../types';

export interface PaletteNavItem {
  id: NavSection;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  navItems: PaletteNavItem[];
  onNavigate: (id: NavSection) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  navItems,
  onNavigate,
}) => {
  const { products, invoices, settings, hasPermission } = useWarehouse();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const q = query.trim().toLowerCase();

  const matchedNav = useMemo(
    () =>
      navItems
        .filter((it) => !q || it.label.toLowerCase().includes(q) || it.id.toLowerCase().includes(q))
        .slice(0, q ? 12 : 8),
    [navItems, q]
  );

  const matchedProducts = useMemo(() => {
    if (!q || !hasPermission('inventory')) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [products, q, hasPermission]);

  const matchedInvoices = useMemo(() => {
    if (!q || !hasPermission('invoices')) return [];
    return invoices
      .filter(
        (inv) =>
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.customerName.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [invoices, q, hasPermission]);

  if (!open) return null;

  const go = (id: NavSection) => {
    onNavigate(id);
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-start justify-center bg-black/60 pt-16 sm:pt-24 px-4"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171321] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <Search className="h-4 w-4 text-accent shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && matchedNav[0]) go(matchedNav[0].id);
            }}
            placeholder="ابحث عن شاشة أو صنف أو رقم فاتورة... (Esc للإغلاق)"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {matchedNav.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[10px] font-bold text-slate-400">الشاشات والأقسام</p>
              <div className="space-y-0.5">
                {matchedNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => go(item.id)}
                      className="w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#231D32] text-right"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="h-4 w-4 text-accent shrink-0" />
                        <span className="font-medium truncate">{item.label}</span>
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">{item.group}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedProducts.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[10px] font-bold text-slate-400">الأصناف والمخزون</p>
              <div className="space-y-0.5">
                {matchedProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => go('inventory')}
                    className="w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-[#231D32] text-right"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Package className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span className="font-semibold truncate">{p.name}</span>
                      <span className="font-mono-num text-slate-400">{p.sku}</span>
                    </span>
                    <span className="font-mono-num shrink-0 text-slate-500">
                      متاح: {p.quantity} · {p.sellPrice} {settings.currency}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchedInvoices.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[10px] font-bold text-slate-400">الفواتير</p>
              <div className="space-y-0.5">
                {matchedInvoices.map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => go('invoices')}
                    className="w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-[#231D32] text-right"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileText className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                      <span className="font-mono-num font-bold">{inv.invoiceNumber}</span>
                      <span className="truncate text-slate-500">{inv.customerName}</span>
                    </span>
                    <span className="font-mono-num font-semibold text-accent shrink-0">
                      {inv.total} {settings.currency}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchedNav.length === 0 && matchedProducts.length === 0 && matchedInvoices.length === 0 && (
            <p className="py-8 text-center text-xs text-slate-500">لا توجد نتائج مطابقة لـ «{query}».</p>
          )}
        </div>
      </div>
    </div>
  );
};
