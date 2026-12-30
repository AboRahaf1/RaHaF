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
  AccountType,
  AccountingAccount,
  BankAccountRecord,
  BankTransactionRecord,
  BomComponent,
  BomRecord,
  BranchRecord,
  ContactKind,
  ContactPaymentType,
  EInvoiceRecord,
  EInvoiceStandard,
  EInvoiceStatus,
  EmployeeRecord,
  EmployeeStatus,
  ErpContact,
  ExpenseCategory,
  ExpenseRecord,
  FixedAssetCategory,
  FixedAssetRecord,
  FixedAssetStatus,
  FxRateRecord,
  Invoice,
  JournalEntry,
  JournalLine,
  LedgerPayment,
  PaymentMethod,
  PayrollRecord,
  ProductionOrderRecord,
  ProjectRecord,
  ProjectStatus,
  ProjectTaskPriority,
  ProjectTaskRecord,
  ProjectTaskStatus,
  QuotationItem,
  QuotationKind,
  QuotationRecord,
  QuotationStatus,
  ReturnKind,
  ReturnRecord,
  StockTransferRecord,
} from '../types';
import {
  CURRENCY_NAMES_AR,
  buildZatcaTlvBase64,
  makeUuid,
  mapCurrencyToIso,
  sha256Hex,
} from '../lib/einvoice';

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

const wsCol = (wsId: string, name: string) => collection(db, 'workspaces', wsId, name);
const wsDoc = (wsId: string, name: string, id: string) => doc(db, 'workspaces', wsId, name, id);

export interface ErpContextValue {
  contacts: ErpContact[];
  ledgerPayments: LedgerPayment[];
  expenses: ExpenseRecord[];
  accounts: AccountingAccount[];
  journalEntries: JournalEntry[];
  employees: EmployeeRecord[];
  payrollRuns: PayrollRecord[];
  branches: BranchRecord[];
  stockTransfers: StockTransferRecord[];
  boms: BomRecord[];
  productionOrders: ProductionOrderRecord[];
  eInvoices: EInvoiceRecord[];
  bankAccounts: BankAccountRecord[];
  bankTransactions: BankTransactionRecord[];
  fxRates: FxRateRecord[];
  quotations: QuotationRecord[];
  returnsList: ReturnRecord[];
  fixedAssets: FixedAssetRecord[];
  projects: ProjectRecord[];
  projectTasks: ProjectTaskRecord[];

  saveContact: (input: {
    name: string;
    kind: ContactKind;
    phone: string;
    email: string;
    address: string;
    taxNumber: string;
    creditLimit: number;
    balance: number;
    notes: string;
  }, existingId?: string) => Promise<void>;
  deleteContact: (id: string) => Promise<void>;
  recordLedgerPayment: (input: {
    contact: ErpContact;
    type: ContactPaymentType;
    amount: number;
    paymentMethod: PaymentMethod;
    reference: string;
    dateKey: string;
    notes: string;
  }) => Promise<void>;

  saveExpense: (input: {
    title: string;
    category: ExpenseCategory;
    amount: number;
    paymentMethod: PaymentMethod;
    branchId: string;
    reference: string;
    dateKey: string;
    notes: string;
  }, existingId?: string) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;

  saveAccount: (input: {
    code: string;
    name: string;
    type: AccountType;
    openingBalance: number;
    active: boolean;
  }, existingId?: string) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  seedStandardAccounts: () => Promise<void>;
  createJournalEntry: (input: {
    description: string;
    dateKey: string;
    source?: 'manual' | 'expense' | 'payroll' | 'payment';
    lines: JournalLine[];
  }) => Promise<void>;
  deleteJournalEntry: (id: string) => Promise<void>;

  saveEmployee: (input: {
    fullName: string;
    jobTitle: string;
    department: string;
    phone: string;
    branchId: string;
    hireDate: string;
    baseSalary: number;
    status: EmployeeStatus;
    notes: string;
  }, existingId?: string) => Promise<void>;
  deleteEmployee: (id: string) => Promise<void>;
  createPayroll: (input: {
    employee: EmployeeRecord;
    monthKey: string;
    allowances: number;
    deductions: number;
    notes: string;
  }) => Promise<void>;
  markPayrollPaid: (payroll: PayrollRecord) => Promise<void>;
  deletePayroll: (id: string) => Promise<void>;

  saveBranch: (input: {
    name: string;
    code: string;
    address: string;
    phone: string;
    managerName: string;
    active: boolean;
  }, existingId?: string) => Promise<void>;
  deleteBranch: (id: string) => Promise<void>;
  createStockTransfer: (input: {
    fromBranchId: string;
    toBranchId: string;
    productId: string;
    quantity: number;
    notes: string;
  }) => Promise<void>;
  updateTransferStatus: (id: string, status: 'completed' | 'cancelled') => Promise<void>;

  saveBom: (input: {
    name: string;
    finishedProductId: string;
    outputQuantity: number;
    laborCost: number;
    components: BomComponent[];
    notes: string;
  }, existingId?: string) => Promise<void>;
  deleteBom: (id: string) => Promise<void>;
  createProductionOrder: (input: {
    bom: BomRecord;
    plannedQuantity: number;
    notes: string;
  }) => Promise<void>;
  completeProductionOrder: (order: ProductionOrderRecord) => Promise<void>;
  cancelProductionOrder: (id: string) => Promise<void>;

  createEInvoice: (input: {
    invoice: Invoice;
    standard: EInvoiceStandard;
    sellerName: string;
    sellerTaxNumber: string;
    buyerName: string;
    buyerTaxNumber: string;
    currency: string;
    notes: string;
  }) => Promise<EInvoiceRecord | null>;
  updateEInvoiceStatus: (id: string, status: EInvoiceStatus) => Promise<void>;
  deleteEInvoice: (id: string) => Promise<void>;

  saveBankAccount: (input: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    iban: string;
    currency: string;
    openingBalance: number;
    active: boolean;
  }, existingId?: string) => Promise<void>;
  deleteBankAccount: (id: string) => Promise<void>;
  addBankTransactionsBatch: (
    bankAccountId: string,
    rows: Array<{ dateKey: string; description: string; amount: number; reference: string }>
  ) => Promise<number>;
  toggleBankTransactionMatch: (id: string, matched: boolean, matchedRef: string) => Promise<void>;
  deleteBankTransaction: (id: string) => Promise<void>;
  autoMatchBankTransactions: (bankAccountId: string) => Promise<number>;

  upsertFxRate: (input: {
    code: string;
    nameAr: string;
    rateToBase: number;
    source: 'live' | 'manual';
  }) => Promise<void>;
  deleteFxRate: (code: string) => Promise<void>;
  refreshLiveFxRates: (baseIso: string) => Promise<{ updated: number; timeLastUpdateUtc: string }>;

  createQuotation: (input: {
    kind: QuotationKind;
    partyName: string;
    validUntil: string;
    items: QuotationItem[];
    discount: number;
    taxRate: number;
    notes: string;
  }) => Promise<void>;
  updateQuotationStatus: (id: string, status: Exclude<QuotationStatus, 'converted'>) => Promise<void>;
  convertQuotationToInvoice: (quote: QuotationRecord) => Promise<void>;
  deleteQuotation: (id: string) => Promise<void>;

  createReturn: (input: {
    kind: ReturnKind;
    originalInvoiceId: string;
    originalInvoiceNumber: string;
    partyName: string;
    productId: string;
    quantity: number;
    unitPrice: number;
    reason: string;
  }) => Promise<void>;
  deleteReturn: (id: string) => Promise<void>;

  saveFixedAsset: (input: {
    assetCode: string;
    name: string;
    category: FixedAssetCategory;
    branchId: string;
    purchaseDate: string;
    cost: number;
    salvageValue: number;
    usefulLifeYears: number;
    accumulatedDepreciation: number;
    status: FixedAssetStatus;
    notes: string;
  }, existingId?: string) => Promise<void>;
  postAssetDepreciation: (asset: FixedAssetRecord, amount: number) => Promise<void>;
  deleteFixedAsset: (id: string) => Promise<void>;

  saveProject: (input: {
    name: string;
    clientName: string;
    budget: number;
    actualCost: number;
    startDate: string;
    endDate: string;
    status: ProjectStatus;
    managerName: string;
    notes: string;
  }, existingId?: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  saveProjectTask: (input: {
    projectId: string;
    title: string;
    assigneeName: string;
    priority: ProjectTaskPriority;
    status: ProjectTaskStatus;
    dueDate: string;
  }) => Promise<void>;
  updateTaskStatus: (id: string, status: ProjectTaskStatus) => Promise<void>;
  deleteProjectTask: (id: string) => Promise<void>;
}

