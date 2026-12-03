import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  InitialBalancesConfig,
  LedgerEntry,
  LedgerGroup,
  SmartInsight,
} from '@/src/types/family';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import { computeAnnualOverview, computeMonthlySummary, formatEuro } from './analytics';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatCsvNum(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

function collectCategoriesForGroup(
  group: LedgerGroup,
  configured: string[],
  entries: LedgerEntry[]
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const cat of configured) {
    const clean = cat.trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      result.push(clean);
    }
  }

  for (const e of entries) {
    if (e.group === group) {
      const clean = e.category.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        result.push(clean);
      }
    }
  }

  return result;
}

export function exportMonthlyCsv(
  familyName: string,
  entries: LedgerEntry[],
  year: number,
  month: number,
  categories: Record<LedgerGroup, string[]>,
  categoryBudgets?: Record<string, number>
): void {
  const summary = computeMonthlySummary(entries, year, month);
  const monthName = MONTH_NAMES_PT[month - 1];
  const groupLabels: Record<LedgerGroup, string> = {
    R: 'Receita (R)',
    D1: 'Despesa Essencial (D1)',
    D2: 'Despesa Não Essencial (D2)',
    RESERVA: 'Reserva / Investimento',
  };

  const monthByGroupCategory = new Map<string, number>();
  for (const e of summary.entries) {
    const key = `${e.group}::${e.category.trim().toLowerCase()}`;
    monthByGroupCategory.set(key, (monthByGroupCategory.get(key) ?? 0) + e.amount);
  }

  const lines: string[] = [
    `Relatório Financeiro Familiar — ${familyName};${monthName} ${year}`,
    `Gerado em;${new Date().toLocaleString('pt-PT')}`,
    '',
    'Resumo do Mês;Valor (EUR)',
    `Receitas Totais (R);${formatCsvNum(summary.receitas)}`,
    `Despesas Essenciais (D1);${formatCsvNum(summary.essenciais)}`,
    `Despesas Não Essenciais (D2);${formatCsvNum(summary.naoEssenciais)}`,
    `Total Despesas;${formatCsvNum(summary.totalDespesas)}`,
    `Saldo Mensal (R-D1-D2);${formatCsvNum(summary.saldo)}`,
    `Taxa de Poupança (%);${summary.taxaPoupancaPct.toFixed(1).replace('.', ',')}%`,
    '',
    'Todas as Categorias da Aplicação;Categoria;Orçamento Planeado (EUR);Realizado no Mês (EUR);Disponível / Desvio (EUR)',
  ];

  for (const grp of ['R', 'D1', 'D2', 'RESERVA'] as const) {
    const cats = collectCategoriesForGroup(grp, categories[grp] ?? [], summary.entries);
    for (const cat of cats) {
      const key = `${grp}::${cat.trim().toLowerCase()}`;
      const actual = monthByGroupCategory.get(key) ?? 0;
      const planned = categoryBudgets?.[cat] ?? 0;
      const diff = planned > 0 ? planned - actual : 0;
      lines.push(
        [
          escapeCsvCell(groupLabels[grp]),
          escapeCsvCell(cat),
          escapeCsvCell(planned > 0 ? formatCsvNum(planned) : '—'),
          escapeCsvCell(formatCsvNum(actual)),
          escapeCsvCell(planned > 0 ? formatCsvNum(diff) : '—'),
        ].join(';')
      );
    }
  }

  lines.push('');
  lines.push('Lançamentos Detalhados;Categoria;Membro;Valor (EUR);Notas');

  const sorted = [...summary.entries].sort((a, b) => a.group.localeCompare(b.group) || b.amount - a.amount);
  for (const row of sorted) {
    lines.push(
      [
        escapeCsvCell(groupLabels[row.group] ?? row.group),
        escapeCsvCell(row.category),
        escapeCsvCell(row.member),
        escapeCsvCell(formatCsvNum(row.amount)),
        escapeCsvCell(row.notes ?? ''),
      ].join(';')
    );
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `Family_Finance_${year}_${String(month).padStart(2, '0')}_${monthName}.csv`);
}

