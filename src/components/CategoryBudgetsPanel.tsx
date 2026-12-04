import React, { useEffect, useMemo, useState } from 'react';
import { Check, Save, Target } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import type { LedgerEntry, LedgerGroup } from '@/src/types/family';

interface CategoryBudgetsPanelProps {
  selectedYear: number;
  selectedMonth: number;
  monthlyEntries: LedgerEntry[];
}

export const CategoryBudgetsPanel: React.FC<CategoryBudgetsPanelProps> = ({
  selectedYear,
  selectedMonth,
  monthlyEntries,
}) => {
  const { familySettings, saveFamilySettings } = useFamilyVault();
  const { maskEuro } = usePrivacy();
  const [groupTab, setGroupTab] = useState<'D1' | 'D2' | 'CONFIGURED'>('D1');
  const [draftBudgets, setDraftBudgets] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    const next: Record<string, string> = {};
    const existing = familySettings.categoryBudgets ?? {};
    for (const [cat, val] of Object.entries(existing)) {
      if (val > 0) next[cat] = String(val);
    }
    setDraftBudgets(next);
  }, [familySettings.categoryBudgets]);

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of monthlyEntries) {
      if (e.group === 'D1' || e.group === 'D2') {
        const key = e.category.trim().toLowerCase();
        map.set(key, (map.get(key) ?? 0) + e.amount);
      }
    }
    return map;
  }, [monthlyEntries]);

  const rows = useMemo(() => {
    const d1 = (familySettings.categories.D1 ?? []).map((cat) => ({ group: 'D1' as LedgerGroup, cat }));
    const d2 = (familySettings.categories.D2 ?? []).map((cat) => ({ group: 'D2' as LedgerGroup, cat }));

    if (groupTab === 'D1') return d1;
    if (groupTab === 'D2') return d2;
    return [...d1, ...d2].filter((item) => {
      const val = Number((draftBudgets[item.cat] ?? '').replace(',', '.'));
      const spent = spentByCategory.get(item.cat.trim().toLowerCase()) ?? 0;
      return (Number.isFinite(val) && val > 0) || spent > 0;
    });
  }, [familySettings.categories, groupTab, draftBudgets, spentByCategory]);

  const totals = useMemo(() => {
    let planned = 0;
    let actual = 0;
    let totalWithLimit = 0;
    let withinLimit = 0;
    const allExpenseCats = [
      ...(familySettings.categories.D1 ?? []),
      ...(familySettings.categories.D2 ?? []),
    ];
    for (const cat of allExpenseCats) {
      const p = Number((draftBudgets[cat] ?? '').replace(',', '.'));
      if (Number.isFinite(p) && p > 0) {
        totalWithLimit++;
        const spent = spentByCategory.get(cat.trim().toLowerCase()) ?? 0;
        planned += p;
        actual += spent;
        if (spent <= p) {
          withinLimit++;
        }
      }
    }
    return { planned, actual, totalWithLimit, withinLimit };
  }, [familySettings.categories, draftBudgets, spentByCategory]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      const cleaned: Record<string, number> = {};
      for (const [cat, raw] of Object.entries(draftBudgets)) {
        const num = Number(raw.replace(',', '.'));
        if (Number.isFinite(num) && num > 0) {
          cleaned[cat] = Number(num.toFixed(2));
        }
      }
      await saveFamilySettings({
        ...familySettings,
        categoryBudgets: cleaned,
      });
      setSavedMsg('Orçamentos por categoria guardados.');
      setTimeout(() => setSavedMsg(''), 4000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-100 dark:border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
            <h2 className="font-display text-base font-semibold text-[#162640] dark:text-white">
              Orçamento Planeado vs. Realizado · {MONTH_NAMES_PT[selectedMonth - 1]} {selectedYear}
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Defina tetos mensais por categoria para acompanhar quanto já gastou e o valor ainda disponível.
          </p>
        </div>

        {totals.planned > 0 && (
          <div className="text-left sm:text-right shrink-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {totals.withinLimit} de {totals.totalWithLimit} limites cumpridos
            </p>
            <p className="font-mono text-sm font-semibold text-[#162640] dark:text-white tabular-nums">
              {maskEuro(totals.actual)} / {maskEuro(totals.planned)}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F7FA] dark:bg-[#0B1320] p-1">
          {(
            [
              { id: 'D1', label: 'Essenciais' },
              { id: 'D2', label: 'Extras & Lazer' },
              { id: 'CONFIGURED', label: 'Ativos / Com Gasto' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGroupTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                groupTab === tab.id
                  ? 'bg-white dark:bg-[#1A2840] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#162640] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] disabled:opacity-60 min-h-[38px]"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'A guardar...' : 'Guardar Limites'}
        </button>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-[#85D9BB]/60 dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 px-3.5 py-2 text-xs font-medium text-[#158060] dark:text-[#7CE0BD]">
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-96 overflow-y-auto pr-1">
        {rows.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhuma categoria com limite ou movimento neste mês. Selecione Essenciais ou Extras & Lazer para definir limites.
          </p>
        ) : (
          rows.map(({ cat, group }) => {
            const rawDraft = draftBudgets[cat] ?? '';
            const planned = Number(rawDraft.replace(',', '.'));
            const hasPlanned = Number.isFinite(planned) && planned > 0;
            const spent = spentByCategory.get(cat.trim().toLowerCase()) ?? 0;
            const pct = hasPlanned ? Math.min(100, (spent / planned) * 100) : 0;
            const diff = hasPlanned ? planned - spent : 0;
            const over = hasPlanned && spent > planned;
            const near = hasPlanned && !over && spent >= planned * 0.85;

            return (
              <div key={`${group}_${cat}`} className="py-3 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-medium text-[#162640] dark:text-slate-100 truncate">
                      {cat}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      {group === 'D1' ? 'Essenciais' : 'Extras & Lazer'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">Limite €</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={rawDraft}
                        onChange={(e) =>
                          setDraftBudgets((prev) => ({ ...prev, [cat]: e.target.value }))
                        }
                        placeholder="0,00"
                        aria-label={`Limite mensal para ${cat}`}
                        className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-2.5 py-1.5 text-right text-xs font-mono text-[#162640] dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
                      />
                    </div>

                    <div className="w-28 text-right">
                      <p className="font-mono text-xs font-semibold text-[#162640] dark:text-white tabular-nums">
                        {maskEuro(spent)}
                      </p>
                      {hasPlanned && (
                        <p
                          className={`font-mono text-[11px] tabular-nums ${
                            over
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : near
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[#158060] dark:text-[#7CE0BD]'
                          }`}
                        >
                          {diff >= 0 ? `Resta ${maskEuro(diff)}` : `+${maskEuro(Math.abs(diff))} acima`}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {hasPlanned && (
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full transition-all ${
                        over
                          ? 'bg-rose-500'
                          : near
                          ? 'bg-amber-500'
                          : 'bg-[#3DBA90] dark:bg-[#7CE0BD]'
                      }`}
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </form>
  );
};
