import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Headphones, Search, Send } from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { exportSupportTicketsToExcel } from '../lib/exportExcel';
import type { TicketCategory, TicketPriority, TicketStatus } from '../types';

export const SupportView: React.FC = () => {
  const { supportTickets, isAdmin, createSupportTicket, replySupportTicket, pushToast } = useWarehouse();

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<TicketCategory>('technical');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TicketPriority>('all');

  const [replyDrafts, setReplyDrafts] = useState<Record<string, { status: TicketStatus; reply: string }>>({});

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return supportTickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.message.toLowerCase().includes(q) ||
        t.ownerName.toLowerCase().includes(q)
      );
    });
  }, [supportTickets, search, statusFilter, priorityFilter]);

  const handleExport = () => {
    if (filteredTickets.length === 0) {
      pushToast('لا توجد بيانات', 'لا توجد تذاكر دعم مطابقة للتصدير.', 'warning');
      return;
    }
    exportSupportTicketsToExcel(
      filteredTickets.map((t) => ({
        subject: t.subject,
        category: t.category,
        priorityLabel: t.priority === 'high' ? 'عاجلة' : t.priority === 'medium' ? 'متوسطة' : 'عادية',
        statusLabel: t.status === 'resolved' ? 'تم الحل' : t.status === 'in_progress' ? 'قيد المتابعة' : 'مفتوحة',
        ownerName: t.ownerName,
        message: t.message,
        reply: t.reply || '',
      }))
    );
    pushToast('تم التصدير', 'تم تنزيل سجل تذاكر الدعم بصيغة Excel.', 'success');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setSubmitting(true);
    try {
      await createSupportTicket({ subject, category, priority, message });
      setSubject('');
      setMessage('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          الدعم الفني المباشر على مدار الساعة
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          افتح تذكرة دعم مباشر لربط الطابعات، قارئات الباركود، النسخ الاحتياطي، أو أي استفسار تقني
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-5 space-y-3.5 text-xs"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Headphones className="h-4 w-4 text-accent" />
            فتح تذكرة دعم جديدة
          </h2>
          <div>
            <label className="block text-slate-500 mb-1">عنوان الطلب</label>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="مثال: مشكلة في ربط طابعة حرارية 80mm"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-slate-500 mb-1">القسم</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-2"
              >
                <option value="technical">دعم فني عام</option>
                <option value="printer">الطابعات والفواتير</option>
                <option value="barcode">قارئ الباركود</option>
                <option value="security">الحماية والصلاحيات</option>
                <option value="billing">التقارير والحسابات</option>
                <option value="other">أخرى</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">الأولوية</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-2"
              >
                <option value="low">عادية</option>
                <option value="medium">متوسطة</option>
                <option value="high">عاجلة</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-slate-500 mb-1">تفاصيل المشكلة</label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="اشرح ما يحدث معك وسنرد عليك في أسرع وقت..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-sm font-medium text-white disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {submitting ? 'جارٍ الإرسال...' : 'إرسال طلب الدعم'}
          </button>
        </form>

        <div className="lg:col-span-3 space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-3 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث في التذاكر..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] pr-8 pl-3 py-1.5 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | TicketStatus)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5 text-xs"
            >
              <option value="all">كل الحالات</option>
              <option value="open">مفتوحة</option>
              <option value="in_progress">قيد المتابعة</option>
              <option value="resolved">تم الحل</option>
            </select>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | TicketPriority)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5 text-xs"
            >
              <option value="all">كل الأولويات</option>
              <option value="high">عاجلة</option>
              <option value="medium">متوسطة</option>
              <option value="low">عادية</option>
            </select>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </button>
          </div>

          {filteredTickets.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171321] p-10 text-center text-xs text-slate-500">
              لا توجد تذاكر دعم فني مطابقة.
            </div>
          ) : (
            filteredTickets.map((t) => {
              const draft = replyDrafts[t.id] || { status: t.status, reply: t.reply };
              return (
                <div
                  key={t.id}
                  className={`rounded-xl border bg-white dark:bg-[#171321] p-4 space-y-2.5 ${
                    t.subject.includes('كود تفعيل') && t.status !== 'resolved'
                      ? 'border-amber-300 dark:border-amber-800'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                      <span>{t.subject}</span>
                      {t.subject.includes('كود تفعيل') && t.status !== 'resolved' && (
                        <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                          · طلب تفعيل جديد
                        </span>
                      )}
                    </h3>
                    <span className="text-xs font-medium text-slate-500">
                      {t.status === 'resolved'
                        ? 'تم الحل'
                        : t.status === 'in_progress'
                        ? 'قيد المتابعة'
                        : 'مفتوحة'}{' '}
                      · {t.priority === 'high' ? 'عاجلة' : t.priority === 'medium' ? 'متوسطة' : 'عادية'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{t.message}</p>
                  <p className="text-[11px] text-slate-400">بواسطة: {t.ownerName}</p>

                  {t.reply && !isAdmin && (
                    <div className="rounded-lg bg-slate-50 dark:bg-[#0D0B14] border border-slate-200 dark:border-slate-700 p-3 text-xs">
                      <p className="font-semibold text-accent mb-1">رد الدعم الفني:</p>
                      <p className="text-slate-700 dark:text-slate-200">{t.reply}</p>
                    </div>
                  )}

                  {isAdmin && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <div className="flex gap-2">
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setReplyDrafts({
                              ...replyDrafts,
                              [t.id]: { ...draft, status: e.target.value as TicketStatus },
                            })
                          }
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-2.5 py-1.5 text-xs"
                        >
                          <option value="open">مفتوحة</option>
                          <option value="in_progress">قيد المتابعة</option>
                          <option value="resolved">تم الحل</option>
                        </select>
                        <input
                          value={draft.reply}
                          onChange={(e) =>
                            setReplyDrafts({
                              ...replyDrafts,
                              [t.id]: { ...draft, reply: e.target.value },
                            })
                          }
                          placeholder="اكتب رد الدعم الفني..."
                          className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D0B14] px-3 py-1.5 text-xs"
                        />
                        <button
                          onClick={() => replySupportTicket(t.id, draft.status, draft.reply)}
                          className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white"
                        >
                          حفظ
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
