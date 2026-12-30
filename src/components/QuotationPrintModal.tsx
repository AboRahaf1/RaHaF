import React from 'react';
import { MessageCircle, Printer, X } from 'lucide-react';
import type { QuotationRecord, WorkspaceSettings } from '../types';

interface Props {
  quotation: QuotationRecord | null;
  settings: WorkspaceSettings;
  partyPhone?: string;
  onClose: () => void;
}

function sanitizePhone(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

const STATUS_LABELS: Record<QuotationRecord['status'], string> = {
  draft: 'مسودة',
  sent: 'مُرسل',
  accepted: 'معتمد',
  rejected: 'مرفوض',
  converted: 'محوّل لفاتورة',
};

export const QuotationPrintModal: React.FC<Props> = ({
  quotation,
  settings,
  partyPhone = '',
  onClose,
}) => {
  if (!quotation) return null;

  const cur = settings.currency || 'ج.م';
  const isQuote = quotation.kind === 'sale_quote';
  const docTitle = isQuote ? 'عرض سعر' : 'أمر شراء';
  const partyLabel = isQuote ? 'العميل' : 'المورد';

  const waPhone = sanitizePhone(partyPhone);
  const waLines = [
    `*${settings.businessName}*`,
    `${docTitle}: ${quotation.quoteNumber}`,
    `التاريخ: ${quotation.dateKey}`,
    `صالح حتى: ${quotation.validUntil}`,
    `${partyLabel}: ${quotation.partyName}`,
    '------------------',
    ...quotation.items.map(
      (it) => `• ${it.name} (${it.quantity} × ${it.unitPrice}) = ${it.lineTotal} ${cur}`
    ),
    '------------------',
    quotation.discount > 0 ? `الخصم: ${quotation.discount} ${cur}` : '',
    quotation.tax > 0 ? `الضريبة: ${quotation.tax} ${cur}` : '',
    `*الإجمالي النهائي: ${quotation.total.toLocaleString('en-US', { minimumFractionDigits: 2 })} ${cur}*`,
    quotation.notes ? `ملاحظات: ${quotation.notes}` : '',
    settings.invoiceFooter ? `\n${settings.invoiceFooter}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappHref =
    waPhone.length >= 8
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waLines)}`
      : `https://wa.me/?text=${encodeURIComponent(waLines)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
      dir="rtl"
    >
      <div className="w-full max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            معاينة وطباعة {docTitle} — {quotation.quoteNumber}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              إرسال واتساب
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة A4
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

        <div className="print-area mx-auto max-w-[700px] bg-white text-slate-900 p-6 rounded-lg border border-slate-200 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">{settings.businessName}</h2>
              {settings.businessAddress && (
                <p className="text-xs text-slate-600 mt-1">{settings.businessAddress}</p>
              )}
              {settings.businessPhone && (
                <p className="text-xs font-mono-num text-slate-600">{settings.businessPhone}</p>
              )}
            </div>
            <div className="text-left">
              <p className="text-lg font-extrabold text-slate-900">{docTitle}</p>
              <p className="text-xs font-mono-num font-bold text-slate-700 mt-1">
                {quotation.quoteNumber}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{STATUS_LABELS[quotation.status]}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div>
              <span className="text-slate-500 block">{partyLabel}</span>
              <span className="font-bold text-slate-900">{quotation.partyName}</span>
            </div>
            <div>
              <span className="text-slate-500 block">تاريخ الإصدار</span>
              <span className="font-mono-num font-semibold text-slate-900">{quotation.dateKey}</span>
            </div>
            <div>
              <span className="text-slate-500 block">صالح حتى</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {quotation.validUntil}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">بواسطة</span>
              <span className="font-semibold text-slate-900">{quotation.createdByName || '—'}</span>
            </div>
          </div>

          <table className="w-full text-xs text-right border border-slate-200 border-collapse">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="border border-slate-200 px-3 py-2">#</th>
                <th className="border border-slate-200 px-3 py-2">الصنف</th>
                <th className="border border-slate-200 px-3 py-2">الكمية</th>
                <th className="border border-slate-200 px-3 py-2">سعر الوحدة</th>
                <th className="border border-slate-200 px-3 py-2">الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              {quotation.items.map((it, idx) => (
                <tr key={`${it.productId}-${idx}`}>
                  <td className="border border-slate-200 px-3 py-2 font-mono-num">{idx + 1}</td>
                  <td className="border border-slate-200 px-3 py-2 font-semibold">{it.name}</td>
                  <td className="border border-slate-200 px-3 py-2 font-mono-num">{it.quantity}</td>
                  <td className="border border-slate-200 px-3 py-2 font-mono-num">
                    {it.unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}
                  </td>
                  <td className="border border-slate-200 px-3 py-2 font-mono-num font-bold">
                    {it.lineTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-end">
            <div className="w-full max-w-[260px] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">الإجمالي الفرعي</span>
                <span className="font-mono-num font-semibold">
                  {quotation.subtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}
                </span>
              </div>
              {quotation.discount > 0 && (
                <div className="flex justify-between text-red-700">
                  <span>الخصم</span>
                  <span className="font-mono-num font-semibold">
                    -{quotation.discount.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}
                  </span>
                </div>
              )}
              {quotation.tax > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600">الضريبة</span>
                  <span className="font-mono-num font-semibold">
                    +{quotation.tax.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-extrabold">
                <span>الإجمالي النهائي</span>
                <span className="font-mono-num">
                  {quotation.total.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}
                </span>
              </div>
            </div>
          </div>

          {quotation.notes && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
              <span className="font-bold block mb-1">الشروط والملاحظات:</span>
              {quotation.notes}
            </div>
          )}

          <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs text-slate-600">
            <div>
              <div className="border-t border-slate-400 pt-2">
                {isQuote ? 'توقيع وختم الشركة' : 'توقيع مسؤول المشتريات'}
              </div>
            </div>
            <div>
              <div className="border-t border-slate-400 pt-2">
                {isQuote ? 'موافقة وتوقيع العميل' : 'تأكيد وتوقيع المورد'}
              </div>
            </div>
          </div>

          {settings.invoiceFooter && (
            <p className="text-center text-[11px] text-slate-500 pt-2 border-t border-dashed border-slate-300">
              {settings.invoiceFooter}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
