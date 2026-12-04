import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { EXCEL_BASE_CATEGORIES } from '@/src/data/familyDefaults';
import type { FamilySettingsPayload, LedgerGroup } from '@/src/types/family';

const GROUP_META: Array<{
  id: LedgerGroup;
  title: string;
  description: string;
  accentClass: string;
}> = [
  {
    id: 'R',
    title: 'Receitas',
    description: 'Fontes de rendimento do agregado familiar',
    accentClass: 'text-[#158060] dark:text-[#7CE0BD]',
  },
  {
    id: 'D1',
    title: 'Despesas Essenciais',
    description: 'Habitação, serviços, alimentação, transportes, seguros e saúde',
    accentClass: 'text-[#283E63] dark:text-[#7FA6DE]',
  },
  {
    id: 'D2',
    title: 'Extras & Lazer',
    description: 'Lazer, subscrições, compras online e extras',
    accentClass: 'text-amber-700 dark:text-amber-400',
  },
  {
    id: 'RESERVA',
    title: 'Poupança & Reserva',
    description: 'Investimentos e fundo de emergência',
    accentClass: 'text-sky-700 dark:text-sky-400',
  },
];

function buildInitialReviewCategories(
  current: Record<LedgerGroup, string[]>
): Record<LedgerGroup, string[]> {
  // Se o cofre antigo ainda tinha o modelo anterior ("Salário 1"), usar a base do Excel
  const looksLikeOldNeutral =
    current.R?.includes('Salário 1') && !current.D1?.includes('Condomínio');
  if (looksLikeOldNeutral) {
    return {
      R: [...EXCEL_BASE_CATEGORIES.R],
      D1: [...EXCEL_BASE_CATEGORIES.D1],
      D2: [...EXCEL_BASE_CATEGORIES.D2],
      RESERVA: [...EXCEL_BASE_CATEGORIES.RESERVA],
    };
  }
  return {
    R: current.R?.length ? [...current.R] : [...EXCEL_BASE_CATEGORIES.R],
    D1: current.D1?.length ? [...current.D1] : [...EXCEL_BASE_CATEGORIES.D1],
    D2: current.D2?.length ? [...current.D2] : [...EXCEL_BASE_CATEGORIES.D2],
    RESERVA: current.RESERVA?.length ? [...current.RESERVA] : [...EXCEL_BASE_CATEGORIES.RESERVA],
  };
}

