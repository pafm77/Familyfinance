import type {
  FamilyCustomMember,
  FamilySettingsPayload,
  FamilyTextsConfig,
  LedgerGroup,
  MemberColorKey,
} from '@/src/types/family';

export const MEMBER_COLOR_KEYS: MemberColorKey[] = [
  'navy',
  'amber',
  'rose',
  'mint',
  'sky',
  'violet',
];

export const MEMBER_COLOR_STYLES: Record<
  MemberColorKey,
  { text: string; dot: string; label: string }
> = {
  navy: {
    text: 'text-[#283E63] dark:text-[#7FA6DE]',
    dot: 'bg-[#283E63] dark:bg-[#7FA6DE]',
    label: 'Azul Marinho',
  },
  amber: {
    text: 'text-amber-700 dark:text-amber-400',
    dot: 'bg-amber-500',
    label: 'Âmbar',
  },
  rose: {
    text: 'text-rose-700 dark:text-rose-400',
    dot: 'bg-rose-500',
    label: 'Rosa',
  },
  mint: {
    text: 'text-[#158060] dark:text-[#7CE0BD]',
    dot: 'bg-[#3DBA90] dark:bg-[#7CE0BD]',
    label: 'Verde Menta',
  },
  sky: {
    text: 'text-sky-700 dark:text-sky-400',
    dot: 'bg-sky-500',
    label: 'Azul Celeste',
  },
  violet: {
    text: 'text-violet-700 dark:text-violet-400',
    dot: 'bg-violet-500',
    label: 'Violeta',
  },
};

// Base exata de categorias do Excel Orçamento Familiar (sem quaisquer valores mensais preenchidos)
export const EXCEL_BASE_CATEGORIES: Record<LedgerGroup, string[]> = {
  R: [
    'Salário',
    'Salário Cônjuge',
    'Transferências (aplicação, resgate para conta corretora, etc.)',
    'Ganhos com investimentos (Juros, Dividendos, Rendas, etc)',
    'Outros Rendimentos',
  ],
  D1: [
    'Prestação/Renda Imóvel',
    'Condomínio',
    'Seguro de Vida Habitação',
    'Seguro Multiriscos',
    'Água',
    'Eletricidade',
    'Gás + Luz + Eletricidade',
    'Internet',
    'Telemóvel',
    'Supermercado',
    'Alimentação',
    'Padaria',
    'Transferências (de poupança para outras contas)',
    'Crédito automóvel',
    'Combustível',
    'Estacionamento',
    'Impostos do automóvel',
    'Manutenção Automóvel',
    'Comissões bancárias',
    'Seguro de saúde',
    'Seguro Auto',
    'Educação',
    'Limpeza/Empregada Doméstica',
    'Livros',
    'Veterinário',
    'Despesas com alimentação de animal doméstico',
    'Farmácia',
    'Outras despesas',
  ],
  D2: [
    'Ginásio',
    'Entrega de comida (Uber, Glovo, etc)',
    'Compras online',
    'Alimentação (Gastos extras)',
    'Subscrições',
    'Assinaturas Mensais de Revistas',
    'Cinemas',
    'Cartão de Crédito',
    'Dentista',
    'Outros',
  ],
  RESERVA: [
    'Montante Investido no mês',
    'Total de Investimentos em Médio e Longo Prazo',
    'Total de Investimentos no Fundo de Emergência (Curto Prazo)',
  ],
};

// Mantido como alias para compatibilidade com código existente
export const NEUTRAL_CATEGORIES = EXCEL_BASE_CATEGORIES;

export const NEUTRAL_SHOPPING_LISTS: string[] = [
  'Supermercado',
  'Farmácia & Cuidados',
  'Casa',
  'Outros',
];

export const DEFAULT_TEXTS: FamilyTextsConfig = {
  sidebarLabel: 'Espaço Familiar',
  tagline: 'Finanças Partilhadas · Compras · Calendário',
  financesSubtitle: 'Receitas vs. despesas por mês',
  recurringSubtitle: 'Despesas fixas e tetos de gasto mensais',
  shoppingSubtitle: 'Listas de compras partilhadas em tempo real',
  calendarSubtitle: 'Compromissos e agenda sincronizada',
  reportNote: 'Cofre Encriptado E2EE (AES-256-GCM)',
};

export function buildMembersFromNames(names: string[]): FamilyCustomMember[] {
  const cleaned = names.map((n) => n.trim()).filter(Boolean);
  const unique: string[] = [];
  for (const n of cleaned) {
    if (!unique.some((u) => u.toLowerCase() === n.toLowerCase())) {
      unique.push(n);
    }
  }
  if (unique.length === 0) {
    unique.push('Titular 1', 'Parceiro(a)', 'Família');
  }
  return unique.slice(0, 8).map((name, idx) => ({
    id: `mem_${idx + 1}`,
    name,
    colorKey: MEMBER_COLOR_KEYS[idx % MEMBER_COLOR_KEYS.length],
  }));
}

export function buildDefaultFamilySettings(options?: {
  seed2026Pdf?: boolean;
  customMemberNames?: string[];
  primaryMemberName?: string;
  categoriesVerified?: boolean;
}): FamilySettingsPayload {
  const initialNames =
    options?.customMemberNames && options.customMemberNames.length > 0
      ? options.customMemberNames
      : [options?.primaryMemberName?.trim() || 'Titular 1', 'Parceiro(a)', 'Família'];

  return {
    members: buildMembersFromNames(initialNames),
    categories: {
      R: [...EXCEL_BASE_CATEGORIES.R],
      D1: [...EXCEL_BASE_CATEGORIES.D1],
      D2: [...EXCEL_BASE_CATEGORIES.D2],
      RESERVA: [...EXCEL_BASE_CATEGORIES.RESERVA],
    },
    shoppingLists: [...NEUTRAL_SHOPPING_LISTS],
    texts: { ...DEFAULT_TEXTS },
    categoriesVerified: options?.categoriesVerified ?? false,
    categoryBudgets: {},
    initialBalances: {
      emergencyFund: 0,
      longTermInvestments: 0,
    },
    savingsGoals: [],
    closedMonths: [],
  };
}

export function getMemberStyle(
  members: FamilyCustomMember[],
  memberName: string
): { text: string; dot: string } {
  const found = members.find(
    (m) => m.name.toLowerCase() === memberName.trim().toLowerCase()
  );
  if (found) {
    return MEMBER_COLOR_STYLES[found.colorKey] ?? MEMBER_COLOR_STYLES.navy;
  }
  return {
    text: 'text-slate-700 dark:text-slate-300',
    dot: 'bg-slate-400',
  };
}
