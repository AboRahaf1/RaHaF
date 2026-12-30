import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, FileSpreadsheet, MapPin, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { exportStockTransfersToExcel } from '../lib/exportExcel';

const TRANSFER_STATUS_LABELS: Record<string, string> = {
  pending: 'قيد الانتظار',
  completed: 'مكتمل',
  cancelled: 'ملغى',
};

export const BranchesView: React.FC = () => {
  const { products, isManager, pushToast } = useWarehouse();
  const { branches, stockTransfers, saveBranch, deleteBranch, createStockTransfer, updateTransferStatus } = useErp();

  const [bName, setBName] = useState('');
  const [bCode, setBCode] = useState('');
  const [bAddress, setBAddress] = useState('');
  const [bPhone, setBPhone] = useState('');
  const [bManager, setBManager] = useState('');

  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [prodId, setProdId] = useState('');
  const [qty, setQty] = useState(1);
  const [tNotes, setTNotes] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed' | 'cancelled'>('all');

  const filteredTransfers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockTransfers.filter((tr) => {
      if (statusFilter !== 'all' && tr.status !== statusFilter) return false;
      if (!q) return true;
      return (
        tr.transferNumber.toLowerCase().includes(q) ||
        tr.productName.toLowerCase().includes(q) ||
        tr.fromBranchName.toLowerCase().includes(q) ||
        tr.toBranchName.toLowerCase().includes(q)
      );
    });
  }, [stockTransfers, search, statusFilter]);

  const transferStats = useMemo(() => {
    const pending = stockTransfers.filter((t) => t.status === 'pending').length;
    const completed = stockTransfers.filter((t) => t.status === 'completed').length;
    return { pending, completed };
  }, [stockTransfers]);

  const handleExportTransfers = () => {
    if (filteredTransfers.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد تحويلات مخزنية مطابقة للتصدير.', 'warning');
      return;
    }
    exportStockTransfersToExcel(
      filteredTransfers.map((tr) => ({
        transferNumber: tr.transferNumber,
        productName: tr.productName,
        quantity: tr.quantity,
        fromBranchName: tr.fromBranchName,
        toBranchName: tr.toBranchName,
        statusLabel: TRANSFER_STATUS_LABELS[tr.status] || tr.status,
        notes: tr.notes || '',
      }))
    );
    pushToast('تم التصدير', 'تم تنزيل سجل التحويلات المخزنية بصيغة Excel.', 'success');
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim() || !bCode.trim()) {
      pushToast('بيانات ناقصة', 'أدخل اسم الفرع وكوده.', 'warning');
      return;
    }
    await saveBranch({ name: bName, code: bCode, address: bAddress, phone: bPhone, managerName: bManager, active: true });
    setBName('');
    setBCode('');
    setBAddress('');
    setBPhone('');
    setBManager('');
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createStockTransfer({ fromBranchId: fromId, toBranchId: toId, productId: prodId, quantity: qty, notes: tNotes });
      setQty(1);
      setTNotes('');
    } catch (err) {
      pushToast('خطأ في التحويل', err instanceof Error ? err.message : 'تحقق من البيانات.', 'warning');
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">إجمالي الفروع والمخازن</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">{branches.length}</p>
          </div>
          <MapPin className="h-7 w-7 text-indigo-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">تحويلات قيد الانتظار</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-amber-600 dark:text-amber-400">{transferStats.pending}</p>
          </div>
          <ArrowLeftRight className="h-7 w-7 text-amber-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">تحويلات مكتملة</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-emerald-600 dark:text-emerald-400">{transferStats.completed}</p>
          </div>
          <Check className="h-7 w-7 text-emerald-500 opacity-80" />
        </div>
      </div>

      {isManager && (
        <form onSubmit={handleAddBranch} className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2"><MapPin className="h-4 w-4 text-accent" />إضافة فرع أو مخزن جديد</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input value={bName} onChange={(e) => setBName(e.target.value)} placeholder="اسم الفرع / المخزن *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <input value={bCode} onChange={(e) => setBCode(e.target.value)} placeholder="الكود (مثال: BR-01) *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input value={bAddress} onChange={(e) => setBAddress(e.target.value)} placeholder="العنوان" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <input value={bPhone} onChange={(e) => setBPhone(e.target.value)} placeholder="الهاتف" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            <input value={bManager} onChange={(e) => setBManager(e.target.value)} placeholder="اسم المسؤول" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold"><Plus className="h-4 w-4" />حفظ الفرع</button>
        </form>
      )}

      <div className="no-print grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {branches.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-8 text-center text-sm text-slate-500">
            لا توجد فروع إضافية بعد. أضف فرعين أو أكثر لتفعيل أذون التحويل بين المخازن.
          </div>
        ) : (
          branches.map((b) => (
            <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 space-y-2">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-mono-num font-bold text-accent">{b.code}</span>
                  <h3 className="text-base font-bold">{b.name}</h3>
                </div>
                {isManager && <button type="button" onClick={() => deleteBranch(b.id)} className="text-red-600 p-1"><Trash2 className="h-3.5 w-3.5" /></button>}
              </div>
              <p className="text-xs text-slate-500">{b.address || 'بدون عنوان'}</p>
              <p className="text-xs text-slate-500">المسؤول: {b.managerName || '—'} | {b.phone || '—'}</p>
            </div>
          ))
        )}
      </div>

      {isManager && branches.length >= 2 && (
        <form onSubmit={handleTransfer} className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2"><ArrowLeftRight className="h-4 w-4 text-accent" />إذن تحويل مخزني بين الفروع</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select value={fromId} onChange={(e) => setFromId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
              <option value="">من فرع...</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select value={toId} onChange={(e) => setToId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
              <option value="">إلى فرع...</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select value={prodId} onChange={(e) => setProdId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
              <option value="">اختر الصنف...</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.quantity})</option>)}
            </select>
            <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} placeholder="الكمية" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
            <input value={tNotes} onChange={(e) => setTNotes(e.target.value)} placeholder="ملاحظات" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">إصدار إذن التحويل</button>
        </form>
      )}

      {stockTransfers.length > 0 && (
        <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              سجل أذون التحويل المخزني ({filteredTransfers.length})
            </h3>
            <div className="no-print flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث برقم الإذن أو الصنف..."
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'pending' | 'completed' | 'cancelled')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
              >
                <option value="all">كل الحالات</option>
                <option value="pending">قيد الانتظار</option>
                <option value="completed">مكتمل</option>
                <option value="cancelled">ملغى</option>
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
                onClick={handleExportTransfers}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                تصدير Excel
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">رقم الإذن</th>
                  <th className="px-4 py-3">الصنف</th>
                  <th className="px-4 py-3">الكمية</th>
                  <th className="px-4 py-3">من ← إلى</th>
                  <th className="px-4 py-3">الحالة</th>
                  <th className="no-print px-4 py-3 text-left">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTransfers.map((tr) => (
                  <tr key={tr.id}>
                    <td className="px-4 py-3 font-mono-num text-xs font-bold text-accent">{tr.transferNumber}</td>
                    <td className="px-4 py-3 font-semibold">{tr.productName}</td>
                    <td className="px-4 py-3 font-mono-num">{tr.quantity}</td>
                    <td className="px-4 py-3 text-xs">{tr.fromBranchName} ← {tr.toBranchName}</td>
                    <td className="px-4 py-3 text-xs font-bold">{TRANSFER_STATUS_LABELS[tr.status] || tr.status}</td>
                    <td className="no-print px-4 py-3">
                      {isManager && tr.status === 'pending' && (
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" onClick={() => updateTransferStatus(tr.id, 'completed')} className="p-1.5 rounded bg-emerald-600 text-white" title="تأكيد الاستلام"><Check className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => updateTransferStatus(tr.id, 'cancelled')} className="p-1.5 rounded bg-red-600 text-white" title="إلغاء"><X className="h-3.5 w-3.5" /></button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
