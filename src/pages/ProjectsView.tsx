import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  FolderKanban,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import { exportProjectsToExcel } from '../lib/exportExcel';
import type {
  ProjectStatus,
  ProjectTaskPriority,
  ProjectTaskStatus,
} from '../types';

const PROJ_STATUS_LABELS: Record<ProjectStatus, string> = {
  planned: 'مخطط',
  active: 'نشط',
  on_hold: 'معلّق',
  completed: 'مكتمل',
};

const PRIORITY_META: Record<ProjectTaskPriority, { label: string; cls: string }> = {
  low: { label: 'منخفضة', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  medium: { label: 'متوسطة', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  high: { label: 'عاجلة', cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
};

const TASK_COLS: Array<{ id: ProjectTaskStatus; label: string }> = [
  { id: 'todo', label: 'قيد الانتظار' },
  { id: 'in_progress', label: 'جارٍ التنفيذ' },
  { id: 'done', label: 'مكتمل' },
];

export const ProjectsView: React.FC = () => {
  const { settings, isManager, pushToast } = useWarehouse();
  const {
    projects,
    projectTasks,
    contacts,
    saveProject,
    deleteProject,
    saveProjectTask,
    updateTaskStatus,
    deleteProjectTask,
  } = useErp();

  const cur = settings.currency || 'ج.م';

  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [projSearch, setProjSearch] = useState('');
  const [projStatusFilter, setProjStatusFilter] = useState<'all' | ProjectStatus>('all');

  const filteredProjects = useMemo(() => {
    const q = projSearch.trim().toLowerCase();
    return projects.filter((p) => {
      if (projStatusFilter !== 'all' && p.status !== projStatusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.clientName || '').toLowerCase().includes(q) ||
        (p.managerName || '').toLowerCase().includes(q)
      );
    });
  }, [projects, projSearch, projStatusFilter]);

  const activeProject =
    filteredProjects.find((p) => p.id === selectedProjectId) || filteredProjects[0] || projects[0] || null;

  // Project form
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [budget, setBudget] = useState('');
  const [managerName, setManagerName] = useState('');
  const [endDate, setEndDate] = useState(formatDateKey());

  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [assigneeName, setAssigneeName] = useState('');
  const [priority, setPriority] = useState<ProjectTaskPriority>('medium');
  const [dueDate, setDueDate] = useState(formatDateKey());

  const activeTasks = useMemo(
    () => (activeProject ? projectTasks.filter((t) => t.projectId === activeProject.id) : []),
    [projectTasks, activeProject]
  );

  const progressPct = useMemo(() => {
    if (activeTasks.length === 0) return 0;
    const done = activeTasks.filter((t) => t.status === 'done').length;
    return Math.round((done / activeTasks.length) * 100);
  }, [activeTasks]);

  const handleExportProjects = () => {
    if (filteredProjects.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد مشاريع مطابقة للتصدير.', 'warning');
      return;
    }
    exportProjectsToExcel(
      filteredProjects.map((p) => {
        const pTasks = projectTasks.filter((t) => t.projectId === p.id);
        const done = pTasks.filter((t) => t.status === 'done').length;
        const pct = pTasks.length ? Math.round((done / pTasks.length) * 100) : 0;
        return {
          name: p.name,
          clientName: p.clientName || '',
          managerName: p.managerName || '',
          statusLabel: PROJ_STATUS_LABELS[p.status],
          budget: p.budget,
          actualCost: p.actualCost,
          endDate: p.endDate,
          tasksTotal: pTasks.length,
          tasksDone: done,
          progressPct: pct,
        };
      }),
      cur
    );
    pushToast('تم التصدير', 'تم تنزيل سجل المشاريع بصيغة Excel.', 'success');
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      pushToast('بيانات ناقصة', 'أدخل اسم المشروع.', 'warning');
      return;
    }
    try {
      await saveProject({
        name,
        clientName,
        budget: Number(budget) || 0,
        actualCost: 0,
        startDate: formatDateKey(),
        endDate,
        status: 'active',
        managerName,
        notes: '',
      });
      setName('');
      setClientName('');
      setBudget('');
      setManagerName('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر إنشاء المشروع.', 'critical');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !taskTitle.trim()) {
      pushToast('بيانات ناقصة', 'اختر مشروعاً وأدخل عنوان المهمة.', 'warning');
      return;
    }
    try {
      await saveProjectTask({
        projectId: activeProject.id,
        title: taskTitle,
        assigneeName,
        priority,
        status: 'todo',
        dueDate,
      });
      setTaskTitle('');
      setAssigneeName('');
    } catch (err) {
      pushToast('خطأ', err instanceof Error ? err.message : 'تعذر إضافة المهمة.', 'critical');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <datalist id="projects-crm-contacts">
        {contacts.map((c) => (
          <option key={c.id} value={c.name} />
        ))}
      </datalist>

      {/* Projects list */}
      <div className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FolderKanban className="h-4 w-4 text-accent" />
            المشاريع ({filteredProjects.length})
          </h2>
          <button
            type="button"
            onClick={handleExportProjects}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-[11px] font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={projSearch}
              onChange={(e) => setProjSearch(e.target.value)}
              placeholder="بحث مشروع أو عميل..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] pr-8 pl-2.5 py-1.5 text-xs"
            />
          </div>
          <select
            value={projStatusFilter}
            onChange={(e) => setProjStatusFilter(e.target.value as 'all' | ProjectStatus)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs"
          >
            <option value="all">كل الحالات</option>
            {Object.entries(PROJ_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>

        {filteredProjects.length === 0 ? (
          <p className="text-xs text-slate-500">لا توجد مشاريع مطابقة.</p>
        ) : (
          <div className="space-y-2">
            {filteredProjects.map((p) => {
              const sel = activeProject?.id === p.id;
              const pTasks = projectTasks.filter((t) => t.projectId === p.id);
              const done = pTasks.filter((t) => t.status === 'done').length;
              const pct = pTasks.length ? Math.round((done / pTasks.length) * 100) : 0;
              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedProjectId(p.id)}
                  className={`rounded-lg border p-3 cursor-pointer transition space-y-1.5 ${
                    sel
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{p.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {p.clientName || 'مشروع داخلي'} · {PROJ_STATUS_LABELS[p.status]}
                      </p>
                    </div>
                    {isManager && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteProject(p.id);
                        }}
                        className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500">
                    <span>الميزانية: {p.budget.toLocaleString('en-US')} {cur}</span>
                    <span>{pct}%</span>
                  </div>
                  <progress
                    value={pct}
                    max={100}
                    className="w-full h-1.5 rounded-full overflow-hidden accent-indigo-600"
                  />
                </div>
              );
            })}
          </div>
        )}

        {isManager && (
          <form onSubmit={handleAddProject} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">مشروع جديد</p>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم المشروع *" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-xs" />
            <input list="projects-crm-contacts" value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="العميل" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min="0" step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder={`الميزانية (${cur})`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num" />
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num" />
            </div>
            <input value={managerName} onChange={(e) => setManagerName(e.target.value)} placeholder="مدير المشروع" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-xs" />
            <button type="submit" className="w-full rounded-lg bg-sidebar text-white py-2 text-xs font-semibold hover:opacity-90">
              إنشاء المشروع
            </button>
          </form>
        )}
      </div>

      {/* Kanban / Task board */}
      <div className="print-area lg:col-span-2 space-y-4">
        {!activeProject ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A1525] p-12 text-center space-y-2">
            <FolderKanban className="h-10 w-10 mx-auto text-slate-400" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">أنشئ مشروعاً لإدارة المهام والجدول الزمني</p>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{activeProject.name}</h3>
                  <p className="text-xs text-slate-500">
                    {activeProject.clientName || 'مشروع داخلي'} · تسليم متوقع: <span className="font-mono-num">{activeProject.endDate}</span> · الميزانية: <span className="font-mono-num">{activeProject.budget.toLocaleString('en-US')} {cur}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 font-mono-num">
                    <CheckCircle2 className="h-4 w-4" />
                    الإنجاز {progressPct}%
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    طباعة
                  </button>
                </div>
              </div>

              <form onSubmit={handleAddTask} className="no-print grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="مهمة جديدة *" className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-1.5 text-xs" />
                <input value={assigneeName} onChange={(e) => setAssigneeName(e.target.value)} placeholder="المسؤول" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2.5 py-1.5 text-xs" />
                <select value={priority} onChange={(e) => setPriority(e.target.value as ProjectTaskPriority)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-2 py-1.5 text-xs">
                  <option value="low">منخفضة</option>
                  <option value="medium">متوسطة</option>
                  <option value="high">عاجلة</option>
                </select>
                <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-sidebar text-white px-3 py-1.5 text-xs font-semibold hover:opacity-90">
                  <Plus className="h-3.5 w-3.5" />
                  إضافة مهمة
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {TASK_COLS.map((col) => {
                const colTasks = activeTasks.filter((t) => t.status === col.id);
                return (
                  <div key={col.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#13101C] p-3 space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">{col.label}</h4>
                      <span className="text-[11px] font-mono-num text-slate-500">{colTasks.length}</span>
                    </div>
                    {colTasks.length === 0 ? (
                      <p className="text-[11px] text-slate-400 text-center py-6">لا توجد مهام</p>
                    ) : (
                      colTasks.map((t) => {
                        const pr = PRIORITY_META[t.priority];
                        return (
                          <div key={t.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-3 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">{t.title}</p>
                              {isManager && (
                                <button type="button" onClick={() => deleteProjectTask(t.id)} className="no-print text-slate-400 hover:text-red-500">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-1 text-[11px]">
                              <span className={`rounded px-1.5 py-0.5 font-semibold ${pr.cls}`}>{pr.label}</span>
                              <span className="text-slate-500 truncate">{t.assigneeName || 'غير محدد'}</span>
                            </div>
                            <select
                              value={t.status}
                              onChange={(e) => updateTaskStatus(t.id, e.target.value as ProjectTaskStatus)}
                              className="no-print w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2 py-1 text-[11px]"
                            >
                              <option value="todo">قيد الانتظار</option>
                              <option value="in_progress">جارٍ التنفيذ</option>
                              <option value="done">مكتمل</option>
                            </select>
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
