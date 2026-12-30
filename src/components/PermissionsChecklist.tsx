import React, { useMemo, useState } from 'react';
import { Lock, Search } from 'lucide-react';
import {
  ACTION_LABELS,
  ALL_PERMISSIONS,
  MANAGER_ONLY_PERMISSION_IDS,
  PERMISSION_GROUPS,
  SECTION_ACTIONS,
  buildActionKey,
  type PermissionItem,
} from '../lib/permissions';
import type { NavSection, PermissionAction, UserRole } from '../types';

const PERM_MAP = new Map<NavSection, PermissionItem>(
  ALL_PERMISSIONS.map((p) => [p.id, p])
);

const MANAGER_ONLY_SET = new Set<NavSection>(MANAGER_ONLY_PERMISSION_IDS);

interface PermissionsChecklistProps {
  role: UserRole;
  isAdmin: boolean;
  selected: NavSection[];
  selectedActions: string[];
  onChange: (nextSections: NavSection[], nextActions: string[]) => void;
  onRequestManagerRole?: () => void;
}

export const PermissionsChecklist: React.FC<PermissionsChecklistProps> = ({
  role,
  isAdmin,
  selected,
  selectedActions,
  onChange,
  onRequestManagerRole,
}) => {
  const [query, setQuery] = useState('');

  const canAssignManagerOnly = isAdmin && (role === 'admin' || role === 'manager');
  const q = query.trim().toLowerCase();

  const isLocked = (id: NavSection) =>
    !canAssignManagerOnly && MANAGER_ONLY_SET.has(id);

  const selectableIds = useMemo(
    () => ALL_PERMISSIONS.map((p) => p.id).filter((id) => !isLocked(id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canAssignManagerOnly]
  );

  const sectionSet = useMemo(() => new Set(selected), [selected]);
  const actionSet = useMemo(() => new Set(selectedActions), [selectedActions]);

  const emit = (nextSectionsSet: Set<NavSection>, nextActionsSet: Set<string>) => {
    onChange(Array.from(nextSectionsSet), Array.from(nextActionsSet));
  };

  const toggleSection = (id: NavSection) => {
    if (isLocked(id)) return;
    const nextSections = new Set(sectionSet);
    const nextActions = new Set(actionSet);
    const secActions = SECTION_ACTIONS[id] || ['view'];
    if (nextSections.has(id)) {
      nextSections.delete(id);
      for (const a of secActions) nextActions.delete(buildActionKey(id, a));
    } else {
      nextSections.add(id);
      for (const a of secActions) nextActions.add(buildActionKey(id, a));
    }
    emit(nextSections, nextActions);
  };

  const toggleAction = (id: NavSection, action: PermissionAction) => {
    if (isLocked(id)) return;
    const nextSections = new Set(sectionSet);
    const nextActions = new Set(actionSet);
    const key = buildActionKey(id, action);

    if (action === 'view') {
      if (nextActions.has(key)) {
        // Removing view turns off the whole section
        nextSections.delete(id);
        for (const a of SECTION_ACTIONS[id] || ['view']) {
          nextActions.delete(buildActionKey(id, a));
        }
      } else {
        nextSections.add(id);
        nextActions.add(key);
      }
    } else if (nextActions.has(key)) {
      nextActions.delete(key);
    } else {
      // Enabling any non-view action also enables view
      nextSections.add(id);
      nextActions.add(buildActionKey(id, 'view'));
      nextActions.add(key);
    }
    emit(nextSections, nextActions);
  };

  const selectAllFull = () => {
    const nextSections = new Set<NavSection>(selectableIds);
    const nextActions = new Set<string>();
    for (const id of selectableIds) {
      for (const a of SECTION_ACTIONS[id] || ['view']) {
        nextActions.add(buildActionKey(id, a));
      }
    }
    emit(nextSections, nextActions);
  };

  const selectViewOnly = () => {
    const nextSections = new Set<NavSection>(selectableIds);
    const nextActions = new Set<string>();
    for (const id of selectableIds) {
      nextActions.add(buildActionKey(id, 'view'));
    }
    emit(nextSections, nextActions);
  };

  const clearAll = () => {
    onChange([], []);
  };

  const toggleGroup = (ids: NavSection[]) => {
    const allowed = ids.filter((id) => !isLocked(id));
    if (allowed.length === 0) return;
    const allChecked = allowed.every((id) => sectionSet.has(id));
    const nextSections = new Set(sectionSet);
    const nextActions = new Set(actionSet);
    if (allChecked) {
      for (const id of allowed) {
        nextSections.delete(id);
        for (const a of SECTION_ACTIONS[id] || ['view']) {
          nextActions.delete(buildActionKey(id, a));
        }
      }
    } else {
      for (const id of allowed) {
        nextSections.add(id);
        for (const a of SECTION_ACTIONS[id] || ['view']) {
          nextActions.add(buildActionKey(id, a));
        }
      }
    }
    emit(nextSections, nextActions);
  };

  const visibleGroups = useMemo(
    () =>
      PERMISSION_GROUPS.map((group) => {
        const items = group.items
          .map((id) => PERM_MAP.get(id))
          .filter((p): p is PermissionItem => Boolean(p))
          .filter(
            (p) =>
              !q ||
              p.label.toLowerCase().includes(q) ||
              p.description.toLowerCase().includes(q) ||
              group.label.toLowerCase().includes(q)
          );
        return { ...group, perms: items };
      }).filter((g) => g.perms.length > 0),
    [q]
  );

  const activeSelectedCount = selected.filter((id) => !isLocked(id)).length;
  const totalSelectedActions = Array.from(actionSet).filter((k) => {
    const sec = k.split(':')[0] as NavSection;
    return !isLocked(sec);
  }).length;

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#120F1B] p-2.5">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن صلاحية معينة..."
            className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D0B14] pr-8 pl-2.5 py-1.5 text-xs focus:outline-none focus:border-accent"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            الشاشات: <span className="font-mono-num text-accent">{activeSelectedCount}</span>/
            <span className="font-mono-num">{selectableIds.length}</span> · الإجراءات:{' '}
            <span className="font-mono-num text-accent">{totalSelectedActions}</span>
          </span>
          <button
            type="button"
            onClick={selectAllFull}
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-2.5 py-1 font-medium text-slate-700 dark:text-slate-200 hover:border-accent hover:text-accent cursor-pointer"
          >
            تحديد الكل
          </button>
          <button
            type="button"
            onClick={selectViewOnly}
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-2.5 py-1 font-medium text-slate-700 dark:text-slate-200 hover:border-accent hover:text-accent cursor-pointer"
          >
            عرض فقط
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#171321] px-2.5 py-1 font-medium text-slate-500 hover:border-red-400 hover:text-red-500 cursor-pointer"
          >
            إلغاء الكل
          </button>
        </div>
      </div>

      {/* Grouped Individual Section + Action Checkboxes */}
      {visibleGroups.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500">لا توجد صلاحيات مطابقة للبحث.</p>
      ) : (
        <div className="space-y-3">
          {visibleGroups.map((group) => {
            const allowedInGroup = group.perms.map((p) => p.id).filter((id) => !isLocked(id));
            const checkedInGroup = allowedInGroup.filter((id) => sectionSet.has(id)).length;
            const allCheckedInGroup =
              allowedInGroup.length > 0 && checkedInGroup === allowedInGroup.length;
            const someCheckedInGroup =
              checkedInGroup > 0 && checkedInGroup < allowedInGroup.length;

            return (
              <div
                key={group.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#120F1B] overflow-hidden"
              >
                <label
                  className={`flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-[#1A1525] ${
                    allowedInGroup.length > 0 ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={allCheckedInGroup}
                      disabled={allowedInGroup.length === 0}
                      ref={(el) => {
                        if (el) el.indeterminate = someCheckedInGroup;
                      }}
                      onChange={() => toggleGroup(group.perms.map((p) => p.id))}
                      className="h-4 w-4 shrink-0 rounded accent-[var(--accent)]"
                    />
                    <span>{group.label}</span>
                  </span>
                  <span className="font-mono-num text-[10px] font-semibold text-slate-500">
                    {checkedInGroup} / {allowedInGroup.length}
                  </span>
                </label>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {group.perms.map((perm) => {
                    const locked = isLocked(perm.id);
                    const secChecked = !locked && sectionSet.has(perm.id);
                    const actions = SECTION_ACTIONS[perm.id] || ['view'];

                    return (
                      <div
                        key={perm.id}
                        className={`px-3 py-2.5 text-xs transition space-y-2 ${
                          locked
                            ? 'opacity-60 bg-slate-50/60 dark:bg-[#0D0B14]/60'
                            : secChecked
                            ? 'bg-accent-soft/25 dark:bg-accent/10'
                            : 'hover:bg-slate-50 dark:hover:bg-[#1A1525]'
                        }`}
                      >
                        <label
                          className={`flex items-start gap-2.5 ${
                            locked ? 'cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={secChecked}
                            disabled={locked}
                            onChange={() => toggleSection(perm.id)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--accent)]"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                              <span>{perm.label}</span>
                              {locked && (
                                <span
                                  title="تتطلب دور مدير حساب بسبب حماية البيانات في قاعدة البيانات"
                                  className="inline-flex items-center gap-0.5 rounded bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:text-slate-300 shrink-0"
                                >
                                  <Lock className="h-2.5 w-2.5" />
                                  تتطلب مدير
                                </span>
                              )}
                            </span>
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                              {perm.description}
                            </span>
                          </span>
                        </label>

                        {/* Individual action checkboxes for this permission */}
                        <div className="pr-6 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                          {actions.map((action) => {
                            const key = buildActionKey(perm.id, action);
                            const actionChecked = !locked && actionSet.has(key);
                            return (
                              <label
                                key={key}
                                className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                                  locked
                                    ? 'cursor-not-allowed text-slate-400'
                                    : actionChecked
                                    ? 'cursor-pointer text-slate-900 dark:text-white'
                                    : 'cursor-pointer text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={actionChecked}
                                  disabled={locked}
                                  onChange={() => toggleAction(perm.id, action)}
                                  className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                                />
                                <span>{ACTION_LABELS[action]}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!canAssignManagerOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            الصلاحيات الحساسة الخمس (المستخدمون، API، الموظفون، البنوك، النسخ الاحتياطي) تتطلب دور «مدير حساب» لحماية البيانات.
          </span>
          {isAdmin && onRequestManagerRole && (
            <button
              type="button"
              onClick={onRequestManagerRole}
              className="font-semibold text-accent hover:underline cursor-pointer"
            >
              تغيير الدور لـ «مدير حساب» لإتاحة كل الـ 31 صلاحية
            </button>
          )}
        </div>
      )}
    </div>
  );
};
