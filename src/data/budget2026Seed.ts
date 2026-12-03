import type {
  CalendarEventPayload,
  FamilyMemberRole,
  LedgerEntryPayload,
  LedgerGroup,
  RecurringRulePayload,
  ShoppingItemPayload,
} from '@/src/types/family';

export interface SeedLedgerRow {
  month: number; // 1..12
  group: LedgerGroup;
  payload: LedgerEntryPayload;
}

export interface SeedRecurringRow {
  group: LedgerGroup;
  active: boolean;
  payload: RecurringRulePayload;
}

const MONTHS_ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function expandSeries(
  group: LedgerGroup,
  category: string,
  member: FamilyMemberRole,
  values: (number | null)[],
  notes?: string
): SeedLedgerRow[] {
  const rows: SeedLedgerRow[] = [];
  values.forEach((val, idx) => {
    if (val !== null && val > 0) {
      rows.push({
        month: idx + 1,
        group,
        payload: {
          category,
          amount: val,
          member,
          notes: notes ?? 'Importado do Orçamento Familiar 2026',
        },
      });
    }
  });
  return rows;
}

// Exact monthly parameters extracted from Or_amento_familiar_2026_01f06093.pdf
export const PDF_2026_LEDGER_SEED: SeedLedgerRow[] = [
  // --- RECEITAS (R) ---
  ...expandSeries('R', 'Salário', 'Pedro', [
    1266.82, 1273.04, 1273.04, 1273.04, 1273.04, 1273.04,
    1481.18, 1481.18, 1481.18, 1481.18, 1481.18, 1481.18,
  ]),
  ...expandSeries('R', 'Salário Cônjuge', 'Cônjuge', [
    2250.00, null, null, null, 2650.00, 2450.00,
    null, null, null, null, null, null,
  ]),
  ...expandSeries('R', 'Ganhos com investimentos (Juros, Dividendos, Rendas, etc)', 'Família', [
    null, null, null, null, 1413.48, 156.88,
    null, null, null, null, null, null,
  ]),
  ...expandSeries('R', 'Outros Rendimentos', 'Família', [
    195.00, null, null, null, 180.00, null,
    null, null, null, null, null, null,
  ]),

  // --- DESPESAS ESSENCIAIS (D1) ---
  ...expandSeries('D1', 'Prestação/Renda Imóvel', 'Família', [
    539.83, null, null, null, 546.83, 546.83,
    546.83, null, null, null, null, null,
  ]),
  ...expandSeries('D1', 'Seguro de Vida Habitação', 'Família', Array(12).fill(32.49)),
  ...expandSeries('D1', 'Seguro Multiriscos', 'Família', Array(12).fill(39.29)),
  ...expandSeries('D1', 'Água', 'Família', [
    32.26, null, null, null, 33.17, null, null, null, null, null, null, null,
  ]),
  ...expandSeries('D1', 'Eletricidade', 'Família', [
    127.55, null, null, null, 85.27, null, null, null, null, null, null, null,
  ]),
  ...expandSeries('D1', 'Segurança Social Pedro', 'Pedro', [
    127.95, null, null, null, 191.19, 191.19, null, null, null, null, null, null,
  ]),
  ...expandSeries('D1', 'Vodafone', 'Família', [
    73.90, 73.90, 73.90, 73.90, 75.88, 114.03,
    73.90, 73.90, 73.90, 73.90, 73.90, 73.90,
  ]),
  ...expandSeries('D1', 'Pagamentos por conta Pedro', 'Pedro', [
    null, null, 79.00, null, null, 79.00,
    null, null, 79.00, null, null, 79.00,
  ]),
  ...expandSeries('D1', 'Supermercado', 'Família', [
    526.24, 174.71, 502.39, 342.17, 428.15, 666.49,
    371.75, 373.24, 315.65, 395.62, 335.17, null,
  ]),
  ...expandSeries('D1', 'IMI', 'Família', [
    null, null, null, null, 196.64, null,
    null, null, null, null, 196.66, null,
  ]),
  ...expandSeries('D1', 'Seguro Pedro', 'Pedro', [
    6.56, null, null, null, null, null, null, null, null, null, null, null,
  ]),
  ...expandSeries('D1', 'Crédito automóvel', 'Família', [
    335.86, 335.86, 335.86, 335.86, 335.86, 527.40,
    527.40, 527.40, 527.40, 527.40, 527.40, 527.40,
  ]),
  ...expandSeries('D1', 'Combustível', 'Família', [
    57.89, 154.09, 38.01, 64.24, 64.06, null,
    null, 82.81, null, null, null, null,
  ]),
  ...expandSeries('D1', 'Seguro Recheio casa', 'Família', [
    13.00, 13.00, 13.00, 13.00, 13.78, 13.78,
    13.78, 13.78, 13.78, 13.78, 13.78, 13.78,
  ]),
  ...expandSeries('D1', 'Impostos do automóvel', 'Família', [
    null, null, null, null, null, null, null, null, null, 36.64, null, null,
  ]),
  ...expandSeries('D1', 'Manutenção Automóvel', 'Família', [
    null, 320.00, null, null, null, null, null, null, null, null, null, null,
  ]),
  ...expandSeries('D1', 'Comissões bancárias', 'Família', [
    12.86, 12.86, 19.10, 19.10, 19.10, 19.10,
    19.10, 19.10, 19.10, 19.10, 19.10, 19.10,
  ]),
  ...expandSeries('D1', 'Seguro de saúde/seguro de vida', 'Família', [
    118.00, 118.00, 118.00, 118.00, 133.62, 133.62,
    133.62, 133.62, 133.62, 133.62, 133.62, 133.62,
  ]),
  ...expandSeries('D1', 'Seguro Auto', 'Família', [
    null, null, null, null, 150.09, 209.94, null, null, null, null, null, null,
  ]),
  ...expandSeries('D1', 'Saúde (consultas/lentes)', 'Família', [
    86.50, 93.50, null, 131.00, 63.47, 159.30,
    81.00, 224.00, 117.00, 45.00, null, null,
  ]),
  ...expandSeries('D1', 'Veterinário', 'Família', [
    null, null, null, null, null, null,
    79.00, 38.20, null, 107.87, null, null,
  ]),
  ...expandSeries('D1', 'Despesas com alimentação de animal doméstico', 'Família', [
    16.48, null, 40.24, 19.99, null, null,
    null, null, null, null, 19.99, null,
  ]),
  ...expandSeries('D1', 'Farmácia', 'Família', [
    36.89, 14.72, 24.00, null, 3.47, 2.74,
    29.39, 70.87, 26.50, 79.96, null, null,
  ]),
  ...expandSeries('D1', 'Barbeiro/ cabeleireiro', 'Pedro', Array(12).fill(20.00)),
  ...expandSeries('D1', 'Outras despesas/férias/Sofá', 'Família', [
    null, null, 30.00, null, null, null, null, null, null, null, null, null,
  ]),
  ...expandSeries('D1', 'ALICE (Consultas, farmácia)', 'Alice', [
    null, null, null, null, null, null,
    null, null, null, 90.00, 116.01, 15.49,
  ]),
  ...expandSeries('D1', 'ALICE (fraldas, roupa)', 'Alice', [
    null, null, null, null, null, 122.74,
    null, 21.99, 32.11, 63.17, null, null,
  ]),

  // --- DESPESAS NÃO ESSENCIAIS (D2) ---
  ...expandSeries('D2', 'Nutrição/gym/meditação', 'Família', [
    60.00, null, null, null, 60.00, null, null, null, null, null, null, null,
  ]),
  ...expandSeries('D2', 'Vestuário e Calçado', 'Família', [
    null, null, null, null, null, 142.08,
    27.47, 20.11, null, 29.99, null, null,
  ]),
  ...expandSeries('D2', 'Compras online', 'Família', [
    134.19, null, 899.99, 15.99, 835.52, 149.02,
    13.98, null, null, null, 29.67, null,
  ]),
  ...expandSeries('D2', 'Restaurantes e Hoteis', 'Família', [
    null, null, null, 68.80, null, null,
    null, 66.00, null, null, 51.40, null,
  ]),
  ...expandSeries('D2', 'Subscrições', 'Família', [
    35.99, 35.99, 35.99, 35.99, 43.98, 35.99,
    35.99, 35.99, 35.99, 35.99, 35.99, 35.99,
  ]),
  ...expandSeries('D2', 'Via Verde', 'Família', [
    52.75, null, null, null, 55.12, 30.12,
    null, null, 49.45, 7.65, null, null,
  ]),
  ...expandSeries('D2', 'Socio Vitória', 'Pedro', [
    100.98, 23.00, 73.00, 23.00, 23.00, 23.00,
    23.00, 23.00, 43.00, 23.00, 23.00, 23.00,
  ]),
  ...expandSeries('D2', 'Dentista', 'Família', [
    null, 30.00, 30.00, null, null, null, null, null, null, null, null, null,
  ]),
  ...expandSeries('D2', 'Tabaco', 'Pedro', Array(12).fill(100.00)),

  // --- RESERVAS E INVESTIMENTOS (RESERVA) ---
  ...expandSeries('RESERVA', 'Fundo de Emergência (Curto Prazo)', 'Família', [
    2649.04, null, null, null, null, null, null, null, null, null, null, null,
  ], 'Saldo inicial do Fundo de Emergência registado no orçamento de 2026'),
  ...expandSeries('RESERVA', 'Investimento Médio/Longo Prazo (Aporte Mensal)', 'Família', [
    3400.00, 25.00, 25.00, 25.00, 25.00, 25.00,
    25.00, 25.00, 25.00, 25.00, 25.00, 25.00,
  ], 'Acumulado €3.400 em Janeiro + €25/mês até €3.675 em Dezembro'),
];

