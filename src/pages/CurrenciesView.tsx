import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Coins,
  FileSpreadsheet,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import {
  CURRENCY_NAMES_AR,
  SUPPORTED_FX_CODES,
  mapCurrencyToIso,
} from '../lib/einvoice';
import { exportFxRatesToExcel } from '../lib/exportExcel';

export const CurrenciesView: React.FC = () => {
  const { settings, isManager, pushToast } = useWarehouse();
  const { fxRates, upsertFxRate, deleteFxRate, refreshLiveFxRates } = useErp();

  const baseIso = mapCurrencyToIso(settings.currency);

  const [refreshing, setRefreshing] = useState(false);
  const [lastUtc, setLastUtc] = useState('');

  // Manual override form
  const [manualCode, setManualCode] = useState('USD');
  const [manualNameAr, setManualNameAr] = useState(CURRENCY_NAMES_AR.USD);
  const [manualRate, setManualRate] = useState('');

  // Converter state
  const [amount, setAmount] = useState('1000');
  const [fromCode, setFromCode] = useState('USD');
  const [toCode, setToCode] = useState(baseIso);

  const [search, setSearch] = useState('');

  const filteredRates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return fxRates;
    return fxRates.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.nameAr.toLowerCase().includes(q)
    );
  }, [fxRates, search]);

  const handleExportRates = () => {
    if (filteredRates.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد أسعار صرف مطابقة للتصدير.', 'warning');
      return;
    }
    exportFxRatesToExcel(
      filteredRates.map((r) => ({
        code: r.code,
        nameAr: r.nameAr,
        rateToBase: r.rateToBase,
        inverseRate: 1 / r.rateToBase,
        sourceLabel: r.source === 'live' ? 'مباشر' : 'يدوي',
      })),
      baseIso
    );
    pushToast('تم التصدير', 'تم تنزيل جدول أسعار الصرف بصيغة Excel.', 'success');
  };

  const rateMap = useMemo(() => {
    const m: Record<string, number> = { [baseIso]: 1 };
    for (const r of fxRates) {
      m[r.code] = r.rateToBase;
    }
    return m;
  }, [fxRates, baseIso]);

  const converterCodes = useMemo(() => {
    const set = new Set<string>([baseIso, ...fxRates.map((r) => r.code)]);
    return Array.from(set);
  }, [baseIso, fxRates]);

  const convertedValue = useMemo(() => {
    const num = Number(amount);
    if (!Number.isFinite(num)) return null;
    const fromRate = rateMap[fromCode];
    const toRate = rateMap[toCode];
    if (!fromRate || !toRate) return null;
    return (num * fromRate) / toRate;
  }, [amount, fromCode, toCode, rateMap]);

  const handleRefreshLive = async () => {
    setRefreshing(true);
    try {
      const res = await refreshLiveFxRates(baseIso);
      if (res.timeLastUpdateUtc) setLastUtc(res.timeLastUpdateUtc);
    } catch (err) {
      pushToast('فشل التحديث', err instanceof Error ? err.message : 'تعذر جلب أسعار الصرف الحية.', 'critical');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(manualRate);
    if (!Number.isFinite(num) || num <= 0) {
      pushToast('سعر غير صالح', 'أدخل سعر صرف أكبر من صفر.', 'warning');
      return;
    }
    try {
      await upsertFxRate({
        code: manualCode,
        nameAr: manualNameAr || CURRENCY_NAMES_AR[manualCode] || manualCode,
        rateToBase: num,
        source: 'manual',
      });
      setManualRate('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر الحفظ.', 'critical');
    }
  };

  const swapConverter = () => {
    setFromCode(toCode);
    setToCode(fromCode);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Coins className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-500">العملة الأساسية للنظام</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              {CURRENCY_NAMES_AR[baseIso] || baseIso} ({baseIso})
            </p>
            {lastUtc && (
              <p className="text-[11px] font-mono-num text-slate-400 mt-0.5">آخر تحديث حي: {lastUtc}</p>
            )}
          </div>
        </div>
        {isManager && (
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefreshLive}
            className="inline-flex items-center gap-2 rounded-lg bg-sidebar text-white px-4 py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'جارٍ التحديث...' : 'تحديث الأسعار الحية الآن'}
          </button>
        )}
      </div>

      {/* Live Converter */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">محول العملات الفوري</h2>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto_140px_1fr] gap-3 items-center">
          <input
            type="number"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          />
          <select
            value={fromCode}
            onChange={(e) => setFromCode(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          >
            {converterCodes.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={swapConverter}
            title="تبديل العملتين"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 mx-auto"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
          <select
            value={toCode}
            onChange={(e) => setToCode(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          >
            {converterCodes.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
            {convertedValue !== null
              ? `${convertedValue.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${toCode}`
              : 'اضغط تحديث الأسعار أولاً'}
          </div>
        </div>
      </div>

      {isManager && (
        <form
          onSubmit={handleSaveManual}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent" />
            إضافة أو تعديل سعر صرف يدوياً
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={manualCode}
              onChange={(e) => {
                setManualCode(e.target.value);
                setManualNameAr(CURRENCY_NAMES_AR[e.target.value] || e.target.value);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
            >
              {SUPPORTED_FX_CODES.filter((c) => c !== baseIso).map((c) => (
                <option key={c} value={c}>{c} — {CURRENCY_NAMES_AR[c]}</option>
              ))}
            </select>
            <input
              value={manualNameAr}
              onChange={(e) => setManualNameAr(e.target.value)}
              placeholder="اسم العملة بالعربية"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="any"
              min="0.0001"
              value={manualRate}
              onChange={(e) => setManualRate(e.target.value)}
              placeholder={`سعر 1 ${manualCode} مقابل ${baseIso} *`}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
            />
            <button
              type="submit"
              className="rounded-lg bg-sidebar text-white px-4 py-2 text-sm font-semibold hover:opacity-90"
            >
              حفظ السعر اليدوي
            </button>
          </div>
        </form>
      )}

      <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">جدول أسعار الصرف المحفوظة</h3>
            <span className="text-xs text-slate-500 font-mono-num">({filteredRates.length})</span>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث بالرمز أو العملة..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة
            </button>
            <button
              type="button"
              onClick={handleExportRates}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              تصدير Excel
            </button>
          </div>
        </div>
        {filteredRates.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            لا توجد أسعار صرف مطابقة.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">الرمز</th>
                  <th className="px-4 py-3 font-semibold">العملة</th>
                  <th className="px-4 py-3 font-semibold">سعر الصرف (1 عملة)</th>
                  <th className="px-4 py-3 font-semibold">المعكوس (1 {baseIso})</th>
                  <th className="px-4 py-3 font-semibold">المصدر</th>
                  {isManager && <th className="no-print px-4 py-3 font-semibold">إجراء</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRates.map((r) => (
                  <tr key={r.code} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono-num font-bold text-slate-900 dark:text-white">{r.code}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{r.nameAr}</td>
                    <td className="px-4 py-3 font-mono-num font-semibold text-slate-900 dark:text-white">
                      {r.rateToBase.toLocaleString('en-US', { maximumFractionDigits: 4 })} {baseIso}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-xs text-slate-500">
                      {(1 / r.rateToBase).toLocaleString('en-US', { maximumFractionDigits: 5 })} {r.code}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${
                          r.source === 'live'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300'
                        }`}
                      >
                        {r.source === 'live' ? 'مباشر' : 'يدوي'}
                      </span>
                    </td>
                    {isManager && (
                      <td className="no-print px-4 py-3">
                        <button
                          type="button"
                          onClick={() => deleteFxRate(r.code)}
                          title="حذف"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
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
