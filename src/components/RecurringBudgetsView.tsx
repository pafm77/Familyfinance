import React, { useMemo, useState } from 'react';
import { CalendarClock, Check, Plus, Power, Repeat, Trash2, X } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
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
    user,
    userIndex,
    members,
    familySettings,
    recurringRules,
    ledgerEntries,
    addRecurringRule,
    toggleRecurringRule,
    deleteRecurringRule,
    applyRecurringToMonth,
  } = useFamilyVault();
  const { maskEuro } = usePrivacy();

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

  const [showAdd, setShowAdd] = useState(false);
  const [group, setGroup] = useState<LedgerGroup>('D1');
  const [category, setCategory] = useState(
    familySettings.categories.D1[0] ?? 'Geral'
  );
  const [expectedAmount, setExpectedAmount] = useState('');
  const [monthlyCap, setMonthlyCap] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState('5');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [member, setMember] = useState<FamilyMemberRole>(defaultMemberName);
  const [notes, setNotes] = useState('');
  const [applyingMsg, setApplyingMsg] = useState('');

  const modalCategories = useMemo(() => {
    const list = [...(familySettings.categories[group] ?? [])];
    if (category && !list.includes(category)) {
      list.unshift(category);
    }
    return list.length > 0 ? list : ['Geral'];
  }, [familySettings.categories, group, category]);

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
    pushUnique(member);
    return names.length > 0 ? names : ['Família'];
  }, [familySettings.members, ownerMemberName, members, member]);

  const spentThisMonthByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of ledgerEntries) {
      if (e.year === selectedYear && e.month === selectedMonth) {
        map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
      }
    }
    return map;
  }, [ledgerEntries, selectedYear, selectedMonth]);

  const openAddModal = () => {
    setGroup('D1');
    setCategory(familySettings.categories.D1[0] ?? 'Geral');
    setMember(defaultMemberName);
    setShowAdd(true);
  };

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
          <h2 className="font-display text-xl font-semibold text-[#162640] dark:text-white">
            Orçamentos Recorrentes
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {familySettings.texts.recurringSubtitle || 'Despesas fixas e tetos de gasto'} ·{' '}
            {MONTH_NAMES_PT[selectedMonth - 1]} {selectedYear}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleApplyMonth}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <CalendarClock className="h-3.5 w-3.5 text-[#283E63] dark:text-[#7CE0BD]" />
            Aplicar a {MONTH_NAMES_PT[selectedMonth - 1].slice(0, 3)}
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="h-4 w-4" />
            Nova Regra
          </button>
        </div>
      </div>

      {applyingMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#85D9BB] dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 px-4 py-3 text-xs font-medium text-[#162640] dark:text-[#7CE0BD]">
          <Check className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
          <span>{applyingMsg}</span>
        </div>
      )}

      {recurringRules.length === 0 ? (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Ainda não existem regras recorrentes. Crie a primeira para automatizar despesas fixas e tetos de alerta.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recurringRules.map((rule) => {
            const spent = spentThisMonthByCategory.get(rule.category) ?? 0;
            const cap = rule.monthlyCap ?? rule.expectedAmount;
            const pct = cap > 0 ? Math.min(100, (spent / cap) * 100) : 0;
            const isOver = rule.monthlyCap && spent > rule.monthlyCap;

            return (
              <div
                key={rule.id}
                className={`rounded-xl border p-5 bg-white dark:bg-[#131E30] transition-opacity ${
                  rule.active
                    ? 'border-slate-200/80 dark:border-slate-800/80'
                    : 'border-slate-200/40 dark:border-slate-800/40 opacity-50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-medium text-[#162640] dark:text-white">
                      {rule.category}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {freqLabel[rule.frequency]} · Dia {rule.dayOfMonth} · {rule.member}
                    </p>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleRecurringRule(rule)}
                      aria-label={rule.active ? 'Desativar regra' : 'Ativar regra'}
                      className={`p-2 transition-colors ${
                        rule.active
                          ? 'text-[#158060] dark:text-[#7CE0BD] hover:text-[#283E63] dark:hover:text-white'
                          : 'text-slate-400 hover:text-[#283E63] dark:hover:text-[#7CE0BD]'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRecurringRule(rule.id)}
                      aria-label={`Eliminar regra ${rule.category}`}
                      className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-baseline justify-between gap-2 text-xs tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400">
                    Atual:{' '}
                    <strong
                      className={`font-mono font-medium ${
                        isOver
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-[#162640] dark:text-white'
                      }`}
                    >
                      {maskEuro(spent)}
                    </strong>
                  </span>
                  <span className="font-mono text-slate-400 dark:text-slate-500">
                    {rule.monthlyCap
                      ? `Teto: ${maskEuro(rule.monthlyCap)}`
                      : `Previsto: ${maskEuro(rule.expectedAmount)}`}
                  </span>
                </div>

                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full transition-all ${
                      isOver
                        ? 'bg-rose-500'
                        : pct >= 85
                        ? 'bg-amber-500'
                        : 'bg-[#158060] dark:bg-[#7CE0BD]'
                    }`}
                  />
                </div>

                {rule.notes && (
                  <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">{rule.notes}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1320]/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Repeat className="h-4 w-4 text-[#283E63] dark:text-[#7CE0BD]" />
                <h3 className="font-display text-lg font-semibold text-[#162640] dark:text-white">
                  Nova Regra Recorrente
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                aria-label="Fechar"
                className="p-2 text-slate-400 hover:text-[#162640] dark:hover:text-white"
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
                      setCategory(familySettings.categories[g]?.[0] ?? 'Geral');
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
                  >
                    <option value="R">Receitas</option>
                    <option value="D1">Essenciais</option>
                    <option value="D2">Extras & Lazer</option>
                    <option value="RESERVA">Poupança & Reserva</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Periodicidade
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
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
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
                >
                  {modalCategories.map((c) => (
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
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm font-mono text-[#162640] dark:text-white"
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
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm font-mono text-[#162640] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Dia
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm font-mono text-[#162640] dark:text-white"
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
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
                >
                  {modalMembers.map((mName) => (
                    <option key={mName} value={mName}>
                      {mName}
                    </option>
                  ))}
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
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#0B1320]"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
