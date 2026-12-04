import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import {
  clearTrustedDeviceKey,
  createKeyVerifier,
  decryptJson,
  deriveVaultKey,
  encryptJson,
  generateSaltBase64,
  generateSecureId,
  loadTrustedDeviceKey,
  storeTrustedDeviceKey,
  verifyVaultKey,
} from '@/src/lib/crypto';
import {
  INITIAL_CALENDAR_SEED,
  INITIAL_SHOPPING_SEED,
  PDF_2026_LEDGER_SEED,
  PDF_2026_RECURRING_SEED,
} from '@/src/data/budget2026Seed';
import { buildDefaultFamilySettings, MEMBER_COLOR_KEYS } from '@/src/data/familyDefaults';
import { mergePriceRecords } from '@/src/lib/supermarkets';
import type { FamilyBackupPayload } from '@/src/lib/backup';
import type {
  CalendarEvent,
  CalendarEventPayload,
  FamilyCustomMember,
  FamilyMember,
  FamilyNotification,
  FamilySettingsPayload,
  FamilyVault,
  LedgerEntry,
  LedgerEntryPayload,
  LedgerGroup,
  NotificationKind,
  NotificationPayload,
  PushSubscriptionRecord,
  RecurringRule,
  RecurringRulePayload,
  ShoppingItem,
  ShoppingItemPayload,
  UserVaultIndex,
} from '@/src/types/family';

interface CreateVaultInput {
  familyName: string;
  displayLabel: string;
  passphrase: string;
  seed2026Pdf: boolean;
  rememberDevice: boolean;
  customSettings?: FamilySettingsPayload;
}

interface JoinVaultInput {
  inviteCode: string;
  displayLabel: string;
  passphrase: string;
  rememberDevice: boolean;
}

export interface BatchLedgerImportItem {
  year: number;
  month: number;
  group: LedgerGroup;
  payload: LedgerEntryPayload;
}

