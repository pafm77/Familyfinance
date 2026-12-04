import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CalendarClock,
  Check,
  Landmark,
  PiggyBank,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import { computeGoalSimulation, formatEuro } from '@/src/lib/analytics';
import { generateSecureId } from '@/src/lib/crypto';
import type { SavingsGoal } from '@/src/types/family';

interface SavingsGoalsAndBalancesPanelProps {
  totalEmergencyAccumulated: number;
  totalLongTermAccumulated: number;
  estimatedMonthlyPace: number;
}

const MILESTONES = [25, 50, 75, 100] as const;
const BOOST_OPTIONS = [0, 25, 50, 100, 200] as const;

export const SavingsGoalsAndBalancesPanel: React.FC<SavingsGoalsAndBalancesPanelProps> = ({
  totalEmergencyAccumulated,
  totalLongTermAccumulated,
  estimatedMonthlyPace,
}) => {
  const { familySettings, saveFamilySettings, pushFamilyNotification } = useFamilyVault();
  const { maskEuro, maskCurrencyText } = usePrivacy();

  const [emergencyInitial, setEmergencyInitial] = useState(
    String(familySettings.initialBalances?.emergencyFund ?? 0)
  );
  const [longTermInitial, setLongTermInitial] = useState(
    String(familySettings.initialBalances?.longTermInvestments ?? 0)
  );
  const [savingBalances, setSavingBalances] = useState(false);
  const [balancesMsg, setBalancesMsg] = useState('');

  // Savings goals & dynamic conquest simulator state
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');
  const [goalDate, setGoalDate] = useState('');
  const [monthlyPaceDraft, setMonthlyPaceDraft] = useState(
    estimatedMonthlyPace > 0 ? String(Math.round(estimatedMonthlyPace)) : '150'
  );
  const [extraBoost, setExtraBoost] = useState<number>(50);
  const [celebrationBanner, setCelebrationBanner] = useState<{
    title: string;
    detail: string;
    completed: boolean;
  } | null>(null);

  useEffect(() => {
    setEmergencyInitial(String(familySettings.initialBalances?.emergencyFund ?? 0));
    setLongTermInitial(String(familySettings.initialBalances?.longTermInvestments ?? 0));
  }, [familySettings.initialBalances]);

  useEffect(() => {
    if (estimatedMonthlyPace > 0) {
      setMonthlyPaceDraft(String(Math.round(estimatedMonthlyPace)));
    }
  }, [estimatedMonthlyPace]);

  const goals = familySettings.savingsGoals ?? [];

  const activePace = useMemo(() => {
    const parsed = Number(monthlyPaceDraft.replace(',', '.'));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [monthlyPaceDraft]);

  const completedGoalsCount = useMemo(
    () => goals.filter((g) => g.targetAmount > 0 && g.currentAmount >= g.targetAmount).length,
    [goals]
  );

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
    const prevPct = goal.targetAmount > 0 ? (goal.currentAmount / goal.targetAmount) * 100 : 0;
    const nextAmount = Math.max(0, Number((goal.currentAmount + delta).toFixed(2)));
    const nextPct = goal.targetAmount > 0 ? (nextAmount / goal.targetAmount) * 100 : 0;

    const updated = goals.map((g) =>
      g.id === goal.id ? { ...g, currentAmount: nextAmount } : g
    );
    await saveFamilySettings({
      ...familySettings,
      savingsGoals: updated,
    });

    const crossedMilestone = [...MILESTONES]
      .reverse()
      .find((m) => prevPct < m && nextPct >= m);

    if (crossedMilestone) {
      const completed = crossedMilestone === 100;
      const title = completed
        ? `Objetivo concluído: ${goal.title}`
        : `Marco de ${crossedMilestone}% atingido em ${goal.title}`;
      const detail = completed
        ? `Atingiram os ${formatEuro(goal.targetAmount)} definidos em conjunto.`
        : `Já acumularam ${formatEuro(nextAmount)} de ${formatEuro(goal.targetAmount)}. Continuem assim!`;

      setCelebrationBanner({ title, detail, completed });
      if (completed) {
        await pushFamilyNotification(title, detail, 'sistema');
      }
    }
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
                {maskEuro(totalEmergencyAccumulated)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Médio / Longo Prazo</p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#283E63] dark:text-[#7FA6DE] tabular-nums">
                {maskEuro(totalLongTermAccumulated)}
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

      {/* Objetivos de Poupança + Simulador Dinâmico + Marcos */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <PiggyBank className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h2 className="font-display text-base font-semibold text-[#162640] dark:text-white">
                Objetivos de Poupança & Simulador de Conquista
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {goals.length > 0
                ? `${goals.length} objetivo(s) ativo(s) · ${completedGoalsCount} concluído(s) · Marcos aos 25%, 50%, 75% e 100%`
                : 'Acompanhe metas específicas e simule quando as vão atingir.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddGoal((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A2840] px-3 py-2 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Objetivo
          </button>
        </div>

        {/* Simulador de Ritmo & Reforço Mensal */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-[#F4F7FA] dark:bg-[#0B1320] p-3.5">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
            <div className="flex items-center gap-2">
              <label
                htmlFor="monthly-pace-input"
                className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
              >
                Ritmo mensal (€):
              </label>
              <input
                id="monthly-pace-input"
                type="number"
                min="0"
                step="10"
                value={monthlyPaceDraft}
                onChange={(e) => setMonthlyPaceDraft(e.target.value)}
                className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2 py-1 text-right font-mono text-xs font-semibold text-[#162640] dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
              Simular reforço:
            </span>
            {BOOST_OPTIONS.map((boost) => (
              <button
                key={boost}
                type="button"
                onClick={() => setExtraBoost(boost)}
                className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  extraBoost === boost
                    ? 'bg-[#283E63] text-white dark:bg-[#7CE0BD] dark:text-[#0B1320]'
                    : 'bg-white dark:bg-[#131E30] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:text-[#162640] dark:hover:text-white'
                }`}
              >
                {boost === 0 ? 'Atual' : `+${boost}€`}
              </button>
            ))}
          </div>
        </div>

        {/* Celebration Milestone Banner */}
        {celebrationBanner && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-[#3DBA90]/50 dark:border-[#7CE0BD]/40 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/12 px-4 py-3.5 transition-opacity motion-reduce:transition-none">
            <div className="flex items-start gap-2.5">
              <Award className="h-4.5 w-4.5 text-[#158060] dark:text-[#7CE0BD] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[#162640] dark:text-white">
                  {celebrationBanner.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {maskCurrencyText(celebrationBanner.detail)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCelebrationBanner(null)}
              aria-label="Fechar celebração"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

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
            Ainda não criou objetivos de poupança. Clique em <strong>Novo Objetivo</strong> para
            começar a simular datas de conquista.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {goals.map((g) => {
              const sim = computeGoalSimulation(g, activePace, extraBoost);
              const reachedMilestones = MILESTONES.filter((m) => sim.pct >= m);
              const latestMilestone =
                reachedMilestones.length > 0
                  ? reachedMilestones[reachedMilestones.length - 1]
                  : null;

              return (
                <div key={g.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-[#162640] dark:text-white truncate">
                          {g.title}
                        </p>
                        {latestMilestone !== null && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#158060] dark:text-[#7CE0BD] shrink-0">
                            <Award className="h-3.5 w-3.5" />
                            {latestMilestone === 100
                              ? 'Concluído'
                              : `Marco ${latestMilestone}%`}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {maskEuro(g.currentAmount)} de {maskEuro(g.targetAmount)}
                        {g.targetDate ? ` · Alvo: ${g.targetDate}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleBumpGoal(g, 50)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-1.5 text-[11px] font-mono font-semibold text-[#158060] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        +50€
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBumpGoal(g, 100)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-1.5 text-[11px] font-mono font-semibold text-[#283E63] dark:text-[#7FA6DE] hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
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

                  {/* Progress bar with 25/50/75% milestone ticks */}
                  <div className="relative h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${sim.pct}%` }}
                      className={`h-full transition-all motion-reduce:transition-none ${
                        sim.pct >= 100
                          ? 'bg-[#158060] dark:bg-[#7CE0BD]'
                          : 'bg-gradient-to-r from-[#283E63] to-[#56CCA4]'
                      }`}
                    />
                    {[25, 50, 75].map((tick) => (
                      <span
                        key={tick}
                        aria-hidden="true"
                        style={{ left: `${tick}%` }}
                        className="absolute top-0 bottom-0 w-px bg-white/60 dark:bg-[#0B1320]/70"
                      />
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {sim.pct.toFixed(1)}% concluído ·{' '}
                      {sim.remaining > 0 ? `Faltam ${maskEuro(sim.remaining)}` : 'Meta atingida'}
                    </span>

                    {sim.remaining > 0 && (
                      <span className="text-right">
                        {sim.projectedDateCurrent ? (
                          <>
                            Ritmo atual:{' '}
                            <strong className="font-medium text-[#162640] dark:text-slate-200">
                              {sim.projectedDateCurrent}
                            </strong>
                            {extraBoost > 0 && sim.projectedDateBoost && (
                              <>
                                {' · '}
                                <span className="text-[#158060] dark:text-[#7CE0BD] font-semibold">
                                  +{extraBoost}€/mês: {sim.projectedDateBoost}
                                  {sim.monthsSaved > 0
                                    ? ` (-${sim.monthsSaved} ${sim.monthsSaved === 1 ? 'mês' : 'meses'})`
                                    : ''}
                                </span>
                              </>
                            )}
                          </>
                        ) : sim.projectedDateBoost ? (
                          <span className="text-[#158060] dark:text-[#7CE0BD] font-semibold">
                            Com +{extraBoost}€/mês: {sim.projectedDateBoost} ({sim.monthsWithBoost}{' '}
                            {sim.monthsWithBoost === 1 ? 'mês' : 'meses'})
                          </span>
                        ) : (
                          'Defina um ritmo ou reforço mensal acima para prever a data.'
                        )}
                      </span>
                    )}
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
