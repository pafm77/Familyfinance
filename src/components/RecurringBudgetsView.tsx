import React, { useMemo, useState } from 'react';
import { CalendarClock, Check, Plus, Power, Repeat, Trash2, X } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { ALL_BUDGET_CATEGORIES, MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import { formatEuro } from '@/src/lib/analytics';
import type { FamilyMemberRole, LedgerGroup, RecurrenceFrequency } from '@/src/types/family';

interface RecurringBudgetsViewProps {
  selectedYear: number;
  selectedMonth: number;
}

export const RecurringBudgetsView: React.FC<RecurringBudgetsViewProps> = ({
  selectedYear,
  selectedMonth,
}) => {
  const {
    recurringRules,
    ledgerEntries,
    addRecurringRule,
    toggleRecurringRule,
    deleteRecurringRule,
    applyRecurringToMonth,
  } = useFamilyVault();

  const [showAdd, setShowAdd] = useState(false);
  const [group, setGroup] = useState<LedgerGroup>('D1');
  const [category, setCategory] = useState(ALL_BUDGET_CATEGORIES.D1[9]);
  const [expectedAmount, setExpectedAmount] = useState('');
  const [monthlyCap, setMonthlyCap] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState('5');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [member, setMember] = useState<FamilyMemberRole>('Família');
  const [notes, setNotes] = useState('');
  const [applyingMsg, setApplyingMsg] = useState('');

  const spentThisMonthByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of ledgerEntries) {
      if (e.year === selectedYear && e.month === selectedMonth) {
        map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
      }
    }
    return map;
  }, [ledgerEntries, selectedYear, selectedMonth]);

  const handleApplyMonth = async () => {
    const count = await applyRecurringToMonth(selectedYear, selectedMonth);
    setApplyingMsg(
      count > 0
        ? `${count} rubrica(s) recorrente(s) aplicada(s) a ${MONTH_NAMES_PT[selectedMonth - 1]}.`
        : `Todas as rubricas recorrentes ativas já constam em ${MONTH_NAMES_PT[selectedMonth - 1]}.`
    );
    setTimeout(() => setApplyingMsg(''), 5000);
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const exp = Number(expectedAmount.replace(',', '.'));
    if (!Number.isFinite(exp) || exp <= 0) return;
    const cap = monthlyCap ? Number(monthlyCap.replace(',', '.')) : undefined;

    const activeMonths =
      frequency === 'monthly'
        ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
        : frequency === 'quarterly'
        ? [3, 6, 9, 12]
        : frequency === 'biannual'
        ? [5, 11]
        : [selectedMonth];

    await addRecurringRule(group, {
      category,
      expectedAmount: Number(exp.toFixed(2)),
      monthlyCap: cap && Number.isFinite(cap) ? Number(cap.toFixed(2)) : undefined,
      dayOfMonth: Math.max(1, Math.min(31, Number(dayOfMonth) || 1)),
      frequency,
      activeMonths,
      member,
      notes: notes.trim(),
    });
    setShowAdd(false);
    setExpectedAmount('');
    setMonthlyCap('');
    setNotes('');
  };

  const freqLabel: Record<RecurrenceFrequency, string> = {
    monthly: 'Mensal',
    quarterly: 'Trimestral',
    biannual: 'Semestral',
    annual: 'Anual',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Orçamentos Recorrentes & Tetos Inteligentes
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Monitorização automática de despesas fixas e tetos de gasto em {MONTH_NAMES_PT[selectedMonth - 1]} {selectedYear}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleApplyMonth}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <CalendarClock className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            Aplicar Regras a {MONTH_NAMES_PT[selectedMonth - 1].slice(0, 3)}
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="h-4 w-4" />
            Nova Regra
          </button>
        </div>
      </div>

      {applyingMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 px-4 py-3 text-xs font-medium text-teal-900 dark:text-teal-200">
          <Check className="h-4 w-4 shrink-0" />
          <span>{applyingMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {recurringRules.map((rule) => {
          const spent = spentThisMonthByCategory.get(rule.category) ?? 0;
          const cap = rule.monthlyCap ?? rule.expectedAmount;
          const pct = cap > 0 ? Math.min(100, (spent / cap) * 100) : 0;
          const isOver = rule.monthlyCap && spent > rule.monthlyCap;

          return (
            <div
              key={rule.id}
              className={`rounded-xl border p-5 bg-white dark:bg-slate-900 transition-opacity ${
                rule.active
                  ? 'border-slate-200 dark:border-slate-800'
                  : 'border-slate-200/60 dark:border-slate-800/60 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {rule.category}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {freqLabel[rule.frequency]} · Dia {rule.dayOfMonth} · {rule.member}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleRecurringRule(rule)}
                    aria-label={rule.active ? 'Desativar regra' : 'Ativar regra'}
                    className="p-2 text-slate-500 hover:text-teal-700 dark:hover:text-teal-400"
                  >
                    <Power className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRecurringRule(rule.id)}
                    aria-label={`Eliminar regra ${rule.category}`}
                    className="p-2 text-slate-500 hover:text-red-700 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-2 text-xs tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">
                  Gasto no mês:{' '}
                  <strong
                    className={`font-mono ${
                      isOver
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formatEuro(spent)}
                  </strong>
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  {rule.monthlyCap
                    ? `Teto: ${formatEuro(rule.monthlyCap)}`
                    : `Previsto: ${formatEuro(rule.expectedAmount)}`}
                </span>
              </div>

              <div className="mt-2 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${pct}%` }}
                  className={`h-full transition-all ${
                    isOver
                      ? 'bg-red-600'
                      : pct >= 85
                      ? 'bg-amber-600'
                      : 'bg-teal-700 dark:bg-teal-500'
                  }`}
                />
              </div>

              {rule.notes && (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{rule.notes}</p>
              )}
            </div>
          );
        })}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Repeat className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Nova Regra Recorrente
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                aria-label="Fechar"
                className="p-2 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRule} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Grupo
                  </label>
                  <select
                    value={group}
                    onChange={(e) => {
                      const g = e.target.value as LedgerGroup;
                      setGroup(g);
                      setCategory(ALL_BUDGET_CATEGORIES[g][0]);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="R">Receita (R)</option>
                    <option value="D1">Essencial (D1)</option>
                    <option value="D2">Não Essencial (D2)</option>
                    <option value="RESERVA">Reserva</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Periodicidade
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="monthly">Mensal</option>
                    <option value="quarterly">Trimestral</option>
                    <option value="biannual">Semestral</option>
                    <option value="annual">Anual</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Categoria
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  {ALL_BUDGET_CATEGORIES[group].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Valor (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={expectedAmount}
                    onChange={(e) => setExpectedAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Teto Alerta (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={monthlyCap}
                    onChange={(e) => setMonthlyCap(e.target.value)}
                    placeholder="Opcional"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Dia do Mês
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Membro
                </label>
                <select
                  value={member}
                  onChange={(e) => setMember(e.target.value as FamilyMemberRole)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  <option value="Família">Família</option>
                  <option value="Pedro">Pedro</option>
                  <option value="Cônjuge">Cônjuge</option>
                  <option value="Alice">Alice</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Nota
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  Guardar Regra
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