interface FamilyVaultContextValue {
  user: User | null;
  authReady: boolean;
  vaultLoading: boolean;
  userIndex: UserVaultIndex | null;
  vault: FamilyVault | null;
  members: FamilyMember[];
  vaultKey: CryptoKey | null;
  isUnlocked: boolean;
  isGuestDemo: boolean;
  enterGuestDemo: (year?: number, month?: number) => void;
  exitGuestDemo: () => void;
  ledgerEntries: LedgerEntry[];
  recurringRules: RecurringRule[];
  shoppingItems: ShoppingItem[];
  calendarEvents: CalendarEvent[];
  notifications: FamilyNotification[];
  familySettings: FamilySettingsPayload;
  unreadNotificationsCount: number;
  liveToast: FamilyNotification | null;
  dismissLiveToast: () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPasswordWithEmail: (email: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  signOutUser: () => Promise<void>;
  createFamilyVault: (input: CreateVaultInput) => Promise<void>;
  joinFamilyWithInvite: (input: JoinVaultInput) => Promise<void>;
  unlockVault: (passphrase: string, rememberDevice: boolean) => Promise<boolean>;
  lockVault: () => Promise<void>;
  createInviteCode: () => Promise<string>;
  updateEmergencyTargetMonths: (months: number) => Promise<void>;
  updateFamilyName: (name: string) => Promise<void>;
  saveFamilySettings: (next: FamilySettingsPayload) => Promise<void>;
  addLedgerEntry: (year: number, month: number, group: LedgerGroup, payload: LedgerEntryPayload) => Promise<void>;
  updateLedgerEntry: (entry: LedgerEntry, year: number, month: number, group: LedgerGroup, payload: LedgerEntryPayload) => Promise<void>;
  deleteLedgerEntry: (entryId: string) => Promise<void>;
  addRecurringRule: (group: LedgerGroup, payload: RecurringRulePayload, active?: boolean) => Promise<void>;
  toggleRecurringRule: (rule: RecurringRule) => Promise<void>;
  deleteRecurringRule: (ruleId: string) => Promise<void>;
  applyRecurringToMonth: (year: number, month: number) => Promise<number>;
  addShoppingItem: (payload: ShoppingItemPayload) => Promise<void>;
  updateShoppingItem: (itemId: string, payload: ShoppingItemPayload) => Promise<void>;
  toggleShoppingItem: (item: ShoppingItem) => Promise<void>;
  deleteShoppingItem: (itemId: string) => Promise<void>;
  checkoutShoppingToBudget: (month: number, year: number) => Promise<number>;
  recordProductPrices: (
    entries: Array<{
      productName: string;
      store: string;
      price: number;
      quantity?: string;
      source: 'manual' | 'receipt';
    }>
  ) => Promise<void>;
  addCalendarEvent: (dateKey: string, payload: CalendarEventPayload) => Promise<void>;
  updateCalendarEvent: (eventId: string, dateKey: string, payload: CalendarEventPayload) => Promise<void>;
  deleteCalendarEvent: (eventId: string) => Promise<void>;
  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  pushFamilyNotification: (title: string, message: string, kind: NotificationKind) => Promise<void>;
  syncPartnerPermissions: () => Promise<number>;
  clearAllMonthlyEntries: () => Promise<number>;
  copyPreviousMonthEntries: (targetYear: number, targetMonth: number) => Promise<number>;
  importLedgerEntriesBatch: (
    items: BatchLedgerImportItem[],
    options?: { replaceYear?: number }
  ) => Promise<number>;
  seedSampleFamilyData: (year: number, month: number) => Promise<void>;
  clearSampleFamilyData: () => Promise<void>;
  savePushSubscription: (
    sub: Omit<PushSubscriptionRecord, 'id' | 'ownerUid' | 'updatedAtMs'>
  ) => Promise<void>;
  removePushSubscription: (endpoint: string) => Promise<void>;
  restoreFamilyBackup: (backup: FamilyBackupPayload) => Promise<{
    ledgerCount: number;
    recurringCount: number;
    shoppingCount: number;
    eventCount: number;
  }>;
}

const FamilyVaultContext = createContext<FamilyVaultContextValue | null>(null);

function tsToMillis(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export const FamilyVaultProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [userIndex, setUserIndex] = useState<UserVaultIndex | null>(null);
  const [vault, setVault] = useState<FamilyVault | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [isGuestDemo, setIsGuestDemo] = useState(false);

  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [notifications, setNotifications] = useState<FamilyNotification[]>([]);
  const [remoteSettings, setRemoteSettings] = useState<FamilySettingsPayload | null>(null);
  const [liveToast, setLiveToast] = useState<FamilyNotification | null>(null);

  const seenNotificationIds = useRef<Set<string>>(new Set());
  const initialNotifLoadDone = useRef(false);
  const lastSyncedMemberCount = useRef<number>(0);
  const vaultKeyRef = useRef<CryptoKey | null>(null);
  const remoteSettingsRef = useRef<FamilySettingsPayload | null>(null);

  useEffect(() => {
    vaultKeyRef.current = vaultKey;
  }, [vaultKey]);

  useEffect(() => {
    remoteSettingsRef.current = remoteSettings;
  }, [remoteSettings]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setIsGuestDemo(false);
      } else {
        setUserIndex(null);
        setVault(null);
        setMembers([]);
        setVaultKey(null);
        setLedgerEntries([]);
        setRecurringRules([]);
        setShoppingItems([]);
        setCalendarEvents([]);
        setNotifications([]);
        setRemoteSettings(null);
        seenNotificationIds.current.clear();
        initialNotifLoadDone.current = false;
      }
    });
    return unsub;
  }, []);

  // Listen to user's own vault pointer
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    setVaultLoading(true);
    const uid = user.uid;
    const userRef = doc(db, 'users', uid);
    const unsub = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          setUserIndex(snap.data() as UserVaultIndex);
        } else {
          setUserIndex(null);
          setVault(null);
          setVaultLoading(false);
        }
      },
      (err) => {
        setVaultLoading(false);
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );
    return unsub;
  }, [authReady, user?.uid]);

  // Listen to FamilyVault root doc & attempt trusted-device unlock
  useEffect(() => {
    if (!user?.uid || !userIndex?.familyId) return;
    const famId = userIndex.familyId;
    const famRef = doc(db, 'families', famId);

    const unsub = onSnapshot(
      famRef,
      async (snap) => {
        if (!snap.exists()) {
          setVault(null);
          setVaultLoading(false);
          return;
        }
        const famData = snap.data() as FamilyVault;
        setVault(famData);
        setVaultLoading(false);

        if (!vaultKeyRef.current) {
          const cachedKey = await loadTrustedDeviceKey(famId);
          if (cachedKey) {
            const valid = await verifyVaultKey(cachedKey, famData.e2eeVerifier, famData.e2eeVerifierIv);
            if (valid) {
              setVaultKey(cachedKey);
            } else {
              await clearTrustedDeviceKey(famId);
            }
          }
        }
      },
      (err) => {
        setVaultLoading(false);
        handleFirestoreError(err, OperationType.GET, `families/${famId}`);
      }
    );

    return unsub;
  }, [user?.uid, userIndex?.familyId]);

  // Listen to members subcollection
  useEffect(() => {
    if (!user || !vault?.id) return;
    const membersRef = collection(db, 'families', vault.id, 'members');
    const q = vault.ownerUid === user.uid
      ? query(membersRef, where('familyOwnerUid', '==', user.uid))
      : query(membersRef, where('uid', '==', user.uid));

    const unsub = onSnapshot(
      q,
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as FamilyMember));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `families/${vault.id}/members`)
    );
    return unsub;
  }, [user, vault?.id, vault?.ownerUid]);

  // Auto-sync authorizedUids when a new partner joins (run by owner)
  const syncAuthorizedUidsInternal = useCallback(
    async (famId: string, memberUids: string[]) => {
      if (!user) return 0;
      const collectionsToSync = ['ledger', 'recurring', 'shopping', 'events', 'notifications', 'settings'] as const;
      let updatedCount = 0;

      for (const colName of collectionsToSync) {
        const colRef = collection(db, 'families', famId, colName);
        const q = query(colRef, where('authorizedUids', 'array-contains', user.uid));
        const snap = await new Promise<import('firebase/firestore').QuerySnapshot>((resolve, reject) => {
          const u = onSnapshot(
            q,
            (s) => {
              u();
              resolve(s);
            },
            (e) => {
              u();
              reject(e);
            }
          );
        });

        const docsToUpdate = snap.docs.filter((d) => {
          const authUids = (d.data().authorizedUids as string[]) || [];
          return memberUids.some((uid) => !authUids.includes(uid));
        });

        for (let i = 0; i < docsToUpdate.length; i += 250) {
          const batch = writeBatch(db);
          const chunk = docsToUpdate.slice(i, i + 250);
          for (const d of chunk) {
            batch.update(d.ref, {
              authorizedUids: memberUids.slice(0, 5),
              updatedAt: serverTimestamp(),
            });
            updatedCount++;
          }
          await batch.commit();
        }
      }
      return updatedCount;
    },
    [user]
  );

  useEffect(() => {
    if (!user || !vault || vault.ownerUid !== user.uid) return;
    if (vault.memberUids.length > 1 && lastSyncedMemberCount.current !== vault.memberUids.length) {
      lastSyncedMemberCount.current = vault.memberUids.length;
      syncAuthorizedUidsInternal(vault.id, vault.memberUids).catch((err) =>
        console.error('Partner sync error:', err)
      );
    }
  }, [user, vault, syncAuthorizedUidsInternal]);

  // Real-time encrypted subscriptions once unlocked
  useEffect(() => {
    if (!user || !vault?.id || !vaultKey) return;
    const famId = vault.id;

    // 1. Ledger
    const ledgerQ = query(
      collection(db, 'families', famId, 'ledger'),
      where('authorizedUids', 'array-contains', user.uid)
    );
    const unsubLedger = onSnapshot(
      ledgerQ,
      async (snap) => {
        const decoded: LedgerEntry[] = [];
        for (const d of snap.docs) {
          const raw = d.data();
          try {
            const payload = await decryptJson<LedgerEntryPayload>(vaultKey, raw.encryptedPayload, raw.iv);
            decoded.push({
              id: raw.id,
              familyId: raw.familyId,
              year: raw.year,
              month: raw.month,
              group: raw.group,
              createdBy: raw.createdBy,
              authorizedUids: raw.authorizedUids,
              createdAtMs: tsToMillis(raw.createdAt),
              ...payload,
            });
          } catch {
            // Skip unreadable entry if key mismatch
          }
        }
        setLedgerEntries(decoded);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `families/${famId}/ledger`)
    );

    // 2. Recurring
    const recurringQ = query(
      collection(db, 'families', famId, 'recurring'),
      where('authorizedUids', 'array-contains', user.uid)
    );
    const unsubRecurring = onSnapshot(
      recurringQ,
      async (snap) => {
        const decoded: RecurringRule[] = [];
        for (const d of snap.docs) {
          const raw = d.data();
          try {
            const payload = await decryptJson<RecurringRulePayload>(vaultKey, raw.encryptedPayload, raw.iv);
            decoded.push({
              id: raw.id,
              familyId: raw.familyId,
              group: raw.group,
              active: raw.active,
              createdBy: raw.createdBy,
              authorizedUids: raw.authorizedUids,
              ...payload,
            });
          } catch {
            // Skip
          }
        }
        setRecurringRules(decoded);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `families/${famId}/recurring`)
    );

    // 3. Shopping
    const shoppingQ = query(
      collection(db, 'families', famId, 'shopping'),
      where('authorizedUids', 'array-contains', user.uid)
    );
    const unsubShopping = onSnapshot(
      shoppingQ,
      async (snap) => {
        const decoded: ShoppingItem[] = [];
        for (const d of snap.docs) {
          const raw = d.data();
          try {
            const payload = await decryptJson<ShoppingItemPayload>(vaultKey, raw.encryptedPayload, raw.iv);
            decoded.push({
              id: raw.id,
              familyId: raw.familyId,
              checked: raw.checked,
              createdBy: raw.createdBy,
              authorizedUids: raw.authorizedUids,
              createdAtMs: tsToMillis(raw.createdAt),
              ...payload,
            });
          } catch {
            // Skip
          }
        }
        decoded.sort((a, b) => Number(a.checked) - Number(b.checked) || b.createdAtMs - a.createdAtMs);
        setShoppingItems(decoded);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `families/${famId}/shopping`)
    );

    // 4. Calendar Events
    const eventsQ = query(
      collection(db, 'families', famId, 'events'),
      where('authorizedUids', 'array-contains', user.uid)
    );
    const unsubEvents = onSnapshot(
      eventsQ,
      async (snap) => {
        const decoded: CalendarEvent[] = [];
        for (const d of snap.docs) {
          const raw = d.data();
          try {
            const payload = await decryptJson<CalendarEventPayload>(vaultKey, raw.encryptedPayload, raw.iv);
            decoded.push({
              id: raw.id,
              familyId: raw.familyId,
              dateKey: raw.dateKey,
              createdBy: raw.createdBy,
              authorizedUids: raw.authorizedUids,
              ...payload,
            });
          } catch {
            // Skip
          }
        }
        decoded.sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.time.localeCompare(b.time));
        setCalendarEvents(decoded);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `families/${famId}/events`)
    );

    // 5. Real-time Notifications
    const notifQ = query(
      collection(db, 'families', famId, 'notifications'),
      where('authorizedUids', 'array-contains', user.uid)
    );
    const unsubNotifs = onSnapshot(
      notifQ,
      async (snap) => {
        const decoded: FamilyNotification[] = [];
        for (const d of snap.docs) {
          const raw = d.data();
          try {
            const payload = await decryptJson<NotificationPayload>(vaultKey, raw.encryptedPayload, raw.iv);
            decoded.push({
              id: raw.id,
              familyId: raw.familyId,
              createdBy: raw.createdBy,
              authorizedUids: raw.authorizedUids,
              readByUids: raw.readByUids ?? [],
              createdAtMs: tsToMillis(raw.createdAt),
              ...payload,
            });
          } catch {
            // Skip
          }
        }
        decoded.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setNotifications(decoded);

        if (!initialNotifLoadDone.current) {
          decoded.forEach((n) => seenNotificationIds.current.add(n.id));
          initialNotifLoadDone.current = true;
        } else {
          for (const n of decoded) {
            if (!seenNotificationIds.current.has(n.id)) {
              seenNotificationIds.current.add(n.id);
              if (!n.readByUids.includes(user.uid)) {
                setLiveToast(n);
                if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                  new Notification(`Family Finance · ${n.title}`, { body: n.message, icon: '/pwa-192x192.png' });
                }
              }
            }
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `families/${famId}/notifications`)
    );

    // 6. Encrypted Family Settings (custom names, categories, lists, texts)
    const settingsQ = query(
      collection(db, 'families', famId, 'settings'),
      where('authorizedUids', 'array-contains', user.uid)
    );
    const unsubSettings = onSnapshot(
      settingsQ,
      async (snap) => {
        const prefDoc = snap.docs.find((d) => d.id === 'preferences') ?? snap.docs[0];
        if (!prefDoc) {
          setRemoteSettings(null);
          return;
        }
        const raw = prefDoc.data();
        try {
          const payload = await decryptJson<FamilySettingsPayload>(vaultKey, raw.encryptedPayload, raw.iv);
          setRemoteSettings(payload);
        } catch {
          // Skip unreadable settings if key mismatch
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `families/${famId}/settings`)
    );

    return () => {
      unsubLedger();
      unsubRecurring();
      unsubShopping();
      unsubEvents();
      unsubNotifs();
      unsubSettings();
    };
  }, [user, vault?.id, vaultKey]);

  const formatAuthError = (err: unknown): Error => {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return new Error('E-mail ou palavra-passe incorretos.');
      case 'auth/invalid-email':
        return new Error('Endereço de e-mail inválido.');
      case 'auth/email-already-in-use':
        return new Error('Este endereço de e-mail já se encontra registado.');
      case 'auth/weak-password':
        return new Error('A palavra-passe é demasiado fraca. Utilize pelo menos 8 caracteres.');
      case 'auth/too-many-requests':
        return new Error('Demasiadas tentativas seguidas. Aguarde alguns minutos antes de tentar novamente.');
      case 'auth/operation-not-allowed':
        return new Error(
          'O método E-mail/Palavra-passe ainda não está ativado na Consola Firebase deste projeto.'
        );
      default:
        return new Error('Não foi possível concluir a autenticação. Verifique os dados e tente novamente.');
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      throw formatAuthError(err);
    }
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanName = name.trim().slice(0, 80);
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName });
        setUser(auth.currentUser ?? cred.user);
      }
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Optional verification email: failure does not block vault onboarding
      }
    } catch (err) {
      throw formatAuthError(err);
    }
  };

  const sendVerificationEmail = async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('Utilizador não autenticado.');
    try {
      await sendEmailVerification(current);
    } catch (err) {
      throw formatAuthError(err);
    }
  };

  const resetPasswordWithEmail = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'auth/user-not-found') {
        // Avoid user enumeration
        return;
      }
      throw formatAuthError(err);
    }
  };

  const signOutUser = async () => {
    if (isGuestDemo) {
      exitGuestDemo();
      return;
    }
    if (vault?.id) {
      await clearTrustedDeviceKey(vault.id);
    }
    setVaultKey(null);
    await signOut(auth);
  };

  const enterGuestDemo = (year?: number, month?: number) => {
    const now = new Date();
    const targetYear = year ?? now.getFullYear();
    const targetMonth = month ?? now.getMonth() + 1;
    const prevMonth = targetMonth === 1 ? 12 : targetMonth - 1;
    const prevYear = targetMonth === 1 ? targetYear - 1 : targetYear;
    const pad2 = (n: number) => String(n).padStart(2, '0');
    const demoId = 'demo_local';

    const demoSettings = buildDefaultFamilySettings({
      profile: 'couple',
      customMemberNames: ['Ana', 'João', 'Família'],
      primaryMemberName: 'Ana',
      categoriesVerified: true,
    });
    demoSettings.onboardingDismissed = true;
    demoSettings.savingsGoals = [
      {
        id: 'goal_demo_guest',
        title: 'Férias de Verão',
        targetAmount: 1800,
        currentAmount: 720,
        notes: 'Poupança mensal em família',
      },
    ];
    demoSettings.categoryBudgets = {
      Supermercado: 420,
      Eletricidade: 95,
      Combustível: 140,
      Ginásio: 50,
    };

    const nowMs = Date.now();
    demoSettings.priceHistory = [
      { id: 'prc_d1', productName: 'Leite meio-gordo (6x)', normalizedKey: 'leite meio gordo 6x', store: 'Lidl', price: 4.98, quantity: '1 pack', source: 'receipt', recordedAtMs: nowMs - 86400000 * 3 },
      { id: 'prc_d2', productName: 'Leite meio-gordo (6x)', normalizedKey: 'leite meio gordo 6x', store: 'Continente', price: 5.4, quantity: '1 pack', source: 'manual', recordedAtMs: nowMs - 86400000 * 6 },
      { id: 'prc_d3', productName: 'Café em grão', normalizedKey: 'cafe grao', store: 'Pingo Doce', price: 8.95, quantity: '500g', source: 'receipt', recordedAtMs: nowMs - 86400000 * 2 },
      { id: 'prc_d4', productName: 'Detergente roupa', normalizedKey: 'detergente roupa', store: 'Aldi', price: 9.99, quantity: '1 unid.', source: 'receipt', recordedAtMs: nowMs - 86400000 * 4 },
    ];
    const demoEntries: LedgerEntry[] = [
      { id: 'demo_l1', familyId: demoId, year: targetYear, month: targetMonth, group: 'R', category: 'Salário', amount: 1750, member: 'Ana', notes: 'Vencimento mensal', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l2', familyId: demoId, year: targetYear, month: targetMonth, group: 'R', category: 'Salário Cônjuge', amount: 1520, member: 'João', notes: 'Vencimento mensal', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l3', familyId: demoId, year: targetYear, month: targetMonth, group: 'D1', category: 'Prestação/Renda Imóvel', amount: 740, member: 'Família', notes: 'Habitação', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l4', familyId: demoId, year: targetYear, month: targetMonth, group: 'D1', category: 'Supermercado', amount: 365, member: 'Família', notes: 'Compras semanais', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l5', familyId: demoId, year: targetYear, month: targetMonth, group: 'D1', category: 'Eletricidade', amount: 82.4, member: 'Família', notes: 'Fatura mensal', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l6', familyId: demoId, year: targetYear, month: targetMonth, group: 'D1', category: 'Combustível', amount: 118, member: 'João', notes: 'Deslocações', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l7', familyId: demoId, year: targetYear, month: targetMonth, group: 'D2', category: 'Ginásio', amount: 45, member: 'Ana', notes: 'Mensalidade', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l8', familyId: demoId, year: targetYear, month: targetMonth, group: 'D2', category: 'Subscrições', amount: 19.99, member: 'Família', notes: 'Streaming', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l9', familyId: demoId, year: targetYear, month: targetMonth, group: 'RESERVA', category: 'Montante Investido no mês', amount: 280, member: 'Família', notes: 'Plano mensal', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l10', familyId: demoId, year: targetYear, month: targetMonth, group: 'RESERVA', category: 'Total de Investimentos no Fundo de Emergência (Curto Prazo)', amount: 200, member: 'Família', notes: 'Reserva segurança', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l11', familyId: demoId, year: prevYear, month: prevMonth, group: 'R', category: 'Salário', amount: 1750, member: 'Ana', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l12', familyId: demoId, year: prevYear, month: prevMonth, group: 'R', category: 'Salário Cônjuge', amount: 1520, member: 'João', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l13', familyId: demoId, year: prevYear, month: prevMonth, group: 'D1', category: 'Prestação/Renda Imóvel', amount: 740, member: 'Família', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_l14', familyId: demoId, year: prevYear, month: prevMonth, group: 'D1', category: 'Supermercado', amount: 392, member: 'Família', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
    ];

    const demoRecurring: RecurringRule[] = [
      { id: 'demo_r1', familyId: demoId, group: 'D1', active: true, category: 'Prestação/Renda Imóvel', expectedAmount: 740, monthlyCap: 760, dayOfMonth: 2, frequency: 'monthly', activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], member: 'Família', notes: 'Débito direto', createdBy: 'demo_u1', authorizedUids: ['demo_u1'] },
      { id: 'demo_r2', familyId: demoId, group: 'D1', active: true, category: 'Internet', expectedAmount: 42.9, monthlyCap: 50, dayOfMonth: 15, frequency: 'monthly', activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], member: 'Família', notes: 'Fibra casa', createdBy: 'demo_u1', authorizedUids: ['demo_u1'] },
    ];

    const demoShopping: ShoppingItem[] = [
      { id: 'demo_s1', familyId: demoId, checked: false, title: 'Leite meio-gordo (6x)', listName: 'Supermercado', budgetCategory: 'Supermercado', quantity: '1 pack', estimatedPrice: 5.4, assignee: 'Todos', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_s2', familyId: demoId, checked: true, title: 'Café em grão', listName: 'Supermercado', budgetCategory: 'Supermercado', quantity: '500g', estimatedPrice: 9.8, assignee: 'Ana', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
      { id: 'demo_s3', familyId: demoId, checked: false, title: 'Detergente roupa', listName: 'Casa', budgetCategory: 'Supermercado', quantity: '1 unid.', estimatedPrice: 11.5, assignee: 'João', createdBy: 'demo_u1', authorizedUids: ['demo_u1'], createdAtMs: nowMs },
    ];

    const nextM = targetMonth === 12 ? 1 : targetMonth + 1;
    const nextY = targetMonth === 12 ? targetYear + 1 : targetYear;
    const demoEvents: CalendarEvent[] = [
      {
        id: 'demo_e1',
        familyId: demoId,
        dateKey: `${targetYear}-${pad2(targetMonth)}-${pad2(Math.min(25, new Date(targetYear, targetMonth, 0).getDate()))}`,
        title: 'Revisão mensal de contas',
        time: '20:30',
        member: 'Família',
        kind: 'financeiro',
        notes: 'Lembrete mensal',
        reminderMinutes: 60,
        recurrenceMonths: 1,
        createdBy: 'demo_u1',
        authorizedUids: ['demo_u1'],
      },
      {
        id: 'demo_e2',
        familyId: demoId,
        dateKey: `${nextY}-${pad2(nextM)}-12`,
        title: 'Seguro Automóvel',
        time: '10:00',
        member: 'João',
        kind: 'financeiro',
        notes: 'Renovação anual',
        reminderMinutes: 60,
        recurrenceMonths: 12,
        createdBy: 'demo_u1',
        authorizedUids: ['demo_u1'],
      },
    ];

    setIsGuestDemo(true);
    setVault({
      id: demoId,
      name: 'Família Exemplo (Demo)',
      ownerUid: 'demo_u1',
      memberUids: ['demo_u1'],
      e2eeSalt: 'demo',
      e2eeVerifier: 'demo',
      e2eeVerifierIv: 'demo',
      emergencyFundTargetMonths: 6,
    });
    setUserIndex({ uid: 'demo_u1', familyId: demoId, displayLabel: 'Ana' });
    setMembers([
      { uid: 'demo_u1', familyOwnerUid: 'demo_u1', role: 'admin', displayLabel: 'Ana' },
      { uid: 'demo_u2', familyOwnerUid: 'demo_u1', role: 'partner', displayLabel: 'João' },
    ]);
    setRemoteSettings(demoSettings);
    setLedgerEntries(demoEntries);
    setRecurringRules(demoRecurring);
    setShoppingItems(demoShopping);
    setCalendarEvents(demoEvents);
    setNotifications([
      {
        id: 'demo_n1',
        familyId: demoId,
        title: 'Bem-vindo ao Modo Demonstração',
        message: 'Explore livremente todas as funcionalidades. Nada é gravado na nuvem até criar a sua conta.',
        kind: 'sistema',
        authorLabel: 'Family Finance',
        createdBy: 'demo_u1',
        authorizedUids: ['demo_u1'],
        readByUids: [],
        createdAtMs: nowMs,
      },
    ]);
  };

  const exitGuestDemo = () => {
    setIsGuestDemo(false);
    setUserIndex(null);
    setVault(null);
    setMembers([]);
    setVaultKey(null);
    setLedgerEntries([]);
    setRecurringRules([]);
    setShoppingItems([]);
    setCalendarEvents([]);
    setNotifications([]);
    setRemoteSettings(null);
  };

  const pushFamilyNotification = useCallback(
    async (title: string, message: string, kind: NotificationKind) => {
      if (!user || !vault || !vaultKey) return;
      const notifId = generateSecureId('ntf');
      const authorLabel = userIndex?.displayLabel || user.displayName || 'Família';
      const { encryptedPayload, iv } = await encryptJson<NotificationPayload>(vaultKey, {
        title: title.slice(0, 120),
        message: message.slice(0, 280),
        kind,
        authorLabel,
      });
      try {
        await setDoc(doc(db, 'families', vault.id, 'notifications', notifId), {
          id: notifId,
          familyId: vault.id,
          createdBy: user.uid,
          authorizedUids: vault.memberUids.slice(0, 5),
          readByUids: [user.uid],
          encryptedPayload,
          iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Best-effort background Web Push to other family devices
        const allSubs = remoteSettingsRef.current?.pushSubscriptions ?? [];
        if (allSubs.length > 0) {
          void (async () => {
            try {
              let currentEndpoint = '';
              if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
                const reg = await navigator.serviceWorker.getRegistration();
                const currentSub = await reg?.pushManager?.getSubscription();
                currentEndpoint = currentSub?.endpoint ?? '';
              }
              const targetSubs = allSubs
                .filter((s) => s.endpoint && s.endpoint !== currentEndpoint)
                .map((s) => ({ endpoint: s.endpoint, keys: s.keys }));

              if (targetSubs.length === 0) return;

              const idToken = await user.getIdToken();
              await fetch('/api/push/notify', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({
                  subscriptions: targetSubs,
                  title: `Family Finance · ${title.slice(0, 55)}`,
                  body: `${authorLabel}: ${message.slice(0, 140)}`,
                  url: '/',
                  tag: `family-${kind}`,
                }),
              });
            } catch {
              // Silent fallback: in-app Firestore notification already succeeded
            }
          })();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `families/${vault.id}/notifications/${notifId}`);
      }
    },
    [user, vault, vaultKey, userIndex?.displayLabel]
  );

  const createFamilyVault = async (input: CreateVaultInput) => {
    if (!user) throw new Error('Utilizador não autenticado.');
    const familyId = generateSecureId('fam');
    const e2eeSalt = generateSaltBase64();
    const key = await deriveVaultKey(input.passphrase, e2eeSalt);
    const { e2eeVerifier, e2eeVerifierIv } = await createKeyVerifier(key);

    const cleanFamilyName = (input.familyName.trim() || 'O Nosso Lar').slice(0, 80);
    const cleanDisplayLabel = (input.displayLabel.trim() || 'Titular 1').slice(0, 80);

    const batch = writeBatch(db);
    const famRef = doc(db, 'families', familyId);
    const memberRef = doc(db, 'families', familyId, 'members', user.uid);
    const userRef = doc(db, 'users', user.uid);

    batch.set(famRef, {
      id: familyId,
      name: cleanFamilyName,
      ownerUid: user.uid,
      memberUids: [user.uid],
      e2eeSalt,
      e2eeVerifier,
      e2eeVerifierIv,
      emergencyFundTargetMonths: 6,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(memberRef, {
      uid: user.uid,
      familyOwnerUid: user.uid,
      role: 'admin',
      displayLabel: cleanDisplayLabel,
      joinedAt: serverTimestamp(),
    });

    batch.set(userRef, {
      uid: user.uid,
      familyId,
      displayLabel: cleanDisplayLabel,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `families/${familyId}`);
    }

    if (input.rememberDevice) {
      await storeTrustedDeviceKey(familyId, key);
    }

    // Encrypt and persist custom family settings (members, categories, shopping lists, texts)
    const initialSettings =
      input.customSettings ??
      buildDefaultFamilySettings({
        seed2026Pdf: input.seed2026Pdf,
        primaryMemberName: cleanDisplayLabel,
      });
    const settingsEnv = await encryptJson<FamilySettingsPayload>(key, initialSettings);
    try {
      await setDoc(doc(db, 'families', familyId, 'settings', 'preferences'), {
        id: 'preferences',
        familyId,
        createdBy: user.uid,
        authorizedUids: [user.uid],
        encryptedPayload: settingsEnv.encryptedPayload,
        iv: settingsEnv.iv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `families/${familyId}/settings/preferences`);
    }

    const nextUserIndex: UserVaultIndex = {
      uid: user.uid,
      familyId,
      displayLabel: cleanDisplayLabel,
    };
    const nextVault: FamilyVault = {
      id: familyId,
      name: cleanFamilyName,
      ownerUid: user.uid,
      memberUids: [user.uid],
      e2eeSalt,
      e2eeVerifier,
      e2eeVerifierIv,
      emergencyFundTargetMonths: 6,
    };
    const nextMember: FamilyMember = {
      uid: user.uid,
      familyOwnerUid: user.uid,
      role: 'admin',
      displayLabel: cleanDisplayLabel,
    };

    if (input.seed2026Pdf) {
      // Encrypt and write 2026 PDF budget rows in batches
      type BatchWriteItem = { path: string; data: Record<string, unknown> };
      const writes: BatchWriteItem[] = [];

      for (const row of PDF_2026_LEDGER_SEED) {
        const entryId = generateSecureId('ldg');
        const env = await encryptJson(key, row.payload);
        writes.push({
          path: `families/${familyId}/ledger/${entryId}`,
          data: {
            id: entryId,
            familyId,
            year: 2026,
            month: row.month,
            group: row.group,
            createdBy: user.uid,
            authorizedUids: [user.uid],
            encryptedPayload: env.encryptedPayload,
            iv: env.iv,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }

      for (const rec of PDF_2026_RECURRING_SEED) {
        const ruleId = generateSecureId('rec');
        const env = await encryptJson(key, rec.payload);
        writes.push({
          path: `families/${familyId}/recurring/${ruleId}`,
          data: {
            id: ruleId,
            familyId,
            group: rec.group,
            active: rec.active,
            createdBy: user.uid,
            authorizedUids: [user.uid],
            encryptedPayload: env.encryptedPayload,
            iv: env.iv,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }

      for (const shop of INITIAL_SHOPPING_SEED) {
        const itemId = generateSecureId('shp');
        const env = await encryptJson(key, shop.payload);
        writes.push({
          path: `families/${familyId}/shopping/${itemId}`,
          data: {
            id: itemId,
            familyId,
            checked: shop.checked,
            createdBy: user.uid,
            authorizedUids: [user.uid],
            encryptedPayload: env.encryptedPayload,
            iv: env.iv,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }

      for (const evt of INITIAL_CALENDAR_SEED) {
        const evtId = generateSecureId('evt');
        const env = await encryptJson(key, evt.payload);
        writes.push({
          path: `families/${familyId}/events/${evtId}`,
          data: {
            id: evtId,
            familyId,
            dateKey: evt.dateKey,
            createdBy: user.uid,
            authorizedUids: [user.uid],
            encryptedPayload: env.encryptedPayload,
            iv: env.iv,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }

      const notifId = generateSecureId('ntf');
      const notifEnv = await encryptJson<NotificationPayload>(key, {
        title: 'Cofre 2026 Inicializado',
        message: 'Os parâmetros do Orçamento Familiar 2026 (Receitas, D1, D2 e Reservas) foram importados e encriptados ponta a ponta.',
        kind: 'sistema',
        authorLabel: input.displayLabel.trim(),
      });
      writes.push({
        path: `families/${familyId}/notifications/${notifId}`,
        data: {
          id: notifId,
          familyId,
          createdBy: user.uid,
          authorizedUids: [user.uid],
          readByUids: [],
          encryptedPayload: notifEnv.encryptedPayload,
          iv: notifEnv.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });

      for (let i = 0; i < writes.length; i += 250) {
        const seedBatch = writeBatch(db);
        for (const w of writes.slice(i, i + 250)) {
          seedBatch.set(doc(db, w.path), w.data);
        }
        try {
          await seedBatch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `families/${familyId}/seed`);
        }
      }
    }

    // Immediately hydrate state so the UI advances reliably even if an earlier listener failed
    setRemoteSettings(initialSettings);
    setMembers([nextMember]);
    setUserIndex(nextUserIndex);
    setVault(nextVault);
    setVaultKey(key);
    setVaultLoading(false);
  };

  const joinFamilyWithInvite = async (input: JoinVaultInput) => {
    if (!user) throw new Error('Utilizador não autenticado.');
    const code = input.inviteCode.trim();
    const inviteRef = doc(db, 'invites', code);
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists()) {
      throw new Error('Código de convite inválido ou inexistente.');
    }
    const invite = inviteSnap.data() as { familyId: string; createdBy: string; used: boolean };
    if (invite.used) {
      throw new Error('Este código de convite já foi utilizado.');
    }

    const cleanDisplayLabel = (input.displayLabel.trim() || 'Membro').slice(0, 80);

    const batch = writeBatch(db);
    batch.set(doc(db, 'families', invite.familyId, 'members', user.uid), {
      uid: user.uid,
      familyOwnerUid: invite.createdBy,
      role: 'partner',
      displayLabel: cleanDisplayLabel,
      inviteCode: code,
      joinedAt: serverTimestamp(),
    });
    batch.update(inviteRef, { used: true });
    batch.update(doc(db, 'families', invite.familyId), {
      memberUids: arrayUnion(user.uid),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid), {
      uid: user.uid,
      familyId: invite.familyId,
      displayLabel: cleanDisplayLabel,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `invites/${code}`);
    }

    setUserIndex({
      uid: user.uid,
      familyId: invite.familyId,
      displayLabel: cleanDisplayLabel,
    });

    // Fetch vault to verify and unlock E2EE passphrase
    const famSnap = await getDoc(doc(db, 'families', invite.familyId));
    if (famSnap.exists()) {
      const fam = famSnap.data() as FamilyVault;
      setVault(fam);
      setVaultLoading(false);
      const derived = await deriveVaultKey(input.passphrase, fam.e2eeSalt);
      const valid = await verifyVaultKey(derived, fam.e2eeVerifier, fam.e2eeVerifierIv);
      if (valid) {
        if (input.rememberDevice) {
          await storeTrustedDeviceKey(fam.id, derived);
        }
        setVaultKey(derived);
      }
    }
  };

  const unlockVault = async (passphrase: string, rememberDevice: boolean): Promise<boolean> => {
    if (!vault) return false;
    const candidate = await deriveVaultKey(passphrase, vault.e2eeSalt);
    const valid = await verifyVaultKey(candidate, vault.e2eeVerifier, vault.e2eeVerifierIv);
    if (!valid) return false;
    if (rememberDevice) {
      await storeTrustedDeviceKey(vault.id, candidate);
    }
    setVaultKey(candidate);
    return true;
  };

  const lockVault = async () => {
    if (isGuestDemo) {
      exitGuestDemo();
      return;
    }
    if (vault?.id) {
      await clearTrustedDeviceKey(vault.id);
    }
    setVaultKey(null);
    setRemoteSettings(null);
    setLedgerEntries([]);
    setRecurringRules([]);
    setShoppingItems([]);
    setCalendarEvents([]);
    setNotifications([]);
  };

  const createInviteCode = async (): Promise<string> => {
    if (!user || !vault) throw new Error('Cofre indisponível.');
    const code = generateSecureId('inv_fam');
    try {
      await setDoc(doc(db, 'invites', code), {
        code,
        familyId: vault.id,
        createdBy: user.uid,
        used: false,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `invites/${code}`);
    }
    return code;
  };

  const updateEmergencyTargetMonths = async (months: number) => {
    const cleanMonths = Math.max(1, Math.min(36, Math.round(months)));
    if (isGuestDemo && vault) {
      setVault({ ...vault, emergencyFundTargetMonths: cleanMonths });
      return;
    }
    if (!vault) return;
    try {
      await updateDoc(doc(db, 'families', vault.id), {
        emergencyFundTargetMonths: cleanMonths,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${vault.id}`);
    }
  };

  const updateFamilyName = async (name: string) => {
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) return;
    if (isGuestDemo && vault) {
      setVault({ ...vault, name: trimmed });
      return;
    }
    if (!vault) return;
    try {
      await updateDoc(doc(db, 'families', vault.id), {
        name: trimmed,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${vault.id}`);
    }
  };

  const saveFamilySettings = async (next: FamilySettingsPayload) => {
    if (isGuestDemo) {
      setRemoteSettings(next);
      return;
    }
    if (!user || !vault || !vaultKey) return;
    const env = await encryptJson<FamilySettingsPayload>(vaultKey, next);
    const ref = doc(db, 'families', vault.id, 'settings', 'preferences');
    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, {
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          authorizedUids: vault.memberUids.slice(0, 5),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id: 'preferences',
          familyId: vault.id,
          createdBy: user.uid,
          authorizedUids: vault.memberUids.slice(0, 5),
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setRemoteSettings(next);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `families/${vault.id}/settings/preferences`);
    }
  };

  const addLedgerEntry = async (
    year: number,
    month: number,
    group: LedgerGroup,
    payload: LedgerEntryPayload
  ) => {
    if (isGuestDemo && vault) {
      const entryId = generateSecureId('ldg');
      setLedgerEntries((prev) => [
        ...prev,
        {
          id: entryId,
          familyId: vault.id,
          year,
          month,
          group,
          ...payload,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
          createdAtMs: Date.now(),
        },
      ]);
      return;
    }
    if (!user || !vault || !vaultKey) return;
    const entryId = generateSecureId('ldg');
    const env = await encryptJson(vaultKey, payload);
    try {
      await setDoc(doc(db, 'families', vault.id, 'ledger', entryId), {
        id: entryId,
        familyId: vault.id,
        year,
        month,
        group,
        createdBy: user.uid,
        authorizedUids: vault.memberUids.slice(0, 5),
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await pushFamilyNotification(
        'Novo registo financeiro',
        `${payload.category}: €${payload.amount.toFixed(2)} (${payload.member})`,
        'alerta'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `families/${vault.id}/ledger/${entryId}`);
    }
  };

  const updateLedgerEntry = async (
    entry: LedgerEntry,
    year: number,
    month: number,
    group: LedgerGroup,
    payload: LedgerEntryPayload
  ) => {
    if (isGuestDemo) {
      setLedgerEntries((prev) =>
        prev.map((e) =>
          e.id === entry.id ? { ...e, year, month, group, ...payload } : e
        )
      );
      return;
    }
    if (!vault || !vaultKey) return;
    const env = await encryptJson(vaultKey, payload);
    try {
      await updateDoc(doc(db, 'families', vault.id, 'ledger', entry.id), {
        year,
        month,
        group,
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        authorizedUids: vault.memberUids.slice(0, 5),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${vault.id}/ledger/${entry.id}`);
    }
  };

  const deleteLedgerEntry = async (entryId: string) => {
    if (isGuestDemo) {
      setLedgerEntries((prev) => prev.filter((e) => e.id !== entryId));
      return;
    }
    if (!vault) return;
    try {
      await deleteDoc(doc(db, 'families', vault.id, 'ledger', entryId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/ledger/${entryId}`);
    }
  };

  const addRecurringRule = async (
    group: LedgerGroup,
    payload: RecurringRulePayload,
    active = true
  ) => {
    if (isGuestDemo && vault) {
      const ruleId = generateSecureId('rec');
      setRecurringRules((prev) => [
        ...prev,
        {
          id: ruleId,
          familyId: vault.id,
          group,
          active,
          ...payload,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
        },
      ]);
      return;
    }
    if (!user || !vault || !vaultKey) return;
    const ruleId = generateSecureId('rec');
    const env = await encryptJson(vaultKey, payload);
    try {
      await setDoc(doc(db, 'families', vault.id, 'recurring', ruleId), {
        id: ruleId,
        familyId: vault.id,
        group,
        active,
        createdBy: user.uid,
        authorizedUids: vault.memberUids.slice(0, 5),
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `families/${vault.id}/recurring/${ruleId}`);
    }
  };

  const toggleRecurringRule = async (rule: RecurringRule) => {
    if (isGuestDemo) {
      setRecurringRules((prev) =>
        prev.map((r) => (r.id === rule.id ? { ...r, active: !r.active } : r))
      );
      return;
    }
    if (!vault) return;
    try {
      await updateDoc(doc(db, 'families', vault.id, 'recurring', rule.id), {
        active: !rule.active,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${vault.id}/recurring/${rule.id}`);
    }
  };

  const deleteRecurringRule = async (ruleId: string) => {
    if (isGuestDemo) {
      setRecurringRules((prev) => prev.filter((r) => r.id !== ruleId));
      return;
    }
    if (!vault) return;
    try {
      await deleteDoc(doc(db, 'families', vault.id, 'recurring', ruleId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/recurring/${ruleId}`);
    }
  };

  const applyRecurringToMonth = async (year: number, month: number): Promise<number> => {
    if (isGuestDemo && vault) {
      const existingCats = new Set(
        ledgerEntries.filter((e) => e.year === year && e.month === month).map((e) => e.category)
      );
      const rulesToApply = recurringRules.filter(
        (r) => r.active && r.activeMonths.includes(month) && !existingCats.has(r.category)
      );
      if (rulesToApply.length === 0) return 0;
      const added: LedgerEntry[] = rulesToApply.map((rule) => ({
        id: generateSecureId('ldg'),
        familyId: vault.id,
        year,
        month,
        group: rule.group,
        category: rule.category,
        amount: rule.expectedAmount,
        member: rule.member,
        notes: 'Aplicado automaticamente por regra recorrente',
        recurringId: rule.id,
        createdBy: 'demo_u1',
        authorizedUids: ['demo_u1'],
        createdAtMs: Date.now(),
      }));
      setLedgerEntries((prev) => [...prev, ...added]);
      return added.length;
    }
    if (!user || !vault || !vaultKey) return 0;
    const existingCats = new Set(
      ledgerEntries.filter((e) => e.year === year && e.month === month).map((e) => e.category)
    );
    const rulesToApply = recurringRules.filter(
      (r) => r.active && r.activeMonths.includes(month) && !existingCats.has(r.category)
    );
    if (rulesToApply.length === 0) return 0;

    const batch = writeBatch(db);
    for (const rule of rulesToApply) {
      const entryId = generateSecureId('ldg');
      const env = await encryptJson<LedgerEntryPayload>(vaultKey, {
        category: rule.category,
        amount: rule.expectedAmount,
        member: rule.member,
        notes: 'Aplicado automaticamente por regra recorrente',
        recurringId: rule.id,
      });
      batch.set(doc(db, 'families', vault.id, 'ledger', entryId), {
        id: entryId,
        familyId: vault.id,
        year,
        month,
        group: rule.group,
        createdBy: user.uid,
        authorizedUids: vault.memberUids.slice(0, 5),
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      await pushFamilyNotification(
        'Orçamento recorrente aplicado',
        `${rulesToApply.length} rubrica(s) recorrente(s) lançada(s) para ${String(month).padStart(2, '0')}/${year}.`,
        'sistema'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `families/${vault.id}/ledger`);
    }
    return rulesToApply.length;
  };

  const copyPreviousMonthEntries = async (
    targetYear: number,
    targetMonth: number
  ): Promise<number> => {
    const prevMonth = targetMonth === 1 ? 12 : targetMonth - 1;
    const prevYear = targetMonth === 1 ? targetYear - 1 : targetYear;
    const sourceEntries = ledgerEntries.filter(
      (e) => e.year === prevYear && e.month === prevMonth
    );
    if (sourceEntries.length === 0) return 0;
    if (isGuestDemo && vault) {
      const cloned: LedgerEntry[] = sourceEntries.map((src) => ({
        ...src,
        id: generateSecureId('ldg'),
        year: targetYear,
        month: targetMonth,
        createdAtMs: Date.now(),
      }));
      setLedgerEntries((prev) => [...prev, ...cloned]);
      return cloned.length;
    }
    if (!user || !vault || !vaultKey) return 0;

    let copied = 0;
    for (let i = 0; i < sourceEntries.length; i += 250) {
      const chunk = sourceEntries.slice(i, i + 250);
      const batch = writeBatch(db);
      for (const src of chunk) {
        const entryId = generateSecureId('ldg');
        const env = await encryptJson<LedgerEntryPayload>(vaultKey, {
          category: src.category,
          amount: src.amount,
          member: src.member,
          notes: src.notes,
          recurringId: src.recurringId,
        });
        batch.set(doc(db, 'families', vault.id, 'ledger', entryId), {
          id: entryId,
          familyId: vault.id,
          year: targetYear,
          month: targetMonth,
          group: src.group,
          createdBy: user.uid,
          authorizedUids: vault.memberUids.slice(0, 5),
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        copied++;
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `families/${vault.id}/ledger`);
      }
    }

    if (copied > 0) {
      await pushFamilyNotification(
        'Mês anterior copiado',
        `${copied} lançamento(s) copiado(s) de ${String(prevMonth).padStart(2, '0')}/${prevYear} para ${String(targetMonth).padStart(2, '0')}/${targetYear}.`,
        'sistema'
      );
    }
    return copied;
  };

  const addShoppingItem = async (payload: ShoppingItemPayload) => {
    if (isGuestDemo && vault) {
      setShoppingItems((prev) => [
        ...prev,
        {
          id: generateSecureId('shp'),
          familyId: vault.id,
          checked: false,
          ...payload,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
          createdAtMs: Date.now(),
        },
      ]);
      return;
    }
    if (!user || !vault || !vaultKey) return;
    const itemId = generateSecureId('shp');
    const env = await encryptJson(vaultKey, payload);
    try {
      await setDoc(doc(db, 'families', vault.id, 'shopping', itemId), {
        id: itemId,
        familyId: vault.id,
        checked: false,
        createdBy: user.uid,
        authorizedUids: vault.memberUids.slice(0, 5),
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await pushFamilyNotification(
        'Item adicionado às compras',
        `${payload.title} (${payload.listName})`,
        'compras'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `families/${vault.id}/shopping/${itemId}`);
    }
  };

  const updateShoppingItem = async (itemId: string, payload: ShoppingItemPayload) => {
    if (isGuestDemo) {
      setShoppingItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, ...payload } : i))
      );
      return;
    }
    if (!vault || !vaultKey) return;
    const env = await encryptJson(vaultKey, payload);
    try {
      await updateDoc(doc(db, 'families', vault.id, 'shopping', itemId), {
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        authorizedUids: vault.memberUids.slice(0, 5),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${vault.id}/shopping/${itemId}`);
    }
  };

  const toggleShoppingItem = async (item: ShoppingItem) => {
    if (isGuestDemo) {
      setShoppingItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, checked: !i.checked } : i))
      );
      return;
    }
    if (!vault) return;
    try {
      await updateDoc(doc(db, 'families', vault.id, 'shopping', item.id), {
        checked: !item.checked,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${vault.id}/shopping/${item.id}`);
    }
  };

  const deleteShoppingItem = async (itemId: string) => {
    if (isGuestDemo) {
      setShoppingItems((prev) => prev.filter((i) => i.id !== itemId));
      return;
    }
    if (!vault) return;
    try {
      await deleteDoc(doc(db, 'families', vault.id, 'shopping', itemId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/shopping/${itemId}`);
    }
  };

  const checkoutShoppingToBudget = async (month: number, year: number): Promise<number> => {
    const checkedItems = shoppingItems.filter((i) => i.checked);
    if (checkedItems.length === 0) return 0;
    if (isGuestDemo && vault) {
      const total = checkedItems.reduce((acc, i) => acc + i.estimatedPrice, 0);
      if (total > 0) {
        setLedgerEntries((prev) => [
          ...prev,
          {
            id: generateSecureId('ldg'),
            familyId: vault.id,
            year,
            month,
            group: 'D1',
            category: checkedItems[0].budgetCategory || 'Supermercado',
            amount: Number(total.toFixed(2)),
            member: 'Família',
            notes: `Compras concluídas (${checkedItems.length} itens)`,
            createdBy: 'demo_u1',
            authorizedUids: ['demo_u1'],
            createdAtMs: Date.now(),
          },
        ]);
      }
      setShoppingItems((prev) => prev.filter((i) => !i.checked));
      return checkedItems.length;
    }
    if (!user || !vault || !vaultKey) return 0;

    const fallbackSharedMember =
      remoteSettings?.members[remoteSettings.members.length - 1]?.name ??
      members[0]?.displayLabel ??
      'Família';

    // Group checked items by budgetCategory
    const byCategory = new Map<string, { amount: number; titles: string[]; assignees: Set<string> }>();
    for (const item of checkedItems) {
      const curr = byCategory.get(item.budgetCategory) ?? {
        amount: 0,
        titles: [],
        assignees: new Set<string>(),
      };
      curr.amount += item.estimatedPrice;
      curr.titles.push(item.title);
      if (item.assignee && item.assignee !== 'Todos' && item.assignee !== 'Ambos') {
        curr.assignees.add(item.assignee);
      }
      byCategory.set(item.budgetCategory, curr);
    }

    const batch = writeBatch(db);
    for (const [category, info] of byCategory.entries()) {
      if (info.amount > 0) {
        const entryId = generateSecureId('ldg');
        const resolvedMember =
          info.assignees.size === 1 ? Array.from(info.assignees)[0] : fallbackSharedMember;
        const env = await encryptJson<LedgerEntryPayload>(vaultKey, {
          category,
          amount: Number(info.amount.toFixed(2)),
          member: resolvedMember,
          notes: `Compras concluídas: ${info.titles.slice(0, 4).join(', ')}`,
        });
        batch.set(doc(db, 'families', vault.id, 'ledger', entryId), {
          id: entryId,
          familyId: vault.id,
          year,
          month,
          group: 'D1',
          createdBy: user.uid,
          authorizedUids: vault.memberUids.slice(0, 5),
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const item of checkedItems) {
      batch.delete(doc(db, 'families', vault.id, 'shopping', item.id));
    }

    try {
      await batch.commit();
      await pushFamilyNotification(
        'Compras integradas no orçamento',
        `${checkedItems.length} item(ns) registados nas despesas do mês ${String(month).padStart(2, '0')}/${year}.`,
        'compras'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `families/${vault.id}/shopping`);
    }
    return checkedItems.length;
  };

  const recordProductPrices = async (
    entries: Array<{
      productName: string;
      store: string;
      price: number;
      quantity?: string;
      source: 'manual' | 'receipt';
    }>
  ) => {
    const nextHistory = mergePriceRecords(familySettings.priceHistory ?? [], entries);
    await saveFamilySettings({
      ...familySettings,
      priceHistory: nextHistory,
    });
  };

  const savePushSubscription = async (
    sub: Omit<PushSubscriptionRecord, 'id' | 'ownerUid' | 'updatedAtMs'>
  ) => {
    if (!user && !isGuestDemo) return;
    const ownerUid = user?.uid ?? 'demo_u1';
    const existing = familySettings.pushSubscriptions ?? [];
    const now = Date.now();
    const nextRecord: PushSubscriptionRecord = {
      id: `push_${now}`,
      deviceLabel: sub.deviceLabel.trim().slice(0, 60) || 'Dispositivo',
      ownerUid,
      endpoint: sub.endpoint,
      keys: sub.keys,
      updatedAtMs: now,
    };
    const nextSubs = [
      nextRecord,
      ...existing.filter((item) => item.endpoint !== sub.endpoint),
    ].slice(0, 8);

    await saveFamilySettings({
      ...familySettings,
      pushSubscriptions: nextSubs,
    });
  };

  const removePushSubscription = async (endpoint: string) => {
    const existing = familySettings.pushSubscriptions ?? [];
    const nextSubs = existing.filter((item) => item.endpoint !== endpoint);
    if (nextSubs.length === existing.length) return;
    await saveFamilySettings({
      ...familySettings,
      pushSubscriptions: nextSubs,
    });
  };

  const restoreFamilyBackup = async (backup: FamilyBackupPayload) => {
    if (!vault) {
      throw new Error('Cofre indisponível.');
    }

    const preservedSubs = familySettings.pushSubscriptions ?? [];
    const mergedSettings: FamilySettingsPayload = {
      ...backup.familySettings,
      pushSubscriptions: preservedSubs,
    };

    if (isGuestDemo) {
      setVault({
        ...vault,
        name: backup.vaultName || vault.name,
        emergencyFundTargetMonths:
          backup.emergencyFundTargetMonths || vault.emergencyFundTargetMonths,
      });
      setRemoteSettings(mergedSettings);
      setLedgerEntries(
        backup.ledgerEntries.map((item, idx) => ({
          id: generateSecureId(`ldg_bk_${idx}`),
          familyId: vault.id,
          year: item.year,
          month: item.month,
          group: item.group,
          ...item.payload,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
          createdAtMs: Date.now() + idx,
        }))
      );
      setRecurringRules(
        backup.recurringRules.map((item, idx) => ({
          id: generateSecureId(`rec_bk_${idx}`),
          familyId: vault.id,
          group: item.group,
          active: item.active,
          ...item.payload,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
        }))
      );
      setShoppingItems(
        backup.shoppingItems.map((item, idx) => ({
          id: generateSecureId(`shp_bk_${idx}`),
          familyId: vault.id,
          title: item.title,
          listName: item.listName,
          budgetCategory: item.budgetCategory,
          quantity: item.quantity,
          estimatedPrice: item.estimatedPrice,
          assignee: item.assignee,
          store: item.store,
          notes: item.notes,
          checked: item.checked,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
          createdAtMs: Date.now() + idx,
        }))
      );
      setCalendarEvents(
        backup.calendarEvents.map((item, idx) => ({
          id: generateSecureId(`evt_bk_${idx}`),
          familyId: vault.id,
          dateKey: item.dateKey,
          ...item.payload,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
        }))
      );

      return {
        ledgerCount: backup.ledgerEntries.length,
        recurringCount: backup.recurringRules.length,
        shoppingCount: backup.shoppingItems.length,
        eventCount: backup.calendarEvents.length,
      };
    }

    if (!user || !vaultKey) {
      throw new Error('Desbloqueie o cofre para restaurar a cópia de segurança.');
    }

    // 1. Delete existing collections in batches
    const deleteRefs = [
      ...ledgerEntries.map((e) => doc(db, 'families', vault.id, 'ledger', e.id)),
      ...recurringRules.map((r) => doc(db, 'families', vault.id, 'recurring', r.id)),
      ...shoppingItems.map((s) => doc(db, 'families', vault.id, 'shopping', s.id)),
      ...calendarEvents.map((ev) => doc(db, 'families', vault.id, 'events', ev.id)),
    ];

    for (let i = 0; i < deleteRefs.length; i += 200) {
      const batch = writeBatch(db);
      for (const ref of deleteRefs.slice(i, i + 200)) {
        batch.delete(ref);
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/restore`);
      }
    }

    // 2. Recreate encrypted documents in batches
    const writes: Array<() => Promise<void>> = [];
    const authUids = vault.memberUids.slice(0, 5);

    type PendingSet = { ref: ReturnType<typeof doc>; data: Record<string, unknown> };
    const pendingSets: PendingSet[] = [];

    for (const item of backup.ledgerEntries) {
      const id = generateSecureId('ldg');
      const env = await encryptJson<LedgerEntryPayload>(vaultKey, item.payload);
      pendingSets.push({
        ref: doc(db, 'families', vault.id, 'ledger', id),
        data: {
          id,
          familyId: vault.id,
          year: item.year,
          month: item.month,
          group: item.group,
          createdBy: user.uid,
          authorizedUids: authUids,
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    for (const item of backup.recurringRules) {
      const id = generateSecureId('rec');
      const env = await encryptJson<RecurringRulePayload>(vaultKey, item.payload);
      pendingSets.push({
        ref: doc(db, 'families', vault.id, 'recurring', id),
        data: {
          id,
          familyId: vault.id,
          group: item.group,
          active: item.active,
          createdBy: user.uid,
          authorizedUids: authUids,
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    for (const item of backup.shoppingItems) {
      const id = generateSecureId('shp');
      const payload: ShoppingItemPayload = {
        title: item.title,
        listName: item.listName,
        budgetCategory: item.budgetCategory,
        quantity: item.quantity,
        estimatedPrice: item.estimatedPrice,
        assignee: item.assignee,
        store: item.store,
        notes: item.notes,
      };
      const env = await encryptJson<ShoppingItemPayload>(vaultKey, payload);
      pendingSets.push({
        ref: doc(db, 'families', vault.id, 'shopping', id),
        data: {
          id,
          familyId: vault.id,
          checked: item.checked,
          createdBy: user.uid,
          authorizedUids: authUids,
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    for (const item of backup.calendarEvents) {
      const id = generateSecureId('evt');
      const env = await encryptJson<CalendarEventPayload>(vaultKey, item.payload);
      pendingSets.push({
        ref: doc(db, 'families', vault.id, 'events', id),
        data: {
          id,
          familyId: vault.id,
          dateKey: item.dateKey,
          createdBy: user.uid,
          authorizedUids: authUids,
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    void writes;

    for (let i = 0; i < pendingSets.length; i += 200) {
      const batch = writeBatch(db);
      for (const entry of pendingSets.slice(i, i + 200)) {
        batch.set(entry.ref, entry.data);
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `families/${vault.id}/restore`);
      }
    }

    await saveFamilySettings(mergedSettings);
    if (backup.vaultName && backup.vaultName !== vault.name && vault.ownerUid === user.uid) {
      await updateFamilyName(backup.vaultName);
    }
    if (
      backup.emergencyFundTargetMonths &&
      backup.emergencyFundTargetMonths !== vault.emergencyFundTargetMonths &&
      vault.ownerUid === user.uid
    ) {
      await updateEmergencyTargetMonths(backup.emergencyFundTargetMonths);
    }

    return {
      ledgerCount: backup.ledgerEntries.length,
      recurringCount: backup.recurringRules.length,
      shoppingCount: backup.shoppingItems.length,
      eventCount: backup.calendarEvents.length,
    };
  };

  const savePushSubscription = async (
    sub: Omit<PushSubscriptionRecord, 'id' | 'ownerUid' | 'updatedAtMs'>
  ) => {
    if (!user && !isGuestDemo) return;
    const ownerUid = user?.uid ?? 'demo_u1';
    const existing = familySettings.pushSubscriptions ?? [];
    const now = Date.now();
    const nextRecord: PushSubscriptionRecord = {
      id: `push_${now}`,
      deviceLabel: sub.deviceLabel.trim().slice(0, 60) || 'Dispositivo',
      ownerUid,
      endpoint: sub.endpoint,
      keys: sub.keys,
      updatedAtMs: now,
    };
    const nextSubs = [
      nextRecord,
      ...existing.filter((item) => item.endpoint !== sub.endpoint),
    ].slice(0, 8);

    await saveFamilySettings({
      ...familySettings,
      pushSubscriptions: nextSubs,
    });
  };

  const removePushSubscription = async (endpoint: string) => {
    const existing = familySettings.pushSubscriptions ?? [];
    const nextSubs = existing.filter((item) => item.endpoint !== endpoint);
    if (nextSubs.length === existing.length) return;
    await saveFamilySettings({
      ...familySettings,
      pushSubscriptions: nextSubs,
    });
  };

  const restoreFamilyBackup = async (backup: FamilyBackupPayload) => {
    if (!vault) {
      throw new Error('Cofre indisponível.');
    }

    const preservedSubs = familySettings.pushSubscriptions ?? [];
    const mergedSettings: FamilySettingsPayload = {
      ...backup.familySettings,
      pushSubscriptions: preservedSubs,
    };

    if (isGuestDemo) {
      setVault({
        ...vault,
        name: backup.vaultName || vault.name,
        emergencyFundTargetMonths:
          backup.emergencyFundTargetMonths || vault.emergencyFundTargetMonths,
      });
      setRemoteSettings(mergedSettings);
      setLedgerEntries(
        backup.ledgerEntries.map((item, idx) => ({
          id: generateSecureId(`ldg_bk_${idx}`),
          familyId: vault.id,
          year: item.year,
          month: item.month,
          group: item.group,
          ...item.payload,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
          createdAtMs: Date.now() + idx,
        }))
      );
      setRecurringRules(
        backup.recurringRules.map((item, idx) => ({
          id: generateSecureId(`rec_bk_${idx}`),
          familyId: vault.id,
          group: item.group,
          active: item.active,
          ...item.payload,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
        }))
      );
      setShoppingItems(
        backup.shoppingItems.map((item, idx) => ({
          id: generateSecureId(`shp_bk_${idx}`),
          familyId: vault.id,
          title: item.title,
          listName: item.listName,
          budgetCategory: item.budgetCategory,
          quantity: item.quantity,
          estimatedPrice: item.estimatedPrice,
          assignee: item.assignee,
          store: item.store,
          notes: item.notes,
          checked: item.checked,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
          createdAtMs: Date.now() + idx,
        }))
      );
      setCalendarEvents(
        backup.calendarEvents.map((item, idx) => ({
          id: generateSecureId(`evt_bk_${idx}`),
          familyId: vault.id,
          dateKey: item.dateKey,
          ...item.payload,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
        }))
      );

      return {
        ledgerCount: backup.ledgerEntries.length,
        recurringCount: backup.recurringRules.length,
        shoppingCount: backup.shoppingItems.length,
        eventCount: backup.calendarEvents.length,
      };
    }

    if (!user || !vaultKey) {
      throw new Error('Desbloqueie o cofre para restaurar a cópia de segurança.');
    }

    // 1. Delete existing collections in batches
    const deleteRefs = [
      ...ledgerEntries.map((e) => doc(db, 'families', vault.id, 'ledger', e.id)),
      ...recurringRules.map((r) => doc(db, 'families', vault.id, 'recurring', r.id)),
      ...shoppingItems.map((s) => doc(db, 'families', vault.id, 'shopping', s.id)),
      ...calendarEvents.map((ev) => doc(db, 'families', vault.id, 'events', ev.id)),
    ];

    for (let i = 0; i < deleteRefs.length; i += 200) {
      const batch = writeBatch(db);
      for (const ref of deleteRefs.slice(i, i + 200)) {
        batch.delete(ref);
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/restore`);
      }
    }

    // 2. Recreate encrypted documents in batches
    const writes: Array<() => Promise<void>> = [];
    const authUids = vault.memberUids.slice(0, 5);

    type PendingSet = { ref: ReturnType<typeof doc>; data: Record<string, unknown> };
    const pendingSets: PendingSet[] = [];

    for (const item of backup.ledgerEntries) {
      const id = generateSecureId('ldg');
      const env = await encryptJson<LedgerEntryPayload>(vaultKey, item.payload);
      pendingSets.push({
        ref: doc(db, 'families', vault.id, 'ledger', id),
        data: {
          id,
          familyId: vault.id,
          year: item.year,
          month: item.month,
          group: item.group,
          createdBy: user.uid,
          authorizedUids: authUids,
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    for (const item of backup.recurringRules) {
      const id = generateSecureId('rec');
      const env = await encryptJson<RecurringRulePayload>(vaultKey, item.payload);
      pendingSets.push({
        ref: doc(db, 'families', vault.id, 'recurring', id),
        data: {
          id,
          familyId: vault.id,
          group: item.group,
          active: item.active,
          createdBy: user.uid,
          authorizedUids: authUids,
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    for (const item of backup.shoppingItems) {
      const id = generateSecureId('shp');
      const payload: ShoppingItemPayload = {
        title: item.title,
        listName: item.listName,
        budgetCategory: item.budgetCategory,
        quantity: item.quantity,
        estimatedPrice: item.estimatedPrice,
        assignee: item.assignee,
        store: item.store,
        notes: item.notes,
      };
      const env = await encryptJson<ShoppingItemPayload>(vaultKey, payload);
      pendingSets.push({
        ref: doc(db, 'families', vault.id, 'shopping', id),
        data: {
          id,
          familyId: vault.id,
          checked: item.checked,
          createdBy: user.uid,
          authorizedUids: authUids,
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    for (const item of backup.calendarEvents) {
      const id = generateSecureId('evt');
      const env = await encryptJson<CalendarEventPayload>(vaultKey, item.payload);
      pendingSets.push({
        ref: doc(db, 'families', vault.id, 'events', id),
        data: {
          id,
          familyId: vault.id,
          dateKey: item.dateKey,
          createdBy: user.uid,
          authorizedUids: authUids,
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    void writes;

    for (let i = 0; i < pendingSets.length; i += 200) {
      const batch = writeBatch(db);
      for (const entry of pendingSets.slice(i, i + 200)) {
        batch.set(entry.ref, entry.data);
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `families/${vault.id}/restore`);
      }
    }

    await saveFamilySettings(mergedSettings);
    if (backup.vaultName && backup.vaultName !== vault.name && vault.ownerUid === user.uid) {
      await updateFamilyName(backup.vaultName);
    }
    if (
      backup.emergencyFundTargetMonths &&
      backup.emergencyFundTargetMonths !== vault.emergencyFundTargetMonths &&
      vault.ownerUid === user.uid
    ) {
      await updateEmergencyTargetMonths(backup.emergencyFundTargetMonths);
    }

    return {
      ledgerCount: backup.ledgerEntries.length,
      recurringCount: backup.recurringRules.length,
      shoppingCount: backup.shoppingItems.length,
      eventCount: backup.calendarEvents.length,
    };
  };

  const addCalendarEvent = async (dateKey: string, payload: CalendarEventPayload) => {
    if (isGuestDemo && vault) {
      setCalendarEvents((prev) => [
        ...prev,
        {
          id: generateSecureId('evt'),
          familyId: vault.id,
          dateKey,
          ...payload,
          createdBy: 'demo_u1',
          authorizedUids: ['demo_u1'],
        },
      ]);
      return;
    }
    if (!user || !vault || !vaultKey) return;
    const eventId = generateSecureId('evt');
    const env = await encryptJson(vaultKey, payload);
    try {
      await setDoc(doc(db, 'families', vault.id, 'events', eventId), {
        id: eventId,
        familyId: vault.id,
        dateKey,
        createdBy: user.uid,
        authorizedUids: vault.memberUids.slice(0, 5),
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await pushFamilyNotification(
        'Novo evento no calendário',
        `${payload.title} · ${dateKey} às ${payload.time} (${payload.member})`,
        'calendario'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `families/${vault.id}/events/${eventId}`);
    }
  };

  const updateCalendarEvent = async (
    eventId: string,
    dateKey: string,
    payload: CalendarEventPayload
  ) => {
    if (isGuestDemo) {
      setCalendarEvents((prev) =>
        prev.map((ev) => (ev.id === eventId ? { ...ev, dateKey, ...payload } : ev))
      );
      return;
    }
    if (!user || !vault || !vaultKey) return;
    const env = await encryptJson(vaultKey, payload);
    try {
      await updateDoc(doc(db, 'families', vault.id, 'events', eventId), {
        dateKey,
        authorizedUids: vault.memberUids.slice(0, 5),
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${vault.id}/events/${eventId}`);
    }
  };

  const deleteCalendarEvent = async (eventId: string) => {
    if (isGuestDemo) {
      setCalendarEvents((prev) => prev.filter((ev) => ev.id !== eventId));
      return;
    }
    if (!vault) return;
    try {
      await deleteDoc(doc(db, 'families', vault.id, 'events', eventId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/events/${eventId}`);
    }
  };

  const markNotificationRead = async (notifId: string) => {
    if (isGuestDemo) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notifId ? { ...n, readByUids: ['demo_u1'] } : n))
      );
      return;
    }
    if (!user || !vault) return;
    const notif = notifications.find((n) => n.id === notifId);
    if (!notif || notif.readByUids.includes(user.uid)) return;
    try {
      await updateDoc(doc(db, 'families', vault.id, 'notifications', notifId), {
        readByUids: arrayUnion(user.uid),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${vault.id}/notifications/${notifId}`);
    }
  };

  const markAllNotificationsRead = async () => {
    if (isGuestDemo) {
      setNotifications((prev) => prev.map((n) => ({ ...n, readByUids: ['demo_u1'] })));
      return;
    }
    if (!user || !vault) return;
    const unread = notifications.filter((n) => !n.readByUids.includes(user.uid));
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    for (const n of unread) {
      batch.update(doc(db, 'families', vault.id, 'notifications', n.id), {
        readByUids: arrayUnion(user.uid),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `families/${vault.id}/notifications`);
    }
  };

  const syncPartnerPermissions = async (): Promise<number> => {
    if (!vault) return 0;
    return syncAuthorizedUidsInternal(vault.id, vault.memberUids);
  };

  const clearAllMonthlyEntries = async (): Promise<number> => {
    if (!vault || ledgerEntries.length === 0) return 0;
    let deletedCount = 0;
    for (let i = 0; i < ledgerEntries.length; i += 250) {
      const chunk = ledgerEntries.slice(i, i + 250);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        batch.delete(doc(db, 'families', vault.id, 'ledger', entry.id));
        deletedCount++;
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/ledger`);
      }
    }
    setLedgerEntries([]);
    return deletedCount;
  };

  const importLedgerEntriesBatch = async (
    items: BatchLedgerImportItem[],
    options?: { replaceYear?: number }
  ): Promise<number> => {
    if (!user || !vault || !vaultKey) return 0;

    if (options?.replaceYear !== undefined) {
      const toDelete = ledgerEntries.filter((e) => e.year === options.replaceYear);
      for (let i = 0; i < toDelete.length; i += 250) {
        const chunk = toDelete.slice(i, i + 250);
        const delBatch = writeBatch(db);
        for (const entry of chunk) {
          delBatch.delete(doc(db, 'families', vault.id, 'ledger', entry.id));
        }
        try {
          await delBatch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/ledger`);
        }
      }
    }

    let imported = 0;
    for (let i = 0; i < items.length; i += 250) {
      const chunk = items.slice(i, i + 250);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const entryId = generateSecureId('ldg');
        const env = await encryptJson<LedgerEntryPayload>(vaultKey, item.payload);
        batch.set(doc(db, 'families', vault.id, 'ledger', entryId), {
          id: entryId,
          familyId: vault.id,
          year: item.year,
          month: item.month,
          group: item.group,
          createdBy: user.uid,
          authorizedUids: vault.memberUids.slice(0, 5),
          encryptedPayload: env.encryptedPayload,
          iv: env.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        imported++;
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `families/${vault.id}/ledger`);
      }
    }

    if (imported > 0) {
      const yearsLabel = Array.from(new Set(items.map((it) => it.year))).sort().join(', ');
      await pushFamilyNotification(
        'Excel importado para o cofre',
        `${imported} lançamento(s) importado(s) e encriptado(s) (${yearsLabel}).`,
        'sistema'
      );
    }
    return imported;
  };

  const seedSampleFamilyData = async (year: number, month: number) => {
    if (!user || !vault || !vaultKey) return;
    if (remoteSettings?.demoSeedIds) return;

    const currentMembers = familySettings.members.map((m) => m.name).filter(Boolean);
    const primary =
      members.find((m) => m.uid === user.uid)?.displayLabel?.trim() ||
      userIndex?.displayLabel?.trim() ||
      currentMembers[0] ||
      'Titular';
    const secondary =
      currentMembers.find((n) => n.toLowerCase() !== primary.toLowerCase() && n !== 'Família') ||
      primary;
    const shared =
      currentMembers.find((n) => ['família', 'familia', 'casa'].includes(n.toLowerCase())) ||
      'Família';

    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;

    const sampleLedger: Array<{
      year: number;
      month: number;
      group: LedgerGroup;
      payload: LedgerEntryPayload;
    }> = [
      { year, month, group: 'R', payload: { category: familySettings.categories.R[0] ?? 'Salário', amount: 1650, member: primary, notes: 'Exemplo · Vencimento mensal' } },
      { year, month, group: 'R', payload: { category: familySettings.categories.R[1] ?? 'Salário Cônjuge', amount: 1420, member: secondary, notes: 'Exemplo · Vencimento mensal' } },
      { year, month, group: 'D1', payload: { category: 'Prestação/Renda Imóvel', amount: 720, member: shared, notes: 'Exemplo · Habitação' } },
      { year, month, group: 'D1', payload: { category: 'Supermercado', amount: 345, member: shared, notes: 'Exemplo · Compras do mês' } },
      { year, month, group: 'D1', payload: { category: 'Eletricidade', amount: 78.5, member: shared, notes: 'Exemplo · Fatura mensal' } },
      { year, month, group: 'D1', payload: { category: 'Combustível', amount: 110, member: primary, notes: 'Exemplo · Deslocações' } },
      { year, month, group: 'D1', payload: { category: 'Internet', amount: 42.9, member: shared, notes: 'Exemplo · Fibra & TV' } },
      { year, month, group: 'D2', payload: { category: 'Ginásio', amount: 45, member: primary, notes: 'Exemplo · Mensalidade' } },
      { year, month, group: 'D2', payload: { category: 'Subscrições', amount: 17.99, member: shared, notes: 'Exemplo · Streaming' } },
      { year, month, group: 'D2', payload: { category: 'Entrega de comida (Uber, Glovo, etc)', amount: 34, member: secondary, notes: 'Exemplo · Fim de semana' } },
      { year, month, group: 'RESERVA', payload: { category: 'Montante Investido no mês', amount: 250, member: shared, notes: 'Exemplo · Poupança automática' } },
      { year, month, group: 'RESERVA', payload: { category: 'Total de Investimentos no Fundo de Emergência (Curto Prazo)', amount: 180, member: shared, notes: 'Exemplo · Reforço fundo' } },
      { year: prevYear, month: prevMonth, group: 'R', payload: { category: familySettings.categories.R[0] ?? 'Salário', amount: 1650, member: primary, notes: 'Exemplo · Mês anterior' } },
      { year: prevYear, month: prevMonth, group: 'R', payload: { category: familySettings.categories.R[1] ?? 'Salário Cônjuge', amount: 1420, member: secondary, notes: 'Exemplo · Mês anterior' } },
      { year: prevYear, month: prevMonth, group: 'D1', payload: { category: 'Prestação/Renda Imóvel', amount: 720, member: shared, notes: 'Exemplo · Mês anterior' } },
      { year: prevYear, month: prevMonth, group: 'D1', payload: { category: 'Supermercado', amount: 380, member: shared, notes: 'Exemplo · Mês anterior' } },
      { year: prevYear, month: prevMonth, group: 'D2', payload: { category: 'Ginásio', amount: 45, member: primary, notes: 'Exemplo · Mês anterior' } },
    ];

    const sampleRecurring: Array<{ group: LedgerGroup; payload: RecurringRulePayload }> = [
      {
        group: 'D1',
        payload: {
          category: 'Prestação/Renda Imóvel',
          expectedAmount: 720,
          monthlyCap: 750,
          dayOfMonth: 2,
          frequency: 'monthly',
          activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
          member: shared,
          notes: 'Exemplo · Débito direto mensal',
        },
      },
      {
        group: 'D1',
        payload: {
          category: 'Internet',
          expectedAmount: 42.9,
          monthlyCap: 50,
          dayOfMonth: 15,
          frequency: 'monthly',
          activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
          member: shared,
          notes: 'Exemplo · Telecomunicações',
        },
      },
    ];

    const sampleShopping: ShoppingItemPayload[] = [
      { title: 'Leite meio-gordo (6x)', listName: 'Supermercado', budgetCategory: 'Supermercado', quantity: '1 pack', estimatedPrice: 5.4, assignee: 'Todos' },
      { title: 'Azeite virgem extra', listName: 'Supermercado', budgetCategory: 'Supermercado', quantity: '1 L', estimatedPrice: 8.9, assignee: primary },
      { title: 'Detergente roupa', listName: 'Casa', budgetCategory: 'Supermercado', quantity: '1 unid.', estimatedPrice: 11.5, assignee: secondary },
    ];

    const today = new Date();
    const pad2 = (n: number) => String(n).padStart(2, '0');
    const eventDate1 = `${year}-${pad2(month)}-${pad2(Math.min(25, new Date(year, month, 0).getDate()))}`;
    const nextM = month === 12 ? 1 : month + 1;
    const nextY = month === 12 ? year + 1 : year;
    const eventDate2 = `${nextY}-${pad2(nextM)}-10`;

    const sampleEvents: Array<{ dateKey: string; payload: CalendarEventPayload }> = [
      {
        dateKey: eventDate1,
        payload: {
          title: 'Revisão mensal de despesas',
          time: '20:30',
          member: shared,
          kind: 'financeiro',
          notes: 'Exemplo · Lembrete mensal em família',
          reminderMinutes: 60,
          recurrenceMonths: 1,
        },
      },
      {
        dateKey: eventDate2,
        payload: {
          title: 'Seguro Automóvel (Renovação)',
          time: '10:00',
          member: primary,
          kind: 'financeiro',
          notes: 'Exemplo · Lembrete anual',
          reminderMinutes: 60,
          recurrenceMonths: 12,
        },
      },
    ];

    const batch = writeBatch(db);
    const ledgerIds: string[] = [];
    const recurringIds: string[] = [];
    const shoppingIds: string[] = [];
    const eventIds: string[] = [];

    for (const item of sampleLedger) {
      const id = generateSecureId('ldg');
      ledgerIds.push(id);
      const env = await encryptJson<LedgerEntryPayload>(vaultKey, item.payload);
      batch.set(doc(db, 'families', vault.id, 'ledger', id), {
        id,
        familyId: vault.id,
        year: item.year,
        month: item.month,
        group: item.group,
        createdBy: user.uid,
        authorizedUids: vault.memberUids.slice(0, 5),
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const rec of sampleRecurring) {
      const id = generateSecureId('rec');
      recurringIds.push(id);
      const env = await encryptJson<RecurringRulePayload>(vaultKey, rec.payload);
      batch.set(doc(db, 'families', vault.id, 'recurring', id), {
        id,
        familyId: vault.id,
        group: rec.group,
        active: true,
        createdBy: user.uid,
        authorizedUids: vault.memberUids.slice(0, 5),
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const shop of sampleShopping) {
      const id = generateSecureId('shp');
      shoppingIds.push(id);
      const env = await encryptJson<ShoppingItemPayload>(vaultKey, shop);
      batch.set(doc(db, 'families', vault.id, 'shopping', id), {
        id,
        familyId: vault.id,
        checked: false,
        createdBy: user.uid,
        authorizedUids: vault.memberUids.slice(0, 5),
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const evt of sampleEvents) {
      const id = generateSecureId('evt');
      eventIds.push(id);
      const env = await encryptJson<CalendarEventPayload>(vaultKey, evt.payload);
      batch.set(doc(db, 'families', vault.id, 'events', id), {
        id,
        familyId: vault.id,
        dateKey: evt.dateKey,
        createdBy: user.uid,
        authorizedUids: vault.memberUids.slice(0, 5),
        encryptedPayload: env.encryptedPayload,
        iv: env.iv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      const goalId = `goal_demo_${today.getTime()}`;
      const existingGoals = familySettings.savingsGoals ?? [];
      await saveFamilySettings({
        ...familySettings,
        categoriesVerified: true,
        savingsGoals: [
          ...existingGoals,
          {
            id: goalId,
            title: 'Férias em Família (Exemplo)',
            targetAmount: 1500,
            currentAmount: 550,
            notes: 'Exemplo demonstrativo',
          },
        ],
        demoSeedIds: {
          ledger: ledgerIds,
          recurring: recurringIds,
          shopping: shoppingIds,
          events: eventIds,
          goalId,
        },
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `families/${vault.id}/demo`);
    }
  };

  const clearSampleFamilyData = async () => {
    if (!vault || !vaultKey) return;
    const demo = remoteSettings?.demoSeedIds ?? familySettings.demoSeedIds;
    if (!demo) return;

    const batch = writeBatch(db);
    for (const id of demo.ledger ?? []) {
      batch.delete(doc(db, 'families', vault.id, 'ledger', id));
    }
    for (const id of demo.recurring ?? []) {
      batch.delete(doc(db, 'families', vault.id, 'recurring', id));
    }
    for (const id of demo.shopping ?? []) {
      batch.delete(doc(db, 'families', vault.id, 'shopping', id));
    }
    for (const id of demo.events ?? []) {
      batch.delete(doc(db, 'families', vault.id, 'events', id));
    }

    try {
      await batch.commit();
      const { demoSeedIds: _removed, ...restSettings } = familySettings;
      void _removed;
      await saveFamilySettings({
        ...restSettings,
        savingsGoals: (familySettings.savingsGoals ?? []).filter((g) => g.id !== demo.goalId),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/demo`);
    }
  };

  const familySettings = useMemo<FamilySettingsPayload>(() => {
    const ownerLabel =
      members.find((m) => m.uid === user?.uid)?.displayLabel ||
      userIndex?.displayLabel ||
      user?.displayName?.split(' ')[0]?.trim() ||
      'Titular 1';

    if (!remoteSettings) {
      return buildDefaultFamilySettings({
        primaryMemberName: ownerLabel,
        categoriesVerified: false,
      });
    }

    if (remoteSettings.membersCustomized) {
      return remoteSettings;
    }

    const existing = remoteSettings.members ?? [];
    const seen = new Set(existing.map((m) => m.name.trim().toLowerCase()));
    const usedColors = new Set(existing.map((m) => m.colorKey));
    const pickColor = (idx: number) =>
      MEMBER_COLOR_KEYS.find((k) => !usedColors.has(k)) ??
      MEMBER_COLOR_KEYS[idx % MEMBER_COLOR_KEYS.length];

    const missingPrefix: FamilyCustomMember[] = [];
    const connectedLabels = [
      ownerLabel,
      ...members.map((m) => m.displayLabel?.trim()).filter((n): n is string => Boolean(n)),
    ];

    connectedLabels.forEach((label, idx) => {
      const clean = label.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        const colorKey = pickColor(idx);
        usedColors.add(colorKey);
        missingPrefix.push({
          id: `mem_acct_${idx + 1}`,
          name: clean,
          colorKey,
        });
      }
    });

    const hasSharedGroup = Array.from(seen).some((n) =>
      ['família', 'familia', 'casa', 'todos', 'ambos', 'comum'].includes(n)
    );
    const missingSuffix: FamilyCustomMember[] = hasSharedGroup
      ? []
      : [
          {
            id: 'mem_familia',
            name: 'Família',
            colorKey: 'mint',
          },
        ];

    if (missingPrefix.length === 0 && missingSuffix.length === 0) {
      return remoteSettings;
    }

    return {
      ...remoteSettings,
      members: [...missingPrefix, ...existing, ...missingSuffix],
    };
  }, [remoteSettings, members, user?.uid, userIndex?.displayLabel, user?.displayName]);

  const unreadNotificationsCount = useMemo(() => {
    const uid = user?.uid ?? (isGuestDemo ? 'demo_u1' : '');
    if (!uid) return 0;
    return notifications.filter((n) => !n.readByUids.includes(uid)).length;
  }, [notifications, user, isGuestDemo]);

  const value: FamilyVaultContextValue = {
    user,
    authReady,
    vaultLoading,
    userIndex,
    vault,
    members,
    vaultKey,
    isUnlocked: !!vaultKey || isGuestDemo,
    isGuestDemo,
    enterGuestDemo,
    exitGuestDemo,
    ledgerEntries,
    recurringRules,
    shoppingItems,
    calendarEvents,
    notifications,
    familySettings,
    unreadNotificationsCount,
    liveToast,
    dismissLiveToast: () => setLiveToast(null),
    signInWithEmail,
    registerWithEmail,
    resetPasswordWithEmail,
    sendVerificationEmail,
    signOutUser,
    createFamilyVault,
    joinFamilyWithInvite,
    unlockVault,
    lockVault,
    createInviteCode,
    updateEmergencyTargetMonths,
    updateFamilyName,
    saveFamilySettings,
    addLedgerEntry,
    updateLedgerEntry,
    deleteLedgerEntry,
    addRecurringRule,
    toggleRecurringRule,
    deleteRecurringRule,
    applyRecurringToMonth,
    addShoppingItem,
    updateShoppingItem,
    toggleShoppingItem,
    deleteShoppingItem,
    checkoutShoppingToBudget,
    recordProductPrices,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    markNotificationRead,
    markAllNotificationsRead,
    pushFamilyNotification,
    syncPartnerPermissions,
    clearAllMonthlyEntries,
    copyPreviousMonthEntries,
    importLedgerEntriesBatch,
    seedSampleFamilyData,
    clearSampleFamilyData,
    savePushSubscription,
    removePushSubscription,
    restoreFamilyBackup,
  };

  return <FamilyVaultContext.Provider value={value}>{children}</FamilyVaultContext.Provider>;
};

export function useFamilyVault() {
  const ctx = useContext(FamilyVaultContext);
  if (!ctx) throw new Error('useFamilyVault must be used within FamilyVaultProvider');
  return ctx;
}
