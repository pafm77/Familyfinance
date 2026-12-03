import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  Lock,
  Repeat,
  Shield,
  ShoppingCart,
  Wallet,
  X,
} from 'lucide-react';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { FamilyVaultProvider, useFamilyVault } from '@/src/context/FamilyVaultContext';
import { AuthOnboardingView } from '@/src/components/AuthOnboardingView';
import { FinancesView } from '@/src/components/FinancesView';
import { RecurringBudgetsView } from '@/src/components/RecurringBudgetsView';
import { ShoppingListView } from '@/src/components/ShoppingListView';
import { CalendarView } from '@/src/components/CalendarView';
import { SecurityAndSharingView } from '@/src/components/SecurityAndSharingView';
import { NotificationsDrawer } from '@/src/components/NotificationsDrawer';
import { OfflineIndicator } from '@/src/components/OfflineIndicator';
import { PWAInstallButton } from '@/src/components/PWAInstallButton';

type AppTab = 'finances' | 'recurring' | 'shopping' | 'calendar' | 'security';

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'finances', label: 'Finanças & Orçamento', shortLabel: 'Finanças', icon: Wallet },
  { id: 'recurring', label: 'Orçamentos Recorrentes', shortLabel: 'Recorrentes', icon: Repeat },
  { id: 'shopping', label: 'Lista de Compras', shortLabel: 'Compras', icon: ShoppingCart },
  { id: 'calendar', label: 'Calendário Familiar', shortLabel: 'Calendário', icon: Calendar },
  { id: 'security', label: 'Segurança & Partilha', shortLabel: 'Segurança', icon: Shield },
];

const WorkspaceShell: React.FC = () => {
  const {
    user,
    vault,
    isUnlocked,
    unreadNotificationsCount,
    liveToast,
    dismissLiveToast,
    lockVault,
  } = useFamilyVault();

  const [activeTab, setActiveTab] = useState<AppTab>('finances');
  const [selectedYear, setSelectedYear] = useState(2026);
  const [selectedMonth, setSelectedMonth] = useState(12); // Current month (Dec 2026)
  const [notifOpen, setNotifOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('larseguro_theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('larseguro_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('larseguro_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    if (!liveToast) return;
    const t = setTimeout(dismissLiveToast, 6000);
    return () => clearTimeout(t);
  }, [liveToast, dismissLiveToast]);

  if (!user || !vault || !isUnlocked) {
    return (
      <>
        <AuthOnboardingView />
        <OfflineIndicator />
      </>
    );
  }

  const currentNav = NAV_ITEMS.find((i) => i.id === activeTab)!;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            LarSeguro
          </span>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {vault.name}
          </p>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={lockVault}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Lock className="h-3.5 w-3.5" />
            Bloquear Cofre E2EE
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Top Bar (Compact 52px on mobile, clean contextual bar on desktop) */}
        <header className="sticky top-0 z-30 h-13 lg:h-16 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-base font-bold text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              LarSeguro
            </span>
            <span className="hidden lg:inline text-sm font-semibold text-slate-900 dark:text-white truncate">
              {currentNav.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="lg:hidden">
              <PWAInstallButton />
            </div>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Abrir notificações em tempo real"
              className="relative inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
            >
              <Bell className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <span className="hidden sm:inline">Alertas</span>
              {unreadNotificationsCount > 0 && (
                <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                  ({unreadNotificationsCount})
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {activeTab === 'finances' && (
            <FinancesView
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              onSelectMonth={setSelectedMonth}
              onSelectYear={setSelectedYear}
            />
          )}
          {activeTab === 'recurring' && (
            <RecurringBudgetsView selectedYear={selectedYear} selectedMonth={selectedMonth} />
          )}
          {activeTab === 'shopping' && (
            <ShoppingListView selectedYear={selectedYear} selectedMonth={selectedMonth} />
          )}
          {activeTab === 'calendar' && (
            <CalendarView
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              onSelectMonth={setSelectedMonth}
            />
          )}
          {activeTab === 'security' && (
            <SecurityAndSharingView
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((prev) => !prev)}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (5 tabs, <= 15% sticky height cap) */}
      <nav
        aria-label="Navegação principal"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center h-16 pb-safe"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] px-1 transition-colors ${
                active
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="mt-1 text-[10px] font-medium tracking-tight truncate max-w-full">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Real-time Toast */}
      {liveToast && (
        <div className="fixed top-16 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-900 p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {liveToast.title}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {liveToast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissLiveToast}
              aria-label="Fechar aviso"
              className="p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <NotificationsDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <FamilyVaultProvider>
        <WorkspaceShell />
      </FamilyVaultProvider>
    </ErrorBoundary>
  );
}
