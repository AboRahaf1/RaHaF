import React from 'react';
import { MessageCircle, Printer, X } from 'lucide-react';
import type { LedgerPayment, PaymentMethod, WorkspaceSettings } from '../types';

interface Props {
  payment: LedgerPayment | null;
  settings: WorkspaceSettings;
  contactPhone?: string;
  onClose: () => void;
}

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'نقدي',
  card: 'بطاقة',
  transfer: 'تحويل بنكي',
  credit: 'آجل',
};

function sanitizePhone(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

export const VoucherPrintModal: React.FC<Props> = ({
  payment,
  settings,
  contactPhone = '',
  onClose,
}) => {
  if (!payment) return null;

  const cur = settings.currency || 'ج.م';
  const isReceipt = payment.type === 'receipt';
  const title = isReceipt ? 'سند قبض مالي' : 'سند صرف مالي';
  const partyLabel = isReceipt ? 'استلمنا من السيد / السادة' : 'صرفنا إلى السيد / السادة';
  const voucherRef = payment.reference || payment.id.slice(0, 8).toUpperCase();

  const waPhone = sanitizePhone(contactPhone);
  const waText = [
    `*${settings.businessName}*`,
    title,
    `المرجع: ${voucherRef}`,
    `التاريخ: ${payment.dateKey}`,
    `الجهة: ${payment.contactName}`,
    `*المبلغ: ${payment.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} ${cur}*`,
    `طريقة الدفع: ${METHOD_LABELS[payment.paymentMethod] || payment.paymentMethod}`,
    payment.notes ? `البيان: ${payment.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappHref =
    waPhone.length >= 8
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waText)}`
      : `https://wa.me/?text=${encodeURIComponent(waText)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
      dir="rtl"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {title} — {voucherRef}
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
              طباعة السند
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

        <div className="print-area mx-auto bg-white text-slate-900 p-6 rounded-lg border-2 border-slate-800 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-slate-300 pb-4">
            <div>
              <h2 className="text-xl font-extrabold">{settings.businessName}</h2>
              {settings.businessAddress && <p className="text-xs text-slate-600 mt-1">{settings.businessAddress}</p>}
              {settings.businessPhone && <p className="text-xs font-mono-num text-slate-600">{settings.businessPhone}</p>}
            </div>
            <div className="text-left">
              <span
                className={`inline-block rounded-md px-3 py-1 text-sm font-extrabold ${
                  isReceipt ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                }`}
              >
                {title}
              </span>
              <p className="text-xs font-mono-num font-bold mt-2">رقم: {voucherRef}</p>
              <p className="text-xs font-mono-num text-slate-600">التاريخ: {payment.dateKey}</p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-100 border border-slate-300 px-4 py-3">
            <span className="text-sm font-bold text-slate-700">المبلغ:</span>
            <span className="text-2xl font-extrabold font-mono-num text-slate-900">
              {payment.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}
            </span>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between gap-4 border-b border-dashed border-slate-300 pb-2">
              <span className="text-slate-600">{partyLabel}:</span>
              <span className="font-bold">{payment.contactName}</span>
            </div>
            <div className="flex justify-between gap-4 border-b border-dashed border-slate-300 pb-2">
              <span className="text-slate-600">طريقة الدفع:</span>
              <span className="font-semibold">{METHOD_LABELS[payment.paymentMethod] || payment.paymentMethod}</span>
            </div>
            <div className="flex justify-between gap-4 border-b border-dashed border-slate-300 pb-2">
              <span className="text-slate-600">وذلك عن / البيان:</span>
              <span className="font-semibold">{payment.notes || 'دفعة على الحساب'}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs text-slate-600">
            <div className="border-t border-slate-400 pt-2">المُستلم</div>
            <div className="border-t border-slate-400 pt-2">المحاسب / الكاشير</div>
            <div className="border-t border-slate-400 pt-2">توقيع واعتماد المدير</div>
          </div>
        </div>
      </div>
    </div>
  );
};
