import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Printer, ScanBarcode } from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { BarcodeCanvas } from '../components/BarcodeCanvas';

export const BarcodeCenterView: React.FC = () => {
  const { products, settings, isCashierOrAbove, adjustProductStock, pushToast } = useWarehouse();

  const [mode, setMode] = useState<'in' | 'out'>('in');
  const [codeInput, setCodeInput] = useState('');
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastScannedId, setLastScannedId] = useState<string>('');
  const [printQty, setPrintQty] = useState<number>(6);

  const matchedProduct = useMemo(() => {
    const clean = codeInput.trim().toLowerCase();
    if (!clean) return products.find((p) => p.id === lastScannedId) || null;
    return (
      products.find(
        (p) => p.barcode.toLowerCase() === clean || p.sku.toLowerCase() === clean
      ) || null
    );
  }, [codeInput, products, lastScannedId]);

  const executeScanAction = async (rawCode?: string) => {
    const code = (rawCode ?? codeInput).trim();
    if (!code) return;
    const prod = products.find(
      (p) => p.barcode.toLowerCase() === code.toLowerCase() || p.sku.toLowerCase() === code.toLowerCase()
    );
    if (!prod) {
      pushToast('غير موجود', `لم يتم العثور على صنف بالباركود: ${code}`, 'warning');
      return;
    }
    setLastScannedId(prod.id);
    if (!isCashierOrAbove) return;
    const delta = mode === 'in' ? Math.abs(qty) : -Math.abs(qty);
    await adjustProductStock(
      prod,
      delta,
      note || (mode === 'in' ? 'إدخال سريع بالباركود' : 'إخراج سريع بالباركود')
    );
    setCodeInput('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          مركز الباركود السريع والملصقات
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          إدخال وإخراج البضائع بدون أخطاء يدوية عبر قارئ USB أو كاميرا الجوال مع طباعة ملصقات الباركود
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#0D0B14] p-1">
            <button
              onClick={() => setMode('in')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition ${
                mode === 'in'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ArrowDownLeft className="h-4 w-4" />
              إدخال / توريد للمخزن
            </button>
            <button
              onClick={() => setMode('out')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition ${
                mode === 'out'
                  ? 'bg-red-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ArrowUpRight className="h-4 w-4" />
              إخراج / صرف من المخزن
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeScanAction();
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                امسح الباركود بجهاز USB أو اكتبه واضغط Enter
              </label>
              <div className="flex gap-2">
                <input
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="6221000100011"
                  autoFocus
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2.5 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  <ScanBarcode className="h-4 w-4 text-accent" />
                  الكاميرا
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">الكمية</label>
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">ملاحظة الحركة</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="سبب الإدخال أو الصرف..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!isCashierOrAbove || !codeInput.trim()}
              className="w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-white transition disabled:opacity-50"
            >
              {mode === 'in' ? 'تنفيذ الإدخال الفوري' : 'تنفيذ الصرف الفوري'}
            </button>
          </form>

          {matchedProduct && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] p-4">
              <p className="text-sm font-bold text-slate-900 dark:text-white">{matchedProduct.name}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <span>الرصيد: <strong className="font-mono-num text-slate-900 dark:text-white">{matchedProduct.quantity}</strong> {matchedProduct.unit}</span>
                <span>الحد الأدنى: <strong className="font-mono-num">{matchedProduct.minStock}</strong></span>
                <span>سعر البيع: <strong className="font-mono-num">{matchedProduct.sellPrice} {settings.currency}</strong></span>
              </div>
            </div>
          )}
        </div>

        {/* Barcode Label Sheet Generator */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              توليد وطباعة ملصقات الباركود
            </h2>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={24}
                value={printQty}
                onChange={(e) => setPrintQty(Math.max(1, Math.min(24, Number(e.target.value))))}
                className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-2 py-1 text-xs font-mono-num"
              />
              <button
                onClick={() => window.print()}
                disabled={!matchedProduct}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              >
                <Printer className="h-3.5 w-3.5" />
                طباعة
              </button>
            </div>
          </div>

          <select
            value={lastScannedId}
            onChange={(e) => setLastScannedId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 text-sm text-slate-900 dark:text-white"
          >
            <option value="">اختر صنفاً لتوليد ملصقاته...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.barcode || p.sku}
              </option>
            ))}
          </select>

          {matchedProduct ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto p-2 bg-slate-50 dark:bg-[#0D0B14] rounded-lg border border-slate-200 dark:border-slate-800">
              {Array.from({ length: printQty }).map((_, i) => (
                <div key={i} className="bg-white text-slate-900 rounded border border-slate-200 p-2 text-center flex flex-col items-center">
                  <p className="text-[10px] font-bold truncate w-full">{matchedProduct.name}</p>
                  <BarcodeCanvas value={matchedProduct.barcode || matchedProduct.sku} height={36} width={1.2} />
                  <p className="text-[10px] font-mono-num font-bold">
                    {matchedProduct.sellPrice} {settings.currency}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
              اختر صنفاً أو امسح باركود لعرض ملصقات الطباعة
            </div>
          )}
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => {
          setCodeInput(code);
          executeScanAction(code);
        }}
      />
    </div>
  );
};
