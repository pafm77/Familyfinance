import type {
  InitialBalancesConfig,
  LedgerEntry,
  RecurringRule,
  SavingsGoal,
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

export interface TranquilityRunway {
  baselineEssentialMonthly: number;
  monthsCovered: number;
  targetMonths: number;
  targetAmount: number;
  accumulated: number;
  gap: number;
  progressPct: number;
  statusLabel: string;
}

export function computeTranquilityRunway(
  annual: AnnualOverview,
  monthly: MonthlySummary,
  targetMonths: number
): TranquilityRunway {
  const safeTarget = Math.max(1, targetMonths || 6);
  const baselineEssentialMonthly =
    annual.mediaMensalEssencial > 0 ? annual.mediaMensalEssencial : monthly.essenciais;
  const accumulated = Math.max(0, annual.fundoEmergenciaAtual);
  const monthsCovered =
    baselineEssentialMonthly > 0 ? accumulated / baselineEssentialMonthly : 0;
  const targetAmount = baselineEssentialMonthly * safeTarget;
  const gap = Math.max(0, targetAmount - accumulated);
  const progressPct =
    safeTarget > 0 ? Math.min(100, (monthsCovered / safeTarget) * 100) : 0;

  let statusLabel = 'Sem reserva definida';
  if (baselineEssentialMonthly <= 0 && accumulated > 0) {
    statusLabel = 'Reserva iniciada';
  } else if (monthsCovered >= safeTarget) {
    statusLabel = 'Meta de tranquilidade garantida';
  } else if (monthsCovered >= safeTarget * 0.5) {
    statusLabel = 'Proteção intermédia ativa';
  } else if (monthsCovered > 0) {
    statusLabel = 'Base de segurança em construção';
  }

  return {
    baselineEssentialMonthly,
    monthsCovered,
    targetMonths: safeTarget,
    targetAmount,
    accumulated,
    gap,
    progressPct,
    statusLabel,
  };
}

export function estimateHouseholdMonthlyPace(
  entries: LedgerEntry[],
  year: number,
  selectedMonth: number
): number {
  const overview = computeAnnualOverview(entries, year);
  const positiveSurpluses = overview.months
    .filter((m) => m.receitas > 0 && m.saldo > 0)
    .map((m) => m.saldo);

  if (positiveSurpluses.length > 0) {
    const avg =
      positiveSurpluses.reduce((acc, v) => acc + v, 0) / positiveSurpluses.length;
    return Number(avg.toFixed(2));
  }

  const current = overview.months[selectedMonth - 1];
  if (current && current.aportesReservaMes > 0) {
    return Number(current.aportesReservaMes.toFixed(2));
  }
  return 0;
}

function addMonthsLabelPt(monthsAhead: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + monthsAhead, 1);
  const monthName = MONTH_NAMES_PT[target.getMonth()];
  return `${monthName} ${target.getFullYear()}`;
}

export interface GoalSimulation {
  remaining: number;
  pct: number;
  monthsAtCurrentPace: number | null;
  projectedDateCurrent: string | null;
  monthsWithBoost: number | null;
  projectedDateBoost: string | null;
  monthsSaved: number;
}

export function computeGoalSimulation(
  goal: SavingsGoal,
  monthlyPace: number,
  extraMonthlyBoost: number
): GoalSimulation {
  const pct =
    goal.targetAmount > 0
      ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100)
      : 0;
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);

  if (remaining <= 0) {
    return {
      remaining: 0,
      pct: 100,
      monthsAtCurrentPace: 0,
      projectedDateCurrent: 'Concluído',
      monthsWithBoost: 0,
      projectedDateBoost: 'Concluído',
      monthsSaved: 0,
    };
  }

  const monthsAtCurrentPace =
    monthlyPace > 0 ? Math.min(240, Math.ceil(remaining / monthlyPace)) : null;
  const boostedPace = Math.max(0, monthlyPace) + Math.max(0, extraMonthlyBoost);
  const monthsWithBoost =
    boostedPace > 0 ? Math.min(240, Math.ceil(remaining / boostedPace)) : null;

  const monthsSaved =
    monthsAtCurrentPace !== null && monthsWithBoost !== null
      ? Math.max(0, monthsAtCurrentPace - monthsWithBoost)
      : 0;

  return {
    remaining,
    pct,
    monthsAtCurrentPace,
    projectedDateCurrent:
      monthsAtCurrentPace !== null ? addMonthsLabelPt(monthsAtCurrentPace) : null,
    monthsWithBoost,
    projectedDateBoost:
      monthsWithBoost !== null ? addMonthsLabelPt(monthsWithBoost) : null,
    monthsSaved,
  };
}

