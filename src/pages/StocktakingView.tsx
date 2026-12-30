import React, { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Download, Printer, Search, Trash2 } from 'lucide-react';
import { useErpPlus } from '../context/ErpPlusContext';
import { useWarehouse } from '../context/WarehouseContext';
import { exportStocktakeToExcel } from '../lib/exportExcel';
import type { StocktakeItem } from '../types';

export const StocktakingView: React.FC = () => {
  const { products, settings, isManager, pushToast } = useWarehouse();
  const { stocktakes, commitStocktake, deleteStocktake } = useErpPlus();
  const cur = settings.currency || 'ج.م';

  const [countedMap, setCountedMap] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyDiffs, setOnlyDiffs] = useState(false);

  const displayedProducts = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return products.slice(0, 200).filter((p) => {
      if (needle) {
        const hay = `${p.name} ${p.sku} ${p.barcode}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      if (onlyDiffs) {
        const raw = countedMap[p.id];
        if (raw === undefined || raw === '') return false;
        const diff = Number(((Number(raw) || 0) - p.quantity).toFixed(3));
        if (diff === 0) return false;
      }
      return true;
    });
  }, [products, searchQuery, onlyDiffs, countedMap]);

  const previewItems = useMemo<StocktakeItem[]>(() => {
    return products
      .filter((p) => countedMap[p.id] !== undefined && countedMap[p.id] !== '')
      .map((p) => {
        const counted = Math.max(0, Number(countedMap[p.id]) || 0);
        const diffQty = Number((counted - p.quantity).toFixed(3));
        return {
          productId: p.id,
          productName: p.name,
          bookQty: p.quantity,
          countedQty: counted,
          diffQty,
          unitCost: p.buyPrice,
          diffValue: Number((diffQty * p.buyPrice).toFixed(2)),
        };
      });
  }, [products, countedMap]);

  const totalDiffValue = useMemo(
    () => previewItems.reduce((s, i) => s + i.diffValue, 0),
    [previewItems]
  );

  const handleLoadAll = () => {
    const next: Record<string, string> = {};
    products.slice(0, 200).forEach((p) => {
      next[p.id] = String(p.quantity);
    });
    setCountedMap(next);
  };

  const handleCommit = async () => {
    if (previewItems.length === 0) {
      pushToast('أدخل الكميات الفعلية', 'أدخل الكمية المجرودة لصنف واحد على الأقل.', 'warning');
      return;
    }
    setBusy(true);
    try {
      await commitStocktake(previewItems, notes);
      setCountedMap({});
      setNotes('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر اعتماد الجرد.', 'critical');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {isManager && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <ClipboardCheck className="h-4 w-4 text-accent" />
              جلسة جرد مخزني فعلي (مطابقة الرصيد الدفتري بالفعلي)
            </h2>
            <div className="no-print flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث باسم أو باركود..."
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs w-44"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyDiffs}
                  onChange={(e) => setOnlyDiffs(e.target.checked)}
                  className="rounded"
                />
                الفروقات فقط
              </label>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                طباعة ورقة الجرد
              </button>
              <button type="button" onClick={handleLoadAll} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">
                تعبئة الأرصدة الحالية
              </button>
            </div>
          </div>

          <div className="max-h-[340px] overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] sticky top-0 text-slate-500">
                <tr>
                  <th className="px-3 py-2">الصنف</th>
                  <th className="px-3 py-2">الدفتري</th>
                  <th className="px-3 py-2">الجرد الفعلي</th>
                  <th className="px-3 py-2">الفرق</th>
                  <th className="px-3 py-2">قيمة الفرق</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {displayedProducts.map((p) => {
                  const raw = countedMap[p.id];
                  const hasVal = raw !== undefined && raw !== '';
                  const diff = hasVal ? Number(((Number(raw) || 0) - p.quantity).toFixed(3)) : 0;
                  return (
                    <tr key={p.id}>
                      <td className="px-3 py-2 font-medium">{p.name}</td>
                      <td className="px-3 py-2 font-mono-num">{p.quantity}</td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={raw ?? ''}
                          onChange={(e) => setCountedMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          placeholder="—"
                          className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2 py-1 font-mono-num"
                        />
                      </td>
                      <td className={`px-3 py-2 font-mono-num font-bold ${!hasVal || diff === 0 ? 'text-slate-400' : diff > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {hasVal ? `${diff > 0 ? '+' : ''}${diff}` : '—'}
                      </td>
                      <td className="px-3 py-2 font-mono-num">
                        {hasVal ? `${(diff * p.buyPrice).toFixed(2)} ${cur}` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-xs font-bold">
              الأصناف المجرودة: <span className="font-mono-num">{previewItems.length}</span> · صافي قيمة الفروقات:{' '}
              <span className={`font-mono-num ${totalDiffValue >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {totalDiffValue.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-1 sm:flex-initial">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات الجرد" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs" />
              <button
                type="button"
                disabled={busy || previewItems.length === 0}
                onClick={handleCommit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-700 disabled:opacity-40 whitespace-nowrap"
              >
                <CheckCircle2 className="h-4 w-4" />
                {busy ? 'جارٍ الاعتماد...' : 'اعتماد الجرد وتسوية المخزون'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">سجل جلسات الجرد المعتمدة</h3>
          <span className="text-xs text-slate-500 font-mono-num">{stocktakes.length} جلسة</span>
        </div>
        {stocktakes.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">لا توجد جلسات جرد مسجلة بعد.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">رقم الجلسة</th>
                  <th className="px-4 py-3">التاريخ</th>
                  <th className="px-4 py-3">عدد الأصناف</th>
                  <th className="px-4 py-3">صافي فرق التكلفة</th>
                  <th className="px-4 py-3">بواسطة</th>
                  <th className="no-print px-4 py-3 text-left">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {stocktakes.map((st) => (
                  <tr key={st.id}>
                    <td className="px-4 py-3 font-mono-num font-bold text-accent">{st.sessionNumber}</td>
                    <td className="px-4 py-3 font-mono-num text-xs">{st.dateKey}</td>
                    <td className="px-4 py-3 font-mono-num">{st.itemsCount}</td>
                    <td className={`px-4 py-3 font-mono-num font-bold ${st.totalDiffValue >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {st.totalDiffValue.toLocaleString('en-US')} {cur}
                    </td>
                    <td className="px-4 py-3 text-xs">{st.createdByName}</td>
                    <td className="no-print px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => exportStocktakeToExcel(st.sessionNumber, st.items, cur)}
                          title="تصدير تفاصيل الجلسة إلى Excel"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Excel
                        </button>
                        {isManager && (
                          <button type="button" onClick={() => deleteStocktake(st.id)} className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-500">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

