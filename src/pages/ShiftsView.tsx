import React, { useMemo, useState } from 'react';
import { Clock, Download, Lock, Play, Printer, Trash2 } from 'lucide-react';
import { useErpPlus } from '../context/ErpPlusContext';
import { useWarehouse } from '../context/WarehouseContext';
import { exportShiftsToExcel } from '../lib/exportExcel';
import { ShiftZReportModal } from '../components/ShiftZReportModal';
import type { CashShiftRecord } from '../types';

export const ShiftsView: React.FC = () => {
  const { settings, invoices, isManager, pushToast } = useWarehouse();
  const { shifts, openShift, closeShift, deleteShift } = useErpPlus();
  const cur = settings.currency || 'ج.م';

  const activeShift = shifts.find((s) => s.status === 'open') || null;
  const [openingCash, setOpeningCash] = useState('0');
  const [closingCash, setClosingCash] = useState('');
  const [notes, setNotes] = useState('');
  const [reportShift, setReportShift] = useState<CashShiftRecord | null>(null);

  const liveShiftStats = useMemo(() => {
    if (!activeShift) {
      return { cashSales: 0, cardSales: 0, transferSales: 0, creditSales: 0, expected: 0, salesCount: 0 };
    }
    const startMs = new Date(activeShift.openedAtIso).getTime();
    const shiftInvs = invoices.filter((inv) => {
      if (inv.status !== 'completed' || inv.type !== 'sale') return false;
      const ms = inv.createdAt && typeof inv.createdAt.toMillis === 'function' ? inv.createdAt.toMillis() : 0;
      return ms >= startMs;
    });
    const sumBy = (m: typeof shiftInvs[number]['paymentMethod']) =>
      shiftInvs.filter((i) => i.paymentMethod === m).reduce((s, i) => s + i.total, 0);
    const cashSales = sumBy('cash');
    const cardSales = sumBy('card');
    const transferSales = sumBy('transfer');
    const creditSales = sumBy('credit');
    return {
      cashSales: Number(cashSales.toFixed(2)),
      cardSales: Number(cardSales.toFixed(2)),
      transferSales: Number(transferSales.toFixed(2)),
      creditSales: Number(creditSales.toFixed(2)),
      expected: Number((activeShift.openingCash + cashSales).toFixed(2)),
      salesCount: shiftInvs.length,
    };
  }, [activeShift, invoices]);

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await openShift(Number(openingCash) || 0, notes);
      setOpeningCash('0');
      setNotes('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر فتح الوردية.', 'critical');
    }
  };

  const handleClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift || closingCash === '') {
      pushToast('بيانات ناقصة', 'أدخل المبلغ الفعلي الموجود في الدرج.', 'warning');
      return;
    }
    try {
      await closeShift(activeShift, liveShiftStats.expected, Number(closingCash), notes);
      setClosingCash('');
      setNotes('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر إغلاق الوردية.', 'critical');
    }
  };

  const handleExport = () => {
    if (shifts.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد ورديات مسجلة للتصدير.', 'warning');
      return;
    }
    exportShiftsToExcel(
      shifts.map((s) => ({
        cashierName: s.cashierName,
        statusLabel: s.status === 'open' ? 'مفتوحة' : 'مغلقة',
        openedAt: new Date(s.openedAtIso).toLocaleString('ar-EG'),
        closedAt: s.closedAtIso ? new Date(s.closedAtIso).toLocaleString('ar-EG') : '',
        openingCash: s.openingCash,
        expectedCash: s.status === 'open' ? liveShiftStats.expected : s.expectedCash,
        closingCash: s.closingCash,
        variance: s.variance,
        notes: s.notes,
      })),
      cur
    );
  };

  return (
    <div className="space-y-6">
      {activeShift ? (
        <div className="no-print rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-block rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 px-2 py-0.5 text-xs font-bold">
                وردية مفتوحة الآن
              </span>
              <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                الكاشير: {activeShift.cashierName}
              </h2>
              <p className="text-xs font-mono-num text-slate-500">
                بدأت: {new Date(activeShift.openedAtIso).toLocaleString('ar-EG')} · {liveShiftStats.salesCount} فاتورة
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReportShift(activeShift)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة X-Report
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
            <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] px-3 py-2">
              <p className="text-[11px] text-slate-500">العهدة الافتتاحية</p>
              <p className="font-mono-num font-bold text-sm">{activeShift.openingCash.toLocaleString('en-US')} {cur}</p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] px-3 py-2">
              <p className="text-[11px] text-slate-500">مبيعات نقدي</p>
              <p className="font-mono-num font-bold text-sm text-emerald-600">{liveShiftStats.cashSales.toLocaleString('en-US')} {cur}</p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] px-3 py-2">
              <p className="text-[11px] text-slate-500">مبيعات بطاقة</p>
              <p className="font-mono-num font-bold text-sm text-blue-600">{liveShiftStats.cardSales.toLocaleString('en-US')} {cur}</p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] px-3 py-2">
              <p className="text-[11px] text-slate-500">تحويل بنكي</p>
              <p className="font-mono-num font-bold text-sm text-cyan-600">{liveShiftStats.transferSales.toLocaleString('en-US')} {cur}</p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] px-3 py-2">
              <p className="text-[11px] text-slate-500">مبيعات آجل</p>
              <p className="font-mono-num font-bold text-sm text-amber-600">{liveShiftStats.creditSales.toLocaleString('en-US')} {cur}</p>
            </div>
            <div className="rounded-lg bg-indigo-50 dark:bg-indigo-950/30 px-3 py-2">
              <p className="text-[11px] text-indigo-600 dark:text-indigo-300">المتوقع بالدرج</p>
              <p className="font-mono-num font-bold text-sm text-indigo-700 dark:text-indigo-300">{liveShiftStats.expected.toLocaleString('en-US')} {cur}</p>
            </div>
          </div>

          <form onSubmit={handleClose} className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <input type="number" step="0.01" min="0" value={closingCash} onChange={(e) => setClosingCash(e.target.value)} placeholder={`الجرد الفعلي للدرج (${cur}) *`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات الإغلاق" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 text-white px-4 py-2 text-sm font-semibold hover:bg-red-700">
              <Lock className="h-4 w-4" />
              إغلاق الوردية وإصدار Z-Report
            </button>
          </form>
        </div>
      ) : (
        <form onSubmit={handleOpen} className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <Clock className="h-4 w-4 text-accent" />
            فتح وردية كاشير جديدة
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input type="number" step="0.01" min="0" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} placeholder={`العهدة الافتتاحية (${cur})`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold hover:opacity-90">
              <Play className="h-4 w-4" />
              بدء الوردية الآن
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">سجل الورديات وتقارير Z-Report</h3>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-mono-num">{shifts.length} وردية</span>
            <button
              type="button"
              onClick={handleExport}
              className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              تصدير Excel
            </button>
          </div>
        </div>
        {shifts.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">لا توجد ورديات مسجلة بعد.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">الكاشير</th>
                  <th className="px-4 py-3">الافتتاح</th>
                  <th className="px-4 py-3">المتوقع</th>
                  <th className="px-4 py-3">الفعلي</th>
                  <th className="px-4 py-3">الفرق (عجز/زيادة)</th>
                  <th className="px-4 py-3">الحالة</th>
                  <th className="no-print px-4 py-3 text-left">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shifts.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-semibold">{s.cashierName}</td>
                    <td className="px-4 py-3 font-mono-num">{s.openingCash} {cur}</td>
                    <td className="px-4 py-3 font-mono-num">{s.status === 'open' ? liveShiftStats.expected : s.expectedCash} {cur}</td>
                    <td className="px-4 py-3 font-mono-num">{s.status === 'closed' ? `${s.closingCash} ${cur}` : '—'}</td>
                    <td className={`px-4 py-3 font-mono-num font-bold ${s.variance === 0 ? 'text-emerald-600' : s.variance < 0 ? 'text-red-600' : 'text-amber-600'}`}>
                      {s.status === 'closed' ? `${s.variance >= 0 ? '+' : ''}${s.variance} ${cur}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs font-bold">{s.status === 'open' ? 'مفتوحة' : 'مغلقة'}</td>
                    <td className="no-print px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setReportShift(s)}
                          title="طباعة تقرير Z-Report"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          {s.status === 'closed' ? 'Z-Report' : 'X-Report'}
                        </button>
                        {isManager && (
                          <button type="button" onClick={() => deleteShift(s.id)} className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-500">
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

      <ShiftZReportModal
        shift={reportShift}
        invoices={invoices}
        settings={settings}
        onClose={() => setReportShift(null)}
      />
    </div>
  );
};

