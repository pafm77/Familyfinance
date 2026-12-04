import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  Eye,
  EyeOff,
  Lock,
  Moon,
  Repeat,
  ShoppingCart,
  SlidersHorizontal,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { FamilyVaultProvider, useFamilyVault } from '@/src/context/FamilyVaultContext';
import { PrivacyProvider, usePrivacy } from '@/src/context/PrivacyContext';
import { AuthOnboardingView } from '@/src/components/AuthOnboardingView';
import { BrandLogo } from '@/src/components/BrandLogo';
import { FinancesView } from '@/src/components/FinancesView';
import { RecurringBudgetsView } from '@/src/components/RecurringBudgetsView';
import { ShoppingListView } from '@/src/components/ShoppingListView';
import { CalendarView } from '@/src/components/CalendarView';
import { CategoryVerificationView } from '@/src/components/CategoryVerificationView';
import { SecurityAndSharingView } from '@/src/components/SecurityAndSharingView';
import { NotificationsDrawer } from '@/src/components/NotificationsDrawer';
import { OfflineIndicator } from '@/src/components/OfflineIndicator';
import { PWAInstallButton } from '@/src/components/PWAInstallButton';

type AppTab = 'finances' | 'recurring' | 'shopping' | 'calendar' | 'security';

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}> = [
  { id: 'finances', label: 'Finanças & Orçamento', shortLabel: 'Finanças', icon: Wallet, accentClass: 'text-[#283E63] dark:text-[#7CE0BD]' },
  { id: 'recurring', label: 'Orçamentos Recorrentes', shortLabel: 'Recorrentes', icon: Repeat, accentClass: 'text-[#158060] dark:text-[#7CE0BD]' },
  { id: 'shopping', label: 'Lista de Compras', shortLabel: 'Compras', icon: ShoppingCart, accentClass: 'text-amber-600 dark:text-amber-400' },
  { id: 'calendar', label: 'Calendário Familiar', shortLabel: 'Calendário', icon: Calendar, accentClass: 'text-rose-600 dark:text-rose-400' },
  { id: 'security', label: 'Definições & Partilha', shortLabel: 'Definições', icon: SlidersHorizontal, accentClass: 'text-sky-700 dark:text-sky-400' },
];

