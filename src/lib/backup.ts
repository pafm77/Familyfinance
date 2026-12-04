import * as XLSX from 'xlsx';
import type {
  CalendarEvent,
  CalendarEventPayload,
  FamilySettingsPayload,
  LedgerEntry,
  LedgerEntryPayload,
  LedgerGroup,
  RecurringRule,
  RecurringRulePayload,
  ShoppingItem,
  ShoppingItemPayload,
} from '@/src/types/family';

export interface BackupLedgerEntry {
  year: number;
  month: number;
  group: LedgerGroup;
  payload: LedgerEntryPayload;
}

export interface BackupRecurringRule {
  group: LedgerGroup;
  active: boolean;
  payload: RecurringRulePayload;
}

export interface BackupCalendarEvent {
  dateKey: string;
  payload: CalendarEventPayload;
}

export interface FamilyBackupPayload {
  version: 1;
  app: 'Family Finance';
  exportedAt: string;
  vaultName: string;
  emergencyFundTargetMonths: number;
  familySettings: FamilySettingsPayload;
  ledgerEntries: BackupLedgerEntry[];
  recurringRules: BackupRecurringRule[];
  shoppingItems: Array<ShoppingItemPayload & { checked: boolean }>;
  calendarEvents: BackupCalendarEvent[];
}

