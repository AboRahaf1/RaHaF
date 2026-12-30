import React from 'react';
import { MessageCircle, Printer, ShieldCheck, X } from 'lucide-react';
import type { WarrantyStatus, WarrantyTicketRecord, WorkspaceSettings } from '../types';

interface Props {
  ticket: WarrantyTicketRecord | null;
  settings: WorkspaceSettings;
  onClose: () => void;
}

const STATUS_LABELS: Record<WarrantyStatus, string> = {
  received: 'مستلم',
  diagnosing: 'قيد الفحص',
  repairing: 'قيد الصيانة',
  ready: 'جاهز للتسليم',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

function sanitizePhone(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

export const WarrantyPrintModal: React.FC<Props> = ({ ticket, settings, onClose }) => {
  if (!ticket) return null;

  const cur = settings.currency || 'ج.م';
  const waPhone = sanitizePhone(ticket.phone || '');
  const statusLabel = STATUS_LABELS[ticket.status] || ticket.status;

  const waText = [
    `*${settings.businessName}*`,
    `إيصال صيانة / ضمان: ${ticket.ticketNumber}`,
    `العميل: ${ticket.customerName}`,
    `الجهاز: ${ticket.productName}${ticket.serialNumber ? ` (S/N: ${ticket.serialNumber})` : ''}`,
    `الحالة الحالية: *${statusLabel}*`,
    `العطل المسجل: ${ticket.issue}`,
    ticket.estimatedCost > 0
      ? `التكلفة التقديرية: ${ticket.estimatedCost.toLocaleString('en-US')} ${cur}`
      : '',
    ticket.notes ? `ملاحظات: ${ticket.notes}` : '',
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
            إيصال استلام صيانة — {ticket.ticketNumber}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              إشعار واتساب
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة الإيصال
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

        <div className="print-area mx-auto bg-white text-slate-900 p-6 rounded-lg border-2 border-slate-800 space-y-4 text-xs">
          <div className="flex items-start justify-between gap-4 border-b border-slate-300 pb-4">
            <div>
              <h2 className="text-xl font-extrabold">{settings.businessName}</h2>
              {settings.businessAddress && <p className="text-slate-600 mt-1">{settings.businessAddress}</p>}
              {settings.businessPhone && <p className="font-mono-num text-slate-600">{settings.businessPhone}</p>}
            </div>
            <div className="text-left">
              <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-3 py-1 text-sm font-extrabold text-slate-900">
                <ShieldCheck className="h-4 w-4" />
                إيصال صيانة / ضمان
              </div>
              <p className="font-mono-num font-bold mt-2 text-sm">{ticket.ticketNumber}</p>
              <p className="font-mono-num text-slate-600">{ticket.dateKey}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 border border-slate-200 p-3">
            <div>
              <span className="text-slate-500 block">العميل</span>
              <span className="font-bold text-sm">{ticket.customerName}</span>
            </div>
            <div>
              <span className="text-slate-500 block">رقم الهاتف</span>
              <span className="font-mono-num font-semibold" dir="ltr">{ticket.phone || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">الجهاز / المنتج</span>
              <span className="font-bold">{ticket.productName}</span>
            </div>
            <div>
              <span className="text-slate-500 block">الرقم التسلسلي (S/N)</span>
              <span className="font-mono-num font-semibold">{ticket.serialNumber || 'بدون سيريال'}</span>
            </div>
          </div>

          <div className="space-y-2 border-t border-b border-dashed border-slate-300 py-3">
            <div className="flex justify-between gap-4">
              <span className="text-slate-600">حالة التذكرة:</span>
              <span className="font-bold">{statusLabel}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-600">تاريخ انتهاء الضمان:</span>
              <span className="font-mono-num font-semibold">{ticket.warrantyExpiry || 'غير محدد'}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-600">التكلفة التقديرية:</span>
              <span className="font-mono-num font-bold text-sm">
                {Number(ticket.estimatedCost || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} {cur}
              </span>
            </div>
            <div className="pt-1">
              <span className="text-slate-600 block mb-1">وصف العطل المسجل:</span>
              <p className="font-semibold bg-slate-50 border border-slate-200 rounded p-2">{ticket.issue}</p>
            </div>
            {ticket.notes && (
              <div>
                <span className="text-slate-600 block mb-1">ملاحظات / ملحقات مستلمة:</span>
                <p className="text-slate-700">{ticket.notes}</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-8 pt-6 text-center text-slate-600">
            <div className="border-t border-slate-400 pt-2">توقيع العميل بالموافقة والاستلام</div>
            <div className="border-t border-slate-400 pt-2">توقيع وختم قسم الصيانة</div>
          </div>
        </div>
      </div>
    </div>
  );
};
