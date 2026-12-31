import type { NavSection, PermissionAction, UserRole } from '../types';

export interface PermissionItem {
  id: NavSection;
  label: string;
  description: string;
}

export const ALL_PERMISSIONS: PermissionItem[] = [
  { id: 'dashboard', label: 'لوحة التحكم', description: 'عرض الملخص اليومي ومؤشرات الأداء' },
  { id: 'pos', label: 'نقطة البيع', description: 'إنشاء فواتير بيع سريعة واستخدام الكاشير' },
  { id: 'shifts', label: 'ورديات الكاشير', description: 'فتح وإغلاق الورديات وتقرير Z-Report والعجز والزيادة' },
  { id: 'inventory', label: 'المخزون', description: 'إضافة وتعديل الأصناف والكميات والأسعار' },
  { id: 'stocktaking', label: 'الجرد المخزني', description: 'الجرد الفعلي ومطابقة الفروقات واعتماد التسوية' },
  { id: 'batches', label: 'الصلاحية والسيريال', description: 'متابعة التشغيلات وتواريخ الانتهاء والأرقام التسلسلية' },
  { id: 'barcode', label: 'الباركود', description: 'قراءة وطباعة ملصقات الباركود' },
  { id: 'invoices', label: 'الفواتير', description: 'استعراض الفواتير السابقة وطباعتها' },
  { id: 'quotations', label: 'عروض الأسعار وأوامر الشراء', description: 'إعداد عروض الأسعار وأوامر الشراء وتحويلها لفواتير' },
  { id: 'returns', label: 'المرتجعات والإشعارات', description: 'تسجيل مرتجعات المبيعات والمشتريات وتحديث المخزون' },
  { id: 'movements', label: 'الحركات', description: 'مراجعة سجل حركة دخول وخروج المخزون' },
  { id: 'crm', label: 'العملاء والموردون', description: 'إدارة حسابات العملاء والموردين وسندات القبض والصرف' },
  { id: 'loyalty', label: 'الأسعار والولاء والأقساط', description: 'قوائم الأسعار والكوبونات ونقاط الولاء وجدولة الأقساط' },
  { id: 'expenses', label: 'المصروفات', description: 'تسجيل ومتابعة المصروفات التشغيلية اليومية' },
  { id: 'accounting', label: 'المحاسبة', description: 'شجرة الحسابات والقيود اليومية وميزان المراجعة وقائمة الدخل' },
  { id: 'einvoice', label: 'الفاتورة الإلكترونية', description: 'إصدار وتجهيز الفواتير الإلكترونية (ZATCA / ETA) وQR الضريبي' },
  { id: 'banking', label: 'تسوية البنوك', description: 'إدارة الحسابات البنكية واستيراد كشوف الحساب ومطابقتها' },
  { id: 'currencies', label: 'العملات وأسعار الصرف', description: 'إدارة تعدد العملات وتحديث أسعار الصرف الحية' },
  { id: 'assets', label: 'الأصول الثابتة والإهلاك', description: 'سجل الأصول الثابتة وحساب وترحيل الإهلاك السنوي والشهري' },
  { id: 'hr', label: 'الموظفين والرواتب', description: 'إدارة ملفات الموظفين والحضور والإجازات والسلف والرواتب' },
  { id: 'projects', label: 'المشاريع والمهام', description: 'متابعة ميزانيات المشاريع والمهام والتقدم' },
  { id: 'warranty', label: 'الصيانة والضمان', description: 'تذاكر الصيانة وخدمة ما بعد البيع والضمان' },
  { id: 'rentals', label: 'الإيجارات والعقود', description: 'إدارة عقود التأجير والتأمين والدفعات ومواعيد الإرجاع' },
  { id: 'branches', label: 'الفروع والتحويلات', description: 'إدارة الفروع والمخازن وأذون التحويل بينها' },
  { id: 'manufacturing', label: 'التصنيع والإنتاج', description: 'قوائم المواد (BOM) وأوامر الإنتاج والتجميع' },
  { id: 'reports', label: 'الأرباح والتقارير', description: 'عرض تقارير الأرباح اليومية والمالية والتصدير' },
  { id: 'alerts', label: 'التنبيهات', description: 'متابعة تنبيهات نفاذ المخزون والإشعارات' },
  { id: 'backups', label: 'النسخ الاحتياطي', description: 'إنشاء واستعادة النسخ الاحتياطية السحابية والمحلية' },
  { id: 'users', label: 'المستخدمون', description: 'إدارة الموظفين وأكواد التفعيل وصلاحياتهم' },
  { id: 'api', label: 'الربط البرمجي (API)', description: 'إنشاء مفاتيح API وWebhooks لربط المتجر الخارجي' },
  { id: 'support', label: 'الدعم الفني', description: 'إرسال ومتابعة تذاكر الدعم الفني' },
  { id: 'settings', label: 'الإعدادات', description: 'تخصيص بيانات المتجر والطابعات والمظهر' },
];

export const ALL_PERMISSION_IDS: NavSection[] = ALL_PERMISSIONS.map((p) => p.id);