export const PDF_2026_RECURRING_SEED: SeedRecurringRow[] = [
  {
    group: 'R',
    active: true,
    payload: {
      category: 'Salário',
      expectedAmount: 1481.18,
      dayOfMonth: 28,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Pedro',
      notes: 'Vencimento mensal atualizado desde Julho 2026',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'Prestação/Renda Imóvel',
      expectedAmount: 546.83,
      monthlyCap: 550.0,
      dayOfMonth: 2,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
      notes: 'Habitação principal',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'Crédito automóvel',
      expectedAmount: 527.40,
      monthlyCap: 530.0,
      dayOfMonth: 5,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'Supermercado',
      expectedAmount: 380.00,
      monthlyCap: 420.00,
      dayOfMonth: 15,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
      notes: 'Teto mensal otimizado (média anual €402,87)',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'Seguro de saúde/seguro de vida',
      expectedAmount: 133.62,
      monthlyCap: 135.0,
      dayOfMonth: 10,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'Vodafone',
      expectedAmount: 73.90,
      monthlyCap: 78.0,
      dayOfMonth: 12,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'Seguro Multiriscos',
      expectedAmount: 39.29,
      monthlyCap: 40.0,
      dayOfMonth: 3,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'Seguro de Vida Habitação',
      expectedAmount: 32.49,
      monthlyCap: 35.0,
      dayOfMonth: 3,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'Comissões bancárias',
      expectedAmount: 19.10,
      monthlyCap: 20.0,
      dayOfMonth: 1,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'Seguro Recheio casa',
      expectedAmount: 13.78,
      monthlyCap: 15.0,
      dayOfMonth: 4,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'Pagamentos por conta Pedro',
      expectedAmount: 79.00,
      monthlyCap: 85.0,
      dayOfMonth: 20,
      frequency: 'quarterly',
      activeMonths: [3, 6, 9, 12],
      member: 'Pedro',
      notes: 'Trimestral (Março, Junho, Setembro, Dezembro)',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'IMI',
      expectedAmount: 196.65,
      monthlyCap: 200.0,
      dayOfMonth: 25,
      frequency: 'biannual',
      activeMonths: [5, 11],
      member: 'Família',
      notes: 'Duas prestações anuais (Maio e Novembro)',
    },
  },
  {
    group: 'D1',
    active: true,
    payload: {
      category: 'ALICE (fraldas, roupa)',
      expectedAmount: 65.00,
      monthlyCap: 90.0,
      dayOfMonth: 10,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Alice',
    },
  },
  {
    group: 'D2',
    active: true,
    payload: {
      category: 'Subscrições',
      expectedAmount: 35.99,
      monthlyCap: 40.0,
      dayOfMonth: 8,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
    },
  },
  {
    group: 'D2',
    active: true,
    payload: {
      category: 'Socio Vitória',
      expectedAmount: 23.00,
      monthlyCap: 30.0,
      dayOfMonth: 6,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Pedro',
    },
  },
  {
    group: 'D2',
    active: true,
    payload: {
      category: 'Tabaco',
      expectedAmount: 100.00,
      monthlyCap: 80.0,
      dayOfMonth: 1,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Pedro',
      notes: 'Meta de redução gradual (-€20/mês = €240/ano poupados)',
    },
  },
  {
    group: 'D2',
    active: true,
    payload: {
      category: 'Compras online',
      expectedAmount: 80.00,
      monthlyCap: 120.0,
      dayOfMonth: 15,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
      notes: 'Limite mensal para evitar picos acima de €800',
    },
  },
  {
    group: 'RESERVA',
    active: true,
    payload: {
      category: 'Investimento Médio/Longo Prazo (Aporte Mensal)',
      expectedAmount: 25.00,
      dayOfMonth: 5,
      frequency: 'monthly',
      activeMonths: MONTHS_ALL,
      member: 'Família',
    },
  },
];

