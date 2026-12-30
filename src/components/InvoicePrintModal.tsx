import React, { useEffect, useState } from 'react';
import { MessageCircle, Printer, Truck, X } from 'lucide-react';
import type { Invoice, PrinterPaper, WorkspaceSettings } from '../types';
import { decryptText } from '../lib/encryption';
import { BarcodeCanvas } from './BarcodeCanvas';

interface Props {
  invoice: Invoice | null;
  settings: WorkspaceSettings;
  onClose: () => void;
}

type DocMode = 'invoice' | 'delivery';

function sanitizePhoneForWhatsApp(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

export const InvoicePrintModal: React.FC<Props> = ({ invoice, settings, onClose }) => {
  const [paper, setPaper] = useState<PrinterPaper>(settings.printerPaper || '80mm');
  const [docMode, setDocMode] = useState<DocMode>('invoice');
  const [decryptedContact, setDecryptedContact] = useState('');

  useEffect(() => {
    setPaper(settings.printerPaper || '80mm');
  }, [settings.printerPaper]);

  useEffect(() => {
    setDocMode('invoice');
  }, [invoice?.id]);

  useEffect(() => {
    if (!invoice?.encryptedContact) {
      setDecryptedContact('');
      return;
    }
    decryptText(invoice.encryptedContact).then(setDecryptedContact);
  }, [invoice?.encryptedContact]);

  if (!invoice) return null;

  const widthClass =
    paper === '58mm' ? 'max-w-[260px]' : paper === '80mm' ? 'max-w-[340px]' : 'max-w-[700px]';

  const cur = settings.currency || 'ج.م';
  const waPhone = sanitizePhoneForWhatsApp(decryptedContact);
  const waLines = [
    `*${settings.businessName}*`,
    `${docMode === 'delivery' ? 'إذن تسليم مخزني' : invoice.type === 'sale' ? 'فاتورة مبيعات' : 'فاتورة مشتريات'}: ${invoice.invoiceNumber}`,
    `التاريخ: ${invoice.dateKey}`,
    `العميل/المورد: ${invoice.customerName || 'نقدي'}`,
    '------------------',
    ...invoice.items.map((it) =>
      docMode === 'delivery'
        ? `• ${it.name} — الكمية: ${it.quantity}`
        : `• ${it.name} (${it.quantity} × ${it.unitPrice}) = ${it.lineTotal} ${cur}`
    ),
    ...(docMode === 'invoice'
      ? [
          '------------------',
          invoice.discount > 0 ? `الخصم: ${invoice.discount} ${cur}` : '',
          invoice.tax > 0 ? `الضريبة: ${invoice.tax} ${cur}` : '',
          `*الإجمالي النهائي: ${invoice.total} ${cur}*`,
        ].filter(Boolean)
      : []),
    settings.invoiceFooter ? `\n${settings.invoiceFooter}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappHref = waPhone.length >= 8
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waLines)}`
    : `https://wa.me/?text=${encodeURIComponent(waLines)}`;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto" dir="rtl">
      <div className="w-full max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {docMode === 'delivery' ? 'إذن تسليم مخزني' : 'معاينة وطباعة الفاتورة'} — {invoice.invoiceNumber}
            </h3>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#0D0B14] p-1">
              <button
                type="button"
                onClick={() => setDocMode('invoice')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition whitespace-nowrap ${
                  docMode === 'invoice'
                    ? 'bg-white dark:bg-[#272138] text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                فاتورة مالية
              </button>
              <button
                type="button"
                onClick={() => setDocMode('delivery')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition whitespace-nowrap ${
                  docMode === 'delivery'
                    ? 'bg-white dark:bg-[#272138] text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Truck className="h-3 w-3" />
                إذن تسليم
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#0D0B14] p-1">
              {(['80mm', '58mm', 'A4'] as PrinterPaper[]).map((size) => (
                <button
                  key={size}
                  onClick={() => setPaper(size)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition whitespace-nowrap ${
                    paper === size
                      ? 'bg-white dark:bg-[#272138] text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {size === 'A4' ? 'ورق A4' : `حراري ${size}`}
                </button>
              ))}
            </div>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" />
              واتساب
            </a>
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4" />
              طباعة الآن
            </button>
            <button
              onClick={onClose}
              aria-label="إغلاق"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex justify-center bg-slate-100 dark:bg-[#0D0B14] p-4 rounded-lg overflow-auto max-h-[70vh]">
          <div
            className={`w-full ${widthClass} bg-white text-slate-900 p-5 border border-slate-200 rounded-md text-xs`}
            dir="rtl"
          >
            <div className="text-center border-b border-dashed border-slate-300 pb-3">
              <h2 className="text-base font-bold">{settings.businessName}</h2>
              {settings.businessAddress && (
                <p className="mt-1 text-slate-600">{settings.businessAddress}</p>
              )}
              {settings.businessPhone && (
                <p className="mt-0.5 text-slate-600 font-mono-num">{settings.businessPhone}</p>
              )}
              <p className="mt-2 font-bold">
                {docMode === 'delivery'
                  ? invoice.type === 'sale'
                    ? 'إذن تسليم بضاعة (بدون أسعار)'
                    : 'سند استلام مخزني (بدون أسعار)'
                  : invoice.type === 'sale'
                  ? 'فاتورة مبيعات'
                  : 'فاتورة مشتريات / توريد'}
              </p>
            </div>

            <div className="mt-3 space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3">
              <div className="flex justify-between">
                <span className="text-slate-500">رقم المستند:</span>
                <span className="font-mono-num font-semibold">{invoice.invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">التاريخ:</span>
                <span className="font-mono-num">{invoice.dateKey}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{invoice.type === 'sale' ? 'العميل:' : 'المورد:'}</span>
                <span>{invoice.customerName || 'نقدي'}</span>
              </div>
              {decryptedContact && (
                <div className="flex justify-between">
                  <span className="text-slate-500">بيانات التواصل:</span>
                  <span className="font-mono-num">{decryptedContact}</span>
                </div>
              )}
              {docMode === 'invoice' && (
                <div className="flex justify-between">
                  <span className="text-slate-500">طريقة الدفع:</span>
                  <span>
                    {invoice.paymentMethod === 'cash'
                      ? 'نقدي'
                      : invoice.paymentMethod === 'card'
                      ? 'بطاقة'
                      : invoice.paymentMethod === 'transfer'
                      ? 'تحويل'
                      : 'آجل'}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">المسؤول:</span>
                <span>{invoice.createdByName}</span>
              </div>
            </div>

            <table className="w-full mt-3 text-[11px]">
              <thead>
                <tr className="border-b border-slate-300 text-slate-600">
                  <th className="py-1.5 text-right font-semibold">الصنف</th>
                  <th className="py-1.5 text-center font-semibold">الكمية</th>
                  {docMode === 'invoice' ? (
                    <>
                      <th className="py-1.5 text-left font-semibold">السعر</th>
                      <th className="py-1.5 text-left font-semibold">الإجمالي</th>
                    </>
                  ) : (
                    <th className="py-1.5 text-center font-semibold">تم الاستلام</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, idx) => (
                  <tr key={idx} className="border-b border-dashed border-slate-200">
                    <td className="py-1.5 text-right font-medium">{item.name}</td>
                    <td className="py-1.5 text-center font-mono-num font-bold">{item.quantity}</td>
                    {docMode === 'invoice' ? (
                      <>
                        <td className="py-1.5 text-left font-mono-num">{item.unitPrice.toLocaleString('en-US')}</td>
                        <td className="py-1.5 text-left font-mono-num font-semibold">{item.lineTotal.toLocaleString('en-US')}</td>
                      </>
                    ) : (
                      <td className="py-1.5 text-center">☐</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {docMode === 'invoice' ? (
              <div className="mt-3 pt-2 border-t border-slate-300 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">المجموع الفرعي</span>
                  <span className="font-mono-num">{invoice.subtotal.toLocaleString('en-US')} {cur}</span>
                </div>
                {invoice.discount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">الخصم</span>
                    <span className="font-mono-num">- {invoice.discount.toLocaleString('en-US')} {cur}</span>
                  </div>
                )}
                {invoice.tax > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">الضريبة</span>
                    <span className="font-mono-num">{invoice.tax.toLocaleString('en-US')} {cur}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1.5 border-t border-slate-900">
                  <span>الإجمالي النهائي</span>
                  <span className="font-mono-num">{invoice.total.toLocaleString('en-US')} {cur}</span>
                </div>
              </div>
            ) : (
              <div className="mt-5 pt-3 border-t border-dashed border-slate-300 grid grid-cols-2 gap-4 text-[10px] text-center text-slate-600">
                <div>
                  <p className="font-semibold">توقيع أمين المخزن</p>
                  <div className="mt-6 border-b border-slate-400" />
                </div>
                <div>
                  <p className="font-semibold">توقيع المستلم</p>
                  <div className="mt-6 border-b border-slate-400" />
                </div>
              </div>
            )}

            {invoice.notes && (
              <p className="mt-3 text-[10px] text-slate-500 border-t border-dashed border-slate-200 pt-2">
                ملاحظات: {invoice.notes}
              </p>
            )}

            <div className="mt-4 flex flex-col items-center">
              <BarcodeCanvas value={invoice.invoiceNumber} height={38} width={1.4} displayValue={false} />
              {settings.invoiceFooter && docMode === 'invoice' && (
                <p className="mt-2 text-center text-[10px] text-slate-600">{settings.invoiceFooter}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
