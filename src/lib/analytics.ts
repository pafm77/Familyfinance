import type {
  InitialBalancesConfig,
  LedgerEntry,
  RecurringRule,
  SmartInsight,
} from '@/src/types/family';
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

export function computeAnnualOverview(
  entries: LedgerEntry[],
  year: number,
  initialBalances?: InitialBalancesConfig
): AnnualOverview {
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

  let fundoEmergenciaAtual = initialBalances?.emergencyFund ?? 0;
  let investimentoLongoPrazoAtual = initialBalances?.longTermInvestments ?? 0;

  for (const e of entries) {
    if (e.year <= year && e.group === 'RESERVA') {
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

export interface MemberFinancialBreakdown {
  member: string;
  receitas: number;
  essenciais: number;
  naoEssenciais: number;
  despesas: number;
  reservas: number;
}

export function computeMemberBreakdowns(
  entries: LedgerEntry[],
  configuredMemberNames: string[]
): MemberFinancialBreakdown[] {
  const map = new Map<string, MemberFinancialBreakdown>();

  const ensure = (name: string): MemberFinancialBreakdown => {
    const clean = name.trim() || 'Família';
    const existing = map.get(clean);
    if (existing) return existing;
    const item: MemberFinancialBreakdown = {
      member: clean,
      receitas: 0,
      essenciais: 0,
      naoEssenciais: 0,
      despesas: 0,
      reservas: 0,
    };
    map.set(clean, item);
    return item;
  };

  for (const name of configuredMemberNames) {
    ensure(name);
  }

  for (const e of entries) {
    const row = ensure(e.member);
    if (e.group === 'R') row.receitas += e.amount;
    else if (e.group === 'D1') {
      row.essenciais += e.amount;
      row.despesas += e.amount;
    } else if (e.group === 'D2') {
      row.naoEssenciais += e.amount;
      row.despesas += e.amount;
    } else if (e.group === 'RESERVA') {
      row.reservas += e.amount;
    }
  }

  return Array.from(map.values());
}

export function generateSmartInsights(
  entries: LedgerEntry[],
  recurringRules: RecurringRule[],
  year: number,
  selectedMonth: number,
  emergencyFundTargetMonths: number,
  categoryBudgets?: Record<string, number>,
  initialBalances?: InitialBalancesConfig
): SmartInsight[] {
  const insights: SmartInsight[] = [];
  const overview = computeAnnualOverview(entries, year, initialBalances);
  const current = overview.months[selectedMonth - 1];
  const monthLabel = MONTH_NAMES_PT[selectedMonth - 1];

  // 1. Cap breach checks against recurring rules and category budgets for the selected month
  const spentByCategory = new Map<string, number>();
  for (const e of current.entries) {
    if (e.group === 'D1' || e.group === 'D2') {
      spentByCategory.set(e.category, (spentByCategory.get(e.category) ?? 0) + e.amount);
    }
  }

  const alertedCategories = new Set<string>();

  for (const rule of recurringRules) {
    if (!rule.active || !rule.monthlyCap || (rule.group !== 'D1' && rule.group !== 'D2')) continue;
    const spent = spentByCategory.get(rule.category) ?? 0;
    if (spent > rule.monthlyCap) {
      alertedCategories.add(rule.category);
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
      alertedCategories.add(rule.category);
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

  if (categoryBudgets) {
    for (const [category, budget] of Object.entries(categoryBudgets)) {
      if (!budget || budget <= 0 || alertedCategories.has(category)) continue;
      const spent = spentByCategory.get(category) ?? 0;
      if (spent > budget) {
        const diff = spent - budget;
        insights.push({
          id: `budget_over_${category}`,
          severity: 'critical',
          title: `Orçamento ultrapassado em ${category}`,
          detail: `Em ${monthLabel}, os gastos em "${category}" atingiram ${formatEuro(spent)}, acima do planeado de ${formatEuro(budget)}.`,
          impactLabel: `+${formatEuro(diff)} acima`,
          category,
        });
      } else if (spent >= budget * 0.85 && spent > 0) {
        insights.push({
          id: `budget_near_${category}`,
          severity: 'warning',
          title: `${category} próximo do orçamento`,
          detail: `Já utilizou ${Math.round((spent / budget) * 100)}% do orçamento mensal (${formatEuro(spent)} de ${formatEuro(budget)}).`,
          impactLabel: `Resta ${formatEuro(budget - spent)}`,
          category,
        });
      }
    }
  }

  // 2. Monthly cashflow deficit or healthy savings check
  if (current.saldo < 0) {
    insights.push({
      id: `deficit_${selectedMonth}`,
      severity: 'warning',
      title: `Saldo mensal negativo em ${monthLabel}`,
      detail: `Receita registada de ${formatEuro(current.receitas)} face a ${formatEuro(current.totalDespesas)} em despesas, gerando um défice de ${formatEuro(Math.abs(current.saldo))}.`,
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

  // 4. Dynamic top non-essential (D2) optimization opportunity
  const annualNonEssentialTotals = new Map<string, number>();
  for (const e of entries) {
    if (e.year === year && e.group === 'D2') {
      annualNonEssentialTotals.set(e.category, (annualNonEssentialTotals.get(e.category) ?? 0) + e.amount);
    }
  }

  let topD2Category = '';
  let topD2Total = 0;
  for (const [cat, total] of annualNonEssentialTotals.entries()) {
    if (total > topD2Total) {
      topD2Total = total;
      topD2Category = cat;
    }
  }

  if (topD2Category && topD2Total >= 300) {
    const sharePct = overview.totalNaoEssenciais > 0 ? (topD2Total / overview.totalNaoEssenciais) * 100 : 0;
    const potentialSavings = topD2Total * 0.25;
    insights.push({
      id: 'top_discretionary_insight',
      severity: 'warning',
      title: `Maior gasto não essencial: ${topD2Category}`,
      detail: `Acumulado anual de ${formatEuro(topD2Total)} (${sharePct.toFixed(0)}% das despesas não essenciais). Reduzir 25% liberta ${formatEuro(potentialSavings)}/ano para reservas.`,
      impactLabel: `Poupança potencial ${formatEuro(potentialSavings)}/ano`,
      category: topD2Category,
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
