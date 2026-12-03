import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { LedgerEntry, SmartInsight } from '@/src/types/family';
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

export function exportMonthlyCsv(
  familyName: string,
  entries: LedgerEntry[],
  year: number,
  month: number
): void {
  const summary = computeMonthlySummary(entries, year, month);
  const monthName = MONTH_NAMES_PT[month - 1];
  const groupLabels: Record<string, string> = {
    R: 'Receita',
    D1: 'Despesa Essencial (D1)',
    D2: 'Despesa Não Essencial (D2)',
    RESERVA: 'Reserva / Investimento',
  };

  const lines: string[] = [
    `Relatório Financeiro Familiar — ${familyName};${monthName} ${year}`,
    `Gerado em;${new Date().toLocaleString('pt-PT')}`,
    '',
    'Resumo;Valor',
    `Receitas Totais;${summary.receitas.toFixed(2).replace('.', ',')}`,
    `Despesas Essenciais (D1);${summary.essenciais.toFixed(2).replace('.', ',')}`,
    `Despesas Não Essenciais (D2);${summary.naoEssenciais.toFixed(2).replace('.', ',')}`,
    `Total Despesas;${summary.totalDespesas.toFixed(2).replace('.', ',')}`,
    `Saldo Mensal;${summary.saldo.toFixed(2).replace('.', ',')}`,
    `Taxa de Poupança (%);${summary.taxaPoupancaPct.toFixed(1).replace('.', ',')}%`,
    '',
    'Grupo;Categoria;Membro;Valor (EUR);Notas',
  ];

  const sorted = [...summary.entries].sort((a, b) => a.group.localeCompare(b.group) || b.amount - a.amount);
  for (const row of sorted) {
    lines.push(
      [
        escapeCsvCell(groupLabels[row.group] ?? row.group),
        escapeCsvCell(row.category),
        escapeCsvCell(row.member),
        escapeCsvCell(row.amount.toFixed(2).replace('.', ',')),
        escapeCsvCell(row.notes ?? ''),
      ].join(';')
    );
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `Family_Finance_${year}_${String(month).padStart(2, '0')}_${monthName}.csv`);
}

export function exportAnnualCsv(familyName: string, entries: LedgerEntry[], year: number): void {
  const overview = computeAnnualOverview(entries, year);
  const lines: string[] = [
    `Resumo Anual ${year} — ${familyName}`,
    'Mês;Receitas (EUR);Essenciais D1 (EUR);Não Essenciais D2 (EUR);Total Despesas (EUR);Saldo (EUR);Taxa Poupança (%)',
  ];

  for (const m of overview.months) {
    lines.push(
      [
        MONTH_NAMES_PT[m.month - 1],
        m.receitas.toFixed(2).replace('.', ','),
        m.essenciais.toFixed(2).replace('.', ','),
        m.naoEssenciais.toFixed(2).replace('.', ','),
        m.totalDespesas.toFixed(2).replace('.', ','),
        m.saldo.toFixed(2).replace('.', ','),
        `${m.taxaPoupancaPct.toFixed(1).replace('.', ',')}%`,
      ].join(';')
    );
  }

  lines.push(
    [
      'TOTAL ANUAL',
      overview.totalReceitas.toFixed(2).replace('.', ','),
      overview.totalEssenciais.toFixed(2).replace('.', ','),
      overview.totalNaoEssenciais.toFixed(2).replace('.', ','),
      overview.totalDespesas.toFixed(2).replace('.', ','),
      overview.saldoAnual.toFixed(2).replace('.', ','),
      `${overview.totalReceitas > 0 ? ((overview.saldoAnual / overview.totalReceitas) * 100).toFixed(1).replace('.', ',') : '0,0'}%`,
    ].join(';')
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
  reportNote?: string
): void {
  const summary = computeMonthlySummary(entries, year, month);
  const overview = computeAnnualOverview(entries, year);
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

  // Detailed Entries Table
  const groupOrder: Record<string, number> = { R: 1, D1: 2, D2: 3, RESERVA: 4 };
  const groupName: Record<string, string> = {
    R: 'Receita',
    D1: 'Essencial (D1)',
    D2: 'Não Essencial (D2)',
    RESERVA: 'Reserva',
  };

  const rows = [...summary.entries]
    .sort((a, b) => (groupOrder[a.group] ?? 9) - (groupOrder[b.group] ?? 9) || b.amount - a.amount)
    .map((e) => [groupName[e.group] ?? e.group, e.category, e.member, formatEuro(e.amount), e.notes ?? '']);

  autoTable(doc, {
    startY: afterKpiY + 8,
    head: [['Grupo', 'Categoria', 'Membro', 'Montante', 'Notas']],
    body: rows.length > 0 ? rows : [['—', 'Sem lançamentos neste mês', '—', '€ 0,00', '']],
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    columnStyles: { 3: { halign: 'right' } },
    margin: { left: 14, right: 14 },
  });

  const afterEntriesY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;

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