export const INITIAL_SHOPPING_SEED: Array<{ checked: boolean; payload: ShoppingItemPayload }> = [
  {
    checked: false,
    payload: {
      title: 'Fraldas tamanho 4 + toalhitas',
      listName: 'Alice & Farmácia',
      budgetCategory: 'ALICE (fraldas, roupa)',
      quantity: '2 packs',
      estimatedPrice: 28.50,
      assignee: 'Ambos',
      notes: 'Preferência marca habitual para pele sensível',
    },
  },
  {
    checked: false,
    payload: {
      title: 'Leite, fruta da época, iogurtes e carne',
      listName: 'Supermercado',
      budgetCategory: 'Supermercado',
      quantity: 'Compra semanal',
      estimatedPrice: 85.00,
      assignee: 'Cônjuge',
    },
  },
  {
    checked: false,
    payload: {
      title: 'Ração animal doméstico (saco 4kg)',
      listName: 'Casa & Animal',
      budgetCategory: 'Despesas com alimentação de animal doméstico',
      quantity: '1 unid.',
      estimatedPrice: 19.99,
      assignee: 'Pedro',
    },
  },
  {
    checked: true,
    payload: {
      title: 'Vitamina D + soro fisiológico Alice',
      listName: 'Alice & Farmácia',
      budgetCategory: 'ALICE (Consultas, farmácia)',
      quantity: '2 caixas',
      estimatedPrice: 15.49,
      assignee: 'Cônjuge',
    },
  },
];