export interface HealthPillar {
  id: 'savings' | 'runway' | 'budget' | 'balance';
  label: string;
  score: number;
  maxScore: number;
  detail: string;
}

export interface FinancialHealthIndex {
  score: number;
  levelTitle: string;
  levelDescription: string;
  hasMonthlyData: boolean;
  pillars: HealthPillar[];
  nextTip: string;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeFinancialHealthIndex(
  entries: LedgerEntry[],
  year: number,
  selectedMonth: number,
  targetMonths: number,
  categoryBudgets?: Record<string, number>,
  initialBalances?: InitialBalancesConfig
): FinancialHealthIndex {
  const annual = computeAnnualOverview(entries, year, initialBalances);
  const monthly = annual.months[selectedMonth - 1];
  const runway = computeTranquilityRunway(annual, monthly, targetMonths);
  const hasMonthlyData = monthly.entries.length > 0;

  // 1. Savings Rate Pillar (0-25)
  let savingsScore = 0;
  let savingsDetail = 'Sem receitas registadas neste mês';
  if (monthly.receitas > 0) {
    savingsScore = Math.round(clamp((monthly.taxaPoupancaPct / 20) * 25, 0, 25));
    savingsDetail = `Taxa de poupança de ${monthly.taxaPoupancaPct.toFixed(1)}% (meta 20%)`;
  }

  // 2. Tranquility Runway Pillar (0-25)
  let runwayScore = Math.round(
    clamp((runway.monthsCovered / Math.max(1, targetMonths)) * 25, 0, 25)
  );
  if (runway.accumulated > 0 && runway.baselineEssentialMonthly <= 0) {
    runwayScore = 15;
  }
  const runwayDetail =
    runway.baselineEssentialMonthly > 0
      ? `${runway.monthsCovered.toFixed(1)} de ${targetMonths} meses de despesas cobertos`
      : runway.accumulated > 0
      ? `${formatEuro(runway.accumulated)} em reserva inicial`
      : 'Sem saldo registado no Fundo de Emergência';

  // 3. Budget Discipline Pillar (0-25)
  const spentByCat = new Map<string, number>();
  for (const e of monthly.entries) {
    if (e.group === 'D1' || e.group === 'D2') {
      const k = e.category.trim().toLowerCase();
      spentByCat.set(k, (spentByCat.get(k) ?? 0) + e.amount);
    }
  }
  const activeBudgets = Object.entries(categoryBudgets ?? {}).filter(
    ([, val]) => typeof val === 'number' && val > 0
  );

  let budgetScore = 0;
  let budgetDetail = 'Registe despesas ou defina limites mensais';
  if (activeBudgets.length > 0 && hasMonthlyData) {
    const withinCount = activeBudgets.filter(
      ([cat, limit]) => (spentByCat.get(cat.trim().toLowerCase()) ?? 0) <= limit
    ).length;
    budgetScore = Math.round((withinCount / activeBudgets.length) * 25);
    budgetDetail = `${withinCount} de ${activeBudgets.length} categorias dentro do limite`;
  } else if (monthly.receitas > 0) {
    if (monthly.totalDespesas <= monthly.receitas * 0.85) {
      budgetScore = 22;
      budgetDetail = 'Despesas controladas abaixo de 85% da receita';
    } else if (monthly.totalDespesas <= monthly.receitas) {
      budgetScore = 16;
      budgetDetail = 'Despesas dentro do total de receitas';
    } else {
      budgetScore = 6;
      budgetDetail = 'Despesas acima das receitas deste mês';
    }
  }

  // 4. 50/30/20 Balance Pillar (0-25)
  let balanceScore = 0;
  let balanceDetail = 'Aguardando receitas e despesas do mês';
  if (monthly.receitas > 0) {
    const essPct = (monthly.essenciais / monthly.receitas) * 100;
    const nonEssPct = (monthly.naoEssenciais / monthly.receitas) * 100;
    const essPts =
      essPct <= 55 ? 15 : essPct <= 75 ? Math.round(15 - ((essPct - 55) / 20) * 10) : Math.round(clamp(5 - (essPct - 75) * 0.2, 0, 5));
    const nonEssPts =
      nonEssPct <= 25 ? 10 : nonEssPct <= 40 ? Math.round(10 - ((nonEssPct - 25) / 15) * 7) : Math.round(clamp(3 - (nonEssPct - 40) * 0.15, 0, 3));
    balanceScore = clamp(essPts + nonEssPts, 0, 25);
    balanceDetail = `Essenciais ${essPct.toFixed(0)}% · Não essenciais ${nonEssPct.toFixed(0)}%`;
  }

  const score = clamp(savingsScore + runwayScore + budgetScore + balanceScore, 0, 100);

  let levelTitle = 'Ponto de Partida';
  let levelDescription = 'Registem os movimentos do mês para construir a vossa base financeira.';
  if (score >= 85) {
    levelTitle = 'Imparáveis';
    levelDescription = 'Poupança forte, reserva sólida e orçamento sob controlo total.';
  } else if (score >= 70) {
    levelTitle = 'Sólidos';
    levelDescription = 'Estrutura equilibrada e boa proteção familiar contra imprevistos.';
  } else if (score >= 50) {
    levelTitle = 'Equilibrados';
    levelDescription = 'Bom caminho: pequenos ajustes em reservas ou gastos elevam o patamar.';
  } else if (score >= 25) {
    levelTitle = 'Organizados';
    levelDescription = 'Já existe visibilidade clara; foco agora em reforçar a margem mensal.';
  }

  const pillars: HealthPillar[] = [
    { id: 'savings', label: 'Taxa de Poupança', score: savingsScore, maxScore: 25, detail: savingsDetail },
    { id: 'runway', label: 'Reserva Tranquilidade', score: runwayScore, maxScore: 25, detail: runwayDetail },
    { id: 'budget', label: 'Disciplina de Limites', score: budgetScore, maxScore: 25, detail: budgetDetail },
    { id: 'balance', label: 'Equilíbrio Essenciais', score: balanceScore, maxScore: 25, detail: balanceDetail },
  ];

  const lowest = [...pillars].sort((a, b) => a.score - b.score)[0];
  let nextTip = 'Excelente equilíbrio geral. Continuem a reforçar os objetivos de poupança.';
  if (!hasMonthlyData) {
    nextTip = 'Adicione as receitas e despesas deste mês para calcular a saúde financeira mensal.';
  } else if (lowest.id === 'runway' && lowest.score < 22) {
    nextTip = `Prioridade: reforçar o Fundo de Emergência até atingir ${targetMonths} meses de despesas essenciais.`;
  } else if (lowest.id === 'savings' && lowest.score < 20) {
    nextTip = 'Aumentar a margem mensal para perto de 20% das receitas é o caminho mais rápido para subir de nível.';
  } else if (lowest.id === 'budget' && lowest.score < 20) {
    nextTip = activeBudgets.length === 0
      ? 'Defina limites nas principais categorias (ex.: Supermercado, Alimentação) para ganhar rigor.'
      : 'Reveja as categorias que ultrapassaram o limite planeado neste mês.';
  } else if (lowest.id === 'balance' && lowest.score < 20) {
    nextTip = 'Tente manter as despesas não essenciais abaixo de 25% das receitas familiares.';
  }

  return {
    score,
    levelTitle,
    levelDescription,
    hasMonthlyData,
    pillars,
    nextTip,
  };
}

export interface MonthClosingDigest {
  monthKey: string;
  monthLabel: string;
  hasData: boolean;
  monthly: MonthlySummary;
  prevSaldoDelta: number | null;
  victoryTitle: string;
  victoryDetail: string;
  attentionTitle: string;
  attentionDetail: string;
  emergencyMonthsAfter: number;
  targetMonths: number;
  budgetWinCount: number;
  budgetTotalCount: number;
}

export function computeMonthClosingDigest(
  entries: LedgerEntry[],
  year: number,
  month: number,
  targetMonths: number,
  categoryBudgets?: Record<string, number>,
  initialBalances?: InitialBalancesConfig
): MonthClosingDigest {
  const annual = computeAnnualOverview(entries, year, initialBalances);
  const monthly = annual.months[month - 1];
  const runway = computeTranquilityRunway(annual, monthly, targetMonths);
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const monthLabel = `${MONTH_NAMES_PT[month - 1]} ${year}`;

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonthly = computeMonthlySummary(entries, prevYear, prevMonth);
  const prevSaldoDelta =
    prevMonthly.entries.length > 0 ? monthly.saldo - prevMonthly.saldo : null;

  const spentByCat = new Map<string, number>();
  const displayCatName = new Map<string, string>();
  for (const e of monthly.entries) {
    if (e.group === 'D1' || e.group === 'D2') {
      const k = e.category.trim().toLowerCase();
      spentByCat.set(k, (spentByCat.get(k) ?? 0) + e.amount);
      if (!displayCatName.has(k)) displayCatName.set(k, e.category);
    }
  }

  const prevSpentByCat = new Map<string, number>();
  for (const e of prevMonthly.entries) {
    if (e.group === 'D1' || e.group === 'D2') {
      const k = e.category.trim().toLowerCase();
      prevSpentByCat.set(k, (prevSpentByCat.get(k) ?? 0) + e.amount);
    }
  }

  let budgetWinCount = 0;
  let budgetTotalCount = 0;
  let bestBudgetMargin = -1;
  let bestBudgetCat = '';
  let worstOverrun = 0;
  let worstOverrunCat = '';

  for (const [cat, limit] of Object.entries(categoryBudgets ?? {})) {
    if (!limit || limit <= 0) continue;
    budgetTotalCount++;
    const spent = spentByCat.get(cat.trim().toLowerCase()) ?? 0;
    if (spent <= limit) {
      budgetWinCount++;
      const margin = limit - spent;
      if (spent > 0 && margin > bestBudgetMargin) {
        bestBudgetMargin = margin;
        bestBudgetCat = cat;
      }
    } else {
      const over = spent - limit;
      if (over > worstOverrun) {
        worstOverrun = over;
        worstOverrunCat = cat;
      }
    }
  }

  let victoryTitle = 'Controlo em Dia';
  let victoryDetail = 'Os lançamentos deste mês foram registados com clareza.';
  if (bestBudgetCat) {
    victoryTitle = `Poupança em ${bestBudgetCat}`;
    victoryDetail = `Ficaram ${formatEuro(bestBudgetMargin)} abaixo do limite definido nesta categoria.`;
  } else if (monthly.aportesReservaMes > 0) {
    victoryTitle = 'Reforço de Reservas';
    victoryDetail = `Destinaram ${formatEuro(monthly.aportesReservaMes)} para reservas e investimentos neste mês.`;
  } else if (monthly.saldo > 0) {
    victoryTitle = 'Mês com Excedente Positivo';
    victoryDetail = `Fecharam o mês com +${formatEuro(monthly.saldo)} disponíveis (${monthly.taxaPoupancaPct.toFixed(1)}% da receita).`;
  } else {
    // Check reduction vs previous month
    let bestDrop = 0;
    let bestDropCat = '';
    for (const [k, prevVal] of prevSpentByCat.entries()) {
      const currVal = spentByCat.get(k) ?? 0;
      if (prevVal - currVal > bestDrop) {
        bestDrop = prevVal - currVal;
        bestDropCat = displayCatName.get(k) ?? k;
      }
    }
    if (bestDropCat && bestDrop > 0) {
      victoryTitle = `Redução em ${bestDropCat}`;
      victoryDetail = `Gasto inferior em ${formatEuro(bestDrop)} face ao mês anterior.`;
    }
  }

  let attentionTitle = 'Sem desvios críticos';
  let attentionDetail = 'Nenhuma categoria com limite apresentou derrapagem neste mês.';
  if (worstOverrunCat) {
    attentionTitle = `Desvio em ${worstOverrunCat}`;
    attentionDetail = `Ultrapassou o orçamento planeado em ${formatEuro(worstOverrun)}. Vale rever para o próximo mês.`;
  } else if (monthly.saldo < 0) {
    attentionTitle = 'Saldo mensal negativo';
    attentionDetail = `As despesas superaram as receitas em ${formatEuro(Math.abs(monthly.saldo))}.`;
  } else {
    // Highest D2 spend
    let topD2 = 0;
    let topD2Name = '';
    for (const e of monthly.entries) {
      if (e.group === 'D2' && e.amount > topD2) {
        topD2 = e.amount;
        topD2Name = e.category;
      }
    }
    if (topD2Name) {
      attentionTitle = `Maior não essencial: ${topD2Name}`;
      attentionDetail = `Representou ${formatEuro(topD2)} em despesas discricionárias neste mês.`;
    }
  }

  return {
    monthKey,
    monthLabel,
    hasData: monthly.entries.length > 0,
    monthly,
    prevSaldoDelta,
    victoryTitle,
    victoryDetail,
    attentionTitle,
    attentionDetail,
    emergencyMonthsAfter: runway.monthsCovered,
    targetMonths: runway.targetMonths,
    budgetWinCount,
    budgetTotalCount,
  };
}
