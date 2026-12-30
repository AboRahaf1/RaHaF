import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, Download, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { useErpPlus } from '../context/ErpPlusContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { exportBatchesToExcel } from '../lib/exportExcel';

const BATCH_STATUS_LABELS: Record<'active' | 'expired' | 'sold', string> = {
  active: 'نشط',
  expired: 'منتهي',
  sold: 'مباع / مصروف',
};

export const BatchesView: React.FC = () => {
  const { products, isManager, pushToast } = useWarehouse();
  const { batches, saveBatch, updateBatchStatus, deleteBatch } = useErpPlus();

  const [productId, setProductId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'soon' | 'expired' | 'sold'>('all');

  const today = formatDateKey();
  const in30Days = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return formatDateKey(d);
  }, []);

  const stats = useMemo(() => {
    const expired = batches.filter((b) => b.status !== 'sold' && b.expiryDate && b.expiryDate < today).length;
    const soon = batches.filter((b) => b.status === 'active' && b.expiryDate && b.expiryDate >= today && b.expiryDate <= in30Days).length;
    return { total: batches.length, expired, soon };
  }, [batches, today, in30Days]);

  const filteredBatches = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return batches.filter((b) => {
      const isExp = Boolean(b.expiryDate && b.expiryDate < today && b.status !== 'sold');
      const isSoon = Boolean(b.expiryDate && b.expiryDate >= today && b.expiryDate <= in30Days && b.status === 'active');
      if (statusFilter === 'expired' && !isExp && b.status !== 'expired') return false;
      if (statusFilter === 'soon' && !isSoon) return false;
      if (statusFilter === 'active' && b.status !== 'active') return false;
      if (statusFilter === 'sold' && b.status !== 'sold') return false;
      if (needle) {
        const hay = `${b.productName} ${b.batchNumber} ${b.serialNumber} ${b.notes}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [batches, searchQuery, statusFilter, today, in30Days]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId) {
      pushToast('اختر صنفاً', 'اختر الصنف المرتبط بالتشغيلة أو السيريال.', 'warning');
      return;
    }
    try {
      await saveBatch({
        productId,
        batchNumber,
        serialNumber,
        expiryDate,
        quantity: Number(quantity) || 0,
        status: expiryDate && expiryDate < today ? 'expired' : 'active',
        notes,
      });
      setBatchNumber('');
      setSerialNumber('');
      setExpiryDate('');
      setQuantity('1');
      setNotes('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر الحفظ.', 'critical');
    }
  };

  const handleExport = () => {
    if (filteredBatches.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد تشغيلات مطابقة للتصدير.', 'warning');
      return;
    }
    exportBatchesToExcel(
      filteredBatches.map((b) => ({
        productName: b.productName,
        batchNumber: b.batchNumber,
        serialNumber: b.serialNumber,
        expiryDate: b.expiryDate,
        quantity: b.quantity,
        statusLabel: BATCH_STATUS_LABELS[b.status] || b.status,
        notes: b.notes,
      }))
    );
  };

  return (
    <div className="space-y-6">
      <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">إجمالي التشغيلات والسيريالات</p>
            <p className="mt-1 text-2xl font-bold font-mono-num">{stats.total}</p>
          </div>
          <CalendarClock className="h-8 w-8 text-indigo-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">تنتهي خلال 30 يوماً</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-amber-600">{stats.soon}</p>
          </div>
          <AlertTriangle className="h-8 w-8 text-amber-500 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">منتهية الصلاحية</p>
            <p className="mt-1 text-2xl font-bold font-mono-num text-red-600">{stats.expired}</p>
          </div>
          <AlertTriangle className="h-8 w-8 text-red-500 opacity-80" />
        </div>
      </div>

      <form onSubmit={handleAdd} className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
        <h2 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
          <Plus className="h-4 w-4 text-accent" />
          إضافة تشغيلة / تاريخ صلاحية / رقم تسلسلي (Serial)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
            <option value="">اختر الصنف *</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="رقم التشغيلة (Batch / Lot)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
          <input value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} placeholder="الرقم التسلسلي (Serial Number)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
          <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} title="تاريخ الانتهاء" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
          <input type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="الكمية" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
        </div>
        <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">حفظ السجل</button>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
        <div className="no-print px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بصنف أو تشغيلة أو سيريال..."
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs w-52"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
            >
              <option value="all">الكل ({batches.length})</option>
              <option value="active">نشط</option>
              <option value="soon">ينتهي خلال 30 يوماً</option>
              <option value="expired">منتهي الصلاحية</option>
              <option value="sold">مباع / مصروف</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              تصدير Excel
            </button>
          </div>
        </div>
        {filteredBatches.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">لا توجد تشغيلات أو أرقام تسلسلية مطابقة.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">الصنف</th>
                  <th className="px-4 py-3">التشغيلة</th>
                  <th className="px-4 py-3">السيريال</th>
                  <th className="px-4 py-3">الانتهاء</th>
                  <th className="px-4 py-3">الكمية</th>
                  <th className="px-4 py-3">الحالة</th>
                  {isManager && <th className="no-print px-4 py-3"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredBatches.map((b) => {
                  const isExp = Boolean(b.expiryDate && b.expiryDate < today && b.status !== 'sold');
                  const isSoon = Boolean(b.expiryDate && b.expiryDate >= today && b.expiryDate <= in30Days && b.status === 'active');
                  return (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-medium">{b.productName}</td>
                      <td className="px-4 py-3 font-mono-num text-xs">{b.batchNumber || '—'}</td>
                      <td className="px-4 py-3 font-mono-num text-xs">{b.serialNumber || '—'}</td>
                      <td className={`px-4 py-3 font-mono-num text-xs font-bold ${isExp ? 'text-red-600' : isSoon ? 'text-amber-600' : 'text-slate-600 dark:text-slate-300'}`}>
                        {b.expiryDate || '—'} {isExp ? '(منتهية)' : isSoon ? '(قريباً)' : ''}
                      </td>
                      <td className="px-4 py-3 font-mono-num">{b.quantity}</td>
                      <td className="px-4 py-3">
                        <select value={b.status} onChange={(e) => updateBatchStatus(b.id, e.target.value as 'active' | 'expired' | 'sold')} className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2 py-1 text-xs">
                          <option value="active">نشط</option>
                          <option value="expired">منتهي</option>
                          <option value="sold">مباع / مصروف</option>
                        </select>
                      </td>
                      {isManager && (
                        <td className="no-print px-4 py-3">
                          <button type="button" onClick={() => deleteBatch(b.id)} className="p-1 text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

