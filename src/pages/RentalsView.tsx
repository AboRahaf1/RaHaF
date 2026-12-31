import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Download,
  KeyRound,
  MessageCircle,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useErpPlus } from '../context/ErpPlusContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { exportRentalsToExcel } from '../lib/exportExcel';
import type { RentalContractRecord, RentalPeriod, RentalStatus } from '../types';

const PERIOD_LABELS: Record<RentalPeriod, string> = {
  daily: 'يومي',
  weekly: 'أسبوعي',
  monthly: 'شهري',
  yearly: 'سنوي',
};

const STATUS_LABELS: Record<RentalStatus, string> = {
  active: 'ساري',
  overdue: 'متأخر',
  returned: 'تم الإرجاع',
  cancelled: 'ملغي',
};

const STATUS_CLASSES: Record<RentalStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  overdue: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  returned: 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300',
  cancelled: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

const RENTAL_CATEGORIES = ['معدات', 'سيارات ومركبات', 'عقارات ووحدات', 'أجهزة', 'مستلزمات حفلات', 'أخرى'];

function normalizeWaPhone(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

export const RentalsView: React.FC = () => {
  const { settings, isManager, canAction, pushToast } = useWarehouse();
  const { contacts } = useErp();
  const {
    rentals,
    createRentalContract,
    recordRentalPayment,
    updateRentalStatus,
    deleteRentalContract,
  } = useErpPlus();

  const cur = settings.currency || 'ج.م';
  const today = formatDateKey();

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [assetName, setAssetName] = useState('');
  const [category, setCategory] = useState('معدات');
  const [period, setPeriod] = useState<RentalPeriod>('monthly');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState('');
  const [rentAmount, setRentAmount] = useState(0);
  const [depositAmount, setDepositAmount] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RentalStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<RentalContractRecord | null>(null);
  const [paymentInput, setPaymentInput] = useState(0);
  const [printContract, setPrintContract] = useState<RentalContractRecord | null>(null);

  const effectiveStatus = (r: RentalContractRecord): RentalStatus =>
    r.status === 'active' && r.endDate < today ? 'overdue' : r.status;

  const stats = useMemo(() => {
    let activeCount = 0;
    let overdueCount = 0;
    let totalCollected = 0;
    let totalDeposits = 0;
    for (const r of rentals) {
      const st = r.status === 'active' && r.endDate < today ? 'overdue' : r.status;
      if (st === 'active') activeCount += 1;
      if (st === 'overdue') overdueCount += 1;
      if (st !== 'cancelled') {
        totalCollected += Number(r.paidAmount || 0);
        if (st === 'active' || st === 'overdue') totalDeposits += Number(r.depositAmount || 0);
      }
    }
    return { activeCount, overdueCount, totalCollected, totalDeposits };
  }, [rentals, today]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rentals.filter((r) => {
      const st = r.status === 'active' && r.endDate < today ? 'overdue' : r.status;
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        r.contractNumber.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.assetName.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [rentals, statusFilter, search, today]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !assetName.trim()) {
      pushToast('بيانات ناقصة', 'أدخل اسم العميل والشيء المؤجّر.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await createRentalContract({
        customerName,
        phone,
        assetName,
        category,
        period,
        startDate,
        endDate,
        rentAmount: Number(rentAmount || 0),
        depositAmount: Number(depositAmount || 0),
        paidAmount: Number(paidAmount || 0),
        notes,
      });
      setCustomerName('');
      setPhone('');
      setAssetName('');
      setEndDate('');
      setRentAmount(0);
      setDepositAmount(0);
      setPaidAmount(0);
      setNotes('');
    } catch (err) {
      pushToast('تعذر حفظ العقد', err instanceof Error ? err.message : 'حاول مرة أخرى.', 'critical');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportRentalsToExcel(
      filtered.map((r) => {
        const st = effectiveStatus(r);
        return {
          contractNumber: r.contractNumber,
          customerName: r.customerName,
          phone: r.phone,
          assetName: r.assetName,
          category: r.category,
          periodLabel: PERIOD_LABELS[r.period],
          startDate: r.startDate,
          endDate: r.endDate,
          rentAmount: r.rentAmount,
          depositAmount: r.depositAmount,
          paidAmount: r.paidAmount,
          statusLabel: STATUS_LABELS[st],
          notes: r.notes,
        };
      }),
      cur
    );
  };

  const customerContacts = useMemo(
    () => contacts.filter((c) => c.kind === 'customer' || c.kind === 'both'),
    [contacts]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-accent" />
            إدارة الإيجارات والعقود
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            تأجير المعدات والسيارات والعقارات والأجهزة مع متابعة التأمين والدفعات ومواعيد الإرجاع.
          </p>
        </div>
        {canAction('rentals', 'export') && (
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A1525] px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            تصدير Excel
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">عقود سارية</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-600 dark:text-emerald-400">{stats.activeCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">عقود متأخرة عن الإرجاع</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-red-600 dark:text-red-400">{stats.overdueCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">إجمالي المحصّل ({cur})</p>
          <p className="mt-1 text-2xl font-bold font-mono-num">{stats.totalCollected.toLocaleString('en-US')}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">مبالغ التأمين المحتجزة ({cur})</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-accent">{stats.totalDeposits.toLocaleString('en-US')}</p>
        </div>
      </div>

      {/* Create Rental Form */}
      {canAction('rentals', 'create') && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4"
        >
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent" />
            تسجيل عقد إيجار جديد
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input
              required
              list="rental-customers-list"
              value={customerName}
              onChange={(e) => {
                const v = e.target.value;
                setCustomerName(v);
                const match = customerContacts.find((c) => c.name === v);
                if (match?.phone && !phone) setPhone(match.phone);
              }}
              placeholder="اسم العميل / المستأجر *"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2"
            />
            <datalist id="rental-customers-list">
              {customerContacts.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="رقم الهاتف"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num"
              dir="ltr"
            />
            <input
              required
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              placeholder="الأصل / المعدة / الوحدة المؤجّرة *"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2"
            >
              {RENTAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as RentalPeriod)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2"
            >
              {(Object.keys(PERIOD_LABELS) as RentalPeriod[]).map((p) => (
                <option key={p} value={p}>إيجار {PERIOD_LABELS[p]}</option>
              ))}
            </select>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-500">تاريخ البداية</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-500">تاريخ الانتهاء / الإرجاع</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 font-mono-num"
              />
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={rentAmount || ''}
              onChange={(e) => setRentAmount(Number(e.target.value))}
              placeholder={`قيمة الإيجار (${cur})`}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num"
            />

            <input
              type="number"
              min={0}
              step="0.01"
              value={depositAmount || ''}
              onChange={(e) => setDepositAmount(Number(e.target.value))}
              placeholder={`مبلغ التأمين (${cur})`}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num"
            />
            <input
              type="number"
              min={0}
              step="0.01"
              value={paidAmount || ''}
              onChange={(e) => setPaidAmount(Number(e.target.value))}
              placeholder={`المدفوع مقدماً (${cur})`}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 font-mono-num"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="شروط إضافية أو حالة التسليم..."
              className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'جارٍ الحفظ...' : 'حفظ عقد الإيجار'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-3.5 text-xs">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث برقم العقد، العميل، الهاتف، أو الأصل المؤجّر..."
          className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-3 py-2"
        />
        <div className="flex flex-wrap items-center gap-1">
          {(['all', 'active', 'overdue', 'returned', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                statusFilter === st
                  ? 'bg-accent text-white'
                  : 'bg-slate-100 dark:bg-[#13101C] text-slate-600 dark:text-slate-300'
              }`}
            >
              {st === 'all' ? 'الكل' : STATUS_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#13101C] text-slate-500">
              <th className="py-3 px-3 text-right font-semibold">العقد</th>
              <th className="py-3 px-3 text-right font-semibold">العميل</th>
              <th className="py-3 px-3 text-right font-semibold">الأصل / التصنيف</th>
              <th className="py-3 px-3 text-right font-semibold">الفترة</th>
              <th className="py-3 px-3 text-left font-semibold">الإيجار / التأمين</th>
              <th className="py-3 px-3 text-left font-semibold">المدفوع / المتبقي</th>
              <th className="py-3 px-3 text-center font-semibold">الحالة</th>
              <th className="py-3 px-3 text-left font-semibold">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-500">
                  لا توجد عقود إيجار مطابقة.
                </td>
              </tr>
            ) : (
              filtered.map((r) => {
                const st = effectiveStatus(r);
                const remaining = Math.max(0, Number(r.rentAmount || 0) - Number(r.paidAmount || 0));
                const waDigits = normalizeWaPhone(r.phone || '');
                const waUrl = waDigits
                  ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
                      `مرحباً ${r.customerName}، تذكير بخصوص عقد الإيجار رقم ${r.contractNumber} (${r.assetName})، تاريخ الانتهاء: ${r.endDate}، المتبقي: ${remaining.toLocaleString('en-US')} ${cur}.`
                    )}`
                  : '';
                return (
                  <tr key={r.id} className="hover:bg-slate-50/60 dark:hover:bg-[#231D32]/50">
                    <td className="py-3 px-3 font-mono-num font-semibold whitespace-nowrap">{r.contractNumber}</td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{r.customerName}</p>
                      <p className="text-[11px] font-mono-num text-slate-500" dir="ltr">{r.phone || '—'}</p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-medium">{r.assetName}</p>
                      <p className="text-[11px] text-slate-500">{r.category}</p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <p className="font-medium">{PERIOD_LABELS[r.period]}</p>
                      <p className="text-[10px] font-mono-num text-slate-500">{r.startDate} → {r.endDate}</p>
                    </td>
                    <td className="py-3 px-3 text-left font-mono-num whitespace-nowrap">
                      <p className="font-semibold">{Number(r.rentAmount).toLocaleString('en-US')} {cur}</p>
                      <p className="text-[10px] text-slate-500">تأمين: {Number(r.depositAmount).toLocaleString('en-US')}</p>
                    </td>
                    <td className="py-3 px-3 text-left font-mono-num whitespace-nowrap">
                      <p className="text-emerald-600 dark:text-emerald-400 font-semibold">{Number(r.paidAmount).toLocaleString('en-US')}</p>
                      <p className={`text-[10px] ${remaining > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
                        متبقي: {remaining.toLocaleString('en-US')}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-center">
                      {canAction('rentals', 'edit') ? (
                        <select
                          value={r.status}
                          onChange={(e) => updateRentalStatus(r.id, e.target.value as RentalStatus)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold border-0 focus:outline-none ${STATUS_CLASSES[st]}`}
                        >
                          {(Object.keys(STATUS_LABELS) as RentalStatus[]).map((s) => (
                            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                          ))}
                        </select>
                      ) : (
                        <span className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${STATUS_CLASSES[st]}`}>
                          {STATUS_LABELS[st]}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1">
                        {canAction('rentals', 'edit') && remaining > 0 && st !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentTarget(r);
                              setPaymentInput(remaining);
                            }}
                            title="تسجيل دفعة"
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                          >
                            <Banknote className="h-4 w-4" />
                          </button>
                        )}
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="تذكير واتساب"
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                          >
                            <MessageCircle className="h-4 w-4" />
                          </a>
                        )}
                        {canAction('rentals', 'print') && (
                          <button
                            type="button"
                            onClick={() => setPrintContract(r)}
                            title="طباعة العقد"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-accent hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        )}
                        {isManager && (
                          confirmDeleteId === r.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteRentalContract(r.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white"
                              >
                                تأكيد
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[10px]"
                              >
                                لا
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(r.id)}
                              title="حذف العقد"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Record Payment Modal */}
      {paymentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" dir="rtl">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">تسجيل دفعة — {paymentTarget.contractNumber}</h3>
              <button type="button" onClick={() => setPaymentTarget(null)} className="p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              العميل: <b>{paymentTarget.customerName}</b> · المتبقي:{' '}
              <b className="font-mono-num">
                {Math.max(0, paymentTarget.rentAmount - paymentTarget.paidAmount).toLocaleString('en-US')} {cur}
              </b>
            </p>
            <input
              type="number"
              min={0.01}
              step="0.01"
              value={paymentInput}
              onChange={(e) => setPaymentInput(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaymentTarget(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-xs"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (paymentInput <= 0) return;
                  await recordRentalPayment(paymentTarget, paymentInput);
                  setPaymentTarget(null);
                }}
                className="rounded-lg bg-emerald-600 text-white px-4 py-1.5 text-xs font-semibold"
              >
                حفظ الدفعة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Contract Modal */}
      {printContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto" dir="rtl">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white text-slate-900 p-6 space-y-4">
            <div className="print-area space-y-4">
              <div className="border-b border-slate-200 pb-3 flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold">{settings.businessName}</h2>
                  <p className="text-xs text-slate-500">عقد إيجار / استلام مؤقت</p>
                </div>
                <div className="text-left text-xs font-mono-num">
                  <p className="font-bold">{printContract.contractNumber}</p>
                  <p className="text-slate-500">{STATUS_LABELS[effectiveStatus(printContract)]}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div><span className="text-slate-500">المستأجر: </span><b>{printContract.customerName}</b></div>
                <div><span className="text-slate-500">الهاتف: </span><b className="font-mono-num">{printContract.phone || '—'}</b></div>
                <div><span className="text-slate-500">الأصل المؤجّر: </span><b>{printContract.assetName}</b></div>
                <div><span className="text-slate-500">التصنيف: </span><b>{printContract.category}</b></div>
                <div><span className="text-slate-500">الفترة: </span><b>{PERIOD_LABELS[printContract.period]}</b></div>
                <div><span className="text-slate-500">المدة: </span><b className="font-mono-num">{printContract.startDate} → {printContract.endDate}</b></div>
                <div><span className="text-slate-500">قيمة الإيجار: </span><b className="font-mono-num">{printContract.rentAmount.toLocaleString('en-US')} {cur}</b></div>
                <div><span className="text-slate-500">التأمين: </span><b className="font-mono-num">{printContract.depositAmount.toLocaleString('en-US')} {cur}</b></div>
                <div><span className="text-slate-500">المدفوع: </span><b className="font-mono-num">{printContract.paidAmount.toLocaleString('en-US')} {cur}</b></div>
                <div>
                  <span className="text-slate-500">المتبقي: </span>
                  <b className="font-mono-num">{Math.max(0, printContract.rentAmount - printContract.paidAmount).toLocaleString('en-US')} {cur}</b>
                </div>
              </div>

              {printContract.notes && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs">
                  <p className="font-semibold mb-1">الشروط والملاحظات:</p>
                  <p>{printContract.notes}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-6 pt-6 text-xs text-center">
                <div className="border-t border-slate-300 pt-2">توقيع المؤجّر</div>
                <div className="border-t border-slate-300 pt-2">توقيع المستأجر</div>
              </div>
            </div>

            <div className="no-print flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent text-white px-4 py-2 text-xs font-semibold"
              >
                <Printer className="h-4 w-4" />
                طباعة العقد
              </button>
              <button
                type="button"
                onClick={() => setPrintContract(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
