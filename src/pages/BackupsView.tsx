import React, { useState } from 'react';
import { CloudUpload, Download, FileSpreadsheet, Lock, RotateCcw, Upload } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { decryptText, encryptText } from '../lib/encryption';
import { exportFullErpWorkbook, exportInvoicesToExcel, exportMovementsToExcel, exportProductsToExcel } from '../lib/exportExcel';

export const BackupsView: React.FC = () => {
  const {
    products,
    invoices,
    movements,
    backups,
    settings,
    isManager,
    createCloudBackup,
    restoreFromBackupPayload,
    pushToast,
  } = useWarehouse();
  const { contacts, expenses, quotations, fixedAssets, employees } = useErp();

  const [busy, setBusy] = useState(false);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);

  const handleCloudBackup = async () => {
    setBusy(true);
    try {
      await createCloudBackup('manual');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadEncryptedFile = async () => {
    const raw = JSON.stringify({
      version: 1,
      exportedAt: new Date().toISOString(),
      products,
      invoices,
      movements,
      settings,
    });
    const encrypted = await encryptText(raw);
    const blob = new Blob([encrypted || raw], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `makhzani-backup-${new Date().toISOString().slice(0, 10)}.mbk`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('تم التنزيل', 'تم تنزيل نسخة احتياطية مشفرة بمعيار AES-256.', 'success');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const plain = content.startsWith('AES256:') ? await decryptText(content) : content;
      await restoreFromBackupPayload(plain);
    } catch (err) {
      pushToast('فشل الاستعادة', err instanceof Error ? err.message : 'ملف غير صالح', 'critical');
    } finally {
      e.target.value = '';
    }
  };

  const handleCloudRestore = async (payload: string, encrypted: boolean) => {
    if (!payload) {
      pushToast('غير متاح', 'النسخة كبيرة الحجم ومخزنة كملف بيانات وصفي فقط.', 'warning');
      return;
    }
    try {
      const plain = encrypted ? await decryptText(payload) : payload;
      await restoreFromBackupPayload(plain);
      setConfirmRestoreId(null);
    } catch (err) {
      pushToast('تعذرت الاستعادة', err instanceof Error ? err.message : 'تأكد من مفتاح التشفير', 'critical');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          النسخ الاحتياطي السحابي وتصدير البيانات
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          حفظ نسخ احتياطية مشفرة تلقائياً (كل {settings.autoBackupMinutes || 0} دقيقة) مع إمكانية الاستعادة وتصدير ملفات Excel
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-3">
          <CloudUpload className="h-5 w-5 text-accent" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">نسخة احتياطية سحابية</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            تحفظ بيانات الأصناف وإعدادات المخزن مشفرة على السحابة ويمكن استعادتها من أي جهاز.
          </p>
          <button
            onClick={handleCloudBackup}
            disabled={!isManager || busy}
            className="w-full rounded-lg bg-accent py-2.5 text-xs font-medium text-white disabled:opacity-50"
          >
            {busy ? 'جارٍ الحفظ...' : 'إنشاء نسخة سحابية الآن'}
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-3">
          <Lock className="h-5 w-5 text-emerald-600" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">ملف مشفر محلياً (AES-256)</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            نزّل كامل قاعدة البيانات في ملف محمي أو استعد نسخة سابقة من جهازك.
          </p>
          <div className="flex gap-2">
            <button
              onClick={handleDownloadEncryptedFile}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 py-2 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" />
              تنزيل
            </button>
            {isManager && (
              <label className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 py-2 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                استعادة
                <input type="file" accept=".mbk,.json,.txt" onChange={handleFileImport} className="hidden" />
              </label>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-3">
          <Download className="h-5 w-5 text-blue-600" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">تصدير Excel (.xlsx)</h2>
          <div className="space-y-2">
            <button
              onClick={() => exportProductsToExcel(products, settings.currency)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              تصدير جدول الأصناف ({products.length})
            </button>
            <button
              onClick={() => exportInvoicesToExcel(invoices, settings.currency)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              تصدير سجل الفواتير ({invoices.length})
            </button>
            <button
              onClick={() => exportMovementsToExcel(movements, settings.currency)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              تصدير حركات المخزون ({movements.length})
            </button>
            <button
              type="button"
              onClick={() => {
                exportFullErpWorkbook({
                  currency: settings.currency || 'ج.م',
                  products,
                  invoices,
                  movements,
                  contacts,
                  expenses,
                  quotations,
                  fixedAssets,
                  employees,
                });
                pushToast('تم التصدير الشامل', 'تم تنزيل ملف Excel شامل لجميع أقسام النظام في أوراق متعددة.', 'success');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-white py-2 text-xs font-semibold hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              تصدير شامل لكل النظام (8 أوراق)
            </button>
          </div>
        </div>
      </div>

      {/* Cloud Backups History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] overflow-x-auto">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">سجل النسخ الاحتياطية السحابية</h2>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/70 dark:bg-[#120F1B]">
              <th className="py-2.5 px-4 text-right font-semibold">الوصف</th>
              <th className="py-2.5 px-3 text-right font-semibold">النوع</th>
              <th className="py-2.5 px-3 text-center font-semibold">الأصناف</th>
              <th className="py-2.5 px-3 text-center font-semibold">الفواتير</th>
              <th className="py-2.5 px-3 text-right font-semibold">الحماية</th>
              <th className="py-2.5 px-4 text-left font-semibold">استعادة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {!isManager ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">عرض النسخ السحابية متاح للمشرفين ومدير النظام.</td>
              </tr>
            ) : backups.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">لم يتم إنشاء نسخ احتياطية سحابية بعد.</td>
              </tr>
            ) : (
              backups.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{b.label}</td>
                  <td className="py-2.5 px-3 text-slate-500">{b.kind === 'auto' ? 'تلقائية' : 'يدوية'}</td>
                  <td className="py-2.5 px-3 text-center font-mono-num">{b.productsCount}</td>
                  <td className="py-2.5 px-3 text-center font-mono-num">{b.invoicesCount}</td>
                  <td className="py-2.5 px-3 text-emerald-600">{b.encrypted ? 'مشفرة AES-256' : 'وصفية فقط'}</td>
                  <td className="py-2.5 px-4 text-left">
                    {confirmRestoreId === b.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCloudRestore(b.payload, b.encrypted)}
                          className="rounded bg-accent px-2 py-0.5 text-[10px] font-bold text-white"
                        >
                          تأكيد الاستعادة
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRestoreId(null)}
                          className="rounded border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[10px]"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRestoreId(b.id)}
                        disabled={!b.payload}
                        className="inline-flex items-center gap-1 text-accent hover:underline disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        استعادة
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
