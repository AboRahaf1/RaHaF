import * as XLSX from 'xlsx';
import type { Invoice, Movement, Product } from '../types';

function saveWorkbook(wb: XLSX.WorkBook, filename: string) {
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportProductsToExcel(products: Product[], currency: string) {
  const rows = products.map((p) => ({
    'اسم الصنف': p.name,
    'رمز SKU': p.sku,
    'الباركود': p.barcode,
    'التصنيف': p.category,
    'الوحدة': p.unit,
    [`سعر الشراء (${currency})`]: p.buyPrice,
    [`سعر البيع (${currency})`]: p.sellPrice,
    'الكمية المتاحة': p.quantity,
    'الحد الأدنى': p.minStock,
    [`قيمة المخزون (${currency})`]: Number((p.quantity * p.buyPrice).toFixed(2)),
    'الحالة': p.quantity <= 0 ? 'نفذ المخزون' : p.quantity <= p.minStock ? 'قرب النفاذ' : 'متوفر',
    'المورد': p.supplier,
    'ملاحظات': p.notes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'الأصناف والمخزون');
  saveWorkbook(wb, `makhzani-products-${new Date().toISOString().slice(0, 10)}`);
}

export function exportInvoicesToExcel(invoices: Invoice[], currency: string) {
  const rows = invoices.map((inv) => ({
    'رقم الفاتورة': inv.invoiceNumber,
    'النوع': inv.type === 'sale' ? 'بيع' : 'شراء',
    'التاريخ': inv.dateKey,
    'العميل / المورد': inv.customerName || 'نقدي',
    'عدد الأصناف': inv.items.length,
    [`الإجمالي الفرعي (${currency})`]: inv.subtotal,
    [`الخصم (${currency})`]: inv.discount,
    [`الضريبة (${currency})`]: inv.tax,
    [`الصافي (${currency})`]: inv.total,
    [`صافي الربح (${currency})`]: inv.profit,
    'طريقة الدفع':
      inv.paymentMethod === 'cash'
        ? 'نقدي'
        : inv.paymentMethod === 'card'
        ? 'بطاقة'
        : inv.paymentMethod === 'transfer'
        ? 'تحويل'
        : 'آجل',
    'الحالة': inv.status === 'completed' ? 'مكتملة' : 'ملغاة',
    'بواسطة': inv.createdByName,
    'ملاحظات': inv.notes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'الفواتير');
  saveWorkbook(wb, `makhzani-invoices-${new Date().toISOString().slice(0, 10)}`);
}

export function exportMovementsToExcel(movements: Movement[], currency: string) {
  const rows = movements.map((m) => ({
    'التاريخ': m.dateKey,
    'الصنف': m.productName,
    'الباركود': m.barcode,
    'نوع الحركة':
      m.type === 'sale'
        ? 'بيع / صرف'
        : m.type === 'purchase'
        ? 'شراء / توريد'
        : m.type === 'adjustment_in'
        ? 'تسوية إضافة'
        : 'تسوية خصم',
    'الكمية': m.quantity,
    'الرصيد قبل': m.previousQty,
    'الرصيد بعد': m.newQty,
    [`سعر التكلفة (${currency})`]: m.unitCost,
    [`سعر البيع (${currency})`]: m.unitPrice,
    [`القيمة (${currency})`]: m.totalValue,
    'بواسطة': m.createdByName,
    'ملاحظة': m.note,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'حركة المخزون');
  saveWorkbook(wb, `makhzani-movements-${new Date().toISOString().slice(0, 10)}`);
}

export function exportProfitReportToExcel(
  dailyRows: Array<{ dateKey: string; revenue: number; cost: number; purchases: number; profit: number; invoiceCount: number }>,
  currency: string
) {
  const rows = dailyRows.map((d) => ({
    'التاريخ': d.dateKey,
    'عدد الفواتير': d.invoiceCount,
    [`إجمالي المبيعات (${currency})`]: Number(d.revenue.toFixed(2)),
    [`تكلفة البضاعة المباعة (${currency})`]: Number(d.cost.toFixed(2)),
    [`المشتريات والتوريد (${currency})`]: Number(d.purchases.toFixed(2)),
    [`صافي الربح (${currency})`]: Number(d.profit.toFixed(2)),
    'هامش الربح %': d.revenue > 0 ? Number(((d.profit / d.revenue) * 100).toFixed(1)) : 0,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'تقرير الأرباح اليومية');
  saveWorkbook(wb, `makhzani-profit-report-${new Date().toISOString().slice(0, 10)}`);
}

export interface ImportedProductDraft {
  name: string;
  sku: string;
  barcode: string;
  category: string;
  unit: string;
  buyPrice: number;
  sellPrice: number;
  quantity: number;
  minStock: number;
  supplier: string;
  notes: string;
}

export function downloadProductImportTemplate() {
  const sample = [
    {
      'اسم الصنف': 'مثال: شاحن سريع 65W',
      'رمز SKU': 'CHG-65W',
      'الباركود': '6221000000011',
      'التصنيف': 'إلكترونيات',
      'الوحدة': 'قطعة',
      'سعر الشراء': 180,
      'سعر البيع': 290,
      'الكمية': 25,
      'الحد الأدنى': 5,
      'المورد': 'مورد تجريبي',
      'ملاحظات': 'ضمان سنة',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'نموذج الأصناف');
  saveWorkbook(wb, 'rahaf-soft-products-template');
}

function pickField(row: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
      return String(row[k]).trim();
    }
  }
  const normalizedKeys = Object.keys(row);
  for (const k of keys) {
    const match = normalizedKeys.find((nk) => nk.toLowerCase().includes(k.toLowerCase()));
    if (match && row[match] !== undefined && row[match] !== null && String(row[match]).trim() !== '') {
      return String(row[match]).trim();
    }
  }
  return '';
}

function pickNum(row: Record<string, unknown>, keys: string[], fallback = 0): number {
  const raw = pickField(row, keys).replace(/,/g, '');
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export async function parseProductsExcelFile(
  file: File,
  defaultMinStock = 5
): Promise<ImportedProductDraft[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], { defval: '' });
  const results: ImportedProductDraft[] = [];

  rows.forEach((row, idx) => {
    const name = pickField(row, ['اسم الصنف', 'الصنف', 'name', 'product', 'title']);
    if (!name) return;
    const sku = pickField(row, ['رمز SKU', 'sku', 'code', 'الكود']) || `IMP-${Date.now().toString().slice(-5)}-${idx + 1}`;
    const barcode = pickField(row, ['الباركود', 'barcode', 'ean']);
    const category = pickField(row, ['التصنيف', 'الفئة', 'category']) || 'عام';
    const unit = pickField(row, ['الوحدة', 'unit']) || 'قطعة';
    const buyPrice = pickNum(row, ['سعر الشراء', 'التكلفة', 'buy', 'cost'], 0);
    const sellPrice = pickNum(row, ['سعر البيع', 'البيع', 'sell', 'price'], 0);
    const quantity = pickNum(row, ['الكمية المتاحة', 'الكمية', 'qty', 'quantity', 'stock'], 0);
    const minStock = pickNum(row, ['الحد الأدنى', 'حد التنبيه', 'min'], defaultMinStock);
    const supplier = pickField(row, ['المورد', 'supplier', 'vendor']);
    const notes = pickField(row, ['ملاحظات', 'notes', 'note']);

    results.push({
      name: name.slice(0, 140),
      sku: sku.slice(0, 60),
      barcode: barcode.slice(0, 60),
      category: category.slice(0, 80),
      unit: unit.slice(0, 30),
      buyPrice,
      sellPrice,
      quantity,
      minStock,
      supplier: supplier.slice(0, 100),
      notes: notes.slice(0, 400),
    });
  });

  return results;
}

export function exportPartyStatementToExcel(
  partyName: string,
  entries: Array<{ dateKey: string; kindLabel: string; ref: string; description: string; debit: number; credit: number; runningBalance: number }>,
  currency: string
) {
  const rows = entries.map((e) => ({
    'التاريخ': e.dateKey,
    'نوع الحركة': e.kindLabel,
    'المرجع': e.ref,
    'البيان': e.description,
    [`مدين / عليه (${currency})`]: Number(e.debit.toFixed(2)),
    [`دائن / له (${currency})`]: Number(e.credit.toFixed(2)),
    [`الرصيد التراكمي (${currency})`]: Number(e.runningBalance.toFixed(2)),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'كشف حساب');
  const safeName = partyName.replace(/[\\/:*?"<>|]/g, '-').slice(0, 32) || 'party';
  saveWorkbook(wb, `statement-${safeName}-${new Date().toISOString().slice(0, 10)}`);
}

export function exportReorderListToExcel(
  items: Array<{ name: string; sku: string; category: string; supplier: string; quantity: number; minStock: number; suggestedQty: number; buyPrice: number; estimatedCost: number }>,
  currency: string
) {
  const rows = items.map((it) => ({
    'اسم الصنف': it.name,
    'SKU': it.sku,
    'التصنيف': it.category,
    'المورد': it.supplier || 'غير محدد',
    'الرصيد الحالي': it.quantity,
    'حد التنبيه': it.minStock,
    'الكمية المقترحة للطلب': it.suggestedQty,
    [`سعر الشراء (${currency})`]: Number(it.buyPrice.toFixed(2)),
    [`التكلفة التقديرية (${currency})`]: Number(it.estimatedCost.toFixed(2)),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'طلب إعادة التوريد');
  saveWorkbook(wb, `rahaf-reorder-list-${new Date().toISOString().slice(0, 10)}`);
}

export function exportCommissionsToExcel(
  rowsData: Array<{ seller: string; invoicesCount: number; salesTotal: number; profitTotal: number; commissionRate: number; commissionAmount: number }>,
  currency: string
) {
  const rows = rowsData.map((r) => ({
    'البائع / الكاشير': r.seller,
    'عدد الفواتير': r.invoicesCount,
    [`إجمالي المبيعات (${currency})`]: Number(r.salesTotal.toFixed(2)),
    [`صافي الربح (${currency})`]: Number(r.profitTotal.toFixed(2)),
    'نسبة العمولة %': r.commissionRate,
    [`العمولة المستحقة (${currency})`]: Number(r.commissionAmount.toFixed(2)),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'عمولات البائعين');
  saveWorkbook(wb, `rahaf-commissions-${new Date().toISOString().slice(0, 10)}`);
}

export function exportAuditLogToExcel(
  entries: Array<{ dateKey: string; module: string; action: string; actor: string; amount: number | null; details: string }>,
  currency: string
) {
  const rows = entries.map((e) => ({
    'التاريخ': e.dateKey,
    'القسم': e.module,
    'الإجراء': e.action,
    'المستخدم': e.actor,
    [`القيمة (${currency})`]: e.amount !== null ? Number(e.amount.toFixed(2)) : '',
    'التفاصيل': e.details,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'سجل التدقيق');
  saveWorkbook(wb, `rahaf-audit-log-${new Date().toISOString().slice(0, 10)}`);
}

export function exportQuotationsToExcel(
  quotations: Array<{
    quoteNumber: string;
    kind: 'sale_quote' | 'purchase_order';
    partyName: string;
    dateKey: string;
    validUntil: string;
    itemsCount: number;
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    statusLabel: string;
    notes: string;
  }>,
  currency: string
) {
  const rows = quotations.map((q) => ({
    'الرقم': q.quoteNumber,
    'النوع': q.kind === 'sale_quote' ? 'عرض سعر' : 'أمر شراء',
    'العميل / المورد': q.partyName,
    'تاريخ الإصدار': q.dateKey,
    'صالح حتى': q.validUntil,
    'عدد الأصناف': q.itemsCount,
    [`الإجمالي الفرعي (${currency})`]: Number(q.subtotal.toFixed(2)),
    [`الخصم (${currency})`]: Number(q.discount.toFixed(2)),
    [`الضريبة (${currency})`]: Number(q.tax.toFixed(2)),
    [`الصافي (${currency})`]: Number(q.total.toFixed(2)),
    'الحالة': q.statusLabel,
    'ملاحظات': q.notes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'عروض الأسعار وأوامر الشراء');
  saveWorkbook(wb, `rahaf-quotations-${new Date().toISOString().slice(0, 10)}`);
}

export function exportExpensesToExcel(
  expenses: Array<{
    dateKey: string;
    title: string;
    categoryLabel: string;
    branchName: string;
    paymentLabel: string;
    amount: number;
    reference: string;
    notes: string;
  }>,
  currency: string
) {
  const rows = expenses.map((e) => ({
    'التاريخ': e.dateKey,
    'البيان': e.title,
    'التصنيف': e.categoryLabel,
    'الفرع': e.branchName,
    'طريقة الدفع': e.paymentLabel,
    [`المبلغ (${currency})`]: Number(e.amount.toFixed(2)),
    'المرجع': e.reference,
    'ملاحظات': e.notes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'المصروفات التشغيلية');
  saveWorkbook(wb, `rahaf-expenses-${new Date().toISOString().slice(0, 10)}`);
}

export function exportBankStatementToExcel(
  accountLabel: string,
  txs: Array<{
    dateKey: string;
    description: string;
    reference: string;
    amount: number;
    matched: boolean;
    matchedRef: string;
  }>,
  currency: string
) {
  const rows = txs.map((t) => ({
    'التاريخ': t.dateKey,
    'البيان': t.description,
    'المرجع': t.reference,
    [`إيداع (${currency})`]: t.amount > 0 ? Number(t.amount.toFixed(2)) : 0,
    [`سحب (${currency})`]: t.amount < 0 ? Number(Math.abs(t.amount).toFixed(2)) : 0,
    [`الصافي (${currency})`]: Number(t.amount.toFixed(2)),
    'حالة المطابقة': t.matched ? 'مطابق' : 'معلّق',
    'مرجع المطابقة': t.matchedRef || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'كشف التسوية البنكية');
  const safeName = accountLabel.replace(/[\\/:*?"<>|]/g, '-').slice(0, 32) || 'bank';
  saveWorkbook(wb, `rahaf-bank-${safeName}-${new Date().toISOString().slice(0, 10)}`);
}

export function exportReturnsToExcel(
  returnsData: Array<{
    returnNumber: string;
    kindLabel: string;
    partyName: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    totalAmount: number;
    originalInvoiceNumber: string;
    reason: string;
    dateKey: string;
  }>,
  currency: string
) {
  const rows = returnsData.map((r) => ({
    'رقم الإشعار': r.returnNumber,
    'النوع': r.kindLabel,
    'العميل / المورد': r.partyName || '—',
    'الصنف': r.productName,
    'الكمية': r.quantity,
    [`سعر الوحدة (${currency})`]: Number(r.unitPrice.toFixed(2)),
    [`الإجمالي (${currency})`]: Number(r.totalAmount.toFixed(2)),
    'الفاتورة الأصلية': r.originalInvoiceNumber || '—',
    'السبب': r.reason || '—',
    'التاريخ': r.dateKey,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'المرتجعات والإشعارات');
  saveWorkbook(wb, `rahaf-returns-${new Date().toISOString().slice(0, 10)}`);
}

export function exportContactsToExcel(
  contactsData: Array<{
    name: string;
    kindLabel: string;
    phone: string;
    email: string;
    taxNumber: string;
    address: string;
    creditLimit: number;
    balance: number;
    notes: string;
  }>,
  currency: string
) {
  const rows = contactsData.map((c) => ({
    'الاسم': c.name,
    'النوع': c.kindLabel,
    'الهاتف': c.phone || '',
    'البريد الإلكتروني': c.email || '',
    'الرقم الضريبي': c.taxNumber || '',
    'العنوان': c.address || '',
    [`الحد الائتماني (${currency})`]: Number(c.creditLimit.toFixed(2)),
    [`الرصيد (${currency})`]: Number(c.balance.toFixed(2)),
    'ملاحظات': c.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'العملاء والموردون');
  saveWorkbook(wb, `rahaf-contacts-${new Date().toISOString().slice(0, 10)}`);
}

export function exportLedgerPaymentsToExcel(
  paymentsData: Array<{
    dateKey: string;
    typeLabel: string;
    contactName: string;
    amount: number;
    methodLabel: string;
    reference: string;
    notes: string;
  }>,
  currency: string
) {
  const rows = paymentsData.map((p) => ({
    'التاريخ': p.dateKey,
    'النوع': p.typeLabel,
    'جهة التعامل': p.contactName,
    [`المبلغ (${currency})`]: Number(p.amount.toFixed(2)),
    'طريقة الدفع': p.methodLabel,
    'المرجع': p.reference || '',
    'ملاحظات': p.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'سندات القبض والصرف');
  saveWorkbook(wb, `rahaf-vouchers-${new Date().toISOString().slice(0, 10)}`);
}

export function exportShiftsToExcel(
  shiftsData: Array<{
    cashierName: string;
    statusLabel: string;
    openedAt: string;
    closedAt: string;
    openingCash: number;
    expectedCash: number;
    closingCash: number;
    variance: number;
    notes: string;
  }>,
  currency: string
) {
  const rows = shiftsData.map((s) => ({
    'الكاشير': s.cashierName,
    'الحالة': s.statusLabel,
    'وقت الفتح': s.openedAt,
    'وقت الإغلاق': s.closedAt || '—',
    [`العهدة الافتتاحية (${currency})`]: Number(s.openingCash.toFixed(2)),
    [`المتوقع بالدرج (${currency})`]: Number(s.expectedCash.toFixed(2)),
    [`الجرد الفعلي (${currency})`]: Number(s.closingCash.toFixed(2)),
    [`الفرق (${currency})`]: Number(s.variance.toFixed(2)),
    'ملاحظات': s.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'سجل الورديات Z-Report');
  saveWorkbook(wb, `rahaf-shifts-${new Date().toISOString().slice(0, 10)}`);
}

export function exportTrialBalanceToExcel(
  rowsData: Array<{ code: string; name: string; typeLabel: string; debit: number; credit: number }>,
  currency: string
) {
  const rows = rowsData.map((r) => ({
    'الرمز': r.code,
    'اسم الحساب': r.name,
    'التصنيف': r.typeLabel,
    [`مدين (${currency})`]: Number(r.debit.toFixed(2)),
    [`دائن (${currency})`]: Number(r.credit.toFixed(2)),
    [`الرصيد (${currency})`]: Number((r.debit - r.credit).toFixed(2)),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'ميزان المراجعة');
  saveWorkbook(wb, `rahaf-trial-balance-${new Date().toISOString().slice(0, 10)}`);
}

export function exportAgingToExcel(
  ar: { d0_30: number; d31_60: number; d61_90: number; d90p: number; total: number },
  ap: { d0_30: number; d31_60: number; d61_90: number; d90p: number; total: number },
  currency: string
) {
  const rows = [
    {
      'البند': 'ذمم العملاء (AR)',
      [`0 - 30 يوم (${currency})`]: Number(ar.d0_30.toFixed(2)),
      [`31 - 60 يوم (${currency})`]: Number(ar.d31_60.toFixed(2)),
      [`61 - 90 يوم (${currency})`]: Number(ar.d61_90.toFixed(2)),
      [`أكثر من 90 يوم (${currency})`]: Number(ar.d90p.toFixed(2)),
      [`الإجمالي (${currency})`]: Number(ar.total.toFixed(2)),
    },
    {
      'البند': 'ذمم الموردين (AP)',
      [`0 - 30 يوم (${currency})`]: Number(ap.d0_30.toFixed(2)),
      [`31 - 60 يوم (${currency})`]: Number(ap.d31_60.toFixed(2)),
      [`61 - 90 يوم (${currency})`]: Number(ap.d61_90.toFixed(2)),
      [`أكثر من 90 يوم (${currency})`]: Number(ap.d90p.toFixed(2)),
      [`الإجمالي (${currency})`]: Number(ap.total.toFixed(2)),
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'أعمار الديون');
  saveWorkbook(wb, `rahaf-aging-report-${new Date().toISOString().slice(0, 10)}`);
}

export function exportEmployeesToExcel(
  employees: Array<{
    fullName: string;
    jobTitle: string;
    department: string;
    branchName: string;
    phone: string;
    hireDate: string;
    baseSalary: number;
    statusLabel: string;
  }>,
  currency: string
) {
  const rows = employees.map((e) => ({
    'الاسم الكامل': e.fullName,
    'المسمى الوظيفي': e.jobTitle,
    'القسم': e.department || '—',
    'الفرع': e.branchName,
    'الهاتف': e.phone || '',
    'تاريخ التعيين': e.hireDate,
    [`الراتب الأساسي (${currency})`]: Number(e.baseSalary.toFixed(2)),
    'الحالة': e.statusLabel,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'سجل الموظفين');
  saveWorkbook(wb, `rahaf-employees-${new Date().toISOString().slice(0, 10)}`);
}

export function exportPayrollToExcel(
  payroll: Array<{
    monthKey: string;
    employeeName: string;
    baseSalary: number;
    allowances: number;
    deductions: number;
    netPay: number;
    statusLabel: string;
    notes: string;
  }>,
  currency: string
) {
  const rows = payroll.map((p) => ({
    'الشهر': p.monthKey,
    'الموظف': p.employeeName,
    [`الأساسي (${currency})`]: Number(p.baseSalary.toFixed(2)),
    [`البدلات (${currency})`]: Number(p.allowances.toFixed(2)),
    [`الخصومات (${currency})`]: Number(p.deductions.toFixed(2)),
    [`الصافي (${currency})`]: Number(p.netPay.toFixed(2)),
    'الحالة': p.statusLabel,
    'ملاحظات': p.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'مسير الرواتب');
  saveWorkbook(wb, `rahaf-payroll-${new Date().toISOString().slice(0, 10)}`);
}

export function exportAttendanceToExcel(
  records: Array<{
    dateKey: string;
    employeeName: string;
    statusLabel: string;
    notes: string;
  }>
) {
  const rows = records.map((r) => ({
    'التاريخ': r.dateKey,
    'الموظف': r.employeeName,
    'الحالة': r.statusLabel,
    'ملاحظات': r.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'الحضور والانصراف');
  saveWorkbook(wb, `rahaf-attendance-${new Date().toISOString().slice(0, 10)}`);
}

export function exportBatchesToExcel(
  batches: Array<{
    productName: string;
    batchNumber: string;
    serialNumber: string;
    expiryDate: string;
    quantity: number;
    statusLabel: string;
    notes: string;
  }>
) {
  const rows = batches.map((b) => ({
    'الصنف': b.productName,
    'رقم التشغيلة': b.batchNumber || '—',
    'الرقم التسلسلي': b.serialNumber || '—',
    'تاريخ الانتهاء': b.expiryDate || '—',
    'الكمية': b.quantity,
    'الحالة': b.statusLabel,
    'ملاحظات': b.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'التشغيلات والصلاحية');
  saveWorkbook(wb, `rahaf-batches-${new Date().toISOString().slice(0, 10)}`);
}

export function exportStocktakeToExcel(
  sessionNumber: string,
  items: Array<{
    productName: string;
    bookQty: number;
    countedQty: number;
    diffQty: number;
    unitCost: number;
    diffValue: number;
  }>,
  currency: string
) {
  const rows = items.map((it) => ({
    'الصنف': it.productName,
    'الرصيد الدفتري': it.bookQty,
    'الجرد الفعلي': it.countedQty,
    'الفرق (كمية)': it.diffQty,
    [`سعر التكلفة (${currency})`]: Number(it.unitCost.toFixed(2)),
    [`قيمة الفرق (${currency})`]: Number(it.diffValue.toFixed(2)),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `جرد ${sessionNumber}`);
  const safeRef = sessionNumber.replace(/[\\/:*?"<>|]/g, '-');
  saveWorkbook(wb, `rahaf-stocktake-${safeRef}-${new Date().toISOString().slice(0, 10)}`);
}

export function exportWarrantyToExcel(
  tickets: Array<{
    ticketNumber: string;
    dateKey: string;
    customerName: string;
    phone: string;
    productName: string;
    serialNumber: string;
    issue: string;
    warrantyExpiry: string;
    estimatedCost: number;
    statusLabel: string;
    notes: string;
  }>,
  currency: string
) {
  const rows = tickets.map((t) => ({
    'رقم التذكرة': t.ticketNumber,
    'تاريخ الاستلام': t.dateKey,
    'العميل': t.customerName,
    'الهاتف': t.phone || '',
    'الجهاز / المنتج': t.productName,
    'السيريال': t.serialNumber || '',
    'العطل': t.issue,
    'انتهاء الضمان': t.warrantyExpiry || '—',
    [`التكلفة التقديرية (${currency})`]: Number(t.estimatedCost.toFixed(2)),
    'الحالة': t.statusLabel,
    'ملاحظات': t.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'تذاكر الصيانة والضمان');
  saveWorkbook(wb, `rahaf-warranty-${new Date().toISOString().slice(0, 10)}`);
}

export function exportFixedAssetsToExcel(
  assets: Array<{
    assetCode: string;
    name: string;
    categoryLabel: string;
    branchName: string;
    purchaseDate: string;
    cost: number;
    salvageValue: number;
    usefulLifeYears: number;
    monthlyDep: number;
    accumulatedDepreciation: number;
    netBookValue: number;
    statusLabel: string;
  }>,
  currency: string
) {
  const rows = assets.map((a) => ({
    'كود الأصل': a.assetCode,
    'اسم الأصل': a.name,
    'الفئة': a.categoryLabel,
    'الفرع': a.branchName,
    'تاريخ الشراء': a.purchaseDate,
    [`التكلفة (${currency})`]: Number(a.cost.toFixed(2)),
    [`قيمة الخردة (${currency})`]: Number(a.salvageValue.toFixed(2)),
    'العمر الإنتاجي (سنوات)': a.usefulLifeYears,
    [`الإهلاك الشهري (${currency})`]: Number(a.monthlyDep.toFixed(2)),
    [`مجمع الإهلاك (${currency})`]: Number(a.accumulatedDepreciation.toFixed(2)),
    [`صافي القيمة الدفترية (${currency})`]: Number(a.netBookValue.toFixed(2)),
    'الحالة': a.statusLabel,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'الأصول الثابتة');
  saveWorkbook(wb, `rahaf-fixed-assets-${new Date().toISOString().slice(0, 10)}`);
}

export function exportStockTransfersToExcel(
  transfers: Array<{
    transferNumber: string;
    productName: string;
    quantity: number;
    fromBranchName: string;
    toBranchName: string;
    statusLabel: string;
    notes: string;
  }>
) {
  const rows = transfers.map((t) => ({
    'رقم الإذن': t.transferNumber,
    'الصنف': t.productName,
    'الكمية': t.quantity,
    'من فرع': t.fromBranchName,
    'إلى فرع': t.toBranchName,
    'الحالة': t.statusLabel,
    'ملاحظات': t.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'التحويلات المخزنية');
  saveWorkbook(wb, `rahaf-stock-transfers-${new Date().toISOString().slice(0, 10)}`);
}

export function exportProductionOrdersToExcel(
  orders: Array<{
    orderNumber: string;
    finishedProductName: string;
    plannedQuantity: number;
    estimatedCost: number;
    statusLabel: string;
    notes: string;
  }>,
  currency: string
) {
  const rows = orders.map((o) => ({
    'رقم الأمر': o.orderNumber,
    'المنتج النهائي': o.finishedProductName,
    'الكمية المخططة': o.plannedQuantity,
    [`التكلفة التقديرية (${currency})`]: Number(o.estimatedCost.toFixed(2)),
    'الحالة': o.statusLabel,
    'ملاحظات': o.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'أوامر الإنتاج');
  saveWorkbook(wb, `rahaf-production-orders-${new Date().toISOString().slice(0, 10)}`);
}

export function exportProjectsToExcel(
  projects: Array<{
    name: string;
    clientName: string;
    managerName: string;
    statusLabel: string;
    budget: number;
    actualCost: number;
    endDate: string;
    tasksTotal: number;
    tasksDone: number;
    progressPct: number;
  }>,
  currency: string
) {
  const rows = projects.map((p) => ({
    'المشروع': p.name,
    'العميل': p.clientName || 'مشروع داخلي',
    'مدير المشروع': p.managerName || '—',
    'الحالة': p.statusLabel,
    [`الميزانية (${currency})`]: Number(p.budget.toFixed(2)),
    [`التكلفة الفعلية (${currency})`]: Number(p.actualCost.toFixed(2)),
    'تاريخ التسليم': p.endDate,
    'إجمالي المهام': p.tasksTotal,
    'المهام المكتملة': p.tasksDone,
    'نسبة الإنجاز %': p.progressPct,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'المشاريع');
  saveWorkbook(wb, `rahaf-projects-${new Date().toISOString().slice(0, 10)}`);
}

export function exportLoyaltyToExcel(
  accounts: Array<{
    customerName: string;
    phone: string;
    points: number;
  }>
) {
  const rows = accounts.map((a) => ({
    'اسم العميل': a.customerName,
    'الهاتف': a.phone || '',
    'رصيد النقاط': a.points,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'نقاط الولاء');
  saveWorkbook(wb, `rahaf-loyalty-${new Date().toISOString().slice(0, 10)}`);
}

export function exportInstallmentsToExcel(
  plans: Array<{
    customerName: string;
    invoiceRef: string;
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    installmentAmount: number;
    paidCount: number;
    installmentsCount: number;
    nextDueDate: string;
    statusLabel: string;
  }>,
  currency: string
) {
  const rows = plans.map((p) => ({
    'العميل': p.customerName,
    'رقم الفاتورة': p.invoiceRef || '—',
    [`الإجمالي (${currency})`]: Number(p.totalAmount.toFixed(2)),
    [`المدفوع (${currency})`]: Number(p.paidAmount.toFixed(2)),
    [`المتبقي (${currency})`]: Number(p.remainingAmount.toFixed(2)),
    [`القسط الشهري (${currency})`]: Number(p.installmentAmount.toFixed(2)),
    'الأقساط المدفوعة': `${p.paidCount}/${p.installmentsCount}`,
    'الاستحقاق القادم': p.nextDueDate,
    'الحالة': p.statusLabel,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'خطط التقسيط');
  saveWorkbook(wb, `rahaf-installments-${new Date().toISOString().slice(0, 10)}`);
}

export function exportEInvoicesToExcel(
  records: Array<{
    invoiceNumber: string;
    standard: string;
    buyerName: string;
    buyerTaxNumber: string;
    totalAmount: number;
    currency: string;
    issueDate: string;
    statusLabel: string;
    uuid: string;
  }>
) {
  const rows = records.map((r) => ({
    'رقم الفاتورة': r.invoiceNumber,
    'المعيار': r.standard,
    'العميل': r.buyerName || '—',
    'الرقم الضريبي للمشتري': r.buyerTaxNumber || '',
    'الإجمالي': Number(r.totalAmount.toFixed(2)),
    'العملة': r.currency,
    'تاريخ الإصدار': r.issueDate,
    'الحالة': r.statusLabel,
    'UUID': r.uuid,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'الفواتير الإلكترونية');
  saveWorkbook(wb, `rahaf-einvoices-${new Date().toISOString().slice(0, 10)}`);
}

export function exportFxRatesToExcel(
  rates: Array<{
    code: string;
    nameAr: string;
    rateToBase: number;
    inverseRate: number;
    sourceLabel: string;
  }>,
  baseIso: string
) {
  const rows = rates.map((r) => ({
    'الرمز': r.code,
    'العملة': r.nameAr,
    [`السعر مقابل ${baseIso}`]: Number(r.rateToBase.toFixed(4)),
    [`معكوس 1 ${baseIso}`]: Number(r.inverseRate.toFixed(5)),
    'المصدر': r.sourceLabel,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'أسعار الصرف');
  saveWorkbook(wb, `rahaf-fx-rates-${new Date().toISOString().slice(0, 10)}`);
}

export function exportLowStockAlertsToExcel(
  items: Array<{
    name: string;
    sku: string;
    supplier: string;
    quantity: number;
    minStock: number;
    suggestedOrder: number;
    buyPrice: number;
    statusLabel: string;
  }>,
  currency: string
) {
  const rows = items.map((p) => ({
    'الصنف': p.name,
    'SKU': p.sku || '',
    'المورد': p.supplier || '—',
    'المتبقي': p.quantity,
    'الحد الأدنى': p.minStock,
    'الكمية المقترحة للطلب': p.suggestedOrder,
    [`سعر الشراء (${currency})`]: Number(p.buyPrice.toFixed(2)),
    'الحالة': p.statusLabel,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'تنبيهات النواقص');
  saveWorkbook(wb, `rahaf-low-stock-alerts-${new Date().toISOString().slice(0, 10)}`);
}

export function exportSupportTicketsToExcel(
  tickets: Array<{
    subject: string;
    category: string;
    priorityLabel: string;
    statusLabel: string;
    ownerName: string;
    message: string;
    reply: string;
  }>
) {
  const rows = tickets.map((t) => ({
    'العنوان': t.subject,
    'القسم': t.category,
    'الأولوية': t.priorityLabel,
    'الحالة': t.statusLabel,
    'مقدم الطلب': t.ownerName,
    'التفاصيل': t.message,
    'الرد': t.reply || '—',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'تذاكر الدعم');
  saveWorkbook(wb, `rahaf-support-tickets-${new Date().toISOString().slice(0, 10)}`);
}

export function exportFullErpWorkbook(data: {
  currency: string;
  products: Product[];
  invoices: Invoice[];
  movements: Movement[];
  contacts: Array<{ name: string; kind: string; phone: string; balance: number }>;
  expenses: Array<{ dateKey: string; category: string; title: string; amount: number }>;
  quotations: Array<{ quoteNumber: string; dateKey: string; partyName: string; total: number; status: string }>;
  fixedAssets: Array<{ assetCode: string; name: string; cost: number; accumulatedDepreciation: number; status: string }>;
  employees: Array<{ fullName: string; jobTitle: string; baseSalary: number; status: string }>;
}) {
  const cur = data.currency || 'ج.م';
  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      data.products.map((p) => ({
        'الباركود': p.barcode,
        'الاسم': p.name,
        'التصنيف': p.category,
        'الكمية': p.quantity,
        [`سعر الشراء (${cur})`]: p.buyPrice,
        [`سعر البيع (${cur})`]: p.sellPrice,
        'المورد': p.supplier || '',
      }))
    ),
    'الأصناف'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      data.invoices.map((i) => ({
        'رقم الفاتورة': i.invoiceNumber,
        'التاريخ': i.dateKey,
        'النوع': i.type === 'sale' ? 'بيع' : 'شراء',
        'العميل/المورد': i.customerName || '',
        [`الإجمالي (${cur})`]: i.total,
        [`الربح (${cur})`]: i.profit,
        'الحالة': i.status === 'completed' ? 'مكتملة' : 'ملغاة',
      }))
    ),
    'الفواتير'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      data.movements.map((m) => ({
        'التاريخ': m.dateKey,
        'الصنف': m.productName,
        'العملية': m.type,
        'الكمية': m.quantity,
        'قبل': m.previousQty,
        'بعد': m.newQty,
        'بواسطة': m.createdByName,
      }))
    ),
    'حركات المخزون'
  );

  if (data.contacts.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        data.contacts.map((c) => ({
          'الاسم': c.name,
          'النوع': c.kind === 'customer' ? 'عميل' : 'مورد',
          'الهاتف': c.phone || '',
          [`الرصيد (${cur})`]: c.balance,
        }))
      ),
      'العملاء والموردين'
    );
  }

  if (data.expenses.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        data.expenses.map((e) => ({
          'التاريخ': e.dateKey,
          'البند': e.category,
          'الوصف': e.title,
          [`المبلغ (${cur})`]: e.amount,
        }))
      ),
      'المصروفات'
    );
  }

  if (data.quotations.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        data.quotations.map((q) => ({
          'الرقم': q.quoteNumber,
          'التاريخ': q.dateKey,
          'الجهة': q.partyName,
          [`الإجمالي (${cur})`]: q.total,
          'الحالة': q.status,
        }))
      ),
      'عروض الأسعار'
    );
  }

  if (data.fixedAssets.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        data.fixedAssets.map((a) => ({
          'الكود': a.assetCode,
          'الأصل': a.name,
          [`التكلفة (${cur})`]: a.cost,
          [`مجمع الإهلاك (${cur})`]: a.accumulatedDepreciation,
          'الحالة': a.status,
        }))
      ),
      'الأصول الثابتة'
    );
  }

  if (data.employees.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        data.employees.map((e) => ({
          'الموظف': e.fullName,
          'الوظيفة': e.jobTitle,
          [`الراتب الأساسي (${cur})`]: e.baseSalary,
          'الحالة': e.status,
        }))
      ),
      'الموظفين'
    );
  }

  saveWorkbook(wb, `rahaf-full-erp-export-${new Date().toISOString().slice(0, 10)}`);
}

export function exportRentalsToExcel(
  rentals: Array<{
    contractNumber: string;
    customerName: string;
    phone: string;
    assetName: string;
    category: string;
    periodLabel: string;
    startDate: string;
    endDate: string;
    rentAmount: number;
    depositAmount: number;
    paidAmount: number;
    statusLabel: string;
    notes: string;
  }>,
  currency: string
) {
  const rows = rentals.map((r) => ({
    'رقم العقد': r.contractNumber,
    'العميل / المستأجر': r.customerName,
    'الهاتف': r.phone,
    'الأصل / المعدة': r.assetName,
    'التصنيف': r.category,
    'الفترة': r.periodLabel,
    'تاريخ البداية': r.startDate,
    'تاريخ الانتهاء': r.endDate,
    [`قيمة الإيجار (${currency})`]: Number(r.rentAmount.toFixed(2)),
    [`التأمين (${currency})`]: Number(r.depositAmount.toFixed(2)),
    [`المدفوع (${currency})`]: Number(r.paidAmount.toFixed(2)),
    [`المتبقي (${currency})`]: Number(Math.max(0, r.rentAmount - r.paidAmount).toFixed(2)),
    'الحالة': r.statusLabel,
    'ملاحظات': r.notes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'عقود الإيجارات');
  saveWorkbook(wb, `rahaf-rentals-${new Date().toISOString().slice(0, 10)}`);
}
