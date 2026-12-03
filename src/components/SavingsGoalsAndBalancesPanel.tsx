import React, { useEffect, useState } from 'react';
import { Check, Landmark, PiggyBank, Plus, Save, Trash2 } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { formatEuro } from '@/src/lib/analytics';
import { generateSecureId } from '@/src/lib/crypto';
import type { SavingsGoal } from '@/src/types/family';

interface SavingsGoalsAndBalancesPanelProps {
  totalEmergencyAccumulated: number;
  totalLongTermAccumulated: number;
}

export const SavingsGoalsAndBalancesPanel: React.FC<SavingsGoalsAndBalancesPanelProps> = ({
  totalEmergencyAccumulated,
  totalLongTermAccumulated,
}) => {
  const { familySettings, saveFamilySettings } = useFamilyVault();

  const [emergencyInitial, setEmergencyInitial] = useState(
    String(familySettings.initialBalances?.emergencyFund ?? 0)
  );
  const [longTermInitial, setLongTermInitial] = useState(
    String(familySettings.initialBalances?.longTermInvestments ?? 0)
  );
  const [savingBalances, setSavingBalances] = useState(false);
  const [balancesMsg, setBalancesMsg] = useState('');

  // Savings goals state
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');
  const [goalDate, setGoalDate] = useState('');

  useEffect(() => {
    setEmergencyInitial(String(familySettings.initialBalances?.emergencyFund ?? 0));
    setLongTermInitial(String(familySettings.initialBalances?.longTermInvestments ?? 0));
  }, [familySettings.initialBalances]);

  const goals = familySettings.savingsGoals ?? [];

  const handleSaveInitialBalances = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBalances(true);
    setBalancesMsg('');
    try {
      const ef = Math.max(0, Number(emergencyInitial.replace(',', '.')) || 0);
      const lt = Math.max(0, Number(longTermInitial.replace(',', '.')) || 0);
      await saveFamilySettings({
        ...familySettings,
        initialBalances: {
          emergencyFund: Number(ef.toFixed(2)),
          longTermInvestments: Number(lt.toFixed(2)),
        },
      });
      setBalancesMsg('Saldos iniciais atualizados.');
      setTimeout(() => setBalancesMsg(''), 4000);
    } finally {
      setSavingBalances(false);
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = goalTitle.trim();
    const targetVal = Number(goalTarget.replace(',', '.'));
    const currentVal = Math.max(0, Number(goalCurrent.replace(',', '.')) || 0);
    if (!cleanTitle || !Number.isFinite(targetVal) || targetVal <= 0) return;

    const nextGoal: SavingsGoal = {
      id: generateSecureId('goal'),
      title: cleanTitle.slice(0, 60),
      targetAmount: Number(targetVal.toFixed(2)),
      currentAmount: Number(currentVal.toFixed(2)),
      targetDate: goalDate || undefined,
    };

    await saveFamilySettings({
      ...familySettings,
      savingsGoals: [...goals, nextGoal],
    });
    setGoalTitle('');
    setGoalTarget('');
    setGoalCurrent('');
    setGoalDate('');
    setShowAddGoal(false);
  };

  const handleBumpGoal = async (goal: SavingsGoal, delta: number) => {
    const updated = goals.map((g) =>
      g.id === goal.id
        ? { ...g, currentAmount: Math.max(0, Number((g.currentAmount + delta).toFixed(2))) }
        : g
    );
    await saveFamilySettings({
      ...familySettings,
      savingsGoals: updated,
    });
  };

  const handleDeleteGoal = async (goalId: string) => {
    await saveFamilySettings({
      ...familySettings,
      savingsGoals: goals.filter((g) => g.id !== goalId),
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Saldos Iniciais / Património Acumulado */}
      <form
        onSubmit={handleSaveInitialBalances}
        className="lg:col-span-5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 flex flex-col justify-between space-y-5"
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#162640] dark:text-white">
                Saldos Iniciais & Reservas
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Inclua valores que já tinha acumulados antes de iniciar este controlo.
              </p>
            </div>
            <Landmark className="h-4 w-4 text-[#283E63] dark:text-[#7CE0BD] shrink-0 mt-1" />
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-[#F4F7FA] dark:bg-[#0B1320] p-3.5">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Fundo Emergência Total</p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#158060] dark:text-[#7CE0BD] tabular-nums">
                {formatEuro(totalEmergencyAccumulated)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Médio / Longo Prazo</p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#283E63] dark:text-[#7FA6DE] tabular-nums">
                {formatEuro(totalLongTermAccumulated)}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Saldo Inicial — Fundo de Emergência (€)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={emergencyInitial}
                onChange={(e) => setEmergencyInitial(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-sm font-mono text-[#162640] dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Saldo Inicial — Investimentos Médio/Longo Prazo (€)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={longTermInitial}
                onChange={(e) => setLongTermInitial(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-sm font-mono text-[#162640] dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-2">
          {balancesMsg && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#158060] dark:text-[#7CE0BD]">
              <Check className="h-3.5 w-3.5" />
              <span>{balancesMsg}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={savingBalances}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2.5 text-xs font-semibold text-white dark:text-[#0B1320] disabled:opacity-60 min-h-[40px]"
          >
            <Save className="h-3.5 w-3.5" />
            {savingBalances ? 'A guardar...' : 'Guardar Saldos Iniciais'}
          </button>
        </div>
      </form>

      {/* Objetivos de Poupança */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <PiggyBank className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h2 className="font-display text-base font-semibold text-[#162640] dark:text-white">
                Objetivos de Poupança
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Acompanhe metas específicas (ex.: Férias, Carro, Amortização, Entrada Casa).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddGoal((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A2840] px-3 py-1.5 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[36px]"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Objetivo
          </button>
        </div>

        {showAddGoal && (
          <form
            onSubmit={handleCreateGoal}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Nome do Objetivo
                </label>
                <input
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Ex: Férias de Verão"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-3 py-2 text-xs text-[#162640] dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Data Alvo (opcional)
                </label>
                <input
                  type="date"
                  value={goalDate}
                  onChange={(e) => setGoalDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-3 py-2 text-xs text-[#162640] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Meta (€)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="2500,00"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-mono text-[#162640] dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Já Poupado (€)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-mono text-[#162640] dark:text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddGoal(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#283E63] dark:bg-[#7CE0BD] px-4 py-1.5 text-xs font-semibold text-white dark:text-[#0B1320]"
              >
                Adicionar Objetivo
              </button>
            </div>
          </form>
        )}

        {goals.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Ainda não criou objetivos de poupança. Clique em <strong>Novo Objetivo</strong> para começar.
          </div>
        ) : (
          <div className="space-y-3">
            {goals.map((g) => {
              const pct = g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
              const remaining = Math.max(0, g.targetAmount - g.currentAmount);
              return (
                <div
                  key={g.id}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA]/60 dark:bg-[#0B1320]/70 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#162640] dark:text-white">{g.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatEuro(g.currentAmount)} de {formatEuro(g.targetAmount)}
                        {g.targetDate ? ` · Alvo: ${g.targetDate}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleBumpGoal(g, 50)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-1 text-[11px] font-mono font-semibold text-[#158060] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        +50€
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBumpGoal(g, 100)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-1 text-[11px] font-mono font-semibold text-[#283E63] dark:text-[#7FA6DE] hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        +100€
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGoal(g.id)}
                        aria-label={`Eliminar objetivo ${g.title}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full bg-gradient-to-r from-[#283E63] to-[#56CCA4] transition-all"
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{pct.toFixed(1)}% concluído</span>
                    <span>{remaining > 0 ? `Faltam ${formatEuro(remaining)}` : 'Meta atingida'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
