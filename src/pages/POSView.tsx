import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Clock,
  Lock,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  ShoppingCart,
  Split,
  Tag,
  TicketPercent,
  Trash2,
} from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { useErp } from '../context/ErpContext';
import { useErpPlus } from '../context/ErpPlusContext';
import { formatDateKey } from '../lib/firebase';
import type { CouponRecord, Invoice, InvoiceType, PaymentMethod, Product } from '../types';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { InvoicePrintModal } from '../components/InvoicePrintModal';

interface CartRow {
  productId: string;
  name: string;
  barcode: string;
  maxQty: number;
  quantity: number;
  unitPrice: number;
}

interface ParkedCart {
  id: string;
  label: string;
  savedAt: string;
  type: InvoiceType;
  cart: CartRow[];
  customerName: string;
  customerContact: string;
  discount: number;
  notes: string;
}

const PARKED_KEY = 'rahaf_pos_parked_carts_v1';

function loadParkedCarts(): ParkedCart[] {
  try {
    const raw = localStorage.getItem(PARKED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const POSView: React.FC = () => {
  const { products, settings, isManager, isCashierOrAbove, createInvoice, pushToast } = useWarehouse();
  const { contacts } = useErp();
  const { shifts, priceLists, coupons, loyaltyAccounts, adjustLoyaltyPoints } = useErpPlus();

  const [type, setType] = useState<InvoiceType>('sale');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('الكل');
  const [cart, setCart] = useState<CartRow[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerContact, setCustomerContact] = useState('');
  const [discount, setDiscount] = useState(0);
  const [selectedPriceListId, setSelectedPriceListId] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponRecord | null>(null);
  const [taxRate, setTaxRate] = useState(settings.taxRate);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cashTendered, setCashTendered] = useState<number | ''>('');
  const [awardLoyalty, setAwardLoyalty] = useState(true);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [printedInvoice, setPrintedInvoice] = useState<Invoice | null>(null);
  const [parkedCarts, setParkedCarts] = useState<ParkedCart[]>(() => loadParkedCarts());
  const [showParked, setShowParked] = useState(false);
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitCash, setSplitCash] = useState<number | ''>('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(PARKED_KEY, JSON.stringify(parkedCarts));
    } catch {
      // ignore storage quota errors
    }
  }, [parkedCarts]);

  const activeShift = useMemo(() => shifts.find((s) => s.status === 'open') || null, [shifts]);
  const activePriceLists = useMemo(() => priceLists.filter((p) => p.active), [priceLists]);
  const categories = useMemo(
    () => ['الكل', ...Array.from(new Set(products.map((p) => p.category || 'عام')))],
    [products]
  );

  const relevantContacts = useMemo(
    () =>
      contacts.filter((c) =>
        type === 'sale'
          ? c.kind === 'customer' || c.kind === 'both'
          : c.kind === 'supplier' || c.kind === 'both'
      ),
    [contacts, type]
  );

  const matchedLoyalty = useMemo(() => {
    const n = customerName.trim().toLowerCase();
    if (!n) return null;
    return loyaltyAccounts.find((l) => l.customerName.trim().toLowerCase() === n) || null;
  }, [loyaltyAccounts, customerName]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (categoryFilter !== 'الكل' && (p.category || 'عام') !== categoryFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
        );
      })
      .slice(0, 48);
  }, [products, search, categoryFilter]);

  const addToCart = (prod: Product) => {
    if (type === 'sale' && prod.quantity <= 0) {
      pushToast('نفذ المخزون', `الصنف "${prod.name}" غير متوفر حالياً.`, 'critical');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((r) => r.productId === prod.id);
      if (idx >= 0) {
        const nextQty = prev[idx].quantity + 1;
        if (type === 'sale' && nextQty > prod.quantity) {
          pushToast('تنبيه الكمية', `المتاح من "${prod.name}" هو ${prod.quantity} فقط.`, 'warning');
          return prev;
        }
        const clone = [...prev];
        clone[idx] = { ...clone[idx], quantity: nextQty };
        return clone;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          barcode: prod.barcode,
          maxQty: prod.quantity,
          quantity: 1,
          unitPrice: type === 'sale' ? prod.sellPrice : prod.buyPrice,
        },
      ];
    });
  };

  const handleBarcodeMatch = (code: string) => {
    const clean = code.trim().toLowerCase();
    const match = products.find(
      (p) => p.barcode.toLowerCase() === clean || p.sku.toLowerCase() === clean
    );
    if (match) {
      addToCart(match);
      setSearch('');
      pushToast('تمت الإضافة', `تم مسح: ${match.name}`, 'success');
    } else {
      pushToast('غير موجود', `لا يوجد صنف بالباركود: ${code}`, 'warning');
    }
  };

  const handleCustomerPick = (val: string) => {
    setCustomerName(val);
    const hit = relevantContacts.find((c) => c.name.trim().toLowerCase() === val.trim().toLowerCase());
    if (hit && hit.phone && !customerContact) {
      setCustomerContact(hit.phone);
    }
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, r) => sum + r.quantity * r.unitPrice, 0),
    [cart]
  );
  const totalQty = useMemo(() => cart.reduce((s, r) => s + r.quantity, 0), [cart]);

  const priceListDiscount = useMemo(() => {
    if (type !== 'sale' || !selectedPriceListId) return 0;
    const pl = activePriceLists.find((p) => p.id === selectedPriceListId);
    if (!pl || totalQty < pl.minQty) return 0;
    return Number(((subtotal * pl.discountPercent) / 100).toFixed(2));
  }, [type, selectedPriceListId, activePriceLists, totalQty, subtotal]);

  const couponDiscount = useMemo(() => {
    if (type !== 'sale' || !appliedCoupon) return 0;
    if (appliedCoupon.discountType === 'percent') {
      return Number(((subtotal * appliedCoupon.value) / 100).toFixed(2));
    }
    return Math.min(subtotal, appliedCoupon.value);
  }, [type, appliedCoupon, subtotal]);

  const effectiveDiscount = Math.min(subtotal, Number(discount || 0) + priceListDiscount + couponDiscount);
  const afterDiscount = Math.max(0, subtotal - effectiveDiscount);
  const tax = (afterDiscount * taxRate) / 100;
  const total = afterDiscount + tax;
  const changeAmount =
    paymentMethod === 'cash' && cashTendered !== '' ? Number((Number(cashTendered) - total).toFixed(2)) : null;

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const today = formatDateKey();
    const hit = coupons.find((c) => c.code.toUpperCase() === code);
    if (!hit) {
      pushToast('كوبون غير موجود', `لا يوجد كوبون بالرمز ${code}.`, 'warning');
      return;
    }
    if (!hit.active) {
      pushToast('كوبون متوقف', `الكوبون ${code} غير مفعل حالياً.`, 'warning');
      return;
    }
    if (hit.expiryDate && hit.expiryDate < today) {
      pushToast('كوبون منتهي', `انتهت صلاحية الكوبون ${code} في ${hit.expiryDate}.`, 'warning');
      return;
    }
    setAppliedCoupon(hit);
    setCouponInput('');
    pushToast(
      'تم تطبيق الكوبون',
      `تم تفعيل خصم ${hit.discountType === 'percent' ? `${hit.value}%` : `${hit.value} ${settings.currency}`}.`,
      'success'
    );
  };

  const handleParkCart = () => {
    if (!cart.length) return;
    const parked: ParkedCart = {
      id: `pk_${Date.now()}`,
      label: customerName.trim() || `فاتورة معلّقة #${parkedCarts.length + 1}`,
      savedAt: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      type,
      cart,
      customerName,
      customerContact,
      discount,
      notes,
    };
    setParkedCarts((prev) => [parked, ...prev].slice(0, 15));
    setCart([]);
    setCustomerName('');
    setCustomerContact('');
    setDiscount(0);
    setAppliedCoupon(null);
    setSelectedPriceListId('');
    setCashTendered('');
    setNotes('');
    pushToast('تم تعليق الفاتورة', 'يمكنك استرجاعها في أي وقت من قائمة الفواتير المعلّقة.', 'info');
  };

  const handleRecallCart = (pk: ParkedCart) => {
    setType(pk.type);
    setCart(pk.cart);
    setCustomerName(pk.customerName);
    setCustomerContact(pk.customerContact);
    setDiscount(pk.discount);
    setNotes(pk.notes);
    setParkedCarts((prev) => prev.filter((x) => x.id !== pk.id));
    setShowParked(false);
    pushToast('تم الاسترجاع', `تم استرجاع: ${pk.label}`, 'success');
  };

  const handleCheckout = async () => {
    if (!cart.length) return;
    setSubmitting(true);
    const savedName = customerName.trim();
    const savedPhone = customerContact.trim();
    const earnedPoints = type === 'sale' && awardLoyalty && savedName ? Math.floor(total / 10) : 0;
    const noteParts = [notes.trim()];
    if (appliedCoupon) noteParts.push(`كوبون: ${appliedCoupon.code}`);
    if (priceListDiscount > 0) {
      const pl = activePriceLists.find((p) => p.id === selectedPriceListId);
      if (pl) noteParts.push(`قائمة أسعار: ${pl.name}`);
    }
    if (splitEnabled && Number(splitCash || 0) > 0) {
      const cAmt = Math.min(total, Number(splitCash || 0));
      const restAmt = Math.max(0, Number((total - cAmt).toFixed(2)));
      noteParts.push(`دفع مقسم: نقدي ${cAmt.toFixed(2)} + ${paymentMethod === 'transfer' ? 'تحويل' : 'بطاقة'} ${restAmt.toFixed(2)} ${settings.currency}`);
    }
    const mergedNotes = noteParts.filter(Boolean).join(' | ');

    try {
      const inv = await createInvoice({
        type,
        customerName,
        customerContact,
        items: cart.map((r) => ({
          productId: r.productId,
          quantity: r.quantity,
          unitPrice: r.unitPrice,
        })),
        discount: effectiveDiscount,
        taxRate,
        paymentMethod,
        notes: mergedNotes,
      });
      if (earnedPoints > 0) {
        try {
          await adjustLoyaltyPoints(
            { customerName: savedName, phone: savedPhone, delta: earnedPoints },
            matchedLoyalty?.id
          );
        } catch {
          // non-blocking loyalty award
        }
      }
      setCart([]);
      setCustomerName('');
      setCustomerContact('');
      setDiscount(0);
      setAppliedCoupon(null);
      setSelectedPriceListId('');
      setCashTendered('');
      setSplitEnabled(false);
      setSplitCash('');
      setNotes('');
      setPrintedInvoice(inv);
    } catch (err) {
      pushToast('تعذر الحفظ', err instanceof Error ? err.message : 'حدث خطأ', 'critical');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        if (cart.length > 0) handleParkCart();
      } else if (e.key === 'F8') {
        e.preventDefault();
        setScannerOpen(true);
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (cart.length > 0 && !submitting) void handleCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!isCashierOrAbove) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-10 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          صلاحيتك الحالية (مشاهد فقط) لا تسمح بإصدار فواتير بيع أو شراء.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            نقطة البيع وإصدار الفواتير
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            {activeShift ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 font-semibold">
                <Clock className="h-3 w-3" />
                وردية مفتوحة: {activeShift.cashierName}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 px-2 py-0.5 font-semibold">
                <AlertTriangle className="h-3 w-3" />
                لا توجد وردية كاشير مفتوحة حالياً
              </span>
            )}
            {parkedCarts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowParked((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 font-semibold"
              >
                <PlayCircle className="h-3 w-3" />
                فواتير معلّقة ({parkedCarts.length})
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-[#1E192B] p-1">
          <button
            onClick={() => {
              setType('sale');
              setCart([]);
              setAppliedCoupon(null);
              setSelectedPriceListId('');
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition whitespace-nowrap ${
              type === 'sale'
                ? 'bg-white dark:bg-[#322848] text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            فاتورة بيع
          </button>
          {isManager && (
            <button
              onClick={() => {
                setType('purchase');
                setCart([]);
                setAppliedCoupon(null);
                setSelectedPriceListId('');
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition whitespace-nowrap ${
                type === 'purchase'
                  ? 'bg-white dark:bg-[#322848] text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              فاتورة شراء / توريد
            </button>
          )}
        </div>
      </div>

      {showParked && parkedCarts.length > 0 && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 p-3 flex flex-wrap gap-2">
          {parkedCarts.map((pk) => (
            <div key={pk.id} className="inline-flex items-center gap-2 rounded-lg bg-white dark:bg-[#171321] border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs">
              <div>
                <p className="font-bold">{pk.label}</p>
                <p className="text-[11px] text-slate-500">{pk.cart.length} أصناف · {pk.savedAt}</p>
              </div>
              <button
                type="button"
                onClick={() => handleRecallCart(pk)}
                className="rounded bg-accent text-white px-2 py-1 text-[11px] font-semibold"
              >
                استرجاع
              </button>
              <button
                type="button"
                onClick={() => setParkedCarts((prev) => prev.filter((x) => x.id !== pk.id))}
                className="text-red-500 p-0.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Product Selection Grid */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && search.trim()) {
                    e.preventDefault();
                    handleBarcodeMatch(search);
                  }
                }}
                placeholder="امسح الباركود واضغط Enter أو ابحث باسم الصنف... (F2)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] pr-9 pl-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
              />
            </div>
            <button
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              <ScanBarcode className="h-4 w-4" />
              مسح بالكاميرا
            </button>
          </div>

          {categories.length > 2 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    categoryFilter === cat
                      ? 'bg-sidebar text-white'
                      : 'bg-white dark:bg-[#171321] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredProducts.map((p) => {
              const out = type === 'sale' && p.quantity <= 0;
              return (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  disabled={out}
                  className="text-right rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-3.5 hover:border-accent transition disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                    {p.name}
                  </p>
                  <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
                    {p.barcode || p.sku}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="font-mono-num font-bold text-accent">
                      {(type === 'sale' ? p.sellPrice : p.buyPrice).toLocaleString('en-US')} {settings.currency}
                    </span>
                    <span
                      className={`font-mono-num ${
                        p.quantity <= 0
                          ? 'text-red-600'
                          : p.quantity <= p.minStock
                          ? 'text-amber-600'
                          : 'text-slate-500'
                      }`}
                    >
                      متاح: {p.quantity}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cart & Checkout Panel */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-accent" />
              {type === 'sale' ? 'سلة المبيعات' : 'سلة المشتريات'} ({cart.length})
            </h2>
            <div className="flex items-center gap-2">
              {cart.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleParkCart}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    <PauseCircle className="h-3.5 w-3.5" />
                    تعليق
                  </button>
                  <button onClick={() => setCart([])} className="text-xs text-red-600 hover:underline">
                    تفريغ
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {cart.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                اختر الأصناف أو امسح الباركود لإضافتها إلى الفاتورة
              </p>
            ) : (
              cart.map((row) => (
                <div key={row.productId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900 dark:text-white truncate">{row.name}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={row.unitPrice}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setCart((prev) =>
                            prev.map((r) => (r.productId === row.productId ? { ...r, unitPrice: v } : r))
                          );
                        }}
                        className="w-20 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-1.5 py-0.5 font-mono-num text-[11px]"
                      />
                      <span className="text-slate-500">× {row.quantity}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((r) =>
                              r.productId === row.productId ? { ...r, quantity: r.quantity - 1 } : r
                            )
                            .filter((r) => r.quantity > 0)
                        )
                      }
                      className="h-6 w-6 flex items-center justify-center rounded border border-slate-200 dark:border-slate-700"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center font-mono-num font-semibold">{row.quantity}</span>
                    <button
                      onClick={() =>
                        setCart((prev) =>
                          prev.map((r) => {
                            if (r.productId !== row.productId) return r;
                            if (type === 'sale' && r.quantity + 1 > r.maxQty) return r;
                            return { ...r, quantity: r.quantity + 1 };
                          })
                        )
                      }
                      className="h-6 w-6 flex items-center justify-center rounded border border-slate-200 dark:border-slate-700"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => setCart((prev) => prev.filter((r) => r.productId !== row.productId))}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
            <div>
              <input
                list="pos-crm-contacts"
                value={customerName}
                onChange={(e) => handleCustomerPick(e.target.value)}
                placeholder={type === 'sale' ? 'العميل (اختر أو اكتب)' : 'المورد (اختر أو اكتب)'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
              />
              <datalist id="pos-crm-contacts">
                {relevantContacts.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>
            <div className="relative">
              <Lock className="h-3.5 w-3.5 text-emerald-600 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={customerContact}
                onChange={(e) => setCustomerContact(e.target.value)}
                placeholder="هاتف / عنوان (مشفر AES-256)"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] pr-8 pl-2 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
              />
            </div>

            {type === 'sale' && matchedLoyalty && (
              <div className="sm:col-span-2 flex items-center justify-between rounded-lg bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Award className="h-3.5 w-3.5" />
                  رصيد ولاء العميل: {matchedLoyalty.points} نقطة
                </span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={awardLoyalty}
                    onChange={(e) => setAwardLoyalty(e.target.checked)}
                  />
                  إضافة +{Math.floor(total / 10)} نقطة
                </label>
              </div>
            )}

            {type === 'sale' && activePriceLists.length > 0 && (
              <div className="sm:col-span-2 flex items-center gap-2">
                <Tag className="h-3.5 w-3.5 text-accent shrink-0" />
                <select
                  value={selectedPriceListId}
                  onChange={(e) => setSelectedPriceListId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5"
                >
                  <option value="">السعر الافتراضي (قطاعي)</option>
                  {activePriceLists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name} — خصم {pl.discountPercent}% {pl.minQty > 0 ? `(حد أدنى ${pl.minQty} قطعة)` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {type === 'sale' && coupons.length > 0 && (
              <div className="sm:col-span-2 flex items-center gap-2">
                <TicketPercent className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                {appliedCoupon ? (
                  <div className="flex-1 flex items-center justify-between rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-emerald-700 dark:text-emerald-300 font-semibold">
                    <span>كوبون مفعّل: {appliedCoupon.code}</span>
                    <button type="button" onClick={() => setAppliedCoupon(null)} className="text-red-500 text-[11px]">إزالة</button>
                  </div>
                ) : (
                  <>
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="أدخل رمز الكوبون..."
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5 font-mono-num uppercase"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 font-semibold"
                    >
                      تطبيق
                    </button>
                  </>
                )}
              </div>
            )}

            <div>
              <label className="block text-[11px] text-slate-500 mb-1">خصم يدوي ({settings.currency})</label>
              <input
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-1.5 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">ضريبة %</label>
              <input
                type="number"
                min={0}
                max={100}
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-1.5 font-mono-num"
              />
            </div>
            <select
              value={paymentMethod}
              onChange={(e) => {
                setPaymentMethod(e.target.value as PaymentMethod);
                setCashTendered('');
              }}
              className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-slate-900 dark:text-white"
            >
              <option value="cash">دفع نقدي (كاش)</option>
              <option value="card">بطاقة بنكية</option>
              <option value="transfer">تحويل بنكي / محفظة</option>
              <option value="credit">آجل</option>
            </select>

            {paymentMethod !== 'credit' && total > 0 && (
              <div className="sm:col-span-2 flex items-center justify-between gap-2 text-[11px]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={splitEnabled}
                    onChange={(e) => {
                      setSplitEnabled(e.target.checked);
                      if (e.target.checked && paymentMethod === 'cash') setPaymentMethod('card');
                      setSplitCash('');
                    }}
                  />
                  <Split className="h-3.5 w-3.5 text-accent" />
                  دفع مقسم (نقدي + {paymentMethod === 'transfer' ? 'تحويل' : 'بطاقة'})
                </label>
                {splitEnabled && (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={total}
                      step="0.01"
                      value={splitCash}
                      onChange={(e) => setSplitCash(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="جزء النقدي"
                      className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-2 py-1 font-mono-num text-left"
                    />
                    <span className="font-mono-num text-accent font-bold whitespace-nowrap">
                      الباقي: {Math.max(0, total - Math.min(total, Number(splitCash || 0))).toFixed(2)} {settings.currency}
                    </span>
                  </div>
                )}
              </div>
            )}

            {paymentMethod === 'cash' && !splitEnabled && total > 0 && (
              <div className="sm:col-span-2 rounded-lg bg-slate-50 dark:bg-[#0D0B14] p-2.5 space-y-2 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">المبلغ المستلم:</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder={total.toFixed(2)}
                    className="w-28 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-2 py-1 text-xs font-mono-num text-left"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashTendered(Number(total.toFixed(2)))}
                    className="rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[10px] font-semibold"
                  >
                    بالضبط
                  </button>
                  {[50, 100, 200, 500].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setCashTendered(v)}
                      className="rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[10px] font-mono-num font-semibold"
                    >
                      {v}
                    </button>
                  ))}
                </div>
                {changeAmount !== null && (
                  <div className="flex justify-between text-xs font-bold pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span>{changeAmount >= 0 ? 'الباقي للعميل:' : 'المتبقي على العميل:'}</span>
                    <span className={`font-mono-num ${changeAmount >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {Math.abs(changeAmount).toFixed(2)} {settings.currency}
                    </span>
                  </div>
                )}
              </div>
            )}

            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات على الفاتورة..."
              className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>المجموع الفرعي</span>
              <span className="font-mono-num">{subtotal.toLocaleString('en-US')} {settings.currency}</span>
            </div>
            {priceListDiscount > 0 && (
              <div className="flex justify-between text-accent">
                <span>خصم قائمة الأسعار</span>
                <span className="font-mono-num">- {priceListDiscount.toLocaleString('en-US')} {settings.currency}</span>
              </div>
            )}
            {couponDiscount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>خصم الكوبون ({appliedCoupon?.code})</span>
                <span className="font-mono-num">- {couponDiscount.toLocaleString('en-US')} {settings.currency}</span>
              </div>
            )}
            {discount > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>الخصم اليدوي</span>
                <span className="font-mono-num">- {discount.toLocaleString('en-US')} {settings.currency}</span>
              </div>
            )}
            {tax > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>الضريبة ({taxRate}%)</span>
                <span className="font-mono-num">{tax.toLocaleString('en-US')} {settings.currency}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
              <span>الإجمالي النهائي</span>
              <span className="font-mono-num text-accent">{total.toLocaleString('en-US')} {settings.currency}</span>
            </div>
          </div>

          <button
            onClick={handleCheckout}
            disabled={!cart.length || submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-semibold text-white transition disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            {submitting ? 'جارٍ تسجيل الفاتورة...' : 'حفظ الفاتورة وطباعتها مباشرة (F9)'}
          </button>
          <p className="text-center text-[10px] text-slate-400">
            اختصارات الكاشير: <kbd className="font-mono-num">F2</kbd> بحث/باركود · <kbd className="font-mono-num">F4</kbd> تعليق · <kbd className="font-mono-num">F8</kbd> كاميرا · <kbd className="font-mono-num">F9</kbd> حفظ وطباعة
          </p>
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeMatch}
      />

      <InvoicePrintModal
        invoice={printedInvoice}
        settings={settings}
        onClose={() => setPrintedInvoice(null)}
      />
    </div>
  );
};
