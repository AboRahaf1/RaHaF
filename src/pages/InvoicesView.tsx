import React, { useMemo, useState } from 'react';
import { Copy, Download, Lock, Printer, RotateCcw, Search } from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import type { Invoice, PaymentMethod } from '../types';
import { exportInvoicesToExcel } from '../lib/exportExcel';
import { InvoicePrintModal } from '../components/InvoicePrintModal';

const PAY_LABELS: Record<PaymentMethod, string> = {
  cash: 'نقدي',
  card: 'بطاقة',
  transfer: 'تحويل',
  credit: 'آجل',
};

export const InvoicesView: React.FC = () => {
  const { invoices, settings, isManager, canAction, cancelInvoice, pushToast } = useWarehouse();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'sale' | 'purchase'>('all');
  const [payFilter, setPayFilter] = useState<'all' | PaymentMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'cancelled'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (typeFilter !== 'all' && inv.type !== typeFilter) return false;
      if (payFilter !== 'all' && inv.paymentMethod !== payFilter) return false;
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (fromDate && inv.dateKey < fromDate) return false;
      if (toDate && inv.dateKey > toDate) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.createdByName.toLowerCase().includes(q)
      );
    });
  }, [invoices, search, typeFilter, payFilter, statusFilter, fromDate, toDate]);

  const filteredTotal = useMemo(
    () => filtered.filter((i) => i.status === 'completed').reduce((s, i) => s + i.total, 0),
    [filtered]
  );

  const filteredProfit = useMemo(
    () => filtered.filter((i) => i.status === 'completed' && i.type === 'sale').reduce((s, i) => s + i.profit, 0),
    [filtered]
  );

  const copySummary = (inv: Invoice) => {
    const cur = settings.currency || 'ج.م';
    const lines = [
      `${settings.businessName}`,
      `فاتورة ${inv.type === 'sale' ? 'بيع' : 'شراء'}: ${inv.invoiceNumber}`,
      `التاريخ: ${inv.dateKey}`,
      `العميل/المورد: ${inv.customerName || 'نقدي'}`,
      `---`,
      ...inv.items.map((it) => `• ${it.name} (${it.quantity} × ${it.unitPrice}) = ${it.lineTotal}`),
      `---`,
      `الإجمالي: ${inv.total} ${cur} (${PAY_LABELS[inv.paymentMethod]})`,
    ];
    navigator.clipboard?.writeText(lines.join('\n'));
    pushToast('تم نسخ الملخص', `تم نسخ تفاصيل الفاتورة ${inv.invoiceNumber} للحافظة.`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">الفواتير (بيع وشراء)</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {filtered.length} فاتورة · إجمالي المكتمل: <span className="font-mono-num font-bold text-accent">{filteredTotal.toLocaleString('en-US')} {settings.currency}</span>
          </p>
        </div>
        <div className="no-print flex items-center gap-2">
          {canAction('invoices', 'print') && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32]"
            >
              <Printer className="h-4 w-4" />
              طباعة الكشف
            </button>
          )}
          {canAction('invoices', 'export') && (
            <button
              onClick={() => exportInvoicesToExcel(filtered, settings.currency)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32]"
            >
              <Download className="h-4 w-4" />
              تصدير Excel
            </button>
          )}
        </div>
      </div>

      <div className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم الفاتورة أو اسم العميل / المورد..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] pr-9 pl-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#0D0B14] p-1">
            {([
              ['all', 'الكل'],
              ['sale', 'مبيعات'],
              ['purchase', 'مشتريات'],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTypeFilter(k)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition ${
                  typeFilter === k
                    ? 'bg-white dark:bg-[#2B233D] text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={payFilter}
            onChange={(e) => setPayFilter(e.target.value as 'all' | PaymentMethod)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5"
          >
            <option value="all">كل طرق الدفع</option>
            <option value="cash">نقدي</option>
            <option value="card">بطاقة</option>
            <option value="transfer">تحويل</option>
            <option value="credit">آجل</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'completed' | 'cancelled')}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5"
          >
            <option value="all">كل الحالات</option>
            <option value="completed">مكتملة</option>
            <option value="cancelled">ملغاة</option>
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5 font-mono-num"
          />
          <span className="text-slate-400">إلى</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5 font-mono-num"
          />
          {(fromDate || toDate || payFilter !== 'all' || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
                setPayFilter('all');
                setStatusFilter('all');
              }}
              className="text-accent font-semibold hover:underline"
            >
              مسح الفلاتر
            </button>
          )}
        </div>
      </div>

      <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50/70 dark:bg-[#120F1B]">
              <th className="py-3 px-4 text-right font-semibold">رقم الفاتورة</th>
              <th className="py-3 px-3 text-right font-semibold">النوع</th>
              <th className="py-3 px-3 text-right font-semibold">العميل / المورد</th>
              <th className="py-3 px-3 text-right font-semibold">الدفع</th>
              <th className="py-3 px-3 text-right font-semibold">التاريخ</th>
              <th className="py-3 px-3 text-left font-semibold">الإجمالي</th>
              <th className="py-3 px-3 text-left font-semibold">الربح</th>
              <th className="py-3 px-3 text-right font-semibold">الحالة</th>
              <th className="no-print py-3 px-4 text-left font-semibold">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-sm text-slate-500">
                  لا توجد فواتير مطابقة.
                </td>
              </tr>
            ) : (
              filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/60 dark:hover:bg-[#1F192C]/60">
                  <td className="py-3 px-4 font-mono-num text-xs font-semibold text-slate-900 dark:text-white">
                    {inv.invoiceNumber}
                  </td>
                  <td className="py-3 px-3 text-xs">
                    {inv.type === 'sale' ? (
                      <span className="text-emerald-600 dark:text-emerald-400">بيع</span>
                    ) : (
                      <span className="text-blue-600 dark:text-blue-400">شراء</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      {inv.customerName}
                      {inv.encryptedContact && (
                        <span title="بيانات تواصل مشفرة AES-256" className="inline-flex">
                          <Lock className="h-3 w-3 text-emerald-600" />
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-500">{PAY_LABELS[inv.paymentMethod]}</td>
                  <td className="py-3 px-3 font-mono-num text-xs text-slate-500">{inv.dateKey}</td>
                  <td className="py-3 px-3 text-left font-mono-num text-xs font-bold text-slate-900 dark:text-white">
                    {inv.total.toLocaleString('en-US')} {settings.currency}
                  </td>
                  <td className="py-3 px-3 text-left font-mono-num text-xs text-accent">
                    {inv.type === 'sale' ? `${inv.profit.toLocaleString('en-US')} ${settings.currency}` : '—'}
                  </td>
                  <td className="py-3 px-3 text-xs">
                    {inv.status === 'completed' ? (
                      <span className="text-emerald-600 dark:text-emerald-400">مكتملة</span>
                    ) : (
                      <span className="text-red-600 dark:text-red-400">ملغاة</span>
                    )}
                  </td>
                  <td className="no-print py-3 px-4">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => copySummary(inv)}
                        title="نسخ ملخص الفاتورة للمشاركة"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      {canAction('invoices', 'print') && (
                        <button
                          onClick={() => setSelected(inv)}
                          title="طباعة الفاتورة"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-accent hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Printer className="h-4 w-4" />
                        </button>
                      )}
                      {isManager && canAction('invoices', 'delete') && inv.status === 'completed' && (
                        confirmCancelId === inv.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await cancelInvoice(inv);
                                setConfirmCancelId(null);
                              }}
                              className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white"
                            >
                              تأكيد الإلغاء
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(null)}
                              className="rounded border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[10px]"
                            >
                              لا
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmCancelId(inv.id)}
                            title="إلغاء وعكس الكميات"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {filtered.length > 0 && (
            <tfoot className="bg-slate-50/70 dark:bg-[#120F1B] border-t border-slate-200 dark:border-slate-800 text-xs font-bold">
              <tr>
                <td colSpan={5} className="py-3 px-4">إجمالي المكتمل ({filtered.filter((i) => i.status === 'completed').length} فاتورة)</td>
                <td className="py-3 px-3 text-left font-mono-num">{filteredTotal.toLocaleString('en-US', { maximumFractionDigits: 2 })} {settings.currency}</td>
                <td className="py-3 px-3 text-left font-mono-num text-accent">{filteredProfit.toLocaleString('en-US', { maximumFractionDigits: 2 })} {settings.currency}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <InvoicePrintModal invoice={selected} settings={settings} onClose={() => setSelected(null)} />
    </div>
  );
};
