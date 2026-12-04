import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, TrendingDown, TrendingUp } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import type { LedgerEntry, LedgerGroup } from '@/src/types/family';

interface CategoryTrendPanelProps {
  selectedYear: number;
  selectedMonth: number;
  allEntries: LedgerEntry[];
  onSelectMonth: (month: number) => void;
}

interface CategoryOption {
  name: string;
  group: LedgerGroup;
}

const GROUP_LABELS: Record<LedgerGroup, string> = {
  D1: 'Essenciais (D1)',
  D2: 'Não Essenciais (D2)',
  R: 'Receitas (R)',
  RESERVA: 'Reservas',
};

export const CategoryTrendPanel: React.FC<CategoryTrendPanelProps> = ({
  selectedYear,
  selectedMonth,
  allEntries,
  onSelectMonth,
}) => {
  const { familySettings } = useFamilyVault();
  const { maskEuro } = usePrivacy();

  const categoryGroups = useMemo(() => {
    const seen = new Set<string>();
    const options: CategoryOption[] = [];

    const order: LedgerGroup[] = ['D1', 'D2', 'R', 'RESERVA'];
    for (const g of order) {
      for (const cat of familySettings.categories[g] ?? []) {
        const key = cat.trim().toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          options.push({ name: cat, group: g });
        }
      }
    }

    for (const entry of allEntries) {
      const key = entry.category.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        options.push({ name: entry.category, group: entry.group });
      }
    }

    return options;
  }, [familySettings.categories, allEntries]);

  const defaultCategory = useMemo(() => {
    // Prefer the highest-spend D1/D2 category in selectedYear, else first available
    const totals = new Map<string, number>();
    for (const e of allEntries) {
      if (e.year === selectedYear && (e.group === 'D1' || e.group === 'D2')) {
        totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount);
      }
    }
    let topCat = '';
    let topVal = 0;
    for (const [cat, val] of totals.entries()) {
      if (val > topVal) {
        topVal = val;
        topCat = cat;
      }
    }
    return topCat || categoryGroups[0]?.name || 'Geral';
  }, [allEntries, selectedYear, categoryGroups]);

  const [selectedCategory, setSelectedCategory] = useState<string>(defaultCategory);

  useEffect(() => {
    const exists = categoryGroups.some(
      (c) => c.name.trim().toLowerCase() === selectedCategory.trim().toLowerCase()
    );
    if (!exists && defaultCategory) {
      setSelectedCategory(defaultCategory);
    }
  }, [categoryGroups, selectedCategory, defaultCategory]);

  const activeGroup: LedgerGroup = useMemo(() => {
    const match = categoryGroups.find(
      (c) => c.name.trim().toLowerCase() === selectedCategory.trim().toLowerCase()
    );
    return match?.group ?? 'D1';
  }, [categoryGroups, selectedCategory]);

  const trend = useMemo(() => {
    const targetKey = selectedCategory.trim().toLowerCase();
    const monthlyTotals = Array.from({ length: 12 }, (_, idx) => ({
      month: idx + 1,
      amount: 0,
    }));

    const prevMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
    const prevYear = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
    let prevAmount = 0;

    for (const e of allEntries) {
      if (e.category.trim().toLowerCase() !== targetKey) continue;
      if (e.year === selectedYear && e.month >= 1 && e.month <= 12) {
        monthlyTotals[e.month - 1].amount += e.amount;
      }
      if (e.year === prevYear && e.month === prevMonth) {
        prevAmount += e.amount;
      }
    }

    const currentAmount = monthlyTotals[selectedMonth - 1]?.amount ?? 0;
    const diff = currentAmount - prevAmount;
    const pctChange = prevAmount > 0 ? (diff / prevAmount) * 100 : null;

    const yearTotal = monthlyTotals.reduce((acc, m) => acc + m.amount, 0);
    const activeMonths = monthlyTotals.filter((m) => m.amount > 0);
    const avgActive = activeMonths.length > 0 ? yearTotal / activeMonths.length : 0;

    let peakMonth = 1;
    let peakAmount = 0;
    for (const m of monthlyTotals) {
      if (m.amount > peakAmount) {
        peakAmount = m.amount;
        peakMonth = m.month;
      }
    }

    const budgetLimit = familySettings.categoryBudgets?.[selectedCategory] ?? 0;
    const maxVal = Math.max(10, budgetLimit, ...monthlyTotals.map((m) => m.amount));

    return {
      monthlyTotals,
      currentAmount,
      prevAmount,
      prevLabel:
        selectedMonth === 1
          ? `${MONTH_NAMES_PT[11].slice(0, 3)} ${prevYear}`
          : MONTH_NAMES_PT[prevMonth - 1],
      diff,
      pctChange,
      yearTotal,
      avgActive,
      peakMonth,
      peakAmount,
      budgetLimit,
      maxVal,
    };
  }, [allEntries, selectedCategory, selectedYear, selectedMonth, familySettings.categoryBudgets]);

  const isExpenseGroup = activeGroup === 'D1' || activeGroup === 'D2';
  const isPositiveChangeGood = !isExpenseGroup;
  const deltaIsGood =
    trend.diff === 0 ? true : isPositiveChangeGood ? trend.diff > 0 : trend.diff < 0;

  return (
    <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 dark:border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#283E63] dark:text-[#7CE0BD] shrink-0" />
            <h2 className="font-display text-base font-semibold text-[#162640] dark:text-white">
              Evolução & Comparador por Categoria · {selectedYear}
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Compare qualquer categoria mês a mês ao longo de 12 meses. Clique numa barra para mudar o mês ativo.
          </p>
        </div>

        <select
          aria-label="Selecionar categoria para comparação"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs font-medium text-[#162640] dark:text-white min-h-[40px] sm:min-w-[220px]"
        >
          {(['D1', 'D2', 'R', 'RESERVA'] as LedgerGroup[]).map((g) => {
            const items = categoryGroups.filter((c) => c.group === g);
            if (items.length === 0) return null;
            return (
              <optgroup key={g} label={GROUP_LABELS[g]}>
                {items.map((c) => (
                  <option key={`${g}_${c.name}`} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
      </div>

      {/* 4-Column Comparison Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-[#F4F7FA]/70 dark:bg-[#0B1320]/70">
        <div className="p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {MONTH_NAMES_PT[selectedMonth - 1]} {selectedYear}
          </p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#162640] dark:text-white tabular-nums">
            {maskEuro(trend.currentAmount)}
          </p>
          {trend.budgetLimit > 0 && isExpenseGroup && (
            <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
              Limite: {maskEuro(trend.budgetLimit)}
            </p>
          )}
        </div>

        <div className="p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Face a {trend.prevLabel}
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            {trend.diff !== 0 &&
              (trend.diff > 0 ? (
                <TrendingUp
                  className={`h-3.5 w-3.5 shrink-0 ${
                    deltaIsGood
                      ? 'text-[#158060] dark:text-[#7CE0BD]'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                />
              ) : (
                <TrendingDown
                  className={`h-3.5 w-3.5 shrink-0 ${
                    deltaIsGood
                      ? 'text-[#158060] dark:text-[#7CE0BD]'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                />
              ))}
            <p
              className={`font-mono text-lg font-semibold tabular-nums ${
                trend.diff === 0
                  ? 'text-slate-500 dark:text-slate-400'
                  : deltaIsGood
                  ? 'text-[#158060] dark:text-[#7CE0BD]'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {trend.diff > 0 ? '+' : ''}
              {maskEuro(trend.diff)}
            </p>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
            {trend.pctChange !== null
              ? `${trend.pctChange > 0 ? '+' : ''}${trend.pctChange.toFixed(0)}% vs. ${maskEuro(trend.prevAmount)}`
              : `Anterior: ${maskEuro(trend.prevAmount)}`}
          </p>
        </div>

        <div className="p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Acumulado {selectedYear}
          </p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#162640] dark:text-white tabular-nums">
            {maskEuro(trend.yearTotal)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
            {GROUP_LABELS[activeGroup]}
          </p>
        </div>

        <div className="p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Média (meses ativos)
          </p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#162640] dark:text-white tabular-nums">
            {maskEuro(trend.avgActive)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
            {trend.peakAmount > 0
              ? `Pico: ${MONTH_NAMES_PT[trend.peakMonth - 1].slice(0, 3)} (${maskEuro(trend.peakAmount)})`
              : 'Sem registos no ano'}
          </p>
        </div>
      </div>

      {/* 12-Month Interactive Bar Chart */}
      <div className="relative pt-3">
        {trend.budgetLimit > 0 && isExpenseGroup && (
          <div
            style={{
              bottom: `${Math.min(132, Math.max(26, 26 + Math.round((trend.budgetLimit / trend.maxVal) * 108)))}px`,
            }}
            className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-amber-500/70 dark:border-amber-400/60 flex justify-end"
          >
            <span className="-mt-4 bg-white dark:bg-[#131E30] px-1.5 text-[10px] font-mono text-amber-600 dark:text-amber-400 tabular-nums">
              Teto {maskEuro(trend.budgetLimit)}
            </span>
          </div>
        )}

        <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-36 border-b border-slate-100 dark:border-slate-800/80">
          {trend.monthlyTotals.map((m) => {
            const barHeight =
              m.amount > 0 ? Math.max(6, Math.round((m.amount / trend.maxVal) * 108)) : 2;
            const isSelected = m.month === selectedMonth;
            const overBudget =
              trend.budgetLimit > 0 && isExpenseGroup && m.amount > trend.budgetLimit;

            const barColor =
              m.amount === 0
                ? 'bg-slate-200 dark:bg-slate-800'
                : overBudget
                ? 'bg-rose-500 dark:bg-rose-400'
                : activeGroup === 'R' || activeGroup === 'RESERVA'
                ? 'bg-[#3DBA90] dark:bg-[#7CE0BD]'
                : isSelected
                ? 'bg-[#283E63] dark:bg-[#7CE0BD]'
                : 'bg-[#283E63]/75 dark:bg-[#6488B8]';

            return (
              <button
                key={m.month}
                type="button"
                onClick={() => onSelectMonth(m.month)}
                title={`${MONTH_NAMES_PT[m.month - 1]}: ${maskEuro(m.amount)}`}
                className={`flex flex-col items-center justify-end h-full pb-2 rounded-lg transition-colors ${
                  isSelected
                    ? 'bg-[#85D9BB]/20 dark:bg-[#7CE0BD]/12'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div
                  style={{ height: `${barHeight}px` }}
                  className={`w-3 sm:w-5 rounded-t-sm transition-all ${barColor}`}
                />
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
    </section>
  );
};
