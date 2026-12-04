import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  Flag,
  PiggyBank,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import { formatEuro, type MonthClosingDigest } from '@/src/lib/analytics';

interface MonthClosingModalProps {
  open: boolean;
  onClose: () => void;
  digest: MonthClosingDigest;
  selectedYear: number;
  selectedMonth: number;
  healthScore: number;
  healthLevel: string;
}

export const MonthClosingModal: React.FC<MonthClosingModalProps> = ({
  open,
  onClose,
  digest,
  selectedYear,
  selectedMonth,
  healthScore,
  healthLevel,
}) => {
  const {
    familySettings,
    saveFamilySettings,
    addLedgerEntry,
    pushFamilyNotification,
  } = useFamilyVault();
  const { maskEuro, maskCurrencyText } = usePrivacy();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [closing, setClosing] = useState(false);
  const [allocateGoalId, setAllocateGoalId] = useState<string>('none');
  const [allocateAmount, setAllocateAmount] = useState('');
  const [allocationDone, setAllocationDone] = useState('');

  const goals = familySettings.savingsGoals ?? [];
  const closedMonths = familySettings.closedMonths ?? [];
  const isAlreadyClosed = closedMonths.includes(digest.monthKey);

  const defaultMemberName = useMemo(
    () =>
      familySettings.members[familySettings.members.length - 1]?.name ??
      familySettings.members[0]?.name ??
      'Família',
    [familySettings.members]
  );

  if (!open) return null;

  const handleQuickAllocate = async () => {
    const val = Number(allocateAmount.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0 || allocateGoalId === 'none') return;

    if (allocateGoalId === 'emergency_fund') {
      const emergencyCat =
        familySettings.categories.RESERVA.find((c) =>
          c.toLowerCase().includes('emergência')
        ) ??
        familySettings.categories.RESERVA[0] ??
        'Fundo de Emergência';

      await addLedgerEntry(selectedYear, selectedMonth, 'RESERVA', {
        category: emergencyCat,
        amount: Number(val.toFixed(2)),
        member: defaultMemberName,
        notes: `Reforço no fecho de ${digest.monthLabel}`,
      });
      setAllocationDone(`${maskEuro(val)} registado no Fundo de Emergência.`);
    } else {
      const targetGoal = goals.find((g) => g.id === allocateGoalId);
      if (targetGoal) {
        const updatedGoals = goals.map((g) =>
          g.id === targetGoal.id
            ? { ...g, currentAmount: Number((g.currentAmount + val).toFixed(2)) }
            : g
        );
        await saveFamilySettings({
          ...familySettings,
          savingsGoals: updatedGoals,
        });
        setAllocationDone(`${maskEuro(val)} adicionado ao objetivo "${targetGoal.title}".`);
      }
    }
    setAllocateAmount('');
    setAllocateGoalId('none');
  };

  const handleConfirmCloseMonth = async () => {
    setClosing(true);
    try {
      const nextClosed = isAlreadyClosed
        ? closedMonths
        : Array.from(new Set([...closedMonths, digest.monthKey])).sort();

      await saveFamilySettings({
        ...familySettings,
        closedMonths: nextClosed,
      });

      await pushFamilyNotification(
        `Fecho de ${digest.monthLabel} concluído`,
        `Saldo: ${formatEuro(digest.monthly.saldo)} · Saúde financeira: ${healthScore}/100 (${healthLevel}) · ${digest.victoryTitle}.`,
        'sistema'
      );
      onClose();
      setStep(1);
    } finally {
      setClosing(false);
    }
  };

  const handleReopenMonth = async () => {
    setClosing(true);
    try {
      await saveFamilySettings({
        ...familySettings,
        closedMonths: closedMonths.filter((k) => k !== digest.monthKey),
      });
      onClose();
      setStep(1);
    } finally {
      setClosing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1320]/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div>
            <p className="text-[11px] font-semibold text-[#158060] dark:text-[#7CE0BD]">
              Ritual em Família · Passo {step} de 3
            </p>
            <h3 className="mt-0.5 font-display text-lg font-semibold text-[#162640] dark:text-white">
              Fecho de {digest.monthLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              setStep(1);
            }}
            aria-label="Fechar janela"
            className="p-2 text-slate-400 hover:text-[#162640] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Stepper Indicator */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { num: 1 as const, label: 'Vitórias' },
            { num: 2 as const, label: 'Património' },
            { num: 3 as const, label: 'Encerrar' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors text-center ${
                step === s.num
                  ? 'bg-[#283E63] text-white dark:bg-[#7CE0BD] dark:text-[#0B1320] font-semibold'
                  : step > s.num
                  ? 'bg-[#85D9BB]/20 dark:bg-[#7CE0BD]/15 text-[#158060] dark:text-[#7CE0BD]'
                  : 'bg-[#F4F7FA] dark:bg-[#0B1320] text-slate-500 dark:text-slate-400'
              }`}
            >
              {s.num}. {s.label}
            </button>
          ))}
        </div>

        {/* STEP 1: Vitória & Atenção */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-[#F4F7FA] dark:bg-[#0B1320] p-4">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Receitas</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#158060] dark:text-[#7CE0BD] tabular-nums">
                  {maskEuro(digest.monthly.receitas)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Despesas</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#162640] dark:text-white tabular-nums">
                  {maskEuro(digest.monthly.totalDespesas)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Saldo</p>
                <p
                  className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
                    digest.monthly.saldo >= 0
                      ? 'text-[#158060] dark:text-[#7CE0BD]'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {maskEuro(digest.monthly.saldo)}
                </p>
              </div>
            </div>

            {digest.prevSaldoDelta !== null && (
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Evolução do saldo face ao mês anterior:{' '}
                <strong
                  className={
                    digest.prevSaldoDelta >= 0
                      ? 'text-[#158060] dark:text-[#7CE0BD]'
                      : 'text-rose-600 dark:text-rose-400'
                  }
                >
                  {digest.prevSaldoDelta >= 0 ? '+' : ''}
                  {maskEuro(digest.prevSaldoDelta)}
                </strong>
              </p>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-100 dark:border-slate-800/80">
              <div className="py-3.5 flex items-start gap-3">
                <Award className="h-4.5 w-4.5 text-[#158060] dark:text-[#7CE0BD] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-[#162640] dark:text-white">
                    Maior vitória: {digest.victoryTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {maskCurrencyText(digest.victoryDetail)}
                  </p>
                </div>
              </div>

              <div className="py-3.5 flex items-start gap-3">
                <AlertTriangle className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-[#162640] dark:text-white">
                    Ponto de atenção: {digest.attentionTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {maskCurrencyText(digest.attentionDetail)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Património & Destinar Excedente */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-[#F4F7FA] dark:bg-[#0B1320] p-4">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Tranquilidade</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[#162640] dark:text-white tabular-nums">
                    {digest.emergencyMonthsAfter.toFixed(1)} / {digest.targetMonths} meses
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Flag className="h-4 w-4 text-[#283E63] dark:text-[#7FA6DE] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Limites cumpridos</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[#162640] dark:text-white tabular-nums">
                    {digest.budgetTotalCount > 0
                      ? `${digest.budgetWinCount} de ${digest.budgetTotalCount}`
                      : 'Sem limites ativos'}
                  </p>
                </div>
              </div>
            </div>

            {digest.monthly.saldo > 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <PiggyBank className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <p className="text-xs font-semibold text-[#162640] dark:text-white">
                    Direcionar parte do excedente ({maskEuro(digest.monthly.saldo)})
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={allocateGoalId}
                    onChange={(e) => setAllocateGoalId(e.target.value)}
                    aria-label="Destino do reforço"
                    className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white"
                  >
                    <option value="none">Escolher destino (opcional)...</option>
                    <option value="emergency_fund">Fundo de Emergência</option>
                    {goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        Objetivo: {g.title}
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={allocateAmount}
                    onChange={(e) => setAllocateAmount(e.target.value)}
                    placeholder="Valor €"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs font-mono text-[#162640] dark:text-white"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  {allocationDone ? (
                    <span className="text-xs font-medium text-[#158060] dark:text-[#7CE0BD]">
                      {allocationDone}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      Opcional: reforce já antes de encerrar o mês.
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleQuickAllocate}
                    disabled={allocateGoalId === 'none' || !allocateAmount}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A2840] px-3 py-1.5 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] disabled:opacity-45 whitespace-nowrap"
                  >
                    Aplicar Reforço
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Neste mês não houve excedente líquido positivo para alocar a objetivos.
              </p>
            )}
          </div>
        )}

        {/* STEP 3: Encerrar & Partilhar */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#3DBA90]/40 dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#162640] dark:text-white">
                  Resumo final · {digest.monthLabel}
                </p>
                <span className="font-mono text-sm font-semibold text-[#158060] dark:text-[#7CE0BD] tabular-nums">
                  {healthScore}/100 ({healthLevel})
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Ao concluir o fecho, o mês fica marcado como revisto no cofre e todos os membros
                recebem uma notificação em tempo real com a conquista do mês.
              </p>
            </div>

            {isAlreadyClosed && (
              <div className="flex items-center justify-between gap-2 text-xs text-[#158060] dark:text-[#7CE0BD]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-4 w-4" />
                  Este mês já foi fechado em família.
                </span>
                <button
                  type="button"
                  onClick={handleReopenMonth}
                  disabled={closing}
                  className="text-xs underline text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"
                >
                  Reabrir mês
                </button>
              </div>
            )}
          </div>
        )}

        {/* Navigation Footer */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 min-h-[40px]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
            </button>
          ) : (
            <span />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[40px]"
            >
              Seguinte
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmCloseMonth}
              disabled={closing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#158060] hover:bg-[#11684E] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] disabled:opacity-60 min-h-[40px]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {closing
                ? 'A concluir...'
                : isAlreadyClosed
                ? 'Atualizar & Celebrar Novamente'
                : 'Concluir Fecho do Mês'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
