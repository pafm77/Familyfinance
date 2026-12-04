import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Flag,
  LayoutDashboard,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import { MEMBER_COLOR_KEYS } from '@/src/data/familyDefaults';
import {
  computeAnnualOverview,
  computeFinancialHealthIndex,
  computeMonthClosingDigest,
  computeMonthlySummary,
  computeTranquilityRunway,
  estimateHouseholdMonthlyPace,
  generateSmartInsights,
} from '@/src/lib/analytics';
import { exportAnnualCsv, exportMonthlyCsv, exportMonthlyPdf } from '@/src/lib/exporters';
import type { FamilyMemberRole, LedgerEntry, LedgerGroup } from '@/src/types/family';
import { CategoryBudgetsPanel } from './CategoryBudgetsPanel';
import { CategoryTrendPanel } from './CategoryTrendPanel';
import { SavingsGoalsAndBalancesPanel } from './SavingsGoalsAndBalancesPanel';
import { MemberSettlementPanel } from './MemberSettlementPanel';
import { MotivationOverviewPanel } from './MotivationOverviewPanel';
import { MonthClosingModal } from './MonthClosingModal';
import { ExcelImportModal } from './ExcelImportModal';

type FinanceSubTab = 'overview' | 'limits' | 'goals';

interface FinancesViewProps {
  selectedYear: number;
  selectedMonth: number;
  onSelectMonth: (month: number) => void;
  onSelectYear: (year: number) => void;
  onOpenCategoryReview?: () => void;
}

