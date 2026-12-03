import { ALL_BUDGET_CATEGORIES } from '@/src/data/budget2026Seed';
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

export const NEUTRAL_CATEGORIES: Record<LedgerGroup, string[]> = {
  R: [
    'Salário 1',
    'Salário 2',
    'Rendimentos de Investimentos',
    'Outros Rendimentos',
  ],
  D1: [
    'Habitação / Renda',
    'Energia & Água',
    'Telecomunicações',
    'Supermercado',
    'Transportes & Combustível',
    'Seguros',
    'Saúde & Farmácia',
    'Educação / Filhos',
    'Animais Domésticos',
    'Outras Essenciais',
  ],
  D2: [
    'Restaurantes & Lazer',
    'Vestuário & Calçado',
    'Compras Online',
    'Subscrições',
    'Desporto & Bem-estar',
    'Outras Não Essenciais',
  ],
  RESERVA: [
    'Fundo de Emergência',
    'Poupança / Investimento Longo Prazo',
  ],
};

export const NEUTRAL_SHOPPING_LISTS: string[] = [
  'Supermercado',
  'Farmácia & Cuidados',
  'Casa',
  'Outros',
];

export const LEGACY_2026_SHOPPING_LISTS: string[] = [
  'Supermercado',
  'Alice & Farmácia',
  'Casa & Animal',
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
}): FamilySettingsPayload {
  if (options?.seed2026Pdf) {
    return {
      members: [
        { id: 'mem_1', name: 'Pedro', colorKey: 'navy' },
        { id: 'mem_2', name: 'Cônjuge', colorKey: 'amber' },
        { id: 'mem_3', name: 'Alice', colorKey: 'rose' },
        { id: 'mem_4', name: 'Família', colorKey: 'mint' },
      ],
      categories: {
        R: [...ALL_BUDGET_CATEGORIES.R],
        D1: [...ALL_BUDGET_CATEGORIES.D1],
        D2: [...ALL_BUDGET_CATEGORIES.D2],
        RESERVA: [...ALL_BUDGET_CATEGORIES.RESERVA],
      },
      shoppingLists: [...LEGACY_2026_SHOPPING_LISTS],
      texts: { ...DEFAULT_TEXTS },
    };
  }

  const initialNames =
    options?.customMemberNames && options.customMemberNames.length > 0
      ? options.customMemberNames
      : [options?.primaryMemberName?.trim() || 'Titular 1', 'Parceiro(a)', 'Família'];

  return {
    members: buildMembersFromNames(initialNames),
    categories: {
      R: [...NEUTRAL_CATEGORIES.R],
      D1: [...NEUTRAL_CATEGORIES.D1],
      D2: [...NEUTRAL_CATEGORIES.D2],
      RESERVA: [...NEUTRAL_CATEGORIES.RESERVA],
    },
    shoppingLists: [...NEUTRAL_SHOPPING_LISTS],
    texts: { ...DEFAULT_TEXTS },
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
