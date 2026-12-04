import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Scale, Users } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import { getMemberStyle } from '@/src/data/familyDefaults';
import { computeMemberBreakdowns } from '@/src/lib/analytics';
import type { LedgerEntry } from '@/src/types/family';

interface MemberSettlementPanelProps {
  selectedYear: number;
  selectedMonth: number;
  allEntries: LedgerEntry[];
}

const GENERIC_GROUP_NAMES = new Set(['família', 'familia', 'casa', 'todos', 'ambos', 'comum']);

export const MemberSettlementPanel: React.FC<MemberSettlementPanelProps> = ({
  selectedYear,
  selectedMonth,
  allEntries,
}) => {
  const { familySettings } = useFamilyVault();
  const { maskEuro } = usePrivacy();
  const [scope, setScope] = useState<'month' | 'year'>('month');
  const [splitMode, setSplitMode] = useState<'equal' | 'proportional'>('equal');

  const configuredNames = useMemo(
    () => familySettings.members.map((m) => m.name),
    [familySettings.members]
  );

  const periodEntries = useMemo(() => {
    return allEntries.filter((e) =>
      scope === 'month'
        ? e.year === selectedYear && e.month === selectedMonth
        : e.year === selectedYear
    );
  }, [allEntries, scope, selectedYear, selectedMonth]);

  const breakdowns = useMemo(
    () => computeMemberBreakdowns(periodEntries, configuredNames),
    [periodEntries, configuredNames]
  );

  const defaultSplitParticipants = useMemo(() => {
    const personal = breakdowns
      .map((b) => b.member)
      .filter((name) => !GENERIC_GROUP_NAMES.has(name.trim().toLowerCase()));
    if (personal.length >= 2) return personal;
    return breakdowns.map((b) => b.member);
  }, [breakdowns]);

  const [participants, setParticipants] = useState<string[]>(defaultSplitParticipants);

  useEffect(() => {
    setParticipants((prev) => {
      const valid = prev.filter((p) => breakdowns.some((b) => b.member === p));
      return valid.length >= 1 ? valid : defaultSplitParticipants;
    });
  }, [breakdowns, defaultSplitParticipants]);

  const toggleParticipant = (member: string) => {
    setParticipants((prev) => {
      if (prev.includes(member)) {
        return prev.length > 1 ? prev.filter((p) => p !== member) : prev;
      }
      return [...prev, member];
    });
  };

  const settlement = useMemo(() => {
    const activeRows = breakdowns.filter((b) => participants.includes(b.member));
    const totalExpenses = activeRows.reduce((acc, r) => acc + r.despesas, 0);
    const totalIncome = activeRows.reduce((acc, r) => acc + r.receitas, 0);

    if (activeRows.length < 2 || totalExpenses <= 0) {
      return { quotas: new Map<string, number>(), transfers: [] as Array<{ from: string; to: string; amount: number }> };
    }

    const quotas = new Map<string, number>();
    const balances: Array<{ member: string; net: number }> = [];

    for (const r of activeRows) {
      const share =
        splitMode === 'proportional' && totalIncome > 0
          ? totalExpenses * (r.receitas / totalIncome)
          : totalExpenses / activeRows.length;
      quotas.set(r.member, share);
      balances.push({ member: r.member, net: r.despesas - share });
    }

    const debtors = balances
      .filter((b) => b.net < -0.01)
      .map((b) => ({ member: b.member, amt: Math.abs(b.net) }))
      .sort((a, b) => b.amt - a.amt);

    const creditors = balances
      .filter((b) => b.net > 0.01)
      .map((b) => ({ member: b.member, amt: b.net }))
      .sort((a, b) => b.amt - a.amt);

    const transfers: Array<{ from: string; to: string; amount: number }> = [];
    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
      const amount = Math.min(debtors[i].amt, creditors[j].amt);
      if (amount > 0.01) {
        transfers.push({
          from: debtors[i].member,
          to: creditors[j].member,
          amount: Number(amount.toFixed(2)),
        });
      }
      debtors[i].amt -= amount;
      creditors[j].amt -= amount;
      if (debtors[i].amt <= 0.01) i++;
      if (creditors[j].amt <= 0.01) j++;
    }

    return { quotas, transfers };
  }, [breakdowns, participants, splitMode]);

  return (
    <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 dark:border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#283E63] dark:text-[#7CE0BD] shrink-0" />
            <h2 className="font-display text-base font-semibold text-[#162640] dark:text-white">
              Resumo por Membro & Acerto de Contas
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Veja quanto cada membro recebeu, pagou e o acerto equilibrado em{' '}
            {scope === 'month'
              ? `${MONTH_NAMES_PT[selectedMonth - 1]} ${selectedYear}`
              : `todo o ano de ${selectedYear}`}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#F4F7FA] dark:bg-[#0B1320] p-1">
            <button
              type="button"
              onClick={() => setScope('month')}
              className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                scope === 'month'
                  ? 'bg-white dark:bg-[#1A2840] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Mês
            </button>
            <button
              type="button"
              onClick={() => setScope('year')}
              className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                scope === 'year'
                  ? 'bg-white dark:bg-[#1A2840] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Ano
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#F4F7FA] dark:bg-[#0B1320] p-1">
            <button
              type="button"
              onClick={() => setSplitMode('equal')}
              className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                splitMode === 'equal'
                  ? 'bg-white dark:bg-[#1A2840] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Divisão 50/50
            </button>
            <button
              type="button"
              onClick={() => setSplitMode('proportional')}
              className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                splitMode === 'proportional'
                  ? 'bg-white dark:bg-[#1A2840] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Proporcional ao Salário
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 dark:border-slate-800/80 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              <th className="py-2.5 px-3">Incluir na Divisão</th>
              <th className="py-2.5 px-3">Membro</th>
              <th className="py-2.5 px-3 text-right">Receitas</th>
              <th className="py-2.5 px-3 text-right">Despesas Pagas</th>
              <th className="py-2.5 px-3 text-right">Reservas</th>
              <th className="py-2.5 px-3 text-right">Quota / Diferença</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs sm:text-sm">
            {breakdowns.map((b) => {
              const style = getMemberStyle(familySettings.members, b.member);
              const included = participants.includes(b.member);
              const quota = settlement.quotas.get(b.member);
              const diff = quota !== undefined ? b.despesas - quota : null;

              return (
                <tr key={b.member} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="py-3 px-3">
                    <input
                      type="checkbox"
                      checked={included}
                      onChange={() => toggleParticipant(b.member)}
                      aria-label={`Incluir ${b.member} no acerto`}
                      className="h-4 w-4 rounded border-slate-300 text-[#283E63] focus:ring-[#283E63]"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <span className="inline-flex items-center gap-2 font-medium text-[#162640] dark:text-white">
                      <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                      {b.member}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[#158060] dark:text-[#7CE0BD] tabular-nums">
                    {maskEuro(b.receitas)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[#162640] dark:text-slate-100 tabular-nums">
                    {maskEuro(b.despesas)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-sky-700 dark:text-sky-400 tabular-nums">
                    {maskEuro(b.reservas)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {diff === null ? (
                      <span className="text-slate-400 dark:text-slate-500">—</span>
                    ) : Math.abs(diff) < 0.02 ? (
                      <span className="text-slate-400 dark:text-slate-400">Equilibrado</span>
                    ) : diff > 0 ? (
                      <span className="text-[#158060] dark:text-[#7CE0BD] font-semibold">
                        +{maskEuro(diff)} a receber
                      </span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 font-semibold">
                        {maskEuro(diff)} a acertar
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA]/80 dark:bg-[#0B1320]/80 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#162640] dark:text-white">
          <Scale className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD]" />
          <span>Acerto Sugerido entre Membros</span>
        </div>
        {settlement.transfers.length === 0 ? (
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Sem transferências necessárias neste período (ou menos de 2 membros selecionados com despesas).
          </p>
        ) : (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {settlement.transfers.map((t, idx) => (
              <div
                key={`${t.from}_${t.to}_${idx}`}
                className="inline-flex items-center gap-2 rounded-lg border border-[#85D9BB]/50 dark:border-[#7CE0BD]/30 bg-white dark:bg-[#131E30] px-3 py-2 text-xs"
              >
                <span className="font-semibold text-[#162640] dark:text-white">{t.from}</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD]" />
                <span className="font-semibold text-[#162640] dark:text-white">{t.to}</span>
                <span className="font-mono font-semibold text-[#158060] dark:text-[#7CE0BD] tabular-nums">
                  {maskEuro(t.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
