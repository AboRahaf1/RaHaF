import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Fingerprint,
  Landmark,
  Mail,
  MessageSquare,
  ReceiptText,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { useErpPlus } from '../context/ErpPlusContext';
import { auth } from '../lib/firebase';

interface ConnectorStatus {
  id: string;
  category: 'tax' | 'messaging' | 'payments' | 'shipping' | 'biometric' | 'banking' | 'ecommerce';
  name: string;
  configured: boolean;
  requiredEnvVars: string[];
  missingEnvVars: string[];
}

interface WooProductItem {
  id: string;
  name: string;
  sku: string;
  price: number;
  stockQty: number;
  category: string;
  status: string;
}

interface WooOrderItem {
  id: string;
  number: string;
  status: string;
  total: number;
  currency: string;
  customerName: string;
  dateCreated: string;
  itemsCount: number;
}

interface BiometricPunch {
  id: string;
  employeeId: string;
  employeeName: string;
  dateKey: string;
  status: 'present' | 'late' | 'absent' | 'leave';
  notes: string;
  receivedAt: string;
}

const CAT_META: Record<ConnectorStatus['category'], { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  tax: { label: 'الضرائب والفوترة الرسمية', icon: ReceiptText },
  messaging: { label: 'الرسائل والإشعارات', icon: MessageSquare },
  payments: { label: 'بوابات الدفع الإلكتروني', icon: CreditCard },
  shipping: { label: 'شركات الشحن', icon: Truck },
  biometric: { label: 'أجهزة البصمة', icon: Fingerprint },
  banking: { label: 'الربط البنكي المفتوح', icon: Landmark },
  ecommerce: { label: 'المتاجر الإلكترونية', icon: ShoppingBag },
};

async function authFetch(path: string, init?: RequestInit) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('يرجى تسجيل الدخول بحساب مدير.');
  const resp = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });
  const data = await resp.json().catch(() => ({}));
  return { ok: resp.ok, status: resp.status, data };
}

