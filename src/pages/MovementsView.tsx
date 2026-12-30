import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Download, Printer, Search } from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { exportMovementsToExcel } from '../lib/exportExcel';

export const MovementsView: React.FC = () => {
  const { movements, settings } = useWarehouse();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (fromDate && m.dateKey < fromDate) return false;
      if (toDate && m.dateKey > toDate) return false;
      if (!q) return true;
      return (
        m.productName.toLowerCase().includes(q) ||
        m.barcode.toLowerCase().includes(q) ||
        m.note.toLowerCase().includes(q) ||
        m.createdByName.toLowerCase().includes(q)
      );
    });
  }, [movements, search, typeFilter, fromDate, toDate]);

  const stats = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const m of filtered) {
      if (m.type === 'sale' || m.type === 'adjustment_out') {
        totalOut += m.quantity;
      } else {
        totalIn += m.quantity;
      }
    }
    return { totalIn, totalOut, net: totalIn - totalOut };
  }, [filtered]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">سجل حركات المخزون</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            سجل تدقيق غير قابل للتعديل لكل عمليات البيع، الشراء، الإضافة، والصرف
          </p>
        </div>
        <div className="no-print flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32]"
          >
            <Printer className="h-4 w-4" />
            طباعة
          </button>
          <button
            onClick={() => exportMovementsToExcel(filtered, settings.currency)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32]"
          >
            <Download className="h-4 w-4" />
            تصدير Excel
          </button>
        </div>
      </div>

      <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">إجمالي الوارد (شراء + إضافة)</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-600">+{stats.totalIn.toLocaleString('en-US')}</p>
          </div>
          <ArrowDownLeft className="h-7 w-7 text-emerald-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">إجمالي المنصرف (بيع + خصم)</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-red-600">-{stats.totalOut.toLocaleString('en-US')}</p>
          </div>
          <ArrowUpRight className="h-7 w-7 text-red-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">صافي الحركة ({filtered.length} سجل)</p>
            <p className={`mt-1 text-2xl font-bold font-mono-num ${stats.net >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              {stats.net >= 0 ? '+' : ''}{stats.net.toLocaleString('en-US')}
            </p>
          </div>
        </div>
      </div>

      <div className="no-print flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-3.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم الصنف، الباركود، الموظف، أو الملاحظة..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] pr-9 pl-3 py-2 text-sm"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-xs"
        >
          <option value="all">جميع الحركات</option>
          <option value="sale">بيع / صرف</option>
          <option value="purchase">شراء / توريد</option>
          <option value="adjustment_in">تسوية إضافة</option>
          <option value="adjustment_out">تسوية خصم</option>
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-2 text-xs font-mono-num"
        />
        <span className="text-xs text-slate-400">إلى</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-2 text-xs font-mono-num"
        />
        {(fromDate || toDate || typeFilter !== 'all' || search) && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setTypeFilter('all');
              setFromDate('');
              setToDate('');
            }}
            className="text-xs font-semibold text-accent hover:underline"
          >
            مسح
          </button>
        )}
      </div>

      <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50/70 dark:bg-[#120F1B]">
              <th className="py-3 px-4 text-right font-semibold">التاريخ</th>
              <th className="py-3 px-3 text-right font-semibold">الصنف</th>
              <th className="py-3 px-3 text-right font-semibold">العملية</th>
              <th className="py-3 px-3 text-center font-semibold">الكمية</th>
              <th className="py-3 px-3 text-center font-semibold">قبل ← بعد</th>
              <th className="py-3 px-3 text-right font-semibold">بواسطة</th>
              <th className="py-3 px-4 text-right font-semibold">ملاحظة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                  لا توجد حركات مطابقة.
                </td>
              </tr>
            ) : (
              filtered.map((m) => {
                const isOut = m.type === 'sale' || m.type === 'adjustment_out';
                return (
                  <tr key={m.id} className="hover:bg-slate-50/60 dark:hover:bg-[#1F192C]/60">
                    <td className="py-3 px-4 font-mono-num text-xs text-slate-500">{m.dateKey}</td>
                    <td className="py-3 px-3 text-xs font-medium text-slate-900 dark:text-white">
                      {m.productName}
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <span className={isOut ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}>
                        {m.type === 'sale'
                          ? 'بيع'
                          : m.type === 'purchase'
                          ? 'شراء'
                          : m.type === 'adjustment_in'
                          ? 'إضافة'
                          : 'صرف'}
                      </span>
                    </td>
                    <td className={`py-3 px-3 text-center font-mono-num text-xs font-bold ${isOut ? 'text-red-600' : 'text-emerald-600'}`}>
                      {isOut ? '-' : '+'}{m.quantity}
                    </td>
                    <td className="py-3 px-3 text-center font-mono-num text-xs text-slate-600 dark:text-slate-300">
                      {m.previousQty} ← {m.newQty}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">{m.createdByName}</td>
                    <td className="py-3 px-4 text-xs text-slate-500 max-w-[200px] truncate">{m.note}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
