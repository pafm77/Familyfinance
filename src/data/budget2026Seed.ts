import type {
  CalendarEventPayload,
  LedgerEntryPayload,
  LedgerGroup,
  RecurringRulePayload,
  ShoppingItemPayload,
} from '@/src/types/family';

export interface SeedLedgerRow {
  month: number;
  group: LedgerGroup;
  payload: LedgerEntryPayload;
}

export interface SeedRecurringRow {
  group: LedgerGroup;
  active: boolean;
  payload: RecurringRulePayload;
}

// Todos os valores mensais começam vazios (a zeros), conforme solicitado.
export const PDF_2026_LEDGER_SEED: SeedLedgerRow[] = [];
export const PDF_2026_RECURRING_SEED: SeedRecurringRow[] = [];
export const INITIAL_SHOPPING_SEED: Array<{ checked: boolean; payload: ShoppingItemPayload }> = [];
export const INITIAL_CALENDAR_SEED: Array<{ dateKey: string; payload: CalendarEventPayload }> = [];

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
