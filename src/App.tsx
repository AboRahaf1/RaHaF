import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Banknote,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarClock,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CloudUpload,
  Code2,
  Coins,
  Factory,
  FileText,
  FolderKanban,
  Headphones,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Package,
  ReceiptText,
  RotateCcw,
  ScanBarcode,
  Search,
  Settings,
  ShoppingCart,
  Sun,
  Users,
  Users2,
  Warehouse,
  Wrench,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { CommandPalette } from './components/CommandPalette';
import { WarehouseProvider, useWarehouse } from './context/WarehouseContext';
import { ErpProvider } from './context/ErpContext';
import { ErpPlusProvider } from './context/ErpPlusContext';
import type { NavSection } from './types';
import { LoginView } from './pages/LoginView';
import { DashboardView } from './pages/DashboardView';
import { InventoryView } from './pages/InventoryView';
import { POSView } from './pages/POSView';
import { BarcodeCenterView } from './pages/BarcodeCenterView';
import { InvoicesView } from './pages/InvoicesView';
import { QuotationsView } from './pages/QuotationsView';
import { ReturnsView } from './pages/ReturnsView';
import { MovementsView } from './pages/MovementsView';
import { ReportsView } from './pages/ReportsView';
import { AlertsView } from './pages/AlertsView';
import { BackupsView } from './pages/BackupsView';
import { UsersView } from './pages/UsersView';
import { ApiIntegrationView } from './pages/ApiIntegrationView';
import { CrmView } from './pages/CrmView';
import { ExpensesView } from './pages/ExpensesView';
import { AccountingView } from './pages/AccountingView';
import { EInvoiceView } from './pages/EInvoiceView';
import { BankingView } from './pages/BankingView';
import { CurrenciesView } from './pages/CurrenciesView';
import { AssetsView } from './pages/AssetsView';
import { HrView } from './pages/HrView';
import { ProjectsView } from './pages/ProjectsView';
import { BranchesView } from './pages/BranchesView';
import { ManufacturingView } from './pages/ManufacturingView';
import { SupportView } from './pages/SupportView';
import { SettingsView } from './pages/SettingsView';
import { ShiftsView } from './pages/ShiftsView';
import { StocktakingView } from './pages/StocktakingView';
import { BatchesView } from './pages/BatchesView';
import { PricingLoyaltyView } from './pages/PricingLoyaltyView';
import { WarrantyView } from './pages/WarrantyView';
import { RentalsView } from './pages/RentalsView';

type MergedMenuId =
  | 'overview'
  | 'sales_pos'
  | 'inventory_hub'
  | 'commerce_hub'
  | 'finance_hub'
  | 'operations_hub'
  | 'reports_hub'
  | 'system_hub';

interface MergedMenuDef {
  id: MergedMenuId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavSection[];
}