export const ExternalIntegrationsPanel: React.FC = () => {
  const { settings, products, saveProduct, pushToast } = useWarehouse();
  const { logAttendance } = useErpPlus();

  const [connectors, setConnectors] = useState<ConnectorStatus[]>([]);
  const [punches, setPunches] = useState<BiometricPunch[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [actionResult, setActionResult] = useState<string>('');

  // Quick interactive action forms (no API key inputs!)
  const [waTo, setWaTo] = useState('');
  const [waMsg, setWaMsg] = useState('مرحباً، تم إصدار فاتورتكم بنجاح من RaHaF_Soft.');
  const [smsTo, setSmsTo] = useState('');
  const [smsMsg, setSmsMsg] = useState('رسالة اختبار من RaHaF_Soft.');
  const [emailTo, setEmailTo] = useState('');
  const [emailSubj, setEmailSubj] = useState('إشعار من RaHaF_Soft');
  const [emailMsg, setEmailMsg] = useState('تم تفعيل ربط البريد الإلكتروني بنجاح.');
  const [stripeAmt, setStripeAmt] = useState(100);
  const [stripeCur, setStripeCur] = useState('USD');
  const [paymobAmt, setPaymobAmt] = useState(100);
  const [paymobName, setPaymobName] = useState('');
  const [paymobPhone, setPaymobPhone] = useState('');
  const [paymobEmail, setPaymobEmail] = useState('');
  const [bostaName, setBostaName] = useState('');
  const [bostaPhone, setBostaPhone] = useState('');
  const [bostaCity, setBostaCity] = useState('Cairo');
  const [bostaAddr, setBostaAddr] = useState('');
  const [bostaCod, setBostaCod] = useState(0);
  const [aramexName, setAramexName] = useState('');
  const [aramexPhone, setAramexPhone] = useState('');
  const [aramexCity, setAramexCity] = useState('Cairo');
  const [aramexCountry, setAramexCountry] = useState('EG');
  const [aramexAddr, setAramexAddr] = useState('');
  const [aramexWeight, setAramexWeight] = useState(1);
  const [aramexCod, setAramexCod] = useState(0);
  const [zatcaMode, setZatcaMode] = useState<'reporting' | 'clearance'>('reporting');
  const [zatcaUuid, setZatcaUuid] = useState('');
  const [zatcaHash, setZatcaHash] = useState('');
  const [zatcaXmlB64, setZatcaXmlB64] = useState('');
  const [etaDocJson, setEtaDocJson] = useState('');
  const [wooProducts, setWooProducts] = useState<WooProductItem[]>([]);
  const [wooOrders, setWooOrders] = useState<WooOrderItem[]>([]);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const [st, bp] = await Promise.all([
        authFetch('/api/internal/integrations/status'),
        authFetch('/api/internal/integrations/biometric/punches'),
      ]);
      if (st.ok && Array.isArray(st.data?.connectors)) {
        setConnectors(st.data.connectors);
      }
      if (bp.ok && Array.isArray(bp.data?.punches)) {
        setPunches(bp.data.punches);
      }
    } catch (err) {
      pushToast('تعذر تحميل الحالة', err instanceof Error ? err.message : 'حاول مرة أخرى.', 'warning');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const runAction = async (id: string, path: string, body?: Record<string, unknown>) => {
    setBusyId(id);
    setActionResult('');
    try {
      const res = await authFetch(path, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.ok) {
        const extra = res.data?.checkoutUrl
          ? ` رابط الدفع: ${res.data.checkoutUrl}`
          : res.data?.trackingNumber
          ? ` رقم الشحنة: ${res.data.trackingNumber}`
          : '';
        setActionResult(`تم التنفيذ بنجاح.${extra}`);
        pushToast('تم الاتصال بنجاح', res.data?.message || 'استجاب المزود الخارجي بنجاح.', 'success');
      } else {
        const miss = Array.isArray(res.data?.missingEnvVars)
          ? ` (المتغيرات المطلوبة: ${res.data.missingEnvVars.join(', ')})`
          : '';
        const msg = `${res.data?.error || 'تعذر تنفيذ الطلب.'}${miss}`;
        setActionResult(msg);
        pushToast('تحتاج إعداد مفاتيح', res.data?.error || 'تحقق من المتغيرات السرية على الخادم.', 'warning');
      }
    } catch (err) {
      setActionResult(err instanceof Error ? err.message : 'خطأ في الاتصال.');
    } finally {
      setBusyId('');
    }
  };

  const importPunchToHr = async (p: BiometricPunch) => {
    await logAttendance({
      employeeId: p.employeeId,
      employeeName: p.employeeName,
      dateKey: p.dateKey,
      status: p.status,
      notes: p.notes,
    });
    await authFetch(`/api/internal/integrations/biometric/punches/${encodeURIComponent(p.id)}`, { method: 'DELETE' }).catch(() => null);
    setPunches((prev) => prev.filter((item) => item.id !== p.id));
  };

  const importAllPunches = async () => {
    if (punches.length === 0) return;
    setBusyId('bio_all');
    try {
      for (const p of punches) {
        await logAttendance({
          employeeId: p.employeeId,
          employeeName: p.employeeName,
          dateKey: p.dateKey,
          status: p.status,
          notes: p.notes,
        });
      }
      await authFetch('/api/internal/integrations/biometric/punches', { method: 'DELETE' });
      setPunches([]);
      pushToast('تم ترحيل البصمات', `تم تسجيل ${punches.length} حركة في سجل الحضور.`, 'success');
    } finally {
      setBusyId('');
    }
  };

  const dismissPunch = async (id: string) => {
    await authFetch(`/api/internal/integrations/biometric/punches/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => null);
    setPunches((prev) => prev.filter((item) => item.id !== id));
  };

  const fetchWooProducts = async () => {
    setBusyId('woo_products');
    setActionResult('');
    try {
      const res = await authFetch('/api/internal/integrations/woocommerce/products', { method: 'POST' });
      if (res.ok && Array.isArray(res.data?.products)) {
        setWooProducts(res.data.products);
        setActionResult(`تم جلب ${res.data.products.length} منتج من متجر WooCommerce.`);
      } else {
        const miss = Array.isArray(res.data?.missingEnvVars) ? ` (${res.data.missingEnvVars.join(', ')})` : '';
        setActionResult(`${res.data?.error || 'تعذر جلب المنتجات.'}${miss}`);
      }
    } finally {
      setBusyId('');
    }
  };

  const fetchWooOrders = async () => {
    setBusyId('woo_orders');
    setActionResult('');
    try {
      const res = await authFetch('/api/internal/integrations/woocommerce/orders', { method: 'POST' });
      if (res.ok && Array.isArray(res.data?.orders)) {
        setWooOrders(res.data.orders);
        setActionResult(`تم جلب ${res.data.orders.length} طلب من متجر WooCommerce.`);
      } else {
        const miss = Array.isArray(res.data?.missingEnvVars) ? ` (${res.data.missingEnvVars.join(', ')})` : '';
        setActionResult(`${res.data?.error || 'تعذر جلب الطلبات.'}${miss}`);
      }
    } finally {
      setBusyId('');
    }
  };

  const importWooProductsToInventory = async () => {
    if (wooProducts.length === 0) return;
    setBusyId('woo_import');
    let imported = 0;
    let skipped = 0;
    try {
      const existingSkus = new Set(products.map((p) => (p.sku || '').toLowerCase()).filter(Boolean));
      for (const wp of wooProducts) {
        const sku = wp.sku || `WC-${wp.id}`;
        if (existingSkus.has(sku.toLowerCase())) {
          skipped += 1;
          continue;
        }
        await saveProduct({
          name: wp.name || `منتج ${wp.id}`,
          sku,
          barcode: sku,
          category: wp.category || 'متجر WooCommerce',
          unit: 'قطعة',
          buyPrice: 0,
          sellPrice: Number(wp.price || 0),
          quantity: Number(wp.stockQty || 0),
          minStock: settings.defaultMinStock || 5,
          supplier: 'WooCommerce',
          notes: `مستورد من متجر WooCommerce (#${wp.id})`,
        });
        imported += 1;
      }
      pushToast('تمت مزامنة المنتجات', `تم استيراد ${imported} صنف جديد${skipped > 0 ? ` وتخطي ${skipped} موجود مسبقاً` : ''}.`, 'success');
    } finally {
      setBusyId('');
    }
  };

  const readyCount = connectors.filter((c) => c.configured).length;
  const biometricEndpoint = `${window.location.origin}/api/v1/biometric/attendance`;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-bold flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-accent" />
            بوابات الربط الخارجي المباشر ({readyCount} / {connectors.length} مفعّلة)
          </h2>
          <p className="text-xs text-slate-500 max-w-2xl">
            جميع المفاتيح السرية تُقرأ حصرياً من متغيرات البيئة على الخادم (Settings → Secrets) ولا تُحفظ أبداً في المتصفح. عند إضافة المفاتيح الرسمية لكل جهة تعمل الأزرار التالية مباشرة مع خوادمها الفعلية.
          </p>
        </div>
        <button
          type="button"
          onClick={loadStatus}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          تحديث الحالة
        </button>
      </div>

      {actionResult && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 p-3.5 text-xs font-medium break-all">
          {actionResult}
        </div>
      )}

      {/* Status Grid for all 6 Categories / 11 Connectors */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {connectors.map((c) => {
          const Icon = CAT_META[c.category].icon;
          return (
            <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/10 text-accent shrink-0">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{c.name}</p>
                    <p className="text-[11px] text-slate-500">{CAT_META[c.category].label}</p>
                  </div>
                </div>
                {c.configured ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 shrink-0">
                    <CheckCircle2 className="h-3.5 w-3.5" />جاهز
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 shrink-0">
                    <XCircle className="h-3.5 w-3.5" />ينقص إعداد
                  </span>
                )}
              </div>

              <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] p-2.5 text-[11px] space-y-1">
                <p className="text-slate-500 font-semibold">أسماء متغيرات البيئة المطلوبة (على الخادم فقط):</p>
                <div className="flex flex-wrap gap-1" dir="ltr">
                  {c.requiredEnvVars.map((v) => {
                    const missing = c.missingEnvVars.includes(v);
                    return (
                      <code
                        key={v}
                        className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] ${
                          missing
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {v}
                      </code>
                    );
                  })}
                </div>
              </div>

              {c.id === 'eta' && (
                <button
                  type="button"
                  disabled={busyId === 'eta'}
                  onClick={() => runAction('eta', '/api/internal/integrations/eta/token')}
                  className="w-full rounded-lg bg-sidebar text-white py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  اختبار توثيق مصلحة الضرائب
                </button>
              )}
              {c.id === 'paymob' && (
                <button
                  type="button"
                  disabled={busyId === 'paymob'}
                  onClick={() => runAction('paymob', '/api/internal/integrations/paymob/token')}
                  className="w-full rounded-lg bg-sidebar text-white py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  اختبار اتصال Paymob
                </button>
              )}
              {c.id === 'open_banking' && (
                <button
                  type="button"
                  disabled={busyId === 'open_banking'}
                  onClick={() => runAction('open_banking', '/api/internal/integrations/banking/check')}
                  className="w-full rounded-lg bg-sidebar text-white py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  فحص جاهزية الربط البنكي
                </button>
              )}
              {c.id === 'woocommerce' && (
                <button
                  type="button"
                  disabled={busyId === 'woocommerce'}
                  onClick={() => runAction('woocommerce', '/api/internal/integrations/woocommerce/test')}
                  className="w-full rounded-lg bg-sidebar text-white py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  اختبار اتصال متجر WooCommerce
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Action Consoles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* WhatsApp & SMS */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
          <h3 className="text-sm font-bold flex items-center gap-2"><MessageSquare className="h-4 w-4 text-emerald-600" />إرسال WhatsApp أو SMS مباشر</h3>
          <div className="space-y-2 text-xs">
            <input value={waTo} onChange={(e) => setWaTo(e.target.value)} placeholder="رقم WhatsApp دولي (مثال: 201000000000)" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
            <input value={waMsg} onChange={(e) => setWaMsg(e.target.value)} placeholder="نص رسالة WhatsApp" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
            <button
              type="button"
              disabled={busyId === 'whatsapp'}
              onClick={() => runAction('whatsapp', '/api/internal/integrations/whatsapp/send', { to: waTo, message: waMsg })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-4 py-1.5 font-semibold"
            >
              <Send className="h-3.5 w-3.5" />إرسال WhatsApp
            </button>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <input value={smsTo} onChange={(e) => setSmsTo(e.target.value)} placeholder="رقم SMS دولي (مثال: +201000000000)" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
            <input value={smsMsg} onChange={(e) => setSmsMsg(e.target.value)} placeholder="نص رسالة SMS" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
            <button
              type="button"
              disabled={busyId === 'sms'}
              onClick={() => runAction('sms', '/api/internal/integrations/sms/send', { to: smsTo, message: smsMsg })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar text-white px-4 py-1.5 font-semibold"
            >
              <Send className="h-3.5 w-3.5" />إرسال SMS عبر Twilio
            </button>
          </div>
        </div>

        {/* Email & Stripe */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
          <h3 className="text-sm font-bold flex items-center gap-2"><Mail className="h-4 w-4 text-accent" />إرسال بريد إلكتروني ورابط دفع Stripe</h3>
          <div className="space-y-2 text-xs">
            <input value={emailTo} onChange={(e) => setEmailTo(e.target.value)} placeholder="البريد المستلم" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" dir="ltr" />
            <input value={emailSubj} onChange={(e) => setEmailSubj(e.target.value)} placeholder="عنوان الرسالة" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
            <input value={emailMsg} onChange={(e) => setEmailMsg(e.target.value)} placeholder="محتوى الرسالة" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
            <button
              type="button"
              disabled={busyId === 'email'}
              onClick={() => runAction('email', '/api/internal/integrations/email/send', { to: emailTo, subject: emailSubj, message: emailMsg })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar text-white px-4 py-1.5 font-semibold"
            >
              <Mail className="h-3.5 w-3.5" />إرسال بريد عبر Resend
            </button>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={1} value={stripeAmt} onChange={(e) => setStripeAmt(Number(e.target.value))} placeholder="المبلغ" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" />
              <input value={stripeCur} onChange={(e) => setStripeCur(e.target.value.toUpperCase())} placeholder="USD / SAR / EGP" maxLength={3} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
            </div>
            <button
              type="button"
              disabled={busyId === 'stripe'}
              onClick={() => runAction('stripe', '/api/internal/integrations/stripe/checkout', { amount: stripeAmt, currency: stripeCur, label: `دفعة ${settings.businessName}` })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 text-white px-4 py-1.5 font-semibold disabled:opacity-50"
            >
              <CreditCard className="h-3.5 w-3.5" />إنشاء رابط دفع Stripe
            </button>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <p className="font-semibold text-slate-600 dark:text-slate-300">إنشاء رابط دفع Paymob</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input type="number" min={1} value={paymobAmt} onChange={(e) => setPaymobAmt(Number(e.target.value))} placeholder={`المبلغ (${settings.currency})`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" />
              <input value={paymobName} onChange={(e) => setPaymobName(e.target.value)} placeholder="اسم العميل" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
              <input value={paymobPhone} onChange={(e) => setPaymobPhone(e.target.value)} placeholder="هاتف العميل" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
              <input value={paymobEmail} onChange={(e) => setPaymobEmail(e.target.value)} placeholder="بريد العميل (اختياري)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" dir="ltr" />
            </div>
            <button
              type="button"
              disabled={busyId === 'paymob_checkout'}
              onClick={() => runAction('paymob_checkout', '/api/internal/integrations/paymob/checkout', { amount: paymobAmt, currency: settings.currency || 'EGP', customerName: paymobName, phone: paymobPhone, email: paymobEmail })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar text-white px-4 py-1.5 font-semibold disabled:opacity-50"
            >
              <CreditCard className="h-3.5 w-3.5" />إنشاء رابط دفع Paymob
            </button>
          </div>
        </div>

        {/* Bosta & Aramex Shipping */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4 text-xs">
          <div className="space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2"><Truck className="h-4 w-4 text-accent" />إنشاء بوليصة شحن (Bosta)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={bostaName} onChange={(e) => setBostaName(e.target.value)} placeholder="اسم المستلم" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
              <input value={bostaPhone} onChange={(e) => setBostaPhone(e.target.value)} placeholder="هاتف المستلم" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
              <input value={bostaCity} onChange={(e) => setBostaCity(e.target.value)} placeholder="المدينة (Cairo)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
              <input type="number" min={0} value={bostaCod || ''} onChange={(e) => setBostaCod(Number(e.target.value))} placeholder={`تحصيل عند الاستلام (${settings.currency})`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" />
              <input value={bostaAddr} onChange={(e) => setBostaAddr(e.target.value)} placeholder="العنوان التفصيلي" className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
            </div>
            <button
              type="button"
              disabled={busyId === 'bosta'}
              onClick={() => runAction('bosta', '/api/internal/integrations/bosta/shipment', { customerName: bostaName, phone: bostaPhone, city: bostaCity, address: bostaAddr, cod: bostaCod })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar text-white px-4 py-1.5 font-semibold disabled:opacity-50"
            >
              <Truck className="h-3.5 w-3.5" />إنشاء شحنة Bosta
            </button>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2"><Truck className="h-4 w-4 text-accent" />إنشاء بوليصة شحن (Aramex)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={aramexName} onChange={(e) => setAramexName(e.target.value)} placeholder="اسم المستلم" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
              <input value={aramexPhone} onChange={(e) => setAramexPhone(e.target.value)} placeholder="هاتف المستلم" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
              <input value={aramexCity} onChange={(e) => setAramexCity(e.target.value)} placeholder="المدينة" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
              <input value={aramexCountry} onChange={(e) => setAramexCountry(e.target.value.toUpperCase())} maxLength={2} placeholder="رمز الدولة (EG / SA)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
              <input type="number" min={0.1} step={0.1} value={aramexWeight} onChange={(e) => setAramexWeight(Number(e.target.value))} placeholder="الوزن (كجم)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" />
              <input type="number" min={0} value={aramexCod || ''} onChange={(e) => setAramexCod(Number(e.target.value))} placeholder={`تحصيل COD (${settings.currency})`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" />
              <input value={aramexAddr} onChange={(e) => setAramexAddr(e.target.value)} placeholder="العنوان التفصيلي" className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2" />
            </div>
            <button
              type="button"
              disabled={busyId === 'aramex'}
              onClick={() => runAction('aramex', '/api/internal/integrations/aramex/shipment', { customerName: aramexName, phone: aramexPhone, city: aramexCity, countryCode: aramexCountry, address: aramexAddr, weightKg: aramexWeight, cod: aramexCod, currency: settings.currency || 'EGP' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar text-white px-4 py-1.5 font-semibold disabled:opacity-50"
            >
              <Truck className="h-3.5 w-3.5" />إنشاء شحنة Aramex
            </button>
          </div>
        </div>

        {/* E-Invoicing (ZATCA & ETA) */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4 text-xs">
          <div className="space-y-2">
            <h3 className="text-sm font-bold flex items-center gap-2"><ReceiptText className="h-4 w-4 text-accent" />إرسال فاتورة لهيئة الزكاة (ZATCA)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select value={zatcaMode} onChange={(e) => setZatcaMode(e.target.value as 'reporting' | 'clearance')} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2">
                <option value="reporting">إبلاغ فاتورة مبسّطة (B2C)</option>
                <option value="clearance">اعتماد فاتورة ضريبية (B2B)</option>
              </select>
              <input value={zatcaUuid} onChange={(e) => setZatcaUuid(e.target.value)} placeholder="UUID الفاتورة" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
              <input value={zatcaHash} onChange={(e) => setZatcaHash(e.target.value)} placeholder="Invoice Hash" className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
              <textarea value={zatcaXmlB64} onChange={(e) => setZatcaXmlB64(e.target.value)} rows={2} placeholder="محتوى XML الموقّع بصيغة Base64" className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
            </div>
            <button
              type="button"
              disabled={busyId === 'zatca'}
              onClick={() => runAction('zatca', '/api/internal/integrations/zatca/report', { mode: zatcaMode, uuid: zatcaUuid, invoiceHash: zatcaHash, invoiceBase64: zatcaXmlB64 })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar text-white px-4 py-1.5 font-semibold disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />إرسال الفاتورة إلى ZATCA
            </button>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <h3 className="text-sm font-bold flex items-center gap-2"><ReceiptText className="h-4 w-4 text-accent" />رفع مستند لمصلحة الضرائب المصرية (ETA)</h3>
            <textarea value={etaDocJson} onChange={(e) => setEtaDocJson(e.target.value)} rows={2} placeholder="مستند الفاتورة الموقّع بصيغة JSON" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num" dir="ltr" />
            <button
              type="button"
              disabled={busyId === 'eta_submit'}
              onClick={() => runAction('eta_submit', '/api/internal/integrations/eta/submit', { documentJson: etaDocJson })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar text-white px-4 py-1.5 font-semibold disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />إرسال المستند إلى ETA
            </button>
          </div>
        </div>

        {/* Biometric Push Endpoint */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-2"><Fingerprint className="h-4 w-4 text-accent" />استقبال بصمات الموظفين (ZKTeco / Webhook)</h3>
            {punches.length > 0 && (
              <button
                type="button"
                disabled={busyId === 'bio_all'}
                onClick={importAllPunches}
                className="rounded-lg bg-sidebar text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                ترحيل الكل للحضور ({punches.length})
              </button>
            )}
          </div>
          <p className="text-slate-500 leading-relaxed">
            أرسل طلبات الحضور من برنامج جهاز البصمة أو الوسيط المحلي إلى الرابط التالي مع الترويسة <code className="font-mono-num">X-Biometric-Secret</code> المطابقة لقيمة <code className="font-mono-num">BIOMETRIC_SYNC_SECRET</code> على الخادم:
          </p>
          <code className="block rounded-lg bg-slate-50 dark:bg-[#13101C] p-2.5 font-mono-num break-all text-[11px]" dir="ltr">
            POST {biometricEndpoint}
          </code>
          {punches.length > 0 && (
            <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pt-2">
              {punches.map((p) => (
                <div key={p.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span><b>{p.employeeName}</b> — {p.dateKey} ({p.status})</span>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => importPunchToHr(p)} className="text-accent font-semibold hover:underline">
                      ترحيل للحضور
                    </button>
                    <button type="button" onClick={() => dismissPunch(p.id)} title="حذف من القائمة" className="text-slate-400 hover:text-red-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {/* WooCommerce Store Sync Console */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-accent" />
                مزامنة متجر WooCommerce (المنتجات والطلبات)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                تتم القراءة عبر الخادم باستخدام WOOCOMMERCE_URL و WOOCOMMERCE_CONSUMER_KEY و WOOCOMMERCE_CONSUMER_SECRET في إعدادات البيئة.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyId === 'woo_products'}
                onClick={fetchWooProducts}
                className="rounded-lg bg-sidebar text-white px-3.5 py-1.5 font-semibold disabled:opacity-50"
              >
                {busyId === 'woo_products' ? 'جارٍ الجلب...' : 'جلب منتجات المتجر'}
              </button>
              <button
                type="button"
                disabled={busyId === 'woo_orders'}
                onClick={fetchWooOrders}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 font-semibold disabled:opacity-50"
              >
                {busyId === 'woo_orders' ? 'جارٍ الجلب...' : 'جلب أحدث الطلبات'}
              </button>
              {wooProducts.length > 0 && (
                <button
                  type="button"
                  disabled={busyId === 'woo_import'}
                  onClick={importWooProductsToInventory}
                  className="rounded-lg bg-emerald-600 text-white px-3.5 py-1.5 font-semibold disabled:opacity-50"
                >
                  {busyId === 'woo_import' ? 'جارٍ الاستيراد...' : `استيراد للمخزون (${wooProducts.length})`}
                </button>
              )}
            </div>
          </div>

          {wooProducts.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#13101C] text-slate-500">
                  <tr>
                    <th className="py-2 px-3 text-right">المنتج</th>
                    <th className="py-2 px-3 text-right">SKU</th>
                    <th className="py-2 px-3 text-right">التصنيف</th>
                    <th className="py-2 px-3 text-left">السعر</th>
                    <th className="py-2 px-3 text-center">المخزون</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {wooProducts.map((wp) => (
                    <tr key={wp.id}>
                      <td className="py-2 px-3 font-medium">{wp.name}</td>
                      <td className="py-2 px-3 font-mono-num">{wp.sku || `WC-${wp.id}`}</td>
                      <td className="py-2 px-3">{wp.category}</td>
                      <td className="py-2 px-3 text-left font-mono-num">{wp.price.toLocaleString('en-US')}</td>
                      <td className="py-2 px-3 text-center font-mono-num">{wp.stockQty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {wooOrders.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#13101C] text-slate-500">
                  <tr>
                    <th className="py-2 px-3 text-right">رقم الطلب</th>
                    <th className="py-2 px-3 text-right">العميل</th>
                    <th className="py-2 px-3 text-center">الأصناف</th>
                    <th className="py-2 px-3 text-left">الإجمالي</th>
                    <th className="py-2 px-3 text-center">الحالة</th>
                    <th className="py-2 px-3 text-right">التاريخ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {wooOrders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-2 px-3 font-mono-num font-semibold">#{ord.number}</td>
                      <td className="py-2 px-3">{ord.customerName}</td>
                      <td className="py-2 px-3 text-center font-mono-num">{ord.itemsCount}</td>
                      <td className="py-2 px-3 text-left font-mono-num">{ord.total.toLocaleString('en-US')} {ord.currency}</td>
                      <td className="py-2 px-3 text-center">{ord.status}</td>
                      <td className="py-2 px-3 font-mono-num text-[11px]">{ord.dateCreated.slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
