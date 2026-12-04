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

export type HouseholdProfileId = 'individual' | 'couple' | 'family';

export const HOUSEHOLD_PROFILES: Array<{
  id: HouseholdProfileId;
  label: string;
  description: string;
}> = [
  {
    id: 'individual',
    label: 'Individual',
    description: '1 titular · orçamento pessoal direto',
  },
  {
    id: 'couple',
    label: 'Casal',
    description: '2 titulares + despesas partilhadas',
  },
  {
    id: 'family',
    label: 'Família com Filhos',
    description: 'Agregado completo · escola e casa',
  },
];

export function buildProfileDefaultMembers(
  profile: HouseholdProfileId,
  primaryName: string
): string[] {
  const cleanPrimary = primaryName.trim() || 'Titular 1';
  if (profile === 'individual') {
    return [cleanPrimary];
  }
  if (profile === 'couple') {
    return [cleanPrimary, 'Parceiro(a)', 'Família'];
  }
  return [cleanPrimary, 'Parceiro(a)', 'Filhos', 'Família'];
}

export function buildDefaultFamilySettings(options?: {
  seed2026Pdf?: boolean;
  customMemberNames?: string[];
  primaryMemberName?: string;
  categoriesVerified?: boolean;
  profile?: HouseholdProfileId;
}): FamilySettingsPayload {
  const profile = options?.profile ?? 'couple';
  const defaultProfileNames = buildProfileDefaultMembers(
    profile,
    options?.primaryMemberName || 'Titular 1'
  );
  const initialNames =
    options?.customMemberNames && options.customMemberNames.length > 0
      ? options.customMemberNames
      : defaultProfileNames;

  const rCats =
    profile === 'individual'
      ? EXCEL_BASE_CATEGORIES.R.filter((c) => c !== 'Salário Cônjuge')
      : [...EXCEL_BASE_CATEGORIES.R];

  const d1Cats =
    profile === 'family'
      ? Array.from(new Set([...EXCEL_BASE_CATEGORIES.D1, 'Creche / Atividades Escolares']))
      : [...EXCEL_BASE_CATEGORIES.D1];

  const shoppingLists =
    profile === 'family'
      ? [...NEUTRAL_SHOPPING_LISTS, 'Escola & Material']
      : [...NEUTRAL_SHOPPING_LISTS];

  return {
    members: buildMembersFromNames(initialNames),
    categories: {
      R: rCats,
      D1: d1Cats,
      D2: [...EXCEL_BASE_CATEGORIES.D2],
      RESERVA: [...EXCEL_BASE_CATEGORIES.RESERVA],
    },
    shoppingLists,
    texts: { ...DEFAULT_TEXTS },
    categoriesVerified: options?.categoriesVerified ?? true,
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
