import React, { useMemo, useState } from 'react';
import { AlertTriangle, Bell, CheckCheck, FileSpreadsheet, KeyRound, Printer, Search, Send, Trash2 } from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { exportLowStockAlertsToExcel } from '../lib/exportExcel';
import type { NavSection, NotificationSeverity } from '../types';

interface Props {
  onNavigate: (s: NavSection) => void;
}

export const AlertsView: React.FC<Props> = ({ onNavigate }) => {
  const {
    lowStockProducts,
    notifications,
    unreadCount,
    openTicketsCount,
    pendingUsersCount,
    settings,
    isAdmin,
    isManager,
    markNotificationRead,
    markAllNotificationsRead,
    sendBroadcastNotification,
    deleteNotification,
    pushToast,
  } = useWarehouse();

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<NotificationSeverity>('info');
  const [sending, setSending] = useState(false);

  const [stockSearch, setStockSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'out' | 'low'>('all');
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'critical'>('all');

  const filteredLowStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return lowStockProducts.filter((p) => {
      if (stockFilter === 'out' && p.quantity !== 0) return false;
      if (stockFilter === 'low' && p.quantity === 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.supplier || '').toLowerCase().includes(q)
      );
    });
  }, [lowStockProducts, stockSearch, stockFilter]);

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (notifFilter === 'unread' && n.read) return false;
      if (notifFilter === 'critical' && n.severity !== 'critical' && n.severity !== 'warning') return false;
      return true;
    });
  }, [notifications, notifFilter]);

  const handleExportLowStock = () => {
    if (filteredLowStock.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد نواقص مطابقة للتصدير.', 'warning');
      return;
    }
    exportLowStockAlertsToExcel(
      filteredLowStock.map((p) => ({
        name: p.name,
        sku: p.sku || '',
        supplier: p.supplier || '',
        quantity: p.quantity,
        minStock: p.minStock,
        suggestedOrder: Math.max(1, p.minStock * 2 - p.quantity),
        buyPrice: p.buyPrice,
        statusLabel: p.quantity === 0 ? 'نفذ المخزون' : 'قرب النفاذ',
      })),
      settings.currency || 'ج.م'
    );
    pushToast('تم التصدير', 'تم تنزيل تقرير تنبيهات النواقص بصيغة Excel.', 'success');
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      await sendBroadcastNotification(title, message, severity);
      setTitle('');
      setMessage('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            التنبيهات الفورية وإشعارات المخزون
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lowStockProducts.length} صنف وصل للحد الأدنى · {unreadCount} إشعار غير مقروء
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={markAllNotificationsRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <CheckCheck className="h-4 w-4 text-accent" />
            تحديد الكل كمقروء
          </button>
        )}
      </div>

      {/* Pending Client Activation & Support Requests (Admin Only) */}
      {isAdmin && (openTicketsCount > 0 || pendingUsersCount > 0) && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/25 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="text-xs leading-relaxed">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                طلبات تفعيل ودعم بانتظار المراجعة
              </p>
              <p className="text-slate-700 dark:text-slate-300 mt-0.5">
                {pendingUsersCount > 0 && (
                  <span>
                    <strong className="font-mono-num">{pendingUsersCount}</strong> حساب عميل بانتظار التفعيل
                  </span>
                )}
                {pendingUsersCount > 0 && openTicketsCount > 0 && ' · '}
                {openTicketsCount > 0 && (
                  <span>
                    <strong className="font-mono-num">{openTicketsCount}</strong> طلب دعم / كود تفعيل مفتوح
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pendingUsersCount > 0 && (
              <button
                onClick={() => onNavigate('users')}
                className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                فتح المستخدمين وإصدار الكود
              </button>
            )}
            {openTicketsCount > 0 && (
              <button
                onClick={() => onNavigate('support')}
                className="rounded-lg border border-amber-400 dark:border-amber-700 bg-white dark:bg-[#171321] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                عرض طلبات الدعم ({openTicketsCount})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Live Low Stock Warning Panel */}
      <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            الأصناف التي وصلت للحد الأدنى أو نفذت ({filteredLowStock.length})
          </h2>
          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                placeholder="بحث بالصنف أو المورد..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] pr-8 pl-3 py-1.5 text-xs"
              />
            </div>
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as 'all' | 'out' | 'low')}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-2.5 py-1.5 text-xs"
            >
              <option value="all">الكل</option>
              <option value="out">نفذ المخزون</option>
              <option value="low">قرب النفاذ</option>
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة
            </button>
            <button
              type="button"
              onClick={handleExportLowStock}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </button>
            <button
              onClick={() => onNavigate('inventory')}
              className="text-xs text-accent hover:underline"
            >
              فتح المخزون
            </button>
          </div>
        </div>

        {filteredLowStock.length === 0 ? (
          <p className="py-6 text-center text-xs text-emerald-600">
            ممتاز — لا توجد أصناف نواقص مطابقة حالياً.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 text-right font-semibold">الصنف</th>
                  <th className="py-2 text-right font-semibold">المورد</th>
                  <th className="py-2 text-center font-semibold">المتبقي</th>
                  <th className="py-2 text-center font-semibold">الحد الأدنى</th>
                  <th className="py-2 text-center font-semibold">مقترح الطلب</th>
                  <th className="py-2 text-left font-semibold">سعر الشراء</th>
                  <th className="py-2 text-right font-semibold pr-3">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLowStock.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 font-medium text-slate-900 dark:text-white">{p.name}</td>
                    <td className="py-2.5 text-slate-500">{p.supplier || '—'}</td>
                    <td className="py-2.5 text-center font-mono-num font-bold">{p.quantity}</td>
                    <td className="py-2.5 text-center font-mono-num">{p.minStock}</td>
                    <td className="py-2.5 text-center font-mono-num text-indigo-600 dark:text-indigo-400 font-bold">
                      {Math.max(1, p.minStock * 2 - p.quantity)}
                    </td>
                    <td className="py-2.5 text-left font-mono-num">
                      {p.buyPrice.toLocaleString('en-US')} {settings.currency}
                    </td>
                    <td className="py-2.5 pr-3 font-medium">
                      {p.quantity === 0 ? (
                        <span className="text-red-600">نفذ المخزون</span>
                      ) : (
                        <span className="text-amber-600">قرب النفاذ</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="no-print grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Notifications Stream */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-accent" />
              سجل الإشعارات اللحظية ({filteredNotifications.length})
            </h2>
            <select
              value={notifFilter}
              onChange={(e) => setNotifFilter(e.target.value as 'all' | 'unread' | 'critical')}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-2.5 py-1 text-xs"
            >
              <option value="all">كل الإشعارات</option>
              <option value="unread">غير مقروءة فقط</option>
              <option value="critical">عاجلة / تنبيهات</option>
            </select>
          </div>

          {filteredNotifications.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">لا توجد إشعارات مطابقة</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
              {filteredNotifications.map((n) => (
                <div
                  key={n.id}
                  className={`py-3 flex items-start justify-between gap-3 ${
                    n.read ? 'opacity-65' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-bold ${
                          n.severity === 'critical'
                            ? 'text-red-600'
                            : n.severity === 'warning'
                            ? 'text-amber-600'
                            : n.severity === 'success'
                            ? 'text-emerald-600'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {n.title}
                      </span>
                      {!n.read && <span className="text-[10px] text-accent font-medium">· جديد</span>}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{n.message}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!n.read && (
                      <button
                        onClick={() => markNotificationRead(n.id)}
                        className="text-[11px] text-accent hover:underline px-1.5 py-1"
                      >
                        مقروء
                      </button>
                    )}
                    {isManager && (
                      <button
                        onClick={() => deleteNotification(n.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Instant Broadcast Composer */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            إرسال إشعار فوري للمستخدمين
          </h2>
          {isManager ? (
            <form onSubmit={handleBroadcast} className="space-y-3 text-xs">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="عنوان الإشعار..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2"
              />
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="نص الرسالة التي ستظهر فوراً على كافة الأجهزة المتصلة..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2"
              />
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as NotificationSeverity)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2"
              >
                <option value="info">معلومة عامة</option>
                <option value="success">تحديث إيجابي</option>
                <option value="warning">تنبيه مهم</option>
                <option value="critical">إشعار عاجل</option>
              </select>
              <button
                type="submit"
                disabled={sending}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-sm font-medium text-white disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {sending ? 'جارٍ الإرسال...' : 'إرسال الإشعار الآن'}
              </button>
            </form>
          ) : (
            <p className="text-xs text-slate-500">
              إرسال الإشعارات الجماعية متاح لمشرفي المخزن ومديري النظام فقط.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
