import * as XLSX from 'xlsx';
import type { LedgerGroup } from '@/src/types/family';

export interface ParsedImportEntry {
  id: string;
  month: number;
  group: LedgerGroup;
  category: string;
  amount: number;
  member?: string;
  notes?: string;
  isNewCategory: boolean;
}

export interface ParsedSheetResult {
  sheetName: string;
  detectedYear: number | null;
  layout: 'annual_matrix' | 'flat_table' | 'empty';
  entries: ParsedImportEntry[];
  newCategoriesByGroup: Record<LedgerGroup, string[]>;
  totalsByGroup: Record<LedgerGroup, number>;
  activeMonths: number[];
}

export interface ParsedWorkbookData {
  fileName: string;
  sheetNames: string[];
  rowsBySheet: Record<string, unknown[][]>;
}

const MONTH_ALIASES: Record<string, number> = {
  janeiro: 1,
  jan: 1,
  january: 1,
  fevereiro: 2,
  fev: 2,
  february: 2,
  feb: 2,
  marco: 3,
  mar: 3,
  march: 3,
  abril: 4,
  abr: 4,
  april: 4,
  apr: 4,
  maio: 5,
  mai: 5,
  may: 5,
  junho: 6,
  jun: 6,
  june: 6,
  julho: 7,
  jul: 7,
  july: 7,
  agosto: 8,
  ago: 8,
  august: 8,
  aug: 8,
  setembro: 9,
  set: 9,
  september: 9,
  sep: 9,
  outubro: 10,
  out: 10,
  october: 10,
  oct: 10,
  novembro: 11,
  nov: 11,
  november: 11,
  dezembro: 12,
  dez: 12,
  december: 12,
  dec: 12,
};

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function parseCsvTextToRows(rawText: string): unknown[][] {
  const cleanText = rawText.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/);

  // Detect primary delimiter from non-empty lines
  let semiScore = 0;
  let commaScore = 0;
  let tabScore = 0;
  for (const l of lines.slice(0, 30)) {
    let inQ = false;
    for (const ch of l) {
      if (ch === '"') inQ = !inQ;
      else if (!inQ) {
        if (ch === ';') semiScore++;
        else if (ch === ',') commaScore++;
        else if (ch === '\t') tabScore++;
      }
    }
  }

  const delimiter =
    tabScore > semiScore && tabScore > commaScore
      ? '\t'
      : semiScore >= commaScore && semiScore > 0
      ? ';'
      : ',';

  return lines.map((line) => parseCsvLine(line, delimiter));
}

export async function readSpreadsheetFile(file: File): Promise<ParsedWorkbookData> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt') || lower.endsWith('.tsv') || file.type.includes('csv')) {
    const text = await file.text();
    const rows = parseCsvTextToRows(text);
    return {
      fileName: file.name,
      sheetNames: ['Folha 1'],
      rowsBySheet: { 'Folha 1': rows },
    };
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const rowsBySheet: Record<string, unknown[][]> = {};
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    rowsBySheet[name] = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
    });
  }

  return {
    fileName: file.name,
    sheetNames: workbook.SheetNames,
    rowsBySheet,
  };
}

export function parsePtAmount(cell: unknown): number {
  if (typeof cell === 'number') {
    return Number.isFinite(cell) && cell > 0 ? Number(cell.toFixed(2)) : 0;
  }
  if (typeof cell !== 'string') return 0;

  let s = cell.trim();
  if (!s) return 0;
  if (s.includes('%') || s.startsWith('#')) return 0;

  // Strip currency symbols and spaces (including non-breaking spaces)
  s = s.replace(/[€$\u00A0\u202F\s]/g, '').replace(/eur/gi, '');
  if (!s || s === '-' || s === '--' || s === '—') return 0;
  if (s.startsWith('-')) return 0;

  // Handle European formatting like 1.250,50 or 1000,00
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }

  const num = Number(s);
  if (!Number.isFinite(num) || num <= 0 || num > 100_000_000) return 0;
  return Number(num.toFixed(2));
}

