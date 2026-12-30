import React, { useMemo, useState } from 'react';
import { Building2, Calculator, FileSpreadsheet, Plus, Printer, Search, Trash2, TrendingDown } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { exportFixedAssetsToExcel } from '../lib/exportExcel';
import type { FixedAssetCategory, FixedAssetRecord, FixedAssetStatus } from '../types';

const CAT_LABELS: Record<FixedAssetCategory, string> = {
  equipment: 'آلات ومعدات',
  vehicles: 'سيارات ووسائل نقل',
  it: 'أجهزة كمبيوتر وتقنية',
  furniture: 'أثاث وتجهيزات',
  building: 'مبانٍ وعقارات',
  other: 'أصول أخرى',
};

const STATUS_LABELS: Record<FixedAssetStatus, string> = {
  active: 'بالخدمة',
  maintenance: 'تحت الصيانة',
  disposed: 'مستبعد / مباع',
};

export const AssetsView: React.FC = () => {
  const { settings, isManager, pushToast } = useWarehouse();
  const { fixedAssets, branches, saveFixedAsset, postAssetDepreciation, deleteFixedAsset } = useErp();

  const cur = settings.currency || 'ج.م';

  const [assetCode, setAssetCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<FixedAssetCategory>('equipment');
  const [branchId, setBranchId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(formatDateKey());
  const [cost, setCost] = useState('');
  const [salvageValue, setSalvageValue] = useState('0');
  const [usefulLifeYears, setUsefulLifeYears] = useState('5');
  const [notes, setNotes] = useState('');
  const [busyId, setBusyId] = useState('');

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | FixedAssetCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FixedAssetStatus>('all');

  const branchMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const b of branches) m[b.id] = b.name;
    return m;
  }, [branches]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fixedAssets.filter((a) => {
      if (catFilter !== 'all' && a.category !== catFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.assetCode.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        (a.notes || '').toLowerCase().includes(q)
      );
    });
  }, [fixedAssets, search, catFilter, statusFilter]);

  const summary = useMemo(() => {
    const totalCost = fixedAssets.reduce((s, a) => s + a.cost, 0);
    const totalAcc = fixedAssets.reduce((s, a) => s + a.accumulatedDepreciation, 0);
    const netBook = Math.max(0, totalCost - totalAcc);
    return { totalCost, totalAcc, netBook };
  }, [fixedAssets]);

  const filteredTotals = useMemo(() => {
    let costSum = 0;
    let monthlySum = 0;
    let accSum = 0;
    let nbvSum = 0;
    for (const a of filteredAssets) {
      costSum += a.cost;
      monthlySum += Math.max(0, a.cost - a.salvageValue) / (a.usefulLifeYears * 12);
      accSum += a.accumulatedDepreciation;
      nbvSum += Math.max(0, a.cost - a.accumulatedDepreciation);
    }
    return { costSum, monthlySum, accSum, nbvSum };
  }, [filteredAssets]);

  const handleExportAssets = () => {
    if (filteredAssets.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد أصول ثابتة مطابقة للتصدير.', 'warning');
      return;
    }
    exportFixedAssetsToExcel(
      filteredAssets.map((a) => {
        const monthly = Math.max(0, a.cost - a.salvageValue) / (a.usefulLifeYears * 12);
        return {
          assetCode: a.assetCode,
          name: a.name,
          categoryLabel: CAT_LABELS[a.category],
          branchName: a.branchId ? branchMap[a.branchId] || '—' : 'الفرع الرئيسي / عام',
          purchaseDate: a.purchaseDate,
          cost: a.cost,
          salvageValue: a.salvageValue,
          usefulLifeYears: a.usefulLifeYears,
          monthlyDep: monthly,
          accumulatedDepreciation: a.accumulatedDepreciation,
          netBookValue: Math.max(0, a.cost - a.accumulatedDepreciation),
          statusLabel: STATUS_LABELS[a.status],
        };
      }),
      cur
    );
    pushToast('تم التصدير', 'تم تنزيل سجل الأصول الثابتة بصيغة Excel.', 'success');
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const costNum = Number(cost);
    const lifeNum = Number(usefulLifeYears);
    if (!name.trim() || !Number.isFinite(costNum) || costNum <= 0 || !Number.isFinite(lifeNum) || lifeNum <= 0) {
      pushToast('بيانات ناقصة', 'أدخل اسم الأصل وتكلفة الشراء والعمر الإنتاجي.', 'warning');
      return;
    }
    try {
      await saveFixedAsset({
        assetCode,
        name,
        category,
        branchId,
        purchaseDate,
        cost: costNum,
        salvageValue: Number(salvageValue) || 0,
        usefulLifeYears: lifeNum,
        accumulatedDepreciation: 0,
        status: 'active',
        notes,
      });
      setAssetCode('');
      setName('');
      setCost('');
      setSalvageValue('0');
      setUsefulLifeYears('5');
      setNotes('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر حفظ الأصل.', 'critical');
    }
  };

  const handlePostMonthly = async (asset: FixedAssetRecord) => {
    const monthly = Math.max(0, asset.cost - asset.salvageValue) / (asset.usefulLifeYears * 12);
    if (monthly <= 0) return;
    setBusyId(asset.id);
    try {
      await postAssetDepreciation(asset, Number(monthly.toFixed(2)));
    } catch (err) {
      pushToast('تنبيه', err instanceof Error ? err.message : 'تعذر ترحيل الإهلاك.', 'warning');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">إجمالي تكلفة الأصول</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {summary.totalCost.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
            </p>
          </div>
          <Building2 className="h-8 w-8 text-indigo-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">مجمع الإهلاك المتراكم</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-red-600 dark:text-red-400">
              {summary.totalAcc.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
            </p>
          </div>
          <TrendingDown className="h-8 w-8 text-red-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">صافي القيمة الدفترية الحالية</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
              {summary.netBook.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
            </p>
          </div>
          <Calculator className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>
      </div>

      {isManager && (
        <form
          onSubmit={handleAdd}
          className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent" />
            إضافة أصل ثابت جديد (يحسب الإهلاك بالقسط الثابت تلقائياً)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input value={assetCode} onChange={(e) => setAssetCode(e.target.value)} placeholder="كود الأصل (مثال: FA-101)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم الأصل (مثال: سيارة توصيل) *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <select value={category} onChange={(e) => setCategory(e.target.value as FixedAssetCategory)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
              {Object.entries(CAT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
              <option value="">الفرع الرئيسي / عام</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input type="number" step="0.01" min="0.01" value={cost} onChange={(e) => setCost(e.target.value)} placeholder={`تكلفة الشراء (${cur}) *`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input type="number" step="0.01" min="0" value={salvageValue} onChange={(e) => setSalvageValue(e.target.value)} placeholder={`قيمة الخردة (${cur})`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input type="number" step="0.5" min="0.5" value={usefulLifeYears} onChange={(e) => setUsefulLifeYears(e.target.value)} placeholder="العمر الإنتاجي (سنوات) *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات / رقم تسلسلي" className="sm:col-span-2 lg:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold hover:opacity-90">
            حفظ الأصل الثابت
          </button>
        </form>
      )}

      <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">سجل الأصول الثابتة</h3>
            <span className="text-xs text-slate-500 font-mono-num">({filteredAssets.length})</span>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث بالكود أو الاسم..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'all' | FixedAssetCategory)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
            >
              <option value="all">كل الفئات</option>
              {Object.entries(CAT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | FixedAssetStatus)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
            >
              <option value="all">كل الحالات</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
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
              onClick={handleExportAssets}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              تصدير Excel
            </button>
          </div>
        </div>
        {filteredAssets.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">لا توجد أصول ثابتة مطابقة.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">الكود</th>
                  <th className="px-4 py-3 font-semibold">الأصل</th>
                  <th className="px-4 py-3 font-semibold">التكلفة</th>
                  <th className="px-4 py-3 font-semibold">الإهلاك الشهري</th>
                  <th className="px-4 py-3 font-semibold">المتراكم</th>
                  <th className="px-4 py-3 font-semibold">صافي الدفترية</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  {isManager && <th className="no-print px-4 py-3 font-semibold">إجراء</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAssets.map((a) => {
                  const monthly = Math.max(0, a.cost - a.salvageValue) / (a.usefulLifeYears * 12);
                  const nbv = Math.max(0, a.cost - a.accumulatedDepreciation);
                  const fullyDep = a.cost - a.salvageValue <= a.accumulatedDepreciation + 0.01;
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono-num font-bold text-slate-900 dark:text-white">{a.assetCode}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">{a.name}</p>
                        <p className="text-[11px] text-slate-500">{CAT_LABELS[a.category]} · {a.usefulLifeYears} سنوات</p>
                      </td>
                      <td className="px-4 py-3 font-mono-num">{a.cost.toLocaleString('en-US')} {cur}</td>
                      <td className="px-4 py-3 font-mono-num text-amber-600 dark:text-amber-400">
                        {monthly.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-red-600 dark:text-red-400">
                        {a.accumulatedDepreciation.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
                      </td>
                      <td className="px-4 py-3 font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                        {nbv.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
                      </td>
                      <td className="px-4 py-3 text-xs">{STATUS_LABELS[a.status]}</td>
                      {isManager && (
                        <td className="no-print px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === a.id || fullyDep}
                              onClick={() => handlePostMonthly(a)}
                              className="rounded-lg bg-indigo-600 text-white px-2.5 py-1 text-xs font-semibold hover:bg-indigo-700 disabled:opacity-40 whitespace-nowrap"
                            >
                              {fullyDep ? 'مُهلك' : busyId === a.id ? 'جارٍ...' : 'ترحيل قسط شهري'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteFixedAsset(a.id)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-50 dark:bg-[#13101C] text-xs font-bold border-t border-slate-200 dark:border-slate-800">
                <tr>
                  <td colSpan={2} className="px-4 py-3">الإجمالي ({filteredAssets.length} أصل)</td>
                  <td className="px-4 py-3 font-mono-num">{filteredTotals.costSum.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                  <td className="px-4 py-3 font-mono-num text-amber-600 dark:text-amber-400">{filteredTotals.monthlySum.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                  <td className="px-4 py-3 font-mono-num text-red-600 dark:text-red-400">{filteredTotals.accSum.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                  <td className="px-4 py-3 font-mono-num text-emerald-600 dark:text-emerald-400">{filteredTotals.nbvSum.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                  <td colSpan={isManager ? 2 : 1} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
