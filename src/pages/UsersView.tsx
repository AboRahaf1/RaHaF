import React, { useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  KeyRound,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { PermissionsChecklist } from '../components/PermissionsChecklist';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  MANAGER_ONLY_PERMISSION_IDS,
  PERMISSION_LABELS,
  PERMISSION_PRESETS,
  getDefaultActionPermissions,
} from '../lib/permissions';
import type { NavSection, UserProfile, UserRole } from '../types';

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'مدير النظام (كامل الصلاحيات)',
  manager: 'مدير حساب / عميل (يمكنه إضافة موظفيه)',
  cashier: 'موظف / كاشير (بيع + باركود + مهام محددة)',
  viewer: 'مشاهد / محاسب (عرض وتقارير فقط)',
};

const ROLE_SHORT: Record<UserRole, string> = {
  admin: 'مدير النظام',
  manager: 'مدير حساب',
  cashier: 'كاشير / موظف',
  viewer: 'مشاهد / محاسب',
};

function summarizePermissions(perms: NavSection[] | undefined, role: UserRole): string {
  const list = perms && perms.length > 0 ? perms : DEFAULT_ROLE_PERMISSIONS[role];
  if (list.length >= ALL_PERMISSIONS.length) return 'كل الصلاحيات';
  if (list.length <= 3) return list.map((id) => PERMISSION_LABELS[id] || id).join(' · ');
  return `${list.slice(0, 3).map((id) => PERMISSION_LABELS[id] || id).join(' · ')} (+${list.length - 3})`;
}

