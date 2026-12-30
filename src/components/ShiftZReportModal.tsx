import React, { useMemo } from 'react';
import { Printer, X } from 'lucide-react';
import type { CashShiftRecord, Invoice, WorkspaceSettings } from '../types';

interface Props {
  shift: CashShiftRecord | null;
  invoices: Invoice[];
  settings: WorkspaceSettings;
  onClose: () => void;
}

export const ShiftZReportModal: React.FC<Props> = ({ shift, invoices, settings, onClose }) => {
  const cur = settings.currency || 'ج.م';

  const breakdown = useMemo(() => {
    if (!shift) {
      return { cash: 0, card: 0, transfer: 0, credit: 0, total: 0, count: 0 };
    }
    const startMs = new Date(shift.openedAtIso).getTime();
    const endMs =
      shift.status === 'closed' && shift.closedAtIso
        ? new Date(shift.closedAtIso).getTime()
        : Date.now();

    const matched = invoices.filter((inv) => {
      if (inv.status !== 'completed' || inv.type !== 'sale') return false;
      const ms = inv.createdAt && typeof inv.createdAt.toMillis === 'function' ? inv.createdAt.toMillis() : 0;
      return ms >= startMs && ms <= endMs;
    });

    const sumBy = (m: Invoice['paymentMethod']) =>
      matched.filter((i) => i.paymentMethod === m).reduce((s, i) => s + i.total, 0);

    const cash = sumBy('cash');
    const card = sumBy('card');
    const transfer = sumBy('transfer');
    const credit = sumBy('credit');
    return {
      cash: Number(cash.toFixed(2)),
      card: Number(card.toFixed(2)),
      transfer: Number(transfer.toFixed(2)),
      credit: Number(credit.toFixed(2)),
      total: Number((cash + card + transfer + credit).toFixed(2)),
      count: matched.length,
    };
  }, [shift, invoices]);

  if (!shift) return null;

  const expectedCash = shift.status === 'closed' ? shift.expectedCash : Number((shift.openingCash + breakdown.cash).toFixed(2));
  const variance = shift.status === 'closed' ? shift.variance : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
      dir="rtl"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
        <div className="no-print flex items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            تقرير إغلاق الوردية (Z-Report)
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="print-area mx-auto max-w-[340px] bg-white text-slate-900 p-5 rounded-lg border border-slate-300 space-y-3 text-xs">
          <div className="text-center border-b border-dashed border-slate-400 pb-3 space-y-1">
            <h2 className="text-base font-extrabold">{settings.businessName}</h2>
            <p className="font-bold text-sm">
              {shift.status === 'closed' ? 'تقرير Z-Report (وردية مغلقة)' : 'تقرير X-Report (وردية مفتوحة)'}
            </p>
            <p className="text-slate-600">الكاشير: <b>{shift.cashierName}</b></p>
            <p className="font-mono-num text-[11px] text-slate-500">
              فتح: {new Date(shift.openedAtIso).toLocaleString('ar-EG')}
            </p>
            {shift.status === 'closed' && shift.closedAtIso && (
              <p className="font-mono-num text-[11px] text-slate-500">
                إغلاق: {new Date(shift.closedAtIso).toLocaleString('ar-EG')}
              </p>
            )}
          </div>

          <div className="space-y-1.5 border-b border-dashed border-slate-400 pb-3">
            <div className="flex justify-between">
              <span>عدد فواتير المبيعات</span>
              <span className="font-mono-num font-bold">{breakdown.count}</span>
            </div>
            <div className="flex justify-between">
              <span>مبيعات نقدي (كاش)</span>
              <span className="font-mono-num">{breakdown.cash.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}</span>
            </div>
            <div className="flex justify-between">
              <span>مبيعات بطاقة (شبكة)</span>
              <span className="font-mono-num">{breakdown.card.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}</span>
            </div>
            <div className="flex justify-between">
              <span>مبيعات تحويل بنكي</span>
              <span className="font-mono-num">{breakdown.transfer.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}</span>
            </div>
            <div className="flex justify-between">
              <span>مبيعات آجل (ذمم)</span>
              <span className="font-mono-num">{breakdown.credit.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}</span>
            </div>
            <div className="flex justify-between font-bold text-sm pt-1 border-t border-slate-200">
              <span>إجمالي المبيعات</span>
              <span className="font-mono-num">{breakdown.total.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}</span>
            </div>
          </div>

          <div className="space-y-1.5 border-b border-dashed border-slate-400 pb-3">
            <div className="flex justify-between">
              <span>العهدة الافتتاحية</span>
              <span className="font-mono-num">{shift.openingCash.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>النقد المتوقع بالدرج</span>
              <span className="font-mono-num">{expectedCash.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}</span>
            </div>
            {shift.status === 'closed' && (
              <>
                <div className="flex justify-between font-bold">
                  <span>الجرد الفعلي بالدرج</span>
                  <span className="font-mono-num">{shift.closingCash.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}</span>
                </div>
                <div className={`flex justify-between font-extrabold text-sm ${variance === 0 ? 'text-emerald-700' : variance < 0 ? 'text-red-700' : 'text-amber-700'}`}>
                  <span>الفرق (عجز / زيادة)</span>
                  <span className="font-mono-num">
                    {variance >= 0 ? '+' : ''}
                    {variance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}
                  </span>
                </div>
              </>
            )}
          </div>

          {shift.notes && (
            <p className="text-[11px] text-slate-600">ملاحظات: {shift.notes}</p>
          )}

          <div className="grid grid-cols-2 gap-6 pt-5 text-center text-[11px] text-slate-600">
            <div className="border-t border-slate-400 pt-1.5">توقيع الكاشير</div>
            <div className="border-t border-slate-400 pt-1.5">اعتماد المدير</div>
          </div>
        </div>
      </div>
    </div>
  );
};
