import React, { useMemo, useState } from 'react';
import { Award, CalendarCheck2, CheckCircle2, FileSpreadsheet, Plus, Printer, Search, Tag, Trash2 } from 'lucide-react';
import { useErpPlus } from '../context/ErpPlusContext';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { exportInstallmentsToExcel, exportLoyaltyToExcel } from '../lib/exportExcel';

export const PricingLoyaltyView: React.FC = () => {
  const { settings, isManager, pushToast } = useWarehouse();
  const { contacts } = useErp();
  const {
    priceLists,
    coupons,
    loyaltyAccounts,
    installments,
    savePriceList,
    deletePriceList,
    saveCoupon,
    toggleCoupon,
    deleteCoupon,
    adjustLoyaltyPoints,
    deleteLoyaltyAccount,
    createInstallmentPlan,
    collectInstallment,
    deleteInstallmentPlan,
  } = useErpPlus();

  const cur = settings.currency || 'ج.م';
  const [tab, setTab] = useState<'pricing' | 'loyalty' | 'installments'>('pricing');

  // Price List
  const [plName, setPlName] = useState('');
  const [plDisc, setPlDisc] = useState('10');
  const [plMinQty, setPlMinQty] = useState('1');

  // Coupon
  const [cpCode, setCpCode] = useState('');
  const [cpType, setCpType] = useState<'percent' | 'fixed'>('percent');
  const [cpValue, setCpValue] = useState('10');
  const [cpExpiry, setCpExpiry] = useState(formatDateKey());

  // Loyalty
  const [lyName, setLyName] = useState('');
  const [lyPhone, setLyPhone] = useState('');
  const [lyPoints, setLyPoints] = useState('50');
  const [lySearch, setLySearch] = useState('');

  // Installment
  const [insCustomer, setInsCustomer] = useState('');
  const [insInvoice, setInsInvoice] = useState('');
  const [insTotal, setInsTotal] = useState('');
  const [insDown, setInsDown] = useState('0');
  const [insCount, setInsCount] = useState('6');
  const [insDue, setInsDue] = useState(formatDateKey());
  const [insSearch, setInsSearch] = useState('');
  const [insFilter, setInsFilter] = useState<'all' | 'active' | 'completed'>('all');

  const filteredLoyalty = useMemo(() => {
    const q = lySearch.trim().toLowerCase();
    if (!q) return loyaltyAccounts;
    return loyaltyAccounts.filter(
      (a) =>
        a.customerName.toLowerCase().includes(q) ||
        (a.phone || '').toLowerCase().includes(q)
    );
  }, [loyaltyAccounts, lySearch]);

  const filteredInstallments = useMemo(() => {
    const q = insSearch.trim().toLowerCase();
    return installments.filter((p) => {
      if (insFilter !== 'all' && p.status !== insFilter) return false;
      if (!q) return true;
      return (
        p.customerName.toLowerCase().includes(q) ||
        (p.invoiceRef || '').toLowerCase().includes(q)
      );
    });
  }, [installments, insSearch, insFilter]);

  const insTotals = useMemo(() => {
    return filteredInstallments.reduce(
      (acc, p) => {
        acc.total += p.totalAmount;
        acc.paid += p.paidAmount;
        acc.remaining += Math.max(0, p.totalAmount - p.paidAmount);
        return acc;
      },
      { total: 0, paid: 0, remaining: 0 }
    );
  }, [filteredInstallments]);

  const handleExportLoyalty = () => {
    if (filteredLoyalty.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد حسابات ولاء للتصدير.', 'warning');
      return;
    }
    exportLoyaltyToExcel(
      filteredLoyalty.map((a) => ({
        customerName: a.customerName,
        phone: a.phone || '',
        points: a.points,
      }))
    );
    pushToast('تم التصدير', 'تم تنزيل سجل نقاط الولاء بصيغة Excel.', 'success');
  };

  const handleExportInstallments = () => {
    if (filteredInstallments.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد خطط تقسيط للتصدير.', 'warning');
      return;
    }
    exportInstallmentsToExcel(
      filteredInstallments.map((p) => ({
        customerName: p.customerName,
        invoiceRef: p.invoiceRef || '',
        totalAmount: p.totalAmount,
        paidAmount: p.paidAmount,
        remainingAmount: Math.max(0, p.totalAmount - p.paidAmount),
        installmentAmount: p.installmentAmount,
        paidCount: p.paidCount,
        installmentsCount: p.installmentsCount,
        nextDueDate: p.status === 'completed' ? 'مكتمل' : p.nextDueDate,
        statusLabel: p.status === 'completed' ? 'مكتمل' : 'نشط',
      })),
      cur
    );
    pushToast('تم التصدير', 'تم تنزيل سجل الأقساط بصيغة Excel.', 'success');
  };

  const handleAddPriceList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plName.trim()) return;
    await savePriceList({ name: plName, discountPercent: Number(plDisc) || 0, minQty: Number(plMinQty) || 0, active: true, notes: '' });
    setPlName('');
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cpCode.trim().length < 2) {
      pushToast('كود قصير', 'أدخل كود كوبون من حرفين على الأقل.', 'warning');
      return;
    }
    await saveCoupon({ code: cpCode, discountType: cpType, value: Number(cpValue) || 1, expiryDate: cpExpiry, active: true });
    setCpCode('');
  };

  const handleAddLoyalty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lyName.trim()) return;
    await adjustLoyaltyPoints({ customerName: lyName, phone: lyPhone, delta: Number(lyPoints) || 0 });
    setLyName('');
    setLyPhone('');
  };

  const handleAddInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!insCustomer.trim() || !(Number(insTotal) > 0)) {
      pushToast('بيانات ناقصة', 'أدخل اسم العميل وإجمالي المبلغ.', 'warning');
      return;
    }
    await createInstallmentPlan({
      customerName: insCustomer,
      invoiceRef: insInvoice,
      totalAmount: Number(insTotal),
      downPayment: Number(insDown) || 0,
      installmentsCount: Number(insCount) || 1,
      firstDueDate: insDue,
      notes: '',
    });
    setInsCustomer('');
    setInsInvoice('');
    setInsTotal('');
  };

  return (
    <div className="space-y-6">
      <datalist id="pricing-crm-contacts">
        {contacts.map((c) => (
          <option key={c.id} value={c.name} />
        ))}
      </datalist>

      <div className="no-print flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button type="button" onClick={() => setTab('pricing')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'pricing' ? 'bg-sidebar text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>قوائم الأسعار والكوبونات</button>
        <button type="button" onClick={() => setTab('loyalty')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'loyalty' ? 'bg-sidebar text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>نقاط الولاء ({loyaltyAccounts.length})</button>
        <button type="button" onClick={() => setTab('installments')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'installments' ? 'bg-sidebar text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>الأقساط ({installments.length})</button>
      </div>

      {tab === 'pricing' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
            <h2 className="text-sm font-bold flex items-center gap-2"><Tag className="h-4 w-4 text-accent" />قوائم الأسعار (جملة / قطاعي / VIP)</h2>
            {isManager && (
              <form onSubmit={handleAddPriceList} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input value={plName} onChange={(e) => setPlName(e.target.value)} placeholder="الاسم (مثال: جملة)" className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-xs" />
                <input type="number" min="0" max="100" value={plDisc} onChange={(e) => setPlDisc(e.target.value)} placeholder="خصم %" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num" />
                <button type="submit" className="rounded-lg bg-sidebar text-white text-xs font-semibold py-1.5">إضافة</button>
              </form>
            )}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {priceLists.length === 0 ? <p className="text-slate-500 py-4 text-center">لا توجد قوائم أسعار بعد.</p> : priceLists.map((pl) => (
                <div key={pl.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{pl.name}</p>
                    <p className="text-slate-500 font-mono-num">خصم {pl.discountPercent}% · أقل كمية {pl.minQty}</p>
                  </div>
                  {isManager && <button type="button" onClick={() => deletePriceList(pl.id)} className="text-red-500 p-1"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
            <h2 className="text-sm font-bold flex items-center gap-2"><Plus className="h-4 w-4 text-accent" />كوبونات الخصم الترويجية</h2>
            {isManager && (
              <form onSubmit={handleAddCoupon} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input value={cpCode} onChange={(e) => setCpCode(e.target.value.toUpperCase())} placeholder="SAVE10" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num" />
                <select value={cpType} onChange={(e) => setCpType(e.target.value as 'percent' | 'fixed')} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2 py-1.5 text-xs">
                  <option value="percent">نسبة %</option>
                  <option value="fixed">مبلغ ثابت</option>
                </select>
                <input type="number" min="0.01" step="0.01" value={cpValue} onChange={(e) => setCpValue(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2 py-1.5 text-xs font-mono-num" />
                <input type="date" value={cpExpiry} onChange={(e) => setCpExpiry(e.target.value)} className="col-span-2 sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2 py-1.5 text-xs font-mono-num" />
                <button type="submit" className="rounded-lg bg-sidebar text-white text-xs font-semibold py-1.5">حفظ</button>
              </form>
            )}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {coupons.length === 0 ? <p className="text-slate-500 py-4 text-center">لا توجد كوبونات بعد.</p> : coupons.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono-num font-bold text-accent">{c.code}</p>
                    <p className="text-slate-500 font-mono-num">{c.discountType === 'percent' ? `${c.value}%` : `${c.value} ${cur}`} · ينتهي {c.expiryDate}</p>
                  </div>
                  {isManager && (
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => toggleCoupon(c.id, !c.active)} className={`rounded px-2 py-0.5 text-[11px] font-semibold ${c.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{c.active ? 'فعّال' : 'متوقف'}</button>
                      <button type="button" onClick={() => deleteCoupon(c.id)} className="text-red-500 p-1"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'loyalty' && (
        <div className="space-y-4">
          <form onSubmit={handleAddLoyalty} className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              list="pricing-crm-contacts"
              value={lyName}
              onChange={(e) => {
                setLyName(e.target.value);
                if (!lyPhone) {
                  const found = contacts.find((c) => c.name === e.target.value);
                  if (found?.phone) setLyPhone(found.phone);
                }
              }}
              placeholder="اسم العميل *"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm"
            />
            <input value={lyPhone} onChange={(e) => setLyPhone(e.target.value)} placeholder="رقم الهاتف" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input type="number" value={lyPoints} onChange={(e) => setLyPoints(e.target.value)} placeholder="عدد النقاط" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sidebar text-white text-sm font-semibold py-2"><Award className="h-4 w-4" />إنشاء / شحن نقاط</button>
          </form>
          <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">حسابات نقاط الولاء ({filteredLoyalty.length})</h3>
              <div className="no-print flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={lySearch}
                    onChange={(e) => setLySearch(e.target.value)}
                    placeholder="بحث بالعميل أو الهاتف..."
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportLoyalty}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  تصدير Excel
                </button>
              </div>
            </div>
            {filteredLoyalty.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">لا توجد حسابات ولاء مطابقة.</p> : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLoyalty.map((acc) => (
                  <div key={acc.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <p className="font-bold">{acc.customerName}</p>
                      <p className="text-xs font-mono-num text-slate-500">{acc.phone || '—'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num font-bold text-amber-600">{acc.points} نقطة</span>
                      <button type="button" onClick={() => adjustLoyaltyPoints({ customerName: acc.customerName, phone: acc.phone, delta: 10 }, acc.id)} className="no-print rounded bg-emerald-600 text-white px-2 py-1 text-xs font-bold">+10</button>
                      <button type="button" onClick={() => adjustLoyaltyPoints({ customerName: acc.customerName, phone: acc.phone, delta: -10 }, acc.id)} className="no-print rounded bg-amber-600 text-white px-2 py-1 text-xs font-bold">-10</button>
                      {isManager && <button type="button" onClick={() => deleteLoyaltyAccount(acc.id)} className="no-print p-1 text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'installments' && (
        <div className="space-y-4">
          {isManager && (
            <form onSubmit={handleAddInstallment} className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2"><CalendarCheck2 className="h-4 w-4 text-accent" />إنشاء خطة تقسيط لعميل</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <input list="pricing-crm-contacts" value={insCustomer} onChange={(e) => setInsCustomer(e.target.value)} placeholder="اسم العميل *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs" />
                <input value={insInvoice} onChange={(e) => setInsInvoice(e.target.value)} placeholder="رقم الفاتورة" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono-num" />
                <input type="number" min="1" step="0.01" value={insTotal} onChange={(e) => setInsTotal(e.target.value)} placeholder={`الإجمالي (${cur}) *`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono-num" />
                <input type="number" min="0" step="0.01" value={insDown} onChange={(e) => setInsDown(e.target.value)} placeholder="المقدم" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono-num" />
                <input type="number" min="1" max="120" value={insCount} onChange={(e) => setInsCount(e.target.value)} placeholder="عدد الأقساط" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono-num" />
                <input type="date" value={insDue} onChange={(e) => setInsDue(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono-num" />
              </div>
              <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-xs font-semibold">حفظ خطة التقسيط</button>
            </form>
          )}
          <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">سجل خطط التقسيط ({filteredInstallments.length})</h3>
              <div className="no-print flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={insSearch}
                    onChange={(e) => setInsSearch(e.target.value)}
                    placeholder="بحث بالعميل أو الفاتورة..."
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={insFilter}
                  onChange={(e) => setInsFilter(e.target.value as 'all' | 'active' | 'completed')}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
                >
                  <option value="all">كل الحالات</option>
                  <option value="active">نشطة</option>
                  <option value="completed">مكتملة</option>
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
                  onClick={handleExportInstallments}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  تصدير Excel
                </button>
              </div>
            </div>
            {filteredInstallments.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">لا توجد خطط تقسيط مطابقة.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-3">العميل</th>
                      <th className="px-4 py-3">الإجمالي</th>
                      <th className="px-4 py-3">المدفوع / التقدم</th>
                      <th className="px-4 py-3">المتبقي</th>
                      <th className="px-4 py-3">القسط الشهري</th>
                      <th className="px-4 py-3">الاستحقاق القادم</th>
                      <th className="no-print px-4 py-3">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredInstallments.map((p) => {
                      const rem = Math.max(0, p.totalAmount - p.paidAmount);
                      const pct = p.totalAmount > 0 ? Math.min(100, Math.round((p.paidAmount / p.totalAmount) * 100)) : 0;
                      return (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-semibold">{p.customerName} <span className="text-[11px] font-mono-num text-slate-400">{p.invoiceRef}</span></td>
                          <td className="px-4 py-3 font-mono-num">{p.totalAmount.toLocaleString('en-US')} {cur}</td>
                          <td className="px-4 py-3">
                            <p className="font-mono-num text-xs text-emerald-600">{p.paidAmount.toLocaleString('en-US')} ({p.paidCount}/{p.installmentsCount})</p>
                            <progress value={pct} max={100} className="w-24 h-1.5 rounded-full overflow-hidden accent-emerald-600" />
                          </td>
                          <td className="px-4 py-3 font-mono-num text-amber-600 dark:text-amber-400">{rem.toLocaleString('en-US')} {cur}</td>
                          <td className="px-4 py-3 font-mono-num font-bold">{p.installmentAmount.toLocaleString('en-US')} {cur}</td>
                          <td className="px-4 py-3 font-mono-num text-xs">{p.status === 'completed' ? 'مكتمل' : p.nextDueDate}</td>
                          <td className="no-print px-4 py-3 flex items-center gap-1.5">
                            {p.status === 'active' && (
                              <button type="button" onClick={() => collectInstallment(p)} className="inline-flex items-center gap-1 rounded bg-emerald-600 text-white px-2.5 py-1 text-xs font-semibold"><CheckCircle2 className="h-3.5 w-3.5" />تحصيل قسط</button>
                            )}
                            {isManager && <button type="button" onClick={() => deleteInstallmentPlan(p.id)} className="p-1 text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50 dark:bg-[#13101C] text-xs font-bold border-t border-slate-200 dark:border-slate-800">
                    <tr>
                      <td className="px-4 py-3">الإجمالي ({filteredInstallments.length})</td>
                      <td className="px-4 py-3 font-mono-num">{insTotals.total.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                      <td className="px-4 py-3 font-mono-num text-emerald-600">{insTotals.paid.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                      <td className="px-4 py-3 font-mono-num text-amber-600 dark:text-amber-400">{insTotals.remaining.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                      <td colSpan={3} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