// Matches Firestore security rules strictly (collections restricted to managers/admins)
export const MANAGER_ONLY_PERMISSION_IDS: NavSection[] = [
  'users',
  'api',
  'hr',
  'banking',
  'backups',
];

export const STAFF_PERMISSION_IDS: NavSection[] = ALL_PERMISSION_IDS.filter(
  (id) => id !== 'users' && id !== 'api'
);

export interface PermissionGroupDef {
  id: string;
  label: string;
  items: NavSection[];
}

export const PERMISSION_GROUPS: PermissionGroupDef[] = [
  { id: 'overview', label: 'لوحة التحكم', items: ['dashboard'] },
  { id: 'sales_pos', label: 'نقطة البيع والكاشير', items: ['pos', 'shifts', 'loyalty'] },
  {
    id: 'inventory_hub',
    label: 'المخزون والباركود',
    items: ['inventory', 'stocktaking', 'batches', 'barcode', 'movements', 'branches', 'manufacturing'],
  },
  {
    id: 'commerce_hub',
    label: 'المبيعات والمشتريات',
    items: ['invoices', 'quotations', 'returns', 'crm', 'einvoice'],
  },
  {
    id: 'finance_hub',
    label: 'المالية والمحاسبة',
    items: ['accounting', 'expenses', 'banking', 'currencies', 'assets'],
  },
  { id: 'operations_hub', label: 'الموارد والعمليات', items: ['hr', 'projects', 'warranty', 'rentals'] },
  { id: 'reports_hub', label: 'التقارير والتنبيهات', items: ['reports', 'alerts'] },
  { id: 'system_hub', label: 'الإدارة والنظام', items: ['settings', 'users', 'backups', 'api', 'support'] },
];

export const PERMISSION_LABELS: Record<NavSection, string> = ALL_PERMISSIONS.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<NavSection, string>
);

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, NavSection[]> = {
  admin: [...ALL_PERMISSION_IDS],
  manager: [...ALL_PERMISSION_IDS],
  cashier: ['dashboard', 'pos', 'barcode', 'invoices', 'crm', 'alerts', 'support'],
  viewer: ['dashboard', 'invoices', 'movements', 'crm', 'expenses', 'accounting', 'reports', 'support'],
};

export const PERMISSION_PRESETS: Array<{
  id: string;
  label: string;
  role: Exclude<UserRole, 'admin' | 'manager'>;
  permissions: NavSection[];
}> = [
  {
    id: 'cashier',
    label: 'كاشير مبيعات',
    role: 'cashier',
    permissions: ['dashboard', 'pos', 'barcode', 'invoices', 'alerts', 'support'],
  },
  {
    id: 'storekeeper',
    label: 'أمين مخزن',
    role: 'cashier',
    permissions: ['dashboard', 'inventory', 'barcode', 'movements', 'alerts', 'support'],
  },
  {
    id: 'accountant',
    label: 'محاسب / تقارير',
    role: 'viewer',
    permissions: ['dashboard', 'invoices', 'movements', 'reports', 'support'],
  },
  {
    id: 'full_staff',
    label: 'صلاحيات كاملة (بدون مستخدمين)',
    role: 'cashier',
    permissions: [...STAFF_PERMISSION_IDS],
  },
];

export function sanitizePermissions(
  perms: NavSection[] | undefined,
  allowUsersPermission: boolean
): NavSection[] {
  const allowed = new Set<NavSection>(
    allowUsersPermission ? ALL_PERMISSION_IDS : STAFF_PERMISSION_IDS
  );
  const unique = Array.from(new Set((perms || []).filter((p): p is NavSection => allowed.has(p))));
  return unique.length > 0 ? unique : ['dashboard', 'support'];
}

export function getEffectivePermissions(
  role: UserRole,
  customPermissions?: NavSection[]
): NavSection[] {
  if (role === 'admin') return ALL_PERMISSION_IDS;
  if (Array.isArray(customPermissions) && customPermissions.length > 0) {
    const allowed = new Set<NavSection>(
      role === 'manager' ? ALL_PERMISSION_IDS : STAFF_PERMISSION_IDS
    );
    const filtered = customPermissions.filter((p): p is NavSection => allowed.has(p));
    if (filtered.length > 0) return Array.from(new Set(filtered));
  }
  return DEFAULT_ROLE_PERMISSIONS[role] || ['dashboard'];
}

export const ACTION_LABELS: Record<PermissionAction, string> = {
  view: 'عرض',
  create: 'إضافة',
  edit: 'تعديل',
  delete: 'حذف / إلغاء',
  print: 'طباعة',
  export: 'تصدير',
};