const MERGED_MENUS: MergedMenuDef[] = [
  { id: 'overview', label: 'لوحة التحكم', icon: LayoutDashboard, items: ['dashboard'] },
  { id: 'sales_pos', label: 'نقطة البيع والكاشير', icon: ShoppingCart, items: ['pos', 'shifts', 'loyalty'] },
  { id: 'inventory_hub', label: 'المخزون والباركود', icon: Package, items: ['inventory', 'stocktaking', 'batches', 'barcode', 'movements', 'branches', 'manufacturing'] },
  { id: 'commerce_hub', label: 'المبيعات والمشتريات', icon: FileText, items: ['invoices', 'quotations', 'returns', 'crm', 'einvoice'] },
  { id: 'finance_hub', label: 'المالية والمحاسبة', icon: BookOpen, items: ['accounting', 'expenses', 'banking', 'currencies', 'assets'] },
  { id: 'operations_hub', label: 'الموارد والعمليات', icon: Briefcase, items: ['hr', 'projects', 'warranty', 'rentals'] },
  { id: 'reports_hub', label: 'التقارير والتنبيهات', icon: BarChart3, items: ['reports', 'alerts'] },
  { id: 'system_hub', label: 'الإدارة والنظام', icon: Settings, items: ['settings', 'users', 'backups', 'api', 'support'] },
];

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { id: 'dashboard', label: 'لوحة التحكم', icon: LayoutDashboard },
  { id: 'pos', label: 'نقطة البيع', icon: ShoppingCart },
  { id: 'shifts', label: 'ورديات الكاشير', icon: Clock },
  { id: 'loyalty', label: 'الأسعار والولاء والأقساط', icon: Award },
  { id: 'inventory', label: 'المخزون', icon: Package },
  { id: 'stocktaking', label: 'الجرد المخزني', icon: ClipboardCheck },
  { id: 'batches', label: 'الصلاحية والسيريال', icon: CalendarClock },
  { id: 'barcode', label: 'الباركود', icon: ScanBarcode },
  { id: 'movements', label: 'الحركات', icon: Activity },
  { id: 'branches', label: 'الفروع والتحويلات', icon: MapPin },
  { id: 'manufacturing', label: 'التصنيع والإنتاج', icon: Factory },
  { id: 'invoices', label: 'الفواتير', icon: FileText },
  { id: 'quotations', label: 'عروض الأسعار وأوامر الشراء', icon: ClipboardList },
  { id: 'returns', label: 'المرتجعات والإشعارات', icon: RotateCcw },
  { id: 'crm', label: 'العملاء والموردون', icon: Users2 },
  { id: 'einvoice', label: 'الفاتورة الإلكترونية', icon: ReceiptText },
  { id: 'accounting', label: 'المحاسبة', icon: BookOpen },
  { id: 'expenses', label: 'المصروفات', icon: Banknote },
  { id: 'banking', label: 'التسوية البنكية', icon: Landmark, adminOnly: true },
  { id: 'currencies', label: 'العملات وأسعار الصرف', icon: Coins },
  { id: 'assets', label: 'الأصول الثابتة والإهلاك', icon: Building2 },
  { id: 'hr', label: 'الموظفين والرواتب', icon: Briefcase, adminOnly: true },
  { id: 'projects', label: 'المشاريع والمهام', icon: FolderKanban },
  { id: 'warranty', label: 'الصيانة والضمان', icon: Wrench },
  { id: 'rentals', label: 'الإيجارات والعقود', icon: KeyRound },
  { id: 'reports', label: 'الأرباح والتقارير', icon: BarChart3 },
  { id: 'alerts', label: 'التنبيهات', icon: Bell },
  { id: 'settings', label: 'الإعدادات', icon: Settings },
  { id: 'users', label: 'المستخدمون', icon: Users, adminOnly: true },
  { id: 'backups', label: 'النسخ الاحتياطي', icon: CloudUpload, adminOnly: true },
  { id: 'api', label: 'الربط البرمجي (API)', icon: Code2, adminOnly: true },
  { id: 'support', label: 'الدعم الفني', icon: Headphones },
];

