import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Download,
  Edit2,
  FileText,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Trash2,
  Users2,
  Wallet,
  X,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { exportContactsToExcel, exportLedgerPaymentsToExcel } from '../lib/exportExcel';
import { PartyStatementModal } from '../components/PartyStatementModal';
import { VoucherPrintModal } from '../components/VoucherPrintModal';
import type { ContactKind, ContactPaymentType, ErpContact, LedgerPayment, PaymentMethod } from '../types';

const KIND_LABELS: Record<ContactKind, string> = {
  customer: 'عميل',
  supplier: 'مورد',
  both: 'عميل ومورد',
};

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'نقدي',
  card: 'بطاقة',
  transfer: 'تحويل بنكي',
  credit: 'آجل',
};

export const CrmView: React.FC = () => {
  const { settings, invoices, isManager, pushToast } = useWarehouse();
  const { contacts, ledgerPayments, saveContact, deleteContact, recordLedgerPayment } = useErp();

  const [tab, setTab] = useState<'contacts' | 'payments'>('contacts');
  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | ContactKind>('all');

  const [editing, setEditing] = useState<ErpContact | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ContactKind>('customer');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [creditLimit, setCreditLimit] = useState(0);
  const [balance, setBalance] = useState(0);
  const [notes, setNotes] = useState('');
  const [showForm, setShowForm] = useState(false);

  const [voucherContact, setVoucherContact] = useState<ErpContact | null>(null);
  const [voucherType, setVoucherType] = useState<ContactPaymentType>('receipt');
  const [voucherAmount, setVoucherAmount] = useState('');
  const [voucherMethod, setVoucherMethod] = useState<PaymentMethod>('cash');
  const [voucherRef, setVoucherRef] = useState('');
  const [voucherNote, setVoucherNote] = useState('');
  const [statementContact, setStatementContact] = useState<ErpContact | null>(null);
  const [printVoucher, setPrintVoucher] = useState<LedgerPayment | null>(null);

  const cur = settings.currency || 'ج.م';

  const handleExportContacts = () => {
    if (filtered.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد جهات تعامل مطابقة للتصدير.', 'warning');
      return;
    }
    exportContactsToExcel(
      filtered.map((c) => ({
        name: c.name,
        kindLabel: KIND_LABELS[c.kind],
        phone: c.phone,
        email: c.email,
        taxNumber: c.taxNumber,
        address: c.address,
        creditLimit: c.creditLimit,
        balance: c.balance,
        notes: c.notes,
      })),
      cur
    );
  };

  const handleExportPayments = () => {
    if (ledgerPayments.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد سندات قبض أو صرف للتصدير.', 'warning');
      return;
    }
    exportLedgerPaymentsToExcel(
      ledgerPayments.map((p) => ({
        dateKey: p.dateKey,
        typeLabel: p.type === 'receipt' ? 'سند قبض' : 'سند صرف',
        contactName: p.contactName,
        amount: p.amount,
        methodLabel: PAYMENT_LABELS[p.paymentMethod] || p.paymentMethod,
        reference: p.reference,
        notes: p.notes,
      })),
      cur
    );
  };

  const activeVoucherPhone = useMemo(() => {
    if (!printVoucher) return '';
    return contacts.find((c) => c.id === printVoucher.contactId)?.phone || '';
  }, [contacts, printVoucher]);

  const resetForm = () => {
    setEditing(null);
    setName('');
    setKind('customer');
    setPhone('');
    setEmail('');
    setAddress('');
    setTaxNumber('');
    setCreditLimit(0);
    setBalance(0);
    setNotes('');
    setShowForm(false);
  };

  const openEdit = (c: ErpContact) => {
    setEditing(c);
    setName(c.name);
    setKind(c.kind);
    setPhone(c.phone);
    setEmail(c.email);
    setAddress(c.address);
    setTaxNumber(c.taxNumber);
    setCreditLimit(c.creditLimit);
    setBalance(c.balance);
    setNotes(c.notes);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      pushToast('بيانات ناقصة', 'يرجى إدخال اسم العميل أو المورد.', 'warning');
      return;
    }
    await saveContact(
      { name, kind, phone, email, address, taxNumber, creditLimit, balance, notes },
      editing?.id
    );
    resetForm();
  };

  const handleVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voucherContact) return;
    const amt = Number(voucherAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      pushToast('مبلغ غير صالح', 'أدخل مبلغاً أكبر من صفر.', 'warning');
      return;
    }
    await recordLedgerPayment({
      contact: voucherContact,
      type: voucherType,
      amount: amt,
      paymentMethod: voucherMethod,
      reference: voucherRef,
      dateKey: formatDateKey(),
      notes: voucherNote,
    });
    setVoucherContact(null);
    setVoucherAmount('');
    setVoucherRef('');
    setVoucherNote('');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (filterKind !== 'all' && c.kind !== filterKind) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.taxNumber.toLowerCase().includes(q)
      );
    });
  }, [contacts, search, filterKind]);

  const totals = useMemo(() => {
    let receivable = 0;
    let payable = 0;
    contacts.forEach((c) => {
      if (c.balance > 0) receivable += c.balance;
      if (c.balance < 0) payable += Math.abs(c.balance);
    });
    return { receivable, payable };
  }, [contacts]);

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">إجمالي جهات التعامل</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">{contacts.length}</p>
          </div>
          <div className="h-10 w-10 rounded-lg bg-accent/10 text-accent flex items-center justify-center">
            <Users2 className="h-5 w-5" />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">مستحقات لنا عند العملاء (مدينون)</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
              {totals.receivable.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
            </p>
          </div>
          <div className="h-10 w-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
            <ArrowDownLeft className="h-5 w-5" />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">مستحقات علينا للموردين (دائنون)</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-amber-600 dark:text-amber-400">
              {totals.payable.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
            </p>
          </div>
          <div className="h-10 w-10 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
            <ArrowUpRight className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Tabs + Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('contacts')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${
              tab === 'contacts' ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            العملاء والموردون ({contacts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('payments')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${
              tab === 'payments' ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            سندات القبض والصرف ({ledgerPayments.length})
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={tab === 'contacts' ? handleExportContacts : handleExportPayments}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A1525] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            تصدير Excel
          </button>
          <button
            type="button"
            onClick={() => { resetForm(); setShowForm(true); }}
            className="inline-flex items-center gap-2 rounded-lg bg-sidebar text-white px-4 py-2 text-sm font-semibold hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            إضافة عميل / مورد
          </button>
        </div>
      </div>

      {/* Add/Edit Contact Form */}
      {showForm && (
        <form onSubmit={handleSave} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="h-4 w-4 text-accent" />
              {editing ? 'تعديل جهة تعامل' : 'إضافة جهة تعامل جديدة'}
            </h2>
            <button type="button" onClick={resetForm} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="الاسم الكامل أو اسم الشركة *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <select value={kind} onChange={(e) => setKind(e.target.value as ContactKind)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
              <option value="customer">عميل</option>
              <option value="supplier">مورد</option>
              <option value="both">عميل ومورد معاً</option>
            </select>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="رقم الهاتف" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="البريد الإلكتروني" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <input value={taxNumber} onChange={(e) => setTaxNumber(e.target.value)} placeholder="الرقم الضريبي / السجل" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="العنوان" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <div>
              <label className="text-[11px] text-slate-500 block mb-0.5">الحد الائتماني ({cur})</label>
              <input type="number" min={0} value={creditLimit} onChange={(e) => setCreditLimit(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            </div>
            <div>
              <label className="text-[11px] text-slate-500 block mb-0.5">الرصيد (+ لنا عنده / − علينا له)</label>
              <input type="number" value={balance} onChange={(e) => setBalance(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            </div>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold hover:opacity-90">حفظ البيانات</button>
            <button type="button" onClick={resetForm} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm">إلغاء</button>
          </div>
        </form>
      )}

      {/* Receipt / Payment Modal */}
      {voucherContact && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" dir="rtl">
          <form onSubmit={handleVoucher} className="w-full max-w-md rounded-xl bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Wallet className="h-4 w-4 text-accent" />
                سند مالي — {voucherContact.name}
              </h3>
              <button type="button" onClick={() => setVoucherContact(null)} className="text-slate-400"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setVoucherType('receipt')} className={`rounded-lg py-2 text-xs font-bold border ${voucherType === 'receipt' ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700'}`}>سند قبض (من عميل)</button>
              <button type="button" onClick={() => setVoucherType('payment')} className={`rounded-lg py-2 text-xs font-bold border ${voucherType === 'payment' ? 'bg-amber-600 text-white border-amber-600' : 'border-slate-200 dark:border-slate-700'}`}>سند صرف (لمورد)</button>
            </div>
            <input type="number" step="0.01" min="0.01" required value={voucherAmount} onChange={(e) => setVoucherAmount(e.target.value)} placeholder={`المبلغ (${cur})`} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <select value={voucherMethod} onChange={(e) => setVoucherMethod(e.target.value as PaymentMethod)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
              <option value="cash">نقدي</option>
              <option value="transfer">تحويل بنكي</option>
              <option value="card">بطاقة</option>
            </select>
            <input value={voucherRef} onChange={(e) => setVoucherRef(e.target.value)} placeholder="رقم المرجع / الإيصال (اختياري)" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <input value={voucherNote} onChange={(e) => setVoucherNote(e.target.value)} placeholder="البيان / ملاحظات" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <button type="submit" className="w-full rounded-lg bg-sidebar text-white py-2.5 text-sm font-semibold">تأكيد السند وتحديث الرصيد</button>
          </form>
        </div>
      )}

      {tab === 'contacts' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-4 w-4 absolute right-3 top-2.5 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث بالاسم أو الهاتف أو الرقم الضريبي..." className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] pr-9 pl-3 py-2 text-sm" />
            </div>
            <select value={filterKind} onChange={(e) => setFilterKind(e.target.value as 'all' | ContactKind)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-3 py-2 text-sm">
              <option value="all">الكل</option>
              <option value="customer">عملاء فقط</option>
              <option value="supplier">موردون فقط</option>
              <option value="both">مشترك</option>
            </select>
          </div>
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">لا توجد جهات تعامل مطابقة بعد.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3">الاسم</th>
                    <th className="px-4 py-3">النوع</th>
                    <th className="px-4 py-3">الهاتف</th>
                    <th className="px-4 py-3">الرصيد</th>
                    <th className="px-4 py-3 text-left">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        <div>{c.name}</div>
                        {c.taxNumber && <div className="text-[11px] text-slate-400">ضريبي: {c.taxNumber}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs">{KIND_LABELS[c.kind]}</td>
                      <td className="px-4 py-3 font-mono-num text-xs" dir="ltr">{c.phone || '—'}</td>
                      <td className="px-4 py-3 font-mono-num font-bold">
                        <span className={c.balance > 0 ? 'text-emerald-600 dark:text-emerald-400' : c.balance < 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500'}>
                          {c.balance.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
                        </span>
                        {c.kind !== 'supplier' && c.creditLimit > 0 && c.balance > c.creditLimit && (
                          <span className="block text-[10px] font-sans font-bold text-red-600 dark:text-red-400">
                            تجاوز الحد ({c.creditLimit.toLocaleString('en-US')})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {c.phone && c.phone.replace(/[^\d]/g, '').length >= 8 && (
                            <a
                              href={`https://wa.me/${c.phone.replace(/[^\d]/g, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="مراسلة واتساب"
                              className="p-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setStatementContact(c)}
                            title="عرض وطباعة كشف الحساب"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <FileText className="h-3.5 w-3.5 text-accent" />
                            كشف حساب
                          </button>
                          <button type="button" onClick={() => { setVoucherContact(c); setVoucherType(c.kind === 'supplier' ? 'payment' : 'receipt'); }} className="rounded-lg bg-accent/10 text-accent px-2.5 py-1 text-xs font-semibold hover:bg-accent/20">سند</button>
                          <button type="button" onClick={() => openEdit(c)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"><Edit2 className="h-3.5 w-3.5" /></button>
                          {isManager && (
                            <button type="button" onClick={() => deleteContact(c.id)} className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
          {ledgerPayments.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">لا توجد سندات قبض أو صرف مسجلة بعد.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3">التاريخ</th>
                    <th className="px-4 py-3">النوع</th>
                    <th className="px-4 py-3">جهة التعامل</th>
                    <th className="px-4 py-3">المبلغ</th>
                    <th className="px-4 py-3">الطريقة</th>
                    <th className="px-4 py-3">ملاحظات</th>
                    <th className="px-4 py-3 text-left">طباعة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ledgerPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono-num text-xs">{p.dateKey}</td>
                      <td className="px-4 py-3 text-xs font-bold">
                        <span className={p.type === 'receipt' ? 'text-emerald-600' : 'text-amber-600'}>
                          {p.type === 'receipt' ? 'سند قبض' : 'سند صرف'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold">{p.contactName}</td>
                      <td className="px-4 py-3 font-mono-num font-bold">{p.amount.toLocaleString('en-US')} {cur}</td>
                      <td className="px-4 py-3 text-xs">{PAYMENT_LABELS[p.paymentMethod]}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{p.notes || p.reference || '—'}</td>
                      <td className="px-4 py-3 text-left">
                        <button
                          type="button"
                          onClick={() => setPrintVoucher(p)}
                          title="طباعة السند / إرسال واتساب"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          طباعة
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <PartyStatementModal
        contact={statementContact}
        invoices={invoices}
        payments={ledgerPayments}
        businessName={settings.businessName}
        currency={cur}
        onClose={() => setStatementContact(null)}
      />

      <VoucherPrintModal
        payment={printVoucher}
        settings={settings}
        contactPhone={activeVoucherPhone}
        onClose={() => setPrintVoucher(null)}
      />
    </div>
  );
};
