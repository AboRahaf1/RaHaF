import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpLeft,
  BarChart3,
  Package,
  Plus,
  ScanBarcode,
  ShoppingCart,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { useErp } from '../context/ErpContext';
import type { NavSection } from '../types';
import { formatDateKey } from '../lib/firebase';

const SALES_TARGET_KEY = 'rahaf_monthly_sales_target_v1';

type RangeKey = 'today' | 'week' | 'month' | 'all';

interface Props {
  onNavigate: (section: NavSection) => void;
}

export const DashboardView: React.FC<Props> = ({ onNavigate }) => {
  const {
    profile,
    products,
    invoices,
    movements,
    lowStockProducts,
    settings,
    isManager,
    seedSampleData,
    loadingData,
  } = useWarehouse();
  const { contacts, expenses } = useErp();

  const [range, setRange] = useState<RangeKey>('month');
  const [seeding, setSeeding] = useState(false);
  const [monthlyTarget, setMonthlyTarget] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(SALES_TARGET_KEY));
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState('');

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    return h < 12 ? 'صباح الخير' : 'مساء الخير';
  }, []);

  const filteredInvoices = useMemo(() => {
    const completed = invoices.filter((i) => i.status === 'completed');
    const now = new Date();
    const todayKey = formatDateKey(now);
    if (range === 'today') return completed.filter((i) => i.dateKey === todayKey);
    if (range === 'all') return completed;
    const days = range === 'week' ? 7 : 30;
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - (days - 1));
    const cutoffKey = formatDateKey(cutoff);
    return completed.filter((i) => i.dateKey >= cutoffKey);
  }, [invoices, range]);

  const stats = useMemo(() => {
    let salesTotal = 0;
    let purchaseTotal = 0;
    let netProfit = 0;
    let salesCount = 0;

    filteredInvoices.forEach((inv) => {
      if (inv.type === 'sale') {
        salesTotal += inv.total;
        netProfit += inv.profit;
        salesCount++;
      } else {
        purchaseTotal += inv.total;
      }
    });

    const inventoryValue = products.reduce((sum, p) => sum + p.quantity * p.buyPrice, 0);
    const totalUnits = products.reduce((sum, p) => sum + p.quantity, 0);

    return { salesTotal, purchaseTotal, netProfit, salesCount, inventoryValue, totalUnits };
  }, [filteredInvoices, products]);

  const executive = useMemo(() => {
    const completed = invoices.filter((i) => i.status === 'completed' && i.type === 'sale');
    const now = new Date();
    const todayKey = formatDateKey(now);
    const yest = new Date(now);
    yest.setDate(yest.getDate() - 1);
    const yestKey = formatDateKey(yest);
    const monthPrefix = todayKey.slice(0, 7);

    const todaySales = completed.filter((i) => i.dateKey === todayKey).reduce((s, i) => s + i.total, 0);
    const yesterdaySales = completed.filter((i) => i.dateKey === yestKey).reduce((s, i) => s + i.total, 0);
    const monthSales = completed.filter((i) => i.dateKey.startsWith(monthPrefix)).reduce((s, i) => s + i.total, 0);

    const aov = stats.salesCount > 0 ? stats.salesTotal / stats.salesCount : 0;
    const growthPct = yesterdaySales > 0 ? ((todaySales - yesterdaySales) / yesterdaySales) * 100 : null;

    let receivables = 0;
    let payables = 0;
    contacts.forEach((c) => {
      if (c.balance > 0) receivables += c.balance;
      else if (c.balance < 0) payables += Math.abs(c.balance);
    });

    const periodExpenses = expenses
      .filter((e) => {
        if (range === 'today') return e.dateKey === todayKey;
        if (range === 'all') return true;
        const days = range === 'week' ? 7 : 30;
        const cutoff = new Date(now);
        cutoff.setDate(cutoff.getDate() - (days - 1));
        return e.dateKey >= formatDateKey(cutoff);
      })
      .reduce((s, e) => s + e.amount, 0);

    const netOperating = stats.netProfit - periodExpenses;
    return { todaySales, yesterdaySales, monthSales, aov, growthPct, receivables, payables, periodExpenses, netOperating };
  }, [invoices, contacts, expenses, range, stats.salesCount, stats.salesTotal, stats.netProfit]);

  const handleSaveTarget = () => {
    const val = Math.max(0, Number(targetInput) || 0);
    setMonthlyTarget(val);
    try {
      localStorage.setItem(SALES_TARGET_KEY, String(val));
    } catch {
      // ignore storage errors
    }
    setEditingTarget(false);
  };

  const chartData = useMemo(() => {
    const byDate = new Map<string, { date: string; الإيرادات: number; المصروفات: number; الأرباح: number }>();
    const days = range === 'week' ? 7 : range === 'today' ? 1 : 14;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = formatDateKey(d);
      byDate.set(key, {
        date: key.slice(5),
        الإيرادات: 0,
        المصروفات: 0,
        الأرباح: 0,
      });
    }
    filteredInvoices.forEach((inv) => {
      const existing = byDate.get(inv.dateKey) || {
        date: inv.dateKey.slice(5),
        الإيرادات: 0,
        المصروفات: 0,
        الأرباح: 0,
      };
      if (inv.type === 'sale') {
        existing.الإيرادات = Number((existing.الإيرادات + inv.total).toFixed(2));
        existing.الأرباح = Number((existing.الأرباح + inv.profit).toFixed(2));
      } else {
        existing.المصروفات = Number((existing.المصروفات + inv.total).toFixed(2));
      }
      byDate.set(inv.dateKey, existing);
    });
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, val]) => val);
  }, [filteredInvoices, range]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedSampleData();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {greeting}، {profile?.displayName || 'المدير'}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            ملخص الأداء المالي والمخزون · {settings.businessName}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-[#1E192B] p-1">
          {([
            ['today', 'اليوم'],
            ['week', 'أسبوع'],
            ['month', 'شهر'],
            ['all', 'الكل'],
          ] as Array<[RangeKey, string]>).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setRange(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition whitespace-nowrap ${
                range === k
                  ? 'bg-white dark:bg-[#322848] text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State Onboarding Banner */}
      {!loadingData && products.length === 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              مخزنك جاهز لبدء تسجيل الأصناف
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              أضف أول صنف يدوياً أو حمّل بيانات تجريبية جاهزة مع باركود وتنبيهات نفاذ لاختبار كل ميزات النظام فوراً.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {isManager && (
              <button
                onClick={handleSeed}
                disabled={seeding}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition whitespace-nowrap"
              >
                {seeding ? 'جارٍ التحميل...' : 'تحميل أصناف تجريبية'}
              </button>
            )}
            <button
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              إضافة أول صنف
            </button>
          </div>
        </div>
      )}

      {/* 4 KPI Strip (matches ERP reference style) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>إجمالي المبيعات</span>
            <ShoppingCart className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white font-mono-num">
            {stats.salesTotal.toLocaleString('en-US')} <span className="text-sm font-normal text-slate-500">{settings.currency}</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {stats.salesCount} فاتورة مبيعات مكتملة
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>صافي الأرباح</span>
            <TrendingUp className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white font-mono-num">
            {stats.netProfit.toLocaleString('en-US')} <span className="text-sm font-normal text-slate-500">{settings.currency}</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            هامش ربح {stats.salesTotal > 0 ? ((stats.netProfit / stats.salesTotal) * 100).toFixed(1) : '0'}%
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>قيمة المخزون بالتكلفة</span>
            <Package className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white font-mono-num">
            {stats.inventoryValue.toLocaleString('en-US')} <span className="text-sm font-normal text-slate-500">{settings.currency}</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {products.length} صنف · {stats.totalUnits.toLocaleString('en-US')} وحدة متاحة
          </p>
        </div>

        <button
          onClick={() => onNavigate('alerts')}
          className="text-right rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 hover:border-amber-400 dark:hover:border-amber-600 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>تنبيهات قرب النفاذ</span>
            <AlertTriangle className={`h-4 w-4 ${lowStockProducts.length > 0 ? 'text-amber-600' : 'text-slate-400'}`} />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white font-mono-num">
            {lowStockProducts.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {lowStockProducts.filter((p) => p.quantity === 0).length} صنف نفذ تماماً
          </p>
        </button>
      </div>

      {/* Executive Benchmarks & Monthly Sales Target */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
          <p className="text-[11px] text-slate-500">متوسط قيمة الفاتورة (AOV)</p>
          <p className="mt-1.5 text-lg font-bold font-mono-num text-slate-900 dark:text-white">
            {executive.aov.toLocaleString('en-US', { maximumFractionDigits: 1 })} <span className="text-xs font-normal text-slate-500">{settings.currency}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            مبيعات اليوم: {executive.todaySales.toLocaleString('en-US')}
            {executive.growthPct !== null && (
              <span className={`mr-1.5 font-mono-num font-bold ${executive.growthPct >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                ({executive.growthPct >= 0 ? '+' : ''}{executive.growthPct.toFixed(0)}% عن أمس)
              </span>
            )}
          </p>
        </div>

        <button
          onClick={() => onNavigate('crm')}
          className="text-right rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4 hover:border-accent transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>الذمم المالية (لنا / علينا)</span>
            <Wallet className="h-3.5 w-3.5 text-accent" />
          </div>
          <p className="mt-1.5 text-sm font-bold font-mono-num text-emerald-600">
            لنا: {executive.receivables.toLocaleString('en-US', { maximumFractionDigits: 0 })} {settings.currency}
          </p>
          <p className="mt-0.5 text-xs font-bold font-mono-num text-amber-600">
            علينا: {executive.payables.toLocaleString('en-US', { maximumFractionDigits: 0 })} {settings.currency}
          </p>
        </button>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
          <p className="text-[11px] text-slate-500">صافي الربح بعد المصروفات</p>
          <p className={`mt-1.5 text-lg font-bold font-mono-num ${executive.netOperating >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {executive.netOperating.toLocaleString('en-US', { maximumFractionDigits: 0 })} <span className="text-xs font-normal text-slate-500">{settings.currency}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            المصروفات المسجلة: {executive.periodExpenses.toLocaleString('en-US', { maximumFractionDigits: 0 })} {settings.currency}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Target className="h-3.5 w-3.5 text-accent" />
              هدف المبيعات الشهري
            </span>
            <button
              type="button"
              onClick={() => {
                setTargetInput(monthlyTarget > 0 ? String(monthlyTarget) : '');
                setEditingTarget((v) => !v);
              }}
              className="text-accent font-semibold hover:underline"
            >
              {editingTarget ? 'إلغاء' : monthlyTarget > 0 ? 'تعديل' : 'تحديد'}
            </button>
          </div>
          {editingTarget ? (
            <div className="mt-2 flex gap-1.5">
              <input
                type="number"
                min={0}
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                placeholder={`الهدف (${settings.currency})`}
                className="flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2 py-1 text-xs font-mono-num"
              />
              <button
                type="button"
                onClick={handleSaveTarget}
                className="rounded bg-accent px-2.5 py-1 text-xs font-bold text-white"
              >
                حفظ
              </button>
            </div>
          ) : monthlyTarget > 0 ? (
            <>
              <div className="mt-1.5 flex items-baseline justify-between text-xs">
                <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                  {executive.monthSales.toLocaleString('en-US', { maximumFractionDigits: 0 })} / {monthlyTarget.toLocaleString('en-US')}
                </span>
                <span className="font-mono-num font-bold text-accent">
                  {Math.min(100, Math.round((executive.monthSales / monthlyTarget) * 100))}%
                </span>
              </div>
              <progress
                value={Math.min(100, Math.round((executive.monthSales / monthlyTarget) * 100))}
                max={100}
                className="mt-2 w-full h-2 rounded-full overflow-hidden accent-[#4B2378]"
              />
            </>
          ) : (
            <p className="mt-2 text-xs text-slate-400">
              حققت هذا الشهر {executive.monthSales.toLocaleString('en-US', { maximumFractionDigits: 0 })} {settings.currency}. اضغط «تحديد» لوضع هدف.
            </p>
          )}
        </div>
      </div>

      {/* Main Revenue vs Expenses Chart */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              الإيرادات مقابل المشتريات والأرباح
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              متابعة الأداء المالي اليومي بوحدة ({settings.currency})
            </p>
          </div>
          <button
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline whitespace-nowrap"
          >
            فتح التقرير المالي المفصل
            <ArrowUpLeft className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-[290px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#16A34A" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#EA580C" stopOpacity={0.14} />
                  <stop offset="95%" stopColor="#EA580C" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={52} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#171321',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                  color: '#fff',
                  fontSize: '12px',
                  direction: 'rtl',
                }}
              />
              <Area type="monotone" dataKey="الإيرادات" stroke="#16A34A" strokeWidth={2.2} fill="url(#revGrad)" />
              <Area type="monotone" dataKey="المصروفات" stroke="#EA580C" strokeWidth={2} fill="url(#expGrad)" />
              <Area type="monotone" dataKey="الأرباح" stroke="#6D28D9" strokeWidth={2} fillOpacity={0} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom 3-Column Reference Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Quick Actions */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">إجراءات سريعة</h3>
          <div className="space-y-1.5">
            {[
              { label: 'إنشاء فاتورة بيع سريعة', icon: ShoppingCart, target: 'pos' as NavSection },
              { label: 'مسح باركود إدخال / إخراج', icon: ScanBarcode, target: 'barcode' as NavSection },
              { label: 'إدارة الأصناف والكميات', icon: Package, target: 'inventory' as NavSection },
              { label: 'تقارير الأرباح اليومية', icon: BarChart3, target: 'reports' as NavSection },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.target}
                  onClick={() => onNavigate(item.target)}
                  className="w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32] transition cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-accent" />
                    {item.label}
                  </span>
                  <ArrowUpLeft className="h-4 w-4 text-slate-400" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Recent Movements */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">آخر حركات المخزون</h3>
            <button onClick={() => onNavigate('movements')} className="text-xs text-accent hover:underline">
              عرض الكل
            </button>
          </div>
          {movements.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              لا توجد حركات مسجلة بعد
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {movements.slice(0, 5).map((m) => (
                <div key={m.id} className="flex items-center justify-between py-2.5 text-xs gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-white truncate">{m.productName}</p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {m.type === 'sale'
                        ? 'بيع'
                        : m.type === 'purchase'
                        ? 'شراء'
                        : m.type === 'adjustment_in'
                        ? 'إضافة'
                        : 'صرف'}{' '}
                      · {m.dateKey}
                    </p>
                  </div>
                  <span
                    className={`font-mono-num font-semibold shrink-0 ${
                      m.type === 'sale' || m.type === 'adjustment_out'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {m.type === 'sale' || m.type === 'adjustment_out' ? '-' : '+'}
                    {m.quantity}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock Warnings */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">أصناف قرب النفاذ</h3>
            <button onClick={() => onNavigate('alerts')} className="text-xs text-accent hover:underline">
              إدارة التنبيهات
            </button>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 py-8 text-center">
              جميع الأصناف فوق الحد الأدنى للمخزون
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {lowStockProducts.slice(0, 5).map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2.5 text-xs gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-white truncate">{p.name}</p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      الحد الأدنى {p.minStock} {p.unit}
                    </p>
                  </div>
                  <span
                    className={`font-mono-num font-semibold shrink-0 ${
                      p.quantity === 0 ? 'text-red-600' : 'text-amber-600'
                    }`}
                  >
                    {p.quantity === 0 ? 'نفذ (0)' : `${p.quantity} متبقي`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