const AppShell: React.FC = () => {
  const {
    user,
    profile,
    authReady,
    isActiveMember,
    previewActivationGate,
    isAdmin,
    isManager,
    permissions,
    hasPermission,
    unreadCount,
    openTicketsCount,
    pendingUsersCount,
    lowStockProducts,
    prefs,
    updatePrefs,
    logout,
    toasts,
    dismissToast,
  } = useWarehouse();

  const [section, setSection] = useState<NavSection>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [expandedMenu, setExpandedMenu] = useState<MergedMenuId | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7FB] dark:bg-[#0D0B14]" dir="rtl">
        <div className="text-center space-y-3">
          <div className="mx-auto h-10 w-10 rounded-xl bg-sidebar flex items-center justify-center text-white">
            <Warehouse className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">جارٍ تشغيل RaHaF_Soft...</p>
        </div>
      </div>
    );
  }

  if (!user || !user.emailVerified || !isActiveMember || previewActivationGate) {
    return <LoginView />;
  }

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (item.adminOnly && !isAdmin && !isManager) return false;
    return hasPermission(item.id);
  });
  const visibleNavMap = new Map(visibleNav.map((item) => [item.id, item]));

  const visibleMenus = MERGED_MENUS.map((menu) => ({
    ...menu,
    tabs: menu.items.map((id) => visibleNavMap.get(id)).filter((x): x is (typeof NAV_ITEMS)[number] => Boolean(x)),
  })).filter((menu) => menu.tabs.length > 0);

  const activeSection: NavSection = hasPermission(section) && (!NAV_ITEMS.find((i) => i.id === section)?.adminOnly || isAdmin || isManager)
    ? section
    : visibleNav[0]?.id || permissions[0] || 'dashboard';
  const activeMenu = visibleMenus.find((m) => m.tabs.some((t) => t.id === activeSection)) || visibleMenus[0];
  const currentTabItem = NAV_ITEMS.find((i) => i.id === activeSection);
  const currentTitle =
    activeMenu && activeMenu.tabs.length > 1 && currentTabItem
      ? `${activeMenu.label} — ${currentTabItem.label}`
      : currentTabItem?.label || 'لوحة التحكم';
  const adminRequestsCount = isAdmin ? openTicketsCount + pendingUsersCount : 0;
  const bellBadgeCount = (unreadCount || lowStockProducts.length) + adminRequestsCount;

  const getNavBadge = (id: NavSection) => {
    if (id === 'alerts') return unreadCount || lowStockProducts.length;
    if (id === 'support' && isAdmin) return openTicketsCount;
    if (id === 'users' && isAdmin) return pendingUsersCount;
    return 0;
  };

  const getMenuBadge = (tabs: Array<{ id: NavSection }>) =>
    tabs.reduce((sum, t) => sum + getNavBadge(t.id), 0);

  const navigate = (next: NavSection) => {
    const targetItem = NAV_ITEMS.find((i) => i.id === next);
    if (targetItem?.adminOnly && !isAdmin && !isManager) return;
    if (!hasPermission(next)) return;
    setSection(next);
    const parent = MERGED_MENUS.find((m) => m.items.includes(next));
    if (parent && parent.items.length > 1) setExpandedMenu(parent.id);
    setDrawerOpen(false);
  };

  const toggleMenu = (menu: (typeof visibleMenus)[number]) => {
    if (menu.tabs.length <= 1) {
      const only = menu.tabs[0];
      if (only) navigate(only.id);
      return;
    }
    const isCurrentlyExpanded = expandedMenu === menu.id;
    if (isCurrentlyExpanded) {
      setExpandedMenu(null);
      return;
    }
    setExpandedMenu(menu.id);
    if (!menu.tabs.some((t) => t.id === activeSection)) {
      setSection(menu.tabs[0].id);
    }
  };

  const paletteNavItems = visibleMenus.flatMap((menu) =>
    menu.tabs.map((tab) => ({ ...tab, group: menu.label }))
  );

  return (
    <div className="min-h-screen flex bg-[#F6F7FB] dark:bg-[#0D0B14] text-slate-900 dark:text-slate-100" dir="rtl">
      {/* Desktop Deep-Purple Executive Sidebar (Matches Reference Screenshot) */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-60 xl:w-64 shrink-0 bg-sidebar text-white sticky top-0 h-screen">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10">
            <Warehouse className="h-5 w-5 text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight whitespace-nowrap" dir="ltr">RaHaF_Soft</span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleMenus.map((menu) => {
            const Icon = menu.icon;
            const hasChildren = menu.tabs.length > 1;
            const active = activeMenu?.id === menu.id;
            const isOpen = hasChildren && expandedMenu === menu.id;
            const count = getMenuBadge(menu.tabs);
            return (
              <div key={menu.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleMenu(menu)}
                  aria-expanded={hasChildren ? isOpen : undefined}
                  className={`w-full flex items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-sm transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'active-sidebar text-white font-semibold'
                      : 'text-white/80 hover-sidebar hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{menu.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {count > 0 && !isOpen && (
                      <span className="font-mono-num text-[11px] font-semibold bg-amber-500 text-slate-950 rounded px-1.5 py-0.5 leading-none">
                        {count > 99 ? '99+' : count}
                      </span>
                    )}
                    {hasChildren && (
                      <ChevronDown className={`h-3.5 w-3.5 text-white/60 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    )}
                  </span>
                </button>
                {isOpen && (
                  <div className="mr-5 pr-2.5 border-r border-white/15 space-y-0.5">
                    {menu.tabs.map((sub) => {
                      const SubIcon = sub.icon;
                      const subActive = activeSection === sub.id;
                      const subCount = getNavBadge(sub.id);
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => navigate(sub.id)}
                          className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition cursor-pointer whitespace-nowrap ${
                            subActive
                              ? 'bg-white/15 text-white font-semibold'
                              : 'text-white/70 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <SubIcon className="h-3.5 w-3.5 shrink-0 opacity-85" />
                            <span className="truncate">{sub.label}</span>
                          </span>
                          {subCount > 0 && (
                            <span className="font-mono-num text-[10px] font-bold bg-amber-500 text-slate-950 rounded px-1.5 py-0.5 leading-none">
                              {subCount > 99 ? '99+' : subCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <PWAInstallButton variant="sidebar" />
          <div className="px-2 pt-1 text-xs text-white/75 truncate">
            {profile?.displayName || user.displayName}
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2.5 rounded-lg px-3.5 py-2 text-xs text-white/75 hover:bg-white/10 hover:text-white transition"
          >
            <LogOut className="h-4 w-4" />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex" dir="rtl">
          <div className="w-64 bg-sidebar text-white flex flex-col h-full">
            <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
              <span className="text-base font-bold" dir="ltr">RaHaF_Soft</span>
              <button onClick={() => setDrawerOpen(false)} className="p-1 text-white/70">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {visibleMenus.map((menu) => {
                const Icon = menu.icon;
                const hasChildren = menu.tabs.length > 1;
                const active = activeMenu?.id === menu.id;
                const isOpen = hasChildren && expandedMenu === menu.id;
                const count = getMenuBadge(menu.tabs);
                return (
                  <div key={menu.id} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => toggleMenu(menu)}
                      className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm ${
                        active ? 'active-sidebar text-white font-semibold' : 'text-white/80 hover-sidebar'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{menu.label}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {count > 0 && !isOpen && (
                          <span className="font-mono-num text-[11px] font-semibold bg-amber-500 text-slate-950 rounded px-1.5 py-0.5 leading-none">
                            {count > 99 ? '99+' : count}
                          </span>
                        )}
                        {hasChildren && (
                          <ChevronDown className={`h-3.5 w-3.5 text-white/60 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        )}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="mr-4 pr-2.5 border-r border-white/15 space-y-0.5">
                        {menu.tabs.map((sub) => {
                          const SubIcon = sub.icon;
                          const subActive = activeSection === sub.id;
                          const subCount = getNavBadge(sub.id);
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => navigate(sub.id)}
                              className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs ${
                                subActive ? 'bg-white/15 text-white font-semibold' : 'text-white/75 hover:bg-white/10'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <SubIcon className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{sub.label}</span>
                              </span>
                              {subCount > 0 && (
                                <span className="font-mono-num text-[10px] font-bold bg-amber-500 text-slate-950 rounded px-1.5 py-0.5 leading-none">
                                  {subCount > 99 ? '99+' : subCount}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10 space-y-2">
              <PWAInstallButton variant="sidebar" />
              <button
                onClick={logout}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-white/80 hover:bg-white/10"
              >
                <LogOut className="h-4 w-4" />
                تسجيل الخروج
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#13101C]/95 backdrop-blur px-4 sm:px-6 h-14">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              aria-label="فتح القائمة"
              className="lg:hidden p-2 -mr-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap truncate">
              {currentTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="بحث سريع"
              className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">بحث سريع...</span>
              <kbd className="hidden md:inline rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono-num">Ctrl+K</kbd>
            </button>
            <PWAInstallButton compact />
            <button
              onClick={() => updatePrefs({ mode: prefs.mode === 'dark' ? 'light' : 'dark' })}
              aria-label="تبديل الوضع الليلي"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {prefs.mode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {(hasPermission('alerts') || isAdmin) && (
              <button
                onClick={() => navigate('alerts')}
                aria-label="التنبيهات"
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
                {bellBadgeCount > 0 && (
                  <span className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center justify-center font-mono-num">
                    {bellBadgeCount > 99 ? '99+' : bellBadgeCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-6 max-w-[1440px] w-full mx-auto space-y-5">
          {activeMenu && activeMenu.tabs.length > 1 && (
            <div className="no-print flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800">
              {activeMenu.tabs.map((tab) => {
                const TabIcon = tab.icon;
                const active = activeSection === tab.id;
                const count = getNavBadge(tab.id);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => navigate(tab.id)}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition shrink-0 cursor-pointer ${
                      active
                        ? 'bg-sidebar text-white'
                        : 'text-slate-600 dark:text-slate-300 bg-white dark:bg-[#1A1525] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <TabIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{tab.label}</span>
                    {count > 0 && (
                      <span className="font-mono-num text-[10px] font-bold bg-amber-500 text-slate-950 rounded px-1.5 py-0.5 leading-none">
                        {count > 99 ? '99+' : count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {activeSection === 'dashboard' && <DashboardView onNavigate={navigate} />}
          {activeSection === 'pos' && <POSView />}
          {activeSection === 'shifts' && <ShiftsView />}
          {activeSection === 'inventory' && <InventoryView />}
          {activeSection === 'stocktaking' && <StocktakingView />}
          {activeSection === 'batches' && <BatchesView />}
          {activeSection === 'barcode' && <BarcodeCenterView />}
          {activeSection === 'invoices' && <InvoicesView />}
          {activeSection === 'quotations' && <QuotationsView />}
          {activeSection === 'returns' && <ReturnsView />}
          {activeSection === 'movements' && <MovementsView />}
          {activeSection === 'crm' && <CrmView />}
          {activeSection === 'loyalty' && <PricingLoyaltyView />}
          {activeSection === 'expenses' && <ExpensesView />}
          {activeSection === 'accounting' && <AccountingView />}
          {activeSection === 'einvoice' && <EInvoiceView />}
          {activeSection === 'banking' && <BankingView />}
          {activeSection === 'currencies' && <CurrenciesView />}
          {activeSection === 'assets' && <AssetsView />}
          {activeSection === 'hr' && <HrView />}
          {activeSection === 'projects' && <ProjectsView />}
          {activeSection === 'warranty' && <WarrantyView />}
          {activeSection === 'rentals' && <RentalsView />}
          {activeSection === 'branches' && <BranchesView />}
          {activeSection === 'manufacturing' && <ManufacturingView />}
          {activeSection === 'reports' && <ReportsView />}
          {activeSection === 'alerts' && <AlertsView onNavigate={navigate} />}
          {activeSection === 'backups' && <BackupsView />}
          {activeSection === 'users' && <UsersView />}
          {activeSection === 'api' && <ApiIntegrationView />}
          {activeSection === 'support' && <SupportView />}
          {activeSection === 'settings' && <SettingsView />}
        </main>
      </div>

      {/* Mobile App Bottom Tab Bar */}
      <nav
        aria-label="التنقل السريع للموبايل"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#13101C]/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
        dir="rtl"
      >
        <div className="grid grid-cols-5 h-16">
          {(
            [
              { id: 'dashboard', label: 'الرئيسية', icon: LayoutDashboard },
              { id: 'pos', label: 'بيع', icon: ShoppingCart },
              { id: 'inventory', label: 'المخزون', icon: Package },
              { id: 'barcode', label: 'باركود', icon: ScanBarcode },
            ] as Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map((tab) => {
            const Icon = tab.icon;
            const allowed = hasPermission(tab.id);
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={!allowed}
                onClick={() => navigate(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition disabled:opacity-35 ${
                  active ? 'text-accent' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"
          >
            <Menu className="h-5 w-5" />
            <span>المزيد</span>
          </button>
        </div>
      </nav>

      {/* Live Toast Notifications */}
      <div className="no-print fixed bottom-20 lg:bottom-4 right-4 z-50 space-y-2 max-w-xs w-full pointer-events-none" dir="rtl">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border p-3.5 bg-white dark:bg-[#1E192B] flex items-start justify-between gap-2 ${
              t.severity === 'critical'
                ? 'border-red-300 dark:border-red-800'
                : t.severity === 'warning'
                ? 'border-amber-300 dark:border-amber-800'
                : t.severity === 'success'
                ? 'border-emerald-300 dark:border-emerald-800'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <div className="text-xs">
              <p className="font-bold text-slate-900 dark:text-white">{t.title}</p>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">{t.message}</p>
            </div>
            <button onClick={() => dismissToast(t.id)} className="text-slate-400 hover:text-slate-600">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <OfflineIndicator />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        navItems={paletteNavItems}
        onNavigate={navigate}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <WarehouseProvider>
        <ErpProvider>
          <ErpPlusProvider>
            <AppShell />
          </ErpPlusProvider>
        </ErpProvider>
      </WarehouseProvider>
    </ErrorBoundary>
  );
}