function detectSectionGroup(text: string): LedgerGroup | null {
  const n = normalizeText(text);
  if (!n) return null;

  if (n === 'receitas' || n === 'receitas (r)' || n === 'r') return 'R';
  if (n === 'despesas essenciais' || n === 'despesas essenciais (d1)' || n === 'd1') return 'D1';
  if (
    n === 'despesas nao essenciais' ||
    n === 'despesas nao essenciais (d2)' ||
    n === 'd2'
  ) {
    return 'D2';
  }
  if (
    n === 'reservas mensais' ||
    n === 'reservas' ||
    n === 'reserva' ||
    n === 'reserva / investimento'
  ) {
    return 'RESERVA';
  }
  return null;
}

function isSummaryOrFormulaRow(rawLabel: string): boolean {
  const n = normalizeText(rawLabel);
  if (!n) return true;
  if (n.startsWith('#')) return true;

  const exactSkips = new Set([
    'categoria',
    'receita total',
    'total receitas',
    'despesas essenciais',
    'despesas nao essenciais',
    'total das despesas',
    'total das despesas (d1 + d2)',
    'total aportes em reservas',
    '% de sobra',
    'despesas essenciais/receita',
    'despesas essenciais / receita (%)',
    'despesas nao essenciais/receita',
    'despesas nao essenciais / receita (%)',
  ]);
  if (exactSkips.has(n)) return true;

  if (
    n.startsWith('quanto falta para') ||
    n.startsWith('saldo mensal') ||
    n.startsWith('saldo acumulado') ||
    n.startsWith('despesas essenciais/receita') ||
    n.startsWith('despesas nao essenciais/receita')
  ) {
    return true;
  }
  return false;
}

function parseGroupToken(token: string): LedgerGroup | null {
  const n = normalizeText(token);
  if (!n) return null;
  if (n === 'r' || n.includes('receita')) return 'R';
  if (n === 'd2' || n.includes('nao essencial') || n.includes('não essencial')) return 'D2';
  if (n === 'd1' || n.includes('essencial')) return 'D1';
  if (n === 'reserva' || n.includes('reserva') || n.includes('investimento')) return 'RESERVA';
  return null;
}

function resolveCanonicalCategory(
  rawCategory: string,
  group: LedgerGroup,
  existingCategories: Record<LedgerGroup, string[]>
): { canonical: string; isNew: boolean } {
  const clean = rawCategory.trim().replace(/\s+/g, ' ');
  const norm = normalizeText(clean);

  // Known minor spreadsheet typo mapping
  const aliasMap: Record<string, string> = {
    'credito autovel': 'Crédito automóvel',
    'credito automovel': 'Crédito automóvel',
  };

  const candidates = existingCategories[group] ?? [];
  for (const c of candidates) {
    if (normalizeText(c) === norm) {
      return { canonical: c, isNew: false };
    }
  }

  const aliased = aliasMap[norm];
  if (aliased) {
    for (const c of candidates) {
      if (normalizeText(c) === normalizeText(aliased)) {
        return { canonical: c, isNew: false };
      }
    }
  }

  return { canonical: clean, isNew: true };
}

function detectYearFromRows(rows: unknown[][]): number | null {
  for (const row of rows.slice(0, 12)) {
    for (const cell of row) {
      const text = String(cell ?? '');
      const match = text.match(/\b(20[2-3][0-9])\b/);
      if (match) return Number(match[1]);
    }
  }
  return null;
}

