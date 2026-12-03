import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  Lock,
  Moon,
  Repeat,
  Shield,
  ShoppingCart,
  Sun,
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
  const [selectedMonth, setSelectedMonth] = useState(12);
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
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 flex flex-col lg:flex-row">
      {/* Minimalist Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#0C0C0E]">
        <div className="px-6 py-6 border-b border-zinc-100 dark:border-zinc-800/70">
          <span className="font-display text-base font-semibold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap">
            LarSeguro
          </span>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 truncate">
            {vault.name}
          </p>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-medium'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-100 dark:border-zinc-800/70 space-y-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={lockVault}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
          >
            <Lock className="h-3.5 w-3.5" />
            Bloquear Cofre
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-h-screen">
        {/* Clean Minimalist Top Bar */}
        <header className="sticky top-0 z-30 h-13 lg:h-16 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-[#FAFAFA]/85 dark:bg-[#09090B]/85 backdrop-blur-md px-4 lg:px-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-base font-semibold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap shrink-0">
              LarSeguro
            </span>
            <span className="hidden lg:inline text-sm font-medium text-zinc-600 dark:text-zinc-300 truncate">
              {currentNav.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="lg:hidden">
              <PWAInstallButton />
            </div>
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
              className="inline-flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors min-h-[40px] min-w-[40px]"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Abrir notificações em tempo real"
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors min-h-[40px]"
            >
              <Bell className="h-3.5 w-3.5 text-zinc-700 dark:text-zinc-300" />
              <span className="hidden sm:inline">Alertas</span>
              {unreadNotificationsCount > 0 && (
                <span className="font-mono text-xs font-semibold text-zinc-950 dark:text-white tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 lg:px-10 lg:py-9 pb-24 lg:pb-12 max-w-6xl w-full mx-auto">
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

      {/* Minimalist Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegação principal"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0C0C0E]/95 backdrop-blur-md border-t border-zinc-200/80 dark:border-zinc-800/80 grid grid-cols-5 items-center h-16 pb-safe"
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
                  ? 'text-zinc-950 dark:text-white font-semibold'
                  : 'text-zinc-400 dark:text-zinc-500'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="mt-1 text-[10px] tracking-tight truncate max-w-full">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Real-time Minimalist Toast */}
      {liveToast && (
        <div className="fixed top-16 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                {liveToast.title}
              </p>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                {liveToast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissLiveToast}
              aria-label="Fechar aviso"
              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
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
