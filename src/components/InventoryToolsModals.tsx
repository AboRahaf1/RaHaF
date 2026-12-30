import React, { useMemo, useState } from 'react';
import { Download, Percent, Printer, ShoppingBag, X } from 'lucide-react';
import type { Product } from '../types';
import { exportReorderListToExcel } from '../lib/exportExcel';

interface BulkPriceModalProps {
  open: boolean;
  products: Product[];
  categories: string[];
  currency: string;
  onClose: () => void;
  onApply: (updated: Array<{ product: Product; buyPrice: number; sellPrice: number }>) => Promise<void>;
}

export const BulkPriceUpdateModal: React.FC<BulkPriceModalProps> = ({
  open,
  products,
  categories,
  currency,
  onClose,
  onApply,
}) => {
  const [category, setCategory] = useState('الكل');
  const [target, setTarget] = useState<'sell' | 'buy' | 'both'>('sell');
  const [mode, setMode] = useState<'percent' | 'fixed'>('percent');
  const [delta, setDelta] = useState('10');
  const [saving, setSaving] = useState(false);

  const numericDelta = Number(delta);

  const preview = useMemo(() => {
    const valid = Number.isFinite(numericDelta) && numericDelta !== 0;
    const pool = products.filter((p) => category === 'الكل' || p.category === category);
    return pool.map((p) => {
      const calc = (oldVal: number) => {
        if (!valid) return oldVal;
        const next = mode === 'percent' ? oldVal * (1 + numericDelta / 100) : oldVal + numericDelta;
        return Math.max(0, Number(next.toFixed(2)));
      };
      return {
        product: p,
        buyPrice: target === 'buy' || target === 'both' ? calc(p.buyPrice) : p.buyPrice,
        sellPrice: target === 'sell' || target === 'both' ? calc(p.sellPrice) : p.sellPrice,
      };
    });
  }, [products, category, target, mode, numericDelta]);

  if (!open) return null;

  const handleConfirm = async () => {
    if (!Number.isFinite(numericDelta) || numericDelta === 0 || preview.length === 0) return;
    setSaving(true);
    try {
      await onApply(preview);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto" dir="rtl">
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Percent className="h-4 w-4 text-accent" />
            تحديث الأسعار الجماعي ({preview.length} صنف)
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-slate-500 mb-1">التصنيف</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-2">
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-slate-500 mb-1">السعر المستهدف</label>
            <select value={target} onChange={(e) => setTarget(e.target.value as 'sell' | 'buy' | 'both')} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-2">
              <option value="sell">سعر البيع فقط</option>
              <option value="buy">سعر الشراء فقط</option>
              <option value="both">الشراء والبيع معاً</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-500 mb-1">نوع التعديل</label>
            <select value={mode} onChange={(e) => setMode(e.target.value as 'percent' | 'fixed')} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-2">
              <option value="percent">نسبة مئوية (%)</option>
              <option value="fixed">مبلغ ثابت ({currency})</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-500 mb-1">القيمة (+ زيادة / − خصم)</label>
            <input
              type="number"
              step="0.01"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-2 font-mono-num"
            />
          </div>
        </div>

        <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs text-right">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#120F1B] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 px-3">الصنف</th>
                <th className="py-2 px-3 text-left">الشراء (قبل ← بعد)</th>
                <th className="py-2 px-3 text-left">البيع (قبل ← بعد)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {preview.slice(0, 40).map((row) => (
                <tr key={row.product.id}>
                  <td className="py-2 px-3 font-medium truncate max-w-[200px]">{row.product.name}</td>
                  <td className="py-2 px-3 text-left font-mono-num">
                    {row.product.buyPrice} ← <span className={row.buyPrice !== row.product.buyPrice ? 'font-bold text-accent' : ''}>{row.buyPrice}</span>
                  </td>
                  <td className="py-2 px-3 text-left font-mono-num">
                    {row.product.sellPrice} ← <span className={row.sellPrice !== row.product.sellPrice ? 'font-bold text-emerald-600' : ''}>{row.sellPrice}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {preview.length > 40 && (
          <p className="text-[11px] text-slate-500">يتم عرض أول 40 صنف للمعاينة، وسيتم تطبيق التعديل على جميع الأصناف المطابقة ({preview.length}).</p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs">إلغاء</button>
          <button
            type="button"
            disabled={saving || preview.length === 0 || !Number.isFinite(numericDelta) || numericDelta === 0}
            onClick={handleConfirm}
            className="rounded-lg bg-accent px-5 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {saving ? 'جارٍ التحديث...' : `تطبيق على ${preview.length} صنف`}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ReorderModalProps {
  open: boolean;
  products: Product[];
  businessName: string;
  currency: string;
  onClose: () => void;
}

export const ReorderListModal: React.FC<ReorderModalProps> = ({
  open,
  products,
  businessName,
  currency,
  onClose,
}) => {
  const items = useMemo(
    () =>
      products
        .filter((p) => p.quantity <= p.minStock)
        .map((p) => {
          const suggestedQty = Math.max(p.minStock * 2 - p.quantity, 1);
          return {
            id: p.id,
            name: p.name,
            sku: p.sku,
            category: p.category,
            supplier: p.supplier,
            quantity: p.quantity,
            minStock: p.minStock,
            suggestedQty,
            buyPrice: p.buyPrice,
            estimatedCost: Number((suggestedQty * p.buyPrice).toFixed(2)),
          };
        })
        .sort((a, b) => a.quantity - b.quantity),
    [products]
  );

  const totalCost = useMemo(() => items.reduce((s, it) => s + it.estimatedCost, 0), [items]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto" dir="rtl">
      <div className="w-full max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500">{businessName}</p>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-amber-600" />
              تقرير وأمر إعادة التوريد الذكي ({items.length} صنف ناقص)
            </h3>
          </div>
          <div className="no-print flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportReorderListToExcel(items, currency)}
              disabled={items.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              تصدير Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={items.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة القائمة
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg px-3.5 py-2.5">
          <span>يتم اقتراح طلب ضعف الحد الأدنى مخصوماً منه الرصيد المتبقي تلقائياً.</span>
          <span className="font-mono-num font-bold text-amber-700 dark:text-amber-300">
            إجمالي التكلفة التقديرية: {totalCost.toLocaleString('en-US', { maximumFractionDigits: 2 })} {currency}
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs text-right">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#120F1B] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3">الصنف</th>
                <th className="py-2.5 px-3">المورد</th>
                <th className="py-2.5 px-3 text-center">المتوفر / الحد</th>
                <th className="py-2.5 px-3 text-center">الكمية المقترحة</th>
                <th className="py-2.5 px-3 text-left">التكلفة التقديرية</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-emerald-600 font-semibold">
                    ممتاز! جميع الأصناف أعلى من حد التنبيه الأدنى حالياً.
                  </td>
                </tr>
              ) : (
                items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold">{it.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono-num">{it.sku}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{it.supplier || '—'}</td>
                    <td className="py-2.5 px-3 text-center font-mono-num">
                      <span className={it.quantity <= 0 ? 'text-red-600 font-bold' : 'text-amber-600 font-bold'}>{it.quantity}</span> / {it.minStock}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono-num font-bold text-accent">{it.suggestedQty}</td>
                    <td className="py-2.5 px-3 text-left font-mono-num font-bold">
                      {it.estimatedCost.toLocaleString('en-US', { maximumFractionDigits: 2 })} {currency}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