export const SECTION_ACTIONS: Record<NavSection, PermissionAction[]> = {
  dashboard: ['view'],
  pos: ['view', 'create', 'print'],
  shifts: ['view', 'create', 'edit', 'print'],
  loyalty: ['view', 'create', 'edit', 'delete'],
  inventory: ['view', 'create', 'edit', 'delete', 'print', 'export'],
  stocktaking: ['view', 'create', 'print', 'export'],
  batches: ['view', 'create', 'edit', 'delete'],
  barcode: ['view', 'print'],
  movements: ['view', 'create', 'export'],
  branches: ['view', 'create', 'edit', 'delete'],
  manufacturing: ['view', 'create', 'edit', 'delete'],
  invoices: ['view', 'create', 'delete', 'print', 'export'],
  quotations: ['view', 'create', 'edit', 'delete', 'print'],
  returns: ['view', 'create', 'delete', 'print'],
  crm: ['view', 'create', 'edit', 'delete', 'export'],
  einvoice: ['view', 'create', 'print', 'export'],
  accounting: ['view', 'create', 'edit', 'delete', 'print', 'export'],
  expenses: ['view', 'create', 'edit', 'delete', 'export'],
  banking: ['view', 'create', 'edit', 'delete'],
  currencies: ['view', 'create', 'edit'],
  assets: ['view', 'create', 'edit', 'delete'],
  hr: ['view', 'create', 'edit', 'delete', 'print', 'export'],
  projects: ['view', 'create', 'edit', 'delete'],
  warranty: ['view', 'create', 'edit', 'delete', 'print'],
  rentals: ['view', 'create', 'edit', 'delete', 'print', 'export'],
  reports: ['view', 'print', 'export'],
  alerts: ['view', 'edit', 'delete'],
  settings: ['view', 'edit'],
  users: ['view', 'create', 'edit', 'delete'],
  backups: ['view', 'create', 'export'],
  api: ['view', 'create', 'edit', 'delete'],
  support: ['view', 'create', 'edit'],
};

export function buildActionKey(section: NavSection, action: PermissionAction): string {
  return `${section}:${action}`;
}

export const ALL_ACTION_KEYS: string[] = (Object.keys(SECTION_ACTIONS) as NavSection[]).flatMap(
  (section) => SECTION_ACTIONS[section].map((action) => buildActionKey(section, action))
);

const ALL_ACTION_KEYS_SET = new Set<string>(ALL_ACTION_KEYS);

export function getDefaultActionPermissions(
  role: UserRole,
  enabledSections: NavSection[]
): string[] {
  const allowedActions: Set<PermissionAction> =
    role === 'admin' || role === 'manager'
      ? new Set(['view', 'create', 'edit', 'delete', 'print', 'export'])
      : role === 'cashier'
      ? new Set(['view', 'create', 'print'])
      : new Set(['view', 'print', 'export']);

  const keys: string[] = [];
  for (const section of enabledSections) {
    const actions = SECTION_ACTIONS[section] || ['view'];
    for (const action of actions) {
      if (allowedActions.has(action)) {
        keys.push(buildActionKey(section, action));
      }
    }
  }
  return keys;
}

export function sanitizeActionPermissions(
  raw: string[] | undefined,
  enabledSections: NavSection[],
  allowManagerOnly: boolean
): string[] {
  const allowedSections = new Set<NavSection>(
    allowManagerOnly
      ? enabledSections
      : enabledSections.filter((s) => s !== 'users' && s !== 'api')
  );
  const out = new Set<string>();
  for (const key of raw || []) {
    if (typeof key !== 'string' || !ALL_ACTION_KEYS_SET.has(key)) continue;
    const [section, action] = key.split(':') as [NavSection, PermissionAction];
    if (!allowedSections.has(section)) continue;
    out.add(buildActionKey(section, action));
    // Any non-view action implies view access
    if (action !== 'view') {
      out.add(buildActionKey(section, 'view'));
    }
  }
  // Ensure every enabled section still has at least view if none of its actions were selected
  for (const section of allowedSections) {
    const hasAny = SECTION_ACTIONS[section].some((a) => out.has(buildActionKey(section, a)));
    if (!hasAny) out.add(buildActionKey(section, 'view'));
  }
  return Array.from(out).slice(0, 190);
}

export function deriveSectionsFromActions(
  actionKeys: string[],
  allowManagerOnly: boolean
): NavSection[] {
  const allowed = new Set<NavSection>(allowManagerOnly ? ALL_PERMISSION_IDS : STAFF_PERMISSION_IDS);
  const sections = new Set<NavSection>();
  for (const key of actionKeys) {
    const section = key.split(':')[0] as NavSection;
    if (allowed.has(section)) sections.add(section);
  }
  return Array.from(sections);
}

export function canPerformAction(
  role: UserRole,
  enabledSections: NavSection[],
  actionPermissions: string[] | undefined,
  section: NavSection,
  action: PermissionAction
): boolean {
  if (role === 'admin') return true;
  if (!enabledSections.includes(section)) return false;
  if (Array.isArray(actionPermissions) && actionPermissions.length > 0) {
    return actionPermissions.includes(buildActionKey(section, action));
  }
  // Legacy accounts without explicit actionPermissions fall back to role defaults
  if (role === 'manager') return true;
  if (role === 'viewer') return action === 'view' || action === 'print' || action === 'export';
  // cashier
  return action === 'view' || action === 'create' || action === 'print';
}

