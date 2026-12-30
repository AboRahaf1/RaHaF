import React, { useState } from 'react';
import { KeyRound, Lock, LogOut, ShieldCheck, Send, Warehouse } from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { BOOTSTRAP_ADMIN_EMAIL } from '../lib/firebase';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const LoginView: React.FC = () => {
  const {
    user,
    profile,
    isAdmin,
    previewActivationGate,
    setPreviewActivationGate,
    authError,
    signInWithGoogle,
    logout,
    redeemActivationCode,
    createSupportTicket,
  } = useWarehouse();

  const [imgFailed, setImgFailed] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [activating, setActivating] = useState(false);
  const [msg, setMsg] = useState('');
  const [sent, setSent] = useState(false);

  const clientBrandName =
    typeof window !== 'undefined'
      ? (new URLSearchParams(window.location.search).get('name') || '').slice(0, 60)
      : '';

  const showActivationScreen = Boolean(
    user && user.emailVerified && ((profile && !profile.active) || previewActivationGate)
  );

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError('');
    if (!codeInput.trim()) return;
    setActivating(true);
    try {
      await redeemActivationCode(codeInput);
      setCodeInput('');
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'كود التفعيل غير صحيح');
    } finally {
      setActivating(false);
    }
  };

  const submitAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msg.trim()) return;
    await createSupportTicket({
      subject: 'طلب كود تفعيل لحساب عميل',
      category: 'security',
      priority: 'high',
      message: msg.trim(),
    });
    setSent(true);
    setMsg('');
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#F6F7FB] dark:bg-[#0D0B14]" dir="rtl">
      <div className="flex flex-col justify-between p-8 sm:p-12 lg:p-16">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sidebar text-white">
              <Warehouse className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="block text-xl font-bold text-slate-900 dark:text-white tracking-tight" dir="ltr">
                RaHaF_Soft
              </span>
              {clientBrandName && (
                <span className="block text-xs font-medium text-accent truncate">
                  نسخة مستقلة: {clientBrandName}
                </span>
              )}
            </div>
          </div>
          <PWAInstallButton compact />
        </div>

        <div className="my-12 max-w-md w-full mx-auto">
          {showActivationScreen ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-7">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <KeyRound className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                تفعيل حساب العميل
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                مرحباً <strong>{profile?.displayName}</strong>. أدخل كود التفعيل الخاص بك لفتح النظام والبدء في إدارة مخزنك.
              </p>

              <p className="mt-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                للحصول على كود التفعيل تواصل مع الإدارة عبر البريد:
                <br />
                <span className="font-mono-num font-bold text-accent select-all">
                  {BOOTSTRAP_ADMIN_EMAIL}
                </span>
              </p>

              <form onSubmit={handleActivate} className="mt-5 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    كود التفعيل
                  </label>
                  <input
                    required
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="MKH-XXXX-XXXX"
                    autoFocus
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3.5 py-2.5 text-center font-mono-num text-base font-bold tracking-wider text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                  />
                </div>

                {codeError && (
                  <p className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-2.5 text-xs text-red-700 dark:text-red-300">
                    {codeError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={activating || !codeInput.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-sm font-semibold text-white transition disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  {activating ? 'جارٍ التحقق...' : 'تفعيل الحساب والدخول'}
                </button>
              </form>

              {!previewActivationGate && (
                <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
                  {!sent ? (
                    <form onSubmit={submitAccessRequest} className="space-y-2.5">
                      <p className="text-xs font-medium text-slate-500">
                        ليس لديك كود تفعيل؟ أرسل طلباً للإدارة:
                      </p>
                      <textarea
                        value={msg}
                        onChange={(e) => setMsg(e.target.value)}
                        rows={2}
                        placeholder="اكتب اسمك أو رقم هاتفك لطلب كود التفعيل..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                      />
                      <button
                        type="submit"
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Send className="h-3.5 w-3.5" />
                        طلب كود تفعيل من الإدارة
                      </button>
                    </form>
                  ) : (
                    <p className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                      تم إرسال طلب كود التفعيل إلى الإدارة بنجاح.
                    </p>
                  )}
                </div>
              )}

              {previewActivationGate && isAdmin ? (
                <button
                  onClick={() => setPreviewActivationGate(false)}
                  className="mt-4 w-full rounded-lg border border-slate-300 dark:border-slate-700 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  العودة إلى لوحة المدير
                </button>
              ) : (
                <button
                  onClick={logout}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                >
                  <LogOut className="h-4 w-4" />
                  تسجيل الخروج
                </button>
              )}
            </div>
          ) : (
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
                نظام إدارة المخازن والأرباح في منصة واحدة
              </h1>
              <p className="mt-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                سجّل الدخول بحساب Google ثم أدخل كود التفعيل الصادر من الإدارة لفتح لوحة التحكم والمزامنة السحابية عبر أجهزتك.
              </p>

              <div className="mt-8 space-y-3 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-accent shrink-0" />
                  <span>نظام تفعيل محمي بأكواد خاصة لكل عميل ({BOOTSTRAP_ADMIN_EMAIL})</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-accent shrink-0" />
                  <span>تشفير بيانات العملاء بمعيار AES-GCM 256-bit مع صلاحيات دقيقة</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-accent shrink-0" />
                  <span>مزامنة لحظية، نسخ احتياطي سحابي، وعمل كامل بدون إنترنت</span>
                </div>
              </div>

              <button
                onClick={signInWithGoogle}
                className="mt-8 w-full inline-flex items-center justify-center gap-3 rounded-xl bg-accent py-3.5 px-6 text-sm font-semibold text-white transition cursor-pointer"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#fff" d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z" />
                </svg>
                تسجيل الدخول بحساب Google
              </button>

              <div className="mt-3">
                <PWAInstallButton variant="outline" label="تحميل التطبيق على الموبايل (QR)" />
              </div>

              {authError && (
                <p className="mt-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
                  {authError}
                </p>
              )}
            </div>
          )}
        </div>

        <p className="text-xs text-slate-500">
          <span dir="ltr">RaHaF_Soft</span> · الدعم وإصدار الأكواد: <span className="font-mono-num">{BOOTSTRAP_ADMIN_EMAIL}</span>
        </p>
      </div>

      <div className="relative hidden lg:block overflow-hidden bg-sidebar">
        {!imgFailed ? (
          <img
            src="/src/assets/images/login_warehouse_hero_1798380267800.jpg"
            alt="مستودع حديث منظم لإدارة المخازن"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#26183D] via-[#3A2260] to-[#1A102B]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#190F29]/90 via-[#26183D]/35 to-transparent" />
        <div className="absolute bottom-12 right-12 left-12 text-white">
          <p className="text-2xl font-bold leading-snug max-w-lg [text-wrap:balance]">
            رؤية لحظية دقيقة لكل صنف، فاتورة، وربح يومي في مخزنك
          </p>
          <p className="mt-3 text-sm text-white/80 max-w-md leading-relaxed">
            تصميم عربي متكامل يدعم قارئات الباركود، الطابعات الحرارية، تقارير الأرباح اليومية، وأكواد تفعيل خاصة لحماية حسابات العملاء.
          </p>
        </div>
      </div>
    </div>
  );
};
