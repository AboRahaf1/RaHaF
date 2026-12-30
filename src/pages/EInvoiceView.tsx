import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  Info,
  Printer,
  QrCode,
  ReceiptText,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import {
  buildEInvoiceJson,
  buildEInvoiceXml,
  downloadTextFile,
  mapCurrencyToIso,
} from '../lib/einvoice';
import { exportEInvoicesToExcel } from '../lib/exportExcel';
import type { EInvoiceRecord, EInvoiceStandard, EInvoiceStatus } from '../types';

const STANDARD_LABELS: Record<EInvoiceStandard, string> = {
  ZATCA: 'هيئة الزكاة والضريبة (ZATCA - السعودية)',
  ETA: 'مصلحة الضرائب المصرية (ETA - مصر)',
  GENERIC_UBL: 'قياسي عالمي (UBL 2.1)',
};

const STATUS_META: Record<EInvoiceStatus, { label: string; cls: string }> = {
  draft: { label: 'مسودة', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  ready: { label: 'جاهزة للرفع', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  submitted: { label: 'تم الإبلاغ/الرفع', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  rejected: { label: 'مرفوضة', cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
};

export const EInvoiceView: React.FC = () => {
  const { settings, invoices, isManager, pushToast } = useWarehouse();
  const { eInvoices, createEInvoice, updateEInvoiceStatus, deleteEInvoice } = useErp();

  const completedSales = useMemo(
    () => invoices.filter((i) => i.status === 'completed' && i.type === 'sale'),
    [invoices]
  );

  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [standard, setStandard] = useState<EInvoiceStandard>('ZATCA');
  const [sellerName, setSellerName] = useState(settings.businessName || 'RaHaF_Soft');
  const [sellerTaxNumber, setSellerTaxNumber] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerTaxNumber, setBuyerTaxNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const [previewRec, setPreviewRec] = useState<EInvoiceRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const [search, setSearch] = useState('');
  const [stdFilter, setStdFilter] = useState<'all' | EInvoiceStandard>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EInvoiceStatus>('all');

  useEffect(() => {
    if (!sellerName && settings.businessName) {
      setSellerName(settings.businessName);
    }
  }, [settings.businessName, sellerName]);

  useEffect(() => {
    const inv = completedSales.find((i) => i.id === selectedInvoiceId);
    if (inv && !buyerName) {
      setBuyerName(inv.customerName || '');
    }
  }, [selectedInvoiceId, completedSales, buyerName]);

  useEffect(() => {
    let active = true;
    if (!previewRec?.tlvQrBase64) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(previewRec.tlvQrBase64, { width: 220, margin: 1 })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [previewRec]);

  const filteredEInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return eInvoices.filter((rec) => {
      if (stdFilter !== 'all' && rec.standard !== stdFilter) return false;
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
      if (!q) return true;
      return (
        rec.invoiceNumber.toLowerCase().includes(q) ||
        (rec.buyerName || '').toLowerCase().includes(q) ||
        (rec.uuid || '').toLowerCase().includes(q)
      );
    });
  }, [eInvoices, search, stdFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = eInvoices.length;
    const ready = eInvoices.filter((e) => e.status === 'ready').length;
    const submitted = eInvoices.filter((e) => e.status === 'submitted').length;
    return { total, ready, submitted };
  }, [eInvoices]);

  const handleExportEInvoices = () => {
    if (filteredEInvoices.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد فواتير إلكترونية مطابقة للتصدير.', 'warning');
      return;
    }
    exportEInvoicesToExcel(
      filteredEInvoices.map((rec) => ({
        invoiceNumber: rec.invoiceNumber,
        standard: rec.standard,
        buyerName: rec.buyerName || '',
        buyerTaxNumber: rec.buyerTaxNumber || '',
        totalAmount: rec.totalAmount,
        currency: rec.currency,
        issueDate: rec.issueDate,
        statusLabel: STATUS_META[rec.status].label,
        uuid: rec.uuid,
      }))
    );
    pushToast('تم التصدير', 'تم تنزيل سجل الفواتير الإلكترونية بصيغة Excel.', 'success');
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const inv = completedSales.find((i) => i.id === selectedInvoiceId);
    if (!inv) {
      pushToast('اختر فاتورة', 'يرجى اختيار فاتورة مبيعات مكتملة لتوليد الفاتورة الإلكترونية.', 'warning');
      return;
    }
    if (!sellerName.trim()) {
      pushToast('بيانات ناقصة', 'أدخل اسم المنشأة / البائع.', 'warning');
      return;
    }
    setBusy(true);
    try {
      const created = await createEInvoice({
        invoice: inv,
        standard,
        sellerName,
        sellerTaxNumber,
        buyerName: buyerName || inv.customerName,
        buyerTaxNumber,
        currency: mapCurrencyToIso(settings.currency),
        notes,
      });
      if (created) {
        setPreviewRec(created);
        setSelectedInvoiceId('');
        setBuyerName('');
        setBuyerTaxNumber('');
        setNotes('');
      }
    } catch {
      // handled in context
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (txt: string, label: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      pushToast('تم النسخ', `تم نسخ ${label}.`, 'success');
    } catch {
      pushToast('تعذر النسخ', 'يرجى النسخ يدوياً.', 'warning');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 flex items-start gap-3">
        <Info className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed text-indigo-950 dark:text-indigo-200">
          <p className="font-bold">تنويه مهم حول الربط الحكومي المباشر</p>
          <p className="mt-1">
            تقوم هذه الوحدة بتجهيز حزم الفاتورة الإلكترونية بالكامل محلياً: توليد رمز <strong>QR بصيغة TLV Base64</strong> الفعلي (المرحلة الأولى)، بصمة التشفير <strong>SHA-256</strong>، المعرف الفريد <strong>UUID</strong>، وتصدير ملفات <strong>UBL XML / JSON</strong> جاهزة. أما الإرسال والاعتماد الفوري لدى بوابة الزكاة والضريبة (ZATCA) أو مصلحة الضرائب المصرية (ETA) فيتطلب شهادة التوقيع الإلكتروني ومفاتيح الربط الرسمية المسجلة باسم كل منشأة.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">إجمالي الفواتير المجهزة</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">{stats.total}</p>
          </div>
          <ReceiptText className="h-8 w-8 text-indigo-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">جاهزة للتصدير والرفع</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-amber-600 dark:text-amber-400">{stats.ready}</p>
          </div>
          <ShieldCheck className="h-8 w-8 text-amber-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">موسومة كمرفوعة / مبلغة</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-600 dark:text-emerald-400">{stats.submitted}</p>
          </div>
          <CheckCircle2 className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>
      </div>

      {isManager && (
        <form
          onSubmit={handleGenerate}
          className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <QrCode className="h-4 w-4 text-accent" />
            تجهيز فاتورة إلكترونية من فاتورة مبيعات
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <select
              value={selectedInvoiceId}
              onChange={(e) => {
                setSelectedInvoiceId(e.target.value);
                const found = completedSales.find((i) => i.id === e.target.value);
                if (found) setBuyerName(found.customerName || '');
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
            >
              <option value="">اختر فاتورة مبيعات مكتملة *</option>
              {completedSales.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoiceNumber} — {inv.customerName || 'عميل نقدي'} — {inv.total.toLocaleString('en-US')}
                </option>
              ))}
            </select>
            <select
              value={standard}
              onChange={(e) => setStandard(e.target.value as EInvoiceStandard)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
            >
              {(Object.keys(STANDARD_LABELS) as EInvoiceStandard[]).map((k) => (
                <option key={k} value={k}>
                  {STANDARD_LABELS[k]}
                </option>
              ))}
            </select>
            <input
              value={sellerName}
              onChange={(e) => setSellerName(e.target.value)}
              placeholder="اسم المنشأة / البائع *"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
            />
            <input
              value={sellerTaxNumber}
              onChange={(e) => setSellerTaxNumber(e.target.value)}
              placeholder="الرقم الضريبي للبائع"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
            />
            <input
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              placeholder="اسم المشتري / العميل"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
            />
            <input
              value={buyerTaxNumber}
              onChange={(e) => setBuyerTaxNumber(e.target.value)}
              placeholder="الرقم الضريبي للمشتري (اختياري)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات إضافية"
              className="sm:col-span-2 lg:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'جارٍ التجهيز...' : 'توليد الفاتورة الإلكترونية ورمز QR'}
          </button>
        </form>
      )}

      <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">سجل الفواتير الإلكترونية</h3>
            <span className="text-xs text-slate-500 font-mono-num">({filteredEInvoices.length})</span>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث برقم الفاتورة أو العميل..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs"
              />
            </div>
            <select
              value={stdFilter}
              onChange={(e) => setStdFilter(e.target.value as 'all' | EInvoiceStandard)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
            >
              <option value="all">كل المعايير</option>
              <option value="ZATCA">ZATCA</option>
              <option value="ETA">ETA</option>
              <option value="GENERIC_UBL">UBL 2.1</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | EInvoiceStatus)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
            >
              <option value="all">كل الحالات</option>
              <option value="draft">مسودة</option>
              <option value="ready">جاهزة للرفع</option>
              <option value="submitted">تم الإبلاغ/الرفع</option>
              <option value="rejected">مرفوضة</option>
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
              onClick={handleExportEInvoices}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              تصدير Excel
            </button>
          </div>
        </div>
        {filteredEInvoices.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            لا توجد فواتير إلكترونية مطابقة.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">رقم الفاتورة</th>
                  <th className="px-4 py-3 font-semibold">المعيار</th>
                  <th className="px-4 py-3 font-semibold">العميل</th>
                  <th className="px-4 py-3 font-semibold">الإجمالي</th>
                  <th className="px-4 py-3 font-semibold">التاريخ</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  <th className="no-print px-4 py-3 font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEInvoices.map((rec) => {
                  const meta = STATUS_META[rec.status];
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono-num font-semibold text-slate-900 dark:text-white">
                        {rec.invoiceNumber}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-slate-600 dark:text-slate-300">
                        {rec.standard}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{rec.buyerName || '-'}</td>
                      <td className="px-4 py-3 font-mono-num font-semibold">
                        {rec.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} {rec.currency}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-slate-500">{rec.issueDate}</td>
                      <td className="px-4 py-3">
                        {isManager ? (
                          <select
                            value={rec.status}
                            onChange={(e) => updateEInvoiceStatus(rec.id, e.target.value as EInvoiceStatus)}
                            className={`rounded-md px-2 py-1 text-xs font-semibold border-0 cursor-pointer ${meta.cls}`}
                          >
                            <option value="draft">مسودة</option>
                            <option value="ready">جاهزة للرفع</option>
                            <option value="submitted">تم الإبلاغ/الرفع</option>
                            <option value="rejected">مرفوضة</option>
                          </select>
                        ) : (
                          <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold ${meta.cls}`}>
                            {meta.label}
                          </span>
                        )}
                      </td>
                      <td className="no-print px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewRec(rec)}
                            title="عرض QR والتفاصيل"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <QrCode className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadTextFile(
                                `einvoice-${rec.invoiceNumber}.xml`,
                                buildEInvoiceXml(rec),
                                'application/xml;charset=utf-8'
                              )
                            }
                            title="تحميل XML"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                          >
                            <FileCode2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadTextFile(
                                `einvoice-${rec.invoiceNumber}.json`,
                                buildEInvoiceJson(rec),
                                'application/json;charset=utf-8'
                              )
                            }
                            title="تحميل JSON"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                          >
                            <FileJson className="h-4 w-4" />
                          </button>
                          {isManager && (
                            <button
                              type="button"
                              onClick={() => deleteEInvoice(rec.id)}
                              title="حذف"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-4 w-4" />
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

      {previewRec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" dir="rtl">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1525] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  معاينة الفاتورة الإلكترونية #{previewRec.invoiceNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{STANDARD_LABELS[previewRec.standard]}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRec(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {qrDataUrl && (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-4">
                <img src={qrDataUrl} alt="ZATCA TLV QR" className="w-44 h-44" />
                <p className="mt-2 text-[11px] text-slate-500">رمز QR قياسي مشفر بصيغة TLV Base64</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] p-3">
                <p className="text-slate-500">البائع</p>
                <p className="font-semibold mt-0.5 text-slate-900 dark:text-white">{previewRec.sellerName}</p>
                <p className="font-mono-num text-slate-500 mt-0.5">{previewRec.sellerTaxNumber || 'بدون رقم ضريبي'}</p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] p-3">
                <p className="text-slate-500">المشتري</p>
                <p className="font-semibold mt-0.5 text-slate-900 dark:text-white">{previewRec.buyerName || '-'}</p>
                <p className="font-mono-num text-slate-500 mt-0.5">{previewRec.buyerTaxNumber || 'بدون رقم ضريبي'}</p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-[#13101C] px-3 py-2 gap-2">
                <div className="min-w-0">
                  <p className="text-slate-500">UUID</p>
                  <p className="font-mono-num truncate text-slate-800 dark:text-slate-200" dir="ltr">{previewRec.uuid}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(previewRec.uuid, 'UUID')}
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-[#13101C] px-3 py-2 gap-2">
                <div className="min-w-0">
                  <p className="text-slate-500">بصمة SHA-256</p>
                  <p className="font-mono-num truncate text-slate-800 dark:text-slate-200" dir="ltr">{previewRec.hashHex}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(previewRec.hashHex, 'SHA-256')}
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-[#13101C] px-3 py-2 gap-2">
                <div className="min-w-0">
                  <p className="text-slate-500">TLV Base64</p>
                  <p className="font-mono-num truncate text-slate-800 dark:text-slate-200" dir="ltr">{previewRec.tlvQrBase64}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(previewRec.tlvQrBase64, 'TLV Base64')}
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `einvoice-${previewRec.invoiceNumber}.xml`,
                    buildEInvoiceXml(previewRec),
                    'application/xml;charset=utf-8'
                  )
                }
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-sidebar text-white px-4 py-2 text-xs font-semibold"
              >
                <Download className="h-4 w-4" />
                تنزيل XML (UBL)
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `einvoice-${previewRec.invoiceNumber}.json`,
                    buildEInvoiceJson(previewRec),
                    'application/json;charset=utf-8'
                  )
                }
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <FileJson className="h-4 w-4" />
                تنزيل JSON
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