export const UsersView: React.FC = () => {
  const {
    teamUsers,
    activationCodes,
    user,
    isAdmin,
    isManager,
    workspaceId,
    updateUserAccess,
    generateActivationCode,
    deleteActivationCode,
    setPreviewActivationGate,
    pushToast,
  } = useWarehouse();

  const canManageUsers = isAdmin || isManager;

  const [codeLabel, setCodeLabel] = useState('');
  const [isolationMode, setIsolationMode] = useState<'new_client' | 'same_workspace'>(
    isAdmin ? 'new_client' : 'same_workspace'
  );
  const [codeRole, setCodeRole] = useState<Exclude<UserRole, 'admin'>>(
    isAdmin ? 'manager' : 'cashier'
  );
  const [selectedPerms, setSelectedPerms] = useState<NavSection[]>(
    isAdmin ? [...DEFAULT_ROLE_PERMISSIONS.manager] : [...DEFAULT_ROLE_PERMISSIONS.cashier]
  );
  const [selectedActions, setSelectedActions] = useState<string[]>(() =>
    getDefaultActionPermissions(
      isAdmin ? 'manager' : 'cashier',
      isAdmin ? DEFAULT_ROLE_PERMISSIONS.manager : DEFAULT_ROLE_PERMISSIONS.cashier
    )
  );
  const [creating, setCreating] = useState(false);

  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('cashier');
  const [editActive, setEditActive] = useState(true);
  const [editPerms, setEditPerms] = useState<NavSection[]>([]);
  const [editActions, setEditActions] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  if (!canManageUsers) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-10 text-center text-sm text-slate-600 dark:text-slate-400">
        إدارة المستخدمين وأكواد التفعيل متاحة لمدير النظام ومديري الحسابات فقط.
      </div>
    );
  }

  const availableRoleOptions: Array<Exclude<UserRole, 'admin'>> = isAdmin
    ? ['manager', 'cashier', 'viewer']
    : ['cashier', 'viewer'];

  const isAllowedForRole = (id: NavSection, role: UserRole) =>
    (isAdmin && (role === 'admin' || role === 'manager')) ||
    !MANAGER_ONLY_PERMISSION_IDS.includes(id);

  const handleRoleChange = (nextRole: Exclude<UserRole, 'admin'>) => {
    setCodeRole(nextRole);
    const defaults = DEFAULT_ROLE_PERMISSIONS[nextRole].filter((id) =>
      isAllowedForRole(id, nextRole)
    );
    setSelectedPerms([...defaults]);
    setSelectedActions(getDefaultActionPermissions(nextRole, defaults));
  };

  const applyPreset = (presetRole: Exclude<UserRole, 'admin' | 'manager'>, perms: NavSection[]) => {
    const cleaned = perms.filter((id) => isAllowedForRole(id, presetRole));
    setCodeRole(presetRole);
    setSelectedPerms(cleaned);
    setSelectedActions(getDefaultActionPermissions(presetRole, cleaned));
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPerms = selectedPerms.filter((id) => isAllowedForRole(id, codeRole));
    if (cleanedPerms.length === 0) {
      pushToast('اختر صلاحية واحدة على الأقل', 'يرجى تحديد شاشة أو صلاحية واحدة للمستخدم.', 'warning');
      return;
    }
    setCreating(true);
    try {
      const result = await generateActivationCode(
        codeLabel,
        codeRole,
        cleanedPerms,
        isAdmin ? isolationMode : 'same_workspace',
        selectedActions
      );
      setCodeLabel('');
      navigator.clipboard?.writeText(result.code);
    } finally {
      setCreating(false);
    }
  };

  const buildStandaloneUrl = (wsId: string | undefined, label: string) => {
    if (typeof window === 'undefined' || !wsId) return '';
    const params = new URLSearchParams({ client: wsId });
    if (label) params.set('name', label);
    return `${window.location.origin}/?${params.toString()}`;
  };

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    pushToast('تم النسخ', `تم نسخ كود التفعيل: ${code}`, 'info');
  };

  const openEditModal = (u: UserProfile) => {
    setEditingUser(u);
    setEditRole(u.role);
    setEditActive(u.active);
    const existingPerms =
      u.permissions && u.permissions.length > 0
        ? u.permissions
        : DEFAULT_ROLE_PERMISSIONS[u.role];
    const allowedPerms = existingPerms.filter((id) => isAllowedForRole(id, u.role));
    setEditPerms(allowedPerms);
    setEditActions(
      Array.isArray(u.actionPermissions) && u.actionPermissions.length > 0
        ? u.actionPermissions.filter((k) => isAllowedForRole(k.split(':')[0] as NavSection, u.role))
        : getDefaultActionPermissions(u.role, allowedPerms)
    );
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const cleanedPerms = editPerms.filter((id) => isAllowedForRole(id, editRole));
    if (cleanedPerms.length === 0) {
      pushToast('اختر صلاحية واحدة على الأقل', 'يجب إتاحة شاشة واحدة على الأقل للمستخدم.', 'warning');
      return;
    }
    setSavingEdit(true);
    try {
      await updateUserAccess(editingUser.uid, {
        role: editRole,
        active: editActive,
        permissions: cleanedPerms,
        actionPermissions: editActions,
      });
      setEditingUser(null);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAdmin ? 'المستخدمون وأكواد التفعيل' : 'إدارة موظفيك وصلاحياتهم'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isAdmin
              ? 'أصدر أكواد تفعيل للعملاء ومديري الحسابات وحدد صلاحيات كل مستخدم بدقة'
              : 'أضف مستخدمين خاصين بمخزنك، حدد الشاشات المسموح بها لكل موظف، وفعّلهم بكود فوري'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isAdmin && workspaceId && (
            <PWAInstallButton
              compact
              customUrl={buildStandaloneUrl(workspaceId, '')}
              label="رابط الموبايل الخاص بمخزنك"
              modalTitle="تطبيق الموبايل المرتبط بمخزنك"
              modalSubtitle="مرتبط بمساحتك المستقلة فقط دون أي عملاء آخرين"
            />
          )}
          {isAdmin && (
            <button
              onClick={() => setPreviewActivationGate(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#231D32]"
            >
              <Eye className="h-4 w-4 text-accent" />
              معاينة شاشة كود التفعيل للعميل
            </button>
          )}
        </div>
      </div>

      {/* Workspace Isolation Status Card */}
      <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
        <span>
          {isAdmin
            ? 'كل عميل مستقل جديد يُنشأ له مخزن وقاعدة بيانات منفصلة تماماً عن البرنامج الرئيسي وعن باقي العملاء.'
            : 'مخزنك مستقل بالكامل عن البرنامج الرئيسي وعن أي عميل آخر — كل أصنافك وفواتيرك وموظفيك معزولون لك وحدك.'}
        </span>
        <span className="font-mono-num font-bold bg-white/80 dark:bg-[#171321] border border-emerald-300 dark:border-emerald-800 rounded px-2.5 py-1 text-[11px]" dir="ltr">
          ID: {workspaceId || 'main'}
        </span>
      </div>

      {/* Create User / Activation Code with Granular Permissions */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {isAdmin ? 'إنشاء كود تفعيل وتحديد الصلاحيات' : 'إضافة موظف جديد وتحديد صلاحياته'}
          </h2>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          اختر اسم الموظف، نوع الصلاحية الأساسية، ثم حدد الشاشات التي تظهر له. بعد التوليد أرسل له الكود ليُسجّل الدخول بحساب Google من الكمبيوتر أو الموبايل فتُفعَّل له نفس الصلاحيات فوراً.
        </p>

        <form onSubmit={handleGenerate} className="space-y-4">
          {isAdmin && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsolationMode('new_client');
                  handleRoleChange('manager');
                }}
                className={`rounded-xl border p-3 text-right transition cursor-pointer ${
                  isolationMode === 'new_client'
                    ? 'border-accent bg-accent-soft/50 dark:bg-accent/15'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D0B14]'
                }`}
              >
                <span className="block font-bold text-slate-900 dark:text-white">
                  عميل مستقل جديد (موصى به)
                </span>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  مساحة بيانات منفصلة تماماً عن برنامجك وعن باقي العملاء
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsolationMode('same_workspace');
                  handleRoleChange('cashier');
                }}
                className={`rounded-xl border p-3 text-right transition cursor-pointer ${
                  isolationMode === 'same_workspace'
                    ? 'border-accent bg-accent-soft/50 dark:bg-accent/15'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D0B14]'
                }`}
              >
                <span className="block font-bold text-slate-900 dark:text-white">
                  موظف داخل نفس البرنامج الرئيسي
                </span>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  يشارك نفس مخزنك ({workspaceId || 'main'}) بصلاحيات محددة
                </span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAdmin ? 'اسم العميل أو الموظف / ملاحظة' : 'اسم الموظف أو الفرع'}
              </label>
              <input
                value={codeLabel}
                onChange={(e) => setCodeLabel(e.target.value)}
                placeholder={isAdmin ? 'مثال: شركة النور أو أحمد (كاشير)...' : 'مثال: أحمد محمد - كاشير الوردية الصباحية'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                مستوى الصلاحية الأساسي
              </label>
              <select
                value={codeRole}
                onChange={(e) => handleRoleChange(e.target.value as Exclude<UserRole, 'admin'>)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {availableRoleOptions.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick Role Presets */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">قوالب سريعة:</span>
            {PERMISSION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.role, preset.permissions)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-accent hover:text-accent transition cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Individual Permissions Checklist grouped by menu */}
          <PermissionsChecklist
            role={codeRole}
            isAdmin={isAdmin}
            selected={selectedPerms}
            selectedActions={selectedActions}
            onChange={(nextSecs, nextActs) => {
              setSelectedPerms(nextSecs);
              setSelectedActions(nextActs);
            }}
            onRequestManagerRole={() => handleRoleChange('manager')}
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-5 py-2.5 text-xs font-semibold text-white whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {creating ? 'جارٍ الإنشاء...' : 'توليد كود المستخدم والصلاحيات'}
            </button>
          </div>
        </form>

        {/* Activation Codes Table */}
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/70 dark:bg-[#120F1B]">
                <th className="py-2.5 px-3 text-right font-semibold">كود التفعيل</th>
                <th className="py-2.5 px-3 text-right font-semibold">الاسم / الملاحظة</th>
                <th className="py-2.5 px-3 text-right font-semibold">المساحة المستقلة</th>
                <th className="py-2.5 px-3 text-right font-semibold">الصلاحيات المحددة</th>
                <th className="py-2.5 px-3 text-right font-semibold">الحالة</th>
                <th className="py-2.5 px-3 text-left font-semibold">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activationCodes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    لا توجد أكواد تفعيل صادرة بعد.
                  </td>
                </tr>
              ) : (
                activationCodes.map((c) => (
                  <tr key={c.code}>
                    <td className="py-2.5 px-3 font-mono-num font-bold text-accent whitespace-nowrap">
                      {c.code}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                      <span className="block font-medium">{c.label}</span>
                      <span className="text-[11px] text-slate-500">{ROLE_SHORT[c.role]}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-[11px] text-slate-500 whitespace-nowrap" dir="ltr">
                      {c.workspaceId || 'main'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                      {summarizePermissions(c.permissions, c.role)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {c.used ? (
                        <span className="text-slate-500">مستخدم ({c.usedByName || 'مستخدم'})</span>
                      ) : (
                        <span className="text-emerald-600 font-medium">متاح للاستخدام</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-end gap-1">
                        {c.workspaceId && (
                          <PWAInstallButton
                            iconOnly
                            customUrl={buildStandaloneUrl(c.workspaceId, c.label)}
                            label="رابط و QR النسخة المستقلة للعميل"
                            modalTitle={`نسخة مستقلة: ${c.label}`}
                            modalSubtitle={`المساحة: ${c.workspaceId} — الكود: ${c.code}`}
                          />
                        )}
                        <button
                          onClick={() => copyCode(c.code)}
                          title="نسخ الكود"
                          className="p-1.5 rounded text-slate-500 hover:text-accent hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => deleteActivationCode(c.code)}
                          title="حذف / إلغاء الكود"
                          className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Team Members Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] overflow-x-auto">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-accent" />
            {isAdmin ? 'المستخدمون المسجلون' : 'موظفوك المسجلون'} ({teamUsers.length})
          </h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50/70 dark:bg-[#120F1B]">
              <th className="py-3 px-4 text-right font-semibold">المستخدم</th>
              <th className="py-3 px-3 text-right font-semibold">الدور</th>
              <th className="py-3 px-3 text-right font-semibold">الصلاحيات</th>
              <th className="py-3 px-3 text-right font-semibold">الحالة</th>
              <th className="py-3 px-4 text-left font-semibold">إدارة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {teamUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                  لم يسجّل أي موظف دخوله بعد. أصدر كود تفعيل أعلاه وأرسله للموظف للبدء.
                </td>
              </tr>
            ) : (
              teamUsers.map((u) => {
                const isSelf = u.uid === user?.uid;
                const canEditThis =
                  !isSelf && (isAdmin || (isManager && (u.role === 'cashier' || u.role === 'viewer')));
                return (
                  <tr key={u.uid}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-accent shrink-0" />
                        <span>
                          {u.displayName} {isSelf ? '(أنت)' : ''}
                          {u.activationCode && (
                            <span className="block font-mono-num text-[10px] font-normal text-slate-400">
                              {u.activationCode}
                            </span>
                          )}
                        </span>
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {ROLE_SHORT[u.role]}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400">
                      {summarizePermissions(u.permissions, u.role)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <button
                        disabled={!canEditThis}
                        onClick={() =>
                          updateUserAccess(u.uid, {
                            role: u.role,
                            active: !u.active,
                            permissions: u.permissions,
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition disabled:opacity-60 cursor-pointer ${
                          u.active
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                        }`}
                      >
                        {u.active ? 'مفعّل' : 'بانتظار التفعيل'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-left whitespace-nowrap">
                      {canEditThis ? (
                        <button
                          onClick={() => openEditModal(u)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-accent hover:text-accent transition cursor-pointer"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          تعديل الصلاحيات
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Edit User Permissions Modal */}
      {editingUser && (
        <div
          className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
          dir="rtl"
          onClick={() => setEditingUser(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  تعديل صلاحيات {editingUser.displayName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تُطبَّق التعديلات فوراً على جهاز المستخدم دون الحاجة لإعادة تسجيل الدخول
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">الدور الوظيفي</label>
                <select
                  value={editRole}
                  onChange={(e) => {
                    const next = e.target.value as UserRole;
                    setEditRole(next);
                    if (!isAdmin && next !== 'viewer' && next !== 'cashier') return;
                    setEditPerms((prev) => prev.filter((id) => isAllowedForRole(id, next)));
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2"
                >
                  {(isAdmin ? (Object.keys(ROLE_LABELS) as UserRole[]) : availableRoleOptions).map(
                    (r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <label className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 mt-5 cursor-pointer">
                <span>الحساب مفعّل</span>
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
              </label>
            </div>

            <PermissionsChecklist
              role={editRole}
              isAdmin={isAdmin}
              selected={editPerms}
              selectedActions={editActions}
              onChange={(nextSecs, nextActs) => {
                setEditPerms(nextSecs);
                setEditActions(nextActs);
              }}
              onRequestManagerRole={() => setEditRole('manager')}
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-5 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                {savingEdit ? 'جارٍ الحفظ...' : 'حفظ الصلاحيات'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
