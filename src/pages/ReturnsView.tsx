import React, { useMemo, useState } from 'react';
import { Download, Plus, Printer, RotateCcw, Search, Trash2, TrendingDown } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { exportReturnsToExcel } from '../lib/exportExcel';
import type { ReturnKind } from '../types';

export const ReturnsView: React.FC = () => {
  const { settings, products, invoices, isManager, pushToast } = useWarehouse();
  const { returnsList, contacts, createReturn, deleteReturn } = useErp();

  const cur = settings.currency || 'ج.م';

  const [kind, setKind] = useState<ReturnKind>('sales_return');
  const [originalInvoiceId, setOriginalInvoiceId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  // Filters
  const [filterKind, setFilterKind] = useState<'all' | ReturnKind>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const matchingInvoices = useMemo(
    () =>
      invoices.filter(
        (i) => i.status === 'completed' && i.type === (kind === 'sales_return' ? 'sale' : 'purchase')
      ),
    [invoices, kind]
  );

  const selectedInvoice = useMemo(
    () => matchingInvoices.find((i) => i.id === originalInvoiceId) || null,
    [matchingInvoices, originalInvoiceId]
  );

  const filteredReturns = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return returnsList.filter((r) => {
      if (filterKind !== 'all' && r.kind !== filterKind) return false;
      if (dateFrom && r.dateKey < dateFrom) return false;
      if (dateTo && r.dateKey > dateTo) return false;
      if (needle) {
        const hay = `${r.returnNumber} ${r.productName} ${r.partyName} ${r.originalInvoiceNumber} ${r.reason}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [returnsList, filterKind, searchQuery, dateFrom, dateTo]);

  const stats = useMemo(() => {
    const salesRet = returnsList
      .filter((r) => r.kind === 'sales_return')
      .reduce((s, r) => s + r.totalAmount, 0);
    const purRet = returnsList
      .filter((r) => r.kind === 'purchase_return')
      .reduce((s, r) => s + r.totalAmount, 0);
    return { salesRet, purRet, count: returnsList.length };
  }, [returnsList]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === productId);
    const qty = Number(quantity);
    const price = Number(unitPrice);
    if (!prod || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price < 0) {
      pushToast('بيانات ناقصة', 'اختر الصنف وأدخل الكمية والسعر الصحيحين.', 'warning');
      return;
    }
    const inv = matchingInvoices.find((i) => i.id === originalInvoiceId);
    setBusy(true);
    try {
      await createReturn({
        kind,
        originalInvoiceId: inv?.id || '',
        originalInvoiceNumber: inv?.invoiceNumber || '',
        partyName: partyName || inv?.customerName || '',
        productId: prod.id,
        quantity: qty,
        unitPrice: price,
        reason,
      });
      setOriginalInvoiceId('');
      setPartyName('');
      setProductId('');
      setQuantity('1');
      setUnitPrice('');
      setReason('');
    } catch (err) {
      pushToast('تعذر التسجيل', err instanceof Error ? err.message : 'حدث خطأ أثناء تسجيل المرتجع.', 'critical');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = () => {
    if (filteredReturns.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد مرتجعات مطابقة للتصدير.', 'warning');
      return;
    }
    exportReturnsToExcel(
      filteredReturns.map((r) => ({
        returnNumber: r.returnNumber,
        kindLabel: r.kind === 'sales_return' ? 'مرتجع مبيعات' : 'مرتجع مشتريات',
        partyName: r.partyName,
        productName: r.productName,
        quantity: r.quantity,
        unitPrice: r.unitPrice,
        totalAmount: r.totalAmount,
        originalInvoiceNumber: r.originalInvoiceNumber,
        reason: r.reason,
        dateKey: r.dateKey,
      })),
      cur
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">إجمالي مرتجعات المبيعات</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-red-600 dark:text-red-400">
              {stats.salesRet.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
            </p>
          </div>
          <TrendingDown className="h-8 w-8 text-red-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">إجمالي مرتجعات المشتريات</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
              {stats.purRet.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
            </p>
          </div>
          <RotateCcw className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">عدد الإشعارات المسجلة</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">{stats.count}</p>
          </div>
          <RotateCcw className="h-8 w-8 text-indigo-500 opacity-80" />
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4"
      >
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Plus className="h-4 w-4 text-accent" />
          تسجيل مرتجع / إشعار دائن أو مدين (يحدّث المخزون تلقائياً)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as ReturnKind);
              setOriginalInvoiceId('');
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          >
            <option value="sales_return">مرتجع مبيعات (إرجاع للمخزون +)</option>
            <option value="purchase_return">مرتجع مشتريات (خصم من المخزون -)</option>
          </select>
          <select
            value={originalInvoiceId}
            onChange={(e) => {
              setOriginalInvoiceId(e.target.value);
              const inv = matchingInvoices.find((i) => i.id === e.target.value);
              if (inv) setPartyName(inv.customerName || '');
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          >
            <option value="">ربط بفاتورة أصلية (اختياري)</option>
            {matchingInvoices.map((i) => (
              <option key={i.id} value={i.id}>
                {i.invoiceNumber} — {i.customerName || 'نقدي'}
              </option>
            ))}
          </select>
          <input
            value={partyName}
            onChange={(e) => setPartyName(e.target.value)}
            list="returns-contacts-list"
            placeholder={kind === 'sales_return' ? 'اسم العميل' : 'اسم المورد'}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          />
          <datalist id="returns-contacts-list">
            {contacts.map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
          <select
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value);
              const prod = products.find((p) => p.id === e.target.value);
              if (prod) {
                setUnitPrice(String(kind === 'sales_return' ? prod.sellPrice : prod.buyPrice));
              }
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          >
            <option value="">اختر الصنف المرتجع *</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (متاح: {p.quantity})
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0.001"
            step="any"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="الكمية المرتجعة *"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          />
          <input
            type="number"
            min="0"
            step="0.01"
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
            placeholder={`سعر الوحدة (${cur}) *`}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          />
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="سبب الإرجاع (تالف، استبدال، إلخ)"
            className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          />
        </div>

        {selectedInvoice && selectedInvoice.items.length > 0 && (
          <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <p className="text-[11px] font-semibold text-slate-500">
              أصناف الفاتورة {selectedInvoice.invoiceNumber} — اضغط على الصنف لتعبئة البيانات تلقائياً:
            </p>
            <div className="flex flex-wrap gap-2">
              {selectedInvoice.items.map((it, idx) => (
                <button
                  key={`${it.productId}-${idx}`}
                  type="button"
                  onClick={() => {
                    setProductId(it.productId);
                    setQuantity(String(it.quantity));
                    setUnitPrice(String(it.unitPrice));
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    productId === it.productId
                      ? 'border-accent bg-accent/10 text-accent font-bold'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  {it.name} × {it.quantity} ({it.unitPrice} {cur})
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'جارٍ التسجيل...' : 'تأكيد المرتجع وتحديث المخزون'}
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            سجل المرتجعات والإشعارات ({filteredReturns.length})
          </h3>
          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بصنف أو عميل أو رقم..."
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs w-44"
              />
            </div>
            <select
              value={filterKind}
              onChange={(e) => setFilterKind(e.target.value as 'all' | ReturnKind)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
            >
              <option value="all">الكل</option>
              <option value="sales_return">مرتجع مبيعات</option>
              <option value="purchase_return">مرتجع مشتريات</option>
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="من تاريخ"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2 py-1.5 text-xs font-mono-num"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="إلى تاريخ"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2 py-1.5 text-xs font-mono-num"
            />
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
        {filteredReturns.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">لا توجد مرتجعات مطابقة للفلاتر الحالية.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">رقم الإشعار</th>
                  <th className="px-4 py-3 font-semibold">النوع</th>
                  <th className="px-4 py-3 font-semibold">العميل / المورد</th>
                  <th className="px-4 py-3 font-semibold">الصنف</th>
                  <th className="px-4 py-3 font-semibold">الكمية</th>
                  <th className="px-4 py-3 font-semibold">الإجمالي</th>
                  <th className="px-4 py-3 font-semibold">السبب / الفاتورة</th>
                  <th className="px-4 py-3 font-semibold">التاريخ</th>
                  {isManager && <th className="no-print px-4 py-3 font-semibold"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredReturns.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono-num font-bold text-slate-900 dark:text-white">{r.returnNumber}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${
                          r.kind === 'sales_return'
                            ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        }`}
                      >
                        {r.kind === 'sales_return' ? 'مرتجع مبيعات' : 'مرتجع مشتريات'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{r.partyName || '—'}</td>
                    <td className="px-4 py-3 font-medium">{r.productName}</td>
                    <td className="px-4 py-3 font-mono-num">{r.quantity}</td>
                    <td className="px-4 py-3 font-mono-num font-bold">{r.totalAmount.toLocaleString('en-US')} {cur}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {r.reason || '—'} {r.originalInvoiceNumber ? `(${r.originalInvoiceNumber})` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-xs text-slate-500">{r.dateKey}</td>
                    {isManager && (
                      <td className="no-print px-4 py-3">
                        <button
                          type="button"
                          onClick={() => deleteReturn(r.id)}
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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

