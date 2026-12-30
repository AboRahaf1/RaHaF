import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, Keyboard, X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  title?: string;
}

export const BarcodeScannerModal: React.FC<Props> = ({
  open,
  onClose,
  onDetected,
  title = 'مسح الباركود بالكاميرا',
}) => {
  const [manualCode, setManualCode] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const containerId = 'makhzani-qr-reader';

  useEffect(() => {
    if (!open) return;
    let active = true;
    const start = async () => {
      setCameraError('');
      try {
        const instance = new Html5Qrcode(containerId);
        scannerRef.current = instance;
        await instance.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 250, height: 150 } },
          (decodedText) => {
            if (!active) return;
            onDetected(decodedText.trim());
            onClose();
          },
          () => {}
        );
        if (active) setScanning(true);
      } catch {
        if (active) {
          setCameraError('تعذر تشغيل الكاميرا. تأكد من منح الإذن أو استخدم قارئ الباركود USB / الإدخال اليدوي أدناه.');
          setScanning(false);
        }
      }
    };
    const timer = setTimeout(start, 120);
    return () => {
      active = false;
      clearTimeout(timer);
      if (scannerRef.current) {
        scannerRef.current
          .stop()
          .then(() => scannerRef.current?.clear())
          .catch(() => {});
        scannerRef.current = null;
      }
      setScanning(false);
    };
  }, [open, onDetected, onClose]);

  if (!open) return null;

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    onDetected(manualCode.trim());
    setManualCode('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" dir="rtl">
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-accent" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 min-h-[220px] flex items-center justify-center">
          <div id={containerId} className="w-full" />
        </div>

        {cameraError && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-lg p-2.5 border border-amber-200 dark:border-amber-800">
            {cameraError}
          </p>
        )}

        {scanning && (
          <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
            وجّه الكاميرا نحو رمز الباركود أو QR للقراءة التلقائية
          </p>
        )}

        <form onSubmit={submitManual} className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
            <Keyboard className="h-3.5 w-3.5" />
            أو اكتب / امسح بجهاز USB مباشرة
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="مثال: 6221000100011"
              autoFocus
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0"
            >
              تطبيق
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