const VALID_GROUPS = new Set<LedgerGroup>(['R', 'D1', 'D2', 'RESERVA']);
const VALID_EVENT_KINDS = new Set(['financeiro', 'saude', 'escola', 'casa', 'lazer']);
const VALID_FREQUENCIES = new Set(['monthly', 'quarterly', 'biannual', 'annual']);

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export function exportFamilyBackupJson(input: {
  vaultName: string;
  emergencyFundTargetMonths: number;
  familySettings: FamilySettingsPayload;
  ledgerEntries: LedgerEntry[];
  recurringRules: RecurringRule[];
  shoppingItems: ShoppingItem[];
  calendarEvents: CalendarEvent[];
}): void {
  const { pushSubscriptions: _omitSubs, demoSeedIds: _omitDemo, ...cleanSettings } =
    input.familySettings;

  const payload: FamilyBackupPayload = {
    version: 1,
    app: 'Family Finance',
    exportedAt: new Date().toISOString(),
    vaultName: input.vaultName,
    emergencyFundTargetMonths: input.emergencyFundTargetMonths,
    familySettings: cleanSettings,
    ledgerEntries: input.ledgerEntries.map((e) => ({
      year: e.year,
      month: e.month,
      group: e.group,
      payload: {
        category: e.category,
        amount: e.amount,
        member: e.member,
        notes: e.notes,
        recurringId: e.recurringId,
      },
    })),
    recurringRules: input.recurringRules.map((r) => ({
      group: r.group,
      active: r.active,
      payload: {
        category: r.category,
        expectedAmount: r.expectedAmount,
        monthlyCap: r.monthlyCap,
        dayOfMonth: r.dayOfMonth,
        frequency: r.frequency,
        activeMonths: r.activeMonths,
        member: r.member,
        notes: r.notes,
      },
    })),
    shoppingItems: input.shoppingItems.map((s) => ({
      title: s.title,
      listName: s.listName,
      budgetCategory: s.budgetCategory,
      quantity: s.quantity,
      estimatedPrice: s.estimatedPrice,
      assignee: s.assignee,
      store: s.store,
      notes: s.notes,
      checked: s.checked,
    })),
    calendarEvents: input.calendarEvents.map((ev) => ({
      dateKey: ev.dateKey,
      payload: {
        title: ev.title,
        time: ev.time,
        member: ev.member,
        kind: ev.kind,
        location: ev.location,
        notes: ev.notes,
        reminderMinutes: ev.reminderMinutes,
        recurrenceMonths: ev.recurrenceMonths,
      },
    })),
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `family-finance-backup-${todayStamp()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportFamilyBackupExcel(input: {
  vaultName: string;
  familySettings: FamilySettingsPayload;
  ledgerEntries: LedgerEntry[];
  recurringRules: RecurringRule[];
  shoppingItems: ShoppingItem[];
  calendarEvents: CalendarEvent[];
}): void {
  const wb = XLSX.utils.book_new();

  const groupLabels: Record<LedgerGroup, string> = {
    R: 'Receitas',
    D1: 'Essenciais',
    D2: 'Extras & Lazer',
    RESERVA: 'Poupança & Reserva',
  };

  const summaryRows = [
    { Campo: 'Espaço Familiar', Valor: input.vaultName },
    { Campo: 'Exportado em', Valor: new Date().toLocaleString('pt-PT') },
    { Campo: 'Total de Lançamentos', Valor: input.ledgerEntries.length },
    { Campo: 'Regras Recorrentes', Valor: input.recurringRules.length },
    { Campo: 'Artigos na Lista de Compras', Valor: input.shoppingItems.length },
    { Campo: 'Eventos no Calendário', Valor: input.calendarEvents.length },
    {
      Campo: 'Registos de Preços Guardados',
      Valor: (input.familySettings.priceHistory ?? []).length,
    },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Resumo');

  const ledgerRows = [...input.ledgerEntries]
    .sort((a, b) => a.year - b.year || a.month - b.month)
    .map((e) => ({
      Ano: e.year,
      Mês: e.month,
      Grupo: groupLabels[e.group] ?? e.group,
      Categoria: e.category,
      'Valor (€)': Number(e.amount.toFixed(2)),
      Membro: e.member,
      Notas: e.notes ?? '',
    }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      ledgerRows.length > 0 ? ledgerRows : [{ Nota: 'Sem lançamentos registados' }]
    ),
    'Lançamentos'
  );

  const recurringRows = input.recurringRules.map((r) => ({
    Grupo: groupLabels[r.group] ?? r.group,
    Categoria: r.category,
    'Valor Esperado (€)': Number(r.expectedAmount.toFixed(2)),
    'Teto Mensal (€)': r.monthlyCap ? Number(r.monthlyCap.toFixed(2)) : '',
    'Dia do Mês': r.dayOfMonth,
    Frequência: r.frequency,
    Ativa: r.active ? 'Sim' : 'Não',
    Membro: r.member,
    Notas: r.notes ?? '',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      recurringRows.length > 0 ? recurringRows : [{ Nota: 'Sem regras recorrentes' }]
    ),
    'Recorrentes'
  );

  const shoppingRows = input.shoppingItems.map((s) => ({
    Estado: s.checked ? 'No carrinho' : 'Pendente',
    Produto: s.title,
    Lista: s.listName,
    Categoria: s.budgetCategory,
    Supermercado: s.store ?? '',
    Quantidade: s.quantity,
    'Preço Est. (€)': Number(s.estimatedPrice.toFixed(2)),
    Responsável: s.assignee,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      shoppingRows.length > 0 ? shoppingRows : [{ Nota: 'Lista de compras vazia' }]
    ),
    'Compras'
  );

  const calendarRows = [...input.calendarEvents]
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .map((ev) => ({
      Data: ev.dateKey,
      Hora: ev.time,
      Título: ev.title,
      Tipo: ev.kind,
      Membro: ev.member,
      Local: ev.location ?? '',
      'Repetição (meses)': ev.recurrenceMonths ?? '',
      Notas: ev.notes ?? '',
    }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      calendarRows.length > 0 ? calendarRows : [{ Nota: 'Sem eventos no calendário' }]
    ),
    'Calendário'
  );

  const priceRows = (input.familySettings.priceHistory ?? []).map((p) => ({
    Produto: p.productName,
    Supermercado: p.store,
    'Preço (€)': Number(p.price.toFixed(2)),
    Quantidade: p.quantity ?? '',
    Origem: p.source === 'receipt' ? 'Talão' : 'Manual',
    Data: new Date(p.recordedAtMs).toLocaleDateString('pt-PT'),
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      priceRows.length > 0 ? priceRows : [{ Nota: 'Sem histórico de preços' }]
    ),
    'Preços'
  );

  XLSX.writeFile(wb, `family-finance-completo-${todayStamp()}.xlsx`);
}

export function parseFamilyBackupJson(rawText: string): FamilyBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('O ficheiro selecionado não é um JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estrutura de cópia de segurança inválida.');
  }

  const obj = parsed as Partial<FamilyBackupPayload>;
  if (obj.version !== 1 || !obj.familySettings || typeof obj.familySettings !== 'object') {
    throw new Error('Este ficheiro não corresponde a uma cópia de segurança do Family Finance.');
  }

  const ledgerEntries: BackupLedgerEntry[] = Array.isArray(obj.ledgerEntries)
    ? obj.ledgerEntries
        .filter((e): e is BackupLedgerEntry => {
          if (!e || typeof e !== 'object') return false;
          const p = e.payload;
          return (
            typeof e.year === 'number' &&
            e.year >= 2020 &&
            e.year <= 2050 &&
            typeof e.month === 'number' &&
            e.month >= 1 &&
            e.month <= 12 &&
            VALID_GROUPS.has(e.group) &&
            Boolean(p) &&
            typeof p.category === 'string' &&
            p.category.trim().length > 0 &&
            typeof p.amount === 'number' &&
            Number.isFinite(p.amount) &&
            p.amount >= 0 &&
            typeof p.member === 'string'
          );
        })
        .slice(0, 2000)
        .map((e) => ({
          year: Math.round(e.year),
          month: Math.round(e.month),
          group: e.group,
          payload: {
            category: e.payload.category.trim().slice(0, 80),
            amount: Number(e.payload.amount.toFixed(2)),
            member: e.payload.member.trim().slice(0, 60) || 'Família',
            notes: typeof e.payload.notes === 'string' ? e.payload.notes.slice(0, 300) : undefined,
            recurringId:
              typeof e.payload.recurringId === 'string' ? e.payload.recurringId.slice(0, 80) : undefined,
          },
        }))
    : [];

  const recurringRules: BackupRecurringRule[] = Array.isArray(obj.recurringRules)
    ? obj.recurringRules
        .filter((r): r is BackupRecurringRule => {
          if (!r || typeof r !== 'object' || !VALID_GROUPS.has(r.group) || !r.payload) return false;
          return (
            typeof r.payload.category === 'string' &&
            r.payload.category.trim().length > 0 &&
            typeof r.payload.expectedAmount === 'number' &&
            Number.isFinite(r.payload.expectedAmount) &&
            r.payload.expectedAmount >= 0
          );
        })
        .slice(0, 200)
        .map((r) => ({
          group: r.group,
          active: typeof r.active === 'boolean' ? r.active : true,
          payload: {
            category: r.payload.category.trim().slice(0, 80),
            expectedAmount: Number(r.payload.expectedAmount.toFixed(2)),
            monthlyCap:
              typeof r.payload.monthlyCap === 'number' && r.payload.monthlyCap > 0
                ? Number(r.payload.monthlyCap.toFixed(2))
                : undefined,
            dayOfMonth:
              typeof r.payload.dayOfMonth === 'number'
                ? Math.min(31, Math.max(1, Math.round(r.payload.dayOfMonth)))
                : 1,
            frequency: VALID_FREQUENCIES.has(r.payload.frequency)
              ? r.payload.frequency
              : 'monthly',
            activeMonths: Array.isArray(r.payload.activeMonths)
              ? r.payload.activeMonths.filter((m) => typeof m === 'number' && m >= 1 && m <= 12)
              : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
            member:
              typeof r.payload.member === 'string' && r.payload.member.trim()
                ? r.payload.member.trim().slice(0, 60)
                : 'Família',
            notes: typeof r.payload.notes === 'string' ? r.payload.notes.slice(0, 300) : undefined,
          },
        }))
    : [];

  const shoppingItems: Array<ShoppingItemPayload & { checked: boolean }> = Array.isArray(
    obj.shoppingItems
  )
    ? obj.shoppingItems
        .filter((s) => s && typeof s === 'object' && typeof s.title === 'string' && s.title.trim())
        .slice(0, 400)
        .map((s) => ({
          title: s.title.trim().slice(0, 100),
          listName:
            typeof s.listName === 'string' && s.listName.trim()
              ? s.listName.trim().slice(0, 50)
              : 'Geral',
          budgetCategory:
            typeof s.budgetCategory === 'string' && s.budgetCategory.trim()
              ? s.budgetCategory.trim().slice(0, 60)
              : 'Supermercado',
          quantity:
            typeof s.quantity === 'string' && s.quantity.trim()
              ? s.quantity.trim().slice(0, 40)
              : '1 unid.',
          estimatedPrice:
            typeof s.estimatedPrice === 'number' && Number.isFinite(s.estimatedPrice) && s.estimatedPrice > 0
              ? Number(s.estimatedPrice.toFixed(2))
              : 0,
          assignee:
            typeof s.assignee === 'string' && s.assignee.trim()
              ? s.assignee.trim().slice(0, 60)
              : 'Todos',
          store: typeof s.store === 'string' && s.store.trim() ? s.store.trim().slice(0, 60) : undefined,
          notes: typeof s.notes === 'string' ? s.notes.slice(0, 200) : undefined,
          checked: Boolean(s.checked),
        }))
    : [];

  const calendarEvents: BackupCalendarEvent[] = Array.isArray(obj.calendarEvents)
    ? obj.calendarEvents
        .filter(
          (ev): ev is BackupCalendarEvent =>
            Boolean(ev) &&
            typeof ev.dateKey === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(ev.dateKey) &&
            Boolean(ev.payload) &&
            typeof ev.payload.title === 'string' &&
            ev.payload.title.trim().length > 0
        )
        .slice(0, 400)
        .map((ev) => ({
          dateKey: ev.dateKey,
          payload: {
            title: ev.payload.title.trim().slice(0, 100),
            time:
              typeof ev.payload.time === 'string' && ev.payload.time.trim()
                ? ev.payload.time.trim().slice(0, 10)
                : '09:00',
            member:
              typeof ev.payload.member === 'string' && ev.payload.member.trim()
                ? ev.payload.member.trim().slice(0, 60)
                : 'Família',
            kind: VALID_EVENT_KINDS.has(ev.payload.kind) ? ev.payload.kind : 'casa',
            location:
              typeof ev.payload.location === 'string' ? ev.payload.location.slice(0, 120) : undefined,
            notes: typeof ev.payload.notes === 'string' ? ev.payload.notes.slice(0, 300) : undefined,
            reminderMinutes:
              typeof ev.payload.reminderMinutes === 'number'
                ? Math.max(0, Math.min(43200, Math.round(ev.payload.reminderMinutes)))
                : 60,
            recurrenceMonths:
              typeof ev.payload.recurrenceMonths === 'number' && ev.payload.recurrenceMonths > 0
                ? Math.min(24, Math.round(ev.payload.recurrenceMonths))
                : undefined,
          },
        }))
    : [];

  return {
    version: 1,
    app: 'Family Finance',
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    vaultName:
      typeof obj.vaultName === 'string' && obj.vaultName.trim()
        ? obj.vaultName.trim().slice(0, 80)
        : 'Família',
    emergencyFundTargetMonths:
      typeof obj.emergencyFundTargetMonths === 'number'
        ? Math.min(36, Math.max(1, Math.round(obj.emergencyFundTargetMonths)))
        : 6,
    familySettings: {
      ...obj.familySettings,
      priceHistory: Array.isArray(obj.familySettings.priceHistory)
        ? obj.familySettings.priceHistory.slice(0, 100)
        : [],
    },
    ledgerEntries,
    recurringRules,
    shoppingItems,
    calendarEvents,
  };
}
