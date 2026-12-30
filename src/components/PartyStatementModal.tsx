import React, { useMemo, useState } from 'react';
import { Download, FileText, Printer, X } from 'lucide-react';
import type { ErpContact, Invoice, LedgerPayment } from '../types';
import { exportPartyStatementToExcel } from '../lib/exportExcel';

interface Props {
  contact: ErpContact | null;
  invoices: Invoice[];
  payments: LedgerPayment[];
  businessName: string;
  currency: string;
  onClose: () => void;
}

interface StatementRow {
  id: string;
  dateKey: string;
  sortTime: number;
  kindLabel: string;
  ref: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export const PartyStatementModal: React.FC<Props> = ({
  contact,
  invoices,
  payments,
  businessName,
  currency,
  onClose,
}) => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { rows, totalDebit, totalCredit } = useMemo(() => {
    if (!contact) return { rows: [] as StatementRow[], totalDebit: 0, totalCredit: 0 };
    const normalizedName = contact.name.trim().toLowerCase();

    const raw: Array<Omit<StatementRow, 'runningBalance'>> = [];

    invoices.forEach((inv) => {
      if (inv.status !== 'completed') return;
      if (inv.customerName.trim().toLowerCase() !== normalizedName) return;
      if (fromDate && inv.dateKey < fromDate) return;
      if (toDate && inv.dateKey > toDate) return;
      const isSale = inv.type === 'sale';
      raw.push({
        id: `inv-${inv.id}`,
        dateKey: inv.dateKey,
        sortTime: inv.createdAt?.toMillis() || Date.parse(inv.dateKey) || 0,
        kindLabel: isSale ? 'فاتورة بيع' : 'فاتورة شراء',
        ref: inv.invoiceNumber,
        description: `${inv.items.length} صنف (${inv.paymentMethod === 'credit' ? 'آجل' : inv.paymentMethod === 'cash' ? 'نقدي' : inv.paymentMethod === 'card' ? 'بطاقة' : 'تحويل'})`,
        debit: isSale ? inv.total : 0,
        credit: isSale ? 0 : inv.total,
      });
    });

    payments.forEach((p) => {
      if (p.contactId !== contact.id && p.contactName.trim().toLowerCase() !== normalizedName) return;
      if (fromDate && p.dateKey < fromDate) return;
      if (toDate && p.dateKey > toDate) return;
      const isReceipt = p.type === 'receipt';
      raw.push({
        id: `pay-${p.id}`,
        dateKey: p.dateKey,
        sortTime: p.createdAt?.toMillis() || Date.parse(p.dateKey) || 0,
        kindLabel: isReceipt ? 'سند قبض' : 'سند صرف',
        ref: p.reference || p.id.slice(0, 8),
        description: p.notes || (isReceipt ? 'تحصيل من العميل' : 'دفعة للمورد'),
        debit: isReceipt ? 0 : p.amount,
        credit: isReceipt ? p.amount : 0,
      });
    });

    raw.sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.sortTime - b.sortTime);

    let running = 0;
    let dSum = 0;
    let cSum = 0;
    const computed: StatementRow[] = raw.map((r) => {
      dSum += r.debit;
      cSum += r.credit;
      running = Number((running + r.debit - r.credit).toFixed(2));
      return { ...r, runningBalance: running };
    });

    return { rows: computed, totalDebit: dSum, totalCredit: cSum };
  }, [contact, invoices, payments, fromDate, toDate]);

  if (!contact) return null;

  const netPeriod = Number((totalDebit - totalCredit).toFixed(2));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto" dir="rtl">
      <div className="w-full max-w-4xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 sm:p-6 space-y-4 my-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500">{businessName}</p>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 mt-0.5">
              <FileText className="h-5 w-5 text-accent" />
              كشف حساب: {contact.name}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {contact.phone ? `هاتف: ${contact.phone} · ` : ''}
              {contact.taxNumber ? `الرقم الضريبي: ${contact.taxNumber} · ` : ''}
              الرصيد المسجل حالياً:{' '}
              <span className={`font-mono-num font-bold ${contact.balance > 0 ? 'text-emerald-600' : contact.balance < 0 ? 'text-amber-600' : ''}`}>
                {contact.balance.toLocaleString('en-US', { maximumFractionDigits: 2 })} {currency}
              </span>
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportPartyStatementToExcel(contact.name, rows, currency)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              تصدير Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة الكشف
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Date Filter */}
        <div className="no-print flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <label className="text-slate-500">من:</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5 font-mono-num"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-slate-500">إلى:</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5 font-mono-num"
            />
          </div>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => { setFromDate(''); setToDate(''); }}
              className="text-accent font-semibold hover:underline"
            >
              عرض كل الفترات
            </button>
          )}
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#13101C] p-3">
            <p className="text-slate-500">إجمالي المدين (عليه)</p>
            <p className="mt-1 text-base font-bold font-mono-num text-emerald-600">
              {totalDebit.toLocaleString('en-US', { maximumFractionDigits: 2 })} {currency}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#13101C] p-3">
            <p className="text-slate-500">إجمالي الدائن (له / سداد)</p>
            <p className="mt-1 text-base font-bold font-mono-num text-amber-600">
              {totalCredit.toLocaleString('en-US', { maximumFractionDigits: 2 })} {currency}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#13101C] p-3">
            <p className="text-slate-500">صافي حركة الفترة</p>
            <p className={`mt-1 text-base font-bold font-mono-num ${netPeriod > 0 ? 'text-emerald-600' : netPeriod < 0 ? 'text-amber-600' : 'text-slate-700 dark:text-slate-200'}`}>
              {netPeriod.toLocaleString('en-US', { maximumFractionDigits: 2 })} {currency}
            </p>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs text-right">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#120F1B] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3 font-semibold">التاريخ</th>
                <th className="py-2.5 px-3 font-semibold">الحركة</th>
                <th className="py-2.5 px-3 font-semibold">المرجع</th>
                <th className="py-2.5 px-3 font-semibold">البيان</th>
                <th className="py-2.5 px-3 text-left font-semibold">مدين</th>
                <th className="py-2.5 px-3 text-left font-semibold">دائن</th>
                <th className="py-2.5 px-3 text-left font-semibold">الرصيد التراكمي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    لا توجد فواتير أو سندات مسجلة لهذا الطرف ضمن الفترة المحددة.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-3 font-mono-num">{r.dateKey}</td>
                    <td className="py-2.5 px-3 font-semibold">{r.kindLabel}</td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-500">{r.ref}</td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{r.description}</td>
                    <td className="py-2.5 px-3 text-left font-mono-num text-emerald-600">
                      {r.debit > 0 ? r.debit.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-left font-mono-num text-amber-600">
                      {r.credit > 0 ? r.credit.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-left font-mono-num font-bold text-slate-900 dark:text-white">
                      {r.runningBalance.toLocaleString('en-US', { maximumFractionDigits: 2 })} {currency}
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
