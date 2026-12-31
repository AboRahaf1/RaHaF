import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  formatDateKey,
  handleFirestoreError,
  makeSafeId,
} from '../lib/firebase';
import { useWarehouse } from './WarehouseContext';
import type {
  AttendanceRecord,
  AttendanceStatus,
  CashShiftRecord,
  CostCenterRecord,
  CouponRecord,
  EmployeeLoanRecord,
  InstallmentPlanRecord,
  LeaveRequestRecord,
  LeaveStatus,
  LeaveType,
  LoyaltyAccountRecord,
  PriceListRecord,
  ProductBatchRecord,
  RecurringFrequency,
  RecurringInvoiceRecord,
  RentalContractRecord,
  RentalPeriod,
  RentalStatus,
  StocktakeItem,
  StocktakeRecord,
  WarrantyStatus,
  WarrantyTicketRecord,
} from '../types';

function tsMillis(t?: Timestamp | null): number {
  if (!t || typeof t.toMillis !== 'function') return 0;
  return t.toMillis();
}

function clampStr(val: string, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function clampNum(val: number, min = 0, max = 100000000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function advanceDate(dateKey: string, freq: RecurringFrequency): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? new Date(`${dateKey}T12:00:00Z`) : new Date();
  if (freq === 'daily') d.setUTCDate(d.getUTCDate() + 1);
  else if (freq === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
  else if (freq === 'monthly') d.setUTCMonth(d.getUTCMonth() + 1);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  return formatDateKey(d);
}

const wsCol = (wsId: string, name: string) => collection(db, 'workspaces', wsId, name);
const wsDoc = (wsId: string, name: string, id: string) => doc(db, 'workspaces', wsId, name, id);

export interface ErpPlusContextValue {
  shifts: CashShiftRecord[];
  stocktakes: StocktakeRecord[];
  batches: ProductBatchRecord[];
  priceLists: PriceListRecord[];
  coupons: CouponRecord[];
  loyaltyAccounts: LoyaltyAccountRecord[];
  installments: InstallmentPlanRecord[];
  costCenters: CostCenterRecord[];
  recurringInvoices: RecurringInvoiceRecord[];
  attendance: AttendanceRecord[];
  leaves: LeaveRequestRecord[];
  employeeLoans: EmployeeLoanRecord[];
  warrantyTickets: WarrantyTicketRecord[];
  rentals: RentalContractRecord[];

  openShift: (openingCash: number, notes: string) => Promise<void>;
  closeShift: (shift: CashShiftRecord, expectedCash: number, closingCash: number, notes: string) => Promise<void>;
  deleteShift: (id: string) => Promise<void>;

  commitStocktake: (items: StocktakeItem[], notes: string) => Promise<void>;
  deleteStocktake: (id: string) => Promise<void>;

  saveBatch: (input: {
    productId: string;
    batchNumber: string;
    serialNumber: string;
    expiryDate: string;
    quantity: number;
    status: 'active' | 'expired' | 'sold';
    notes: string;
  }) => Promise<void>;
  updateBatchStatus: (id: string, status: 'active' | 'expired' | 'sold') => Promise<void>;
  deleteBatch: (id: string) => Promise<void>;

  savePriceList: (input: { name: string; discountPercent: number; minQty: number; active: boolean; notes: string }) => Promise<void>;
  deletePriceList: (id: string) => Promise<void>;

  saveCoupon: (input: { code: string; discountType: 'percent' | 'fixed'; value: number; expiryDate: string; active: boolean }) => Promise<void>;
  toggleCoupon: (id: string, active: boolean) => Promise<void>;
  deleteCoupon: (id: string) => Promise<void>;

  adjustLoyaltyPoints: (input: { customerName: string; phone: string; delta: number }, existingId?: string) => Promise<void>;
  deleteLoyaltyAccount: (id: string) => Promise<void>;

  createInstallmentPlan: (input: {
    customerName: string;
    invoiceRef: string;
    totalAmount: number;
    downPayment: number;
    installmentsCount: number;
    firstDueDate: string;
    notes: string;
  }) => Promise<void>;
  collectInstallment: (plan: InstallmentPlanRecord) => Promise<void>;
  deleteInstallmentPlan: (id: string) => Promise<void>;

  saveCostCenter: (input: { code: string; name: string; budgetAmount: number; spentAmount: number; notes: string }) => Promise<void>;
  deleteCostCenter: (id: string) => Promise<void>;

  saveRecurringInvoice: (input: {
    title: string;
    customerName: string;
    amount: number;
    frequency: RecurringFrequency;
    nextRunDate: string;
    notes: string;
  }) => Promise<void>;
  runRecurringInvoiceNow: (rec: RecurringInvoiceRecord) => Promise<void>;
  deleteRecurringInvoice: (id: string) => Promise<void>;

  logAttendance: (input: { employeeId: string; employeeName: string; dateKey: string; status: AttendanceStatus; notes: string }) => Promise<void>;
  deleteAttendance: (id: string) => Promise<void>;

  createLeaveRequest: (input: {
    employeeId: string;
    employeeName: string;
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  }) => Promise<void>;
  updateLeaveStatus: (id: string, status: LeaveStatus) => Promise<void>;
  deleteLeaveRequest: (id: string) => Promise<void>;

  createEmployeeLoan: (input: {
    employeeId: string;
    employeeName: string;
    amount: number;
    monthlyDeduction: number;
    notes: string;
  }) => Promise<void>;
  deductLoanInstallment: (loan: EmployeeLoanRecord) => Promise<void>;
  deleteEmployeeLoan: (id: string) => Promise<void>;

  createWarrantyTicket: (input: {
    customerName: string;
    phone: string;
    productName: string;
    serialNumber: string;
    issue: string;
    warrantyExpiry: string;
    estimatedCost: number;
    notes: string;
  }) => Promise<void>;
  updateWarrantyStatus: (id: string, status: WarrantyStatus) => Promise<void>;
  deleteWarrantyTicket: (id: string) => Promise<void>;

  createRentalContract: (input: {
    customerName: string;
    phone: string;
    assetName: string;
    category: string;
    period: RentalPeriod;
    startDate: string;
    endDate: string;
    rentAmount: number;
    depositAmount: number;
    paidAmount: number;
    notes: string;
  }) => Promise<void>;
  recordRentalPayment: (contract: RentalContractRecord, amount: number) => Promise<void>;
  updateRentalStatus: (id: string, status: RentalStatus) => Promise<void>;
  deleteRentalContract: (id: string) => Promise<void>;
}

const ErpPlusContext = createContext<ErpPlusContextValue | null>(null);

export const ErpPlusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, authReady, isActiveMember, isManager, workspaceId, products, pushToast } = useWarehouse();
  const userName = profile?.displayName || user?.displayName || 'مستخدم';

  const [shifts, setShifts] = useState<CashShiftRecord[]>([]);
  const [stocktakes, setStocktakes] = useState<StocktakeRecord[]>([]);
  const [batches, setBatches] = useState<ProductBatchRecord[]>([]);
  const [priceLists, setPriceLists] = useState<PriceListRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loyaltyAccounts, setLoyaltyAccounts] = useState<LoyaltyAccountRecord[]>([]);
  const [installments, setInstallments] = useState<InstallmentPlanRecord[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenterRecord[]>([]);
  const [recurringInvoices, setRecurringInvoices] = useState<RecurringInvoiceRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequestRecord[]>([]);
  const [employeeLoans, setEmployeeLoans] = useState<EmployeeLoanRecord[]>([]);
  const [warrantyTickets, setWarrantyTickets] = useState<WarrantyTicketRecord[]>([]);
  const [rentals, setRentals] = useState<RentalContractRecord[]>([]);

  useEffect(() => {
    if (!authReady || !user?.uid || !isActiveMember || !workspaceId) {
      setShifts([]);
      setStocktakes([]);
      setBatches([]);
      setPriceLists([]);
      setCoupons([]);
      setLoyaltyAccounts([]);
      setInstallments([]);
      setCostCenters([]);
      setRecurringInvoices([]);
      setAttendance([]);
      setLeaves([]);
      setEmployeeLoans([]);
      setWarrantyTickets([]);
      setRentals([]);
      return;
    }

    const base = `workspaces/${workspaceId}`;
    const unsubs: Array<() => void> = [
      onSnapshot(query(wsCol(workspaceId, 'shifts'), limit(120)), (s) => setShifts(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashShiftRecord, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/shifts`)),
      onSnapshot(query(wsCol(workspaceId, 'stocktakes'), limit(60)), (s) => setStocktakes(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StocktakeRecord, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/stocktakes`)),
      onSnapshot(query(wsCol(workspaceId, 'batches'), limit(250)), (s) => setBatches(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductBatchRecord, 'id'>) })).sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/batches`)),
      onSnapshot(query(wsCol(workspaceId, 'priceLists'), limit(50)), (s) => setPriceLists(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PriceListRecord, 'id'>) }))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/priceLists`)),
      onSnapshot(query(wsCol(workspaceId, 'coupons'), limit(100)), (s) => setCoupons(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CouponRecord, 'id'>) }))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/coupons`)),
      onSnapshot(query(wsCol(workspaceId, 'loyaltyAccounts'), limit(200)), (s) => setLoyaltyAccounts(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LoyaltyAccountRecord, 'id'>) })).sort((a, b) => b.points - a.points)), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/loyaltyAccounts`)),
      onSnapshot(query(wsCol(workspaceId, 'installments'), limit(150)), (s) => setInstallments(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InstallmentPlanRecord, 'id'>) })).sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/installments`)),
      onSnapshot(query(wsCol(workspaceId, 'costCenters'), limit(80)), (s) => setCostCenters(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CostCenterRecord, 'id'>) })).sort((a, b) => a.code.localeCompare(b.code))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/costCenters`)),
      onSnapshot(query(wsCol(workspaceId, 'recurringInvoices'), limit(100)), (s) => setRecurringInvoices(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RecurringInvoiceRecord, 'id'>) })).sort((a, b) => a.nextRunDate.localeCompare(b.nextRunDate))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/recurringInvoices`)),
      onSnapshot(query(wsCol(workspaceId, 'warrantyTickets'), limit(200)), (s) => setWarrantyTickets(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WarrantyTicketRecord, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/warrantyTickets`)),
      onSnapshot(query(wsCol(workspaceId, 'rentals'), limit(200)), (s) => setRentals(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RentalContractRecord, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/rentals`)),
    ];

    if (isManager) {
      unsubs.push(
        onSnapshot(query(wsCol(workspaceId, 'attendance'), limit(300)), (s) => setAttendance(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) })).sort((a, b) => b.dateKey.localeCompare(a.dateKey))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/attendance`)),
        onSnapshot(query(wsCol(workspaceId, 'leaves'), limit(150)), (s) => setLeaves(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaveRequestRecord, 'id'>) })).sort((a, b) => b.startDate.localeCompare(a.startDate))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/leaves`)),
        onSnapshot(query(wsCol(workspaceId, 'employeeLoans'), limit(150)), (s) => setEmployeeLoans(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmployeeLoanRecord, 'id'>) })).sort((a, b) => b.dateKey.localeCompare(a.dateKey))), (e) => handleFirestoreError(e, OperationType.LIST, `${base}/employeeLoans`))
      );
    }

    return () => unsubs.forEach((f) => f());
  }, [authReady, user?.uid, isActiveMember, isManager, workspaceId]);

  // ---------- Shifts (Z-Report) ----------
  const openShift: ErpPlusContextValue['openShift'] = useCallback(async (openingCash, notes) => {
    if (!user || !workspaceId) return;
    const id = makeSafeId('shf');
    const openCash = clampNum(openingCash, 0);
    await setDoc(wsDoc(workspaceId, 'shifts', id), {
      cashierName: clampStr(userName, 120),
      status: 'open',
      openedAtIso: new Date().toISOString(),
      closedAtIso: '',
      openingCash: openCash,
      expectedCash: openCash,
      closingCash: 0,
      variance: 0,
      notes: clampStr(notes, 400),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تم فتح الوردية', 'يمكنك الآن متابعة المبيعات النقدية وتقرير Z-Report.', 'success');
  }, [user, workspaceId, userName, pushToast]);

  const closeShift: ErpPlusContextValue['closeShift'] = useCallback(async (shift, expectedCash, closingCash, notes) => {
    if (!workspaceId) return;
    const closeNum = clampNum(closingCash, 0);
    const expNum = Number(expectedCash.toFixed(2));
    const variance = Number((closeNum - expNum).toFixed(2));
    await updateDoc(wsDoc(workspaceId, 'shifts', shift.id), {
      status: 'closed',
      closedAtIso: new Date().toISOString(),
      expectedCash: expNum,
      closingCash: closeNum,
      variance,
      notes: clampStr(notes || shift.notes, 400),
      updatedAt: serverTimestamp(),
    });
    pushToast('تم إغلاق الوردية (Z-Report)', variance === 0 ? 'الدرج متطابق تماماً.' : `الفرق: ${variance}`, variance === 0 ? 'success' : 'warning');
  }, [workspaceId, pushToast]);

  const deleteShift = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'shifts', id));
  }, [workspaceId]);

  // ---------- Physical Stocktaking ----------
  const commitStocktake: ErpPlusContextValue['commitStocktake'] = useCallback(async (items, notes) => {
    if (!user || !workspaceId || items.length === 0) return;
    const today = formatDateKey();
    const sessionNumber = `STK-${today.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const totalDiffValue = Number(items.reduce((s, i) => s + i.diffValue, 0).toFixed(2));
    const batch = writeBatch(db);
    batch.set(wsDoc(workspaceId, 'stocktakes', makeSafeId('stk')), {
      sessionNumber,
      dateKey: today,
      itemsCount: items.length,
      totalDiffValue,
      items: items.slice(0, 200),
      notes: clampStr(notes, 400),
      ownerId: user.uid,
      createdByName: clampStr(userName, 120),
      createdAt: serverTimestamp(),
    });
    for (const it of items) {
      if (it.diffQty === 0) continue;
      const prod = products.find((p) => p.id === it.productId);
      if (!prod) continue;
      batch.update(wsDoc(workspaceId, 'products', prod.id), {
        quantity: Math.max(0, it.countedQty),
        updatedAt: serverTimestamp(),
      });
      batch.set(wsDoc(workspaceId, 'movements', makeSafeId('mov')), {
        productId: prod.id,
        productName: prod.name,
        barcode: prod.barcode || '',
        type: it.diffQty > 0 ? 'adjustment_in' : 'adjustment_out',
        quantity: Math.abs(it.diffQty),
        previousQty: it.bookQty,
        newQty: Math.max(0, it.countedQty),
        unitCost: prod.buyPrice,
        unitPrice: prod.sellPrice,
        totalValue: Number(Math.abs(it.diffValue).toFixed(2)),
        invoiceId: sessionNumber,
        note: `تسوية جرد فعلي ${sessionNumber}`,
        dateKey: today,
        ownerId: user.uid,
        createdByName: clampStr(userName, 120),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    pushToast('تم اعتماد الجرد', `تمت تسوية المخزون بالجلسة ${sessionNumber}.`, 'success');
  }, [user, workspaceId, products, userName, pushToast]);

  const deleteStocktake = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'stocktakes', id));
  }, [workspaceId]);

  // ---------- Batches / Expiry / Serial ----------
  const saveBatch: ErpPlusContextValue['saveBatch'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const prod = products.find((p) => p.id === input.productId);
    if (!prod) throw new Error('اختر صنفاً صالحاً.');
    await setDoc(wsDoc(workspaceId, 'batches', makeSafeId('btc')), {
      productId: prod.id,
      productName: clampStr(prod.name, 160),
      batchNumber: clampStr(input.batchNumber, 64),
      serialNumber: clampStr(input.serialNumber, 80),
      expiryDate: /^\d{4}-\d{2}-\d{2}$/.test(input.expiryDate) ? input.expiryDate : '',
      quantity: clampNum(input.quantity, 0),
      status: input.status,
      notes: clampStr(input.notes, 400),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تم الحفظ', 'تم تسجيل التشغيلة / السيريال.', 'success');
  }, [user, workspaceId, products, pushToast]);

  const updateBatchStatus = useCallback(async (id: string, status: 'active' | 'expired' | 'sold') => {
    if (!workspaceId) return;
    await updateDoc(wsDoc(workspaceId, 'batches', id), { status, updatedAt: serverTimestamp() });
  }, [workspaceId]);

  const deleteBatch = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'batches', id));
  }, [workspaceId]);

  // ---------- Price Lists / Coupons / Loyalty / Installments ----------
  const savePriceList: ErpPlusContextValue['savePriceList'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    await setDoc(wsDoc(workspaceId, 'priceLists', makeSafeId('prl')), {
      name: clampStr(input.name, 120),
      discountPercent: clampNum(input.discountPercent, 0, 100),
      minQty: clampNum(input.minQty, 0),
      active: input.active,
      notes: clampStr(input.notes, 300),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تمت الإضافة', 'تم حفظ قائمة الأسعار.', 'success');
  }, [user, workspaceId, pushToast]);

  const deletePriceList = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'priceLists', id));
  }, [workspaceId]);

  const saveCoupon: ErpPlusContextValue['saveCoupon'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    await setDoc(wsDoc(workspaceId, 'coupons', makeSafeId('cpn')), {
      code: clampStr(input.code.toUpperCase(), 40),
      discountType: input.discountType,
      value: clampNum(input.value, 0.01),
      expiryDate: /^\d{4}-\d{2}-\d{2}$/.test(input.expiryDate) ? input.expiryDate : formatDateKey(),
      usageCount: 0,
      active: input.active,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تمت الإضافة', 'تم إنشاء كوبون الخصم.', 'success');
  }, [user, workspaceId, pushToast]);

  const toggleCoupon = useCallback(async (id: string, active: boolean) => {
    if (!workspaceId) return;
    await updateDoc(wsDoc(workspaceId, 'coupons', id), { active, updatedAt: serverTimestamp() });
  }, [workspaceId]);

  const deleteCoupon = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'coupons', id));
  }, [workspaceId]);

  const adjustLoyaltyPoints: ErpPlusContextValue['adjustLoyaltyPoints'] = useCallback(async (input, existingId) => {
    if (!user || !workspaceId) return;
    const id = existingId || makeSafeId('lyl');
    const existing = existingId ? loyaltyAccounts.find((l) => l.id === existingId) : null;
    const nextPoints = Math.max(0, Math.min(10000000, Math.round((existing?.points || 0) + input.delta)));
    await setDoc(wsDoc(workspaceId, 'loyaltyAccounts', id), {
      customerName: clampStr(existing?.customerName || input.customerName, 140),
      phone: clampStr(existing?.phone || input.phone, 40),
      points: nextPoints,
      ownerId: existing?.ownerId || user.uid,
      updatedAt: serverTimestamp(),
    });
    pushToast('تم تحديث النقاط', `الرصيد الجديد: ${nextPoints} نقطة.`, 'success');
  }, [user, workspaceId, loyaltyAccounts, pushToast]);

  const deleteLoyaltyAccount = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'loyaltyAccounts', id));
  }, [workspaceId]);

  const createInstallmentPlan: ErpPlusContextValue['createInstallmentPlan'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const total = clampNum(input.totalAmount, 0.01);
    const down = Math.min(total, clampNum(input.downPayment, 0));
    const count = Math.max(1, Math.min(120, Math.round(input.installmentsCount)));
    const remaining = Math.max(0, total - down);
    const perMonth = Number((remaining / count).toFixed(2));
    await setDoc(wsDoc(workspaceId, 'installments', makeSafeId('ins')), {
      customerName: clampStr(input.customerName, 140),
      invoiceRef: clampStr(input.invoiceRef, 64),
      totalAmount: total,
      downPayment: down,
      installmentsCount: count,
      paidCount: 0,
      paidAmount: down,
      installmentAmount: perMonth,
      nextDueDate: /^\d{4}-\d{2}-\d{2}$/.test(input.firstDueDate) ? input.firstDueDate : formatDateKey(),
      status: remaining <= 0 ? 'completed' : 'active',
      notes: clampStr(input.notes, 400),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تم إنشاء خطة التقسيط', `قيمة القسط الشهري: ${perMonth}`, 'success');
  }, [user, workspaceId, pushToast]);

  const collectInstallment = useCallback(async (plan: InstallmentPlanRecord) => {
    if (!workspaceId || plan.status === 'completed') return;
    const nextPaidCount = plan.paidCount + 1;
    const nextPaidAmount = Math.min(plan.totalAmount, Number((plan.paidAmount + plan.installmentAmount).toFixed(2)));
    const completed = nextPaidCount >= plan.installmentsCount || nextPaidAmount >= plan.totalAmount - 0.01;
    await updateDoc(wsDoc(workspaceId, 'installments', plan.id), {
      paidCount: nextPaidCount,
      paidAmount: nextPaidAmount,
      nextDueDate: completed ? plan.nextDueDate : advanceDate(plan.nextDueDate, 'monthly'),
      status: completed ? 'completed' : 'active',
      updatedAt: serverTimestamp(),
    });
    pushToast('تم تحصيل القسط', completed ? `تم سداد خطة ${plan.customerName} بالكامل.` : `المتبقي: ${(plan.totalAmount - nextPaidAmount).toFixed(2)}`, 'success');
  }, [workspaceId, pushToast]);

  const deleteInstallmentPlan = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'installments', id));
  }, [workspaceId]);

  // ---------- Cost Centers & Recurring Invoices ----------
  const saveCostCenter: ErpPlusContextValue['saveCostCenter'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    await setDoc(wsDoc(workspaceId, 'costCenters', makeSafeId('cc')), {
      code: clampStr(input.code, 32),
      name: clampStr(input.name, 120),
      budgetAmount: clampNum(input.budgetAmount, 0),
      spentAmount: clampNum(input.spentAmount, 0),
      active: true,
      notes: clampStr(input.notes, 300),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تم الحفظ', 'تم إضافة مركز التكلفة والموازنة.', 'success');
  }, [user, workspaceId, pushToast]);

  const deleteCostCenter = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'costCenters', id));
  }, [workspaceId]);

  const saveRecurringInvoice: ErpPlusContextValue['saveRecurringInvoice'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    await setDoc(wsDoc(workspaceId, 'recurringInvoices', makeSafeId('rec')), {
      title: clampStr(input.title, 140),
      customerName: clampStr(input.customerName, 140),
      amount: clampNum(input.amount, 0.01),
      frequency: input.frequency,
      nextRunDate: /^\d{4}-\d{2}-\d{2}$/.test(input.nextRunDate) ? input.nextRunDate : formatDateKey(),
      lastRunDate: '',
      active: true,
      notes: clampStr(input.notes, 300),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تمت الجدولة', 'تم إنشاء الفاتورة الدورية.', 'success');
  }, [user, workspaceId, pushToast]);

  const runRecurringInvoiceNow = useCallback(async (rec: RecurringInvoiceRecord) => {
    if (!user || !workspaceId) return;
    const today = formatDateKey();
    const invNum = `SUB-${today.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const batch = writeBatch(db);
    batch.set(wsDoc(workspaceId, 'invoices', makeSafeId('inv')), {
      invoiceNumber: invNum,
      type: 'sale',
      customerName: clampStr(rec.customerName, 160),
      encryptedContact: '',
      items: [{
        productId: 'service_sub',
        name: clampStr(rec.title, 160),
        barcode: '',
        quantity: 1,
        unitPrice: rec.amount,
        buyPrice: 0,
        lineTotal: rec.amount,
      }],
      subtotal: rec.amount,
      discount: 0,
      tax: 0,
      total: rec.amount,
      profit: rec.amount,
      paymentMethod: 'credit',
      status: 'completed',
      notes: clampStr(`فاتورة دورية: ${rec.title}`, 500),
      dateKey: today,
      ownerId: user.uid,
      createdByName: clampStr(userName, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(wsDoc(workspaceId, 'recurringInvoices', rec.id), {
      lastRunDate: today,
      nextRunDate: advanceDate(rec.nextRunDate, rec.frequency),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    pushToast('تم إصدار الفاتورة', `صدرت الفاتورة الدورية ${invNum} وتم تحديث الموعد القادم.`, 'success');
  }, [user, workspaceId, userName, pushToast]);

  const deleteRecurringInvoice = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'recurringInvoices', id));
  }, [workspaceId]);

  // ---------- HR Attendance / Leaves / Loans ----------
  const logAttendance: ErpPlusContextValue['logAttendance'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    await setDoc(wsDoc(workspaceId, 'attendance', makeSafeId('att')), {
      employeeId: input.employeeId,
      employeeName: clampStr(input.employeeName, 140),
      dateKey: /^\d{4}-\d{2}-\d{2}$/.test(input.dateKey) ? input.dateKey : formatDateKey(),
      status: input.status,
      notes: clampStr(input.notes, 300),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
    });
    pushToast('تم التسجيل', `تم تسجيل حضور ${input.employeeName}.`, 'success');
  }, [user, workspaceId, pushToast]);

  const deleteAttendance = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'attendance', id));
  }, [workspaceId]);

  const createLeaveRequest: ErpPlusContextValue['createLeaveRequest'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const s = new Date(`${input.startDate}T00:00:00Z`).getTime();
    const e = new Date(`${input.endDate}T00:00:00Z`).getTime();
    const days = Math.max(1, Math.min(365, Math.round((e - s) / 86400000) + 1));
    await setDoc(wsDoc(workspaceId, 'leaves', makeSafeId('lv')), {
      employeeId: input.employeeId,
      employeeName: clampStr(input.employeeName, 140),
      leaveType: input.leaveType,
      startDate: input.startDate,
      endDate: input.endDate,
      daysCount: days,
      status: 'pending',
      reason: clampStr(input.reason, 400),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تم إرسال الطلب', `طلب إجازة (${days} أيام) قيد المراجعة.`, 'success');
  }, [user, workspaceId, pushToast]);

  const updateLeaveStatus = useCallback(async (id: string, status: LeaveStatus) => {
    if (!workspaceId) return;
    await updateDoc(wsDoc(workspaceId, 'leaves', id), { status, updatedAt: serverTimestamp() });
  }, [workspaceId]);

  const deleteLeaveRequest = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'leaves', id));
  }, [workspaceId]);

  const createEmployeeLoan: ErpPlusContextValue['createEmployeeLoan'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const amount = clampNum(input.amount, 0.01);
    await setDoc(wsDoc(workspaceId, 'employeeLoans', makeSafeId('ln')), {
      employeeId: input.employeeId,
      employeeName: clampStr(input.employeeName, 140),
      amount,
      remainingAmount: amount,
      monthlyDeduction: Math.min(amount, clampNum(input.monthlyDeduction, 0)),
      dateKey: formatDateKey(),
      status: 'active',
      notes: clampStr(input.notes, 300),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تم تسجيل السلفة', `سلفة بقيمة ${amount} لـ ${input.employeeName}.`, 'success');
  }, [user, workspaceId, pushToast]);

  const deductLoanInstallment = useCallback(async (loan: EmployeeLoanRecord) => {
    if (!workspaceId || loan.status === 'repaid') return;
    const deduct = loan.monthlyDeduction > 0 ? Math.min(loan.remainingAmount, loan.monthlyDeduction) : loan.remainingAmount;
    const nextRem = Math.max(0, Number((loan.remainingAmount - deduct).toFixed(2)));
    await updateDoc(wsDoc(workspaceId, 'employeeLoans', loan.id), {
      remainingAmount: nextRem,
      status: nextRem <= 0 ? 'repaid' : 'active',
      updatedAt: serverTimestamp(),
    });
    pushToast('تم خصم القسط', nextRem <= 0 ? 'تم سداد السلفة بالكامل.' : `المتبقي: ${nextRem}`, 'success');
  }, [workspaceId, pushToast]);

  const deleteEmployeeLoan = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'employeeLoans', id));
  }, [workspaceId]);

  // ---------- Warranty & After-Sales ----------
  const createWarrantyTicket: ErpPlusContextValue['createWarrantyTicket'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const today = formatDateKey();
    const ticketNumber = `SRV-${today.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    await setDoc(wsDoc(workspaceId, 'warrantyTickets', makeSafeId('wrt')), {
      ticketNumber,
      customerName: clampStr(input.customerName, 140),
      phone: clampStr(input.phone, 40),
      productName: clampStr(input.productName, 160),
      serialNumber: clampStr(input.serialNumber, 80),
      issue: clampStr(input.issue, 500),
      warrantyExpiry: /^\d{4}-\d{2}-\d{2}$/.test(input.warrantyExpiry) ? input.warrantyExpiry : '',
      estimatedCost: clampNum(input.estimatedCost, 0),
      status: 'received',
      dateKey: today,
      notes: clampStr(input.notes, 400),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تم فتح تذكرة الصيانة', `رقم التذكرة: ${ticketNumber}`, 'success');
  }, [user, workspaceId, pushToast]);

  const updateWarrantyStatus = useCallback(async (id: string, status: WarrantyStatus) => {
    if (!workspaceId) return;
    await updateDoc(wsDoc(workspaceId, 'warrantyTickets', id), { status, updatedAt: serverTimestamp() });
  }, [workspaceId]);

  const deleteWarrantyTicket = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'warrantyTickets', id));
  }, [workspaceId]);

  // ---------- Rentals & Leases ----------
  const createRentalContract: ErpPlusContextValue['createRentalContract'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const today = formatDateKey();
    const contractNumber = `RNT-${today.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(input.startDate) ? input.startDate : today;
    const endDate = /^\d{4}-\d{2}-\d{2}$/.test(input.endDate) ? input.endDate : advanceDate(startDate, input.period);
    await setDoc(wsDoc(workspaceId, 'rentals', makeSafeId('rnt')), {
      contractNumber,
      customerName: clampStr(input.customerName, 140),
      phone: clampStr(input.phone, 40),
      assetName: clampStr(input.assetName, 160),
      category: clampStr(input.category || 'أخرى', 60),
      period: input.period,
      startDate,
      endDate,
      rentAmount: clampNum(input.rentAmount, 0),
      depositAmount: clampNum(input.depositAmount, 0),
      paidAmount: clampNum(input.paidAmount, 0),
      status: endDate < today ? 'overdue' : 'active',
      notes: clampStr(input.notes, 500),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pushToast('تم إنشاء عقد الإيجار', `رقم العقد: ${contractNumber}`, 'success');
  }, [user, workspaceId, pushToast]);

  const recordRentalPayment = useCallback(async (contract: RentalContractRecord, amount: number) => {
    if (!workspaceId) return;
    const add = clampNum(amount, 0.01);
    const nextPaid = clampNum(Number((Number(contract.paidAmount || 0) + add).toFixed(2)), 0, 100000000);
    await updateDoc(wsDoc(workspaceId, 'rentals', contract.id), {
      paidAmount: nextPaid,
      updatedAt: serverTimestamp(),
    });
    pushToast('تم تسجيل الدفعة', `إجمالي المدفوع الآن: ${nextPaid}`, 'success');
  }, [workspaceId, pushToast]);

  const updateRentalStatus = useCallback(async (id: string, status: RentalStatus) => {
    if (!workspaceId) return;
    await updateDoc(wsDoc(workspaceId, 'rentals', id), { status, updatedAt: serverTimestamp() });
  }, [workspaceId]);

  const deleteRentalContract = useCallback(async (id: string) => {
    if (!workspaceId) return;
    await deleteDoc(wsDoc(workspaceId, 'rentals', id));
  }, [workspaceId]);

  return (
    <ErpPlusContext.Provider
      value={{
        shifts,
        stocktakes,
        batches,
        priceLists,
        coupons,
        loyaltyAccounts,
        installments,
        costCenters,
        recurringInvoices,
        attendance,
        leaves,
        employeeLoans,
        warrantyTickets,
        rentals,
        openShift,
        closeShift,
        deleteShift,
        commitStocktake,
        deleteStocktake,
        saveBatch,
        updateBatchStatus,
        deleteBatch,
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
        saveCostCenter,
        deleteCostCenter,
        saveRecurringInvoice,
        runRecurringInvoiceNow,
        deleteRecurringInvoice,
        logAttendance,
        deleteAttendance,
        createLeaveRequest,
        updateLeaveStatus,
        deleteLeaveRequest,
        createEmployeeLoan,
        deductLoanInstallment,
        deleteEmployeeLoan,
        createWarrantyTicket,
        updateWarrantyStatus,
        deleteWarrantyTicket,
        createRentalContract,
        recordRentalPayment,
        updateRentalStatus,
        deleteRentalContract,
      }}
    >
      {children}
    </ErpPlusContext.Provider>
  );
};

export function useErpPlus() {
  const ctx = useContext(ErpPlusContext);
  if (!ctx) throw new Error('useErpPlus must be used within ErpPlusProvider');
  return ctx;
}