export function exportAnnualCsv(
  familyName: string,
  entries: LedgerEntry[],
  year: number,
  categories: Record<LedgerGroup, string[]>,
  emergencyTargetMonths = 6,
  initialBalances?: InitialBalancesConfig
): void {
  const overview = computeAnnualOverview(entries, year, initialBalances);
  const yearEntries = entries.filter((e) => e.year === year);

  const monthHeader = MONTH_NAMES_PT.join(';');
  const lines: string[] = [
    `Orçamento Familiar Anual ${year} — ${familyName}`,
    `Gerado em;${new Date().toLocaleString('pt-PT')}`,
    '',
    `Categoria;${monthHeader};Total`,
  ];

  const getCategoryMonthValue = (group: LedgerGroup, category: string, month: number): number => {
    const catLower = category.trim().toLowerCase();
    let sum = 0;
    for (const e of yearEntries) {
      if (e.group === group && e.month === month && e.category.trim().toLowerCase() === catLower) {
        sum += e.amount;
      }
    }
    return sum;
  };

  const pushCategoryGroup = (group: LedgerGroup, sectionTitle: string, totalRowLabel: string) => {
    lines.push('');
    lines.push(`${sectionTitle};${monthHeader};Total`);
    const cats = collectCategoriesForGroup(group, categories[group] ?? [], yearEntries);
    const monthTotals = Array<number>(12).fill(0);

    for (const cat of cats) {
      const rowValues: number[] = [];
      let rowSum = 0;
      for (let m = 1; m <= 12; m++) {
        const val = getCategoryMonthValue(group, cat, m);
        rowValues.push(val);
        monthTotals[m - 1] += val;
        rowSum += val;
      }
      lines.push(
        [
          escapeCsvCell(cat),
          ...rowValues.map((v) => escapeCsvCell(formatCsvNum(v))),
          escapeCsvCell(formatCsvNum(rowSum)),
        ].join(';')
      );
    }

    const grandTotal = monthTotals.reduce((a, b) => a + b, 0);
    lines.push(
      [
        escapeCsvCell(totalRowLabel),
        ...monthTotals.map((v) => escapeCsvCell(formatCsvNum(v))),
        escapeCsvCell(formatCsvNum(grandTotal)),
      ].join(';')
    );
    return { monthTotals, grandTotal };
  };

  // 1. Receitas (R)
  const rec = pushCategoryGroup('R', 'Receitas (R)', 'Receita Total');

  // 2. Despesas Essenciais (D1)
  const d1 = pushCategoryGroup('D1', 'Despesas Essenciais (D1)', 'Despesas Essenciais');
  lines.push(
    [
      'Despesas Essenciais / Receita (%)',
      ...d1.monthTotals.map((val, idx) => {
        const r = rec.monthTotals[idx];
        return r > 0 ? `${((val / r) * 100).toFixed(1).replace('.', ',')}%` : '0,0%';
      }),
      rec.grandTotal > 0 ? `${((d1.grandTotal / rec.grandTotal) * 100).toFixed(1).replace('.', ',')}%` : '0,0%',
    ].join(';')
  );

  // 3. Despesas Não Essenciais (D2)
  const d2 = pushCategoryGroup('D2', 'Despesas Não Essenciais (D2)', 'Despesas Não Essenciais');
  lines.push(
    [
      'Despesas Não Essenciais / Receita (%)',
      ...d2.monthTotals.map((val, idx) => {
        const r = rec.monthTotals[idx];
        return r > 0 ? `${((val / r) * 100).toFixed(1).replace('.', ',')}%` : '0,0%';
      }),
      rec.grandTotal > 0 ? `${((d2.grandTotal / rec.grandTotal) * 100).toFixed(1).replace('.', ',')}%` : '0,0%',
    ].join(';')
  );

  const totalDespesasMes = d1.monthTotals.map((v, idx) => v + d2.monthTotals[idx]);
  lines.push(
    [
      'Total das Despesas (D1 + D2)',
      ...totalDespesasMes.map((v) => formatCsvNum(v)),
      formatCsvNum(d1.grandTotal + d2.grandTotal),
    ].join(';')
  );

  // 4. Reservas Mensais
  pushCategoryGroup('RESERVA', 'Reservas Mensais', 'Total Aportes em Reservas');

  // 5. Indicadores finais (Saldo, % Sobra e Fundo de Emergência)
  lines.push('');
  lines.push(
    [
      'Saldo Mensal (R - D1 - D2)',
      ...overview.months.map((m) => formatCsvNum(m.saldo)),
      formatCsvNum(overview.saldoAnual),
    ].join(';')
  );
  lines.push(
    [
      '% de Sobra',
      ...overview.months.map((m) =>
        m.receitas > 0 ? `${m.taxaPoupancaPct.toFixed(1).replace('.', ',')}%` : '0,0%'
      ),
      overview.totalReceitas > 0
        ? `${((overview.saldoAnual / overview.totalReceitas) * 100).toFixed(1).replace('.', ',')}%`
        : '0,0%',
    ].join(';')
  );

  const emergencyTarget = overview.mediaMensalEssencial * emergencyTargetMonths;
  const emergencyGap = Math.max(0, emergencyTarget - overview.fundoEmergenciaAtual);
  lines.push(`Saldo Acumulado Fundo de Emergência;${formatCsvNum(overview.fundoEmergenciaAtual)}`);
  lines.push(`Saldo Acumulado Médio/Longo Prazo;${formatCsvNum(overview.investimentoLongoPrazoAtual)}`);
  lines.push(
    `Quanto Falta para Fundo de Emergência (${emergencyTargetMonths} meses);${formatCsvNum(emergencyGap)}`
  );

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `Family_Finance_Anual_${year}.csv`);
}

