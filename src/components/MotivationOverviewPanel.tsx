import React from 'react';
import { Activity, ShieldCheck } from 'lucide-react';
import { usePrivacy } from '@/src/context/PrivacyContext';
import type { FinancialHealthIndex, TranquilityRunway } from '@/src/lib/analytics';

interface MotivationOverviewPanelProps {
  monthLabel: string;
  runway: TranquilityRunway;
  health: FinancialHealthIndex;
}

export const MotivationOverviewPanel: React.FC<MotivationOverviewPanelProps> = ({
  monthLabel,
  runway,
  health,
}) => {
  const { maskEuro, maskCurrencyText } = usePrivacy();
  const segmentCount = Math.min(12, Math.max(1, runway.targetMonths));
  const filledPerSegment = runway.monthsCovered / (runway.targetMonths / segmentCount);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* 1. Termómetro de Tranquilidade (Meses Cobertos) */}
      <div className="lg:col-span-5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 flex flex-col justify-between space-y-5">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#162640] dark:text-white">
                Termómetro de Tranquilidade
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {runway.statusLabel} · Meta {runway.targetMonths} meses
              </p>
            </div>
            <ShieldCheck className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0 mt-0.5" />
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <div>
              <p className="font-mono text-3xl font-semibold text-[#162640] dark:text-white tabular-nums">
                {runway.monthsCovered.toFixed(1)}
                <span className="ml-1.5 text-sm font-normal text-slate-500 dark:text-slate-400">
                  {runway.monthsCovered >= 1 && runway.monthsCovered < 2 ? 'mês coberto' : 'meses cobertos'}
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {runway.baselineEssentialMonthly > 0
                  ? `Base essencial: ${maskEuro(runway.baselineEssentialMonthly)}/mês`
                  : 'Registe despesas essenciais (D1) para calcular meses de cobertura'}
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#158060] dark:text-[#7CE0BD] tabular-nums shrink-0">
              {runway.progressPct.toFixed(0)}%
            </span>
          </div>

          {/* Segmented Months Thermometer */}
          <div className="space-y-1.5">
            <div
              className="grid gap-1.5"
              style={{ gridTemplateColumns: `repeat(${segmentCount}, minmax(0, 1fr))` }}
              aria-label={`Cobertura de ${runway.monthsCovered.toFixed(1)} de ${runway.targetMonths} meses`}
            >
              {Array.from({ length: segmentCount }, (_, idx) => {
                const segFill = Math.max(0, Math.min(1, filledPerSegment - idx));
                return (
                  <div
                    key={idx}
                    className="h-3 rounded-sm bg-slate-100 dark:bg-slate-800 overflow-hidden"
                  >
                    <div
                      style={{ width: `${segFill * 100}%` }}
                      className="h-full bg-gradient-to-r from-[#283E63] to-[#56CCA4] transition-all motion-reduce:transition-none"
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
              <span>0 meses</span>
              <span>{Math.round(runway.targetMonths / 2)} meses</span>
              <span>{runway.targetMonths} meses</span>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            Reserva atual:{' '}
            <strong className="font-mono font-semibold text-[#162640] dark:text-slate-200">
              {maskEuro(runway.accumulated)}
            </strong>
          </span>
          <span>
            {runway.gap > 0 ? (
              <>
                Faltam{' '}
                <strong className="font-mono font-semibold text-[#283E63] dark:text-[#7CE0BD]">
                  {maskEuro(runway.gap)}
                </strong>
              </>
            ) : runway.targetAmount > 0 ? (
              <strong className="font-semibold text-[#158060] dark:text-[#7CE0BD]">
                Meta 100% garantida
              </strong>
            ) : (
              'Meta por definir'
            )}
          </span>
        </div>
      </div>

      {/* 6. Índice de Saúde Financeira do Agregado */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 flex flex-col justify-between space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#283E63] dark:text-[#7CE0BD] shrink-0" />
              <h2 className="font-display text-sm font-semibold text-[#162640] dark:text-white truncate">
                Índice de Saúde Financeira · {monthLabel}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Nível <strong className="text-[#162640] dark:text-slate-200">{health.levelTitle}</strong> ·{' '}
              {health.levelDescription}
            </p>
          </div>

          <div className="text-right shrink-0">
            <p className="font-mono text-2xl font-semibold text-[#158060] dark:text-[#7CE0BD] tabular-nums leading-none">
              {health.score}
              <span className="text-xs font-normal text-slate-400 dark:text-slate-500">/100</span>
            </p>
          </div>
        </div>

        {/* 4 Transparent Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          {health.pillars.map((p) => {
            const pct = Math.min(100, (p.score / p.maxScore) * 100);
            return (
              <div key={p.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#162640] dark:text-slate-200">{p.label}</span>
                  <span className="font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    {p.score}/{p.maxScore}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full transition-all motion-reduce:transition-none ${
                      pct >= 75
                        ? 'bg-[#3DBA90] dark:bg-[#7CE0BD]'
                        : pct >= 45
                        ? 'bg-[#283E63] dark:bg-[#7FA6DE]'
                        : 'bg-amber-500'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {maskCurrencyText(p.detail)}
                </p>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-[#283E63] dark:text-[#7CE0BD]">Próximo passo: </span>
          {maskCurrencyText(health.nextTip)}
        </div>
      </div>
    </div>
  );
};