const WorkspaceShell: React.FC = () => {
  const {
    user,
    userIndex,
    members,
    vault,
    isUnlocked,
    isGuestDemo,
    exitGuestDemo,
    familySettings,
    unreadNotificationsCount,
    liveToast,
    dismissLiveToast,
    lockVault,
  } = useFamilyVault();
  const { privacyMode, togglePrivacyMode } = usePrivacy();

  const [activeTab, setActiveTab] = useState<AppTab>('finances');
  const [showCategoryReview, setShowCategoryReview] = useState(false);
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1);
  const [notifOpen, setNotifOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem('larseguro_theme');
    return saved ? saved === 'dark' : true;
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

  if ((!user && !isGuestDemo) || !vault || !isUnlocked) {
    return (
      <>
        <AuthOnboardingView />
        <OfflineIndicator />
      </>
    );
  }

  const ownerDisplayName = isGuestDemo
    ? familySettings.members[0]?.name || 'Visitante'
    : members.find((m) => m.uid === user?.uid)?.displayLabel ||
      userIndex?.displayLabel ||
      user?.displayName ||
      familySettings.members[0]?.name ||
      'Conta';

  return (
    <div className="min-h-screen bg-[#F4F7FA] dark:bg-[#0B1320] text-[#162640] dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Navy & Mint Minimalist Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#101A2B]">
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800/80">
          <p className="text-xs font-semibold text-[#158060] dark:text-[#7CE0BD] truncate">
            {familySettings.texts.sidebarLabel || 'Espaço Familiar'}
          </p>
          <p className="mt-0.5 font-display text-sm font-semibold text-[#283E63] dark:text-white truncate">
            {vault.name}
          </p>
          {familySettings.texts.tagline && (
            <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500 truncate">
              {familySettings.texts.tagline}
            </p>
          )}
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = !showCategoryReview && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setShowCategoryReview(false);
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#283E63]/8 text-[#283E63] dark:bg-[#7CE0BD]/12 dark:text-[#7CE0BD] font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-[#283E63] dark:hover:text-slate-100'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? item.accentClass : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={isGuestDemo ? exitGuestDemo : lockVault}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Lock className="h-3.5 w-3.5 text-[#283E63] dark:text-[#7CE0BD]" />
            {isGuestDemo ? 'Criar Conta Grátis' : 'Bloquear Cofre'}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-h-screen">
        {/* Top Bar: BrandLogo on Left · Owner Name, Theme, Privacy & Notifications on Right */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 border-b border-slate-200/80 dark:border-slate-800/90 bg-[#F4F7FA]/85 dark:bg-[#0B1320]/85 backdrop-blur-md px-4 lg:px-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <BrandLogo size="sm" />
            <div className="lg:hidden">
              <PWAInstallButton />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate max-w-[120px] sm:max-w-[200px]">
              Olá,{' '}
              <strong className="font-semibold text-[#162640] dark:text-white">
                {ownerDisplayName}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
              title={darkMode ? 'Modo claro' : 'Modo escuro'}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] p-2 text-slate-600 dark:text-slate-300 hover:text-[#283E63] dark:hover:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[40px] min-w-[40px] shrink-0"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-[#283E63]" />}
            </button>
            <button
              type="button"
              onClick={togglePrivacyMode}
              aria-label={privacyMode ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros'}
              title={privacyMode ? 'Mostrar valores' : 'Modo privacidade (ocultar valores)'}
              className={`inline-flex items-center justify-center rounded-lg border p-2 transition-colors min-h-[40px] min-w-[40px] shrink-0 ${
                privacyMode
                  ? 'border-[#283E63]/40 dark:border-[#7CE0BD]/40 bg-[#283E63]/10 dark:bg-[#7CE0BD]/15 text-[#283E63] dark:text-[#7CE0BD]'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] text-slate-600 dark:text-slate-300 hover:text-[#283E63] dark:hover:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Abrir notificações em tempo real"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[40px] shrink-0"
            >
              <Bell className="h-3.5 w-3.5 text-[#283E63] dark:text-[#7CE0BD]" />
              <span className="hidden sm:inline">Alertas</span>
              {unreadNotificationsCount > 0 && (
                <span className="font-mono text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 lg:px-10 lg:py-9 pb-24 lg:pb-12 max-w-6xl w-full mx-auto">
          {isGuestDemo && (
            <div className="mb-6 rounded-xl border border-[#85D9BB]/70 dark:border-[#7CE0BD]/35 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-[#162640] dark:text-slate-200 leading-relaxed">
                <strong>Modo Demonstração (sem registo)</strong> · Está a experimentar livremente com dados de exemplo. As alterações ficam apenas neste navegador.
              </p>
              <button
                type="button"
                onClick={exitGuestDemo}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] whitespace-nowrap shrink-0 min-h-[38px]"
              >
                Criar Conta Grátis
              </button>
            </div>
          )}

          {showCategoryReview ? (
            <CategoryVerificationView onDone={() => setShowCategoryReview(false)} />
          ) : (
            <>
              {activeTab === 'finances' && (
                <FinancesView
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
                  onSelectMonth={setSelectedMonth}
                  onSelectYear={setSelectedYear}
                  onOpenCategoryReview={() => setShowCategoryReview(true)}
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
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegação principal"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#101A2B]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/90 grid grid-cols-5 items-center h-16 pb-safe"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = !showCategoryReview && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setShowCategoryReview(false);
                setActiveTab(item.id);
              }}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] px-1 transition-colors ${
                active
                  ? `${item.accentClass} font-semibold`
                  : 'text-slate-400 dark:text-slate-500'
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

      {/* Real-time Toast */}
      {liveToast && (
        <div className="fixed top-16 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#283E63]/20 dark:border-[#7CE0BD]/30 bg-white dark:bg-[#131E30] p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#283E63] dark:text-[#7CE0BD]">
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
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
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
      <PrivacyProvider>
        <FamilyVaultProvider>
          <WorkspaceShell />
        </FamilyVaultProvider>
      </PrivacyProvider>
    </ErrorBoundary>
  );
}
