import React, { useMemo, useState } from 'react';
import { Download, Plus, Printer, ShieldCheck, Trash2, Wrench } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useErpPlus } from '../context/ErpPlusContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { exportWarrantyToExcel } from '../lib/exportExcel';
import { WarrantyPrintModal } from '../components/WarrantyPrintModal';
import type { WarrantyStatus, WarrantyTicketRecord } from '../types';

const STATUS_LABELS: Record<WarrantyStatus, string> = {
  received: 'مستلم',
  diagnosing: 'قيد الفحص',
  repairing: 'قيد الصيانة',
  ready: 'جاهز للتسليم',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

const STATUS_CLASSES: Record<WarrantyStatus, string> = {
  received: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  diagnosing: 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300',
  repairing: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  ready: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300',
  delivered: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  cancelled: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300',
};

export const WarrantyView: React.FC = () => {
  const { settings, isManager, pushToast } = useWarehouse();
  const { contacts } = useErp();
  const { warrantyTickets, createWarrantyTicket, updateWarrantyStatus, deleteWarrantyTicket } = useErpPlus();

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [productName, setProductName] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [issue, setIssue] = useState('');
  const [warrantyExpiry, setWarrantyExpiry] = useState('');
  const [estimatedCost, setEstimatedCost] = useState(0);
  const [notes, setNotes] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | WarrantyStatus>('all');
  const [search, setSearch] = useState('');
  const [printTicket, setPrintTicket] = useState<WarrantyTicketRecord | null>(null);

  const cur = settings.currency || 'ج.م';
  const today = formatDateKey();

  const stats = useMemo(() => {
    const openCount = warrantyTickets.filter((t) => !['delivered', 'cancelled'].includes(t.status)).length;
    const readyCount = warrantyTickets.filter((t) => t.status === 'ready').length;
    const underWarrantyCount = warrantyTickets.filter((t) => t.warrantyExpiry && t.warrantyExpiry >= today).length;
    const totalEstimated = warrantyTickets
      .filter((t) => t.status !== 'cancelled')
      .reduce((s, t) => s + Number(t.estimatedCost || 0), 0);
    return { openCount, readyCount, underWarrantyCount, totalEstimated };
  }, [warrantyTickets, today]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warrantyTickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.ticketNumber.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.productName.toLowerCase().includes(q) ||
        t.serialNumber.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q)
      );
    });
  }, [warrantyTickets, statusFilter, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !productName.trim() || !issue.trim()) {
      pushToast('بيانات ناقصة', 'أدخل اسم العميل والمنتج ووصف العطل.', 'warning');
      return;
    }
    try {
      await createWarrantyTicket({
        customerName,
        phone,
        productName,
        serialNumber,
        issue,
        warrantyExpiry,
        estimatedCost: Number(estimatedCost || 0),
        notes,
      });
      setCustomerName('');
      setPhone('');
      setProductName('');
      setSerialNumber('');
      setIssue('');
      setWarrantyExpiry('');
      setEstimatedCost(0);
      setNotes('');
    } catch (err) {
      pushToast('تعذر حفظ التذكرة', err instanceof Error ? err.message : 'حاول مرة أخرى.', 'critical');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">تذاكر مفتوحة</p>
          <p className="mt-1 text-2xl font-bold font-mono-num">{stats.openCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">جاهزة للتسليم</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-indigo-600 dark:text-indigo-400">{stats.readyCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">ضمن الضمان</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-600 dark:text-emerald-400">{stats.underWarrantyCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">إجمالي التكلفة التقديرية</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-accent">
            {stats.totalEstimated.toLocaleString('en-US')} {cur}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Wrench className="h-4 w-4 text-accent" />
          فتح تذكرة صيانة / ضمان جديدة
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            value={customerName}
            onChange={(e) => {
              const val = e.target.value;
              setCustomerName(val);
              const match = contacts.find((c) => c.name === val);
              if (match?.phone && !phone) setPhone(match.phone);
            }}
            list="warranty-contacts-list"
            placeholder="اسم العميل *"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          />
          <datalist id="warranty-contacts-list">
            {contacts.map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="رقم الهاتف"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          />
          <input
            value={productName}
            onChange={(e) => setProductName(e.target.value)}
            placeholder="المنتج / الجهاز *"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          />
          <input
            value={serialNumber}
            onChange={(e) => setSerialNumber(e.target.value)}
            placeholder="الرقم التسلسلي (S/N)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num"
          />
          <input
            value={issue}
            onChange={(e) => setIssue(e.target.value)}
            placeholder="وصف العطل أو المشكلة *"
            className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
          />
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-slate-500">انتهاء الضمان (اختياري)</label>
            <input
              type="date"
              value={warrantyExpiry}
              onChange={(e) => setWarrantyExpiry(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-sm font-mono-num"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-slate-500">التكلفة التقديرية ({cur})</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={estimatedCost || ''}
              onChange={(e) => setEstimatedCost(Number(e.target.value))}
              placeholder="0"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-sm font-mono-num"
            />
          </div>
        </div>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="ملاحظات فنية / ملحقات مستلمة مع الجهاز"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
        />
        <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">
          <Plus className="h-4 w-4" />
          تسجيل التذكرة
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${statusFilter === 'all' ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700'}`}
          >
            الكل ({warrantyTickets.length})
          </button>
          {(Object.keys(STATUS_LABELS) as WarrantyStatus[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${statusFilter === st ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700'}`}
            >
              {STATUS_LABELS[st]} ({warrantyTickets.filter((t) => t.status === st).length})
            </button>
          ))}
        </div>
        <div className="no-print flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم التذكرة / العميل / السيريال..."
            className="flex-1 sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (filtered.length === 0) {
                pushToast('لا توجد بيانات', 'لا توجد تذاكر صيانة مطابقة للتصدير.', 'warning');
                return;
              }
              exportWarrantyToExcel(
                filtered.map((t) => ({
                  ticketNumber: t.ticketNumber,
                  dateKey: t.dateKey,
                  customerName: t.customerName,
                  phone: t.phone,
                  productName: t.productName,
                  serialNumber: t.serialNumber,
                  issue: t.issue,
                  warrantyExpiry: t.warrantyExpiry,
                  estimatedCost: Number(t.estimatedCost || 0),
                  statusLabel: STATUS_LABELS[t.status],
                  notes: t.notes,
                })),
                cur
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1525] px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            تصدير Excel
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">لا توجد تذاكر صيانة أو ضمان مطابقة.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">رقم التذكرة</th>
                  <th className="px-4 py-3">العميل</th>
                  <th className="px-4 py-3">المنتج والسيريال</th>
                  <th className="px-4 py-3">العطل</th>
                  <th className="px-4 py-3">الضمان</th>
                  <th className="px-4 py-3">التكلفة</th>
                  <th className="px-4 py-3">الحالة</th>
                  <th className="no-print px-4 py-3 text-left">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((t) => {
                  const inWarranty = Boolean(t.warrantyExpiry && t.warrantyExpiry >= today);
                  return (
                    <tr key={t.id}>
                      <td className="px-4 py-3 font-mono-num text-xs font-bold text-accent">
                        {t.ticketNumber}
                        <div className="text-[11px] font-normal text-slate-400">{t.dateKey}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{t.customerName}</div>
                        <div className="text-xs font-mono-num text-slate-500" dir="ltr">{t.phone || '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{t.productName}</div>
                        <div className="text-xs font-mono-num text-slate-500">{t.serialNumber || 'بدون سيريال'}</div>
                      </td>
                      <td className="px-4 py-3 text-xs max-w-xs">{t.issue}</td>
                      <td className="px-4 py-3 text-xs">
                        {t.warrantyExpiry ? (
                          <span className={`inline-flex items-center gap-1 font-semibold ${inWarranty ? 'text-emerald-600' : 'text-red-600'}`}>
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {inWarranty ? 'ساري' : 'منتهي'} ({t.warrantyExpiry})
                          </span>
                        ) : (
                          <span className="text-slate-400">غير محدد</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono-num font-bold">
                        {Number(t.estimatedCost || 0).toLocaleString('en-US')} {cur}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={t.status}
                          onChange={(e) => updateWarrantyStatus(t.id, e.target.value as WarrantyStatus)}
                          className={`rounded-lg px-2 py-1 text-xs font-bold border border-transparent ${STATUS_CLASSES[t.status]}`}
                        >
                          {(Object.keys(STATUS_LABELS) as WarrantyStatus[]).map((st) => (
                            <option key={st} value={st} className="bg-white text-slate-900">
                              {STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="no-print px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPrintTicket(t)}
                            title="طباعة إيصال الصيانة / إشعار واتساب"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {isManager && (
                            <button type="button" onClick={() => deleteWarrantyTicket(t.id)} className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-900/60">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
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

      <WarrantyPrintModal
        ticket={printTicket}
        settings={settings}
        onClose={() => setPrintTicket(null)}
      />
    </div>
  );
};