export const CategoryVerificationView: React.FC<{ onDone?: () => void }> = ({
  onDone,
}) => {
  const {
    vault,
    familySettings,
    ledgerEntries,
    saveFamilySettings,
    clearAllMonthlyEntries,
  } = useFamilyVault();

  const [categories, setCategories] = useState<Record<LedgerGroup, string[]>>(() =>
    buildInitialReviewCategories(familySettings.categories)
  );
  const [newInputs, setNewInputs] = useState<Record<LedgerGroup, string>>({
    R: '',
    D1: '',
    D2: '',
    RESERVA: '',
  });
  const [clearExistingValues, setClearExistingValues] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const totalCount = useMemo(
    () =>
      categories.R.length +
      categories.D1.length +
      categories.D2.length +
      categories.RESERVA.length,
    [categories]
  );

  const handleRenameCategory = (group: LedgerGroup, index: number, value: string) => {
    setCategories((prev) => {
      const nextGroup = [...prev[group]];
      nextGroup[index] = value.slice(0, 80);
      return { ...prev, [group]: nextGroup };
    });
  };

  const handleRemoveCategory = (group: LedgerGroup, index: number) => {
    setCategories((prev) => {
      if (prev[group].length <= 1) return prev;
      return {
        ...prev,
        [group]: prev[group].filter((_, idx) => idx !== index),
      };
    });
  };

  const handleAddCategory = (group: LedgerGroup) => {
    const trimmed = newInputs[group].trim();
    if (!trimmed) return;
    if (categories[group].some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setNewInputs((prev) => ({ ...prev, [group]: '' }));
      return;
    }
    setCategories((prev) => ({
      ...prev,
      [group]: [...prev[group], trimmed.slice(0, 80)],
    }));
    setNewInputs((prev) => ({ ...prev, [group]: '' }));
  };

  const handleResetExcel = () => {
    setCategories({
      R: [...EXCEL_BASE_CATEGORIES.R],
      D1: [...EXCEL_BASE_CATEGORIES.D1],
      D2: [...EXCEL_BASE_CATEGORIES.D2],
      RESERVA: [...EXCEL_BASE_CATEGORIES.RESERVA],
    });
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const sanitized: Record<LedgerGroup, string[]> = {
      R: [],
      D1: [],
      D2: [],
      RESERVA: [],
    };

    for (const grp of ['R', 'D1', 'D2', 'RESERVA'] as const) {
      const seen = new Set<string>();
      for (const raw of categories[grp]) {
        const clean = raw.trim();
        if (clean && !seen.has(clean.toLowerCase())) {
          seen.add(clean.toLowerCase());
          sanitized[grp].push(clean);
        }
      }
      if (sanitized[grp].length === 0) {
        setErrorMsg('Cada grupo deve ter pelo menos uma categoria válida.');
        return;
      }
    }

    setSaving(true);
    try {
      if (ledgerEntries.length > 0 && clearExistingValues) {
        await clearAllMonthlyEntries();
      }
      const nextPayload: FamilySettingsPayload = {
        ...familySettings,
        categories: sanitized,
        categoriesVerified: true,
      };
      await saveFamilySettings(nextPayload);
      onDone?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível guardar as categorias.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleConfirm} className="space-y-6 pb-8">
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#131E30] p-6 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#158060] dark:text-[#7CE0BD]">
              Passo Inicial · {vault?.name ?? 'Orçamento Familiar'}
            </p>
            <h1 className="mt-1 font-display text-xl lg:text-2xl font-semibold text-[#162640] dark:text-white">
              Verifique todas as categorias antes de começar
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Carregámos a estrutura base do seu Excel com todos os meses a zeros. Reveja cada grupo abaixo — pode renomear, remover ou adicionar categorias — e confirme se concorda com todas antes de introduzir valores mensais.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#85D9BB]/40 dark:border-[#7CE0BD]/25 bg-[#85D9BB]/10 dark:bg-[#7CE0BD]/10 px-3.5 py-2 text-xs font-medium text-[#158060] dark:text-[#7CE0BD]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{totalCount} categorias para validar</span>
          </div>
        </div>

        {ledgerEntries.length > 0 && (
          <label className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={clearExistingValues}
              onChange={(e) => setClearExistingValues(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[#283E63] focus:ring-[#283E63]"
            />
            <span>
              <strong className="block">
                Eliminar {ledgerEntries.length} valor(es) preenchido(s) nos meses
              </strong>
              Limpa quaisquer valores anteriores dos meses para iniciar o orçamento completamente a zeros.
            </span>
          </label>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {GROUP_META.map((group) => {
          const items = categories[group.id];
          return (
            <section
              key={group.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#131E30] p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-3">
                  <div>
                    <h2 className={`font-display text-sm font-semibold ${group.accentClass}`}>
                      {group.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {group.description}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {items.length}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-80 overflow-y-auto pr-1">
                  {items.map((item, idx) => (
                    <div key={`${group.id}_${idx}`} className="py-2 flex items-center gap-2">
                      <span className="w-6 text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={item}
                        onChange={(e) => handleRenameCategory(group.id, idx, e.target.value)}
                        aria-label={`Categoria ${idx + 1} de ${group.title}`}
                        className="flex-1 min-w-0 rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-[#283E63] dark:focus:border-[#7CE0BD] bg-[#F4F7FA]/70 dark:bg-[#0B1320]/80 px-2.5 py-1.5 text-xs sm:text-sm text-[#162640] dark:text-slate-100 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveCategory(group.id, idx)}
                        disabled={items.length <= 1}
                        aria-label={`Remover ${item}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-30 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                <input
                  type="text"
                  value={newInputs[group.id]}
                  onChange={(e) =>
                    setNewInputs((prev) => ({ ...prev, [group.id]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCategory(group.id);
                    }
                  }}
                  placeholder={`Nova categoria em ${group.title}...`}
                  className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddCategory(group.id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A2840] px-3 py-2 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 min-h-[36px]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="sticky bottom-4 z-20 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#131E30]/95 backdrop-blur-md p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {onDone && (
            <button
              type="button"
              onClick={onDone}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]"
            >
              Voltar ao Painel
            </button>
          )}
          <button
            type="button"
            onClick={handleResetExcel}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Repor Categorias do Excel
          </button>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-6 py-2.5 text-sm font-semibold text-white dark:text-[#0B1320] disabled:opacity-60 transition-colors min-h-[44px] w-full sm:w-auto"
        >
          <CheckCircle2 className="h-4 w-4" />
          {saving ? 'A guardar...' : 'Guardar Categorias'}
        </button>
      </div>
    </form>
  );
};
