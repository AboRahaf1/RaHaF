import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  QrCode,
  RefreshCw,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../lib/hooks';

interface Props {
  compact?: boolean;
  variant?: 'default' | 'sidebar' | 'primary' | 'outline';
  label?: string;
  customUrl?: string;
  modalTitle?: string;
  modalSubtitle?: string;
  iconOnly?: boolean;
}

export const PWAInstallButton: React.FC<Props> = ({
  compact = false,
  variant = 'default',
  label = 'تحميل على الموبايل',
  customUrl,
  modalTitle = 'تحميل تطبيق الموبايل',
  modalSubtitle = 'مرتبط مباشرة بنفس قاعدة بيانات البرنامج',
  iconOnly = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [open, setOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const appUrl = useMemo(() => {
    if (customUrl) return customUrl;
    if (typeof window === 'undefined') return '';
    return window.location.origin;
  }, [customUrl]);

  useEffect(() => {
    if (!open || !appUrl) return;
    let active = true;
    QRCode.toDataURL(appUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#26183D',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, appUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleCopyLink = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = appUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    if (!appUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'RaHaF_Soft - تطبيق الموبايل',
          text: 'حمّل تطبيق RaHaF_Soft على الموبايل لمتابعة المخزون والمبيعات لحظياً مع نفس حساب البرنامج:',
          url: appUrl,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back silently
      }
    }
    await handleCopyLink();
  };

  const handleDownloadQR = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = 'RaHaF_Soft-mobile-qr.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const buttonClass =
    variant === 'sidebar'
      ? 'w-full flex items-center justify-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 px-3 py-2 text-xs font-medium text-white transition cursor-pointer whitespace-nowrap'
      : variant === 'outline'
      ? 'w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] hover:bg-slate-50 dark:hover:bg-[#1E192B] px-5 py-3 text-sm font-medium text-slate-800 dark:text-slate-100 transition cursor-pointer whitespace-nowrap'
      : variant === 'primary'
      ? 'w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:opacity-95 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer whitespace-nowrap'
      : compact
      ? 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1E192B] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#272138] transition cursor-pointer whitespace-nowrap shrink-0'
      : 'inline-flex items-center gap-2 rounded-lg bg-accent hover:opacity-95 px-4 py-2 text-sm font-medium text-white transition cursor-pointer whitespace-nowrap shrink-0';

  const modal = open ? (
    <div
      className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      dir="rtl"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Smartphone className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                {modalTitle}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {modalSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="إغلاق"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
          <RefreshCw className="h-4 w-4 shrink-0" />
          <span>
            كل عملية بيع أو قراءة باركود أو فاتورة أو تنبيه نفاذ مخزون تتزامن لحظياً بين الموبايل والكمبيوتر داخل مساحة البيانات المستقلة الخاصة بالعميل.
          </span>
        </div>

        {isInstallable && !isInstalled && !customUrl && (
          <button
            type="button"
            onClick={install}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:opacity-95 py-2.5 px-4 text-sm font-semibold text-white transition cursor-pointer"
          >
            <Download className="h-4 w-4" />
            تثبيت التطبيق الآن على هذا الجهاز
          </button>
        )}

        {/* QR Code Card (stays bright white for reliable scanning in dark mode) */}
        <div className="mt-4 flex flex-col items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D0B14] p-4">
          <div className="rounded-xl border border-slate-200 bg-white p-2.5">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="رمز QR لتحميل تطبيق RaHaF_Soft على الموبايل"
                className="h-44 w-44 block"
              />
            ) : (
              <div className="h-44 w-44 flex items-center justify-center text-slate-400">
                <QrCode className="h-10 w-10" />
              </div>
            )}
          </div>
          <p className="mt-3 text-xs font-medium text-slate-700 dark:text-slate-300 text-center">
            وجّه كاميرا الموبايل نحو الرمز لفتح التطبيق وربطه فوراً
          </p>
          {qrDataUrl && (
            <button
              type="button"
              onClick={handleDownloadQR}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              حفظ صورة رمز QR
            </button>
          )}
        </div>

        {/* Direct Link Copy & Share */}
        <div className="mt-4 space-y-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            رابط التطبيق المباشر للعميل
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={appUrl}
              dir="ltr"
              className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-xs font-mono-num text-slate-700 dark:text-slate-200 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E192B] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#272138] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  تم النسخ
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  نسخ
                </>
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={handleShare}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E192B] py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#272138] transition cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            مشاركة رابط التحميل مع العميل
          </button>
        </div>

        {/* Android & iPhone Install Steps */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div
            className={`rounded-xl border p-3 leading-relaxed ${
              !isIOS
                ? 'border-accent/40 bg-accent-soft/40 text-slate-800 dark:text-slate-200'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D0B14] text-slate-600 dark:text-slate-300'
            }`}
          >
            <p className="font-bold text-slate-900 dark:text-white mb-1">Android (Chrome)</p>
            <p>افتح الرابط في Chrome ثم اضغط القائمة ⋮ واختر «تثبيت التطبيق».</p>
          </div>
          <div
            className={`rounded-xl border p-3 leading-relaxed ${
              isIOS
                ? 'border-accent/40 bg-accent-soft/40 text-slate-800 dark:text-slate-200'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D0B14] text-slate-600 dark:text-slate-300'
            }`}
          >
            <p className="font-bold text-slate-900 dark:text-white mb-1">iPhone (Safari)</p>
            <p>افتح الرابط في Safari واضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="mt-4 w-full rounded-xl bg-slate-900 dark:bg-white py-2.5 text-xs font-semibold text-white dark:text-slate-900 transition cursor-pointer"
        >
          إغلاق
        </button>
      </div>
    </div>
  ) : null;

  return (
    <>
      {iconOnly ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={label}
          className="p-1.5 rounded text-slate-500 hover:text-accent hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <QrCode className="h-3.5 w-3.5" />
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={buttonClass}>
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>{label}</span>
        </button>
      )}
      {modal && typeof document !== 'undefined' ? createPortal(modal, document.body) : null}
    </>
  );
};