export const FinancesView: React.FC<FinancesViewProps> = ({
  selectedYear,
  selectedMonth,
  onSelectMonth,
  onSelectYear,
  onOpenCategoryReview,
}) => {
  const {
    user,
    userIndex,
    members,
    vault,
    familySettings,
    ledgerEntries,
    recurringRules,
    saveFamilySettings,
    addLedgerEntry,
    updateLedgerEntry,
    deleteLedgerEntry,
    copyPreviousMonthEntries,
    seedSampleFamilyData,
    clearSampleFamilyData,
  } = useFamilyVault();
  const { maskEuro, maskCurrencyText } = usePrivacy();

  const ownerMemberName =
    members.find((m) => m.uid === user?.uid)?.displayLabel?.trim() ||
    userIndex?.displayLabel?.trim() ||
    user?.displayName?.split(' ')[0]?.trim() ||
    '';

  const defaultMemberName =
    familySettings.members.find(
      (m) => ownerMemberName && m.name.toLowerCase() === ownerMemberName.toLowerCase()
    )?.name ??
    familySettings.members[0]?.name ??
    (ownerMemberName || 'Família');

  const [subTab, setSubTab] = useState<FinanceSubTab>('overview');
  const [groupFilter, setGroupFilter] = useState<'ALL' | LedgerGroup>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);

  const [formGroup, setFormGroup] = useState<LedgerGroup>('D1');
  const [formCategory, setFormCategory] = useState(
    familySettings.categories.D1[0] ?? 'Geral'
  );
  const [formAmount, setFormAmount] = useState('');
  const [formMember, setFormMember] = useState<FamilyMemberRole>(defaultMemberName);
  const [formNotes, setFormNotes] = useState('');
  const [showInlineMemberAdd, setShowInlineMemberAdd] = useState(false);
  const [inlineMemberName, setInlineMemberName] = useState('');
  const [addingInlineMember, setAddingInlineMember] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copyingPrev, setCopyingPrev] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState('');
  const [showClosingModal, setShowClosingModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const quickAmountRef = useRef<HTMLInputElement | null>(null);
  const [quickGroup, setQuickGroup] = useState<LedgerGroup>('D1');
  const [quickCategory, setQuickCategory] = useState(
    familySettings.categories.D1.includes('Supermercado')
      ? 'Supermercado'
      : familySettings.categories.D1[0] ?? 'Geral'
  );
  const [quickAmount, setQuickAmount] = useState('');
  const [quickMember, setQuickMember] = useState<FamilyMemberRole>(defaultMemberName);
  const [quickSaving, setQuickSaving] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(ev.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [exportMenuOpen]);

  const targetMonths = vault?.emergencyFundTargetMonths ?? 6;

  const availableYears = useMemo(() => {
    const base = new Set<number>([2024, 2025, 2026, 2027, 2028, 2029, 2030, selectedYear]);
    for (const entry of ledgerEntries) {
      base.add(entry.year);
    }
    return Array.from(base).sort((a, b) => a - b);
  }, [ledgerEntries, selectedYear]);

  const annual = useMemo(
    () => computeAnnualOverview(ledgerEntries, selectedYear, familySettings.initialBalances),
    [ledgerEntries, selectedYear, familySettings.initialBalances]
  );

  const monthly = useMemo(
    () => computeMonthlySummary(ledgerEntries, selectedYear, selectedMonth),
    [ledgerEntries, selectedYear, selectedMonth]
  );

  const runway = useMemo(
    () => computeTranquilityRunway(annual, monthly, targetMonths),
    [annual, monthly, targetMonths]
  );

  const healthIndex = useMemo(
    () =>
      computeFinancialHealthIndex(
        ledgerEntries,
        selectedYear,
        selectedMonth,
        targetMonths,
        familySettings.categoryBudgets,
        familySettings.initialBalances
      ),
    [
      ledgerEntries,
      selectedYear,
      selectedMonth,
      targetMonths,
      familySettings.categoryBudgets,
      familySettings.initialBalances,
    ]
  );

  const closingDigest = useMemo(
    () =>
      computeMonthClosingDigest(
        ledgerEntries,
        selectedYear,
        selectedMonth,
        targetMonths,
        familySettings.categoryBudgets,
        familySettings.initialBalances
      ),
    [
      ledgerEntries,
      selectedYear,
      selectedMonth,
      targetMonths,
      familySettings.categoryBudgets,
      familySettings.initialBalances,
    ]
  );

  const estimatedMonthlyPace = useMemo(
    () => estimateHouseholdMonthlyPace(ledgerEntries, selectedYear, selectedMonth),
    [ledgerEntries, selectedYear, selectedMonth]
  );

  const isMonthClosed = (familySettings.closedMonths ?? []).includes(closingDigest.monthKey);

  const insights = useMemo(
    () =>
      generateSmartInsights(
        ledgerEntries,
        recurringRules,
        selectedYear,
        selectedMonth,
        targetMonths,
        familySettings.categoryBudgets,
        familySettings.initialBalances
      ),
    [
      ledgerEntries,
      recurringRules,
      selectedYear,
      selectedMonth,
      targetMonths,
      familySettings.categoryBudgets,
      familySettings.initialBalances,
    ]
  );

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return monthly.entries
      .filter((e) => (groupFilter === 'ALL' ? true : e.group === groupFilter))
      .filter(
        (e) =>
          !q ||
          e.category.toLowerCase().includes(q) ||
          e.member.toLowerCase().includes(q) ||
          (e.notes ?? '').toLowerCase().includes(q)
      )
      .sort((a, b) => a.group.localeCompare(b.group) || b.amount - a.amount);
  }, [monthly.entries, groupFilter, searchTerm]);

  const emergencyTarget = annual.mediaMensalEssencial * targetMonths;
  const emergencyGap = Math.max(0, emergencyTarget - annual.fundoEmergenciaAtual);
  const emergencyPct =
    emergencyTarget > 0 ? Math.min(100, (annual.fundoEmergenciaAtual / emergencyTarget) * 100) : 0;

  const maxChartVal = useMemo(() => {
    let max = 1000;
    for (const m of annual.months) {
      max = Math.max(max, m.receitas, m.totalDespesas);
    }
    return max;
  }, [annual]);

  const modalCategories = useMemo(() => {
    const list = [...(familySettings.categories[formGroup] ?? [])];
    if (formCategory && !list.includes(formCategory)) {
      list.unshift(formCategory);
    }
    return list.length > 0 ? list : ['Geral'];
  }, [familySettings.categories, formGroup, formCategory]);

  const modalMembers = useMemo(() => {
    const names: string[] = [];
    const pushUnique = (raw?: string) => {
      const clean = raw?.trim();
      if (!clean) return;
      if (!names.some((n) => n.toLowerCase() === clean.toLowerCase())) {
        names.push(clean);
      }
    };

    for (const m of familySettings.members) pushUnique(m.name);
    pushUnique(ownerMemberName);
    for (const vm of members) pushUnique(vm.displayLabel);
    pushUnique(formMember);

    return names.length > 0 ? names : ['Família'];
  }, [familySettings.members, ownerMemberName, members, formMember]);

  const handleQuickAddMember = async () => {
    const clean = inlineMemberName.trim().slice(0, 40);
    if (!clean) return;
    const existingMatch = familySettings.members.find(
      (m) => m.name.toLowerCase() === clean.toLowerCase()
    );
    if (existingMatch) {
      setFormMember(existingMatch.name);
      setInlineMemberName('');
      setShowInlineMemberAdd(false);
      return;
    }

    setAddingInlineMember(true);
    try {
      const usedColors = new Set(familySettings.members.map((m) => m.colorKey));
      const colorKey =
        MEMBER_COLOR_KEYS.find((k) => !usedColors.has(k)) ??
        MEMBER_COLOR_KEYS[familySettings.members.length % MEMBER_COLOR_KEYS.length];
      await saveFamilySettings({
        ...familySettings,
        members: [
          ...familySettings.members,
          { id: `mem_${Date.now()}`, name: clean, colorKey },
        ],
      });
      setFormMember(clean);
      setInlineMemberName('');
      setShowInlineMemberAdd(false);
    } finally {
      setAddingInlineMember(false);
    }
  };

  const quickPresets = useMemo(() => {
    const presets: Array<{ label: string; group: LedgerGroup; category: string }> = [
      { label: 'Supermercado', group: 'D1', category: 'Supermercado' },
      { label: 'Alimentação', group: 'D1', category: 'Alimentação' },
      { label: 'Combustível', group: 'D1', category: 'Combustível' },
      { label: 'Padaria / Café', group: 'D1', category: 'Padaria' },
      { label: 'Salário', group: 'R', category: familySettings.categories.R[0] ?? 'Salário' },
    ];
    return presets.map((p) => {
      const groupList = familySettings.categories[p.group] ?? [];
      const matched =
        groupList.find((c) => c.toLowerCase() === p.category.toLowerCase()) ??
        groupList[0] ??
        p.category;
      return { label: p.label, group: p.group, category: matched };
    });
  }, [familySettings.categories]);

  const quickCategoryOptions = useMemo(() => {
    const groups: LedgerGroup[] = ['D1', 'D2', 'R', 'RESERVA'];
    const items: Array<{ group: LedgerGroup; category: string; prefix: string }> = [];
    const prefixMap: Record<LedgerGroup, string> = {
      R: 'Receitas',
      D1: 'Essenciais',
      D2: 'Extras & Lazer',
      RESERVA: 'Poupança',
    };
    for (const grp of groups) {
      for (const cat of familySettings.categories[grp] ?? []) {
        items.push({ group: grp, category: cat, prefix: prefixMap[grp] });
      }
    }
    return items;
  }, [familySettings.categories]);

  const handleQuickAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(quickAmount.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setQuickSaving(true);
    try {
      await addLedgerEntry(selectedYear, selectedMonth, quickGroup, {
        category: quickCategory,
        amount: Number(parsed.toFixed(2)),
        member: quickMember,
        notes: 'Lançamento rápido',
      });
      setQuickAmount('');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleLoadDemo = async () => {
    setDemoLoading(true);
    try {
      await seedSampleFamilyData(selectedYear, selectedMonth);
    } finally {
      setDemoLoading(false);
    }
  };

  const handleClearDemo = async () => {
    setDemoLoading(true);
    try {
      await clearSampleFamilyData();
    } finally {
      setDemoLoading(false);
    }
  };

  const openNewModal = (preset?: { group?: LedgerGroup; category?: string }) => {
    const targetGroup = preset?.group ?? 'D1';
    const targetCat = preset?.category ?? familySettings.categories[targetGroup]?.[0] ?? 'Geral';
    setEditingEntry(null);
    setFormGroup(targetGroup);
    setFormCategory(targetCat);
    setFormAmount('');
    setFormMember(defaultMemberName);
    setFormNotes('');
    setShowInlineMemberAdd(false);
    setInlineMemberName('');
    setShowModal(true);
  };

  const openEditModal = (entry: LedgerEntry) => {
    setEditingEntry(entry);
    setFormGroup(entry.group);
    setFormCategory(entry.category);
    setFormAmount(String(entry.amount));
    setFormMember(entry.member);
    setFormNotes(entry.notes ?? '');
    setShowInlineMemberAdd(false);
    setInlineMemberName('');
    setShowModal(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(formAmount.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;

    setSaving(true);
    try {
      const payload = {
        category: formCategory,
        amount: Number(parsedAmount.toFixed(2)),
        member: formMember,
        notes: formNotes.trim(),
      };
      if (editingEntry) {
        await updateLedgerEntry(editingEntry, selectedYear, selectedMonth, formGroup, payload);
      } else {
        await addLedgerEntry(selectedYear, selectedMonth, formGroup, payload);
      }
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPreviousMonth = async () => {
    setCopyingPrev(true);
    setCopyFeedback('');
    try {
      const count = await copyPreviousMonthEntries(selectedYear, selectedMonth);
      const prevMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
      const prevYear = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
      setCopyFeedback(
        count > 0
          ? `${count} lançamento(s) copiado(s) de ${MONTH_NAMES_PT[prevMonth - 1]} ${prevYear}.`
          : `Sem lançamentos em ${MONTH_NAMES_PT[prevMonth - 1]} ${prevYear} para copiar.`
      );
      setTimeout(() => setCopyFeedback(''), 5000);
    } finally {
      setCopyingPrev(false);
    }
  };

  const groupLabelMap: Record<LedgerGroup, string> = {
    R: 'Receitas',
    D1: 'Essenciais',
    D2: 'Extras & Lazer',
    RESERVA: 'Poupança & Reserva',
  };

  const groupColorMap: Record<LedgerGroup, string> = {
    R: 'text-[#158060] dark:text-[#7CE0BD]',
    D1: 'text-[#283E63] dark:text-[#7FA6DE]',
    D2: 'text-amber-700 dark:text-amber-400',
    RESERVA: 'text-sky-700 dark:text-sky-400',
  };

  return (
    <div className="space-y-6">
      {/* Toolbar: Year/Month Selector + Streamlined Actions */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Selecionar ano"
            value={selectedYear}
            onChange={(e) => onSelectYear(Number(e.target.value))}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-semibold text-[#162640] dark:text-white min-h-[40px]"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-0.5 overflow-x-auto rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-1 max-w-full">
            {MONTH_NAMES_PT.map((name, idx) => {
              const mNum = idx + 1;
              const active = selectedMonth === mNum;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => onSelectMonth(mNum)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#283E63] text-white dark:bg-[#7CE0BD] dark:text-[#0B1320] font-semibold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#162640] dark:hover:text-white'
                  }`}
                >
                  {name.slice(0, 3)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Upload className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD]" />
            Importar Excel
          </button>

          <button
            type="button"
            onClick={handleCopyPreviousMonth}
            disabled={copyingPrev}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 disabled:opacity-60 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Copy className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            {copyingPrev ? 'A copiar...' : 'Copiar Mês'}
          </button>

          <button
            type="button"
            onClick={() => setShowClosingModal(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 min-h-[40px] transition-colors ${
              isMonthClosed
                ? 'border-[#3DBA90]/60 dark:border-[#7CE0BD]/40 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/12 text-[#158060] dark:text-[#7CE0BD]'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
            }`}
          >
            <Flag className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD]" />
            {isMonthClosed ? 'Mês Fechado' : 'Fechar Mês'}
          </button>

          {/* Consolidated Export Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              aria-expanded={exportMenuOpen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Download className="h-3.5 w-3.5 text-[#283E63] dark:text-[#7FA6DE]" />
              Exportar
              <ChevronDown className="h-3.5 w-3.5 opacity-65" />
            </button>

            {exportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-48 z-30 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] shadow-lg py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    exportMonthlyCsv(
                      vault?.name ?? 'Família',
                      ledgerEntries,
                      selectedYear,
                      selectedMonth,
                      familySettings.categories,
                      familySettings.categoryBudgets
                    );
                    setExportMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD]" />
                  CSV · {MONTH_NAMES_PT[selectedMonth - 1]}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportAnnualCsv(
                      vault?.name ?? 'Família',
                      ledgerEntries,
                      selectedYear,
                      familySettings.categories,
                      targetMonths,
                      familySettings.initialBalances
                    );
                    setExportMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <Download className="h-3.5 w-3.5 text-[#283E63] dark:text-[#7FA6DE]" />
                  Excel Anual · {selectedYear}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportMonthlyPdf(
                      vault?.name ?? 'Família',
                      ledgerEntries,
                      insights,
                      selectedYear,
                      selectedMonth,
                      targetMonths,
                      familySettings.categories,
                      familySettings.texts.reportNote,
                      familySettings.initialBalances,
                      familySettings.categoryBudgets
                    );
                    setExportMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <FileText className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                  Relatório PDF
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => openNewModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="h-4 w-4" />
            Novo Registo
          </button>
        </div>
      </div>

      {/* Focused Sub-Navigation Tabs for Simpler Exploration */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-1.5 w-fit max-w-full">
        {(
          [
            { id: 'overview', label: 'Resumo & Registos', icon: LayoutDashboard },
            { id: 'limits', label: 'Limites & Evolução', icon: BarChart3 },
            { id: 'goals', label: 'Objetivos & Saúde', icon: Sparkles },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#283E63] text-white dark:bg-[#7CE0BD] dark:text-[#0B1320] font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#162640] dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {copyFeedback && (
        <div className="rounded-xl border border-[#85D9BB]/60 dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 px-4 py-3 text-xs font-medium text-[#158060] dark:text-[#7CE0BD]">
          {copyFeedback}
        </div>
      )}

      {familySettings.demoSeedIds && (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-500/35 bg-amber-50/80 dark:bg-amber-950/25 px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <strong>Modo Demonstração ativo:</strong> está a ver dados de exemplo para testar gráficos, alertas e objetivos. Os seus registos reais não serão afetados ao limpar.
          </p>
          <button
            type="button"
            onClick={() => void handleClearDemo()}
            disabled={demoLoading}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 dark:bg-amber-400 dark:hover:bg-amber-300 px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {demoLoading ? 'A limpar...' : 'Limpar Dados de Exemplo'}
          </button>
        </div>
      )}

      {ledgerEntries.length === 0 &&
        !familySettings.onboardingDismissed &&
        !familySettings.demoSeedIds && (
          <div className="rounded-xl border border-[#85D9BB]/70 dark:border-[#7CE0BD]/30 bg-white dark:bg-[#131E30] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#158060] dark:text-[#7CE0BD]">
                  Primeiros Passos · Comece em 1 minuto
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold text-[#162640] dark:text-white">
                  O seu cofre familiar está pronto
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
                  Escolha por onde começar ou carregue um mês de exemplo completo para ver logo os gráficos e alertas em ação.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleLoadDemo()}
                  disabled={demoLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] whitespace-nowrap disabled:opacity-60 min-h-[40px]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {demoLoading ? 'A carregar...' : 'Experimentar com Dados de Exemplo'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void saveFamilySettings({ ...familySettings, onboardingDismissed: true })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#162640] dark:hover:text-white min-h-[40px]"
                >
                  Dispensar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <button
                type="button"
                onClick={() =>
                  openNewModal({
                    group: 'R',
                    category: familySettings.categories.R[0] ?? 'Salário',
                  })
                }
                className="text-left rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA]/70 dark:bg-[#0B1320]/70 p-4 hover:border-[#283E63]/40 dark:hover:border-[#7CE0BD]/40 transition-colors"
              >
                <p className="text-xs font-semibold text-[#158060] dark:text-[#7CE0BD]">
                  1. Lançar Rendimento
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Registe o salário ou rendimento mensal para calcular o saldo disponível.
                </p>
              </button>

              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA]/70 dark:bg-[#0B1320]/70 p-4 flex flex-col justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#283E63] dark:text-[#7FA6DE]">
                    2. Registar Despesa ou Excel
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Use a barra rápida abaixo ou importe um ficheiro Excel já preenchido.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openNewModal({ group: 'D1', category: 'Supermercado' })}
                    className="text-xs font-semibold text-[#283E63] dark:text-[#7CE0BD] hover:underline"
                  >
                    + Nova despesa
                  </button>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <button
                    type="button"
                    onClick={() => setShowImportModal(true)}
                    className="text-xs font-semibold text-[#158060] dark:text-[#7CE0BD] hover:underline"
                  >
                    Importar Excel
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA]/70 dark:bg-[#0B1320]/70 p-4 flex flex-col justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    3. Objetivos & Categorias
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Defina uma meta de poupança ou personalize as categorias da família.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSubTab('goals')}
                    className="text-xs font-semibold text-[#283E63] dark:text-[#7CE0BD] hover:underline"
                  >
                    Ir para Objetivos
                  </button>
                  {onOpenCategoryReview && (
                    <>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <button
                        type="button"
                        onClick={onOpenCategoryReview}
                        className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                      >
                        Rever categorias
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

      {subTab === 'overview' && (
        <div className="space-y-6">
          {/* Minimalist 4-Column Hairline-Divided KPI Band */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80">
            <div className="p-6">
              <p className="text-xs font-semibold text-[#158060] dark:text-[#7CE0BD]">
                Receitas · {MONTH_NAMES_PT[selectedMonth - 1]}
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-[#162640] dark:text-white tabular-nums">
                {maskEuro(monthly.receitas)}
              </p>
              <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                Anual {selectedYear}: {maskEuro(annual.totalReceitas)}
              </p>
            </div>

            <div className="p-6">
              <p className="text-xs font-semibold text-[#283E63] dark:text-[#7FA6DE]">
                Despesas Essenciais
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-[#162640] dark:text-white tabular-nums">
                {maskEuro(monthly.essenciais)}
              </p>
              <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                Média mensal: {maskEuro(annual.mediaMensalEssencial)}
              </p>
            </div>

            <div className="p-6">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                Extras & Lazer
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-[#162640] dark:text-white tabular-nums">
                {maskEuro(monthly.naoEssenciais)}
              </p>
              <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                Anual {selectedYear}: {maskEuro(annual.totalNaoEssenciais)}
              </p>
            </div>

            <div className="p-6">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Saldo Mensal
              </p>
              <div className="mt-2 flex items-center gap-2">
                {monthly.saldo >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
                <p
                  className={`font-mono text-2xl font-semibold tabular-nums ${
                    monthly.saldo >= 0
                      ? 'text-[#158060] dark:text-[#7CE0BD]'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {maskEuro(monthly.saldo)}
                </p>
              </div>
              <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                {monthly.saldo >= 0 ? 'Excedente' : 'Défice'} · {monthly.taxaPoupancaPct.toFixed(1)}%
              </p>
            </div>
          </div>

          {/* 1-Tap Inline Quick-Entry Strip */}
          <form
            onSubmit={handleQuickAddEntry}
            className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
                <span className="text-xs font-semibold text-[#162640] dark:text-white">
                  Lançamento Rápido ({MONTH_NAMES_PT[selectedMonth - 1]})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {quickPresets.map((preset) => {
                  const active =
                    quickGroup === preset.group && quickCategory === preset.category;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setQuickGroup(preset.group);
                        setQuickCategory(preset.category);
                        quickAmountRef.current?.focus();
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#283E63] bg-[#283E63]/10 text-[#283E63] dark:border-[#7CE0BD] dark:bg-[#7CE0BD]/15 dark:text-[#7CE0BD]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <select
                aria-label="Categoria do lançamento rápido"
                value={`${quickGroup}::${quickCategory}`}
                onChange={(e) => {
                  const [g, ...rest] = e.target.value.split('::');
                  setQuickGroup(g as LedgerGroup);
                  setQuickCategory(rest.join('::'));
                }}
                className="sm:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs sm:text-sm text-[#162640] dark:text-white min-h-[42px]"
              >
                {quickCategoryOptions.map((opt) => (
                  <option key={`${opt.group}::${opt.category}`} value={`${opt.group}::${opt.category}`}>
                    {opt.prefix} · {opt.category}
                  </option>
                ))}
              </select>

              <select
                aria-label="Membro do lançamento rápido"
                value={quickMember}
                onChange={(e) => setQuickMember(e.target.value as FamilyMemberRole)}
                className="sm:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs sm:text-sm text-[#162640] dark:text-white min-h-[42px]"
              >
                {modalMembers.map((mName) => (
                  <option key={mName} value={mName}>
                    {mName}
                  </option>
                ))}
              </select>

              <input
                ref={quickAmountRef}
                type="number"
                step="0.01"
                min="0.01"
                value={quickAmount}
                onChange={(e) => setQuickAmount(e.target.value)}
                placeholder="Montante (€)"
                className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs sm:text-sm font-mono text-[#162640] dark:text-white min-h-[42px]"
                required
              />

              <button
                type="submit"
                disabled={quickSaving || !quickAmount}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] disabled:opacity-50 min-h-[42px] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                {quickSaving ? 'A guardar...' : 'Registar'}
              </button>
            </div>
          </form>

          {/* Minimalist Ledger Table — Primary Daily Workspace */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30]">
            <div className="flex flex-col gap-3 p-5 border-b border-slate-100 dark:border-slate-800/80 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F7FA] dark:bg-[#0B1320] p-1">
                {(
                  [
                    { id: 'ALL', label: 'Todos' },
                    { id: 'R', label: 'Receitas' },
                    { id: 'D1', label: 'Essenciais' },
                    { id: 'D2', label: 'Extras & Lazer' },
                    { id: 'RESERVA', label: 'Poupança & Reserva' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGroupFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      groupFilter === tab.id
                        ? 'bg-white dark:bg-[#1A2840] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-[#162640] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filtrar rubrica ou membro..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] pl-9 pr-3 py-2 text-xs text-[#162640] dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none min-h-[40px]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    <th className="py-3 px-5">Rubrica</th>
                    <th className="py-3 px-4">Classificação · Membro</th>
                    <th className="py-3 px-4 hidden md:table-cell">Notas</th>
                    <th className="py-3 px-4 text-right">Montante</th>
                    <th className="py-3 px-5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-sm">
                  {filteredEntries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 px-5 text-center space-y-3">
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                          Nenhum lançamento encontrado para {MONTH_NAMES_PT[selectedMonth - 1]} {selectedYear}.
                        </p>
                        {monthly.entries.length === 0 && (
                          <button
                            type="button"
                            onClick={() => openNewModal()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#283E63] dark:bg-[#7CE0BD] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0B1320]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Adicionar Primeiro Registo
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredEntries.map((entry) => (
                      <tr
                        key={entry.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3.5 px-5 font-medium text-[#162640] dark:text-slate-100">
                          {entry.category}
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          <span className={`font-medium ${groupColorMap[entry.group]}`}>
                            {groupLabelMap[entry.group]}
                          </span>
                          <span className="text-slate-400 dark:text-slate-500"> · {entry.member}</span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-400 dark:text-slate-500 hidden md:table-cell max-w-xs truncate">
                          {entry.notes || '—'}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-mono text-sm font-medium tabular-nums whitespace-nowrap ${
                            entry.group === 'R'
                              ? 'text-[#158060] dark:text-[#7CE0BD]'
                              : 'text-[#162640] dark:text-slate-100'
                          }`}
                        >
                          {entry.group === 'R' ? '+' : ''}
                          {maskEuro(entry.amount)}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(entry)}
                              aria-label={`Editar ${entry.category}`}
                              className="p-2 text-slate-400 hover:text-[#283E63] dark:hover:text-[#7CE0BD] min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteLedgerEntry(entry.id)}
                              aria-label={`Eliminar ${entry.category}`}
                              className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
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

          {/* 2-Column Split: Cashflow Chart + Smart Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 flex flex-col justify-between space-y-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-semibold text-[#162640] dark:text-white">
                      Fluxo Anual {selectedYear}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {familySettings.texts.financesSubtitle || 'Receitas vs. despesas por mês'}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#3DBA90] dark:bg-[#7CE0BD]" />
                      Receitas
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#283E63] dark:bg-[#6488B8]" />
                      Despesas
                    </span>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-12 gap-2 items-end h-44 pt-4 border-b border-slate-100 dark:border-slate-800/80">
                  {annual.months.map((m) => {
                    const incHeight = Math.max(3, Math.round((m.receitas / maxChartVal) * 140));
                    const expHeight = Math.max(3, Math.round((m.totalDespesas / maxChartVal) * 140));
                    const isSelected = m.month === selectedMonth;
                    return (
                      <button
                        key={m.month}
                        type="button"
                        onClick={() => onSelectMonth(m.month)}
                        title={`${MONTH_NAMES_PT[m.month - 1]}: Receita ${maskEuro(m.receitas)} / Despesa ${maskEuro(m.totalDespesas)}`}
                        className={`flex flex-col items-center justify-end h-full pb-2 rounded-lg transition-colors ${
                          isSelected
                            ? 'bg-[#85D9BB]/20 dark:bg-[#7CE0BD]/12'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-end gap-1 h-[140px]">
                          <div
                            style={{ height: `${incHeight}px` }}
                            className="w-1.5 sm:w-2 rounded-t-xs bg-[#3DBA90] dark:bg-[#7CE0BD] transition-all"
                          />
                          <div
                            style={{ height: `${expHeight}px` }}
                            className="w-1.5 sm:w-2 rounded-t-xs bg-[#283E63] dark:bg-[#6488B8] transition-all"
                          />
                        </div>
                        <span
                          className={`mt-1.5 text-[10px] ${
                            isSelected
                              ? 'text-[#283E63] dark:text-[#7CE0BD] font-semibold'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {MONTH_NAMES_PT[m.month - 1].slice(0, 3)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Emergency Fund Progress */}
              <div className="pt-2 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#162640] dark:text-slate-100">
                      Fundo de Emergência ({targetMonths} meses)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {maskEuro(annual.fundoEmergenciaAtual)} de {maskEuro(emergencyTarget)}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#158060] dark:text-[#7CE0BD] tabular-nums">
                    {emergencyPct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${emergencyPct}%` }}
                    className="h-full bg-gradient-to-r from-[#283E63] to-[#56CCA4] transition-all"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                  <span>Longo Prazo: {maskEuro(annual.investimentoLongoPrazoAtual)}</span>
                  <span>Em falta: {maskEuro(emergencyGap)}</span>
                </div>
              </div>
            </div>

            {/* Right: Smart Spending Alerts */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 flex flex-col">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#162640] dark:text-white">
                  Alertas Inteligentes
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Otimização para {MONTH_NAMES_PT[selectedMonth - 1]}
                </p>
              </div>

              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 overflow-y-auto">
                {insights.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                    Sem alertas para o período selecionado.
                  </p>
                ) : (
                  insights.map((ins) => (
                    <div key={ins.id} className="py-3.5 first:pt-1 last:pb-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          {ins.severity === 'critical' ? (
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                          ) : ins.severity === 'warning' ? (
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          ) : (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                          <div>
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {maskCurrencyText(ins.title)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                              {maskCurrencyText(ins.detail)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-medium whitespace-nowrap shrink-0 tabular-nums ${
                            ins.severity === 'critical'
                              ? 'text-rose-600 dark:text-rose-400'
                              : ins.severity === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {maskCurrencyText(ins.impactLabel)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'limits' && (
        <div className="space-y-6">
          <CategoryBudgetsPanel
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            monthlyEntries={monthly.entries}
          />
          <CategoryTrendPanel
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            allEntries={ledgerEntries}
            onSelectMonth={onSelectMonth}
          />
        </div>
      )}

      {subTab === 'goals' && (
        <div className="space-y-6">
          <MotivationOverviewPanel
            monthLabel={`${MONTH_NAMES_PT[selectedMonth - 1]} ${selectedYear}`}
            runway={runway}
            health={healthIndex}
          />
          <SavingsGoalsAndBalancesPanel
            totalEmergencyAccumulated={annual.fundoEmergenciaAtual}
            totalLongTermAccumulated={annual.investimentoLongoPrazoAtual}
            estimatedMonthlyPace={estimatedMonthlyPace}
          />
          <MemberSettlementPanel
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            allEntries={ledgerEntries}
          />
        </div>
      )}

      <MonthClosingModal
        open={showClosingModal}
        onClose={() => setShowClosingModal(false)}
        digest={closingDigest}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        healthScore={healthIndex.score}
        healthLevel={healthIndex.levelTitle}
      />

      <ExcelImportModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        onImportSuccess={(count, importedYear, firstMonth) => {
          onSelectYear(importedYear);
          if (firstMonth) onSelectMonth(firstMonth);
          setCopyFeedback(
            `${count} lançamento(s) importado(s) do Excel para ${importedYear} e encriptados no cofre.`
          );
          setTimeout(() => setCopyFeedback(''), 6000);
        }}
      />

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1320]/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#162640] dark:text-white">
                {editingEntry ? 'Editar Lançamento' : 'Novo Registo Financeiro'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Fechar"
                className="p-2 text-slate-400 hover:text-[#162640] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Grupo Orçamental
                </label>
                <select
                  value={formGroup}
                  onChange={(e) => {
                    const g = e.target.value as LedgerGroup;
                    setFormGroup(g);
                    setFormCategory(familySettings.categories[g]?.[0] ?? 'Geral');
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
                >
                  <option value="R">Receitas</option>
                  <option value="D1">Despesas Essenciais</option>
                  <option value="D2">Extras & Lazer</option>
                  <option value="RESERVA">Poupança & Reserva</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Categoria
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
                >
                  {modalCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Montante (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm font-mono text-[#162640] dark:text-white"
                    required
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Membro
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowInlineMemberAdd((prev) => !prev)}
                      className="text-[11px] font-medium text-[#158060] dark:text-[#7CE0BD] hover:underline"
                    >
                      {showInlineMemberAdd ? 'Fechar' : '+ Novo membro'}
                    </button>
                  </div>
                  <select
                    value={formMember}
                    onChange={(e) => setFormMember(e.target.value as FamilyMemberRole)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
                  >
                    {modalMembers.map((mName) => (
                      <option key={mName} value={mName}>
                        {mName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {showInlineMemberAdd && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] p-3 flex items-center gap-2">
                  <input
                    type="text"
                    value={inlineMemberName}
                    onChange={(e) => setInlineMemberName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleQuickAddMember();
                      }
                    }}
                    placeholder="Nome do membro (ex: Eu, Filho, Casa)"
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-1.5 text-xs text-[#162640] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleQuickAddMember()}
                    disabled={addingInlineMember || !inlineMemberName.trim()}
                    className="rounded-lg bg-[#283E63] dark:bg-[#7CE0BD] px-3 py-1.5 text-xs font-semibold text-white dark:text-[#0B1320] disabled:opacity-50 whitespace-nowrap"
                  >
                    {addingInlineMember ? 'A guardar...' : 'Adicionar'}
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ex: Detalhe ou referência (opcional)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#0B1320] disabled:opacity-60"
                >
                  {saving ? 'A encriptar...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Mobile 1-Thumb Floating Quick Action Button */}
      <button
        type="button"
        onClick={() => openNewModal()}
        aria-label="Novo registo financeiro"
        className="lg:hidden fixed bottom-20 right-4 z-30 h-12 w-12 rounded-full bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] text-white dark:text-[#0B1320] shadow-lg flex items-center justify-center transition-transform active:scale-95"
      >
        <Plus className="h-5 w-5" />
      </button>
    </div>
  );
};