export function parseBudgetRows(
  sheetName: string,
  rows: unknown[][],
  existingCategories: Record<LedgerGroup, string[]>,
  defaultMonth: number
): ParsedSheetResult {
  const detectedYear = detectYearFromRows(rows);
  const emptyResult: ParsedSheetResult = {
    sheetName,
    detectedYear,
    layout: 'empty',
    entries: [],
    newCategoriesByGroup: { R: [], D1: [], D2: [], RESERVA: [] },
    totalsByGroup: { R: 0, D1: 0, D2: 0, RESERVA: 0 },
    activeMonths: [],
  };

  if (!rows || rows.length === 0) return emptyResult;

  // 1. Try detecting 12-Month Matrix layout
  let matrixHeaderRowIdx = -1;
  const monthColMap = new Map<number, number>(); // colIdx -> month (1..12)

  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const row = rows[r] ?? [];
    const foundCols = new Map<number, number>();
    for (let c = 0; c < row.length; c++) {
      const n = normalizeText(String(row[c] ?? ''));
      const mNum = MONTH_ALIASES[n];
      if (mNum) {
        foundCols.set(c, mNum);
      }
    }
    if (foundCols.size >= 3) {
      matrixHeaderRowIdx = r;
      foundCols.forEach((m, c) => monthColMap.set(c, m));
      break;
    }
  }

  const entries: ParsedImportEntry[] = [];
  const newCatSets: Record<LedgerGroup, Set<string>> = {
    R: new Set(),
    D1: new Set(),
    D2: new Set(),
    RESERVA: new Set(),
  };

  if (matrixHeaderRowIdx >= 0 && monthColMap.size > 0) {
    const firstMonthCol = Math.min(...Array.from(monthColMap.keys()));
    let currentGroup: LedgerGroup | null = null;

    // Check rows at or before header for an initial section title (e.g. Receitas (R) on row 6 before row 7 months)
    for (let r = 0; r <= matrixHeaderRowIdx; r++) {
      const row = rows[r] ?? [];
      for (let c = 0; c < Math.max(1, firstMonthCol); c++) {
        const g = detectSectionGroup(String(row[c] ?? ''));
        if (g) currentGroup = g;
      }
    }

    for (let r = matrixHeaderRowIdx + 1; r < rows.length; r++) {
      const row = rows[r] ?? [];
      // Find first non-empty text cell before month columns
      let label = '';
      for (let c = 0; c < Math.max(1, firstMonthCol); c++) {
        const cellStr = String(row[c] ?? '').trim();
        if (cellStr) {
          label = cellStr;
          break;
        }
      }
      if (!label) continue;

      // Check if row is a section header (must not have numeric monthly values, or explicitly matches section name with group tag)
      const hasAnyMonthValue = Array.from(monthColMap.keys()).some(
        (colIdx) => parsePtAmount(row[colIdx]) > 0
      );
      const sectionMatch = detectSectionGroup(label);
      if (sectionMatch && (!hasAnyMonthValue || normalizeText(label).includes('('))) {
        currentGroup = sectionMatch;
        continue;
      }

      if (isSummaryOrFormulaRow(label)) continue;

      const resolvedGroup: LedgerGroup =
        currentGroup ?? inferGroupFromCategory(label, existingCategories);

      const { canonical, isNew } = resolveCanonicalCategory(
        label,
        resolvedGroup,
        existingCategories
      );

      if (hasAnyMonthValue && isNew) {
        newCatSets[resolvedGroup].add(canonical);
      }

      monthColMap.forEach((monthNum, colIdx) => {
        const amount = parsePtAmount(row[colIdx]);
        if (amount > 0) {
          entries.push({
            id: `imp_${r}_${monthNum}_${entries.length}`,
            month: monthNum,
            group: resolvedGroup,
            category: canonical,
            amount,
            isNewCategory: isNew,
          });
        }
      });
    }

    return finalizeParsedResult(sheetName, detectedYear, 'annual_matrix', entries, newCatSets);
  }

  // 2. Fallback: Flat Table layout (e.g. Monthly CSV / custom table)
  let flatHeaderIdx = -1;
  let colCat = -1;
  let colGroup = -1;
  let colAmount = -1;
  let colMember = -1;
  let colNotes = -1;
  let colMonth = -1;

  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const row = rows[r] ?? [];
    let cCat = -1;
    let cVal = -1;
    let cGrp = -1;
    let cMem = -1;
    let cNot = -1;
    let cMon = -1;
    for (let c = 0; c < row.length; c++) {
      const n = normalizeText(String(row[c] ?? ''));
      if (!n) continue;
      if (n === 'categoria' || n === 'rubrica') cCat = c;
      else if (n.includes('valor') || n.includes('montante') || n.includes('realizado')) {
        if (cVal === -1) cVal = c;
      } else if (n === 'grupo' || n === 'classificacao' || n.includes('lancamentos detalhados')) {
        cGrp = c;
      } else if (n === 'membro' || n === 'responsavel') {
        cMem = c;
      } else if (n === 'notas' || n === 'observacoes') {
        cNot = c;
      } else if (n === 'mes' || n === 'month') {
        cMon = c;
      }
    }
    if (cCat >= 0 && cVal >= 0) {
      flatHeaderIdx = r;
      colCat = cCat;
      colAmount = cVal;
      colGroup = cGrp;
      colMember = cMem;
      colNotes = cNot;
      colMonth = cMon;
      // If this is the detailed transactions table (with Membro), prefer it immediately
      if (cMem >= 0) break;
    }
  }

  if (flatHeaderIdx >= 0) {
    for (let r = flatHeaderIdx + 1; r < rows.length; r++) {
      const row = rows[r] ?? [];
      const rawCat = String(row[colCat] ?? '').trim();
      if (!rawCat) {
        if (entries.length > 0 && row.every((cell) => !String(cell ?? '').trim())) {
          // Check if next non-empty row is a new table header
          const nextNonEmpty = rows.slice(r + 1).find((nr) => nr.some((c) => String(c ?? '').trim()));
          if (
            nextNonEmpty &&
            nextNonEmpty.some((c) => normalizeText(String(c ?? '')) === 'categoria')
          ) {
            break;
          }
        }
        continue;
      }
      if (normalizeText(rawCat) === 'categoria' || isSummaryOrFormulaRow(rawCat)) continue;

      const amount = parsePtAmount(row[colAmount]);
      if (amount <= 0) continue;

      const rawGroupToken = colGroup >= 0 ? String(row[colGroup] ?? '') : '';
      const group =
        parseGroupToken(rawGroupToken) ?? inferGroupFromCategory(rawCat, existingCategories);

      const { canonical, isNew } = resolveCanonicalCategory(rawCat, group, existingCategories);
      if (isNew) newCatSets[group].add(canonical);

      let monthNum = defaultMonth;
      if (colMonth >= 0) {
        const mRaw = row[colMonth];
        const mAsNum = Number(mRaw);
        if (Number.isInteger(mAsNum) && mAsNum >= 1 && mAsNum <= 12) {
          monthNum = mAsNum;
        } else {
          const aliasM = MONTH_ALIASES[normalizeText(String(mRaw ?? ''))];
          if (aliasM) monthNum = aliasM;
        }
      }

      const member = colMember >= 0 ? String(row[colMember] ?? '').trim() || undefined : undefined;
      const notes = colNotes >= 0 ? String(row[colNotes] ?? '').trim() || undefined : undefined;

      entries.push({
        id: `imp_flat_${r}_${entries.length}`,
        month: monthNum,
        group,
        category: canonical,
        amount,
        member,
        notes,
        isNewCategory: isNew,
      });
    }

    return finalizeParsedResult(sheetName, detectedYear, 'flat_table', entries, newCatSets);
  }

  return emptyResult;
}

