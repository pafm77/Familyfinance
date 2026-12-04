export type LedgerGroup = 'R' | 'D1' | 'D2' | 'RESERVA';

export type FamilyMemberRole = string;

export type MemberColorKey = 'navy' | 'amber' | 'rose' | 'mint' | 'sky' | 'violet';

export interface FamilyCustomMember {
  id: string;
  name: string;
  colorKey: MemberColorKey;
}

export interface FamilyTextsConfig {
  sidebarLabel: string;
  tagline: string;
  financesSubtitle: string;
  recurringSubtitle: string;
  shoppingSubtitle: string;
  calendarSubtitle: string;
  reportNote: string;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string;
  notes?: string;
}

export interface InitialBalancesConfig {
  emergencyFund: number;
  longTermInvestments: number;
}

export interface ProductPriceRecord {
  id: string;
  productName: string;
  normalizedKey: string;
  store: string;
  price: number;
  quantity?: string;
  source: 'manual' | 'receipt';
  recordedAtMs: number;
}

export interface PushSubscriptionRecord {
  id: string;
  deviceLabel: string;
  ownerUid: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  updatedAtMs: number;
}

export interface FamilySettingsPayload {
  members: FamilyCustomMember[];
  categories: Record<LedgerGroup, string[]>;
  shoppingLists: string[];
  texts: FamilyTextsConfig;
  categoriesVerified?: boolean;
  membersCustomized?: boolean;
  categoryBudgets?: Record<string, number>;
  initialBalances?: InitialBalancesConfig;
  savingsGoals?: SavingsGoal[];
  closedMonths?: string[];
  onboardingDismissed?: boolean;
  priceHistory?: ProductPriceRecord[];
  pushSubscriptions?: PushSubscriptionRecord[];
  demoSeedIds?: {
    ledger: string[];
    recurring: string[];
    shopping: string[];
    events: string[];
    goalId?: string;
  };
}

export interface UserVaultIndex {
  uid: string;
  familyId: string;
  displayLabel: string;
  updatedAt?: unknown;
}

export interface FamilyVault {
  id: string;
  name: string;
  ownerUid: string;
  memberUids: string[];
  e2eeSalt: string;
  e2eeVerifier: string;
  e2eeVerifierIv: string;
  emergencyFundTargetMonths: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FamilyMember {
  uid: string;
  familyOwnerUid: string;
  role: 'admin' | 'partner';
  displayLabel: string;
  inviteCode?: string;
  joinedAt?: unknown;
}

export interface LedgerEntryPayload {
  category: string;
  amount: number;
  member: FamilyMemberRole;
  notes?: string;
  recurringId?: string;
}

export interface LedgerEntry extends LedgerEntryPayload {
  id: string;
  familyId: string;
  year: number;
  month: number;
  group: LedgerGroup;
  createdBy: string;
  authorizedUids: string[];
  createdAtMs: number;
}

export type RecurrenceFrequency = 'monthly' | 'quarterly' | 'biannual' | 'annual';

export interface RecurringRulePayload {
  category: string;
  expectedAmount: number;
  monthlyCap?: number;
  dayOfMonth: number;
  frequency: RecurrenceFrequency;
  activeMonths: number[];
  member: FamilyMemberRole;
  notes?: string;
}

export interface RecurringRule extends RecurringRulePayload {
  id: string;
  familyId: string;
  group: LedgerGroup;
  active: boolean;
  createdBy: string;
  authorizedUids: string[];
}

export type ShoppingListName = string;

export interface ShoppingItemPayload {
  title: string;
  listName: ShoppingListName;
  budgetCategory: string;
  quantity: string;
  estimatedPrice: number;
  assignee: string;
  store?: string;
  notes?: string;
}

export interface ShoppingItem extends ShoppingItemPayload {
  id: string;
  familyId: string;
  checked: boolean;
  createdBy: string;
  authorizedUids: string[];
  createdAtMs: number;
}

export type CalendarEventKind = 'financeiro' | 'saude' | 'escola' | 'casa' | 'lazer';

export interface CalendarEventPayload {
  title: string;
  time: string;
  member: FamilyMemberRole;
  kind: CalendarEventKind;
  location?: string;
  notes?: string;
  reminderMinutes: number;
  recurrenceMonths?: number;
}

export interface CalendarEvent extends CalendarEventPayload {
  id: string;
  familyId: string;
  dateKey: string;
  createdBy: string;
  authorizedUids: string[];
}

export type NotificationKind = 'alerta' | 'compras' | 'calendario' | 'sistema';

export interface NotificationPayload {
  title: string;
  message: string;
  kind: NotificationKind;
  authorLabel: string;
}

export interface FamilyNotification extends NotificationPayload {
  id: string;
  familyId: string;
  createdBy: string;
  authorizedUids: string[];
  readByUids: string[];
  createdAtMs: number;
}

export interface SmartInsight {
  id: string;
  severity: 'critical' | 'warning' | 'positive';
  title: string;
  detail: string;
  impactLabel: string;
  category?: string;
}

export interface EncryptedEnvelope {
  encryptedPayload: string;
  iv: string;
}
