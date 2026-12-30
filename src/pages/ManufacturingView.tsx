import React, { useMemo, useState } from 'react';
import { CheckCircle2, Factory, FileSpreadsheet, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { exportProductionOrdersToExcel } from '../lib/exportExcel';
import type { BomComponent } from '../types';

const ORDER_STATUS_LABELS: Record<string, string> = {
  planned: 'مخطط',
  completed: 'مكتمل',
  cancelled: 'ملغى',
};

export const ManufacturingView: React.FC = () => {
  const { products, settings, isManager, pushToast } = useWarehouse();
  const { boms, productionOrders, saveBom, deleteBom, createProductionOrder, completeProductionOrder, cancelProductionOrder } = useErp();

  const [tab, setTab] = useState<'orders' | 'boms'>('orders');
  const [bomName, setBomName] = useState('');
  const [finishedId, setFinishedId] = useState('');
  const [outputQty, setOutputQty] = useState(1);
  const [laborCost, setLaborCost] = useState(0);
  const [components, setComponents] = useState<Array<{ productId: string; quantity: number }>>([{ productId: '', quantity: 1 }]);

  const [selBomId, setSelBomId] = useState('');
  const [plannedQty, setPlannedQty] = useState(1);
  const [orderNotes, setOrderNotes] = useState('');

  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'planned' | 'completed' | 'cancelled'>('all');

  const cur = settings.currency || 'ج.م';

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return productionOrders.filter((ord) => {
      if (statusFilter !== 'all' && ord.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.finishedProductName.toLowerCase().includes(q) ||
        (ord.notes || '').toLowerCase().includes(q)
      );
    });
  }, [productionOrders, orderSearch, statusFilter]);

  const orderTotals = useMemo(() => {
    return filteredOrders.reduce(
      (acc, o) => {
        acc.qty += o.plannedQuantity;
        acc.cost += o.estimatedCost;
        return acc;
      },
      { qty: 0, cost: 0 }
    );
  }, [filteredOrders]);

  const handleExportOrders = () => {
    if (filteredOrders.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد أوامر إنتاج مطابقة للتصدير.', 'warning');
      return;
    }
    exportProductionOrdersToExcel(
      filteredOrders.map((o) => ({
        orderNumber: o.orderNumber,
        finishedProductName: o.finishedProductName,
        plannedQuantity: o.plannedQuantity,
        estimatedCost: o.estimatedCost,
        statusLabel: ORDER_STATUS_LABELS[o.status] || o.status,
        notes: o.notes || '',
      })),
      cur
    );
    pushToast('تم التصدير', 'تم تنزيل سجل أوامر الإنتاج بصيغة Excel.', 'success');
  };

  const handleSaveBom = async (e: React.FormEvent) => {
    e.preventDefault();
    const mapped: BomComponent[] = components
      .filter((c) => c.productId && c.quantity > 0)
      .map((c) => {
        const p = products.find((x) => x.id === c.productId)!;
        return { productId: p.id, productName: p.name, quantity: Number(c.quantity) };
      });
    try {
      await saveBom({ name: bomName, finishedProductId: finishedId, outputQuantity: outputQty, laborCost, components: mapped, notes: '' });
      setBomName('');
      setFinishedId('');
      setOutputQty(1);
      setLaborCost(0);
      setComponents([{ productId: '', quantity: 1 }]);
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تحقق من بيانات الوصفة.', 'warning');
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const bom = boms.find((b) => b.id === selBomId);
    if (!bom) {
      pushToast('بيانات ناقصة', 'اختر وصفة التصنيع (BOM) أولاً.', 'warning');
      return;
    }
    await createProductionOrder({ bom, plannedQuantity: plannedQty, notes: orderNotes });
    setPlannedQty(1);
    setOrderNotes('');
  };

  const handleComplete = async (orderId: string) => {
    const ord = productionOrders.find((o) => o.id === orderId);
    if (!ord) return;
    try {
      await completeProductionOrder(ord);
    } catch (err) {
      pushToast('تعذر إتمام الإنتاج', err instanceof Error ? err.message : 'تأكد من توفر المواد الخام.', 'critical');
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab('orders')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'orders' ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700'}`}>أوامر الإنتاج ({productionOrders.length})</button>
        <button type="button" onClick={() => setTab('boms')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'boms' ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700'}`}>قوائم المواد BOM ({boms.length})</button>
      </div>

      {tab === 'boms' ? (
        <div className="space-y-4">
          {isManager && (
            <form onSubmit={handleSaveBom} className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
              <h2 className="text-sm font-bold flex items-center gap-2"><Factory className="h-4 w-4 text-accent" />إنشاء وصفة تصنيع / تجميع (BOM)</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input value={bomName} onChange={(e) => setBomName(e.target.value)} placeholder="اسم الوصفة *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
                <select value={finishedId} onChange={(e) => setFinishedId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                  <option value="">المنتج النهائي *</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input type="number" min={1} value={outputQty} onChange={(e) => setOutputQty(Number(e.target.value))} placeholder="كمية الإنتاج الناتجة" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
                <input type="number" min={0} value={laborCost} onChange={(e) => setLaborCost(Number(e.target.value))} placeholder={`تكلفة العمالة (${cur})`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">المواد الخام / المكونات:</p>
                {components.map((c, idx) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <select value={c.productId} onChange={(e) => setComponents((p) => p.map((x, i) => (i === idx ? { ...x, productId: e.target.value } : x)))} className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs">
                      <option value="">اختر المادة الخام...</option>
                      {products.map((p) => <option key={p.id} value={p.id}>{p.name} (متاح: {p.quantity})</option>)}
                    </select>
                    <input type="number" min={0.01} step="0.01" value={c.quantity} onChange={(e) => setComponents((p) => p.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))} className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-xs font-mono-num" />
                    {components.length > 1 && (
                      <button type="button" onClick={() => setComponents((p) => p.filter((_, i) => i !== idx))} className="p-2 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40" title="حذف المكون">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <button type="button" onClick={() => setComponents((p) => [...p, { productId: '', quantity: 1 }])} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"><Plus className="h-3.5 w-3.5" />إضافة مكون</button>
              </div>
              <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">حفظ الوصفة</button>
            </form>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {boms.map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-bold">{b.name}</h3>
                    <p className="text-xs text-slate-500">تُنتج: {b.outputQuantity} × {b.finishedProductName} · عمالة: {b.laborCost.toLocaleString('en-US')} {cur}</p>
                  </div>
                  {isManager && <button type="button" onClick={() => deleteBom(b.id)} className="text-red-600 p-1"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
                <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  {b.components.map((c, i) => <li key={i}>• {c.productName}: <span className="font-mono-num font-bold">{c.quantity}</span></li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {isManager && (
            <form onSubmit={handleCreateOrder} className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2"><Factory className="h-4 w-4 text-accent" />إنشاء أمر إنتاج جديد</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={selBomId} onChange={(e) => setSelBomId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                  <option value="">اختر وصفة التصنيع (BOM)...</option>
                  {boms.map((b) => <option key={b.id} value={b.id}>{b.name} — {b.finishedProductName}</option>)}
                </select>
                <input type="number" min={1} value={plannedQty} onChange={(e) => setPlannedQty(Number(e.target.value))} placeholder="الكمية المطلوب إنتاجها" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
                <input value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} placeholder="ملاحظات" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">إصدار أمر الإنتاج</button>
            </form>
          )}
          <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                سجل أوامر الإنتاج ({filteredOrders.length})
              </h3>
              <div className="no-print flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="بحث برقم الأمر أو المنتج..."
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | 'planned' | 'completed' | 'cancelled')}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
                >
                  <option value="all">كل الحالات</option>
                  <option value="planned">مخطط</option>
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
                  onClick={handleExportOrders}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  تصدير Excel
                </button>
              </div>
            </div>
            {filteredOrders.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">لا توجد أوامر إنتاج مطابقة.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-3">رقم الأمر</th>
                      <th className="px-4 py-3">المنتج النهائي</th>
                      <th className="px-4 py-3">الكمية</th>
                      <th className="px-4 py-3">التكلفة التقديرية</th>
                      <th className="px-4 py-3">الحالة</th>
                      <th className="no-print px-4 py-3 text-left">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredOrders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="px-4 py-3 font-mono-num text-xs font-bold text-accent">{ord.orderNumber}</td>
                        <td className="px-4 py-3 font-semibold">{ord.finishedProductName}</td>
                        <td className="px-4 py-3 font-mono-num">{ord.plannedQuantity}</td>
                        <td className="px-4 py-3 font-mono-num">{ord.estimatedCost.toLocaleString('en-US')} {cur}</td>
                        <td className="px-4 py-3 text-xs font-bold">{ord.status === 'completed' ? <span className="text-emerald-600">مكتمل</span> : ord.status === 'cancelled' ? 'ملغى' : <span className="text-amber-600">مخطط</span>}</td>
                        <td className="no-print px-4 py-3">
                          {isManager && ord.status === 'planned' && (
                            <div className="flex items-center justify-end gap-1.5">
                              <button type="button" onClick={() => handleComplete(ord.id)} className="inline-flex items-center gap-1 rounded bg-emerald-600 text-white px-2.5 py-1 text-xs font-semibold"><CheckCircle2 className="h-3.5 w-3.5" />إتمام وخصم الخامات</button>
                              <button type="button" onClick={() => cancelProductionOrder(ord.id)} className="p-1.5 rounded bg-red-600 text-white"><X className="h-3.5 w-3.5" /></button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 dark:bg-[#13101C] text-xs font-bold border-t border-slate-200 dark:border-slate-800">
                    <tr>
                      <td colSpan={2} className="px-4 py-3">الإجمالي ({filteredOrders.length} أمر)</td>
                      <td className="px-4 py-3 font-mono-num">{orderTotals.qty.toLocaleString('en-US')}</td>
                      <td className="px-4 py-3 font-mono-num">{orderTotals.cost.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cur}</td>
                      <td colSpan={2} />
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
