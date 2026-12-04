import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  BellRing,
  Check,
  Copy,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import {
  buildDefaultFamilySettings,
  MEMBER_COLOR_KEYS,
  MEMBER_COLOR_STYLES,
} from '@/src/data/familyDefaults';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import type {
  FamilyCustomMember,
  FamilySettingsPayload,
  LedgerGroup,
  MemberColorKey,
} from '@/src/types/family';
import { BackupSection } from './BackupSection';
import { PushNotificationsSection } from './PushNotificationsSection';
import { BackupSection } from './BackupSection';
import { PushNotificationsSection } from './PushNotificationsSection';
import { PWAInstallButton } from './PWAInstallButton';

interface SecurityAndSharingViewProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

type CategoryTab = LedgerGroup | 'SHOPPING';

export const SecurityAndSharingView: React.FC<SecurityAndSharingViewProps> = ({
  darkMode,
  onToggleDarkMode,
}) => {
  const {
    user,
    vault,
    members,
    isGuestDemo,
    exitGuestDemo,
    familySettings,
    lockVault,
    signOutUser,
    sendVerificationEmail,
    createInviteCode,
    syncPartnerPermissions,
    updateEmergencyTargetMonths,
    updateFamilyName,
    saveFamilySettings,
  } = useFamilyVault();

  const isOnline = useOnlineStatus();
  const [inviteCode, setInviteCode] = useState('');
  const [inviteQrDataUrl, setInviteQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedInviteMsg, setCopiedInviteMsg] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [verifyMsg, setVerifyMsg] = useState('');
  const [sendingVerify, setSendingVerify] = useState(false);
  const [notifPermission, setNotifPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [targetMonths, setTargetMonths] = useState(vault?.emergencyFundTargetMonths ?? 6);

  const appOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://famfinanceapp.vercel.app';
  const [friendEmail, setFriendEmail] = useState('');
  const [friendSubject] = useState('Sugestão: Family Finance para gerir o orçamento familiar');
  const [friendMessage, setFriendMessage] = useState(
    () =>
      `Olá!\n\nTenho usado o Family Finance para organizar o orçamento da casa, listas de compras e lembretes de despesas, e lembrei-me de ti.\n\nCada pessoa cria o seu próprio cofre encriptado (ninguém vê as contas dos outros) e ainda dá para experimentar sem registo.\n\nExperimenta aqui: ${appOrigin}`
  );
  const [friendCopied, setFriendCopied] = useState(false);

  // Customization draft state
  const [familyNameDraft, setFamilyNameDraft] = useState(vault?.name ?? '');
  const [draft, setDraft] = useState<FamilySettingsPayload>(familySettings);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberColor, setNewMemberColor] = useState<MemberColorKey>('sky');
  const [catTab, setCatTab] = useState<CategoryTab>('D1');
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');

  useEffect(() => {
    setFamilyNameDraft(vault?.name ?? '');
  }, [vault?.name]);

  useEffect(() => {
    setDraft(familySettings);
  }, [familySettings]);

  const inviteUrl = inviteCode
    ? `${appOrigin}/?invite=${encodeURIComponent(inviteCode)}`
    : '';

  const inviteShareText = inviteUrl
    ? `Olá! Convido-te a juntar-te ao nosso espaço "${vault?.name ?? 'Família'}" no Family Finance.\n\n1. Abre este link: ${inviteUrl}\n2. Entra ou cria a tua conta pessoal\n3. Usa o código de convite: ${inviteCode}\n4. Introduz o Código Secreto do Cofre que te envio em privado.`
    : '';

  useEffect(() => {
    let active = true;
    if (!inviteUrl) {
      setInviteQrDataUrl('');
      return;
    }
    QRCode.toDataURL(inviteUrl, {
      width: 180,
      margin: 1,
      color: { dark: '#162640', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setInviteQrDataUrl(url);
      })
      .catch(() => {
        if (active) setInviteQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [inviteUrl]);

  const handleGenerateInvite = async () => {
    const code = await createInviteCode();
    setInviteCode(code);
    setCopied(false);
    setCopiedInviteMsg(false);
  };

  const handleCopyInvite = async () => {
    if (!inviteCode) return;
    await navigator.clipboard.writeText(inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handleCopyInviteLinkAndMessage = async () => {
    if (!inviteShareText) return;
    await navigator.clipboard.writeText(inviteShareText);
    setCopiedInviteMsg(true);
    setTimeout(() => setCopiedInviteMsg(false), 3000);
  };

  const handleCopyFriendMessage = async () => {
    await navigator.clipboard.writeText(friendMessage);
    setFriendCopied(true);
    setTimeout(() => setFriendCopied(false), 3000);
  };

  const handleSync = async () => {
    const count = await syncPartnerPermissions();
    setSyncMessage(
      count > 0
        ? `Permissões sincronizadas em ${count} registo(s) encriptado(s).`
        : 'Todos os registos já estão sincronizados.'
    );
    setTimeout(() => setSyncMessage(''), 4000);
  };

  const requestPushPermission = async () => {
    if (typeof Notification === 'undefined') return;
    const res = await Notification.requestPermission();
    setNotifPermission(res);
  };

  const handleSendVerification = async () => {
    setSendingVerify(true);
    setVerifyMsg('');
    try {
      await sendVerificationEmail();
      setVerifyMsg('E-mail de verificação enviado. Verifique também a pasta de Spam.');
    } catch (err) {
      setVerifyMsg(
        err instanceof Error ? err.message : 'Não foi possível enviar o e-mail de verificação.'
      );
    } finally {
      setSendingVerify(false);
    }
  };

  const handleAddMember = () => {
    const trimmed = newMemberName.trim();
    if (!trimmed) return;
    if (draft.members.some((m) => m.name.toLowerCase() === trimmed.toLowerCase())) return;
    const nextMember: FamilyCustomMember = {
      id: `mem_${Date.now()}`,
      name: trimmed.slice(0, 40),
      colorKey: newMemberColor,
    };
    setDraft((prev) => ({
      ...prev,
      members: [...prev.members, nextMember],
    }));
    setNewMemberName('');
  };

  const handleUpdateMember = (id: string, patch: Partial<FamilyCustomMember>) => {
    setDraft((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const handleRemoveMember = (id: string) => {
    if (draft.members.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== id),
    }));
  };

  const currentCatItems =
    catTab === 'SHOPPING' ? draft.shoppingLists : draft.categories[catTab];

  const handleAddCategoryItem = () => {
    const trimmed = newCategoryInput.trim();
    if (!trimmed) return;
    if (currentCatItems.some((c) => c.toLowerCase() === trimmed.toLowerCase())) return;

    if (catTab === 'SHOPPING') {
      setDraft((prev) => ({
        ...prev,
        shoppingLists: [...prev.shoppingLists, trimmed.slice(0, 50)],
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        categories: {
          ...prev.categories,
          [catTab]: [...prev.categories[catTab], trimmed.slice(0, 60)],
        },
      }));
    }
    setNewCategoryInput('');
  };

  const handleRemoveCategoryItem = (item: string) => {
    if (currentCatItems.length <= 1) return;
    if (catTab === 'SHOPPING') {
      setDraft((prev) => ({
        ...prev,
        shoppingLists: prev.shoppingLists.filter((c) => c !== item),
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        categories: {
          ...prev.categories,
          [catTab]: prev.categories[catTab].filter((c) => c !== item),
        },
      }));
    }
  };

  const handleSaveCustomization = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSavedMsg('');
    try {
      const sanitizedMembers = draft.members
        .map((m) => ({ ...m, name: m.name.trim() }))
        .filter((m) => m.name.length > 0);
      const nextPayload: FamilySettingsPayload = {
        ...draft,
        membersCustomized: true,
        members:
          sanitizedMembers.length > 0
            ? sanitizedMembers
            : [{ id: 'mem_1', name: 'Família', colorKey: 'mint' }],
      };

      const trimmedFamName = familyNameDraft.trim();
      if (trimmedFamName && trimmedFamName !== vault?.name) {
        await updateFamilyName(trimmedFamName);
      }
      await saveFamilySettings(nextPayload);
      setSettingsSavedMsg(
        'Personalização guardada e encriptada em todos os dispositivos.'
      );
      setTimeout(() => setSettingsSavedMsg(''), 5000);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetDefaults = () => {
    const base = buildDefaultFamilySettings({
      primaryMemberName: user?.displayName?.split(' ')[0] || 'Titular 1',
      categoriesVerified: familySettings.categoriesVerified ?? true,
    });
    setDraft((prev) => ({
      ...base,
      categoryBudgets: prev.categoryBudgets ?? {},
      initialBalances: prev.initialBalances ?? base.initialBalances,
      savingsGoals: prev.savingsGoals ?? [],
      closedMonths: prev.closedMonths ?? [],
    }));
  };

  const isOwner = !isGuestDemo && user && vault && vault.ownerUid === user.uid;

  const categoryTabMeta: Array<{ id: CategoryTab; label: string }> = [
    { id: 'R', label: 'Receitas' },
    { id: 'D1', label: 'Essenciais' },
    { id: 'D2', label: 'Extras & Lazer' },
    { id: 'RESERVA', label: 'Poupança & Reserva' },
    { id: 'SHOPPING', label: 'Listas de Compras' },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-xl font-semibold text-[#162640] dark:text-white">
          Definições, Personalização & Partilha
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Adapte nomes, categorias, listas e textos do espaço, e faça a gestão da segurança e partilha.
        </p>
      </div>

      {/* Space Customization Card */}
      <form
        onSubmit={handleSaveCustomization}
        className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#162640] dark:text-white">
              Personalização do Espaço
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Todos os nomes, categorias e textos são encriptados ponta a ponta (AES-256-GCM) e sincronizados entre dispositivos.
            </p>
          </div>
          <SlidersHorizontal className="h-5 w-5 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
        </div>

        {/* Household Name & Top Labels */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Nome do Agregado / Espaço
            </label>
            <input
              type="text"
              value={familyNameDraft}
              onChange={(e) => setFamilyNameDraft(e.target.value)}
              placeholder="Ex: Família Silva"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-sm text-[#162640] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Etiqueta do Menu Lateral
            </label>
            <input
              type="text"
              value={draft.texts.sidebarLabel}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  texts: { ...prev.texts, sidebarLabel: e.target.value },
                }))
              }
              placeholder="Ex: Espaço Familiar"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-sm text-[#162640] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Subtítulo do Espaço
            </label>
            <input
              type="text"
              value={draft.texts.tagline}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  texts: { ...prev.texts, tagline: e.target.value },
                }))
              }
              placeholder="Ex: Finanças Partilhadas · Compras"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-sm text-[#162640] dark:text-white"
            />
          </div>
        </div>

        {/* Members & Colors */}
        <div className="space-y-3 border-t border-slate-100 dark:border-slate-800/80 pt-5">
          <div>
            <h4 className="text-xs font-semibold text-[#162640] dark:text-white">
              Membros / Participantes & Cores
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Utilizados nos lançamentos financeiros, listas de compras e filtros do calendário.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {draft.members.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2"
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                    MEMBER_COLOR_STYLES[m.colorKey]?.dot ?? 'bg-slate-400'
                  }`}
                />
                <input
                  type="text"
                  value={m.name}
                  onChange={(e) => handleUpdateMember(m.id, { name: e.target.value })}
                  aria-label={`Nome de ${m.name}`}
                  className="flex-1 min-w-0 bg-transparent text-sm text-[#162640] dark:text-white focus:outline-none"
                />
                <select
                  aria-label={`Cor de ${m.name}`}
                  value={m.colorKey}
                  onChange={(e) =>
                    handleUpdateMember(m.id, { colorKey: e.target.value as MemberColorKey })
                  }
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2 py-1 text-xs text-slate-700 dark:text-slate-200"
                >
                  {MEMBER_COLOR_KEYS.map((ck) => (
                    <option key={ck} value={ck}>
                      {MEMBER_COLOR_STYLES[ck].label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleRemoveMember(m.id)}
                  disabled={draft.members.length <= 1}
                  aria-label={`Remover ${m.name}`}
                  className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="text"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              placeholder="Novo membro (ex: Sofia, Casa)"
              className="flex-1 min-w-[180px] rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-sm text-[#162640] dark:text-white"
            />
            <select
              aria-label="Cor do novo membro"
              value={newMemberColor}
              onChange={(e) => setNewMemberColor(e.target.value as MemberColorKey)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white min-h-[38px]"
            >
              {MEMBER_COLOR_KEYS.map((ck) => (
                <option key={ck} value={ck}>
                  {MEMBER_COLOR_STYLES[ck].label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddMember}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A2840] px-3.5 py-2 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar Membro
            </button>
          </div>

          {(() => {
            const missingAccountNames = members
              .map((m) => m.displayLabel?.trim())
              .filter((n): n is string => Boolean(n))
              .filter((n) => !draft.members.some((dm) => dm.name.toLowerCase() === n.toLowerCase()));
            if (missingAccountNames.length === 0) return null;
            return (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Contas ligadas não incluídas:</span>
                {missingAccountNames.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      const used = new Set(draft.members.map((m) => m.colorKey));
                      const colorKey =
                        MEMBER_COLOR_KEYS.find((k) => !used.has(k)) ??
                        MEMBER_COLOR_KEYS[draft.members.length % MEMBER_COLOR_KEYS.length];
                      setDraft((prev) => ({
                        ...prev,
                        members: [
                          { id: `mem_${Date.now()}_${name}`, name, colorKey },
                          ...prev.members,
                        ],
                      }));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A2840] px-2.5 py-1 text-xs font-medium text-[#158060] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-3 w-3" />
                    {name}
                  </button>
                ))}
              </div>
            );
          })()}
        </div>

        {/* Categories & Shopping Lists */}
        <div className="space-y-3 border-t border-slate-100 dark:border-slate-800/80 pt-5">
          <div>
            <h4 className="text-xs font-semibold text-[#162640] dark:text-white">
              Categorias Financeiras & Listas de Compras
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Adicione ou remova rubricas de orçamento e separadores da lista de compras.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F7FA] dark:bg-[#0B1320] p-1 w-fit max-w-full">
            {categoryTabMeta.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setCatTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  catTab === t.id
                    ? 'bg-white dark:bg-[#1A2840] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#162640] dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA]/60 dark:bg-[#0B1320]/60 max-h-60 overflow-y-auto">
            {currentCatItems.map((item) => (
              <div
                key={item}
                className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs text-[#162640] dark:text-slate-100"
              >
                <span className="truncate">{item}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveCategoryItem(item)}
                  disabled={currentCatItems.length <= 1}
                  aria-label={`Remover ${item}`}
                  className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-30 shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newCategoryInput}
              onChange={(e) => setNewCategoryInput(e.target.value)}
              placeholder={
                catTab === 'SHOPPING'
                  ? 'Nova lista de compras (ex: Bricolage)'
                  : 'Nova categoria (ex: Ginásio, Creche...)'
              }
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-sm text-[#162640] dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddCategoryItem}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A2840] px-3.5 py-2 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar
            </button>
          </div>
        </div>

        {/* Custom Subtitles & PDF Report Note */}
        <div className="space-y-3 border-t border-slate-100 dark:border-slate-800/80 pt-5">
          <h4 className="text-xs font-semibold text-[#162640] dark:text-white">
            Textos dos Módulos & Relatório PDF
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subtítulo de Finanças
              </label>
              <input
                type="text"
                value={draft.texts.financesSubtitle}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    texts: { ...prev.texts, financesSubtitle: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subtítulo de Recorrentes
              </label>
              <input
                type="text"
                value={draft.texts.recurringSubtitle}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    texts: { ...prev.texts, recurringSubtitle: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subtítulo de Compras
              </label>
              <input
                type="text"
                value={draft.texts.shoppingSubtitle}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    texts: { ...prev.texts, shoppingSubtitle: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subtítulo de Calendário
              </label>
              <input
                type="text"
                value={draft.texts.calendarSubtitle}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    texts: { ...prev.texts, calendarSubtitle: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nota do Cabeçalho nos Relatórios PDF
              </label>
              <input
                type="text"
                value={draft.texts.reportNote}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    texts: { ...prev.texts, reportNote: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white"
              />
            </div>
          </div>
        </div>

        {settingsSavedMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-[#85D9BB] dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 px-4 py-3 text-xs font-medium text-[#162640] dark:text-[#7CE0BD]">
            <Check className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
            <span>{settingsSavedMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[40px]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Repor Categorias do Excel
          </button>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-5 py-2.5 text-xs font-semibold text-white dark:text-[#0B1320] disabled:opacity-60 min-h-[42px]"
          >
            <Save className="h-3.5 w-3.5" />
            {savingSettings ? 'A guardar...' : 'Guardar Personalização'}
          </button>
        </div>
      </form>

      {/* Vault Security & Sharing Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#162640] dark:text-white">
                Cofre Criptográfico
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                AES-256-GCM · PBKDF2-SHA256 · Cache Offline
              </p>
            </div>
            <ShieldCheck className="h-5 w-5 text-[#283E63] dark:text-[#7CE0BD] shrink-0" />
          </div>

          <div className="space-y-2.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-4">
            <div className="flex justify-between">
              <span>Agregado</span>
              <strong className="font-medium text-[#162640] dark:text-white">{vault?.name}</strong>
            </div>
            <div className="flex justify-between">
              <span>Ligação</span>
              <strong
                className={`font-medium ${
                  isGuestDemo
                    ? 'text-amber-700 dark:text-amber-400'
                    : isOnline
                    ? 'text-[#158060] dark:text-[#7CE0BD]'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {isGuestDemo
                  ? 'Modo Demonstração (browser local)'
                  : isOnline
                  ? 'Online · Sincronizado'
                  : 'Offline · Cache local'}
              </strong>
            </div>
            {!isGuestDemo && (
              <>
                <div className="flex justify-between gap-2">
                  <span>Conta</span>
                  <strong className="font-medium text-[#162640] dark:text-white truncate">{user?.email}</strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>E-mail</span>
                  {user?.emailVerified ? (
                    <strong className="font-medium text-[#158060] dark:text-[#7CE0BD]">Verificado</strong>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Não verificado (opcional)</span>
                      <button
                        type="button"
                        onClick={handleSendVerification}
                        disabled={sendingVerify}
                        className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        {sendingVerify ? 'A enviar...' : 'Enviar e-mail'}
                      </button>
                    </div>
                  )}
                </div>
                {verifyMsg && (
                  <p className="text-[11px] text-[#158060] dark:text-[#7CE0BD]">{verifyMsg}</p>
                )}
              </>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Meta do Fundo de Emergência (meses essenciais)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={36}
                value={targetMonths}
                onChange={(e) => setTargetMonths(Number(e.target.value))}
                className="w-24 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-sm font-mono text-[#162640] dark:text-white"
              />
              <button
                type="button"
                onClick={() => updateEmergencyTargetMonths(targetMonths)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[40px]"
              >
                Atualizar
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {isGuestDemo ? (
              <button
                type="button"
                onClick={exitGuestDemo}
                className="inline-flex items-center gap-2 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[40px]"
              >
                Criar Conta Grátis
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={lockVault}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[40px]"
                >
                  <Lock className="h-3.5 w-3.5 text-[#283E63] dark:text-[#7CE0BD]" />
                  Bloquear Cofre
                </button>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="inline-flex items-center gap-2 rounded-lg border border-rose-200 dark:border-rose-900/50 px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 min-h-[40px]"
                >
                  Terminar Sessão
                </button>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#162640] dark:text-white">
                Contas Partilhadas & Dispositivos
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Convide o seu cônjuge ou familiares em 1 clique por link, QR Code ou WhatsApp
              </p>
            </div>
            <Users className="h-5 w-5 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80">
            {members.map((m) => (
              <div key={m.uid} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-[#162640] dark:text-white">{m.displayLabel}</span>
                <span
                  className={
                    m.role === 'admin'
                      ? 'font-medium text-[#283E63] dark:text-[#7CE0BD]'
                      : 'font-medium text-amber-700 dark:text-amber-400'
                  }
                >
                  {m.role === 'admin' ? 'Administrador' : 'Membro'}
                </span>
              </div>
            ))}
          </div>

          {isGuestDemo ? (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] p-4 space-y-2.5">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Crie uma conta gratuita para gerar convites por link/QR Code e sincronizar o seu agregado entre telemóvel e computador.
              </p>
              <button
                type="button"
                onClick={exitGuestDemo}
                className="inline-flex items-center gap-2 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[40px]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Criar Conta Grátis
              </button>
            </div>
          ) : (
            isOwner && (
              <div className="space-y-3 border-t border-slate-100 dark:border-slate-800/80 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateInvite}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[40px]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Gerar Link & QR de Convite
                  </button>
                  <button
                    type="button"
                    onClick={handleSync}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[40px]"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-[#283E63] dark:text-[#7CE0BD]" />
                    Sincronizar
                  </button>
                </div>

                {inviteCode && (
                  <div className="rounded-xl border border-[#85D9BB] dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                      {inviteQrDataUrl && (
                        <div className="shrink-0 self-start rounded-lg border border-slate-200 bg-white p-1.5">
                          <img
                            src={inviteQrDataUrl}
                            alt="QR Code de convite familiar"
                            className="h-32 w-32 object-contain"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#283E63] dark:text-[#7CE0BD] break-all">
                            {inviteCode}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyInvite}
                            className="inline-flex items-center gap-1 rounded-md bg-white dark:bg-[#0B1320] border border-[#85D9BB] dark:border-[#7CE0BD]/30 px-2.5 py-1 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] shrink-0"
                          >
                            {copied ? (
                              <Check className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copied ? 'Copiado' : 'Copiar Código'}
                          </button>
                        </div>

                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          Leia o QR Code no telemóvel do seu cônjuge ou envie o link direto abaixo. Depois partilhe o Código Secreto E2EE em privado.
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleCopyInviteLinkAndMessage}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#85D9BB] dark:border-[#7CE0BD]/30 bg-white dark:bg-[#0B1320] px-3 py-1.5 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[36px]"
                          >
                            {copiedInviteMsg ? (
                              <Check className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedInviteMsg ? 'Link Copiado' : 'Copiar Link & Mensagem'}
                          </button>

                          <a
                            href={`https://wa.me/?text=${encodeURIComponent(inviteShareText)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#158060] hover:bg-[#11694F] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3 py-1.5 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[36px]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Enviar por WhatsApp
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {syncMessage && (
                  <p className="text-xs text-[#158060] dark:text-[#7CE0BD] font-medium">{syncMessage}</p>
                )}
              </div>
            )
          )}

          <div className="border-t border-slate-100 dark:border-slate-800/80 pt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[40px]"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-[#283E63]" />}
              {darkMode ? 'Tema Claro' : 'Tema Escuro'}
            </button>

            <button
              type="button"
              onClick={requestPushPermission}
              disabled={notifPermission === 'granted' || notifPermission === 'unsupported'}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 disabled:opacity-60 min-h-[40px]"
            >
              <BellRing className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              {notifPermission === 'granted' ? 'Alertas Ativos' : 'Ativar Alertas'}
            </button>

            <PWAInstallButton />
          </div>

          <div className="flex items-start gap-2 text-[11px] text-slate-400 dark:text-slate-500">
            <KeyRound className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD] mt-0.5 shrink-0" />
            <span>
              Instale no ecrã principal em Android ou iOS para experiência nativa e cache offline.
            </span>
          </div>
        </div>
      </div>

      <PushNotificationsSection />

      <BackupSection />

      <PushNotificationsSection />

      <BackupSection />

      {/* Recommend App to a Friend Card (Private & Independent Account) */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#162640] dark:text-white">
              Recomendar a App a um Amigo
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Envie um convite por e-mail ou WhatsApp para um amigo experimentar a aplicação. Cada pessoa cria o seu próprio cofre privado — ninguém tem acesso às suas contas.
            </p>
          </div>
          <Share2 className="h-5 w-5 text-[#283E63] dark:text-[#7CE0BD] shrink-0" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                E-mail do amigo (opcional)
              </label>
              <input
                type="email"
                value={friendEmail}
                onChange={(e) => setFriendEmail(e.target.value)}
                placeholder="amigo@exemplo.pt"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm text-[#162640] dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`mailto:${encodeURIComponent(friendEmail.trim())}?subject=${encodeURIComponent(friendSubject)}&body=${encodeURIComponent(friendMessage)}`}
                className="inline-flex items-center gap-2 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2.5 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[40px]"
              >
                <Mail className="h-3.5 w-3.5" />
                Enviar E-mail Predefinido
              </a>

              <button
                type="button"
                onClick={handleCopyFriendMessage}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[40px]"
              >
                {friendCopied ? (
                  <Check className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {friendCopied ? 'Mensagem Copiada' : 'Copiar Mensagem'}
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(friendMessage)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#85D9BB] dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 px-3.5 py-2.5 text-xs font-medium text-[#158060] dark:text-[#7CE0BD] hover:bg-[#85D9BB]/25 dark:hover:bg-[#7CE0BD]/20 min-h-[40px]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            </div>
          </div>

          <div className="md:col-span-7">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Mensagem predefinida (pode editar antes de enviar)
            </label>
            <textarea
              rows={5}
              value={friendMessage}
              onChange={(e) => setFriendMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-xs text-[#162640] dark:text-white leading-relaxed focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
