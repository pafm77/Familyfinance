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
  toggleShoppingItem: (item: ShoppingItem) => Promise<void>;
  deleteShoppingItem: (itemId: string) => Promise<void>;
  checkoutShoppingToBudget: (month: number, year: number) => Promise<number>;
  addCalendarEvent: (dateKey: string, payload: CalendarEventPayload) => Promise<void>;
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

  useEffect(() => {
    vaultKeyRef.current = vaultKey;
  }, [vaultKey]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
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
    if (vault?.id) {
      await clearTrustedDeviceKey(vault.id);
    }
    setVaultKey(null);
    await signOut(auth);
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
    if (!vault) return;
    try {
      await updateDoc(doc(db, 'families', vault.id), {
        emergencyFundTargetMonths: Math.max(1, Math.min(36, Math.round(months))),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `families/${vault.id}`);
    }
  };

  const updateFamilyName = async (name: string) => {
    if (!vault) return;
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) return;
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
    if (!vault) return;
    try {
      await deleteDoc(doc(db, 'families', vault.id, 'recurring', ruleId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/recurring/${ruleId}`);
    }
  };

  const applyRecurringToMonth = async (year: number, month: number): Promise<number> => {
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
    if (!user || !vault || !vaultKey) return 0;
    const prevMonth = targetMonth === 1 ? 12 : targetMonth - 1;
    const prevYear = targetMonth === 1 ? targetYear - 1 : targetYear;
    const sourceEntries = ledgerEntries.filter(
      (e) => e.year === prevYear && e.month === prevMonth
    );
    if (sourceEntries.length === 0) return 0;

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

  const toggleShoppingItem = async (item: ShoppingItem) => {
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
    if (!vault) return;
    try {
      await deleteDoc(doc(db, 'families', vault.id, 'shopping', itemId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/shopping/${itemId}`);
    }
  };

  const checkoutShoppingToBudget = async (month: number, year: number): Promise<number> => {
    if (!user || !vault || !vaultKey) return 0;
    const checkedItems = shoppingItems.filter((i) => i.checked);
    if (checkedItems.length === 0) return 0;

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

  const addCalendarEvent = async (dateKey: string, payload: CalendarEventPayload) => {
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

  const deleteCalendarEvent = async (eventId: string) => {
    if (!vault) return;
    try {
      await deleteDoc(doc(db, 'families', vault.id, 'events', eventId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `families/${vault.id}/events/${eventId}`);
    }
  };

  const markNotificationRead = async (notifId: string) => {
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
    if (!user) return 0;
    return notifications.filter((n) => !n.readByUids.includes(user.uid)).length;
  }, [notifications, user]);

  const value: FamilyVaultContextValue = {
    user,
    authReady,
    vaultLoading,
    userIndex,
    vault,
    members,
    vaultKey,
    isUnlocked: !!vaultKey,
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
    toggleShoppingItem,
    deleteShoppingItem,
    checkoutShoppingToBudget,
    addCalendarEvent,
    deleteCalendarEvent,
    markNotificationRead,
    markAllNotificationsRead,
    pushFamilyNotification,
    syncPartnerPermissions,
    clearAllMonthlyEntries,
    copyPreviousMonthEntries,
    importLedgerEntriesBatch,
  };

  return <FamilyVaultContext.Provider value={value}>{children}</FamilyVaultContext.Provider>;
};

export function useFamilyVault() {
  const ctx = useContext(FamilyVaultContext);
  if (!ctx) throw new Error('useFamilyVault must be used within FamilyVaultProvider');
  return ctx;
}