function inferGroupFromCategory(
  rawCat: string,
  existingCategories: Record<LedgerGroup, string[]>
): LedgerGroup {
  const norm = normalizeText(rawCat);
  for (const grp of ['R', 'D1', 'D2', 'RESERVA'] as const) {
    if (existingCategories[grp].some((c) => normalizeText(c) === norm)) {
      return grp;
    }
  }
  if (norm.includes('salario') || norm.includes('rendimento') || norm.includes('dividendo')) {
    return 'R';
  }
  if (norm.includes('invest') || norm.includes('emergencia') || norm.includes('reserva')) {
    return 'RESERVA';
  }
  return 'D1';
}

function finalizeParsedResult(
  sheetName: string,
  detectedYear: number | null,
  layout: 'annual_matrix' | 'flat_table',
  entries: ParsedImportEntry[],
  newCatSets: Record<LedgerGroup, Set<string>>
): ParsedSheetResult {
  const totalsByGroup: Record<LedgerGroup, number> = {
    R: 0,
    D1: 0,
    D2: 0,
    RESERVA: 0,
  };
  const monthsSet = new Set<number>();

  for (const e of entries) {
    totalsByGroup[e.group] += e.amount;
    monthsSet.add(e.month);
  }

  return {
    sheetName,
    detectedYear,
    layout: entries.length > 0 ? layout : 'empty',
    entries,
    newCategoriesByGroup: {
      R: Array.from(newCatSets.R),
      D1: Array.from(newCatSets.D1),
      D2: Array.from(newCatSets.D2),
      RESERVA: Array.from(newCatSets.RESERVA),
    },
    totalsByGroup,
    activeMonths: Array.from(monthsSet).sort((a, b) => a - b),
  };
}
