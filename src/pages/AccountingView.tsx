import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Download,
  Landmark,
  Layers,
  Play,
  Plus,
  Printer,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useErpPlus } from '../context/ErpPlusContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { exportAgingToExcel, exportTrialBalanceToExcel } from '../lib/exportExcel';
import type { AccountType, JournalLine, RecurringFrequency } from '../types';

const TYPE_LABELS: Record<AccountType, string> = {
  asset: 'أصول',
  liability: 'التزامات',
  equity: 'حقوق ملكية',
  revenue: 'إيرادات',
  expense: 'مصروفات',
};

const FREQ_LABELS: Record<RecurringFrequency, string> = {
  daily: 'يومي',
  weekly: 'أسبوعي',
  monthly: 'شهري',
  yearly: 'سنوي',
};

type AccountingTab =
  | 'coa'
  | 'journal'
  | 'trial'
  | 'pnl'
  | 'balance'
  | 'cashflow'
  | 'vat'
  | 'aging'
  | 'costcenters'
  | 'recurring';

export const AccountingView: React.FC = () => {
  const { settings, invoices, products, isManager, pushToast } = useWarehouse();
  const {
    accounts,
    journalEntries,
    expenses,
    contacts,
    ledgerPayments,
    saveAccount,
    deleteAccount,
    seedStandardAccounts,
    createJournalEntry,
    deleteJournalEntry,
  } = useErp();
  const {
    costCenters,
    saveCostCenter,
    deleteCostCenter,
    recurringInvoices,
    saveRecurringInvoice,
    runRecurringInvoiceNow,
    deleteRecurringInvoice,
  } = useErpPlus();

  const [tab, setTab] = useState<AccountingTab>('coa');
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('asset');
  const [accOpening, setAccOpening] = useState(0);

  const [jDesc, setJDesc] = useState('');
  const [jDate, setJDate] = useState(formatDateKey());
  const [lines, setLines] = useState<Array<{ accountId: string; debit: number; credit: number }>>([
    { accountId: '', debit: 0, credit: 0 },
    { accountId: '', debit: 0, credit: 0 },
  ]);

  const [ccCode, setCcCode] = useState('');
  const [ccName, setCcName] = useState('');
  const [ccBudget, setCcBudget] = useState(0);
  const [ccSpent, setCcSpent] = useState(0);
  const [ccNotes, setCcNotes] = useState('');

  const [recTitle, setRecTitle] = useState('');
  const [recCustomer, setRecCustomer] = useState('');
  const [recAmount, setRecAmount] = useState(0);
  const [recFreq, setRecFreq] = useState<RecurringFrequency>('monthly');
  const [recNextDate, setRecNextDate] = useState(formatDateKey());
  const [recNotes, setRecNotes] = useState('');

  const cur = settings.currency || 'ج.م';

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accCode.trim() || !accName.trim()) {
      pushToast('بيانات ناقصة', 'أدخل رقم الحساب واسمه.', 'warning');
      return;
    }
    await saveAccount({ code: accCode, name: accName, type: accType, openingBalance: accOpening, active: true });
    setAccCode('');
    setAccName('');
    setAccOpening(0);
  };

  const totalDebit = useMemo(() => lines.reduce((s, l) => s + Number(l.debit || 0), 0), [lines]);
  const totalCredit = useMemo(() => lines.reduce((s, l) => s + Number(l.credit || 0), 0), [lines]);
  const balanced = totalDebit > 0 && Number(totalDebit.toFixed(2)) === Number(totalCredit.toFixed(2));

  const handleAddJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jDesc.trim()) {
      pushToast('بيانات ناقصة', 'أدخل وصف القيد اليومي.', 'warning');
      return;
    }
    const mapped: JournalLine[] = lines
      .filter((l) => l.accountId && (l.debit > 0 || l.credit > 0))
      .map((l) => {
        const acc = accounts.find((a) => a.id === l.accountId)!;
        return {
          accountId: acc.id,
          accountCode: acc.code,
          accountName: acc.name,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
        };
      });
    try {
      await createJournalEntry({ description: jDesc, dateKey: jDate, lines: mapped });
      setJDesc('');
      setLines([
        { accountId: '', debit: 0, credit: 0 },
        { accountId: '', debit: 0, credit: 0 },
      ]);
    } catch (err) {
      pushToast('قيد غير متوازن', err instanceof Error ? err.message : 'تحقق من توازن المدين والدائن.', 'warning');
    }
  };

  const handleAddCostCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ccCode.trim() || !ccName.trim()) {
      pushToast('بيانات ناقصة', 'أدخل كود واسم مركز التكلفة.', 'warning');
      return;
    }
    await saveCostCenter({ code: ccCode, name: ccName, budgetAmount: Number(ccBudget || 0), spentAmount: Number(ccSpent || 0), notes: ccNotes });
    setCcCode('');
    setCcName('');
    setCcBudget(0);
    setCcSpent(0);
    setCcNotes('');
  };

  const handleAddRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTitle.trim() || !recCustomer.trim() || recAmount <= 0) {
      pushToast('بيانات ناقصة', 'أدخل اسم الاشتراك والعميل والمبلغ.', 'warning');
      return;
    }
    await saveRecurringInvoice({
      title: recTitle,
      customerName: recCustomer,
      amount: Number(recAmount),
      frequency: recFreq,
      nextRunDate: recNextDate,
      notes: recNotes,
    });
    setRecTitle('');
    setRecCustomer('');
    setRecAmount(0);
    setRecNotes('');
  };

  const trialBalance = useMemo(() => {
    const map = new Map<string, { code: string; name: string; type: AccountType; debit: number; credit: number }>();
    accounts.forEach((a) => {
      map.set(a.id, {
        code: a.code,
        name: a.name,
        type: a.type,
        debit: a.openingBalance > 0 ? a.openingBalance : 0,
        credit: a.openingBalance < 0 ? Math.abs(a.openingBalance) : 0,
      });
    });
    journalEntries.forEach((je) => {
      je.lines.forEach((l) => {
        const row = map.get(l.accountId);
        if (row) {
          row.debit += Number(l.debit || 0);
          row.credit += Number(l.credit || 0);
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [accounts, journalEntries]);

  const pnl = useMemo(() => {
    const salesRevenue = invoices
      .filter((i) => i.status === 'completed' && i.type === 'sale')
      .reduce((s, i) => s + i.total, 0);
    const salesProfit = invoices
      .filter((i) => i.status === 'completed' && i.type === 'sale')
      .reduce((s, i) => s + i.profit, 0);
    const cogs = Math.max(0, salesRevenue - salesProfit);
    const opExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const journalRev = journalEntries.reduce(
      (s, j) => s + j.lines.filter((l) => accounts.find((a) => a.id === l.accountId)?.type === 'revenue').reduce((x, l) => x + l.credit - l.debit, 0),
      0
    );
    const journalExp = journalEntries.reduce(
      (s, j) => s + j.lines.filter((l) => accounts.find((a) => a.id === l.accountId)?.type === 'expense').reduce((x, l) => x + l.debit - l.credit, 0),
      0
    );
    const totalRevenue = salesRevenue + journalRev;
    const totalExpense = cogs + opExpenses + journalExp;
    return { salesRevenue, cogs, opExpenses, journalRev, journalExp, totalRevenue, totalExpense, netIncome: totalRevenue - totalExpense };
  }, [invoices, expenses, journalEntries, accounts]);

  const balanceSheet = useMemo(() => {
    const inventoryValue = products.reduce((s, p) => s + Math.max(0, p.quantity) * Number(p.buyPrice || 0), 0);
    const receivables = contacts.filter((c) => c.balance > 0).reduce((s, c) => s + c.balance, 0);
    const payables = contacts.filter((c) => c.balance < 0).reduce((s, c) => s + Math.abs(c.balance), 0);
    const ledgerAssets = trialBalance.filter((r) => r.type === 'asset').reduce((s, r) => s + (r.debit - r.credit), 0);
    const ledgerLiabilities = trialBalance.filter((r) => r.type === 'liability').reduce((s, r) => s + (r.credit - r.debit), 0);
    const ledgerEquity = trialBalance.filter((r) => r.type === 'equity').reduce((s, r) => s + (r.credit - r.debit), 0);

    const cashIn = invoices.filter((i) => i.status === 'completed' && i.type === 'sale' && i.paymentMethod !== 'credit').reduce((s, i) => s + i.total, 0)
      + ledgerPayments.filter((p) => p.type === 'receipt').reduce((s, p) => s + p.amount, 0);
    const cashOut = invoices.filter((i) => i.status === 'completed' && i.type === 'purchase' && i.paymentMethod !== 'credit').reduce((s, i) => s + i.total, 0)
      + ledgerPayments.filter((p) => p.type === 'payment').reduce((s, p) => s + p.amount, 0)
      + expenses.reduce((s, e) => s + e.amount, 0);
    const netCash = cashIn - cashOut;

    const totalAssets = inventoryValue + receivables + netCash + Math.max(0, ledgerAssets);
    const totalLiabilities = payables + Math.max(0, ledgerLiabilities);
    const totalEquity = ledgerEquity + pnl.netIncome;
    return { inventoryValue, receivables, payables, netCash, ledgerAssets, ledgerLiabilities, ledgerEquity, totalAssets, totalLiabilities, totalEquity };
  }, [products, contacts, trialBalance, invoices, ledgerPayments, expenses, pnl.netIncome]);

  const cashFlow = useMemo(() => {
    const salesCash = invoices
      .filter((i) => i.status === 'completed' && i.type === 'sale' && i.paymentMethod !== 'credit')
      .reduce((s, i) => s + i.total, 0);
    const customerReceipts = ledgerPayments.filter((p) => p.type === 'receipt').reduce((s, p) => s + p.amount, 0);
    const purchasesCash = invoices
      .filter((i) => i.status === 'completed' && i.type === 'purchase' && i.paymentMethod !== 'credit')
      .reduce((s, i) => s + i.total, 0);
    const supplierPayments = ledgerPayments.filter((p) => p.type === 'payment').reduce((s, p) => s + p.amount, 0);
    const expenseOut = expenses.reduce((s, e) => s + e.amount, 0);
    const totalIn = salesCash + customerReceipts;
    const totalOut = purchasesCash + supplierPayments + expenseOut;
    return { salesCash, customerReceipts, purchasesCash, supplierPayments, expenseOut, totalIn, totalOut, net: totalIn - totalOut };
  }, [invoices, ledgerPayments, expenses]);

  const vatReport = useMemo(() => {
    const salesCompleted = invoices.filter((i) => i.status === 'completed' && i.type === 'sale');
    const purchasesCompleted = invoices.filter((i) => i.status === 'completed' && i.type === 'purchase');
    const taxableSales = salesCompleted.reduce((s, i) => s + Math.max(0, i.subtotal - i.discount), 0);
    const outputVat = salesCompleted.reduce((s, i) => s + Number(i.tax || 0), 0);
    const taxablePurchases = purchasesCompleted.reduce((s, i) => s + Math.max(0, i.subtotal - i.discount), 0);
    const inputVat = purchasesCompleted.reduce((s, i) => s + Number(i.tax || 0), 0);
    return { taxableSales, outputVat, taxablePurchases, inputVat, netVat: outputVat - inputVat };
  }, [invoices]);

  const aging = useMemo(() => {
    const now = Date.now();
    const mk = () => ({ d0_30: 0, d31_60: 0, d61_90: 0, d90p: 0, total: 0 });
    const ar = mk();
    const ap = mk();
    invoices
      .filter((i) => i.status === 'completed' && i.paymentMethod === 'credit')
      .forEach((inv) => {
        const dt = /^\d{4}-\d{2}-\d{2}$/.test(inv.dateKey) ? new Date(`${inv.dateKey}T12:00:00Z`).getTime() : now;
        const days = Math.max(0, Math.floor((now - dt) / 86400000));
        const target = inv.type === 'sale' ? ar : ap;
        target.total += inv.total;
        if (days <= 30) target.d0_30 += inv.total;
        else if (days <= 60) target.d31_60 += inv.total;
        else if (days <= 90) target.d61_90 += inv.total;
        else target.d90p += inv.total;
      });
    const contactArTotal = contacts.filter((c) => c.balance > 0).reduce((s, c) => s + c.balance, 0);
    const contactApTotal = contacts.filter((c) => c.balance < 0).reduce((s, c) => s + Math.abs(c.balance), 0);
    return { ar, ap, contactArTotal, contactApTotal };
  }, [invoices, contacts]);

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'coa', label: 'شجرة الحسابات' },
              { id: 'journal', label: `القيود اليومية (${journalEntries.length})` },
              { id: 'trial', label: 'ميزان المراجعة' },
              { id: 'pnl', label: 'قائمة الدخل' },
              { id: 'balance', label: 'الميزانية العمومية' },
              { id: 'cashflow', label: 'التدفقات النقدية' },
              { id: 'vat', label: 'الإقرار الضريبي (VAT)' },
              { id: 'aging', label: 'أعمار الديون' },
              { id: 'costcenters', label: `مراكز التكلفة (${costCenters.length})` },
              { id: 'recurring', label: `الفواتير الدورية (${recurringInvoices.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${tab === t.id ? 'bg-sidebar text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {['trial', 'pnl', 'balance', 'cashflow', 'vat', 'aging'].includes(tab) && (
          <div className="flex items-center gap-2">
            {tab === 'trial' && (
              <button
                type="button"
                onClick={() => {
                  if (trialBalance.length === 0) {
                    pushToast('لا توجد بيانات', 'ميزان المراجعة فارغ حالياً.', 'warning');
                    return;
                  }
                  exportTrialBalanceToExcel(
                    trialBalance.map((r) => ({
                      code: r.code,
                      name: r.name,
                      typeLabel: TYPE_LABELS[r.type],
                      debit: r.debit,
                      credit: r.credit,
                    })),
                    cur
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                تصدير Excel
              </button>
            )}
            {tab === 'aging' && (
              <button
                type="button"
                onClick={() => exportAgingToExcel(aging.ar, aging.ap, cur)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                تصدير Excel
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة التقرير
            </button>
          </div>
        )}
      </div>

      {tab === 'coa' && (
        <div className="space-y-4">
          {isManager && (
            <form onSubmit={handleAddAccount} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold flex items-center gap-2"><BookOpen className="h-4 w-4 text-accent" />إضافة حساب جديد</h2>
                {accounts.length === 0 && (
                  <button type="button" onClick={seedStandardAccounts} className="inline-flex items-center gap-1.5 rounded-lg bg-accent/10 text-accent px-3 py-1.5 text-xs font-bold hover:bg-accent/20">
                    <Sparkles className="h-3.5 w-3.5" />تحميل الشجرة القياسية (9 حسابات)
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input value={accCode} onChange={(e) => setAccCode(e.target.value)} placeholder="رمز الحساب (مثال: 1030)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
                <input value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="اسم الحساب *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
                <select value={accType} onChange={(e) => setAccType(e.target.value as AccountType)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                  {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input type="number" value={accOpening} onChange={(e) => setAccOpening(Number(e.target.value))} placeholder="رصيد افتتاحي" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              </div>
              <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">إضافة الحساب</button>
            </form>
          )}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            {accounts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">الشجرة فارغة — اضغط «تحميل الشجرة القياسية» للبدء فوراً.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                    <tr><th className="px-4 py-3">الرمز</th><th className="px-4 py-3">اسم الحساب</th><th className="px-4 py-3">التصنيف</th><th className="px-4 py-3">الرصيد الافتتاحي</th>{isManager && <th className="px-4 py-3 text-left">حذف</th>}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {accounts.map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-2.5 font-mono-num font-bold text-accent">{a.code}</td>
                        <td className="px-4 py-2.5 font-semibold">{a.name}</td>
                        <td className="px-4 py-2.5 text-xs">{TYPE_LABELS[a.type]}</td>
                        <td className="px-4 py-2.5 font-mono-num">{a.openingBalance.toLocaleString('en-US')} {cur}</td>
                        {isManager && <td className="px-4 py-2.5 text-left"><button type="button" onClick={() => deleteAccount(a.id)} className="p-1 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'journal' && (
        <div className="space-y-4">
          {isManager && (
            <form onSubmit={handleAddJournal} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold flex items-center gap-2"><Scale className="h-4 w-4 text-accent" />قيد يومي جديد (قيد مزدوج)</h2>
                <span className={`text-xs font-bold ${balanced ? 'text-emerald-600' : 'text-amber-600'}`}>
                  المدين: {totalDebit.toFixed(2)} | الدائن: {totalCredit.toFixed(2)} ({balanced ? 'متوازن ✓' : 'غير متوازن'})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input value={jDesc} onChange={(e) => setJDesc(e.target.value)} placeholder="بيان / شرح القيد *" className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
                <input type="date" value={jDate} onChange={(e) => setJDate(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              </div>
              <div className="space-y-2">
                {lines.map((l, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <select value={l.accountId} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, accountId: e.target.value } : x)))} className="sm:col-span-6 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs">
                      <option value="">اختر الحساب...</option>
                      {accounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}
                    </select>
                    <input type="number" min={0} step="0.01" value={l.debit || ''} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, debit: Number(e.target.value), credit: Number(e.target.value) > 0 ? 0 : x.credit } : x)))} placeholder="مدين" className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono-num" />
                    <input type="number" min={0} step="0.01" value={l.credit || ''} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, credit: Number(e.target.value), debit: Number(e.target.value) > 0 ? 0 : x.debit } : x)))} placeholder="دائن" className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono-num" />
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setLines((p) => [...p, { accountId: '', debit: 0, credit: 0 }])} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"><Plus className="h-3.5 w-3.5" />سطر إضافي</button>
                <button type="submit" disabled={!balanced} className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold disabled:opacity-40">ترحيل القيد اليومي</button>
              </div>
            </form>
          )}
          <div className="space-y-3">
            {journalEntries.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-8 text-center text-sm text-slate-500">لا توجد قيود يومية مرحّلة بعد.</div>
            ) : (
              journalEntries.map((je) => (
                <div key={je.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono-num text-xs font-bold text-accent">{je.entryNumber}</span>
                      <span className="mx-2 text-xs text-slate-400">{je.dateKey}</span>
                      <span className="text-sm font-bold">{je.description}</span>
                    </div>
                    {isManager && <button type="button" onClick={() => deleteJournalEntry(je.id)} className="text-red-600 p-1"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {je.lines.map((l, i) => (
                      <div key={i} className="py-1.5 flex justify-between">
                        <span>{l.accountCode} — {l.accountName}</span>
                        <span className="font-mono-num">مدين: {l.debit.toFixed(2)} | دائن: {l.credit.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'trial' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr><th className="px-4 py-3">الرمز</th><th className="px-4 py-3">الحساب</th><th className="px-4 py-3">إجمالي مدين</th><th className="px-4 py-3">إجمالي دائن</th><th className="px-4 py-3">الرصيد</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {trialBalance.map((r) => (
                  <tr key={r.code}>
                    <td className="px-4 py-2.5 font-mono-num font-bold text-accent">{r.code}</td>
                    <td className="px-4 py-2.5 font-semibold">{r.name}</td>
                    <td className="px-4 py-2.5 font-mono-num">{r.debit.toFixed(2)}</td>
                    <td className="px-4 py-2.5 font-mono-num">{r.credit.toFixed(2)}</td>
                    <td className="px-4 py-2.5 font-mono-num font-bold">{(r.debit - r.credit).toFixed(2)} {cur}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 dark:bg-[#13101C] text-xs font-extrabold">
                <tr>
                  <td colSpan={2} className="px-4 py-3">الإجمالي الكلي</td>
                  <td className="px-4 py-3 font-mono-num text-emerald-600 dark:text-emerald-400">
                    {trialBalance.reduce((s, r) => s + r.debit, 0).toFixed(2)} {cur}
                  </td>
                  <td className="px-4 py-3 font-mono-num text-red-600 dark:text-red-400">
                    {trialBalance.reduce((s, r) => s + r.credit, 0).toFixed(2)} {cur}
                  </td>
                  <td className="px-4 py-3 font-mono-num">
                    {trialBalance.reduce((s, r) => s + (r.debit - r.credit), 0).toFixed(2)} {cur}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {tab === 'pnl' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-6 space-y-4">
          <h2 className="text-base font-bold">قائمة الدخل (الأرباح والخسائر المجمعة)</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            <div className="py-3 flex justify-between"><span>إيرادات المبيعات (POS والفواتير)</span><span className="font-mono-num font-bold text-emerald-600">{pnl.salesRevenue.toLocaleString('en-US')} {cur}</span></div>
            <div className="py-3 flex justify-between"><span>إيرادات إضافية (من القيود اليومية)</span><span className="font-mono-num">{pnl.journalRev.toLocaleString('en-US')} {cur}</span></div>
            <div className="py-3 flex justify-between"><span>(-) تكلفة البضاعة المباعة (COGS)</span><span className="font-mono-num text-red-600">{pnl.cogs.toLocaleString('en-US')} {cur}</span></div>
            <div className="py-3 flex justify-between"><span>(-) المصروفات التشغيلية والرواتب</span><span className="font-mono-num text-red-600">{pnl.opExpenses.toLocaleString('en-US')} {cur}</span></div>
            <div className="py-3 flex justify-between"><span>(-) مصروفات أخرى (من القيود اليومية)</span><span className="font-mono-num text-red-600">{pnl.journalExp.toLocaleString('en-US')} {cur}</span></div>
            <div className="pt-4 flex justify-between text-base font-bold">
              <span>صافي الربح / (الخسارة)</span>
              <span className={`font-mono-num ${pnl.netIncome >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600'}`}>
                {pnl.netIncome.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
              </span>
            </div>
          </div>
        </div>
      )}

      {tab === 'balance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-6 space-y-3">
            <h2 className="text-base font-bold flex items-center gap-2"><Landmark className="h-4 w-4 text-accent" />الأصول (Assets)</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2.5 flex justify-between"><span>صافي النقدية (مبيعات وتحصيلات - مدفوعات)</span><span className="font-mono-num">{balanceSheet.netCash.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
              <div className="py-2.5 flex justify-between"><span>قيمة المخزون الحالي (بالتكلفة)</span><span className="font-mono-num">{balanceSheet.inventoryValue.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
              <div className="py-2.5 flex justify-between"><span>الذمم المدينة (مستحقات لدى العملاء)</span><span className="font-mono-num">{balanceSheet.receivables.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
              <div className="py-2.5 flex justify-between"><span>أرصدة حسابات الأصول في الدفاتر</span><span className="font-mono-num">{balanceSheet.ledgerAssets.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
              <div className="pt-3 flex justify-between font-bold text-base">
                <span>إجمالي الأصول</span>
                <span className="font-mono-num text-emerald-600">{balanceSheet.totalAssets.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-6 space-y-3">
            <h2 className="text-base font-bold">الالتزامات وحقوق الملكية</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2.5 flex justify-between"><span>الذمم الدائنة (مستحقات الموردين)</span><span className="font-mono-num text-red-600">{balanceSheet.payables.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
              <div className="py-2.5 flex justify-between"><span>أرصدة الالتزامات الدفترية</span><span className="font-mono-num">{balanceSheet.ledgerLiabilities.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
              <div className="py-2.5 flex justify-between font-semibold"><span>إجمالي الالتزامات</span><span className="font-mono-num">{balanceSheet.totalLiabilities.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
              <div className="py-2.5 flex justify-between"><span>رأس المال وحقوق الملكية الدفترية</span><span className="font-mono-num">{balanceSheet.ledgerEquity.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
              <div className="py-2.5 flex justify-between"><span>أرباح / خسائر الفترة الحالية</span><span className="font-mono-num">{pnl.netIncome.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
              <div className="pt-3 flex justify-between font-bold text-base">
                <span>إجمالي الالتزامات + حقوق الملكية</span>
                <span className="font-mono-num text-accent">{(balanceSheet.totalLiabilities + balanceSheet.totalEquity).toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'cashflow' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-6 space-y-4">
          <h2 className="text-base font-bold">قائمة التدفقات النقدية التشغيلية (Cash Flow)</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            <div className="py-2.5 flex justify-between"><span>(+) مقبوضات المبيعات النقدية والبطاقة والتحويل</span><span className="font-mono-num text-emerald-600">{cashFlow.salesCash.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
            <div className="py-2.5 flex justify-between"><span>(+) سندات قبض من العملاء</span><span className="font-mono-num text-emerald-600">{cashFlow.customerReceipts.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
            <div className="py-2.5 flex justify-between"><span>(-) مشتريات نقدية وبنكية</span><span className="font-mono-num text-red-600">{cashFlow.purchasesCash.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
            <div className="py-2.5 flex justify-between"><span>(-) سندات صرف للموردين</span><span className="font-mono-num text-red-600">{cashFlow.supplierPayments.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
            <div className="py-2.5 flex justify-between"><span>(-) المصروفات التشغيلية والرواتب</span><span className="font-mono-num text-red-600">{cashFlow.expenseOut.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</span></div>
            <div className="pt-4 flex justify-between text-base font-bold">
              <span>صافي التدفق النقدي</span>
              <span className={`font-mono-num ${cashFlow.net >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {cashFlow.net.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}
              </span>
            </div>
          </div>
        </div>
      )}

      {tab === 'vat' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-6 space-y-4">
          <h2 className="text-base font-bold">ملخص الإقرار الضريبي (ضريبة القيمة المضافة VAT)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl bg-slate-50 dark:bg-[#13101C] p-4">
              <p className="text-xs text-slate-500">ضريبة المخرجات (المبيعات)</p>
              <p className="mt-1 text-xl font-bold font-mono-num text-amber-600">{vatReport.outputVat.toFixed(2)} {cur}</p>
              <p className="mt-1 text-[11px] text-slate-400">من مبيعات خاضعة: {vatReport.taxableSales.toLocaleString('en-US')}</p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#13101C] p-4">
              <p className="text-xs text-slate-500">ضريبة المدخلات (المشتريات)</p>
              <p className="mt-1 text-xl font-bold font-mono-num text-emerald-600">{vatReport.inputVat.toFixed(2)} {cur}</p>
              <p className="mt-1 text-[11px] text-slate-400">من مشتريات خاضعة: {vatReport.taxablePurchases.toLocaleString('en-US')}</p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#13101C] p-4">
              <p className="text-xs text-slate-500">{vatReport.netVat >= 0 ? 'صافي الضريبة المستحقة للدفع' : 'رصيد ضريبي قابل للاسترداد'}</p>
              <p className={`mt-1 text-xl font-bold font-mono-num ${vatReport.netVat >= 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                {Math.abs(vatReport.netVat).toFixed(2)} {cur}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            يُحتسب الإقرار تلقائياً من حقول الضريبة المسجلة في فواتير البيع والشراء المكتملة. تقديم الإقرار الرسمي يتم عبر بوابة مصلحة الضرائب الخاصة بالمنشأة.
          </p>
        </div>
      )}

      {tab === 'aging' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
              <p className="text-xs text-slate-500">إجمالي أرصدة العملاء المفتوحة (دفتر العملاء)</p>
              <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-600">{aging.contactArTotal.toLocaleString('en-US')} {cur}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
              <p className="text-xs text-slate-500">إجمالي أرصدة الموردين المستحقة (دفتر الموردين)</p>
              <p className="mt-1 text-2xl font-bold font-mono-num text-red-600">{aging.contactApTotal.toLocaleString('en-US')} {cur}</p>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3">البند (الفواتير الآجلة)</th>
                    <th className="px-4 py-3">0 - 30 يوم</th>
                    <th className="px-4 py-3">31 - 60 يوم</th>
                    <th className="px-4 py-3">61 - 90 يوم</th>
                    <th className="px-4 py-3">أكثر من 90 يوم</th>
                    <th className="px-4 py-3">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                  <tr>
                    <td className="px-4 py-3 font-sans font-bold text-emerald-600">ذمم العملاء (AR)</td>
                    <td className="px-4 py-3">{aging.ar.d0_30.toFixed(2)}</td>
                    <td className="px-4 py-3">{aging.ar.d31_60.toFixed(2)}</td>
                    <td className="px-4 py-3">{aging.ar.d61_90.toFixed(2)}</td>
                    <td className="px-4 py-3 text-red-600">{aging.ar.d90p.toFixed(2)}</td>
                    <td className="px-4 py-3 font-bold">{aging.ar.total.toFixed(2)} {cur}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-sans font-bold text-red-600">ذمم الموردين (AP)</td>
                    <td className="px-4 py-3">{aging.ap.d0_30.toFixed(2)}</td>
                    <td className="px-4 py-3">{aging.ap.d31_60.toFixed(2)}</td>
                    <td className="px-4 py-3">{aging.ap.d61_90.toFixed(2)}</td>
                    <td className="px-4 py-3 text-red-600">{aging.ap.d90p.toFixed(2)}</td>
                    <td className="px-4 py-3 font-bold">{aging.ap.total.toFixed(2)} {cur}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'costcenters' && (
        <div className="space-y-4">
          {isManager && (
            <form onSubmit={handleAddCostCenter} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2"><Layers className="h-4 w-4 text-accent" />إضافة مركز تكلفة وموازنة</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input value={ccCode} onChange={(e) => setCcCode(e.target.value)} placeholder="كود المركز (CC-01) *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
                <input value={ccName} onChange={(e) => setCcName(e.target.value)} placeholder="اسم المركز / القسم *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
                <input type="number" min={0} value={ccBudget || ''} onChange={(e) => setCcBudget(Number(e.target.value))} placeholder={`الموازنة (${cur})`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
                <input type="number" min={0} value={ccSpent || ''} onChange={(e) => setCcSpent(Number(e.target.value))} placeholder="المنصرف الفعلي" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
                <input value={ccNotes} onChange={(e) => setCcNotes(e.target.value)} placeholder="ملاحظات" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">حفظ مركز التكلفة</button>
            </form>
          )}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            {costCenters.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">لا توجد مراكز تكلفة مسجلة بعد.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {costCenters.map((cc) => {
                  const pct = cc.budgetAmount > 0 ? Math.min(100, Math.round((cc.spentAmount / cc.budgetAmount) * 100)) : 0;
                  const over = cc.spentAmount > cc.budgetAmount && cc.budgetAmount > 0;
                  return (
                    <div key={cc.id} className="p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-num text-xs font-bold text-accent ml-2">{cc.code}</span>
                          <span className="font-bold text-sm">{cc.name}</span>
                          {cc.notes && <span className="mr-2 text-xs text-slate-500">({cc.notes})</span>}
                        </div>
                        <div className="flex items-center gap-3 text-xs font-mono-num">
                          <span>المنصرف: <b>{cc.spentAmount.toLocaleString('en-US')}</b> / {cc.budgetAmount.toLocaleString('en-US')} {cur}</span>
                          <span className={`font-bold ${over ? 'text-red-600' : 'text-emerald-600'}`}>{pct}%</span>
                          {isManager && <button type="button" onClick={() => deleteCostCenter(cc.id)} className="text-red-600 p-1"><Trash2 className="h-3.5 w-3.5" /></button>}
                        </div>
                      </div>
                      <progress
                        value={pct}
                        max={100}
                        className={`w-full h-2 rounded-full overflow-hidden ${over ? 'accent-red-500' : 'accent-[#4B2378]'}`}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'recurring' && (
        <div className="space-y-4">
          {isManager && (
            <form onSubmit={handleAddRecurring} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2"><CalendarClock className="h-4 w-4 text-accent" />إضافة فاتورة دورية / اشتراك</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input value={recTitle} onChange={(e) => setRecTitle(e.target.value)} placeholder="عنوان الاشتراك / الفاتورة *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
                <input value={recCustomer} onChange={(e) => setRecCustomer(e.target.value)} placeholder="اسم العميل *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
                <input type="number" min={0} step="0.01" value={recAmount || ''} onChange={(e) => setRecAmount(Number(e.target.value))} placeholder={`المبلغ (${cur}) *`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
                <select value={recFreq} onChange={(e) => setRecFreq(e.target.value as RecurringFrequency)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                  {Object.entries(FREQ_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input type="date" value={recNextDate} onChange={(e) => setRecNextDate(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              </div>
              <input value={recNotes} onChange={(e) => setRecNotes(e.target.value)} placeholder="ملاحظات إضافية" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
              <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">حفظ الجدولة</button>
            </form>
          )}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            {recurringInvoices.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">لا توجد فواتير دورية مجدولة بعد.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                    <tr><th className="px-4 py-3">الاشتراك</th><th className="px-4 py-3">العميل</th><th className="px-4 py-3">المبلغ</th><th className="px-4 py-3">التكرار</th><th className="px-4 py-3">الموعد القادم</th><th className="px-4 py-3">آخر إصدار</th>{isManager && <th className="px-4 py-3 text-left">إجراء</th>}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recurringInvoices.map((rec) => (
                      <tr key={rec.id}>
                        <td className="px-4 py-3 font-semibold">{rec.title}</td>
                        <td className="px-4 py-3">{rec.customerName}</td>
                        <td className="px-4 py-3 font-mono-num font-bold">{rec.amount.toLocaleString('en-US')} {cur}</td>
                        <td className="px-4 py-3 text-xs">{FREQ_LABELS[rec.frequency]}</td>
                        <td className="px-4 py-3 font-mono-num text-xs text-accent font-bold">{rec.nextRunDate}</td>
                        <td className="px-4 py-3 font-mono-num text-xs text-slate-500">{rec.lastRunDate || '—'}</td>
                        {isManager && (
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <button type="button" onClick={() => runRecurringInvoiceNow(rec)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-xs font-semibold">
                                <Play className="h-3 w-3" />إصدار الآن
                              </button>
                              <button type="button" onClick={() => deleteRecurringInvoice(rec.id)} className="p-1 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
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
        </div>
      )}
    </div>
  );
};
