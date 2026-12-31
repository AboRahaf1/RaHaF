import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit2,
  FileSpreadsheet,
  Minus,
  Percent,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { useErp } from '../context/ErpContext';
import type { Product, ProductVariant } from '../types';
import {
  downloadProductImportTemplate,
  exportProductsToExcel,
  parseProductsExcelFile,
} from '../lib/exportExcel';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { BarcodeCanvas } from '../components/BarcodeCanvas';
import { BulkPriceUpdateModal, ReorderListModal } from '../components/InventoryToolsModals';

const EMPTY_FORM = {
  name: '',
  sku: '',
  barcode: '',
  category: 'عام',
  unit: 'قطعة',
  buyPrice: 0,
  sellPrice: 0,
  quantity: 0,
  minStock: 5,
  supplier: '',
  notes: '',
};

const QUICK_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '38', '39', '40', '41', '42', '43', '44'];
const QUICK_COLORS = ['أسود', 'أبيض', 'أزرق', 'أحمر', 'أخضر', 'رمادي', 'بيج', 'بني'];

function makeVariantId() {
  return `var_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const InventoryView: React.FC = () => {
  const {
    products,
    settings,
    isAdmin,
    isManager,
    isCashierOrAbove,
    canAction,
    saveProduct,
    deleteProduct,
    adjustProductStock,
    pushToast,
  } = useWarehouse();
  const { contacts } = useErp();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ok' | 'low' | 'out'>('all');
  const [categoryFilter, setCategoryFilter] = useState('الكل');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM, minStock: settings.defaultMinStock });
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [barcodePreview, setBarcodePreview] = useState<Product | null>(null);
  const [bulkPriceOpen, setBulkPriceOpen] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [varColor, setVarColor] = useState('');
  const [varSize, setVarSize] = useState('');
  const [varQty, setVarQty] = useState(1);
  const [varPrice, setVarPrice] = useState(0);
  const [varBarcode, setVarBarcode] = useState('');

  const lowStockCount = useMemo(
    () => products.filter((p) => p.quantity <= p.minStock).length,
    [products]
  );

  const handleBulkPriceApply = async (
    updated: Array<{ product: Product; buyPrice: number; sellPrice: number }>
  ) => {
    const changed = updated.filter(
      (u) => u.buyPrice !== u.product.buyPrice || u.sellPrice !== u.product.sellPrice
    );
    for (const u of changed) {
      await saveProduct(
        {
          name: u.product.name,
          sku: u.product.sku,
          barcode: u.product.barcode,
          category: u.product.category,
          unit: u.product.unit,
          buyPrice: u.buyPrice,
          sellPrice: u.sellPrice,
          quantity: u.product.quantity,
          minStock: u.product.minStock,
          supplier: u.product.supplier,
          notes: u.product.notes,
          variants: u.product.variants,
        },
        u.product.id
      );
    }
    pushToast('تم تحديث الأسعار', `تم تعديل أسعار ${changed.length} صنف بنجاح.`, 'success');
  };

  const supplierNames = useMemo(
    () =>
      contacts
        .filter((c) => c.kind === 'supplier' || c.kind === 'both')
        .map((c) => c.name),
    [contacts]
  );

  const categories = useMemo(
    () => ['الكل', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const drafts = await parseProductsExcelFile(file, settings.defaultMinStock);
      if (drafts.length === 0) {
        pushToast('الملف فارغ', 'لم يتم العثور على أصناف صالحة. حمّل نموذج Excel للتأكد من أسماء الأعمدة.', 'warning');
        return;
      }
      const batchToImport = drafts.slice(0, 150);
      for (const d of batchToImport) {
        await saveProduct(d);
      }
      pushToast(
        'تم استيراد الأصناف',
        `تم استيراد ${batchToImport.length} صنف بنجاح${drafts.length > 150 ? ' (أول 150 صنف)' : ''}.`,
        'success'
      );
    } catch (err) {
      pushToast('خطأ في الاستيراد', err instanceof Error ? err.message : 'تعذر قراءة ملف Excel.', 'critical');
    } finally {
      setImporting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'الكل' && p.category !== categoryFilter) return false;
      if (statusFilter === 'out' && p.quantity > 0) return false;
      if (statusFilter === 'low' && (p.quantity <= 0 || p.quantity > p.minStock)) return false;
      if (statusFilter === 'ok' && p.quantity <= p.minStock) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.supplier.toLowerCase().includes(q) ||
        p.notes.toLowerCase().includes(q)
      );
    });
  }, [products, search, statusFilter, categoryFilter]);

  const openNew = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      minStock: settings.defaultMinStock,
      barcode: `622${String(Date.now()).slice(-10)}`,
    });
    setVariants([]);
    setVarColor('');
    setVarSize('');
    setVarQty(1);
    setVarPrice(0);
    setVarBarcode('');
    setShowModal(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category,
      unit: p.unit,
      buyPrice: p.buyPrice,
      sellPrice: p.sellPrice,
      quantity: p.quantity,
      minStock: p.minStock,
      supplier: p.supplier,
      notes: p.notes,
    });
    setVariants(Array.isArray(p.variants) ? p.variants.map((v) => ({ ...v })) : []);
    setVarColor('');
    setVarSize('');
    setVarQty(1);
    setVarPrice(0);
    setVarBarcode('');
    setShowModal(true);
  };

  const addVariantRow = () => {
    if (!varColor.trim() && !varSize.trim()) {
      pushToast('بيانات ناقصة', 'أدخل اللون أو المقاس أولاً.', 'warning');
      return;
    }
    if (variants.length >= 50) {
      pushToast('الحد الأقصى', 'يمكنك إضافة حتى 50 مقاس/لون للصنف الواحد.', 'warning');
      return;
    }
    const next: ProductVariant = {
      id: makeVariantId(),
      color: varColor.trim(),
      size: varSize.trim(),
      quantity: Math.max(0, Number(varQty || 0)),
      price: Math.max(0, Number(varPrice || 0)),
      barcode: varBarcode.trim(),
      sku: '',
    };
    setVariants((prev) => [...prev, next]);
    setVarSize('');
    setVarBarcode('');
  };

  const syncQtyFromVariants = () => {
    const total = variants.reduce((s, v) => s + Number(v.quantity || 0), 0);
    setForm((prev) => ({ ...prev, quantity: total }));
    pushToast('تم تحديث الكمية', `إجمالي كميات المقاسات والألوان: ${total}`, 'info');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      await saveProduct({ ...form, variants }, editing?.id);
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">المخزون والأصناف</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {filtered.length} صنف معروض · إجمالي {products.reduce((s, p) => s + p.quantity, 0).toLocaleString('en-US')} وحدة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManager && canAction('inventory', 'create') && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={downloadProductImportTemplate}
                title="تحميل نموذج Excel للاستيراد"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32] transition whitespace-nowrap"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                نموذج Excel
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32] transition whitespace-nowrap disabled:opacity-50"
              >
                <Upload className="h-4 w-4 text-accent" />
                {importing ? 'جارٍ الاستيراد...' : 'استيراد Excel'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setReorderOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/50 transition whitespace-nowrap"
          >
            <ShoppingBag className="h-4 w-4" />
            طلب النواقص
            {lowStockCount > 0 && (
              <span className="font-mono-num rounded bg-amber-500 text-slate-950 px-1.5 py-0.5 text-[10px] leading-none font-bold">
                {lowStockCount}
              </span>
            )}
          </button>
          {isManager && canAction('inventory', 'edit') && (
            <button
              type="button"
              onClick={() => setBulkPriceOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32] transition whitespace-nowrap"
            >
              <Percent className="h-4 w-4 text-accent" />
              تحديث الأسعار
            </button>
          )}
          {canAction('inventory', 'export') && (
            <button
              onClick={() => exportProductsToExcel(filtered, settings.currency)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32] transition whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              تصدير Excel
            </button>
          )}
          {isManager && canAction('inventory', 'create') && (
            <button
              onClick={openNew}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white transition whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              صنف جديد
            </button>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-3.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم، رمز SKU، الباركود، أو الملاحظات..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] pr-9 pl-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
          />
        </div>
        <button
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32] whitespace-nowrap"
        >
          <ScanBarcode className="h-4 w-4 text-accent" />
          بحث بالباركود
        </button>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-accent"
        >
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#0D0B14] p-1">
          {([
            ['all', 'الكل'],
            ['ok', 'متوفر'],
            ['low', 'قرب النفاذ'],
            ['out', 'نفذ'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setStatusFilter(k)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition whitespace-nowrap ${
                statusFilter === k
                  ? 'bg-white dark:bg-[#2B233D] text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#120F1B]">
              <th className="py-3 px-4 text-right font-semibold">الصنف</th>
              <th className="py-3 px-3 text-right font-semibold">الباركود</th>
              <th className="py-3 px-3 text-right font-semibold">التصنيف</th>
              <th className="py-3 px-3 text-left font-semibold">الشراء</th>
              <th className="py-3 px-3 text-left font-semibold">البيع</th>
              <th className="py-3 px-3 text-center font-semibold">الكمية</th>
              <th className="py-3 px-3 text-right font-semibold">الحالة</th>
              <th className="py-3 px-4 text-left font-semibold">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  لا توجد أصناف مطابقة للبحث.
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const status = p.quantity <= 0 ? 'out' : p.quantity <= p.minStock ? 'low' : 'ok';
                return (
                  <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-[#1F192C]/60 transition">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{p.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[260px]">
                        {p.sku}{p.notes ? ` · ${p.notes}` : ''}
                      </p>
                      {Array.isArray(p.variants) && p.variants.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {p.variants.slice(0, 4).map((v) => (
                            <span
                              key={v.id}
                              className="rounded bg-slate-100 dark:bg-[#231D32] px-1.5 py-0.5 text-[10px] text-slate-700 dark:text-slate-300"
                            >
                              {[v.color, v.size].filter(Boolean).join(' / ')} ({v.quantity})
                            </span>
                          ))}
                          {p.variants.length > 4 && (
                            <span className="text-[10px] text-slate-500 px-1 py-0.5">
                              +{p.variants.length - 4}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-xs text-slate-600 dark:text-slate-300">
                      {p.barcode || '—'}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">{p.category}</td>
                    <td className="py-3 px-3 text-left font-mono-num text-xs text-slate-700 dark:text-slate-300">
                      {p.buyPrice.toLocaleString('en-US')}
                    </td>
                    <td className="py-3 px-3 text-left font-mono-num text-xs font-semibold text-slate-900 dark:text-white">
                      {p.sellPrice.toLocaleString('en-US')}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-center gap-1.5">
                        {isCashierOrAbove && canAction('inventory', 'edit') && (
                          <button
                            onClick={() => adjustProductStock(p, -1, 'صرف سريع')}
                            disabled={p.quantity <= 0}
                            aria-label="إنقاص الكمية"
                            className="h-6 w-6 flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                        )}
                        <span className="min-w-[44px] text-center font-mono-num text-xs font-bold text-slate-900 dark:text-white">
                          {p.quantity}
                        </span>
                        {isCashierOrAbove && canAction('inventory', 'edit') && (
                          <button
                            onClick={() => adjustProductStock(p, 1, 'توريد سريع')}
                            aria-label="زيادة الكمية"
                            className="h-6 w-6 flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                      {status === 'out' ? (
                        <span className="text-red-600 dark:text-red-400">نفذ المخزون</span>
                      ) : status === 'low' ? (
                        <span className="text-amber-600 dark:text-amber-400">قرب النفاذ (≤{p.minStock})</span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">متوفر</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        {p.barcode && canAction('inventory', 'print') && (
                          <button
                            onClick={() => setBarcodePreview(p)}
                            title="عرض وطباعة الباركود"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-accent hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        )}
                        {isManager && canAction('inventory', 'edit') && (
                          <button
                            onClick={() => openEdit(p)}
                            title="تعديل"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-accent hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        )}
                        {isAdmin && (
                          confirmDeleteId === p.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteProduct(p.id);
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
                              onClick={() => setConfirmDeleteId(p.id)}
                              title="حذف"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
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

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto" dir="rtl">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editing ? 'تعديل بيانات الصنف' : 'إضافة صنف جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">اسم الصنف *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">رمز SKU *</label>
                <input
                  required
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="PRD-001"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">الباركود</label>
                <input
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">التصنيف</label>
                <input
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">الوحدة</label>
                <input
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">سعر الشراء ({settings.currency})</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.buyPrice}
                  onChange={(e) => setForm({ ...form, buyPrice: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">سعر البيع ({settings.currency})</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.sellPrice}
                  onChange={(e) => setForm({ ...form, sellPrice: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">الكمية الحالية</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">حد التنبيه الأدنى</label>
                <input
                  type="number"
                  min={0}
                  value={form.minStock}
                  onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 font-mono-num text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">المورد</label>
                <input
                  list="crm-suppliers-list"
                  value={form.supplier}
                  onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                  placeholder="اختر من الموردين المسجلين أو اكتب اسماً جديداً"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
                <datalist id="crm-suppliers-list">
                  {supplierNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">ملاحظات الصنف</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="تفاصيل الضمان، الرف، تاريخ الصلاحية، إلخ..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                />
              </div>

              {/* Product Variants (Sizes & Colors) */}
              <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#120F1B] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      المقاسات والألوان (اختياري) — {variants.length} متغير
                    </p>
                    <p className="text-[11px] text-slate-500">أضف مقاسات وألوان متعددة لنفس الصنف مع كمية وسعر/باركود اختياري لكل متغير.</p>
                  </div>
                  {variants.length > 0 && (
                    <button
                      type="button"
                      onClick={syncQtyFromVariants}
                      className="rounded-lg border border-accent/40 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent hover:bg-accent/20"
                    >
                      جمع الكميات ({variants.reduce((s, v) => s + Number(v.quantity || 0), 0)})
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1">
                    {QUICK_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setVarColor(c)}
                        className={`rounded px-2 py-0.5 text-[10px] border transition ${
                          varColor === c
                            ? 'border-accent bg-accent text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171321] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {QUICK_SIZES.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setVarSize(sz)}
                        className={`rounded px-2 py-0.5 text-[10px] font-mono-num border transition ${
                          varSize === sz
                            ? 'border-accent bg-accent text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171321] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                  <input
                    value={varColor}
                    onChange={(e) => setVarColor(e.target.value)}
                    placeholder="اللون"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-2.5 py-1.5"
                  />
                  <input
                    value={varSize}
                    onChange={(e) => setVarSize(e.target.value)}
                    placeholder="المقاس"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    min={0}
                    value={varQty}
                    onChange={(e) => setVarQty(Number(e.target.value))}
                    placeholder="الكمية"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-2.5 py-1.5 font-mono-num"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={varPrice || ''}
                    onChange={(e) => setVarPrice(Number(e.target.value))}
                    placeholder="سعر خاص"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-2.5 py-1.5 font-mono-num"
                  />
                  <input
                    value={varBarcode}
                    onChange={(e) => setVarBarcode(e.target.value)}
                    placeholder="باركود فرعي"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D0B14] px-2.5 py-1.5 font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={addVariantRow}
                    className="rounded-lg bg-sidebar text-white px-2.5 py-1.5 font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />إضافة
                  </button>
                </div>

                {variants.length > 0 && (
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321]">
                    {variants.map((v, idx) => (
                      <div key={v.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="font-semibold">{v.color || '—'}</span>
                          <span className="text-slate-400">/</span>
                          <span className="font-mono-num">{v.size || '—'}</span>
                          {v.price > 0 && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-mono-num">
                              {v.price.toLocaleString('en-US')} {settings.currency}
                            </span>
                          )}
                          {v.barcode && <span className="text-[10px] font-mono-num text-slate-400">{v.barcode}</span>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="number"
                            min={0}
                            value={v.quantity}
                            onChange={(e) => {
                              const nextQty = Math.max(0, Number(e.target.value || 0));
                              setVariants((prev) => prev.map((row, i) => (i === idx ? { ...row, quantity: nextQty } : row)));
                            }}
                            aria-label="كمية المتغير"
                            className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-1.5 py-0.5 text-center font-mono-num text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label="حذف المتغير"
                            className="p-1 text-slate-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm text-slate-700 dark:text-slate-200"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-accent px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? 'جارٍ الحفظ...' : editing ? 'حفظ التعديلات' : 'إضافة الصنف'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Barcode Label Modal */}
      {barcodePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" dir="rtl">
          <div className="w-full max-w-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 text-center">
            <div className="bg-white text-slate-900 rounded-lg border border-slate-200 p-4 flex flex-col items-center">
              <p className="text-xs font-bold">{settings.businessName}</p>
              <p className="text-xs mt-1">{barcodePreview.name}</p>
              <BarcodeCanvas value={barcodePreview.barcode} height={58} width={1.8} />
              <p className="text-sm font-bold font-mono-num mt-1">
                {barcodePreview.sellPrice.toLocaleString('en-US')} {settings.currency}
              </p>
            </div>
            <div className="mt-4 flex gap-2 no-print">
              <button
                onClick={() => window.print()}
                className="flex-1 rounded-lg bg-accent py-2 text-xs font-medium text-white"
              >
                طباعة الملصق
              </button>
              <button
                onClick={() => setBarcodePreview(null)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 py-2 text-xs text-slate-700 dark:text-slate-200"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => setSearch(code)}
      />

      <BulkPriceUpdateModal
        open={bulkPriceOpen}
        products={products}
        categories={categories}
        currency={settings.currency}
        onClose={() => setBulkPriceOpen(false)}
        onApply={handleBulkPriceApply}
      />

      <ReorderListModal
        open={reorderOpen}
        products={products}
        businessName={settings.businessName}
        currency={settings.currency}
        onClose={() => setReorderOpen(false)}
      />
    </div>
  );
};
