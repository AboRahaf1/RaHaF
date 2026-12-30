import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Download,
  Plus,
  Printer,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { exportExpensesToExcel } from '../lib/exportExcel';
import type { ExpenseCategory, PaymentMethod } from '../types';

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: 'إيجار',
  utilities: 'كهرباء ومياه وإنترنت',
  salaries: 'رواتب وأجور',
  shipping: 'شحن ونقل',
  marketing: 'تسويق وإعلانات',
  maintenance: 'صيانة',
  supplies: 'مستلزمات مكتبية',
  other: 'أخرى',
};

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'نقدي',
  card: 'بطاقة',
  transfer: 'تحويل بنكي',
  credit: 'آجل',
};

export const ExpensesView: React.FC = () => {
  const { settings, invoices, isManager, pushToast } = useWarehouse();
  const { expenses, branches, saveExpense, deleteExpense } = useErp();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('other');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [branchId, setBranchId] = useState('');
  const [dateKey, setDateKey] = useState(formatDateKey());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const [filterCat, setFilterCat] = useState<'all' | ExpenseCategory>('all');
  const [filterBranch, setFilterBranch] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const cur = settings.currency || 'ج.م';
  const monthPrefix = formatDateKey().slice(0, 7);

  const branchMap = useMemo(() => {
    const map = new Map<string, string>();
    branches.forEach((b) => map.set(b.id, b.name));
    return map;
  }, [branches]);

  const summary = useMemo(() => {
    const today = formatDateKey();
    const todayExp = expenses.filter((e) => e.dateKey === today).reduce((s, e) => s + e.amount, 0);
    const monthExp = expenses.filter((e) => e.dateKey.startsWith(monthPrefix)).reduce((s, e) => s + e.amount, 0);
    const monthGrossProfit = invoices
      .filter((i) => i.status === 'completed' && i.type === 'sale' && i.dateKey.startsWith(monthPrefix))
      .reduce((s, i) => s + i.profit, 0);
    return { todayExp, monthExp, monthNet: monthGrossProfit - monthExp };
  }, [expenses, invoices, monthPrefix]);

  const filtered = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return expenses.filter((e) => {
      if (filterCat !== 'all' && e.category !== filterCat) return false;
      if (filterBranch === 'main' && e.branchId) return false;
      if (filterBranch !== 'all' && filterBranch !== 'main' && e.branchId !== filterBranch) return false;
      if (dateFrom && e.dateKey < dateFrom) return false;
      if (dateTo && e.dateKey > dateTo) return false;
      if (needle) {
        const hay = `${e.title} ${e.reference} ${e.notes} ${CATEGORY_LABELS[e.category]}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [expenses, filterCat, filterBranch, dateFrom, dateTo, searchQuery]);

  const filteredTotal = useMemo(
    () => filtered.reduce((s, e) => s + e.amount, 0),
    [filtered]
  );

  const categoryBreakdown = useMemo(() => {
    const totals = new Map<ExpenseCategory, number>();
    filtered.forEach((e) => {
      totals.set(e.category, (totals.get(e.category) || 0) + e.amount);
    });
    return Array.from(totals.entries())
      .map(([cat, value]) => ({
        cat,
        label: CATEGORY_LABELS[cat],
        value: Number(value.toFixed(2)),
        pct: filteredTotal > 0 ? Math.round((value / filteredTotal) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [filtered, filteredTotal]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) {
      pushToast('بيانات ناقصة', 'أدخل بند المصروف ومبلغاً أكبر من صفر.', 'warning');
      return;
    }
    await saveExpense({ title, category, amount: num, paymentMethod, branchId, reference, dateKey, notes });
    setTitle('');
    setAmount('');
    setReference('');
    setNotes('');
  };

  const handleExport = () => {
    if (filtered.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد مصروفات مطابقة للتصدير.', 'warning');
      return;
    }
    exportExpensesToExcel(
      filtered.map((ex) => ({
        dateKey: ex.dateKey,
        title: ex.title,
        categoryLabel: CATEGORY_LABELS[ex.category],
        branchName: ex.branchId ? branchMap.get(ex.branchId) || 'فرع محذوف' : 'الرئيسي / عام',
        paymentLabel: PAYMENT_LABELS[ex.paymentMethod] || ex.paymentMethod,
        amount: ex.amount,
        reference: ex.reference || '',
        notes: ex.notes || '',
      })),
      cur
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">مصروفات اليوم</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">{summary.todayExp.toLocaleString('en-US')} {cur}</p>
          </div>
          <Banknote className="h-8 w-8 text-amber-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">مصروفات الشهر ({monthPrefix})</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-red-600 dark:text-red-400">{summary.monthExp.toLocaleString('en-US')} {cur}</p>
          </div>
          <TrendingDown className="h-8 w-8 text-red-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">صافي الربح بعد المصروفات</p>
            <p className={`mt-1 text-2xl font-bold font-mono-num ${summary.monthNet >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600'}`}>
              {summary.monthNet.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
            </p>
          </div>
          <TrendingUp className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>
      </div>

      {isManager && (
        <form onSubmit={handleAdd} className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent" />
            تسجيل مصروف تشغيلي جديد
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="بيان المصروف (مثال: إيجار المحل) *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`المبلغ (${cur}) *`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input type="date" value={dateKey} onChange={(e) => setDateKey(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
              <option value="cash">نقدي</option>
              <option value="transfer">تحويل بنكي</option>
              <option value="card">بطاقة</option>
            </select>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
              <option value="">الفرع الرئيسي / عام</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="رقم الفاتورة / الإيصال" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold hover:opacity-90">حفظ المصروف</button>
        </form>
      )}

      {categoryBreakdown.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">توزيع المصروفات حسب التصنيف</h2>
            <span className="text-xs font-mono-num font-bold text-red-600 dark:text-red-400">
              الإجمالي: {filteredTotal.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {categoryBreakdown.map((item) => (
              <div key={item.cat} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">{item.label}</span>
                  <span className="font-mono-num text-slate-500">
                    {item.value.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur} ({item.pct}%)
                  </span>
                </div>
                <progress
                  value={item.pct}
                  max={100}
                  className="w-full h-2 rounded-full overflow-hidden accent-rose-500 bg-slate-100 dark:bg-slate-800"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">سجل المصروفات ({filtered.length})</h2>
          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالبيان أو المرجع..."
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs w-44"
              />
            </div>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="من تاريخ"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="إلى تاريخ"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num"
            />
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value as 'all' | ExpenseCategory)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
            >
              <option value="all">كل التصنيفات</option>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select
              value={filterBranch}
              onChange={(e) => setFilterBranch(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
            >
              <option value="all">كل الفروع</option>
              <option value="main">الرئيسي / عام</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              تصدير Excel
            </button>
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">لا توجد مصروفات مطابقة للفلاتر الحالية.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">التاريخ</th>
                  <th className="px-4 py-3">البيان</th>
                  <th className="px-4 py-3">التصنيف</th>
                  <th className="px-4 py-3">الفرع</th>
                  <th className="px-4 py-3">الدفع</th>
                  <th className="px-4 py-3">المبلغ</th>
                  <th className="px-4 py-3">ملاحظات</th>
                  {isManager && <th className="no-print px-4 py-3 text-left">حذف</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-4 py-3 font-mono-num text-xs">{ex.dateKey}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{ex.title}</td>
                    <td className="px-4 py-3 text-xs">{CATEGORY_LABELS[ex.category]}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {ex.branchId ? branchMap.get(ex.branchId) || 'فرع' : 'الرئيسي / عام'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{PAYMENT_LABELS[ex.paymentMethod] || ex.paymentMethod}</td>
                    <td className="px-4 py-3 font-mono-num font-bold text-red-600 dark:text-red-400">{ex.amount.toLocaleString('en-US')} {cur}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{ex.notes || ex.reference || '—'}</td>
                    {isManager && (
                      <td className="no-print px-4 py-3 text-left">
                        <button type="button" onClick={() => deleteExpense(ex.id)} className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 dark:bg-[#13101C] text-xs font-bold">
                <tr>
                  <td colSpan={5} className="px-4 py-3">إجمالي المصروفات الظاهرة</td>
                  <td className="px-4 py-3 font-mono-num text-red-600 dark:text-red-400">
                    {filteredTotal.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
                  </td>
                  <td colSpan={isManager ? 2 : 1}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

