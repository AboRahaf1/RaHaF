import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Download, History, Printer, Search, TrendingUp, Wallet } from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { useErp } from '../context/ErpContext';
import {
  exportAuditLogToExcel,
  exportCommissionsToExcel,
  exportProfitReportToExcel,
} from '../lib/exportExcel';
import { formatDateKey } from '../lib/firebase';

type ReportTab = 'profits' | 'cashflow' | 'audit';
type AuditModule = 'all' | 'فواتير' | 'مخزون' | 'سندات' | 'مصروفات';

export const ReportsView: React.FC = () => {
  const { invoices, products, movements, settings, canAction } = useWarehouse();
  const { expenses, ledgerPayments } = useErp();

  const defaultFrom = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return formatDateKey(d);
  }, []);

  const [tab, setTab] = useState<ReportTab>('profits');
  const [fromDate, setFromDate] = useState(defaultFrom);
  const [toDate, setToDate] = useState(formatDateKey());
  const [commissionRate, setCommissionRate] = useState(2);
  const [auditModule, setAuditModule] = useState<AuditModule>('all');
  const [auditSearch, setAuditSearch] = useState('');

  const cur = settings.currency || 'ج.م';

  const completedInRange = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          inv.status === 'completed' &&
          inv.dateKey >= fromDate &&
          inv.dateKey <= toDate
      ),
    [invoices, fromDate, toDate]
  );

  const expensesInRange = useMemo(
    () => expenses.filter((e) => e.dateKey >= fromDate && e.dateKey <= toDate),
    [expenses, fromDate, toDate]
  );

  const paymentsInRange = useMemo(
    () => ledgerPayments.filter((p) => p.dateKey >= fromDate && p.dateKey <= toDate),
    [ledgerPayments, fromDate, toDate]
  );

  const dailyRows = useMemo(() => {
    const map = new Map<
      string,
      { dateKey: string; revenue: number; cost: number; purchases: number; profit: number; invoiceCount: number }
    >();

    completedInRange.forEach((inv) => {
      const curr = map.get(inv.dateKey) || {
        dateKey: inv.dateKey,
        revenue: 0,
        cost: 0,
        purchases: 0,
        profit: 0,
        invoiceCount: 0,
      };
      if (inv.type === 'sale') {
        const cogs = inv.items.reduce((s, it) => s + it.buyPrice * it.quantity, 0);
        curr.revenue += inv.total;
        curr.cost += cogs;
        curr.profit += inv.profit;
        curr.invoiceCount += 1;
      } else {
        curr.purchases += inv.total;
      }
      map.set(inv.dateKey, curr);
    });

    return Array.from(map.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [completedInRange]);

  const totals = useMemo(() => {
    return dailyRows.reduce(
      (acc, r) => ({
        revenue: acc.revenue + r.revenue,
        cost: acc.cost + r.cost,
        purchases: acc.purchases + r.purchases,
        profit: acc.profit + r.profit,
        invoices: acc.invoices + r.invoiceCount,
      }),
      { revenue: 0, cost: 0, purchases: 0, profit: 0, invoices: 0 }
    );
  }, [dailyRows]);

  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
    completedInRange
      .filter((i) => i.type === 'sale')
      .forEach((inv) => {
        inv.items.forEach((it) => {
          const prev = map.get(it.productId) || { name: it.name, qty: 0, revenue: 0, profit: 0 };
          prev.qty += it.quantity;
          prev.revenue += it.lineTotal;
          prev.profit += (it.unitPrice - it.buyPrice) * it.quantity;
          map.set(it.productId, prev);
        });
      });
    return Array.from(map.values())
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 8);
  }, [completedInRange]);

  const expectedInventoryProfit = useMemo(
    () => products.reduce((sum, p) => sum + p.quantity * Math.max(0, p.sellPrice - p.buyPrice), 0),
    [products]
  );

  const paymentBreakdown = useMemo(() => {
    const map: Record<'cash' | 'card' | 'transfer' | 'credit', { label: string; count: number; total: number }> = {
      cash: { label: 'نقدي (كاش)', count: 0, total: 0 },
      card: { label: 'بطاقة بنكية', count: 0, total: 0 },
      transfer: { label: 'تحويل / محفظة', count: 0, total: 0 },
      credit: { label: 'آجل', count: 0, total: 0 },
    };
    completedInRange
      .filter((i) => i.type === 'sale')
      .forEach((inv) => {
        const key = inv.paymentMethod || 'cash';
        map[key].count += 1;
        map[key].total += inv.total;
      });
    return Object.values(map);
  }, [completedInRange]);

  const slowMovingStock = useMemo(() => {
    const soldIds = new Set<string>();
    completedInRange
      .filter((i) => i.type === 'sale')
      .forEach((inv) => inv.items.forEach((it) => soldIds.add(it.productId)));
    return products
      .filter((p) => p.quantity > 0 && !soldIds.has(p.id))
      .map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        qty: p.quantity,
        tiedCapital: Number((p.quantity * p.buyPrice).toFixed(2)),
      }))
      .sort((a, b) => b.tiedCapital - a.tiedCapital)
      .slice(0, 12);
  }, [completedInRange, products]);

  const totalTiedCapital = useMemo(
    () => slowMovingStock.reduce((s, r) => s + r.tiedCapital, 0),
    [slowMovingStock]
  );

  // Cash flow metrics
  const cashFlow = useMemo(() => {
    const cashSales = completedInRange
      .filter((i) => i.type === 'sale' && i.paymentMethod !== 'credit')
      .reduce((s, i) => s + i.total, 0);
    const receipts = paymentsInRange
      .filter((p) => p.type === 'receipt')
      .reduce((s, p) => s + p.amount, 0);
    const cashPurchases = completedInRange
      .filter((i) => i.type === 'purchase' && i.paymentMethod !== 'credit')
      .reduce((s, i) => s + i.total, 0);
    const supplierPayments = paymentsInRange
      .filter((p) => p.type === 'payment')
      .reduce((s, p) => s + p.amount, 0);
    const totalExpenses = expensesInRange.reduce((s, e) => s + e.amount, 0);

    const inflow = cashSales + receipts;
    const outflow = cashPurchases + supplierPayments + totalExpenses;
    const netCash = inflow - outflow;
    return { cashSales, receipts, cashPurchases, supplierPayments, totalExpenses, inflow, outflow, netCash };
  }, [completedInRange, paymentsInRange, expensesInRange]);

  // Seller / cashier leaderboard & commissions
  const sellerStats = useMemo(() => {
    const rate = Number.isFinite(commissionRate) ? Math.max(0, Math.min(50, commissionRate)) : 0;
    const map = new Map<string, { seller: string; invoicesCount: number; salesTotal: number; profitTotal: number }>();
    completedInRange
      .filter((i) => i.type === 'sale')
      .forEach((inv) => {
        const key = inv.createdByName || 'غير معروف';
        const prev = map.get(key) || { seller: key, invoicesCount: 0, salesTotal: 0, profitTotal: 0 };
        prev.invoicesCount += 1;
        prev.salesTotal += inv.total;
        prev.profitTotal += inv.profit;
        map.set(key, prev);
      });
    return Array.from(map.values())
      .map((r) => ({
        ...r,
        commissionRate: rate,
        commissionAmount: Number(((r.salesTotal * rate) / 100).toFixed(2)),
      }))
      .sort((a, b) => b.salesTotal - a.salesTotal);
  }, [completedInRange, commissionRate]);

  // Unified live audit trail
  const auditEntries = useMemo(() => {
    const list: Array<{
      id: string;
      dateKey: string;
      sortTime: number;
      module: Exclude<AuditModule, 'all'>;
      action: string;
      actor: string;
      amount: number | null;
      details: string;
    }> = [];

    invoices.forEach((inv) => {
      if (inv.dateKey < fromDate || inv.dateKey > toDate) return;
      list.push({
        id: `inv-${inv.id}`,
        dateKey: inv.dateKey,
        sortTime: inv.createdAt?.toMillis() || Date.parse(inv.dateKey) || 0,
        module: 'فواتير',
        action: inv.status === 'cancelled' ? 'إلغاء فاتورة' : inv.type === 'sale' ? 'إصدار فاتورة بيع' : 'تسجيل فاتورة شراء',
        actor: inv.createdByName || '—',
        amount: inv.total,
        details: `${inv.invoiceNumber} · ${inv.customerName || 'نقدي'} (${inv.items.length} صنف)`,
      });
    });

    movements.forEach((m) => {
      if (m.dateKey < fromDate || m.dateKey > toDate) return;
      const actionMap = {
        sale: 'صرف بيع',
        purchase: 'توريد شراء',
        adjustment_in: 'تسوية إضافة',
        adjustment_out: 'تسوية خصم',
      };
      list.push({
        id: `mov-${m.id}`,
        dateKey: m.dateKey,
        sortTime: m.createdAt?.toMillis() || Date.parse(m.dateKey) || 0,
        module: 'مخزون',
        action: actionMap[m.type],
        actor: m.createdByName || '—',
        amount: m.totalValue,
        details: `${m.productName} · كمية ${m.quantity} (${m.previousQty} ← ${m.newQty})${m.note ? ` · ${m.note}` : ''}`,
      });
    });

    paymentsInRange.forEach((p) => {
      list.push({
        id: `pay-${p.id}`,
        dateKey: p.dateKey,
        sortTime: p.createdAt?.toMillis() || Date.parse(p.dateKey) || 0,
        module: 'سندات',
        action: p.type === 'receipt' ? 'سند قبض' : 'سند صرف',
        actor: 'إدارة الحسابات',
        amount: p.amount,
        details: `${p.contactName}${p.reference ? ` · مرجع ${p.reference}` : ''}${p.notes ? ` · ${p.notes}` : ''}`,
      });
    });

    expensesInRange.forEach((e) => {
      list.push({
        id: `exp-${e.id}`,
        dateKey: e.dateKey,
        sortTime: e.createdAt?.toMillis() || Date.parse(e.dateKey) || 0,
        module: 'مصروفات',
        action: 'تسجيل مصروف',
        actor: 'الإدارة المالية',
        amount: e.amount,
        details: `${e.title}${e.notes ? ` · ${e.notes}` : ''}`,
      });
    });

    const q = auditSearch.trim().toLowerCase();
    return list
      .filter((item) => {
        if (auditModule !== 'all' && item.module !== auditModule) return false;
        if (!q) return true;
        return (
          item.action.toLowerCase().includes(q) ||
          item.actor.toLowerCase().includes(q) ||
          item.details.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.sortTime - a.sortTime || b.dateKey.localeCompare(a.dateKey));
  }, [invoices, movements, paymentsInRange, expensesInRange, fromDate, toDate, auditModule, auditSearch]);

  const applyPreset = (preset: 'today' | '7d' | '30d' | 'month' | 'year') => {
    const now = new Date();
    const end = formatDateKey(now);
    const start = new Date(now);
    if (preset === '7d') start.setDate(start.getDate() - 6);
    else if (preset === '30d') start.setDate(start.getDate() - 29);
    else if (preset === 'month') start.setDate(1);
    else if (preset === 'year') {
      start.setMonth(0);
      start.setDate(1);
    }
    setFromDate(formatDateKey(start));
    setToDate(end);
  };

  const margin = totals.revenue > 0 ? (totals.profit / totals.revenue) * 100 : 0;

  const handleExportCurrent = () => {
    if (tab === 'profits') exportProfitReportToExcel(dailyRows, cur);
    else if (tab === 'cashflow') exportCommissionsToExcel(sellerStats, cur);
    else exportAuditLogToExcel(auditEntries, cur);
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            التقارير المالية والتدفقات وسجل التدقيق
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            تحليل الأرباح، التدفقات النقدية، عمولات البائعين، ومتابعة جميع الحركات داخل النظام
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAction('reports', 'print') && (
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <Printer className="h-4 w-4" />
              طباعة التقرير
            </button>
          )}
          {canAction('reports', 'export') && (
            <button
              onClick={handleExportCurrent}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white"
            >
              <Download className="h-4 w-4" />
              تصدير إلى Excel
            </button>
          )}
        </div>
      </div>

      {/* Report Sub-Tabs */}
      <div className="no-print flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('profits')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold ${
            tab === 'profits'
              ? 'bg-sidebar text-white'
              : 'bg-white dark:bg-[#171321] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          الأرباح اليومية والمبيعات
        </button>
        <button
          type="button"
          onClick={() => setTab('cashflow')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold ${
            tab === 'cashflow'
              ? 'bg-sidebar text-white'
              : 'bg-white dark:bg-[#171321] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Wallet className="h-4 w-4" />
          التدفقات النقدية وعمولات البائعين
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold ${
            tab === 'audit'
              ? 'bg-sidebar text-white'
              : 'bg-white dark:bg-[#171321] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          <History className="h-4 w-4" />
          سجل التدقيق والنشاط ({auditEntries.length})
        </button>
      </div>

      {/* Date Range Controls */}
      <div className="no-print flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4 text-xs">
        <div className="flex items-center gap-2">
          <label className="text-slate-500">من تاريخ:</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-1.5 font-mono-num"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-slate-500">إلى تاريخ:</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-1.5 font-mono-num"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['today', 'اليوم'],
              ['7d', '7 أيام'],
              ['30d', '30 يوم'],
              ['month', 'هذا الشهر'],
              ['year', 'السنة'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => applyPreset(id)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-slate-500 mr-auto">
          {totals.invoices} فاتورة بيع ضمن الفترة المحددة
        </span>
      </div>

      {tab === 'profits' && (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
              <p className="text-xs text-slate-500">إجمالي إيرادات المبيعات</p>
              <p className="mt-2 text-xl font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
                {totals.revenue.toLocaleString('en-US')} {cur}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
              <p className="text-xs text-slate-500">تكلفة البضاعة المباعة</p>
              <p className="mt-2 text-xl font-bold font-mono-num text-slate-900 dark:text-white">
                {totals.cost.toLocaleString('en-US')} {cur}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
              <p className="text-xs text-slate-500">صافي الربح المحقق</p>
              <p className="mt-2 text-xl font-bold font-mono-num text-accent">
                {totals.profit.toLocaleString('en-US')} {cur}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">هامش الربح: {margin.toFixed(1)}%</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
              <p className="text-xs text-slate-500">الربح المتوقع بالمخزون</p>
              <p className="mt-2 text-xl font-bold font-mono-num text-blue-600 dark:text-blue-400">
                {expectedInventoryProfit.toLocaleString('en-US')} {cur}
              </p>
            </div>
          </div>

          {/* Daily Profit Bar Chart */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
              مقارنة المبيعات والتكلفة والأرباح اليومية
            </h2>
            {dailyRows.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">
                لا توجد مبيعات في الفترة المحددة
              </p>
            ) : (
              <div className="h-[270px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={[...dailyRows].reverse().map((r) => ({ ...r, day: r.dateKey.slice(5) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={52} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#171321',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                    <Legend />
                    <Bar dataKey="revenue" name="المبيعات" fill="#16A34A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="cost" name="التكلفة" fill="#EA580C" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="profit" name="صافي الربح" fill="#6D28D9" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Daily Table & Top Profitable Products */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] overflow-x-auto">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">جدول الأرباح اليومية</h2>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/70 dark:bg-[#120F1B]">
                    <th className="py-2.5 px-4 text-right font-semibold">التاريخ</th>
                    <th className="py-2.5 px-3 text-center font-semibold">فواتير</th>
                    <th className="py-2.5 px-3 text-left font-semibold">المبيعات</th>
                    <th className="py-2.5 px-3 text-left font-semibold">التكلفة</th>
                    <th className="py-2.5 px-3 text-left font-semibold">المشتريات</th>
                    <th className="py-2.5 px-4 text-left font-semibold">صافي الربح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dailyRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">لا توجد بيانات</td>
                    </tr>
                  ) : (
                    dailyRows.map((r) => (
                      <tr key={r.dateKey}>
                        <td className="py-2.5 px-4 font-mono-num font-medium">{r.dateKey}</td>
                        <td className="py-2.5 px-3 text-center font-mono-num">{r.invoiceCount}</td>
                        <td className="py-2.5 px-3 text-left font-mono-num">{r.revenue.toLocaleString('en-US')}</td>
                        <td className="py-2.5 px-3 text-left font-mono-num">{r.cost.toLocaleString('en-US')}</td>
                        <td className="py-2.5 px-3 text-left font-mono-num">{r.purchases.toLocaleString('en-US')}</td>
                        <td className="py-2.5 px-4 text-left font-mono-num font-bold text-accent">
                          {r.profit.toLocaleString('en-US')} {cur}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">الأصناف الأعلى ربحية</h2>
              {topProducts.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">لا توجد مبيعات في هذه الفترة</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topProducts.map((p, i) => (
                    <div key={i} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-white truncate">{p.name}</p>
                        <p className="text-slate-500">بيع {p.qty} وحدة</p>
                      </div>
                      <span className="font-mono-num font-bold text-emerald-600 shrink-0">
                        +{p.profit.toLocaleString('en-US')} {cur}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Payment Methods Breakdown & Slow-Moving Stock */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">تحليل المبيعات حسب طريقة الدفع</h2>
              <div className="space-y-3">
                {paymentBreakdown.map((pm) => {
                  const pct = totals.revenue > 0 ? Math.min(100, Math.round((pm.total / totals.revenue) * 100)) : 0;
                  return (
                    <div key={pm.label} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold">{pm.label} <span className="text-slate-400">({pm.count} فاتورة)</span></span>
                        <span className="font-mono-num font-bold">{pm.total.toLocaleString('en-US')} {cur} ({pct}%)</span>
                      </div>
                      <progress
                        value={pct}
                        max={100}
                        className="w-full h-2 rounded-full overflow-hidden accent-[#4B2378]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">الأصناف الراكدة (لم تُبع في الفترة)</h2>
                <span className="text-[11px] font-mono-num font-bold text-amber-600">
                  رأس مال مجمّد: {totalTiedCapital.toLocaleString('en-US')} {cur}
                </span>
              </div>
              {slowMovingStock.length === 0 ? (
                <p className="py-6 text-center text-xs text-emerald-600 font-semibold">ممتاز! جميع الأصناف المتوفرة لها مبيعات في هذه الفترة.</p>
              ) : (
                <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {slowMovingStock.map((s) => (
                    <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{s.name}</p>
                        <p className="text-[11px] text-slate-500">{s.category} · رصيد: {s.qty}</p>
                      </div>
                      <span className="font-mono-num font-bold text-amber-600 shrink-0">
                        {s.tiedCapital.toLocaleString('en-US')} {cur}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {tab === 'cashflow' && (
        <div className="space-y-5">
          {/* Cash Flow Statement */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
              <p className="text-xs text-slate-500">إجمالي التدفقات الداخلة (تحصيل فعلي)</p>
              <p className="mt-2 text-2xl font-bold font-mono-num text-emerald-600">
                +{cashFlow.inflow.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                مبيعات فورية: {cashFlow.cashSales.toLocaleString('en-US')} · سندات قبض: {cashFlow.receipts.toLocaleString('en-US')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
              <p className="text-xs text-slate-500">إجمالي التدفقات الخارجة (مدفوعات ومصروفات)</p>
              <p className="mt-2 text-2xl font-bold font-mono-num text-red-600">
                −{cashFlow.outflow.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                مشتريات: {cashFlow.cashPurchases.toLocaleString('en-US')} · صرف: {cashFlow.supplierPayments.toLocaleString('en-US')} · مصروفات: {cashFlow.totalExpenses.toLocaleString('en-US')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-4">
              <p className="text-xs text-slate-500">صافي التدفق النقدي للفترة</p>
              <p className={`mt-2 text-2xl font-bold font-mono-num ${cashFlow.netCash >= 0 ? 'text-accent' : 'text-red-600'}`}>
                {cashFlow.netCash.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">لا يشمل الفواتير الآجلة غير المحصلة</p>
            </div>
          </div>

          {/* Seller / Cashier Performance & Commissions */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Award className="h-4 w-4 text-accent" />
                أداء البائعين والكاشير وحاسبة العمولات
              </h2>
              <div className="flex items-center gap-2 text-xs">
                <label className="text-slate-500">نسبة العمولة من المبيعات (%):</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={commissionRate}
                  onChange={(e) => setCommissionRate(Number(e.target.value))}
                  className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5 font-mono-num text-center font-bold"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 dark:bg-[#120F1B] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">البائع / الكاشير</th>
                    <th className="py-2.5 px-3 text-center font-semibold">عدد الفواتير</th>
                    <th className="py-2.5 px-3 text-left font-semibold">إجمالي المبيعات</th>
                    <th className="py-2.5 px-3 text-left font-semibold">صافي الربح المحقق</th>
                    <th className="py-2.5 px-4 text-left font-semibold">العمولة المستحقة ({commissionRate}%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sellerStats.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">لا توجد مبيعات في هذه الفترة.</td>
                    </tr>
                  ) : (
                    sellerStats.map((s) => (
                      <tr key={s.seller}>
                        <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">{s.seller}</td>
                        <td className="py-2.5 px-3 text-center font-mono-num">{s.invoicesCount}</td>
                        <td className="py-2.5 px-3 text-left font-mono-num font-semibold">{s.salesTotal.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                        <td className="py-2.5 px-3 text-left font-mono-num text-emerald-600">{s.profitTotal.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                        <td className="py-2.5 px-4 text-left font-mono-num font-bold text-accent">{s.commissionAmount.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="بحث في سجل التدقيق بالاسم أو رقم الفاتورة أو البيان..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] pr-9 pl-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {(['all', 'فواتير', 'مخزون', 'سندات', 'مصروفات'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAuditModule(m)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    auditModule === m
                      ? 'bg-accent text-white'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m === 'all' ? 'كل الأقسام' : m}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full text-xs text-right">
              <thead className="sticky top-0 bg-slate-50 dark:bg-[#120F1B] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">التاريخ</th>
                  <th className="py-2.5 px-3 font-semibold">القسم</th>
                  <th className="py-2.5 px-3 font-semibold">الإجراء</th>
                  <th className="py-2.5 px-3 font-semibold">المستخدم</th>
                  <th className="py-2.5 px-3 text-left font-semibold">القيمة</th>
                  <th className="py-2.5 px-3 font-semibold">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditEntries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">لا توجد أحداث مسجلة ضمن الفلتر الحالي.</td>
                  </tr>
                ) : (
                  auditEntries.slice(0, 250).map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">{e.dateKey}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-medium">{e.module}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-accent">{e.action}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">{e.actor}</td>
                      <td className="py-2.5 px-3 text-left font-mono-num font-bold whitespace-nowrap">
                        {e.amount !== null ? `${e.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${cur}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{e.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
