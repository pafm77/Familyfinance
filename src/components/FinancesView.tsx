import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { ALL_BUDGET_CATEGORIES, MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import {
  computeAnnualOverview,
  computeMonthlySummary,
  formatEuro,
  generateSmartInsights,
} from '@/src/lib/analytics';
import { exportAnnualCsv, exportMonthlyCsv, exportMonthlyPdf } from '@/src/lib/exporters';
import type { FamilyMemberRole, LedgerEntry, LedgerGroup } from '@/src/types/family';

interface FinancesViewProps {
  selectedYear: number;
  selectedMonth: number;
  onSelectMonth: (month: number) => void;
  onSelectYear: (year: number) => void;
}

export const FinancesView: React.FC<FinancesViewProps> = ({
  selectedYear,
  selectedMonth,
  onSelectMonth,
  onSelectYear,
}) => {
  const {
    vault,
    ledgerEntries,
    recurringRules,
    addLedgerEntry,
    updateLedgerEntry,
    deleteLedgerEntry,
  } = useFamilyVault();

  const [groupFilter, setGroupFilter] = useState<'ALL' | LedgerGroup>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);

  // Form state
  const [formGroup, setFormGroup] = useState<LedgerGroup>('D1');
  const [formCategory, setFormCategory] = useState(ALL_BUDGET_CATEGORIES.D1[9]); // Supermercado
  const [formAmount, setFormAmount] = useState('');
  const [formMember, setFormMember] = useState<FamilyMemberRole>('Família');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const targetMonths = vault?.emergencyFundTargetMonths ?? 6;

  const annual = useMemo(
    () => computeAnnualOverview(ledgerEntries, selectedYear),
    [ledgerEntries, selectedYear]
  );

  const monthly = useMemo(
    () => computeMonthlySummary(ledgerEntries, selectedYear, selectedMonth),
    [ledgerEntries, selectedYear, selectedMonth]
  );

  const insights = useMemo(
    () =>
      generateSmartInsights(
        ledgerEntries,
        recurringRules,
        selectedYear,
        selectedMonth,
        targetMonths
      ),
    [ledgerEntries, recurringRules, selectedYear, selectedMonth, targetMonths]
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

  const openNewModal = () => {
    setEditingEntry(null);
    setFormGroup('D1');
    setFormCategory(ALL_BUDGET_CATEGORIES.D1[9]);
    setFormAmount('');
    setFormMember('Família');
    setFormNotes('');
    setShowModal(true);
  };

  const openEditModal = (entry: LedgerEntry) => {
    setEditingEntry(entry);
    setFormGroup(entry.group);
    setFormCategory(entry.category);
    setFormAmount(String(entry.amount));
    setFormMember(entry.member);
    setFormNotes(entry.notes ?? '');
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

  const groupLabelMap: Record<LedgerGroup, string> = {
    R: 'Receita',
    D1: 'Essencial (D1)',
    D2: 'Não Essencial (D2)',
    RESERVA: 'Reserva / Investimento',
  };

  return (
    <div className="space-y-6">
      {/* Toolbar: Year/Month Selector + Primary Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Selecionar ano"
            value={selectedYear}
            onChange={(e) => onSelectYear(Number(e.target.value))}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-white min-h-[40px]"
          >
            {[2025, 2026, 2027].map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 dark:bg-slate-800/80 p-1 max-w-full">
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
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
            onClick={() =>
              exportMonthlyCsv(vault?.name ?? 'Família', ledgerEntries, selectedYear, selectedMonth)
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
            CSV Mês
          </button>
          <button
            type="button"
            onClick={() => exportAnnualCsv(vault?.name ?? 'Família', ledgerEntries, selectedYear)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Download className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
            CSV Anual
          </button>
          <button
            type="button"
            onClick={() =>
              exportMonthlyPdf(
                vault?.name ?? 'Família',
                ledgerEntries,
                insights,
                selectedYear,
                selectedMonth,
                targetMonths
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <FileText className="h-3.5 w-3.5 text-red-700 dark:text-red-400" />
            Exportar PDF
          </button>
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="h-4 w-4" />
            Novo Registo
          </button>
        </div>
      </div>

      {/* 4-Column Monthly KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Receitas · {MONTH_NAMES_PT[selectedMonth - 1]}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatEuro(monthly.receitas)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Acumulado {selectedYear}: {formatEuro(annual.totalReceitas)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Despesas Essenciais (D1)
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatEuro(monthly.essenciais)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Média mensal: {formatEuro(annual.mediaMensalEssencial)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Não Essenciais (D2)
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatEuro(monthly.naoEssenciais)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Acumulado {selectedYear}: {formatEuro(annual.totalNaoEssenciais)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Saldo Mensal (R − D1 − D2)
          </p>
          <div className="mt-2 flex items-center gap-2">
            {monthly.saldo >= 0 ? (
              <TrendingUp className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <TrendingDown className="h-5 w-5 text-red-700 dark:text-red-400 shrink-0" />
            )}
            <p
              className={`font-mono text-2xl font-semibold tabular-nums ${
                monthly.saldo >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {formatEuro(monthly.saldo)}
            </p>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {monthly.saldo >= 0 ? 'Excedente' : 'Défice'} · Sobra: {monthly.taxaPoupancaPct.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* 2-Column Split: Annual Cashflow Chart + Emergency Fund & Smart Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: 12-Month Cashflow Chart & Emergency Reserve */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Fluxo Anual {selectedYear} — Receitas vs. Despesas
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Toque num mês para inspecionar os lançamentos e alertas desse período
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-teal-700" />
                  Receitas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-slate-400 dark:bg-slate-500" />
                  Despesas
                </span>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-12 gap-2 items-end h-44 pt-4 border-b border-slate-100 dark:border-slate-800">
              {annual.months.map((m) => {
                const incHeight = Math.max(4, Math.round((m.receitas / maxChartVal) * 140));
                const expHeight = Math.max(4, Math.round((m.totalDespesas / maxChartVal) * 140));
                const isSelected = m.month === selectedMonth;
                return (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => onSelectMonth(m.month)}
                    title={`${MONTH_NAMES_PT[m.month - 1]}: Receita ${formatEuro(m.receitas)} / Despesa ${formatEuro(m.totalDespesas)}`}
                    className={`group flex flex-col items-center justify-end h-full pb-2 rounded-lg transition-colors ${
                      isSelected ? 'bg-slate-100/80 dark:bg-slate-800/80' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-end gap-1 h-[140px]">
                      <div
                        style={{ height: `${incHeight}px` }}
                        className="w-2 sm:w-2.5 rounded-t-xs bg-teal-700 dark:bg-teal-500 transition-all"
                      />
                      <div
                        style={{ height: `${expHeight}px` }}
                        className="w-2 sm:w-2.5 rounded-t-xs bg-slate-400 dark:bg-slate-600 transition-all"
                      />
                    </div>
                    <span
                      className={`mt-1.5 text-[10px] font-medium ${
                        isSelected
                          ? 'text-teal-700 dark:text-teal-400 font-semibold'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {MONTH_NAMES_PT[m.month - 1].slice(0, 3)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Emergency Fund & Long-term Investments Strip */}
          <div className="pt-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Fundo de Emergência & Reservas ({selectedYear})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Acumulado: {formatEuro(annual.fundoEmergenciaAtual)} · Meta ({targetMonths}m essenciais): {formatEuro(emergencyTarget)}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                {emergencyPct.toFixed(1)}% completo
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${emergencyPct}%` }}
                className="h-full bg-teal-700 dark:bg-teal-500 transition-all"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>Investimentos Médio/Longo Prazo: {formatEuro(annual.investimentoLongoPrazoAtual)}</span>
              <span>Falta para completar o Fundo: {formatEuro(emergencyGap)}</span>
            </div>
          </div>
        </div>

        {/* Right: Smart Spending Alerts */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Alertas de Saúde Financeira
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Análise automática personalizada para {MONTH_NAMES_PT[selectedMonth - 1]}
              </p>
            </div>
            <ShieldCheck className="h-5 w-5 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 flex-1 overflow-y-auto">
            {insights.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                Sem alertas críticos para o período selecionado.
              </p>
            ) : (
              insights.map((ins) => (
                <div key={ins.id} className="py-3.5 first:pt-1 last:pb-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {ins.severity === 'critical' ? (
                        <AlertTriangle className="mt-0.5 h-4 w-4 text-red-700 dark:text-red-400 shrink-0" />
                      ) : ins.severity === 'warning' ? (
                        <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      )}
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {ins.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {ins.detail}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-mono text-xs font-semibold whitespace-nowrap shrink-0 tabular-nums ${
                        ins.severity === 'critical'
                          ? 'text-red-700 dark:text-red-400'
                          : ins.severity === 'warning'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {ins.impactLabel}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex flex-col gap-3 p-5 border-b border-slate-200 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
            {(
              [
                { id: 'ALL', label: 'Todos' },
                { id: 'R', label: 'Receitas' },
                { id: 'D1', label: 'Essenciais (D1)' },
                { id: 'D2', label: 'Não Essenciais (D2)' },
                { id: 'RESERVA', label: 'Reservas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  groupFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar rubrica, membro ou nota..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none min-h-[40px]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-5">Categoria / Rubrica</th>
                <th className="py-3 px-4">Classificação · Membro</th>
                <th className="py-3 px-4 hidden md:table-cell">Notas</th>
                <th className="py-3 px-4 text-right">Montante</th>
                <th className="py-3 px-5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-5 text-center text-sm text-slate-500 dark:text-slate-400">
                    Nenhum lançamento encontrado para {MONTH_NAMES_PT[selectedMonth - 1]} {selectedYear}.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-5 font-medium text-slate-900 dark:text-white">
                      {entry.category}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {groupLabelMap[entry.group]} · {entry.member}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell max-w-xs truncate">
                      {entry.notes || '—'}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                        entry.group === 'R'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : entry.group === 'RESERVA'
                          ? 'text-teal-700 dark:text-teal-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {entry.group === 'R' ? '+' : ''}
                      {formatEuro(entry.amount)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(entry)}
                          aria-label={`Editar ${entry.category}`}
                          className="p-2 text-slate-500 hover:text-teal-700 dark:hover:text-teal-400 min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteLedgerEntry(entry.id)}
                          aria-label={`Eliminar ${entry.category}`}
                          className="p-2 text-slate-500 hover:text-red-700 dark:hover:text-red-400 min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
                        >
                          <Trash2 className="h-4 w-4" />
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

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {editingEntry ? 'Editar Lançamento' : 'Novo Registo Financeiro'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Fechar"
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white"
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
                    setFormCategory(ALL_BUDGET_CATEGORIES[g][0]);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  <option value="R">Receita (R)</option>
                  <option value="D1">Despesa Essencial (D1)</option>
                  <option value="D2">Despesa Não Essencial (D2)</option>
                  <option value="RESERVA">Reserva / Fundo de Emergência</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Categoria
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  {ALL_BUDGET_CATEGORIES[formGroup].map((cat) => (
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
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Membro
                  </label>
                  <select
                    value={formMember}
                    onChange={(e) => setFormMember(e.target.value as FamilyMemberRole)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="Família">Família</option>
                    <option value="Pedro">Pedro</option>
                    <option value="Cônjuge">Cônjuge</option>
                    <option value="Alice">Alice</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ex: Fatura farmácia Alice"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? 'A encriptar...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
