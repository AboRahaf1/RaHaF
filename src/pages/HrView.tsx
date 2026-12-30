import React, { useMemo, useState } from 'react';
import {
  BadgeDollarSign,
  Briefcase,
  CalendarOff,
  CheckCircle2,
  Clock,
  Download,
  HandCoins,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { useErpPlus } from '../context/ErpPlusContext';
import { useWarehouse } from '../context/WarehouseContext';
import { formatDateKey } from '../lib/firebase';
import {
  exportAttendanceToExcel,
  exportEmployeesToExcel,
  exportPayrollToExcel,
} from '../lib/exportExcel';
import type { AttendanceStatus, EmployeeStatus, LeaveStatus, LeaveType } from '../types';

const STATUS_LABELS: Record<EmployeeStatus, string> = {
  active: 'نشط',
  on_leave: 'في إجازة',
  terminated: 'منتهي الخدمة',
};

const ATT_LABELS: Record<AttendanceStatus, string> = {
  present: 'حاضر',
  late: 'متأخر',
  absent: 'غائب',
  leave: 'إجازة',
};

const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  annual: 'سنوية',
  sick: 'مرضية',
  unpaid: 'بدون أجر',
  emergency: 'طارئة',
};

const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
  pending: 'قيد المراجعة',
  approved: 'معتمدة',
  rejected: 'مرفوضة',
};

