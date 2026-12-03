import type { LedgerEntry, RecurringRule, SmartInsight } from '@/src/types/family';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';

export function formatEuro(value: number): string {
  return new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export interface MonthlySummary {
  year: number;
  month: number;
  receitas: number;
  essenciais: number;
  naoEssenciais: number;
  totalDespesas: number;
  saldo: number;
  taxaPoupancaPct: number;
  aportesReservaMes: number;
  entries: LedgerEntry[];
}

export function computeMonthlySummary(
  entries: LedgerEntry[],
  year: number,
  month: number
): MonthlySummary {
  const monthEntries = entries.filter((e) => e.year === year && e.month === month);
  let receitas = 0;
  let essenciais = 0;
  let naoEssenciais = 0;
  let aportesReservaMes = 0;

  for (const e of monthEntries) {
    if (e.group === 'R') receitas += e.amount;
    else if (e.group === 'D1') essenciais += e.amount;
    else if (e.group === 'D2') naoEssenciais += e.amount;
    else if (e.group === 'RESERVA') aportesReservaMes += e.amount;
  }

  const totalDespesas = essenciais + naoEssenciais;
  const saldo = receitas - totalDespesas;
  const taxaPoupancaPct = receitas > 0 ? (saldo / receitas) * 100 : totalDespesas > 0 ? -100 : 0;

  return {
    year,
    month,
    receitas,
    essenciais,
    naoEssenciais,
    totalDespesas,
    saldo,
    taxaPoupancaPct,
    aportesReservaMes,
    entries: monthEntries,
  };
}

export interface AnnualOverview {
  year: number;
  months: MonthlySummary[];
  totalReceitas: number;
  totalEssenciais: number;
  totalNaoEssenciais: number;
  totalDespesas: number;
  saldoAnual: number;
  mediaMensalEssencial: number;
  fundoEmergenciaAtual: number;
  investimentoLongoPrazoAtual: number;
}

export function computeAnnualOverview(entries: LedgerEntry[], year: number): AnnualOverview {
  const months: MonthlySummary[] = [];
  for (let m = 1; m <= 12; m++) {
    months.push(computeMonthlySummary(entries, year, m));
  }

  const totalReceitas = months.reduce((acc, m) => acc + m.receitas, 0);
  const totalEssenciais = months.reduce((acc, m) => acc + m.essenciais, 0);
  const totalNaoEssenciais = months.reduce((acc, m) => acc + m.naoEssenciais, 0);
  const totalDespesas = totalEssenciais + totalNaoEssenciais;
  const saldoAnual = totalReceitas - totalDespesas;
  const activeMonths = months.filter((m) => m.essenciais > 0).length || 12;
  const mediaMensalEssencial = totalEssenciais / activeMonths;

  let fundoEmergenciaAtual = 0;
  let investimentoLongoPrazoAtual = 0;

  for (const e of entries) {
    if (e.year === year && e.group === 'RESERVA') {
      if (e.category.toLowerCase().includes('emergência')) {
        fundoEmergenciaAtual += e.amount;
      } else {
        investimentoLongoPrazoAtual += e.amount;
      }
    }
  }

  return {
    year,
    months,
    totalReceitas,
    totalEssenciais,
    totalNaoEssenciais,
    totalDespesas,
    saldoAnual,
    mediaMensalEssencial,
    fundoEmergenciaAtual,
    investimentoLongoPrazoAtual,
  };
}

export function generateSmartInsights(
  entries: LedgerEntry[],
  recurringRules: RecurringRule[],
  year: number,
  selectedMonth: number,
  emergencyFundTargetMonths: number
): SmartInsight[] {
  const insights: SmartInsight[] = [];
  const overview = computeAnnualOverview(entries, year);
  const current = overview.months[selectedMonth - 1];
  const monthLabel = MONTH_NAMES_PT[selectedMonth - 1];

  // 1. Cap breach checks against recurring rules for the selected month
  const spentByCategory = new Map<string, number>();
  for (const e of current.entries) {
    if (e.group === 'D1' || e.group === 'D2') {
      spentByCategory.set(e.category, (spentByCategory.get(e.category) ?? 0) + e.amount);
    }
  }

  for (const rule of recurringRules) {
    if (!rule.active || !rule.monthlyCap || (rule.group !== 'D1' && rule.group !== 'D2')) continue;
    const spent = spentByCategory.get(rule.category) ?? 0;
    if (spent > rule.monthlyCap) {
      const diff = spent - rule.monthlyCap;
      insights.push({
        id: `cap_over_${rule.id}`,
        severity: 'critical',
        title: `Teto ultrapassado em ${rule.category}`,
        detail: `Em ${monthLabel}, os gastos em "${rule.category}" atingiram ${formatEuro(spent)}, superando o limite definido de ${formatEuro(rule.monthlyCap)}.`,
        impactLabel: `+${formatEuro(diff)} acima do teto`,
        category: rule.category,
      });
    } else if (spent > rule.monthlyCap * 0.85 && spent > 0) {
      insights.push({
        id: `cap_near_${rule.id}`,
        severity: 'warning',
        title: `${rule.category} próximo do limite`,
        detail: `Já utilizou ${Math.round((spent / rule.monthlyCap) * 100)}% do teto mensal (${formatEuro(spent)} de ${formatEuro(rule.monthlyCap)}).`,
        impactLabel: `Resta ${formatEuro(rule.monthlyCap - spent)}`,
        category: rule.category,
      });
    }
  }

  // 2. Monthly cashflow deficit or spouse salary irregularity check
  if (current.saldo < 0) {
    insights.push({
      id: `deficit_${selectedMonth}`,
      severity: 'warning',
      title: `Saldo mensal negativo em ${monthLabel}`,
      detail:
        current.receitas < 2000
          ? `Receita registada apenas de ${formatEuro(current.receitas)} (sem registo do Salário Cônjuge neste mês), gerando défice de ${formatEuro(Math.abs(current.saldo))}.`
          : `Despesas totais (${formatEuro(current.totalDespesas)}) excederam as receitas em ${formatEuro(Math.abs(current.saldo))}.`,
      impactLabel: formatEuro(current.saldo),
    });
  } else if (current.receitas > 0 && current.taxaPoupancaPct >= 15) {
    insights.push({
      id: `surplus_${selectedMonth}`,
      severity: 'positive',
      title: `Taxa de poupança saudável em ${monthLabel}`,
      detail: `Conseguiu reter ${current.taxaPoupancaPct.toFixed(1)}% da receita mensal (${formatEuro(current.saldo)} disponíveis para reforço de reservas).`,
      impactLabel: `+${formatEuro(current.saldo)}`,
    });
  }

  // 3. Emergency Fund gap calculation
  const targetFund = overview.mediaMensalEssencial * emergencyFundTargetMonths;
  const gap = Math.max(0, targetFund - overview.fundoEmergenciaAtual);
  if (gap > 0) {
    const pctDone = targetFund > 0 ? Math.min(100, (overview.fundoEmergenciaAtual / targetFund) * 100) : 0;
    insights.push({
      id: 'emergency_fund_gap',
      severity: pctDone < 35 ? 'critical' : 'warning',
      title: `Fundo de Emergência a ${pctDone.toFixed(1)}% da meta (${emergencyFundTargetMonths} meses)`,
      detail: `Média essencial de ${formatEuro(overview.mediaMensalEssencial)}/mês exige ${formatEuro(targetFund)}. Com ${formatEuro(overview.fundoEmergenciaAtual)} acumulados, faltam ${formatEuro(gap)}.`,
      impactLabel: `Faltam ${formatEuro(gap)}`,
    });
  }

  // 4. Annual discretionary optimization opportunities (e.g., Compras online & Tabaco)
  const annualCatTotals = new Map<string, number>();
  for (const e of entries) {
    if (e.year === year && (e.group === 'D1' || e.group === 'D2')) {
      annualCatTotals.set(e.category, (annualCatTotals.get(e.category) ?? 0) + e.amount);
    }
  }

  const onlineTotal = annualCatTotals.get('Compras online') ?? 0;
  if (onlineTotal > 1200) {
    insights.push({
      id: 'online_spike_insight',
      severity: 'warning',
      title: 'Picos elevados em Compras online',
      detail: `Acumulado anual de ${formatEuro(onlineTotal)} em compras online (${((onlineTotal / (overview.totalNaoEssenciais || 1)) * 100).toFixed(0)}% das despesas não essenciais). Reduzir 30% liberta ${formatEuro(onlineTotal * 0.3)}/ano para o Fundo da Alice.`,
      impactLabel: `Poupança potencial ${formatEuro(onlineTotal * 0.3)}/ano`,
      category: 'Compras online',
    });
  }

  const tabacoTotal = annualCatTotals.get('Tabaco') ?? 0;
  if (tabacoTotal >= 600) {
    insights.push({
      id: 'tabaco_insight',
      severity: 'warning',
      title: 'Custo recorrente anual: Tabaco',
      detail: `Representa ${formatEuro(tabacoTotal)} no ano (€100/mês). Reduzir metade redireciona €600/ano para o Fundo de Emergência.`,
      impactLabel: `${formatEuro(tabacoTotal)}/ano`,
      category: 'Tabaco',
    });
  }

  // 5. Upcoming non-monthly recurring obligations in the selected month
  const upcomingAnnuals = recurringRules.filter(
    (r) => r.active && r.frequency !== 'monthly' && r.activeMonths.includes(selectedMonth)
  );
  if (upcomingAnnuals.length > 0) {
    const names = upcomingAnnuals.map((u) => `${u.category} (${formatEuro(u.expectedAmount)})`).join(', ');
    insights.push({
      id: `upcoming_periodic_${selectedMonth}`,
      severity: 'positive',
      title: `Obrigações periódicas previstas em ${monthLabel}`,
      detail: `Lembrete automático de pagamentos não mensais agendados: ${names}.`,
      impactLabel: `${upcomingAnnuals.length} registo(s)`,
    });
  }

  return insights;
}
