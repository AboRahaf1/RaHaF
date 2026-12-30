import React, { useState } from 'react';
import { Cloud, KeyRound, MonitorSmartphone, Moon, Palette, Printer, Sun } from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import type { PrinterPaper } from '../types';
import type { AccentTheme, FontChoice } from '../lib/theme';
import {
  deriveKeyFromPassphrase,
  exportActiveKey,
  importActiveKey,
} from '../lib/encryption';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const SettingsView: React.FC = () => {
  const {
    profile,
    settings,
    isManager,
    cloudConnected,
    signInWithGoogle,
    logout,
    updateOwnDisplayName,
    saveSettings,
    prefs,
    updatePrefs,
    pushToast,
  } = useWarehouse();

  const [displayName, setDisplayName] = useState(profile?.displayName || 'مدير المخزن');

  const [form, setForm] = useState({
    businessName: settings.businessName,
    businessPhone: settings.businessPhone,
    businessAddress: settings.businessAddress,
    currency: settings.currency,
    taxRate: settings.taxRate,
    defaultMinStock: settings.defaultMinStock,
    invoiceFooter: settings.invoiceFooter,
    printerPaper: settings.printerPaper as PrinterPaper,
    autoBackupMinutes: settings.autoBackupMinutes,
  });

  const [passphrase, setPassphrase] = useState('');
  const [importKeyStr, setImportKeyStr] = useState('');

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSettings(form);
  };

  const toggleBrowserNotifs = async () => {
    if (typeof Notification === 'undefined') {
      pushToast('غير مدعوم', 'المتصفح لا يدعم إشعارات سطح المكتب.', 'warning');
      return;
    }
    if (!prefs.browserNotifications) {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        updatePrefs({ browserNotifications: true });
        pushToast('تم التفعيل', 'ستصلك إشعارات فورية عند كل عملية بيع جديدة.', 'success');
      }
    } else {
      updatePrefs({ browserNotifications: false });
    }
  };

  const handleDeriveKey = async () => {
    if (passphrase.trim().length < 6) {
      pushToast('كلمة مرور قصيرة', 'استخدم 6 أحرف على الأقل لمفتاح التشفير.', 'warning');
      return;
    }
    await deriveKeyFromPassphrase(passphrase.trim());
    setPassphrase('');
    pushToast('تم التحديث', 'تم توليد مفتاح تشفير AES-256 من عبارة المرور بنجاح.', 'success');
  };

  const handleCopyKey = () => {
    const k = exportActiveKey();
    if (!k) return;
    navigator.clipboard?.writeText(k);
    pushToast('تم النسخ', 'تم نسخ مفتاح التشفير النشط — احتفظ به في مكان آمن.', 'info');
  };

  const handleImportKey = () => {
    if (importActiveKey(importKeyStr)) {
      setImportKeyStr('');
      pushToast('تم الاستيراد', 'تم تفعيل مفتاح التشفير بنجاح على هذا الجهاز.', 'success');
    } else {
      pushToast('مفتاح غير صالح', 'تأكد من لصق مفتاح 256-bit صحيح.', 'critical');
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          الإعدادات والتخصيص والحماية
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          تخصيص الألوان والخطوط، الوضع الليلي، إعدادات الطابعات، تشفير البيانات، والتثبيت على الكمبيوتر والجوال
        </p>
      </div>

      {/* Account & Display Name */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Cloud className="h-4 w-4 text-accent" />
              الحساب والمزامنة السحابية
            </h2>
            <p className="mt-1 text-slate-500">
              {cloudConnected
                ? 'حسابك مفعّل ومرتبط بالمزامنة السحابية الفورية.'
                : 'سجّل الدخول لتفعيل المزامنة السحابية.'}
            </p>
          </div>
          {cloudConnected && (
            <button
              onClick={logout}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 font-medium text-slate-700 dark:text-slate-200"
            >
              تسجيل الخروج
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="اسم المستخدم الظاهر في الفواتير"
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-sm"
          />
          <button
            onClick={() => updateOwnDisplayName(displayName)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 font-medium"
          >
            حفظ الاسم
          </button>
        </div>
      </div>

      {/* Appearance & Customization */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Palette className="h-4 w-4 text-accent" />
          المظهر والألوان والخطوط
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-slate-500 mb-2">وضع العرض</label>
            <div className="flex gap-2">
              <button
                onClick={() => updatePrefs({ mode: 'light' })}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border transition ${
                  prefs.mode === 'light'
                    ? 'border-accent bg-accent-soft text-accent font-semibold'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Sun className="h-4 w-4" />
                نهاري
              </button>
              <button
                onClick={() => updatePrefs({ mode: 'dark' })}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border transition ${
                  prefs.mode === 'dark'
                    ? 'border-accent bg-accent-soft text-accent font-semibold'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Moon className="h-4 w-4" />
                ليلي مريح للعين
              </button>
            </div>
          </div>

          <div>
            <label className="block text-slate-500 mb-2">اللون الرئيسي للواجهة</label>
            <div className="grid grid-cols-4 gap-2">
              {([
                ['purple', 'بنفسجي', 'bg-[#4B2378]'],
                ['blue', 'أزرق', 'bg-[#1D4ED8]'],
                ['emerald', 'زمردي', 'bg-[#0F766E]'],
                ['amber', 'عنبري', 'bg-[#B45309]'],
              ] as Array<[AccentTheme, string, string]>).map(([id, label, swatchCls]) => (
                <button
                  key={id}
                  onClick={() => updatePrefs({ accent: id })}
                  className={`flex flex-col items-center gap-1 py-2 rounded-lg border text-[11px] ${
                    prefs.accent === id
                      ? 'border-slate-900 dark:border-white font-semibold'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className={`h-4 w-4 rounded-full ${swatchCls}`} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-slate-500 mb-1.5">الخط العربي</label>
            <select
              value={prefs.font}
              onChange={(e) => updatePrefs({ font: e.target.value as FontChoice })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-xs"
            >
              <option value="IBM Plex Sans Arabic">IBM Plex Sans Arabic (تنفيذي واضح)</option>
              <option value="Cairo">Cairo (عصري)</option>
              <option value="Tajawal">Tajawal (ناعم)</option>
              <option value="Almarai">Almarai (كلاسيكي دقيق)</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-500 mb-1.5">
              حجم الخط ({Math.round(prefs.fontScale * 100)}%)
            </label>
            <input
              type="range"
              min={0.9}
              max={1.15}
              step={0.05}
              value={prefs.fontScale}
              onChange={(e) => updatePrefs({ fontScale: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <label className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
            <span>تشغيل تنبيه صوتي عند البيع الجديد ونفاذ المخزون</span>
            <input
              type="checkbox"
              checked={prefs.soundAlerts}
              onChange={(e) => updatePrefs({ soundAlerts: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
            <span>إشعارات المتصفح / الموبايل الفورية</span>
            <input
              type="checkbox"
              checked={prefs.browserNotifications}
              onChange={toggleBrowserNotifs}
            />
          </label>
        </div>
      </div>

      {/* Business & Printer Settings */}
      <form
        onSubmit={handleSaveWorkspace}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-4"
      >
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Printer className="h-4 w-4 text-accent" />
          إعدادات المنشأة والطابعات والنسخ التلقائي
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label className="block text-slate-500 mb-1">اسم المخزن / الشركة</label>
            <input
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">رقم الهاتف على الفاتورة</label>
            <input
              value={form.businessPhone}
              onChange={(e) => setForm({ ...form, businessPhone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-slate-500 mb-1">العنوان</label>
            <input
              value={form.businessAddress}
              onChange={(e) => setForm({ ...form, businessAddress: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">العملة</label>
            <input
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">نسبة الضريبة الافتراضية %</label>
            <input
              type="number"
              min={0}
              max={100}
              value={form.taxRate}
              onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-sm"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">مقاس الطابعة الافتراضي</label>
            <select
              value={form.printerPaper}
              onChange={(e) => setForm({ ...form, printerPaper: e.target.value as PrinterPaper })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-sm"
            >
              <option value="80mm">طابعة حرارية 80mm</option>
              <option value="58mm">طابعة حرارية 58mm</option>
              <option value="A4">طابعة عادية A4</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-500 mb-1">النسخ الاحتياطي السحابي التلقائي (دقيقة)</label>
            <input
              type="number"
              min={0}
              max={1440}
              value={form.autoBackupMinutes}
              onChange={(e) => setForm({ ...form, autoBackupMinutes: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-slate-500 mb-1">تذييل الفاتورة</label>
            <input
              value={form.invoiceFooter}
              onChange={(e) => setForm({ ...form, invoiceFooter: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-sm"
            />
          </div>
        </div>

        {isManager && (
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white"
            >
              حفظ الإعدادات ومزامنتها
            </button>
          </div>
        )}
      </form>

      {/* Encryption Key Management */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-3 text-xs">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-emerald-600" />
          مفتاح تشفير بيانات العملاء (AES-GCM 256-bit)
        </h2>
        <p className="text-slate-500 leading-relaxed">
          يتم تشفير أرقام هواتف وعناوين العملاء محلياً على جهازك قبل رفعها إلى السحابة. شارك نفس عبارة المرور أو المفتاح بين أجهزتك لفك التشفير عند طباعة الفواتير أو استعادة النسخ الاحتياطية.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            type="password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="عبارة مرور لتوليد مفتاح مشترك..."
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2"
          />
          <button
            onClick={handleDeriveKey}
            className="rounded-lg bg-accent px-4 py-2 text-white font-medium"
          >
            توليد وتفعيل
          </button>
          <button
            onClick={handleCopyKey}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2"
          >
            نسخ المفتاح النشط
          </button>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <input
            value={importKeyStr}
            onChange={(e) => setImportKeyStr(e.target.value)}
            placeholder="لصق مفتاح من جهاز آخر..."
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 font-mono-num"
          />
          <button
            onClick={handleImportKey}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2"
          >
            استيراد المفتاح
          </button>
        </div>
      </div>

      {/* Desktop .exe & Mobile App Section */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MonitorSmartphone className="h-4 w-4 text-accent" />
            تطبيق الجوال والكمبيوتر (Windows EXE / PWA)
          </h2>
          <PWAInstallButton compact />
        </div>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
          يمكنك تثبيت <strong dir="ltr">RaHaF_Soft</strong> مباشرة كتطبيق مستقل على Windows وMac وAndroid وiPhone ليعمل بدون إنترنت وبأيقونة على سطح المكتب أو الشاشة الرئيسية. كما يتضمن المشروع ملف تشغيل Electron جاهزاً (<span className="font-mono-num">electron/main.cjs</span>) لتغليفه كملف تثبيت <span className="font-mono-num">.exe</span> على جهازك عبر <span className="font-mono-num">electron-builder</span>.
        </p>
      </div>
    </div>
  );
};
