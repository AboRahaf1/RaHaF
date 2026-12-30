import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ClipboardList,
  Download,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { exportQuotationsToExcel } from '../lib/exportExcel';
import { QuotationPrintModal } from '../components/QuotationPrintModal';
import type { QuotationItem, QuotationKind, QuotationRecord, QuotationStatus } from '../types';

const STATUS_META: Record<QuotationStatus, { label: string; cls: string }> = {
  draft: { label: 'مسودة', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  sent: { label: 'مُرسل', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300' },
  accepted: { label: 'معتمد', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  rejected: { label: 'مرفوض', cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
  converted: { label: 'تم التحويل لفاتورة', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300' },
};

export const QuotationsView: React.FC = () => {
  const { settings, products, isManager, pushToast } = useWarehouse();
  const {
    quotations,
    contacts,
    createQuotation,
    updateQuotationStatus,
    convertQuotationToInvoice,
    deleteQuotation,
  } = useErp();

  const cur = settings.currency || 'ج.م';
  const todayKey = formatDateKey();
  const defaultValid = () => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return formatDateKey(d);
  };

  const [tab, setTab] = useState<'all' | QuotationKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | QuotationStatus | 'expired'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [printQuote, setPrintQuote] = useState<QuotationRecord | null>(null);

  const [kind, setKind] = useState<QuotationKind>('sale_quote');
  const [partyName, setPartyName] = useState('');
  const [validUntil, setValidUntil] = useState(defaultValid());
  const [discount, setDiscount] = useState('0');
  const [taxRate, setTaxRate] = useState(String(settings.taxRate || 0));
  const [notes, setNotes] = useState('');

  const [pickProductId, setPickProductId] = useState('');
  const [pickQty, setPickQty] = useState('1');
  const [items, setItems] = useState<QuotationItem[]>([]);
  const [busyId, setBusyId] = useState('');

  const isExpiredQuote = (q: QuotationRecord) =>
    q.status !== 'converted' && q.status !== 'rejected' && Boolean(q.validUntil) && q.validUntil < todayKey;

  const suggestedContacts = useMemo(
    () =>
      contacts.filter((c) =>
        kind === 'sale_quote' ? c.kind === 'customer' || c.kind === 'both' : c.kind === 'supplier' || c.kind === 'both'
      ),
    [contacts, kind]
  );

  const filtered = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return quotations.filter((q) => {
      if (tab !== 'all' && q.kind !== tab) return false;
      if (statusFilter === 'expired' && !isExpiredQuote(q)) return false;
      if (statusFilter !== 'all' && statusFilter !== 'expired' && q.status !== statusFilter) return false;
      if (needle) {
        const hay = `${q.quoteNumber} ${q.partyName} ${q.notes}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [quotations, tab, statusFilter, searchQuery, todayKey]);

  const summary = useMemo(() => {
    const quotesCount = quotations.filter((q) => q.kind === 'sale_quote').length;
    const poCount = quotations.filter((q) => q.kind === 'purchase_order').length;
    const openValue = quotations
      .filter((q) => q.status !== 'rejected' && q.status !== 'converted')
      .reduce((s, q) => s + q.total, 0);
    const expiredCount = quotations.filter((q) => isExpiredQuote(q)).length;
    return { quotesCount, poCount, openValue, expiredCount };
  }, [quotations, todayKey]);

  const draftSubtotal = useMemo(
    () => items.reduce((s, i) => s + i.lineTotal, 0),
    [items]
  );

  const handleAddLine = () => {
    const prod = products.find((p) => p.id === pickProductId);
    const qty = Number(pickQty);
    if (!prod || !Number.isFinite(qty) || qty <= 0) {
      pushToast('اختر صنفاً', 'حدد الصنف وكمية صالحة.', 'warning');
      return;
    }
    const unitPrice = kind === 'sale_quote' ? prod.sellPrice : prod.buyPrice;
    const existingIdx = items.findIndex((i) => i.productId === prod.id);
    if (existingIdx >= 0) {
      const next = [...items];
      const newQty = Number((next[existingIdx].quantity + qty).toFixed(3));
      next[existingIdx] = {
        ...next[existingIdx],
        quantity: newQty,
        lineTotal: Number((newQty * unitPrice).toFixed(2)),
      };
      setItems(next);
    } else {
      setItems([
        ...items,
        {
          productId: prod.id,
          name: prod.name,
          barcode: prod.barcode || '',
          quantity: qty,
          unitPrice,
          lineTotal: Number((qty * unitPrice).toFixed(2)),
        },
      ]);
    }
    setPickProductId('');
    setPickQty('1');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyName.trim() || items.length === 0) {
      pushToast('بيانات ناقصة', 'أدخل اسم العميل أو المورد وأضف صنفاً واحداً على الأقل.', 'warning');
      return;
    }
    try {
      await createQuotation({
        kind,
        partyName,
        validUntil,
        items,
        discount: Number(discount) || 0,
        taxRate: Number(taxRate) || 0,
        notes,
      });
      setPartyName('');
      setItems([]);
      setDiscount('0');
      setNotes('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر حفظ المستند.', 'critical');
    }
  };

  const handleConvert = async (quote: QuotationRecord) => {
    setBusyId(quote.id);
    try {
      await convertQuotationToInvoice(quote);
    } catch (err) {
      pushToast('تعذر التحويل', err instanceof Error ? err.message : 'تأكد من توفر المخزون.', 'critical');
    } finally {
      setBusyId('');
    }
  };

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد عروض أسعار أو أوامر شراء مطابقة للتصدير.', 'warning');
      return;
    }
    exportQuotationsToExcel(
      filtered.map((q) => ({
        quoteNumber: q.quoteNumber,
        kind: q.kind,
        partyName: q.partyName,
        dateKey: q.dateKey,
        validUntil: q.validUntil,
        itemsCount: q.items.length,
        subtotal: q.subtotal,
        discount: q.discount,
        tax: q.tax,
        total: q.total,
        statusLabel: isExpiredQuote(q) ? `${STATUS_META[q.status].label} (منتهي)` : STATUS_META[q.status].label,
        notes: q.notes,
      })),
      cur
    );
  };

  const activePartyPhone = useMemo(() => {
    if (!printQuote) return '';
    const match = contacts.find(
      (c) => c.name.trim().toLowerCase() === printQuote.partyName.trim().toLowerCase()
    );
    return match?.phone || '';
  }, [contacts, printQuote]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">عروض أسعار العملاء</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">{summary.quotesCount}</p>
          </div>
          <ClipboardList className="h-8 w-8 text-indigo-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">أوامر شراء الموردين</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">{summary.poCount}</p>
          </div>
          <ShoppingBag className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">قيمة العروض المفتوحة</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-amber-600 dark:text-amber-400">
              {summary.openValue.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
            </p>
          </div>
          <ArrowLeftRight className="h-8 w-8 text-amber-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">عروض منتهية الصلاحية</p>
            <p className={`mt-1 text-2xl font-bold font-mono-num ${summary.expiredCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>
              {summary.expiredCount}
            </p>
          </div>
          <ClipboardList className="h-8 w-8 text-red-500 opacity-70" />
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4"
      >
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Plus className="h-4 w-4 text-accent" />
          إنشاء عرض سعر أو أمر شراء جديد
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as QuotationKind);
              setItems([]);
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          >
            <option value="sale_quote">عرض سعر (لعميل)</option>
            <option value="purchase_order">أمر شراء (لمورد)</option>
          </select>
          <input
            value={partyName}
            onChange={(e) => setPartyName(e.target.value)}
            list="quotation-contacts-list"
            placeholder={kind === 'sale_quote' ? 'اسم العميل *' : 'اسم المورد *'}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          />
          <datalist id="quotation-contacts-list">
            {suggestedContacts.map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
          <input
            type="date"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            title="صالح حتى تاريخ"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          />
          <input
            type="number"
            min="0"
            step="0.01"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
            placeholder={`خصم (${cur})`}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          />
          <input
            type="number"
            min="0"
            max="100"
            step="0.1"
            value={taxRate}
            onChange={(e) => setTaxRate(e.target.value)}
            placeholder="الضريبة %"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          />
        </div>

        <div className="flex flex-wrap gap-2 items-center pt-1">
          <select
            value={pickProductId}
            onChange={(e) => setPickProductId(e.target.value)}
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          >
            <option value="">اختر صنفاً لإضافته...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {kind === 'sale_quote' ? p.sellPrice : p.buyPrice} {cur} (متاح: {p.quantity})
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0.01"
            step="any"
            value={pickQty}
            onChange={(e) => setPickQty(e.target.value)}
            className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          />
          <button
            type="button"
            onClick={handleAddLine}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            إضافة صنف
          </button>
        </div>

        {items.length > 0 && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-slate-500">
                <tr>
                  <th className="px-3 py-2">الصنف</th>
                  <th className="px-3 py-2">الكمية</th>
                  <th className="px-3 py-2">السعر</th>
                  <th className="px-3 py-2">الإجمالي</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((it) => (
                  <tr key={it.productId}>
                    <td className="px-3 py-2 font-medium">{it.name}</td>
                    <td className="px-3 py-2 font-mono-num">{it.quantity}</td>
                    <td className="px-3 py-2 font-mono-num">{it.unitPrice} {cur}</td>
                    <td className="px-3 py-2 font-mono-num font-bold">{it.lineTotal.toLocaleString('en-US')} {cur}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => setItems(items.filter((x) => x.productId !== it.productId))}
                        className="text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-3 py-2 bg-slate-50 dark:bg-[#13101C] text-xs font-bold flex justify-between">
              <span>إجمالي الأصناف (قبل الخصم والضريبة)</span>
              <span className="font-mono-num">{draftSubtotal.toLocaleString('en-US')} {cur}</span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-3 items-center">
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ملاحظات وشروط الدفع"
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold hover:opacity-90"
          >
            {kind === 'sale_quote' ? 'حفظ عرض السعر' : 'حفظ أمر الشراء'}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1.5">
              {(
                [
                  ['all', 'الكل'],
                  ['sale_quote', 'عروض الأسعار'],
                  ['purchase_order', 'أوامر الشراء'],
                ] as Array<['all' | QuotationKind, string]>
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    tab === k ? 'bg-sidebar text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث برقم أو عميل..."
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs w-44"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | QuotationStatus | 'expired')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
            >
              <option value="all">كل الحالات</option>
              <option value="draft">مسودة</option>
              <option value="sent">مُرسل</option>
              <option value="accepted">معتمد</option>
              <option value="rejected">مرفوض</option>
              <option value="converted">محوّل لفاتورة</option>
              <option value="expired">منتهي الصلاحية</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-mono-num">{filtered.length} مستند</span>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              تصدير Excel
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">لا توجد عروض أسعار أو أوامر شراء مطابقة.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">الرقم</th>
                  <th className="px-4 py-3 font-semibold">النوع</th>
                  <th className="px-4 py-3 font-semibold">العميل / المورد</th>
                  <th className="px-4 py-3 font-semibold">الإجمالي</th>
                  <th className="px-4 py-3 font-semibold">صالح حتى</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  <th className="px-4 py-3 font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((q) => {
                  const meta = STATUS_META[q.status];
                  const expired = isExpiredQuote(q);
                  return (
                    <tr key={q.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono-num font-bold text-slate-900 dark:text-white">{q.quoteNumber}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {q.kind === 'sale_quote' ? 'عرض سعر' : 'أمر شراء'}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">{q.partyName}</td>
                      <td className="px-4 py-3 font-mono-num font-bold">{q.total.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}</td>
                      <td className="px-4 py-3 font-mono-num text-xs">
                        <span className={expired ? 'text-red-600 dark:text-red-400 font-bold' : 'text-slate-500'}>
                          {q.validUntil}
                        </span>
                        {expired && (
                          <span className="block text-[10px] font-semibold text-red-600 dark:text-red-400">
                            منتهي الصلاحية
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {q.status === 'converted' ? (
                          <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold ${meta.cls}`}>
                            {q.convertedInvoiceId ? `فاتورة ${q.convertedInvoiceId}` : meta.label}
                          </span>
                        ) : (
                          <select
                            value={q.status}
                            onChange={(e) =>
                              updateQuotationStatus(q.id, e.target.value as Exclude<QuotationStatus, 'converted'>)
                            }
                            className={`rounded-md px-2 py-1 text-xs font-semibold border-0 cursor-pointer ${meta.cls}`}
                          >
                            <option value="draft">مسودة</option>
                            <option value="sent">مُرسل</option>
                            <option value="accepted">معتمد</option>
                            <option value="rejected">مرفوض</option>
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPrintQuote(q)}
                            title="طباعة / إرسال واتساب"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {q.status !== 'converted' && q.status !== 'rejected' && (
                            <button
                              type="button"
                              disabled={busyId === q.id}
                              onClick={() => handleConvert(q)}
                              className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                            >
                              {busyId === q.id ? 'جارٍ...' : 'تحويل لفاتورة'}
                            </button>
                          )}
                          {isManager && (
                            <button
                              type="button"
                              onClick={() => deleteQuotation(q.id)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <QuotationPrintModal
        quotation={printQuote}
        settings={settings}
        partyPhone={activePartyPhone}
        onClose={() => setPrintQuote(null)}
      />
    </div>
  );
};