export const HrView: React.FC = () => {
  const { settings, isManager, pushToast } = useWarehouse();
  const { employees, payrollRuns, branches, saveEmployee, deleteEmployee, createPayroll, markPayrollPaid, deletePayroll } = useErp();
  const {
    attendance,
    logAttendance,
    deleteAttendance,
    leaves,
    createLeaveRequest,
    updateLeaveStatus,
    deleteLeaveRequest,
    employeeLoans,
    createEmployeeLoan,
    deductLoanInstallment,
    deleteEmployeeLoan,
  } = useErpPlus();

  const [tab, setTab] = useState<'employees' | 'payroll' | 'attendance' | 'leaves' | 'loans'>('employees');
  const [fullName, setFullName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState('');
  const [hireDate, setHireDate] = useState(formatDateKey());
  const [baseSalary, setBaseSalary] = useState('');
  const [status, setStatus] = useState<EmployeeStatus>('active');
  const [notes, setNotes] = useState('');

  const [selEmpId, setSelEmpId] = useState('');
  const [monthKey, setMonthKey] = useState(formatDateKey().slice(0, 7));
  const [allowances, setAllowances] = useState(0);
  const [deductions, setDeductions] = useState(0);
  const [payNotes, setPayNotes] = useState('');

  const [attEmpId, setAttEmpId] = useState('');
  const [attDate, setAttDate] = useState(formatDateKey());
  const [attStatus, setAttStatus] = useState<AttendanceStatus>('present');
  const [attNotes, setAttNotes] = useState('');

  const [lvEmpId, setLvEmpId] = useState('');
  const [lvType, setLvType] = useState<LeaveType>('annual');
  const [lvStart, setLvStart] = useState(formatDateKey());
  const [lvEnd, setLvEnd] = useState(formatDateKey());
  const [lvReason, setLvReason] = useState('');

  const [lnEmpId, setLnEmpId] = useState('');
  const [lnAmount, setLnAmount] = useState(0);
  const [lnMonthly, setLnMonthly] = useState(0);
  const [lnNotes, setLnNotes] = useState('');

  // Filters
  const [empSearch, setEmpSearch] = useState('');
  const [payMonthFilter, setPayMonthFilter] = useState('');
  const [attMonthFilter, setAttMonthFilter] = useState('');

  const cur = settings.currency || 'ج.م';

  const branchMap = useMemo(() => {
    const map = new Map<string, string>();
    branches.forEach((b) => map.set(b.id, b.name));
    return map;
  }, [branches]);

  const filteredEmployees = useMemo(() => {
    const needle = empSearch.trim().toLowerCase();
    if (!needle) return employees;
    return employees.filter((e) =>
      `${e.fullName} ${e.jobTitle} ${e.department} ${e.phone}`.toLowerCase().includes(needle)
    );
  }, [employees, empSearch]);

  const filteredPayroll = useMemo(
    () => (payMonthFilter ? payrollRuns.filter((p) => p.monthKey === payMonthFilter) : payrollRuns),
    [payrollRuns, payMonthFilter]
  );

  const filteredAttendance = useMemo(
    () => (attMonthFilter ? attendance.filter((a) => a.dateKey.startsWith(attMonthFilter)) : attendance),
    [attendance, attMonthFilter]
  );

  const payrollTotals = useMemo(() => {
    const total = filteredPayroll.reduce((s, p) => s + p.netPay, 0);
    const paid = filteredPayroll.filter((p) => p.status === 'paid').reduce((s, p) => s + p.netPay, 0);
    return { total, paid, pending: total - paid };
  }, [filteredPayroll]);

  const totalSalaries = useMemo(
    () => employees.filter((e) => e.status === 'active').reduce((s, e) => s + e.baseSalary, 0),
    [employees]
  );

  const activeLoansTotal = useMemo(
    () => employeeLoans.filter((l) => l.status === 'active').reduce((s, l) => s + l.remainingAmount, 0),
    [employeeLoans]
  );

  if (!isManager) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-8 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-amber-500 mb-3" />
        <p className="text-sm font-bold">إدارة الموظفين والرواتب متاحة فقط للمدير.</p>
      </div>
    );
  }

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !jobTitle.trim()) {
      pushToast('بيانات ناقصة', 'أدخل اسم الموظف والمسمى الوظيفي.', 'warning');
      return;
    }
    await saveEmployee({
      fullName,
      jobTitle,
      department,
      phone,
      branchId,
      hireDate,
      baseSalary: Number(baseSalary || 0),
      status,
      notes,
    });
    setFullName('');
    setJobTitle('');
    setDepartment('');
    setPhone('');
    setBaseSalary('');
    setNotes('');
  };

  const handleAddPayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === selEmpId);
    if (!emp) {
      pushToast('بيانات ناقصة', 'اختر الموظف أولاً.', 'warning');
      return;
    }
    await createPayroll({ employee: emp, monthKey, allowances, deductions, notes: payNotes });
    setAllowances(0);
    setDeductions(0);
    setPayNotes('');
  };

  const handleLogAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === attEmpId);
    if (!emp) {
      pushToast('بيانات ناقصة', 'اختر الموظف أولاً.', 'warning');
      return;
    }
    await logAttendance({ employeeId: emp.id, employeeName: emp.fullName, dateKey: attDate, status: attStatus, notes: attNotes });
    setAttNotes('');
  };

  const handleCreateLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === lvEmpId);
    if (!emp) {
      pushToast('بيانات ناقصة', 'اختر الموظف أولاً.', 'warning');
      return;
    }
    await createLeaveRequest({
      employeeId: emp.id,
      employeeName: emp.fullName,
      leaveType: lvType,
      startDate: lvStart,
      endDate: lvEnd < lvStart ? lvStart : lvEnd,
      reason: lvReason,
    });
    setLvReason('');
  };

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === lnEmpId);
    if (!emp || lnAmount <= 0) {
      pushToast('بيانات ناقصة', 'اختر الموظف وأدخل مبلغ السلفة.', 'warning');
      return;
    }
    await createEmployeeLoan({
      employeeId: emp.id,
      employeeName: emp.fullName,
      amount: Number(lnAmount),
      monthlyDeduction: Number(lnMonthly || 0),
      notes: lnNotes,
    });
    setLnAmount(0);
    setLnMonthly(0);
    setLnNotes('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">الموظفون النشطون</p>
          <p className="mt-1 text-2xl font-bold font-mono-num">{employees.filter((e) => e.status === 'active').length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">إجمالي الرواتب الشهرية</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-accent">{totalSalaries.toLocaleString('en-US')} {cur}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">طلبات إجازة معلّقة</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-amber-600">{leaves.filter((l) => l.status === 'pending').length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-4">
          <p className="text-xs text-slate-500">إجمالي السلف القائمة</p>
          <p className="mt-1 text-2xl font-bold font-mono-num text-red-600">{activeLoansTotal.toLocaleString('en-US')} {cur}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab('employees')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${tab === 'employees' ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700'}`}>سجل الموظفين ({employees.length})</button>
        <button type="button" onClick={() => setTab('payroll')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${tab === 'payroll' ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700'}`}>الرواتب والأجور ({payrollRuns.length})</button>
        <button type="button" onClick={() => setTab('attendance')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${tab === 'attendance' ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700'}`}>الحضور والانصراف ({attendance.length})</button>
        <button type="button" onClick={() => setTab('leaves')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${tab === 'leaves' ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700'}`}>الإجازات ({leaves.length})</button>
        <button type="button" onClick={() => setTab('loans')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${tab === 'loans' ? 'bg-sidebar text-white' : 'bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-700'}`}>السلف والعهد ({employeeLoans.length})</button>
      </div>

      {tab === 'employees' && (
        <div className="space-y-4">
          <form onSubmit={handleAddEmployee} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2"><Briefcase className="h-4 w-4 text-accent" />إضافة موظف جديد</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="الاسم الكامل *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
              <input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="المسمى الوظيفي *" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
              <input value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="القسم (مبيعات / مخزن)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="رقم الهاتف" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
              <input type="number" min={0} value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} placeholder={`الراتب الأساسي (${cur})`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              <input type="date" value={hireDate} onChange={(e) => setHireDate(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                <option value="">الفرع الرئيسي</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select value={status} onChange={(e) => setStatus(e.target.value as EmployeeStatus)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold"><Plus className="h-4 w-4" />حفظ الموظف</button>
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            <div className="no-print px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={empSearch}
                  onChange={(e) => setEmpSearch(e.target.value)}
                  placeholder="بحث باسم الموظف أو الوظيفة..."
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] pr-8 pl-3 py-1.5 text-xs w-52"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  طباعة
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (filteredEmployees.length === 0) {
                      pushToast('لا توجد بيانات', 'لا يوجد موظفون للتصدير.', 'warning');
                      return;
                    }
                    exportEmployeesToExcel(
                      filteredEmployees.map((emp) => ({
                        fullName: emp.fullName,
                        jobTitle: emp.jobTitle,
                        department: emp.department,
                        branchName: emp.branchId ? branchMap.get(emp.branchId) || 'فرع' : 'الرئيسي',
                        phone: emp.phone,
                        hireDate: emp.hireDate,
                        baseSalary: emp.baseSalary,
                        statusLabel: STATUS_LABELS[emp.status],
                      })),
                      cur
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  تصدير Excel
                </button>
              </div>
            </div>
            {filteredEmployees.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">لا يوجد موظفون مطابقون.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                    <tr><th className="px-4 py-3">الموظف</th><th className="px-4 py-3">الوظيفة</th><th className="px-4 py-3">الهاتف</th><th className="px-4 py-3">الراتب</th><th className="px-4 py-3">الحالة</th><th className="no-print px-4 py-3 text-left">حذف</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredEmployees.map((emp) => (
                      <tr key={emp.id}>
                        <td className="px-4 py-3 font-semibold">{emp.fullName}</td>
                        <td className="px-4 py-3 text-xs">{emp.jobTitle} {emp.department && `— ${emp.department}`}</td>
                        <td className="px-4 py-3 font-mono-num text-xs" dir="ltr">{emp.phone || '—'}</td>
                        <td className="px-4 py-3 font-mono-num font-bold">{emp.baseSalary.toLocaleString('en-US')} {cur}</td>
                        <td className="px-4 py-3 text-xs">{STATUS_LABELS[emp.status]}</td>
                        <td className="no-print px-4 py-3 text-left"><button type="button" onClick={() => deleteEmployee(emp.id)} className="p-1 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'payroll' && (
        <div className="space-y-4">
          <form onSubmit={handleAddPayroll} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2"><BadgeDollarSign className="h-4 w-4 text-accent" />إعداد قسيمة راتب شهرية</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <select value={selEmpId} onChange={(e) => setSelEmpId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                <option value="">اختر الموظف...</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.fullName} ({emp.baseSalary} {cur})</option>)}
              </select>
              <input type="month" value={monthKey} onChange={(e) => setMonthKey(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              <input type="number" min={0} value={allowances || ''} onChange={(e) => setAllowances(Number(e.target.value))} placeholder="بدلات / حوافز" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              <input type="number" min={0} value={deductions || ''} onChange={(e) => setDeductions(Number(e.target.value))} placeholder="خصومات / غياب" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              <input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="ملاحظات" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">إنشاء قسيمة الراتب</button>
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            <div className="no-print px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="month"
                  value={payMonthFilter}
                  onChange={(e) => setPayMonthFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num"
                />
                {payMonthFilter && (
                  <button type="button" onClick={() => setPayMonthFilter('')} className="text-xs text-accent font-semibold">
                    عرض الكل
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  طباعة المسير
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (filteredPayroll.length === 0) {
                      pushToast('لا توجد بيانات', 'لا توجد قسائم رواتب للتصدير.', 'warning');
                      return;
                    }
                    exportPayrollToExcel(
                      filteredPayroll.map((pr) => ({
                        monthKey: pr.monthKey,
                        employeeName: pr.employeeName,
                        baseSalary: pr.baseSalary,
                        allowances: pr.allowances,
                        deductions: pr.deductions,
                        netPay: pr.netPay,
                        statusLabel: pr.status === 'paid' ? 'تم الصرف' : 'مسودة',
                        notes: pr.notes,
                      })),
                      cur
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  تصدير Excel
                </button>
              </div>
            </div>
            {filteredPayroll.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">لا توجد مسيرات رواتب مطابقة.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                    <tr><th className="px-4 py-3">الشهر</th><th className="px-4 py-3">الموظف</th><th className="px-4 py-3">الأساسي</th><th className="px-4 py-3">البدلات</th><th className="px-4 py-3">الخصم</th><th className="px-4 py-3">الصافي</th><th className="px-4 py-3">الحالة</th><th className="no-print px-4 py-3 text-left">إجراءات</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredPayroll.map((pr) => (
                      <tr key={pr.id}>
                        <td className="px-4 py-3 font-mono-num text-xs">{pr.monthKey}</td>
                        <td className="px-4 py-3 font-semibold">{pr.employeeName}</td>
                        <td className="px-4 py-3 font-mono-num">{pr.baseSalary}</td>
                        <td className="px-4 py-3 font-mono-num text-emerald-600">+{pr.allowances}</td>
                        <td className="px-4 py-3 font-mono-num text-red-600">-{pr.deductions}</td>
                        <td className="px-4 py-3 font-mono-num font-bold">{pr.netPay} {cur}</td>
                        <td className="px-4 py-3 text-xs font-bold">{pr.status === 'paid' ? <span className="text-emerald-600">تم الصرف</span> : <span className="text-amber-600">مسودة</span>}</td>
                        <td className="no-print px-4 py-3">
                          <div className="flex items-center justify-end gap-2">
                            {pr.status === 'draft' && (
                              <button type="button" onClick={() => markPayrollPaid(pr)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-xs font-semibold"><CheckCircle2 className="h-3.5 w-3.5" />صرف وإدراج بالمصروفات</button>
                            )}
                            <button type="button" onClick={() => deletePayroll(pr.id)} className="p-1 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 dark:bg-[#13101C] text-xs font-bold">
                    <tr>
                      <td colSpan={5} className="px-4 py-3">
                        الإجمالي (مصروف: {payrollTotals.paid.toLocaleString('en-US')} {cur} · معلق: {payrollTotals.pending.toLocaleString('en-US')} {cur})
                      </td>
                      <td className="px-4 py-3 font-mono-num text-accent">{payrollTotals.total.toLocaleString('en-US')} {cur}</td>
                      <td colSpan={2}></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="space-y-4">
          <form onSubmit={handleLogAttendance} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2"><Clock className="h-4 w-4 text-accent" />تسجيل الحضور والانصراف اليومي</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select value={attEmpId} onChange={(e) => setAttEmpId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                <option value="">اختر الموظف...</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.fullName}</option>)}
              </select>
              <input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              <select value={attStatus} onChange={(e) => setAttStatus(e.target.value as AttendanceStatus)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                {Object.entries(ATT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input value={attNotes} onChange={(e) => setAttNotes(e.target.value)} placeholder="ملاحظة (تأخير / إذن)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">تسجيل</button>
          </form>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            <div className="no-print px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="month"
                  value={attMonthFilter}
                  onChange={(e) => setAttMonthFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#13101C] px-2.5 py-1.5 text-xs font-mono-num"
                />
                {attMonthFilter && (
                  <button type="button" onClick={() => setAttMonthFilter('')} className="text-xs text-accent font-semibold">
                    عرض الكل
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (filteredAttendance.length === 0) {
                    pushToast('لا توجد بيانات', 'لا توجد سجلات حضور للتصدير.', 'warning');
                    return;
                  }
                  exportAttendanceToExcel(
                    filteredAttendance.map((a) => ({
                      dateKey: a.dateKey,
                      employeeName: a.employeeName,
                      statusLabel: ATT_LABELS[a.status],
                      notes: a.notes,
                    }))
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                تصدير Excel
              </button>
            </div>
            {filteredAttendance.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">لا توجد سجلات حضور مطابقة.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                    <tr><th className="px-4 py-3">التاريخ</th><th className="px-4 py-3">الموظف</th><th className="px-4 py-3">الحالة</th><th className="px-4 py-3">ملاحظات</th><th className="no-print px-4 py-3 text-left">حذف</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAttendance.map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-2.5 font-mono-num text-xs">{a.dateKey}</td>
                        <td className="px-4 py-2.5 font-semibold">{a.employeeName}</td>
                        <td className="px-4 py-2.5 text-xs font-bold">{ATT_LABELS[a.status]}</td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">{a.notes || '—'}</td>
                        <td className="no-print px-4 py-2.5 text-left"><button type="button" onClick={() => deleteAttendance(a.id)} className="p-1 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'leaves' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateLeave} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2"><CalendarOff className="h-4 w-4 text-accent" />تسجيل طلب إجازة</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <select value={lvEmpId} onChange={(e) => setLvEmpId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                <option value="">اختر الموظف...</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.fullName}</option>)}
              </select>
              <select value={lvType} onChange={(e) => setLvType(e.target.value as LeaveType)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                {Object.entries(LEAVE_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input type="date" value={lvStart} onChange={(e) => setLvStart(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              <input type="date" value={lvEnd} onChange={(e) => setLvEnd(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              <input value={lvReason} onChange={(e) => setLvReason(e.target.value)} placeholder="السبب" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">إرسال الطلب</button>
          </form>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            {leaves.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">لا توجد طلبات إجازة مسجلة.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                    <tr><th className="px-4 py-3">الموظف</th><th className="px-4 py-3">النوع</th><th className="px-4 py-3">الفترة</th><th className="px-4 py-3">الأيام</th><th className="px-4 py-3">الحالة</th><th className="px-4 py-3 text-left">إجراء</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {leaves.map((lv) => (
                      <tr key={lv.id}>
                        <td className="px-4 py-3 font-semibold">{lv.employeeName}</td>
                        <td className="px-4 py-3 text-xs">{LEAVE_TYPE_LABELS[lv.leaveType]}</td>
                        <td className="px-4 py-3 font-mono-num text-xs">{lv.startDate} → {lv.endDate}</td>
                        <td className="px-4 py-3 font-mono-num font-bold">{lv.daysCount}</td>
                        <td className="px-4 py-3 text-xs font-bold">{LEAVE_STATUS_LABELS[lv.status]}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {lv.status === 'pending' && (
                              <>
                                <button type="button" onClick={() => updateLeaveStatus(lv.id, 'approved')} className="p-1 text-emerald-600" title="اعتماد"><CheckCircle2 className="h-4 w-4" /></button>
                                <button type="button" onClick={() => updateLeaveStatus(lv.id, 'rejected')} className="p-1 text-amber-600" title="رفض"><XCircle className="h-4 w-4" /></button>
                              </>
                            )}
                            <button type="button" onClick={() => deleteLeaveRequest(lv.id)} className="p-1 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'loans' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateLoan} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2"><HandCoins className="h-4 w-4 text-accent" />تسجيل سلفة / عهدة لموظف</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select value={lnEmpId} onChange={(e) => setLnEmpId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm">
                <option value="">اختر الموظف...</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.fullName}</option>)}
              </select>
              <input type="number" min={0} step="0.01" value={lnAmount || ''} onChange={(e) => setLnAmount(Number(e.target.value))} placeholder={`مبلغ السلفة (${cur}) *`} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              <input type="number" min={0} step="0.01" value={lnMonthly || ''} onChange={(e) => setLnMonthly(Number(e.target.value))} placeholder="القسط الشهري" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm font-mono-num" />
              <input value={lnNotes} onChange={(e) => setLnNotes(e.target.value)} placeholder="ملاحظات" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13101C] px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="rounded-lg bg-sidebar text-white px-5 py-2 text-sm font-semibold">حفظ السلفة</button>
          </form>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1A1525] overflow-hidden">
            {employeeLoans.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">لا توجد سلف أو عهد مسجلة.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-[#13101C] text-xs text-slate-500">
                    <tr><th className="px-4 py-3">التاريخ</th><th className="px-4 py-3">الموظف</th><th className="px-4 py-3">قيمة السلفة</th><th className="px-4 py-3">القسط الشهري</th><th className="px-4 py-3">المتبقي</th><th className="px-4 py-3">الحالة</th><th className="px-4 py-3 text-left">إجراء</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {employeeLoans.map((ln) => (
                      <tr key={ln.id}>
                        <td className="px-4 py-3 font-mono-num text-xs">{ln.dateKey}</td>
                        <td className="px-4 py-3 font-semibold">{ln.employeeName}</td>
                        <td className="px-4 py-3 font-mono-num">{ln.amount.toLocaleString('en-US')} {cur}</td>
                        <td className="px-4 py-3 font-mono-num">{ln.monthlyDeduction.toLocaleString('en-US')} {cur}</td>
                        <td className="px-4 py-3 font-mono-num font-bold text-red-600">{ln.remainingAmount.toLocaleString('en-US')} {cur}</td>
                        <td className="px-4 py-3 text-xs font-bold">{ln.status === 'repaid' ? <span className="text-emerald-600">مسددة</span> : <span className="text-amber-600">قائمة</span>}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-2">
                            {ln.status === 'active' && (
                              <button type="button" onClick={() => deductLoanInstallment(ln)} className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-xs font-semibold">خصم قسط</button>
                            )}
                            <button type="button" onClick={() => deleteEmployeeLoan(ln.id)} className="p-1 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
