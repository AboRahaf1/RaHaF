import React, { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Play,
  Plug,
  Plus,
  Power,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Webhook,
} from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { API_SCOPE_META, WEBHOOK_EVENT_META } from '../lib/apiClient';
import { ExternalIntegrationsPanel } from '../components/ExternalIntegrationsPanel';
import type { ApiScope, WebhookConfig, WebhookEvent } from '../types';

type TabId = 'keys' | 'webhooks' | 'connectors' | 'docs' | 'logs';
type SnippetLang = 'curl' | 'js' | 'php' | 'python';

const ALL_SCOPES: ApiScope[] = API_SCOPE_META.map((s) => s.id);

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const ApiIntegrationView: React.FC = () => {
  const {
    workspaceId,
    isManager,
    apiKeys,
    webhooks,
    apiLogs,
    apiKeyUsage,
    apiGatewayOnline,
    apiLastSyncAt,
    apiPendingCount,
    createApiKey,
    toggleApiKey,
    deleteApiKey,
    createWebhook,
    toggleWebhook,
    deleteWebhook,
    testWebhook,
    syncApiGatewayNow,
    pushToast,
  } = useWarehouse();

  const [tab, setTab] = useState<TabId>('keys');
  const [copiedId, setCopiedId] = useState('');
  const [syncingManual, setSyncingManual] = useState(false);

  // Create API Key form
  const [keyLabel, setKeyLabel] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<ApiScope[]>([
    'products:read',
    'orders:create',
    'settings:read',
  ]);
  const [rateLimit, setRateLimit] = useState(60);
  const [originsText, setOriginsText] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<{ label: string; rawKey: string } | null>(null);

  // Webhook form
  const [hookLabel, setHookLabel] = useState('');
  const [hookUrl, setHookUrl] = useState('');
  const [hookEvents, setHookEvents] = useState<WebhookEvent[]>(['order.created', 'stock.low']);
  const [creatingHook, setCreatingHook] = useState(false);
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [testingHookId, setTestingHookId] = useState('');
  const [hookTestResults, setHookTestResults] = useState<Record<string, { ok: boolean; status: number; error?: string }>>({});

  // Docs & Live Tester
  const [snippetLang, setSnippetLang] = useState<SnippetLang>('curl');
  const [testerKey, setTesterKey] = useState('');
  const [testerEndpoint, setTesterEndpoint] = useState<'health' | 'products' | 'invoices' | 'settings'>('products');
  const [testingApi, setTestingApi] = useState(false);
  const [testerResult, setTesterResult] = useState<{ status: number; body: string } | null>(null);

  const baseUrl = useMemo(() => `${window.location.origin}/api/v1`, []);
  const activeKeysCount = apiKeys.filter((k) => k.active).length;

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      pushToast('تنبيه', 'تعذر النسخ التلقائي، يرجى النسخ يدوياً.', 'warning');
    }
  };

  const handleManualSync = async () => {
    setSyncingManual(true);
    try {
      await syncApiGatewayNow();
      pushToast('تمت المزامنة', 'تم تحديث بوابة API ببيانات مساحتك.', 'success');
    } finally {
      setSyncingManual(false);
    }
  };

  const toggleScope = (scope: ApiScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const toggleHookEvent = (ev: WebhookEvent) => {
    setHookEvents((prev) =>
      prev.includes(ev) ? prev.filter((e) => e !== ev) : [...prev, ev]
    );
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyLabel.trim()) {
      pushToast('بيانات ناقصة', 'اكتب اسماً واضحاً للمفتاح (مثل: موقع المتجر).', 'warning');
      return;
    }
    if (selectedScopes.length === 0) {
      pushToast('بيانات ناقصة', 'اختر صلاحية واحدة على الأقل.', 'warning');
      return;
    }
    setCreatingKey(true);
    try {
      const res = await createApiKey({
        label: keyLabel,
        scopes: selectedScopes,
        allowedOriginsText: originsText,
        rateLimitPerMin: rateLimit,
      });
      setNewlyCreatedKey({ label: res.record.label, rawKey: res.rawKey });
      setTesterKey(res.rawKey);
      setKeyLabel('');
      setOriginsText('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر إنشاء المفتاح.', 'critical');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hookLabel.trim() || !hookUrl.trim()) {
      pushToast('بيانات ناقصة', 'أدخل اسم الرابط ورابط Webhook الكامل.', 'warning');
      return;
    }
    if (hookEvents.length === 0) {
      pushToast('بيانات ناقصة', 'اختر حدثاً واحداً على الأقل.', 'warning');
      return;
    }
    setCreatingHook(true);
    try {
      await createWebhook({
        label: hookLabel,
        url: hookUrl,
        events: hookEvents,
      });
      setHookLabel('');
      setHookUrl('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر حفظ Webhook.', 'critical');
    } finally {
      setCreatingHook(false);
    }
  };

  const handleTestWebhook = async (hook: WebhookConfig) => {
    setTestingHookId(hook.id);
    try {
      const res = await testWebhook(hook);
      setHookTestResults((prev) => ({ ...prev, [hook.id]: res }));
      pushToast(
        res.ok ? 'نجح الاختبار' : 'فشل الاختبار',
        res.ok ? `استجاب الخادم برمز ${res.status}` : res.error || `رمز الخطأ ${res.status}`,
        res.ok ? 'success' : 'warning'
      );
    } finally {
      setTestingHookId('');
    }
  };

  const handleRunTester = async () => {
    setTestingApi(true);
    setTesterResult(null);
    try {
      const headers: Record<string, string> = {};
      if (testerEndpoint !== 'health' && testerKey.trim()) {
        headers['X-API-Key'] = testerKey.trim();
      }
      const resp = await fetch(`${baseUrl}/${testerEndpoint}`, { headers });
      const text = await resp.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // leave plain text
      }
      setTesterResult({ status: resp.status, body: formatted });
    } catch (err) {
      setTesterResult({
        status: 0,
        body: err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.',
      });
    } finally {
      setTestingApi(false);
    }
  };

  const snippets: Record<SnippetLang, string> = {
    curl: `# جلب الأصناف المتوفرة في مخزنك
curl -X GET "${baseUrl}/products?inStock=true" \\
  -H "X-API-Key: YOUR_API_KEY"

# إرسال طلب بيع من موقعك إلى RaHaF_Soft
curl -X POST "${baseUrl}/orders" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: YOUR_API_KEY" \\
  -d '{
    "customerName": "أحمد محمد",
    "customerContact": "01000000000",
    "paymentMethod": "transfer",
    "items": [
      { "barcode": "6221000100011", "quantity": 2 }
    ]
  }'`,
    js: `const API_URL = "${baseUrl}";
const API_KEY = process.env.RAHAF_API_KEY; // احفظ المفتاح في الخادم فقط

// جلب الأصناف
const res = await fetch(\`\${API_URL}/products?inStock=true\`, {
  headers: { "X-API-Key": API_KEY }
});
const { products } = await res.json();

// إرسال طلب بيع جديد
const orderRes = await fetch(\`\${API_URL}/orders\`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-API-Key": API_KEY
  },
  body: JSON.stringify({
    customerName: "أحمد محمد",
    paymentMethod: "transfer",
    items: [{ barcode: "6221000100011", quantity: 1 }]
  })
});
console.log(await orderRes.json());`,
    php: `<?php
$apiUrl = "${baseUrl}";
$apiKey = getenv("RAHAF_API_KEY");

// جلب الأصناف
$ch = curl_init("$apiUrl/products?inStock=true");
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, ["X-API-Key: $apiKey"]);
$response = curl_exec($ch);
curl_close($ch);
$data = json_decode($response, true);
print_r($data['products']);`,
    python: `import os, requests

API_URL = "${baseUrl}"
API_KEY = os.environ["RAHAF_API_KEY"]
headers = {"X-API-Key": API_KEY}

# جلب الأصناف
r = requests.get(f"{API_URL}/products", params={"inStock": "true"}, headers=headers)
print(r.json())

# إرسال طلب بيع
order = {
    "customerName": "أحمد محمد",
    "paymentMethod": "transfer",
    "items": [{"barcode": "6221000100011", "quantity": 1}]
}
print(requests.post(f"{API_URL}/orders", json=order, headers=headers).json())`,
  };

  if (!isManager) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-8 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-amber-500 mb-3" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">صلاحية غير متاحة</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          إدارة مفاتيح الربط البرمجي (API) متاحة فقط لمدير المخزن أو مدير النظام.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Gateway Status Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Code2 className="h-5 w-5 text-accent" />
              الربط البرمجي (API) للمتاجر والمواقع الخارجية
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              اربط موقعك الإلكتروني أو متجرك (WooCommerce / Shopify / Laravel / تطبيق خاص) مباشرة بمساحتك المستقلة{' '}
              <span className="font-mono-num font-semibold text-slate-900 dark:text-white" dir="ltr">
                {workspaceId}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                apiGatewayOnline
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${apiGatewayOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {apiGatewayOnline ? 'البوابة متصلة وجاهزة' : 'بانتظار المزامنة'}
            </span>
            <button
              type="button"
              onClick={handleManualSync}
              disabled={syncingManual}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingManual ? 'animate-spin' : ''}`} />
              مزامنة الآن
            </button>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] p-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">المفاتيح النشطة</p>
            <p className="mt-1 text-lg font-bold font-mono-num text-slate-900 dark:text-white">{activeKeysCount}</p>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] p-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">روابط Webhooks</p>
            <p className="mt-1 text-lg font-bold font-mono-num text-slate-900 dark:text-white">{webhooks.filter((w) => w.active).length}</p>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] p-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">طلبات قيد التنفيذ</p>
            <p className="mt-1 text-lg font-bold font-mono-num text-slate-900 dark:text-white">{apiPendingCount}</p>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#13101C] p-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">آخر مزامنة</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
              {formatDateTime(apiLastSyncAt)}
            </p>
          </div>
        </div>

        {/* Base URL Bar */}
        <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] p-2.5">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0 px-1">رابط الـ API الأساسي:</span>
          <code className="flex-1 font-mono text-xs text-slate-900 dark:text-slate-100 truncate px-1" dir="ltr">
            {baseUrl}
          </code>
          <button
            type="button"
            onClick={() => copyText('base-url', baseUrl)}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-sidebar text-white px-3 py-1.5 text-xs font-semibold hover:opacity-90 shrink-0"
          >
            {copiedId === 'base-url' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedId === 'base-url' ? 'تم النسخ' : 'نسخ الرابط'}
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          تعمل بوابة الـ API مباشرة عبر نفس خادم البرنامج، وتُسجّل الطلبات والكميات الواردة تلقائياً في قاعدة بيانات مساحتك بمجرد فتح البرنامج ومزامنته.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            { id: 'keys', label: 'مفاتيح الربط (API Keys)', icon: KeyRound },
            { id: 'webhooks', label: 'الإشعارات الفورية (Webhooks)', icon: Webhook },
            { id: 'connectors', label: 'بوابات الربط الخارجي', icon: Plug },
            { id: 'docs', label: 'التوثيق والأمثلة والتجربة', icon: Code2 },
            { id: 'logs', label: `سجل الطلبات (${apiLogs.length})`, icon: Activity },
          ] as Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                active
                  ? 'bg-sidebar text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: API Keys */}
      {tab === 'keys' && (
        <div className="space-y-6">
          {newlyCreatedKey && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                    تم إنشاء المفتاح «{newlyCreatedKey.label}» — انسخه الآن
                  </h3>
                  <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                    لأسباب أمنية، لا يُحفظ المفتاح الكامل في قاعدة البيانات ولن يظهر مرة أخرى بعد إغلاق هذه الرسالة.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewlyCreatedKey(null)}
                  className="text-xs font-semibold text-amber-800 dark:text-amber-300 underline"
                >
                  إخفاء
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <code
                  className="flex-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono text-xs text-slate-900 dark:text-white break-all"
                  dir="ltr"
                >
                  {newlyCreatedKey.rawKey}
                </code>
                <button
                  type="button"
                  onClick={() => copyText('new-key', newlyCreatedKey.rawKey)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 text-white px-4 py-2 text-xs font-semibold hover:bg-amber-700 shrink-0"
                >
                  {copiedId === 'new-key' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedId === 'new-key' ? 'تم النسخ' : 'نسخ المفتاح'}
                </button>
              </div>
            </div>
          )}

          {/* Create Form */}
          <form
            onSubmit={handleCreateKey}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="h-4 w-4 text-accent" />
              إنشاء مفتاح API جديد
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  اسم المفتاح / الجهة المرتبطة
                </label>
                <input
                  type="text"
                  value={keyLabel}
                  onChange={(e) => setKeyLabel(e.target.value)}
                  placeholder="مثال: متجر ووردبريس الرئيسي"
                  maxLength={120}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  الحد الأقصى (طلب / دقيقة)
                </label>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={rateLimit}
                  onChange={(e) => setRateLimit(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">صلاحيات المفتاح:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {API_SCOPE_META.map((scope) => {
                  const checked = selectedScopes.includes(scope.id);
                  return (
                    <label
                      key={scope.id}
                      className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer transition ${
                        checked
                          ? 'border-accent bg-accent/5'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleScope(scope.id)}
                        className="mt-0.5"
                      />
                      <span className="text-xs">
                        <span className="block font-semibold text-slate-900 dark:text-white">{scope.label}</span>
                        <span className="block text-slate-500 dark:text-slate-400 mt-0.5">{scope.description}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="mt-2 flex gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedScopes([...ALL_SCOPES])}
                  className="text-accent font-semibold hover:underline"
                >
                  تحديد الكل
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedScopes(['products:read'])}
                  className="text-slate-500 hover:underline"
                >
                  قراءة فقط
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                النطاقات المسموح لها من المتصفح (اختياري — CORS)
              </label>
              <input
                type="text"
                value={originsText}
                onChange={(e) => setOriginsText(e.target.value)}
                placeholder="مثال: https://mystore.com, https://shop.example.com"
                dir="ltr"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                اتركه فارغاً إذا كان الربط يتم من خادم خارجي (PHP / Node / Python). استخدمه فقط إذا كنت ستتصل من متصفح موقع محدد.
              </p>
            </div>

            <button
              type="submit"
              disabled={creatingKey}
              className="inline-flex items-center gap-2 rounded-lg bg-sidebar text-white px-5 py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {creatingKey ? 'جارٍ الإنشاء...' : 'توليد مفتاح API'}
            </button>
          </form>

          {/* Existing Keys List */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">المفاتيح المسجلة ({apiKeys.length})</h2>
            </div>
            {apiKeys.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                لا توجد مفاتيح API بعد. أنشئ أول مفتاح للبدء في ربط موقعك بالبرنامج.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold">الاسم</th>
                      <th className="px-4 py-3 font-semibold">المفتاح (مخفي)</th>
                      <th className="px-4 py-3 font-semibold">الصلاحيات</th>
                      <th className="px-4 py-3 font-semibold">الاستخدام</th>
                      <th className="px-4 py-3 font-semibold">الحالة</th>
                      <th className="px-4 py-3 font-semibold text-left">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {apiKeys.map((k) => {
                      const usage = apiKeyUsage[k.id];
                      return (
                        <tr key={k.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            {k.label}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap" dir="ltr">
                            {k.prefix}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                            {k.scopes.length} صلاحية ({k.rateLimitPerMin}/د)
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {usage ? `${usage.requestsCount} طلب — ${formatDateTime(usage.lastUsedAt)}` : 'لم يُستخدم بعد'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${
                                k.active
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              {k.active ? 'مفعّل' : 'موقوف'}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => toggleApiKey(k.id, !k.active)}
                                title={k.active ? 'إيقاف المفتاح' : 'تفعيل المفتاح'}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Power className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteApiKey(k.id)}
                                title="حذف المفتاح"
                                className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Webhooks */}
      {tab === 'webhooks' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateWebhook}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Webhook className="h-4 w-4 text-accent" />
              إضافة رابط إشعارات فورية (Webhook)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">اسم الرابط</label>
                <input
                  type="text"
                  value={hookLabel}
                  onChange={(e) => setHookLabel(e.target.value)}
                  placeholder="مثال: إشعارات الطلبات في المتجر"
                  maxLength={120}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">رابط الاستقبال (URL)</label>
                <input
                  type="url"
                  value={hookUrl}
                  onChange={(e) => setHookUrl(e.target.value)}
                  placeholder="https://my-site.com/webhooks/rahaf"
                  dir="ltr"
                  maxLength={500}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {WEBHOOK_EVENT_META.map((ev) => {
                const checked = hookEvents.includes(ev.id);
                return (
                  <label
                    key={ev.id}
                    className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer ${
                      checked ? 'border-accent bg-accent/5' : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleHookEvent(ev.id)}
                      className="mt-0.5"
                    />
                    <span className="text-xs">
                      <span className="block font-semibold text-slate-900 dark:text-white">{ev.label}</span>
                      <span className="block text-slate-500 dark:text-slate-400 mt-0.5">{ev.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            <button
              type="submit"
              disabled={creatingHook}
              className="inline-flex items-center gap-2 rounded-lg bg-sidebar text-white px-5 py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {creatingHook ? 'جارٍ الحفظ...' : 'إضافة Webhook'}
            </button>
          </form>

          <div className="space-y-3">
            {webhooks.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                لا توجد روابط Webhooks مسجلة حالياً.
              </div>
            ) : (
              webhooks.map((hook) => {
                const revealed = Boolean(revealedSecrets[hook.id]);
                const testRes = hookTestResults[hook.id];
                return (
                  <div
                    key={hook.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{hook.label}</h3>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                          {hook.url}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleTestWebhook(hook)}
                          disabled={testingHookId === hook.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {testingHookId === hook.id ? 'جارٍ الإرسال...' : 'إرسال اختبار'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleWebhook(hook.id, !hook.active)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteWebhook(hook.id)}
                          className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">مفتاح التوقيع (HMAC-SHA256):</span>
                      <code className="rounded bg-slate-100 dark:bg-[#13101C] px-2 py-0.5 font-mono" dir="ltr">
                        {revealed ? hook.signingSecret : `${hook.signingSecret.slice(0, 10)}••••••••••`}
                      </code>
                      <button
                        type="button"
                        onClick={() => setRevealedSecrets((p) => ({ ...p, [hook.id]: !p[hook.id] }))}
                        className="p-1 text-slate-500 hover:text-slate-700 dark:hover:text-white"
                      >
                        {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(`sec-${hook.id}`, hook.signingSecret)}
                        className="p-1 text-slate-500 hover:text-slate-700 dark:hover:text-white"
                      >
                        {copiedId === `sec-${hook.id}` ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                      <span className="ms-auto text-slate-500">
                        الأحداث: {hook.events.length} | {hook.active ? 'مفعّل' : 'موقوف'}
                      </span>
                    </div>

                    {testRes && (
                      <p
                        className={`text-xs font-semibold ${
                          testRes.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {testRes.ok
                          ? `نجح الاختبار (HTTP ${testRes.status})`
                          : `تعذر التسليم: ${testRes.error || `HTTP ${testRes.status}`}`}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Tab: External Integrations Hub */}
      {tab === 'connectors' && <ExternalIntegrationsPanel />}

      {/* Tab 3: Docs & Live Tester */}
      {tab === 'docs' && (
        <div className="space-y-6">
          {/* Endpoints Reference */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">المسارات المتاحة (Endpoints)</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {[
                { method: 'GET', path: '/health', scope: 'بدون مفتاح', desc: 'فحص حالة بوابة API.' },
                { method: 'GET', path: '/products', scope: 'products:read', desc: 'جلب الأصناف (يدعم search, barcode, category, inStock, limit).' },
                { method: 'GET', path: '/products/:id', scope: 'products:read', desc: 'جلب صنف واحد بالمعرّف أو الباركود.' },
                { method: 'POST', path: '/products', scope: 'products:write', desc: 'إضافة صنف جديد إلى المخزن.' },
                { method: 'PATCH', path: '/products/:id/stock', scope: 'products:write', desc: 'تعديل رصيد صنف (عبر quantity أو delta).' },
                { method: 'GET', path: '/invoices', scope: 'invoices:read', desc: 'عرض الفواتير (يدعم type, dateKey, limit).' },
                { method: 'POST', path: '/orders', scope: 'orders:create', desc: 'إرسال طلب بيع من المتجر الخارجي وخصم المخزون تلقائياً.' },
                { method: 'GET', path: '/settings', scope: 'settings:read', desc: 'قراءة اسم النشاط والعملة ونسبة الضريبة.' },
              ].map((ep) => (
                <div key={`${ep.method}-${ep.path}`} className="py-2.5 flex flex-wrap items-center gap-3">
                  <span
                    className={`w-14 text-center rounded px-2 py-0.5 font-mono font-bold ${
                      ep.method === 'GET'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : ep.method === 'POST'
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {ep.method}
                  </span>
                  <code className="font-mono font-semibold text-slate-900 dark:text-white" dir="ltr">
                    {ep.path}
                  </code>
                  <span className="text-slate-500 dark:text-slate-400">({ep.scope})</span>
                  <span className="text-slate-600 dark:text-slate-300 ms-auto">{ep.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Code Examples */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">أمثلة كود جاهزة للربط</h2>
              <div className="flex items-center gap-1.5">
                {(['curl', 'js', 'php', 'python'] as SnippetLang[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setSnippetLang(lang)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold ${
                      snippetLang === lang
                        ? 'bg-sidebar text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'curl' ? 'cURL' : lang === 'js' ? 'JavaScript' : lang === 'php' ? 'PHP' : 'Python'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => copyText(`snip-${snippetLang}`, snippets[snippetLang])}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {copiedId === `snip-${snippetLang}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  نسخ
                </button>
              </div>
            </div>
            <pre
              className="rounded-lg bg-[#13101C] text-slate-100 p-4 text-xs font-mono overflow-x-auto leading-relaxed"
              dir="ltr"
            >
              {snippets[snippetLang]}
            </pre>
          </div>

          {/* Live API Tester */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">تجربة API مباشرة</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2">
                <input
                  type="password"
                  value={testerKey}
                  onChange={(e) => setTesterKey(e.target.value)}
                  placeholder="الصق مفتاح rhf_live_... للاختبار (لا يُحفظ)"
                  dir="ltr"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={testerEndpoint}
                onChange={(e) => setTesterEndpoint(e.target.value as typeof testerEndpoint)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                dir="ltr"
              >
                <option value="health">GET /health</option>
                <option value="products">GET /products</option>
                <option value="invoices">GET /invoices</option>
                <option value="settings">GET /settings</option>
              </select>
              <button
                type="button"
                onClick={handleRunTester}
                disabled={testingApi}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sidebar text-white px-4 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {testingApi ? 'جارٍ الإرسال...' : 'إرسال الطلب'}
              </button>
            </div>
            {testerResult && (
              <div className="space-y-1.5">
                <p
                  className={`text-xs font-bold ${
                    testerResult.status >= 200 && testerResult.status < 300
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  HTTP Status: {testerResult.status}
                </p>
                <pre
                  className="rounded-lg bg-[#13101C] text-slate-100 p-4 text-xs font-mono overflow-x-auto max-h-72"
                  dir="ltr"
                >
                  {testerResult.body}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Request Logs */}
      {tab === 'logs' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">آخر الطلبات الواردة من المواقع الخارجية</h2>
            <button
              type="button"
              onClick={handleManualSync}
              className="text-xs font-semibold text-accent hover:underline"
            >
              تحديث السجل
            </button>
          </div>
          {apiLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              لا توجد طلبات واردة مسجلة بعد.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 dark:bg-[#13101C] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold">الطريقة</th>
                    <th className="px-4 py-3 font-semibold">المسار</th>
                    <th className="px-4 py-3 font-semibold">الحالة</th>
                    <th className="px-4 py-3 font-semibold">المفتاح</th>
                    <th className="px-4 py-3 font-semibold">الملخص</th>
                    <th className="px-4 py-3 font-semibold">الوقت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {apiLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-700 dark:text-slate-200" dir="ltr">
                        {log.method}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                        {log.path}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-bold">
                        <span
                          className={
                            log.status < 300
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : log.status < 500
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                          }
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-200 whitespace-nowrap">{log.keyLabel}</td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{log.summary}</td>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(log.timestamp)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