export const INITIAL_CALENDAR_SEED: Array<{ dateKey: string; payload: CalendarEventPayload }> = [
  {
    dateKey: '2026-12-05',
    payload: {
      title: 'Débito Crédito Automóvel & Aporte Investimento',
      time: '09:00',
      member: 'Família',
      kind: 'financeiro',
      notes: '€527,40 crédito + €25,00 carteira médio/longo prazo',
      reminderMinutes: 1440,
    },
  },
  {
    dateKey: '2026-12-10',
    payload: {
      title: 'Consulta Pediatria — Alice',
      time: '15:30',
      member: 'Alice',
      kind: 'saude',
      location: 'Clínica Pediátrica Central',
      notes: 'Levar boletim de vacinas e últimas receitas',
      reminderMinutes: 120,
    },
  },
  {
    dateKey: '2026-12-14',
    payload: {
      title: 'Revisão Mensal do Orçamento & Salário Cônjuge',
      time: '20:30',
      member: 'Cônjuge',
      kind: 'financeiro',
      notes: 'Validar lançamentos de Dezembro e fechar metas 2027',
      reminderMinutes: 60,
    },
  },
  {
    dateKey: '2026-12-20',
    payload: {
      title: 'Pagamento por conta Pedro (€79,00)',
      time: '10:00',
      member: 'Pedro',
      kind: 'financeiro',
      notes: '4.ª prestação trimestral de 2026',
      reminderMinutes: 1440,
    },
  },
];

export const ALL_BUDGET_CATEGORIES: Record<LedgerGroup, string[]> = {
  R: [
    'Salário',
    'Salário Cônjuge',
    'Transferências (aplicação, resgate para conta corretora, etc.)',
    'Ganhos com investimentos (Juros, Dividendos, Rendas, etc)',
    'Outros Rendimentos',
  ],
  D1: [
    'Prestação/Renda Imóvel',
    'Gás',
    'Seguro de Vida Habitação',
    'Seguro Multiriscos',
    'Água',
    'Eletricidade',
    'Segurança Social Pedro',
    'Vodafone',
    'Pagamentos por conta Pedro',
    'Supermercado',
    'IMI',
    'Seguro Pedro',
    'Transferências (de poupança para outras contas)',
    'Crédito automóvel',
    'Combustível',
    'Seguro Recheio casa',
    'Impostos do automóvel',
    'Manutenção Automóvel',
    'Comissões bancárias',
    'Seguro de saúde/seguro de vida',
    'Seguro Auto',
    'Educação',
    'Saúde (consultas/lentes)',
    'Livros',
    'Veterinário',
    'Despesas com alimentação de animal doméstico',
    'Farmácia',
    'Barbeiro/ cabeleireiro',
    'Outras despesas/férias/Sofá',
    'ALICE (Consultas, farmácia)',
    'ALICE (fraldas, roupa)',
  ],
  D2: [
    'Nutrição/gym/meditação',
    'Vestuário e Calçado',
    'Compras online',
    'Restaurantes e Hoteis',
    'Subscrições',
    'Manicure e Depilação',
    'Via Verde',
    'Socio Vitória',
    'Dentista',
    'Tabaco',
    'Alarme',
  ],
  RESERVA: [
    'Fundo de Emergência (Curto Prazo)',
    'Investimento Médio/Longo Prazo (Aporte Mensal)',
  ],
};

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
