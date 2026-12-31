import { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'manager' | 'cashier' | 'viewer';
export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'print' | 'export';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  activationCode?: string;
  workspaceId?: string;
  managerId?: string;
  permissions?: NavSection[];
  actionPermissions?: string[];
  email?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ActivationCode {
  code: string;
  label: string;
  role: Exclude<UserRole, 'admin'>;
  workspaceId?: string;
  permissions?: NavSection[];
  actionPermissions?: string[];
  used: boolean;
  usedBy: string;
  usedByName: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ProductVariant {
  id: string;
  color: string;
  size: string;
  quantity: number;
  price: number;
  barcode: string;
  sku: string;
}

export interface Product {
  id: string;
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
  variants?: ProductVariant[];
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InvoiceItem {
  productId: string;
  name: string;
  barcode: string;
  quantity: number;
  unitPrice: number;
  buyPrice: number;
  lineTotal: number;
}

export type InvoiceType = 'sale' | 'purchase';
export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'credit';
export type InvoiceStatus = 'completed' | 'cancelled';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  type: InvoiceType;
  customerName: string;
  encryptedContact: string;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  profit: number;
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  notes: string;
  dateKey: string;
  ownerId: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type MovementType = 'sale' | 'purchase' | 'adjustment_in' | 'adjustment_out';

export interface Movement {
  id: string;
  productId: string;
  productName: string;
  barcode: string;
  type: MovementType;
  quantity: number;
  previousQty: number;
  newQty: number;
  unitCost: number;
  unitPrice: number;
  totalValue: number;
  invoiceId: string;
  note: string;
  dateKey: string;
  ownerId: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

export type NotificationType = 'sale' | 'low_stock' | 'out_of_stock' | 'backup' | 'broadcast' | 'system';
export type NotificationSeverity = 'info' | 'warning' | 'critical' | 'success';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  severity: NotificationSeverity;
  productId: string;
  invoiceId: string;
  read: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BackupSnapshot {
  id: string;
  label: string;
  kind: 'auto' | 'manual';
  productsCount: number;
  invoicesCount: number;
  movementsCount: number;
  encrypted: boolean;
  payload: string;
  ownerId: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

export type TicketCategory = 'technical' | 'printer' | 'barcode' | 'billing' | 'security' | 'other';
export type TicketPriority = 'low' | 'medium' | 'high';
export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicket {
  id: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  message: string;
  status: TicketStatus;
  reply: string;
  ownerId: string;
  ownerName: string;
  workspaceId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type PrinterPaper = '80mm' | '58mm' | 'A4';

export interface WorkspaceSettings {
  businessName: string;
  businessPhone: string;
  businessAddress: string;
  currency: string;
  taxRate: number;
  defaultMinStock: number;
  invoiceFooter: string;
  printerPaper: PrinterPaper;
  autoBackupMinutes: number;
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export type ApiScope =
  | 'products:read'
  | 'products:write'
  | 'invoices:read'
  | 'orders:create'
  | 'settings:read';

export interface ApiKeyRecord {
  id: string;
  label: string;
  prefix: string;
  keyHash: string;
  scopes: ApiScope[];
  allowedOrigins: string[];
  rateLimitPerMin: number;
  active: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type WebhookEvent =
  | 'order.created'
  | 'invoice.created'
  | 'product.updated'
  | 'stock.low';

export interface WebhookConfig {
  id: string;
  label: string;
  url: string;
  signingSecret: string;
  events: WebhookEvent[];
  active: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ApiRequestLog {
  id: string;
  method: string;
  path: string;
  status: number;
  keyLabel: string;
  summary: string;
  timestamp: string;
}

export type ContactKind = 'customer' | 'supplier' | 'both';

export interface ErpContact {
  id: string;
  name: string;
  kind: ContactKind;
  phone: string;
  email: string;
  address: string;
  taxNumber: string;
  creditLimit: number;
  balance: number; // positive = customer owes us; negative = we owe supplier
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ContactPaymentType = 'receipt' | 'payment';

export interface LedgerPayment {
  id: string;
  contactId: string;
  contactName: string;
  type: ContactPaymentType; // receipt = from customer, payment = to supplier
  amount: number;
  paymentMethod: PaymentMethod;
  reference: string;
  dateKey: string;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
}

export type ExpenseCategory =
  | 'rent'
  | 'utilities'
  | 'salaries'
  | 'shipping'
  | 'marketing'
  | 'maintenance'
  | 'supplies'
  | 'other';

export interface ExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  paymentMethod: PaymentMethod;
  branchId: string;
  reference: string;
  dateKey: string;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export interface AccountingAccount {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  openingBalance: number;
  active: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface JournalLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

export interface JournalEntry {
  id: string;
  entryNumber: string;
  description: string;
  dateKey: string;
  source: 'manual' | 'expense' | 'payroll' | 'payment';
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  ownerId: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

export type EmployeeStatus = 'active' | 'on_leave' | 'terminated';

export interface EmployeeRecord {
  id: string;
  fullName: string;
  jobTitle: string;
  department: string;
  phone: string;
  branchId: string;
  hireDate: string;
  baseSalary: number;
  status: EmployeeStatus;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PayrollRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  monthKey: string; // YYYY-MM
  baseSalary: number;
  allowances: number;
  deductions: number;
  netPay: number;
  status: 'draft' | 'paid';
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BranchRecord {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  managerName: string;
  active: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StockTransferRecord {
  id: string;
  transferNumber: string;
  fromBranchId: string;
  fromBranchName: string;
  toBranchId: string;
  toBranchName: string;
  productId: string;
  productName: string;
  quantity: number;
  status: 'pending' | 'completed' | 'cancelled';
  notes: string;
  dateKey: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BomComponent {
  productId: string;
  productName: string;
  quantity: number;
}

export interface BomRecord {
  id: string;
  name: string;
  finishedProductId: string;
  finishedProductName: string;
  outputQuantity: number;
  laborCost: number;
  components: BomComponent[];
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ProductionOrderRecord {
  id: string;
  orderNumber: string;
  bomId: string;
  bomName: string;
  finishedProductId: string;
  finishedProductName: string;
  plannedQuantity: number;
  estimatedCost: number;
  status: 'planned' | 'completed' | 'cancelled';
  dateKey: string;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type EInvoiceStandard = 'ZATCA' | 'ETA' | 'GENERIC_UBL';
export type EInvoiceStatus = 'draft' | 'ready' | 'submitted' | 'rejected';

export interface EInvoiceRecord {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  standard: EInvoiceStandard;
  uuid: string;
  sellerName: string;
  sellerTaxNumber: string;
  buyerName: string;
  buyerTaxNumber: string;
  issueDate: string; // YYYY-MM-DD
  issueTime: string; // HH:mm:ss
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  tlvQrBase64: string;
  hashHex: string;
  status: EInvoiceStatus;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BankAccountRecord {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  currency: string;
  openingBalance: number;
  active: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BankTransactionRecord {
  id: string;
  bankAccountId: string;
  dateKey: string;
  description: string;
  amount: number; // positive = credit/deposit, negative = debit/withdrawal
  reference: string;
  matched: boolean;
  matchedRef: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FxRateRecord {
  id: string; // currency code e.g. USD, EUR, SAR
  code: string;
  nameAr: string;
  rateToBase: number; // 1 unit of code = X units of base currency
  source: 'live' | 'manual';
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export type QuotationKind = 'sale_quote' | 'purchase_order';
export type QuotationStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted';

export interface QuotationItem {
  productId: string;
  name: string;
  barcode: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface QuotationRecord {
  id: string;
  quoteNumber: string;
  kind: QuotationKind;
  partyName: string;
  validUntil: string; // YYYY-MM-DD
  dateKey: string;
  items: QuotationItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  status: QuotationStatus;
  convertedInvoiceId: string;
  notes: string;
  ownerId: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ReturnKind = 'sales_return' | 'purchase_return';

export interface ReturnRecord {
  id: string;
  returnNumber: string;
  kind: ReturnKind;
  originalInvoiceId: string;
  originalInvoiceNumber: string;
  partyName: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  reason: string;
  dateKey: string;
  ownerId: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

export type FixedAssetCategory = 'equipment' | 'vehicles' | 'it' | 'furniture' | 'building' | 'other';
export type FixedAssetStatus = 'active' | 'maintenance' | 'disposed';

export interface FixedAssetRecord {
  id: string;
  assetCode: string;
  name: string;
  category: FixedAssetCategory;
  branchId: string;
  purchaseDate: string; // YYYY-MM-DD
  cost: number;
  salvageValue: number;
  usefulLifeYears: number;
  accumulatedDepreciation: number;
  status: FixedAssetStatus;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ProjectStatus = 'planned' | 'active' | 'on_hold' | 'completed';
export type ProjectTaskStatus = 'todo' | 'in_progress' | 'done';
export type ProjectTaskPriority = 'low' | 'medium' | 'high';

export interface ProjectRecord {
  id: string;
  name: string;
  clientName: string;
  budget: number;
  actualCost: number;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  managerName: string;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ProjectTaskRecord {
  id: string;
  projectId: string;
  title: string;
  assigneeName: string;
  priority: ProjectTaskPriority;
  status: ProjectTaskStatus;
  dueDate: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CashShiftRecord {
  id: string;
  cashierName: string;
  status: 'open' | 'closed';
  openedAtIso: string;
  closedAtIso: string;
  openingCash: number;
  expectedCash: number;
  closingCash: number;
  variance: number;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StocktakeItem {
  productId: string;
  productName: string;
  bookQty: number;
  countedQty: number;
  diffQty: number;
  unitCost: number;
  diffValue: number;
}

export interface StocktakeRecord {
  id: string;
  sessionNumber: string;
  dateKey: string;
  itemsCount: number;
  totalDiffValue: number;
  items: StocktakeItem[];
  notes: string;
  ownerId: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

export interface ProductBatchRecord {
  id: string;
  productId: string;
  productName: string;
  batchNumber: string;
  serialNumber: string;
  expiryDate: string; // YYYY-MM-DD or ''
  quantity: number;
  status: 'active' | 'expired' | 'sold';
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PriceListRecord {
  id: string;
  name: string;
  discountPercent: number;
  minQty: number;
  active: boolean;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CouponRecord {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  value: number;
  expiryDate: string; // YYYY-MM-DD
  usageCount: number;
  active: boolean;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface LoyaltyAccountRecord {
  id: string;
  customerName: string;
  phone: string;
  points: number;
  updatedAt?: Timestamp | null;
  ownerId: string;
}

export interface InstallmentPlanRecord {
  id: string;
  customerName: string;
  invoiceRef: string;
  totalAmount: number;
  downPayment: number;
  installmentsCount: number;
  paidCount: number;
  paidAmount: number;
  installmentAmount: number;
  nextDueDate: string; // YYYY-MM-DD
  status: 'active' | 'completed';
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CostCenterRecord {
  id: string;
  code: string;
  name: string;
  budgetAmount: number;
  spentAmount: number;
  active: boolean;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RecurringInvoiceRecord {
  id: string;
  title: string;
  customerName: string;
  amount: number;
  frequency: RecurringFrequency;
  nextRunDate: string; // YYYY-MM-DD
  lastRunDate: string; // YYYY-MM-DD or ''
  active: boolean;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'leave';

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  dateKey: string;
  status: AttendanceStatus;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
}

export type LeaveType = 'annual' | 'sick' | 'unpaid' | 'emergency';
export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequestRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  daysCount: number;
  status: LeaveStatus;
  reason: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface EmployeeLoanRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  amount: number;
  remainingAmount: number;
  monthlyDeduction: number;
  dateKey: string;
  status: 'active' | 'repaid';
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type WarrantyStatus = 'received' | 'diagnosing' | 'repairing' | 'ready' | 'delivered' | 'cancelled';

export interface WarrantyTicketRecord {
  id: string;
  ticketNumber: string;
  customerName: string;
  phone: string;
  productName: string;
  serialNumber: string;
  issue: string;
  warrantyExpiry: string; // YYYY-MM-DD or ''
  estimatedCost: number;
  status: WarrantyStatus;
  dateKey: string;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type RentalPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type RentalStatus = 'active' | 'returned' | 'overdue' | 'cancelled';

export interface RentalContractRecord {
  id: string;
  contractNumber: string;
  customerName: string;
  phone: string;
  assetName: string;
  category: string;
  period: RentalPeriod;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  rentAmount: number;
  depositAmount: number;
  paidAmount: number;
  status: RentalStatus;
  notes: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type NavSection =
  | 'dashboard'
  | 'pos'
  | 'shifts'
  | 'inventory'
  | 'stocktaking'
  | 'batches'
  | 'barcode'
  | 'invoices'
  | 'quotations'
  | 'returns'
  | 'movements'
  | 'crm'
  | 'loyalty'
  | 'expenses'
  | 'accounting'
  | 'einvoice'
  | 'banking'
  | 'currencies'
  | 'assets'
  | 'hr'
  | 'projects'
  | 'warranty'
  | 'rentals'
  | 'branches'
  | 'manufacturing'
  | 'reports'
  | 'alerts'
  | 'backups'
  | 'users'
  | 'api'
  | 'support'
  | 'settings';
