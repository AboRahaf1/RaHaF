import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  Landmark,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
  Wallet,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { SUPPORTED_FX_CODES, mapCurrencyToIso } from '../lib/einvoice';
import { exportBankStatementToExcel } from '../lib/exportExcel';

function parseStatementDate(raw: unknown): string {
  if (!raw) return formatDateKey();
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return formatDateKey(raw);
  }
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) return formatDateKey(parsed);
  return formatDateKey();
}

export const BankingView: React.FC = () => {
  const { settings, isManager, pushToast } = useWarehouse();
  const {
    bankAccounts,
    bankTransactions,
    saveBankAccount,
    deleteBankAccount,
    addBankTransactionsBatch,
    toggleBankTransactionMatch,
    deleteBankTransaction,
    autoMatchBankTransactions,
  } = useErp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const defaultIso = mapCurrencyToIso(settings.currency);

  const [selectedAccountId, setSelectedAccountId] = useState('');
  const activeAccount =
    bankAccounts.find((a) => a.id === selectedAccountId) || bankAccounts[0] || null;

  // Bank Account Form
  const [bankName, setBankName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [iban, setIban] = useState('');
  const [currency, setCurrency] = useState(defaultIso);
  const [openingBalance, setOpeningBalance] = useState('0');

  // Manual Bank Transaction Form
  const [txDate, setTxDate] = useState(formatDateKey());
  const [txDesc, setTxDesc] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txType, setTxType] = useState<'credit' | 'debit'>('credit');
  const [txRef, setTxRef] = useState('');
  const [matchingBusy, setMatchingBusy] = useState(false);

  // Filters
  const [txSearch, setTxSearch] = useState('');
  const [txMatchFilter, setTxMatchFilter] = useState<'all' | 'matched' | 'unmatched'>('all');
  const [txFromDate, setTxFromDate] = useState('');
  const [txToDate, setTxToDate] = useState('');

  const accountTxs = useMemo(() => {
    if (!activeAccount) return [];
    return bankTransactions.filter((t) => t.bankAccountId === activeAccount.id);
  }, [bankTransactions, activeAccount]);

  const filteredTxs = useMemo(() => {
    const needle = txSearch.trim().toLowerCase();
    return accountTxs.filter((tx) => {
      if (txMatchFilter === 'matched' && !tx.matched) return false;
      if (txMatchFilter === 'unmatched' && tx.matched) return false;
      if (txFromDate && tx.dateKey < txFromDate) return false;
      if (txToDate && tx.dateKey > txToDate) return false;
      if (needle) {
        const hay = `${tx.description} ${tx.reference} ${tx.matchedRef}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [accountTxs, txSearch, txMatchFilter, txFromDate, txToDate]);

  const kpis = useMemo(() => {
    const opening = activeAccount?.openingBalance || 0;
    const netMovements = accountTxs.reduce((s, t) => s + t.amount, 0);
    const matchedList = accountTxs.filter((t) => t.matched);
    const matchedTotal = matchedList.reduce((s, t) => s + t.amount, 0);
    const unmatchedCount = accountTxs.length - matchedList.length;
    const matchPct = accountTxs.length > 0 ? Math.round((matchedList.length / accountTxs.length) * 100) : 0;
    return {
      opening,
      currentBalance: Number((opening + netMovements).toFixed(2)),
      matchedTotal: Number(matchedTotal.toFixed(2)),
      unmatchedCount,
      matchPct,
    };
  }, [activeAccount, accountTxs]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim() || !accountName.trim()) {
      pushToast('بيانات ناقصة', 'أدخل اسم البنك واسم الحساب.', 'warning');
      return;
    }
    await saveBankAccount({
      bankName,
      accountName,
      accountNumber,
      iban,
      currency,
      openingBalance: Number(openingBalance) || 0,
      active: true,
    });
    setBankName('');
    setAccountName('');
    setAccountNumber('');
    setIban('');
    setOpeningBalance('0');
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount) {
      pushToast('اختر حساباً', 'أضف حساباً بنكياً أولاً.', 'warning');
      return;
    }
    const rawNum = Number(txAmount);
    if (!txDesc.trim() || !Number.isFinite(rawNum) || rawNum <= 0) {
      pushToast('بيانات ناقصة', 'أدخل البيان ومبلغاً أكبر من صفر.', 'warning');
      return;
    }
    const signedAmount = txType === 'credit' ? rawNum : -rawNum;
    await addBankTransactionsBatch(activeAccount.id, [
      { dateKey: txDate, description: txDesc, amount: signedAmount, reference: txRef },
    ]);
    setTxDesc('');
    setTxAmount('');
    setTxRef('');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeAccount) return;

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', cellDates: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (rows.length === 0) {
        pushToast('ملف فارغ', 'لم يتم العثور على حركات داخل الملف.', 'warning');
        return;
      }

      const parsed = rows
        .map((r) => {
          const keys = Object.keys(r);
          const pick = (patterns: string[]) => {
            const k = keys.find((key) =>
              patterns.some((p) => key.toLowerCase().includes(p.toLowerCase()))
            );
            return k ? r[k] : '';
          };
          const dateRaw = pick(['date', 'تاريخ', 'التاريخ']);
          const descRaw = pick(['desc', 'memo', 'narrative', 'بيان', 'وصف', 'البيان', 'التفاصيل']);
          const refRaw = pick(['ref', 'reference', 'مرجع', 'رقم']);
          const amountRaw = pick(['amount', 'مبلغ', 'المبلغ', 'قيمة']);
          const debitRaw = pick(['debit', 'withdrawal', 'مدين', 'خصم', 'سحب']);
          const creditRaw = pick(['credit', 'deposit', 'دائن', 'إيداع', 'ايداع']);

          let amount = 0;
          if (amountRaw !== '' && amountRaw !== undefined) {
            amount = Number(String(amountRaw).replace(/[, ]/g, ''));
          } else {
            const cr = Number(String(creditRaw || 0).replace(/[, ]/g, '')) || 0;
            const dr = Number(String(debitRaw || 0).replace(/[, ]/g, '')) || 0;
            amount = cr > 0 ? cr : -Math.abs(dr);
          }

          return {
            dateKey: parseStatementDate(dateRaw),
            description: String(descRaw || 'حركة بنكية مستوردة').trim().slice(0, 240),
            amount,
            reference: String(refRaw || '').trim().slice(0, 80),
          };
        })
        .filter((x) => Number.isFinite(x.amount) && x.amount !== 0);

      if (parsed.length === 0) {
        pushToast('تنسيق غير مطابق', 'تأكد من وجود أعمدة التاريخ والبيان والمبلغ (أو مدين/دائن).', 'warning');
        return;
      }

      await addBankTransactionsBatch(activeAccount.id, parsed);
    } catch {
      pushToast('خطأ في القراءة', 'تعذر قراءة ملف كشف الحساب (.csv / .xlsx).', 'critical');
    }
  };

  const handleAutoMatch = async () => {
    if (!activeAccount) return;
    setMatchingBusy(true);
    try {
      await autoMatchBankTransactions(activeAccount.id);
    } finally {
      setMatchingBusy(false);
    }
  };

  const handleManualMatch = (id: string, currentMatched: boolean) => {
    if (currentMatched) {
      toggleBankTransactionMatch(id, false, '');
    } else {
      toggleBankTransactionMatch(id, true, 'مطابقة يدوية');
    }
  };

  const handleExportStatement = () => {
    if (!activeAccount || filteredTxs.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد حركات بنكية مطابقة للتصدير.', 'warning');
      return;
    }
    exportBankStatementToExcel(
      `${activeAccount.bankName}-${activeAccount.accountName}`,
      filteredTxs.map((t) => ({
        dateKey: t.dateKey,
        description: t.description,
        reference: t.reference || '',
        amount: t.amount,
        matched: t.matched,
        matchedRef: t.matchedRef || '',
      })),
      activeAccount.currency
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Accounts list */}
        <div className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Landmark className="h-4 w-4 text-accent" />
            الحسابات البنكية
          </h2>

          {bankAccounts.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">لا توجد حسابات بنكية مسجلة بعد.</p>
          ) : (
            <div className="space-y-2">
              {bankAccounts.map((acc) => {
                const isSel = activeAccount?.id === acc.id;
                return (
                  <div
                    key={acc.id}
                    onClick={() => setSelectedAccountId(acc.id)}
                    className={`rounded-lg border p-3 cursor-pointer transition flex items-start justify-between gap-2 ${
                      isSel
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{acc.bankName}</p>
                      <p className="text-xs text-slate-500 truncate">{acc.accountName}</p>
                      <p className="text-[11px] font-mono-num text-slate-500 mt-1">
                        {acc.iban || acc.accountNumber || '—'} · {acc.currency}
                      </p>
                    </div>
                    {isManager && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteBankAccount(acc.id);
                        }}
                        className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                        title="حذف الحساب"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {isManager && (
            <form onSubmit={handleCreateAccount} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">إضافة حساب بنكي</p>
              <input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="اسم البنك (مثال: البنك الأهلي) *" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-xs" />
              <input value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="اسم الحساب (مثال: جاري رئيسي) *" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-xs" />
              <input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="رقم الحساب" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-xs font-mono-num" />
              <input value={iban} onChange={(e) => setIban(e.target.value)} placeholder="IBAN (اختياري)" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-xs font-mono-num" />
              <div className="grid grid-cols-2 gap-2">
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2 py-1.5 text-xs font-mono-num">
                  {SUPPORTED_FX_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input type="number" step="0.01" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} placeholder="الرصيد الافتتاحي" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2 py-1.5 text-xs font-mono-num" />
              </div>
              <button type="submit" className="w-full rounded-lg bg-sidebar text-white py-2 text-xs font-semibold hover:opacity-90">
                حفظ الحساب البنكي
              </button>
            </form>
          )}
        </div>

        {/* Reconciliation panel */}
        <div className="lg:col-span-2 space-y-4">
          {!activeAccount ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A1525] p-12 text-center space-y-2">
              <Wallet className="h-10 w-10 mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">أضف حساباً بنكياً لبدء التسوية</p>
              <p className="text-xs text-slate-500">يمكنك استيراد كشوف الحساب (.csv / .xlsx) ومطابقتها تلقائياً مع الفواتير والمصروفات.</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
                  <p className="text-xs text-slate-500">رصيد الكشف الحالي</p>
                  <p className="mt-1 text-xl font-bold font-mono-num text-slate-900 dark:text-white">
                    {kpis.currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {activeAccount.currency}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
                  <p className="text-xs text-slate-500">صافي الحركات المطابقة</p>
                  <p className="mt-1 text-xl font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
                    {kpis.matchedTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} {activeAccount.currency}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
                  <p className="text-xs text-slate-500">حركات غير مطابقة</p>
                  <p className="mt-1 text-xl font-bold font-mono-num text-amber-600 dark:text-amber-400">
                    {kpis.unmatchedCount}
                  </p>
                </div>
              </div>

              {accountTxs.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] px-4 py-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      نسبة المطابقة البنكية ({activeAccount.bankName} — {activeAccount.accountName})
                    </span>
                    <span className="font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                      {kpis.matchPct}%
                    </span>
                  </div>
                  <progress
                    value={kpis.matchPct}
                    max={100}
                    className="w-full h-2 rounded-full overflow-hidden accent-emerald-600 bg-slate-100 dark:bg-slate-800"
                  />
                </div>
              )}

              {isManager && (
                <div className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Plus className="h-4 w-4 text-accent" />
                      إضافة حركة أو استيراد كشف حساب ({activeAccount.bankName})
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.xlsx,.xls"
                        onChange={handleImportFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        استيراد CSV/Excel
                      </button>
                      <button
                        type="button"
                        disabled={matchingBusy}
                        onClick={handleAutoMatch}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {matchingBusy ? 'جارٍ...' : 'مطابقة تلقائية'}
                      </button>
                    </div>
                  </div>
                  <form onSubmit={handleAddTx} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                    <input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num" />
                    <select value={txType} onChange={(e) => setTxType(e.target.value as 'credit' | 'debit')} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs">
                      <option value="credit">إيداع (+)</option>
                      <option value="debit">سحب / صرف (-)</option>
                    </select>
                    <input type="number" step="0.01" min="0.01" value={txAmount} onChange={(e) => setTxAmount(e.target.value)} placeholder="المبلغ *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num" />
                    <input value={txDesc} onChange={(e) => setTxDesc(e.target.value)} placeholder="البيان *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs" />
                    <input value={txRef} onChange={(e) => setTxRef(e.target.value)} placeholder="مرجع (اختياري)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num" />
                    <button type="submit" className="rounded-lg bg-sidebar text-white px-3 py-1.5 text-xs font-semibold hover:opacity-90">
                      إضافة
                    </button>
                  </form>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
                <div className="no-print px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        value={txSearch}
                        onChange={(e) => setTxSearch(e.target.value)}
                        placeholder="بحث بالبيان أو المرجع..."
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs w-44"
                      />
                    </div>
                    <select
                      value={txMatchFilter}
                      onChange={(e) => setTxMatchFilter(e.target.value as 'all' | 'matched' | 'unmatched')}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
                    >
                      <option value="all">الكل ({accountTxs.length})</option>
                      <option value="matched">مطابق</option>
                      <option value="unmatched">معلّق</option>
                    </select>
                    <input
                      type="date"
                      value={txFromDate}
                      onChange={(e) => setTxFromDate(e.target.value)}
                      title="من تاريخ"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2 py-1.5 text-xs font-mono-num"
                    />
                    <input
                      type="date"
                      value={txToDate}
                      onChange={(e) => setTxToDate(e.target.value)}
                      title="إلى تاريخ"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2 py-1.5 text-xs font-mono-num"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      طباعة الكشف
                    </button>
                    <button
                      type="button"
                      onClick={handleExportStatement}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      تصدير Excel
                    </button>
                  </div>
                </div>

                {filteredTxs.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-500">لا توجد حركات بنكية مطابقة للفلاتر الحالية.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-right">
                      <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">التاريخ</th>
                          <th className="px-4 py-3 font-semibold">البيان</th>
                          <th className="px-4 py-3 font-semibold">المبلغ</th>
                          <th className="px-4 py-3 font-semibold">المطابقة</th>
                          {isManager && <th className="no-print px-4 py-3 font-semibold">إجراء</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredTxs.map((tx) => (
                          <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                            <td className="px-4 py-2.5 font-mono-num text-xs text-slate-500">{tx.dateKey}</td>
                            <td className="px-4 py-2.5 text-xs text-slate-800 dark:text-slate-200">
                              <p className="font-medium">{tx.description}</p>
                              {tx.reference && <p className="text-[11px] font-mono-num text-slate-400">{tx.reference}</p>}
                            </td>
                            <td className={`px-4 py-2.5 font-mono-num text-xs font-bold ${tx.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                              {tx.amount >= 0 ? '+' : ''}
                              {tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="px-4 py-2.5 text-xs">
                              {tx.matched ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 font-semibold">
                                  <CheckCircle2 className="h-3 w-3" />
                                  {tx.matchedRef || 'مطابق'}
                                </span>
                              ) : (
                                <span className="inline-block rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 px-2 py-0.5 font-semibold">
                                  معلّق
                                </span>
                              )}
                            </td>
                            {isManager && (
                              <td className="no-print px-4 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleManualMatch(tx.id, tx.matched)}
                                    title={tx.matched ? 'إلغاء المطابقة' : 'تأكيد مطابقة يدوية'}
                                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    {tx.matched ? <Unlink className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteBankTransaction(tx.id)}
                                    title="حذف الحركة"
                                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