const ErpContext = createContext<ErpContextValue | null>(null);

export const ErpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, authReady, isActiveMember, isManager, workspaceId, products, invoices, pushToast } = useWarehouse();

  const [contacts, setContacts] = useState<ErpContact[]>([]);
  const [ledgerPayments, setLedgerPayments] = useState<LedgerPayment[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [accounts, setAccounts] = useState<AccountingAccount[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [payrollRuns, setPayrollRuns] = useState<PayrollRecord[]>([]);
  const [branches, setBranches] = useState<BranchRecord[]>([]);
  const [stockTransfers, setStockTransfers] = useState<StockTransferRecord[]>([]);
  const [boms, setBoms] = useState<BomRecord[]>([]);
  const [productionOrders, setProductionOrders] = useState<ProductionOrderRecord[]>([]);
  const [eInvoices, setEInvoices] = useState<EInvoiceRecord[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccountRecord[]>([]);
  const [bankTransactions, setBankTransactions] = useState<BankTransactionRecord[]>([]);
  const [fxRates, setFxRates] = useState<FxRateRecord[]>([]);
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnRecord[]>([]);
  const [fixedAssets, setFixedAssets] = useState<FixedAssetRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [projectTasks, setProjectTasks] = useState<ProjectTaskRecord[]>([]);

  useEffect(() => {
    if (!authReady || !user?.uid || !isActiveMember || !workspaceId) {
      setContacts([]);
      setLedgerPayments([]);
      setExpenses([]);
      setAccounts([]);
      setJournalEntries([]);
      setEmployees([]);
      setPayrollRuns([]);
      setBranches([]);
      setStockTransfers([]);
      setBoms([]);
      setProductionOrders([]);
      setEInvoices([]);
      setBankAccounts([]);
      setBankTransactions([]);
      setFxRates([]);
      setQuotations([]);
      setReturnsList([]);
      setFixedAssets([]);
      setProjects([]);
      setProjectTasks([]);
      return;
    }

    const base = `workspaces/${workspaceId}`;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(wsCol(workspaceId, 'contacts'), limit(200)),
        (snap) => setContacts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ErpContact, 'id'>) })).sort((a, b) => a.name.localeCompare(b.name, 'ar'))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/contacts`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'ledgerPayments'), limit(150)),
        (snap) => setLedgerPayments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerPayment, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/ledgerPayments`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'expenses'), limit(200)),
        (snap) => setExpenses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRecord, 'id'>) })).sort((a, b) => b.dateKey.localeCompare(a.dateKey))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/expenses`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'accounts'), limit(120)),
        (snap) => setAccounts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AccountingAccount, 'id'>) })).sort((a, b) => a.code.localeCompare(b.code))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/accounts`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'journalEntries'), limit(150)),
        (snap) => setJournalEntries(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JournalEntry, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/journalEntries`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'branches'), limit(50)),
        (snap) => setBranches(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BranchRecord, 'id'>) })).sort((a, b) => a.code.localeCompare(b.code))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/branches`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'stockTransfers'), limit(120)),
        (snap) => setStockTransfers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockTransferRecord, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/stockTransfers`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'boms'), limit(100)),
        (snap) => setBoms(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BomRecord, 'id'>) })).sort((a, b) => a.name.localeCompare(b.name, 'ar'))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/boms`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'productionOrders'), limit(120)),
        (snap) => setProductionOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductionOrderRecord, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/productionOrders`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'eInvoices'), limit(150)),
        (snap) => setEInvoices(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EInvoiceRecord, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/eInvoices`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'bankAccounts'), limit(40)),
        (snap) => setBankAccounts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BankAccountRecord, 'id'>) })).sort((a, b) => a.bankName.localeCompare(b.bankName, 'ar'))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/bankAccounts`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'bankTransactions'), limit(250)),
        (snap) => setBankTransactions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BankTransactionRecord, 'id'>) })).sort((a, b) => b.dateKey.localeCompare(a.dateKey))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/bankTransactions`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'fxRates'), limit(40)),
        (snap) => setFxRates(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FxRateRecord, 'id'>) })).sort((a, b) => a.code.localeCompare(b.code))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/fxRates`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'quotations'), limit(150)),
        (snap) => setQuotations(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuotationRecord, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/quotations`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'returns'), limit(150)),
        (snap) => setReturnsList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReturnRecord, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/returns`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'fixedAssets'), limit(120)),
        (snap) => setFixedAssets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FixedAssetRecord, 'id'>) })).sort((a, b) => a.assetCode.localeCompare(b.assetCode))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/fixedAssets`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'projects'), limit(100)),
        (snap) => setProjects(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectRecord, 'id'>) })).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/projects`)
      ),
      onSnapshot(
        query(wsCol(workspaceId, 'projectTasks'), limit(250)),
        (snap) => setProjectTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectTaskRecord, 'id'>) })).sort((a, b) => a.dueDate.localeCompare(b.dueDate))),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/projectTasks`)
      )
    );

    if (isManager) {
      unsubs.push(
        onSnapshot(
          query(wsCol(workspaceId, 'employees'), limit(150)),
          (snap) => setEmployees(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmployeeRecord, 'id'>) })).sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'))),
          (err) => handleFirestoreError(err, OperationType.LIST, `${base}/employees`)
        ),
        onSnapshot(
          query(wsCol(workspaceId, 'payrollRuns'), limit(150)),
          (snap) => setPayrollRuns(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PayrollRecord, 'id'>) })).sort((a, b) => b.monthKey.localeCompare(a.monthKey))),
          (err) => handleFirestoreError(err, OperationType.LIST, `${base}/payrollRuns`)
        )
      );
    }

    return () => unsubs.forEach((fn) => fn());
  }, [authReady, user?.uid, isActiveMember, isManager, workspaceId]);

  const userName = profile?.displayName || user?.displayName || 'مستخدم';

  // ---------- CRM Contacts & Ledger ----------
  const saveContact: ErpContextValue['saveContact'] = useCallback(async (input, existingId) => {
    if (!user || !workspaceId) return;
    const id = existingId || makeSafeId('cnt');
    const payload = {
      name: clampStr(input.name, 160),
      kind: input.kind,
      phone: clampStr(input.phone, 40),
      email: clampStr(input.email, 180),
      address: clampStr(input.address, 240),
      taxNumber: clampStr(input.taxNumber, 64),
      creditLimit: clampNum(input.creditLimit, 0),
      balance: clampNum(input.balance, -100000000, 100000000),
      notes: clampStr(input.notes, 1000),
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingId) {
        await updateDoc(wsDoc(workspaceId, 'contacts', id), payload);
        pushToast('تم التحديث', 'تم تحديث بيانات جهة التعامل.', 'success');
      } else {
        await setDoc(wsDoc(workspaceId, 'contacts', id), {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
        pushToast('تمت الإضافة', 'تم إضافة جهة التعامل بنجاح.', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/contacts/${id}`);
    }
  }, [user, workspaceId, pushToast]);

  const deleteContact = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'contacts', id));
      pushToast('تم الحذف', 'تم حذف جهة التعامل.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/contacts/${id}`);
    }
  }, [workspaceId, pushToast]);

  const recordLedgerPayment: ErpContextValue['recordLedgerPayment'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const amt = clampNum(input.amount, 0.01);
    const payId = makeSafeId('lpay');
    const nextBalance = input.type === 'receipt'
      ? Number((input.contact.balance - amt).toFixed(2))
      : Number((input.contact.balance + amt).toFixed(2));
    const batch = writeBatch(db);
    batch.set(wsDoc(workspaceId, 'ledgerPayments', payId), {
      contactId: input.contact.id,
      contactName: clampStr(input.contact.name, 160),
      type: input.type,
      amount: amt,
      paymentMethod: input.paymentMethod,
      reference: clampStr(input.reference, 80),
      dateKey: input.dateKey || formatDateKey(),
      notes: clampStr(input.notes, 500),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(wsDoc(workspaceId, 'contacts', input.contact.id), {
      balance: Math.max(-100000000, Math.min(100000000, nextBalance)),
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      pushToast(
        input.type === 'receipt' ? 'تم تسجيل سند قبض' : 'تم تسجيل سند صرف',
        `تم تحديث رصيد ${input.contact.name}.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/ledgerPayments/${payId}`);
    }
  }, [user, workspaceId, pushToast]);

  // ---------- Expenses ----------
  const saveExpense: ErpContextValue['saveExpense'] = useCallback(async (input, existingId) => {
    if (!user || !workspaceId) return;
    const id = existingId || makeSafeId('exp');
    const payload = {
      title: clampStr(input.title, 160),
      category: input.category,
      amount: clampNum(input.amount, 0.01),
      paymentMethod: input.paymentMethod,
      branchId: clampStr(input.branchId, 128),
      reference: clampStr(input.reference, 80),
      dateKey: input.dateKey || formatDateKey(),
      notes: clampStr(input.notes, 500),
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingId) {
        await updateDoc(wsDoc(workspaceId, 'expenses', id), payload);
        pushToast('تم التحديث', 'تم تعديل المصروف.', 'success');
      } else {
        await setDoc(wsDoc(workspaceId, 'expenses', id), {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
        pushToast('تم التسجيل', 'تم إضافة المصروف بنجاح.', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/expenses/${id}`);
    }
  }, [user, workspaceId, pushToast]);

  const deleteExpense = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'expenses', id));
      pushToast('تم الحذف', 'تم حذف المصروف.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/expenses/${id}`);
    }
  }, [workspaceId, pushToast]);

  // ---------- Accounting ----------
  const saveAccount: ErpContextValue['saveAccount'] = useCallback(async (input, existingId) => {
    if (!user || !workspaceId) return;
    const id = existingId || makeSafeId('acc');
    const payload = {
      code: clampStr(input.code, 24),
      name: clampStr(input.name, 140),
      type: input.type,
      openingBalance: clampNum(input.openingBalance, -100000000, 100000000),
      active: input.active,
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingId) {
        await updateDoc(wsDoc(workspaceId, 'accounts', id), payload);
        pushToast('تم التحديث', 'تم تعديل الحساب.', 'success');
      } else {
        await setDoc(wsDoc(workspaceId, 'accounts', id), {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
        pushToast('تمت الإضافة', 'تم إضافة الحساب إلى الشجرة.', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/accounts/${id}`);
    }
  }, [user, workspaceId, pushToast]);

  const deleteAccount = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'accounts', id));
      pushToast('تم الحذف', 'تم حذف الحساب.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/accounts/${id}`);
    }
  }, [workspaceId, pushToast]);

  const seedStandardAccounts = useCallback(async () => {
    if (!user || !workspaceId) return;
    const defaults: Array<{ id: string; code: string; name: string; type: AccountType }> = [
      { id: 'acc_1010', code: '1010', name: 'الخزينة والنقدية', type: 'asset' },
      { id: 'acc_1020', code: '1020', name: 'البنك والحسابات الجارية', type: 'asset' },
      { id: 'acc_1100', code: '1100', name: 'العملاء (المدينون)', type: 'asset' },
      { id: 'acc_1200', code: '1200', name: 'المخزون السلعي', type: 'asset' },
      { id: 'acc_2010', code: '2010', name: 'الموردون (الدائنون)', type: 'liability' },
      { id: 'acc_3010', code: '3010', name: 'رأس المال', type: 'equity' },
      { id: 'acc_4010', code: '4010', name: 'إيرادات المبيعات', type: 'revenue' },
      { id: 'acc_5010', code: '5010', name: 'تكلفة البضاعة المباعة', type: 'expense' },
      { id: 'acc_5020', code: '5020', name: 'مصروفات تشغيلية ورواتب', type: 'expense' },
    ];
    const batch = writeBatch(db);
    defaults.forEach((a) => {
      batch.set(wsDoc(workspaceId, 'accounts', a.id), {
        code: a.code,
        name: a.name,
        type: a.type,
        openingBalance: 0,
        active: true,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
      pushToast('تم تحميل الشجرة', 'تم إنشاء 9 حسابات قياسية جاهزة للقيود اليومية.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/accounts`);
    }
  }, [user, workspaceId, pushToast]);

  const createJournalEntry: ErpContextValue['createJournalEntry'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const validLines = input.lines.filter((l) => l.accountId && (l.debit > 0 || l.credit > 0));
    if (validLines.length < 2) throw new Error('يجب أن يحتوي القيد على طرفين على الأقل.');
    const totalDebit = Number(validLines.reduce((s, l) => s + Number(l.debit || 0), 0).toFixed(2));
    const totalCredit = Number(validLines.reduce((s, l) => s + Number(l.credit || 0), 0).toFixed(2));
    if (totalDebit <= 0 || totalDebit !== totalCredit) {
      throw new Error('القيد غير متوازن: يجب أن يساوي مجموع المدين مجموع الدائن.');
    }
    const id = makeSafeId('jrn');
    const entryNumber = `JV-${formatDateKey().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    try {
      await setDoc(wsDoc(workspaceId, 'journalEntries', id), {
        entryNumber,
        description: clampStr(input.description, 300),
        dateKey: input.dateKey || formatDateKey(),
        source: input.source || 'manual',
        lines: validLines,
        totalDebit,
        totalCredit,
        ownerId: user.uid,
        createdByName: clampStr(userName, 120),
        createdAt: serverTimestamp(),
      });
      pushToast('تم ترحيل القيد', `تم تسجيل القيد اليومي ${entryNumber}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/journalEntries/${id}`);
      throw err;
    }
  }, [user, workspaceId, userName, pushToast]);

  const deleteJournalEntry = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'journalEntries', id));
      pushToast('تم الحذف', 'تم حذف القيد اليومي.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/journalEntries/${id}`);
    }
  }, [workspaceId, pushToast]);

  // ---------- HR & Payroll ----------
  const saveEmployee: ErpContextValue['saveEmployee'] = useCallback(async (input, existingId) => {
    if (!user || !workspaceId) return;
    const id = existingId || makeSafeId('emp');
    const payload = {
      fullName: clampStr(input.fullName, 140),
      jobTitle: clampStr(input.jobTitle, 100),
      department: clampStr(input.department, 100),
      phone: clampStr(input.phone, 40),
      branchId: clampStr(input.branchId, 128),
      hireDate: input.hireDate || formatDateKey(),
      baseSalary: clampNum(input.baseSalary, 0),
      status: input.status,
      notes: clampStr(input.notes, 500),
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingId) {
        await updateDoc(wsDoc(workspaceId, 'employees', id), payload);
        pushToast('تم التحديث', 'تم تحديث ملف الموظف.', 'success');
      } else {
        await setDoc(wsDoc(workspaceId, 'employees', id), {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
        pushToast('تمت الإضافة', 'تم تسجيل الموظف الجديد.', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/employees/${id}`);
    }
  }, [user, workspaceId, pushToast]);

  const deleteEmployee = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'employees', id));
      pushToast('تم الحذف', 'تم حذف ملف الموظف.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/employees/${id}`);
    }
  }, [workspaceId, pushToast]);

  const createPayroll: ErpContextValue['createPayroll'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const allowances = clampNum(input.allowances, 0);
    const deductions = clampNum(input.deductions, 0);
    const baseSalary = clampNum(input.employee.baseSalary, 0);
    const netPay = Math.max(0, Number((baseSalary + allowances - deductions).toFixed(2)));
    const id = makeSafeId('pay');
    try {
      await setDoc(wsDoc(workspaceId, 'payrollRuns', id), {
        employeeId: input.employee.id,
        employeeName: clampStr(input.employee.fullName, 140),
        monthKey: input.monthKey,
        baseSalary,
        allowances,
        deductions,
        netPay,
        status: 'draft',
        notes: clampStr(input.notes, 400),
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      pushToast('تم إعداد الراتب', `تم إنشاء مسيّر راتب ${input.employee.fullName}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/payrollRuns/${id}`);
    }
  }, [user, workspaceId, pushToast]);

  const markPayrollPaid = useCallback(async (payroll: PayrollRecord) => {
    if (!user || !workspaceId || payroll.status === 'paid') return;
    const batch = writeBatch(db);
    batch.update(wsDoc(workspaceId, 'payrollRuns', payroll.id), {
      status: 'paid',
      updatedAt: serverTimestamp(),
    });
    if (payroll.netPay > 0) {
      batch.set(wsDoc(workspaceId, 'expenses', makeSafeId('exp')), {
        title: `راتب ${payroll.employeeName} (${payroll.monthKey})`,
        category: 'salaries',
        amount: payroll.netPay,
        paymentMethod: 'cash',
        branchId: '',
        reference: payroll.id,
        dateKey: formatDateKey(),
        notes: 'صرف راتب من وحدة الموارد البشرية',
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      pushToast('تم الصرف', 'تم صرف الراتب وإدراجه تلقائياً ضمن المصروفات.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/payrollRuns/${payroll.id}`);
    }
  }, [user, workspaceId, pushToast]);

  const deletePayroll = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'payrollRuns', id));
      pushToast('تم الحذف', 'تم حذف قسيمة الراتب.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/payrollRuns/${id}`);
    }
  }, [workspaceId, pushToast]);

  // ---------- Branches & Transfers ----------
  const saveBranch: ErpContextValue['saveBranch'] = useCallback(async (input, existingId) => {
    if (!user || !workspaceId) return;
    const id = existingId || makeSafeId('brn');
    const payload = {
      name: clampStr(input.name, 140),
      code: clampStr(input.code, 32),
      address: clampStr(input.address, 240),
      phone: clampStr(input.phone, 40),
      managerName: clampStr(input.managerName, 120),
      active: input.active,
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingId) {
        await updateDoc(wsDoc(workspaceId, 'branches', id), payload);
        pushToast('تم التحديث', 'تم تحديث بيانات الفرع.', 'success');
      } else {
        await setDoc(wsDoc(workspaceId, 'branches', id), {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
        pushToast('تمت الإضافة', 'تم إنشاء الفرع الجديد.', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/branches/${id}`);
    }
  }, [user, workspaceId, pushToast]);

  const deleteBranch = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'branches', id));
      pushToast('تم الحذف', 'تم حذف الفرع.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/branches/${id}`);
    }
  }, [workspaceId, pushToast]);

  const createStockTransfer: ErpContextValue['createStockTransfer'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const fromB = branches.find((b) => b.id === input.fromBranchId);
    const toB = branches.find((b) => b.id === input.toBranchId);
    const prod = products.find((p) => p.id === input.productId);
    if (!fromB || !toB || !prod || fromB.id === toB.id) {
      throw new Error('يرجى اختيار فرعين مختلفين وصنف صالح.');
    }
    const id = makeSafeId('trf');
    const transferNumber = `TR-${formatDateKey().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    try {
      await setDoc(wsDoc(workspaceId, 'stockTransfers', id), {
        transferNumber,
        fromBranchId: fromB.id,
        fromBranchName: clampStr(fromB.name, 140),
        toBranchId: toB.id,
        toBranchName: clampStr(toB.name, 140),
        productId: prod.id,
        productName: clampStr(prod.name, 160),
        quantity: clampNum(input.quantity, 0.01),
        status: 'pending',
        notes: clampStr(input.notes, 400),
        dateKey: formatDateKey(),
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      pushToast('تم إنشاء التحويل', `إذن تحويل ${transferNumber} قيد التنفيذ.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/stockTransfers/${id}`);
      throw err;
    }
  }, [user, workspaceId, branches, products, pushToast]);

  const updateTransferStatus = useCallback(async (id: string, status: 'completed' | 'cancelled') => {
    if (!workspaceId) return;
    try {
      await updateDoc(wsDoc(workspaceId, 'stockTransfers', id), {
        status,
        updatedAt: serverTimestamp(),
      });
      pushToast(status === 'completed' ? 'تم الاستلام' : 'تم الإلغاء', '', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/stockTransfers/${id}`);
    }
  }, [workspaceId, pushToast]);

  // ---------- Manufacturing (BOM & Production Orders) ----------
  const saveBom: ErpContextValue['saveBom'] = useCallback(async (input, existingId) => {
    if (!user || !workspaceId) return;
    const finished = products.find((p) => p.id === input.finishedProductId);
    if (!finished) throw new Error('اختر المنتج النهائي.');
    if (input.components.length === 0) throw new Error('أضف مادة خام واحدة على الأقل.');
    const id = existingId || makeSafeId('bom');
    const payload = {
      name: clampStr(input.name, 140),
      finishedProductId: finished.id,
      finishedProductName: clampStr(finished.name, 160),
      outputQuantity: clampNum(input.outputQuantity, 0.01),
      laborCost: clampNum(input.laborCost, 0),
      components: input.components.slice(0, 30),
      notes: clampStr(input.notes, 400),
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingId) {
        await updateDoc(wsDoc(workspaceId, 'boms', id), payload);
        pushToast('تم التحديث', 'تم تحديث وصفة التصنيع (BOM).', 'success');
      } else {
        await setDoc(wsDoc(workspaceId, 'boms', id), {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
        pushToast('تم الحفظ', 'تم إضافة قائمة المواد (BOM).', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/boms/${id}`);
      throw err;
    }
  }, [user, workspaceId, products, pushToast]);

  const deleteBom = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'boms', id));
      pushToast('تم الحذف', 'تم حذف وصفة التصنيع.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/boms/${id}`);
    }
  }, [workspaceId, pushToast]);

  const createProductionOrder: ErpContextValue['createProductionOrder'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const batches = clampNum(input.plannedQuantity, 0.01) / Math.max(0.01, input.bom.outputQuantity);
    const matCost = input.bom.components.reduce((sum, c) => {
      const mat = products.find((p) => p.id === c.productId);
      return sum + (mat?.buyPrice || 0) * c.quantity * batches;
    }, 0);
    const estimatedCost = Number((matCost + input.bom.laborCost * batches).toFixed(2));
    const id = makeSafeId('prdord');
    const orderNumber = `MO-${formatDateKey().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    try {
      await setDoc(wsDoc(workspaceId, 'productionOrders', id), {
        orderNumber,
        bomId: input.bom.id,
        bomName: clampStr(input.bom.name, 140),
        finishedProductId: input.bom.finishedProductId,
        finishedProductName: clampStr(input.bom.finishedProductName, 160),
        plannedQuantity: clampNum(input.plannedQuantity, 0.01),
        estimatedCost,
        status: 'planned',
        dateKey: formatDateKey(),
        notes: clampStr(input.notes, 400),
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      pushToast('تم إنشاء أمر الإنتاج', `أمر التصنيع ${orderNumber} جاهز للتنفيذ.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/productionOrders/${id}`);
    }
  }, [user, workspaceId, products, pushToast]);

  const completeProductionOrder = useCallback(async (order: ProductionOrderRecord) => {
    if (!user || !workspaceId || order.status !== 'planned') return;
    const bom = boms.find((b) => b.id === order.bomId);
    const finished = products.find((p) => p.id === order.finishedProductId);
    if (!bom || !finished) {
      throw new Error('لم يتم العثور على الوصفة أو المنتج النهائي.');
    }
    const factor = order.plannedQuantity / Math.max(0.01, bom.outputQuantity);
    for (const c of bom.components) {
      const mat = products.find((p) => p.id === c.productId);
      const needed = Number((c.quantity * factor).toFixed(3));
      if (!mat || mat.quantity < needed) {
        throw new Error(`المادة الخام غير كافية: ${c.productName} (المطلوب ${needed})`);
      }
    }

    const batch = writeBatch(db);
    const today = formatDateKey();
    for (const c of bom.components) {
      const mat = products.find((p) => p.id === c.productId)!;
      const needed = Number((c.quantity * factor).toFixed(3));
      const newQty = Number(Math.max(0, mat.quantity - needed).toFixed(3));
      batch.update(wsDoc(workspaceId, 'products', mat.id), {
        quantity: newQty,
        updatedAt: serverTimestamp(),
      });
      batch.set(wsDoc(workspaceId, 'movements', makeSafeId('mov')), {
        productId: mat.id,
        productName: mat.name,
        barcode: mat.barcode || '',
        type: 'adjustment_out',
        quantity: needed,
        previousQty: mat.quantity,
        newQty,
        unitCost: mat.buyPrice,
        unitPrice: mat.sellPrice,
        totalValue: Number((needed * mat.buyPrice).toFixed(2)),
        invoiceId: order.orderNumber,
        note: `استهلاك خامات لأمر الإنتاج ${order.orderNumber}`,
        dateKey: today,
        ownerId: user.uid,
        createdByName: clampStr(userName, 120),
        createdAt: serverTimestamp(),
      });
    }

    const nextFinishedQty = Number((finished.quantity + order.plannedQuantity).toFixed(3));
    batch.update(wsDoc(workspaceId, 'products', finished.id), {
      quantity: nextFinishedQty,
      updatedAt: serverTimestamp(),
    });
    batch.set(wsDoc(workspaceId, 'movements', makeSafeId('mov')), {
      productId: finished.id,
      productName: finished.name,
      barcode: finished.barcode || '',
      type: 'adjustment_in',
      quantity: order.plannedQuantity,
      previousQty: finished.quantity,
      newQty: nextFinishedQty,
      unitCost: finished.buyPrice,
      unitPrice: finished.sellPrice,
      totalValue: Number((order.plannedQuantity * finished.buyPrice).toFixed(2)),
      invoiceId: order.orderNumber,
      note: `إنتاج تام من أمر التصنيع ${order.orderNumber}`,
      dateKey: today,
      ownerId: user.uid,
      createdByName: clampStr(userName, 120),
      createdAt: serverTimestamp(),
    });
    batch.update(wsDoc(workspaceId, 'productionOrders', order.id), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      pushToast('اكتمل الإنتاج', `تم خصم الخامات وإضافة ${order.plannedQuantity} إلى ${finished.name}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/productionOrders/${order.id}`);
      throw err;
    }
  }, [user, workspaceId, boms, products, userName, pushToast]);

  const cancelProductionOrder = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await updateDoc(wsDoc(workspaceId, 'productionOrders', id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      pushToast('تم الإلغاء', 'تم إلغاء أمر الإنتاج.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/productionOrders/${id}`);
    }
  }, [workspaceId, pushToast]);

  // ---------- E-Invoicing (ZATCA / ETA / Generic UBL) ----------
  const createEInvoice: ErpContextValue['createEInvoice'] = useCallback(async (input) => {
    if (!user || !workspaceId) return null;
    const now = new Date();
    const issueDate = input.invoice.dateKey || formatDateKey(now);
    const pad = (n: number) => String(n).padStart(2, '0');
    const issueTime = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const timestampIso = `${issueDate}T${issueTime}Z`;
    const uuid = makeUuid();
    const sellerName = clampStr(input.sellerName, 140) || 'RaHaF_Soft';
    const sellerTaxNumber = clampStr(input.sellerTaxNumber, 64);
    const buyerName = clampStr(input.buyerName || input.invoice.customerName, 160);
    const buyerTaxNumber = clampStr(input.buyerTaxNumber, 64);
    const subtotal = Math.max(0, Number(input.invoice.subtotal || 0));
    const taxAmount = Math.max(0, Number(input.invoice.tax || 0));
    const totalAmount = Math.max(0, Number(input.invoice.total || 0));
    const currency = clampStr(input.currency, 16) || 'EGP';

    const tlvQrBase64 = buildZatcaTlvBase64({
      sellerName,
      sellerTaxNumber: sellerTaxNumber || 'N/A',
      timestampIso,
      totalWithVat: totalAmount,
      vatTotal: taxAmount,
    });
    const hashInput = `${input.standard}|${uuid}|${input.invoice.invoiceNumber}|${sellerTaxNumber}|${timestampIso}|${totalAmount.toFixed(2)}|${taxAmount.toFixed(2)}`;
    const hashHex = await sha256Hex(hashInput);

    const id = makeSafeId('einv');
    const docData = {
      invoiceId: input.invoice.id,
      invoiceNumber: clampStr(input.invoice.invoiceNumber, 64),
      standard: input.standard,
      uuid,
      sellerName,
      sellerTaxNumber,
      buyerName,
      buyerTaxNumber,
      issueDate,
      issueTime,
      subtotal,
      taxAmount,
      totalAmount,
      currency,
      tlvQrBase64: tlvQrBase64.slice(0, 2000),
      hashHex,
      status: 'ready' as EInvoiceStatus,
      notes: clampStr(input.notes, 400),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(wsDoc(workspaceId, 'eInvoices', id), docData);
      pushToast('تم تجهيز الفاتورة الإلكترونية', `تم توليد رمز QR والتوقيع الرقمي للفاتورة ${docData.invoiceNumber}.`, 'success');
      return { id, ...docData, createdAt: null, updatedAt: null };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/eInvoices/${id}`);
      throw err;
    }
  }, [user, workspaceId, pushToast]);

  const updateEInvoiceStatus = useCallback(async (id: string, status: EInvoiceStatus) => {
    if (!workspaceId) return;
    try {
      await updateDoc(wsDoc(workspaceId, 'eInvoices', id), {
        status,
        updatedAt: serverTimestamp(),
      });
      pushToast('تم تحديث الحالة', 'تم تحديث حالة الفاتورة الإلكترونية.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/eInvoices/${id}`);
    }
  }, [workspaceId, pushToast]);

  const deleteEInvoice = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'eInvoices', id));
      pushToast('تم الحذف', 'تم حذف سجل الفاتورة الإلكترونية.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/eInvoices/${id}`);
    }
  }, [workspaceId, pushToast]);

  // ---------- Banking & Reconciliation ----------
  const saveBankAccount: ErpContextValue['saveBankAccount'] = useCallback(async (input, existingId) => {
    if (!user || !workspaceId) return;
    const id = existingId || makeSafeId('bnk');
    const payload = {
      bankName: clampStr(input.bankName, 120),
      accountName: clampStr(input.accountName, 120),
      accountNumber: clampStr(input.accountNumber, 64),
      iban: clampStr(input.iban, 64),
      currency: clampStr(input.currency, 16) || 'EGP',
      openingBalance: clampNum(input.openingBalance, -100000000, 100000000),
      active: input.active,
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingId) {
        await updateDoc(wsDoc(workspaceId, 'bankAccounts', id), payload);
        pushToast('تم التحديث', 'تم تحديث بيانات الحساب البنكي.', 'success');
      } else {
        await setDoc(wsDoc(workspaceId, 'bankAccounts', id), {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
        pushToast('تمت الإضافة', 'تم إضافة الحساب البنكي بنجاح.', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/bankAccounts/${id}`);
    }
  }, [user, workspaceId, pushToast]);

  const deleteBankAccount = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'bankAccounts', id));
      pushToast('تم الحذف', 'تم حذف الحساب البنكي.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/bankAccounts/${id}`);
    }
  }, [workspaceId, pushToast]);

  const addBankTransactionsBatch: ErpContextValue['addBankTransactionsBatch'] = useCallback(async (bankAccountId, rows) => {
    if (!user || !workspaceId || rows.length === 0) return 0;
    const capped = rows.slice(0, 100);
    const batch = writeBatch(db);
    let count = 0;
    for (const r of capped) {
      const desc = clampStr(r.description, 240);
      const amt = Number(r.amount);
      if (!desc || !Number.isFinite(amt) || amt === 0) continue;
      const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(r.dateKey) ? r.dateKey : formatDateKey();
      const id = makeSafeId('btx');
      batch.set(wsDoc(workspaceId, 'bankTransactions', id), {
        bankAccountId,
        dateKey,
        description: desc,
        amount: clampNum(amt, -100000000, 100000000),
        reference: clampStr(r.reference, 80),
        matched: false,
        matchedRef: '',
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }
    if (count === 0) return 0;
    try {
      await batch.commit();
      pushToast('تم الاستيراد', `تم تسجيل ${count} حركة بنكية.`, 'success');
      return count;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/bankTransactions`);
      throw err;
    }
  }, [user, workspaceId, pushToast]);

  const toggleBankTransactionMatch = useCallback(async (id: string, matched: boolean, matchedRef: string) => {
    if (!workspaceId) return;
    try {
      await updateDoc(wsDoc(workspaceId, 'bankTransactions', id), {
        matched,
        matchedRef: clampStr(matchedRef, 128),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/bankTransactions/${id}`);
    }
  }, [workspaceId]);

  const deleteBankTransaction = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'bankTransactions', id));
      pushToast('تم الحذف', 'تم حذف الحركة البنكية.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/bankTransactions/${id}`);
    }
  }, [workspaceId, pushToast]);

  const autoMatchBankTransactions = useCallback(async (bankAccountId: string) => {
    if (!workspaceId) return 0;
    const unmatched = bankTransactions.filter((t) => t.bankAccountId === bankAccountId && !t.matched);
    if (unmatched.length === 0) return 0;

    const usedRefs = new Set(bankTransactions.filter((t) => t.matched && t.matchedRef).map((t) => t.matchedRef));
    const batch = writeBatch(db);
    let matchedCount = 0;

    for (const tx of unmatched) {
      const absAmt = Number(Math.abs(tx.amount).toFixed(2));
      let foundRef = '';

      if (tx.amount > 0) {
        const inv = invoices.find(
          (i) =>
            i.status === 'completed' &&
            i.type === 'sale' &&
            Math.abs(Number(i.total.toFixed(2)) - absAmt) < 0.02 &&
            !usedRefs.has(`فاتورة ${i.invoiceNumber}`)
        );
        if (inv) {
          foundRef = `فاتورة ${inv.invoiceNumber}`;
        } else {
          const pay = ledgerPayments.find(
            (p) =>
              p.type === 'receipt' &&
              Math.abs(Number(p.amount.toFixed(2)) - absAmt) < 0.02 &&
              !usedRefs.has(`قبض ${p.contactName} (${p.dateKey})`)
          );
          if (pay) foundRef = `قبض ${pay.contactName} (${pay.dateKey})`;
        }
      } else {
        const exp = expenses.find(
          (e) =>
            Math.abs(Number(e.amount.toFixed(2)) - absAmt) < 0.02 &&
            !usedRefs.has(`مصروف ${e.title} (${e.dateKey})`)
        );
        if (exp) {
          foundRef = `مصروف ${exp.title} (${exp.dateKey})`;
        } else {
          const inv = invoices.find(
            (i) =>
              i.status === 'completed' &&
              i.type === 'purchase' &&
              Math.abs(Number(i.total.toFixed(2)) - absAmt) < 0.02 &&
              !usedRefs.has(`مشتريات ${i.invoiceNumber}`)
          );
          if (inv) {
            foundRef = `مشتريات ${inv.invoiceNumber}`;
          } else {
            const pay = ledgerPayments.find(
              (p) =>
                p.type === 'payment' &&
                Math.abs(Number(p.amount.toFixed(2)) - absAmt) < 0.02 &&
                !usedRefs.has(`صرف ${p.contactName} (${p.dateKey})`)
            );
            if (pay) foundRef = `صرف ${pay.contactName} (${pay.dateKey})`;
          }
        }
      }

      if (foundRef) {
        usedRefs.add(foundRef);
        batch.update(wsDoc(workspaceId, 'bankTransactions', tx.id), {
          matched: true,
          matchedRef: clampStr(foundRef, 128),
          updatedAt: serverTimestamp(),
        });
        matchedCount += 1;
      }
    }

    if (matchedCount === 0) {
      pushToast('لا توجد مطابقات جديدة', 'لم يتم العثور على مبالغ مطابقة تلقائياً في السجلات.', 'info');
      return 0;
    }

    try {
      await batch.commit();
      pushToast('تمت المطابقة التلقائية', `تمت مطابقة ${matchedCount} حركة بنكية بنجاح.`, 'success');
      return matchedCount;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/bankTransactions`);
      throw err;
    }
  }, [workspaceId, bankTransactions, invoices, expenses, ledgerPayments, pushToast]);

  // ---------- Multi-Currency & Live FX ----------
  const upsertFxRate: ErpContextValue['upsertFxRate'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const code = input.code.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) throw new Error('رمز العملة يجب أن يتكون من 3 أحرف إنجليزية كبيرة.');
    const rate = Number(input.rateToBase);
    if (!Number.isFinite(rate) || rate <= 0 || rate > 1000000) throw new Error('سعر الصرف غير صالح.');
    try {
      await setDoc(wsDoc(workspaceId, 'fxRates', code), {
        code,
        nameAr: clampStr(input.nameAr || CURRENCY_NAMES_AR[code] || code, 64),
        rateToBase: Number(rate.toFixed(6)),
        source: input.source,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      pushToast('تم الحفظ', `تم تحديث سعر ${code}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/fxRates/${code}`);
      throw err;
    }
  }, [user, workspaceId, pushToast]);

  const deleteFxRate = useCallback(async (code: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'fxRates', code.toUpperCase()));
      pushToast('تم الحذف', `تم حذف العملة ${code}.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/fxRates/${code}`);
    }
  }, [workspaceId, pushToast]);

  const refreshLiveFxRates = useCallback(async (baseIso: string) => {
    if (!user || !workspaceId) throw new Error('غير مصرح');
    const safeBase = mapCurrencyToIso(baseIso);
    const resp = await fetch(`/api/fx/rates?base=${encodeURIComponent(safeBase)}`);
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      timeLastUpdateUtc?: string;
      rates?: Record<string, number>;
    };
    if (!resp.ok || !data.ok || !data.rates) {
      throw new Error(data.error || 'تعذر جلب أسعار الصرف الحية.');
    }

    const batch = writeBatch(db);
    let updated = 0;
    for (const [code, basePerOneForeignInv] of Object.entries(data.rates)) {
      if (code === safeBase || !/^[A-Z]{3}$/.test(code)) continue;
      if (typeof basePerOneForeignInv !== 'number' || basePerOneForeignInv <= 0) continue;
      // open.er-api returns: 1 BASE = X FOREIGN => 1 FOREIGN = (1 / X) BASE
      const rateToBase = Number((1 / basePerOneForeignInv).toFixed(6));
      if (!Number.isFinite(rateToBase) || rateToBase <= 0 || rateToBase > 1000000) continue;
      batch.set(wsDoc(workspaceId, 'fxRates', code), {
        code,
        nameAr: CURRENCY_NAMES_AR[code] || code,
        rateToBase,
        source: 'live',
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      updated += 1;
    }

    try {
      await batch.commit();
      pushToast('تم التحديث الحي', `تم تحديث ${updated} عملة مقابل ${safeBase}.`, 'success');
      return { updated, timeLastUpdateUtc: data.timeLastUpdateUtc || '' };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/fxRates`);
      throw err;
    }
  }, [user, workspaceId, pushToast]);

  // ---------- Quotations & Purchase Orders ----------
  const createQuotation: ErpContextValue['createQuotation'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    if (!input.partyName.trim()) throw new Error('أدخل اسم العميل أو المورد.');
    if (input.items.length === 0) throw new Error('أضف صنفاً واحداً على الأقل.');
    const subtotal = Number(input.items.reduce((s, i) => s + Number(i.lineTotal || 0), 0).toFixed(2));
    const discount = Math.min(subtotal, Math.max(0, Number(input.discount || 0)));
    const afterDisc = subtotal - discount;
    const tax = Number(((afterDisc * Math.max(0, Number(input.taxRate || 0))) / 100).toFixed(2));
    const total = Number((afterDisc + tax).toFixed(2));
    const id = makeSafeId('qt');
    const today = formatDateKey();
    const prefix = input.kind === 'sale_quote' ? 'QT' : 'PO';
    const quoteNumber = `${prefix}-${today.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

    try {
      await setDoc(wsDoc(workspaceId, 'quotations', id), {
        quoteNumber,
        kind: input.kind,
        partyName: clampStr(input.partyName, 160),
        validUntil: /^\d{4}-\d{2}-\d{2}$/.test(input.validUntil) ? input.validUntil : today,
        dateKey: today,
        items: input.items.slice(0, 50),
        subtotal,
        discount,
        tax,
        total,
        status: 'draft',
        convertedInvoiceId: '',
        notes: clampStr(input.notes, 500),
        ownerId: user.uid,
        createdByName: clampStr(userName, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      pushToast(
        input.kind === 'sale_quote' ? 'تم إنشاء عرض السعر' : 'تم إنشاء أمر الشراء',
        `رقم المستند: ${quoteNumber}`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/quotations/${id}`);
      throw err;
    }
  }, [user, workspaceId, userName, pushToast]);

  const updateQuotationStatus = useCallback(async (id: string, status: Exclude<QuotationStatus, 'converted'>) => {
    if (!workspaceId) return;
    try {
      await updateDoc(wsDoc(workspaceId, 'quotations', id), {
        status,
        updatedAt: serverTimestamp(),
      });
      pushToast('تم تحديث الحالة', '', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/quotations/${id}`);
    }
  }, [workspaceId, pushToast]);

  const convertQuotationToInvoice = useCallback(async (quote: QuotationRecord) => {
    if (!user || !workspaceId || quote.status === 'converted') return;
    const isSale = quote.kind === 'sale_quote';
    const invId = makeSafeId('inv');
    const today = formatDateKey();
    const invoiceNumber = `${isSale ? 'INV' : 'PUR'}-${today.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

    const invItems = [];
    let totalCost = 0;
    const batch = writeBatch(db);

    for (const qItem of quote.items) {
      const prod = products.find((p) => p.id === qItem.productId);
      if (!prod) {
        throw new Error(`الصنف غير موجود في المخزون: ${qItem.name}`);
      }
      if (isSale && prod.quantity < qItem.quantity) {
        throw new Error(`المخزون غير كافٍ للصنف: ${prod.name} (المتاح ${prod.quantity})`);
      }
      const nextQty = Number(
        (isSale ? Math.max(0, prod.quantity - qItem.quantity) : prod.quantity + qItem.quantity).toFixed(3)
      );
      totalCost += prod.buyPrice * qItem.quantity;

      invItems.push({
        productId: prod.id,
        name: clampStr(qItem.name, 160),
        barcode: clampStr(qItem.barcode || prod.barcode || '', 64),
        quantity: qItem.quantity,
        unitPrice: qItem.unitPrice,
        buyPrice: prod.buyPrice,
        lineTotal: qItem.lineTotal,
      });

      batch.update(wsDoc(workspaceId, 'products', prod.id), {
        quantity: nextQty,
        updatedAt: serverTimestamp(),
      });
      batch.set(wsDoc(workspaceId, 'movements', makeSafeId('mov')), {
        productId: prod.id,
        productName: prod.name,
        barcode: prod.barcode || '',
        type: isSale ? 'sale' : 'purchase',
        quantity: qItem.quantity,
        previousQty: prod.quantity,
        newQty: nextQty,
        unitCost: prod.buyPrice,
        unitPrice: qItem.unitPrice,
        totalValue: Number((qItem.quantity * qItem.unitPrice).toFixed(2)),
        invoiceId: invoiceNumber,
        note: `تحويل تلقائي من ${quote.quoteNumber}`,
        dateKey: today,
        ownerId: user.uid,
        createdByName: clampStr(userName, 120),
        createdAt: serverTimestamp(),
      });
    }

    const profit = isSale ? Number((quote.subtotal - quote.discount - totalCost).toFixed(2)) : 0;

    batch.set(wsDoc(workspaceId, 'invoices', invId), {
      invoiceNumber,
      type: isSale ? 'sale' : 'purchase',
      customerName: clampStr(quote.partyName, 160),
      encryptedContact: '',
      items: invItems,
      subtotal: quote.subtotal,
      discount: quote.discount,
      tax: quote.tax,
      total: quote.total,
      profit,
      paymentMethod: 'cash',
      status: 'completed',
      notes: clampStr(`محوّل من ${quote.quoteNumber}${quote.notes ? ` — ${quote.notes}` : ''}`, 500),
      dateKey: today,
      ownerId: user.uid,
      createdByName: clampStr(userName, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(wsDoc(workspaceId, 'quotations', quote.id), {
      status: 'converted',
      convertedInvoiceId: invoiceNumber,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      pushToast('تم التحويل لفاتورة', `تم إنشاء الفاتورة ${invoiceNumber} وتحديث المخزون تلقائياً.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/quotations/${quote.id}`);
      throw err;
    }
  }, [user, workspaceId, products, userName, pushToast]);

  const deleteQuotation = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'quotations', id));
      pushToast('تم الحذف', 'تم حذف المستند.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/quotations/${id}`);
    }
  }, [workspaceId, pushToast]);

  // ---------- Sales & Purchase Returns ----------
  const createReturn: ErpContextValue['createReturn'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const prod = products.find((p) => p.id === input.productId);
    if (!prod) throw new Error('اختر صنفاً صالحاً.');
    const qty = clampNum(input.quantity, 0.001, 1000000);
    const unitPrice = clampNum(input.unitPrice, 0, 100000000);
    const isSalesReturn = input.kind === 'sales_return';

    if (!isSalesReturn && prod.quantity < qty) {
      throw new Error(`الرصيد الحالي للصنف (${prod.quantity}) لا يكفي لإرجاع ${qty} للمورد.`);
    }

    const nextQty = Number((isSalesReturn ? prod.quantity + qty : prod.quantity - qty).toFixed(3));
    const totalAmount = Number((qty * unitPrice).toFixed(2));
    const today = formatDateKey();
    const id = makeSafeId('ret');
    const returnNumber = `${isSalesReturn ? 'SR' : 'PR'}-${today.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

    const batch = writeBatch(db);
    batch.set(wsDoc(workspaceId, 'returns', id), {
      returnNumber,
      kind: input.kind,
      originalInvoiceId: clampStr(input.originalInvoiceId, 128),
      originalInvoiceNumber: clampStr(input.originalInvoiceNumber, 64),
      partyName: clampStr(input.partyName, 160),
      productId: prod.id,
      productName: clampStr(prod.name, 160),
      quantity: qty,
      unitPrice,
      totalAmount,
      reason: clampStr(input.reason, 400),
      dateKey: today,
      ownerId: user.uid,
      createdByName: clampStr(userName, 120),
      createdAt: serverTimestamp(),
    });
    batch.update(wsDoc(workspaceId, 'products', prod.id), {
      quantity: nextQty,
      updatedAt: serverTimestamp(),
    });
    batch.set(wsDoc(workspaceId, 'movements', makeSafeId('mov')), {
      productId: prod.id,
      productName: prod.name,
      barcode: prod.barcode || '',
      type: isSalesReturn ? 'adjustment_in' : 'adjustment_out',
      quantity: qty,
      previousQty: prod.quantity,
      newQty: nextQty,
      unitCost: prod.buyPrice,
      unitPrice,
      totalValue: totalAmount,
      invoiceId: returnNumber,
      note: `${isSalesReturn ? 'مرتجع مبيعات' : 'مرتجع مشتريات'}${input.originalInvoiceNumber ? ` (${input.originalInvoiceNumber})` : ''}`,
      dateKey: today,
      ownerId: user.uid,
      createdByName: clampStr(userName, 120),
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      pushToast(
        isSalesReturn ? 'تم تسجيل مرتجع مبيعات' : 'تم تسجيل مرتجع مشتريات',
        `تم تحديث رصيد ${prod.name} إلى ${nextQty}.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/returns/${id}`);
      throw err;
    }
  }, [user, workspaceId, products, userName, pushToast]);

  const deleteReturn = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'returns', id));
      pushToast('تم الحذف', 'تم حذف سجل المرتجع.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/returns/${id}`);
    }
  }, [workspaceId, pushToast]);

  // ---------- Fixed Assets & Depreciation ----------
  const saveFixedAsset: ErpContextValue['saveFixedAsset'] = useCallback(async (input, existingId) => {
    if (!user || !workspaceId) return;
    const cost = clampNum(input.cost, 0, 1000000000);
    const salvageValue = Math.min(cost, clampNum(input.salvageValue, 0, cost));
    const usefulLifeYears = clampNum(input.usefulLifeYears, 0.5, 100);
    const accumulatedDepreciation = Math.min(cost, clampNum(input.accumulatedDepreciation, 0, cost));
    const id = existingId || makeSafeId('ast');
    const payload = {
      assetCode: clampStr(input.assetCode, 32) || `FA-${Math.floor(1000 + Math.random() * 9000)}`,
      name: clampStr(input.name, 140),
      category: input.category,
      branchId: clampStr(input.branchId, 128),
      purchaseDate: /^\d{4}-\d{2}-\d{2}$/.test(input.purchaseDate) ? input.purchaseDate : formatDateKey(),
      cost,
      salvageValue,
      usefulLifeYears,
      accumulatedDepreciation,
      status: input.status,
      notes: clampStr(input.notes, 400),
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingId) {
        await updateDoc(wsDoc(workspaceId, 'fixedAssets', id), payload);
        pushToast('تم التحديث', 'تم تحديث بيانات الأصل الثابت.', 'success');
      } else {
        await setDoc(wsDoc(workspaceId, 'fixedAssets', id), {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
        pushToast('تم التسجيل', 'تم إضافة الأصل الثابت إلى السجل.', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/fixedAssets/${id}`);
      throw err;
    }
  }, [user, workspaceId, pushToast]);

  const postAssetDepreciation = useCallback(async (asset: FixedAssetRecord, amount: number) => {
    if (!user || !workspaceId) return;
    const depreciable = Math.max(0, asset.cost - asset.salvageValue);
    const remaining = Math.max(0, depreciable - asset.accumulatedDepreciation);
    const amt = Math.min(remaining, clampNum(amount, 0.01, remaining || 0.01));
    if (remaining <= 0 || amt <= 0) {
      throw new Error('هذا الأصل مُهلك بالكامل ولا يمكن ترحيل إهلاك إضافي.');
    }
    const nextAcc = Number((asset.accumulatedDepreciation + amt).toFixed(2));
    const batch = writeBatch(db);
    batch.update(wsDoc(workspaceId, 'fixedAssets', asset.id), {
      accumulatedDepreciation: nextAcc,
      updatedAt: serverTimestamp(),
    });
    batch.set(wsDoc(workspaceId, 'expenses', makeSafeId('exp')), {
      title: `قسط إهلاك: ${asset.name} (${asset.assetCode})`,
      category: 'other',
      amount: Number(amt.toFixed(2)),
      paymentMethod: 'credit',
      branchId: asset.branchId || '',
      reference: asset.assetCode,
      dateKey: formatDateKey(),
      notes: 'قسط إهلاك مُرحّل تلقائياً من سجل الأصول الثابتة',
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      pushToast('تم ترحيل الإهلاك', `تم ترحيل ${amt.toFixed(2)} كمصروف إهلاك للأصل ${asset.name}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/fixedAssets/${asset.id}`);
      throw err;
    }
  }, [user, workspaceId, pushToast]);

  const deleteFixedAsset = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'fixedAssets', id));
      pushToast('تم الحذف', 'تم حذف الأصل الثابت.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/fixedAssets/${id}`);
    }
  }, [workspaceId, pushToast]);

  // ---------- Projects & Tasks ----------
  const saveProject: ErpContextValue['saveProject'] = useCallback(async (input, existingId) => {
    if (!user || !workspaceId) return;
    const today = formatDateKey();
    const id = existingId || makeSafeId('prj');
    const payload = {
      name: clampStr(input.name, 140),
      clientName: clampStr(input.clientName, 140),
      budget: clampNum(input.budget, 0, 1000000000),
      actualCost: clampNum(input.actualCost, 0, 1000000000),
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(input.startDate) ? input.startDate : today,
      endDate: /^\d{4}-\d{2}-\d{2}$/.test(input.endDate) ? input.endDate : today,
      status: input.status,
      managerName: clampStr(input.managerName, 120),
      notes: clampStr(input.notes, 500),
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingId) {
        await updateDoc(wsDoc(workspaceId, 'projects', id), payload);
        pushToast('تم التحديث', 'تم تحديث بيانات المشروع.', 'success');
      } else {
        await setDoc(wsDoc(workspaceId, 'projects', id), {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
        pushToast('تم إنشاء المشروع', `تم إضافة المشروع: ${payload.name}`, 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/projects/${id}`);
      throw err;
    }
  }, [user, workspaceId, pushToast]);

  const deleteProject = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'projects', id));
      pushToast('تم الحذف', 'تم حذف المشروع.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/projects/${id}`);
    }
  }, [workspaceId, pushToast]);

  const saveProjectTask: ErpContextValue['saveProjectTask'] = useCallback(async (input) => {
    if (!user || !workspaceId) return;
    const id = makeSafeId('tsk');
    try {
      await setDoc(wsDoc(workspaceId, 'projectTasks', id), {
        projectId: input.projectId,
        title: clampStr(input.title, 160),
        assigneeName: clampStr(input.assigneeName, 120),
        priority: input.priority,
        status: input.status,
        dueDate: /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) ? input.dueDate : formatDateKey(),
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      pushToast('تمت الإضافة', 'تم إضافة المهمة إلى المشروع.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/projectTasks/${id}`);
      throw err;
    }
  }, [user, workspaceId, pushToast]);

  const updateTaskStatus = useCallback(async (id: string, status: ProjectTaskStatus) => {
    if (!workspaceId) return;
    try {
      await updateDoc(wsDoc(workspaceId, 'projectTasks', id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/projectTasks/${id}`);
    }
  }, [workspaceId]);

  const deleteProjectTask = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'projectTasks', id));
      pushToast('تم الحذف', 'تم حذف المهمة.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/projectTasks/${id}`);
    }
  }, [workspaceId, pushToast]);

  return (
    <ErpContext.Provider
      value={{
        contacts,
        ledgerPayments,
        expenses,
        accounts,
        journalEntries,
        employees,
        payrollRuns,
        branches,
        stockTransfers,
        boms,
        productionOrders,
        eInvoices,
        bankAccounts,
        bankTransactions,
        fxRates,
        quotations,
        returnsList,
        fixedAssets,
        projects,
        projectTasks,
        saveContact,
        deleteContact,
        recordLedgerPayment,
        saveExpense,
        deleteExpense,
        saveAccount,
        deleteAccount,
        seedStandardAccounts,
        createJournalEntry,
        deleteJournalEntry,
        saveEmployee,
        deleteEmployee,
        createPayroll,
        markPayrollPaid,
        deletePayroll,
        saveBranch,
        deleteBranch,
        createStockTransfer,
        updateTransferStatus,
        saveBom,
        deleteBom,
        createProductionOrder,
        completeProductionOrder,
        cancelProductionOrder,
        createEInvoice,
        updateEInvoiceStatus,
        deleteEInvoice,
        saveBankAccount,
        deleteBankAccount,
        addBankTransactionsBatch,
        toggleBankTransactionMatch,
        deleteBankTransaction,
        autoMatchBankTransactions,
        upsertFxRate,
        deleteFxRate,
        refreshLiveFxRates,
        createQuotation,
        updateQuotationStatus,
        convertQuotationToInvoice,
        deleteQuotation,
        createReturn,
        deleteReturn,
        saveFixedAsset,
        postAssetDepreciation,
        deleteFixedAsset,
        saveProject,
        deleteProject,
        saveProjectTask,
        updateTaskStatus,
        deleteProjectTask,
      }}
    >
      {children}
    </ErpContext.Provider>
  );
};

export function useErp() {
  const ctx = useContext(ErpContext);
  if (!ctx) throw new Error('useErp must be used within ErpProvider');
  return ctx;
}