export function exportMonthlyPdf(
  familyName: string,
  entries: LedgerEntry[],
  insights: SmartInsight[],
  year: number,
  month: number,
  emergencyTargetMonths: number,
  categories: Record<LedgerGroup, string[]>,
  reportNote?: string,
  initialBalances?: InitialBalancesConfig,
  categoryBudgets?: Record<string, number>
): void {
  const summary = computeMonthlySummary(entries, year, month);
  const overview = computeAnnualOverview(entries, year, initialBalances);
  const monthName = MONTH_NAMES_PT[month - 1];

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Header
  doc.setFillColor(40, 62, 99);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text(`Family Finance — Relatório Mensal (${monthName} ${year})`, 14, 13);
  doc.setFontSize(9.5);
  doc.text(
    `${familyName}  |  ${reportNote?.trim() || 'Cofre Encriptado E2EE (AES-256-GCM)'}  |  Emitido em ${new Date().toLocaleDateString('pt-PT')}`,
    14,
    21
  );

  // KPI Table
  doc.setTextColor(15, 23, 42);
  autoTable(doc, {
    startY: 34,
    head: [['Indicador Mensal', 'Valor', 'Acumulado Anual', 'Valor Anual']],
    body: [
      ['Receitas Totais (R)', formatEuro(summary.receitas), 'Receitas Anuais', formatEuro(overview.totalReceitas)],
      ['Despesas Essenciais (D1)', formatEuro(summary.essenciais), 'Essenciais Anuais', formatEuro(overview.totalEssenciais)],
      ['Despesas Não Essenciais (D2)', formatEuro(summary.naoEssenciais), 'Não Essenciais Anuais', formatEuro(overview.totalNaoEssenciais)],
      ['Saldo Mensal (R - D1 - D2)', formatEuro(summary.saldo), 'Saldo Anual Líquido', formatEuro(overview.saldoAnual)],
      [
        'Fundo de Emergência Atual',
        formatEuro(overview.fundoEmergenciaAtual),
        `Meta (${emergencyTargetMonths}m Essenciais)`,
        formatEuro(overview.mediaMensalEssencial * emergencyTargetMonths),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [40, 62, 99], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    margin: { left: 14, right: 14 },
  });

  const afterKpiY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 85;

  // All Application Categories Matrix for the Month
  const groupName: Record<LedgerGroup, string> = {
    R: 'Receita (R)',
    D1: 'Essencial (D1)',
    D2: 'Não Essencial (D2)',
    RESERVA: 'Reserva',
  };

  const monthByGroupCategory = new Map<string, number>();
  for (const e of summary.entries) {
    const key = `${e.group}::${e.category.trim().toLowerCase()}`;
    monthByGroupCategory.set(key, (monthByGroupCategory.get(key) ?? 0) + e.amount);
  }

  const allCategoryRows: string[][] = [];
  for (const grp of ['R', 'D1', 'D2', 'RESERVA'] as const) {
    const cats = collectCategoriesForGroup(grp, categories[grp] ?? [], summary.entries);
    for (const cat of cats) {
      const actual = monthByGroupCategory.get(`${grp}::${cat.trim().toLowerCase()}`) ?? 0;
      const planned = categoryBudgets?.[cat] ?? 0;
      allCategoryRows.push([
        groupName[grp],
        cat,
        planned > 0 ? formatEuro(planned) : '—',
        formatEuro(actual),
      ]);
    }
  }

  autoTable(doc, {
    startY: afterKpiY + 8,
    head: [['Grupo', 'Categoria (Base Completa)', 'Planeado', 'Realizado no Mês']],
    body: allCategoryRows,
    theme: 'striped',
    headStyles: { fillColor: [40, 62, 99], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59] },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' } },
    margin: { left: 14, right: 14 },
  });

  const afterCatsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;

  // Detailed Entries Table
  const groupOrder: Record<string, number> = { R: 1, D1: 2, D2: 3, RESERVA: 4 };
  const rows = [...summary.entries]
    .sort((a, b) => (groupOrder[a.group] ?? 9) - (groupOrder[b.group] ?? 9) || b.amount - a.amount)
    .map((e) => [groupName[e.group] ?? e.group, e.category, e.member, formatEuro(e.amount), e.notes ?? '']);

  autoTable(doc, {
    startY: afterCatsY + 8,
    head: [['Grupo', 'Categoria', 'Membro', 'Montante', 'Notas']],
    body: rows.length > 0 ? rows : [['—', 'Sem lançamentos neste mês', '—', '€ 0,00', '']],
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    columnStyles: { 3: { halign: 'right' } },
    margin: { left: 14, right: 14 },
  });

  const afterEntriesY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;

  if (insights.length > 0) {
    autoTable(doc, {
      startY: afterEntriesY + 8,
      head: [['Alertas Inteligentes & Recomendações', 'Impacto']],
      body: insights.slice(0, 5).map((ins) => [`${ins.title}: ${ins.detail}`, ins.impactLabel]),
      theme: 'plain',
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 8.5 },
      bodyStyles: { fontSize: 8, textColor: [51, 65, 85] },
      margin: { left: 14, right: 14 },
    });
  }

  doc.save(`Family_Finance_Relatorio_${year}_${String(month).padStart(2, '0')}_${monthName}.pdf`);
}
