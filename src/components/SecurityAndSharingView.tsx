import React, { useState } from 'react';
import {
  BellRing,
  Check,
  Copy,
  KeyRound,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  UserPlus,
  Users,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { PWAInstallButton } from './PWAInstallButton';

interface SecurityAndSharingViewProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export const SecurityAndSharingView: React.FC<SecurityAndSharingViewProps> = ({
  darkMode,
  onToggleDarkMode,
}) => {
  const {
    user,
    vault,
    members,
    lockVault,
    signOutUser,
    createInviteCode,
    syncPartnerPermissions,
    updateEmergencyTargetMonths,
  } = useFamilyVault();

  const isOnline = useOnlineStatus();
  const [inviteCode, setInviteCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [notifPermission, setNotifPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [targetMonths, setTargetMonths] = useState(vault?.emergencyFundTargetMonths ?? 6);

  const handleGenerateInvite = async () => {
    const code = await createInviteCode();
    setInviteCode(code);
    setCopied(false);
  };

  const handleCopyInvite = async () => {
    if (!inviteCode) return;
    await navigator.clipboard.writeText(inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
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

  const isOwner = user && vault && vault.ownerUid === user.uid;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold text-zinc-950 dark:text-white">
          Segurança & Partilha
        </h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Encriptação ponta a ponta, acesso do cônjuge e preferências do dispositivo
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                Cofre Criptográfico
              </h3>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                AES-256-GCM · PBKDF2-SHA256 · Cache Offline
              </p>
            </div>
            <ShieldCheck className="h-4.5 w-4.5 text-zinc-700 dark:text-zinc-300 shrink-0" />
          </div>

          <div className="space-y-2.5 text-xs text-zinc-500 dark:text-zinc-400 border-t border-zinc-100 dark:border-zinc-800/80 pt-4">
            <div className="flex justify-between">
              <span>Agregado</span>
              <strong className="font-medium text-zinc-900 dark:text-white">{vault?.name}</strong>
            </div>
            <div className="flex justify-between">
              <span>Ligação</span>
              <strong className="font-medium text-zinc-900 dark:text-white">
                {isOnline ? 'Online · Sincronizado' : 'Offline · Cache local'}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Conta</span>
              <strong className="font-medium text-zinc-900 dark:text-white">{user?.email}</strong>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80">
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Meta do Fundo de Emergência (meses essenciais)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={36}
                value={targetMonths}
                onChange={(e) => setTargetMonths(Number(e.target.value))}
                className="w-24 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2 text-sm font-mono text-zinc-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => updateEmergencyTargetMonths(targetMonths)}
                className="rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900 min-h-[40px]"
              >
                Atualizar
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={lockVault}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900 min-h-[40px]"
            >
              <Lock className="h-3.5 w-3.5" />
              Bloquear Cofre
            </button>
            <button
              type="button"
              onClick={signOutUser}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 dark:border-red-900/50 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 min-h-[40px]"
            >
              Terminar Sessão
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                Cônjuge & Dispositivos
              </h3>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Sincronização em Web, Android e iOS
              </p>
            </div>
            <Users className="h-4.5 w-4.5 text-zinc-700 dark:text-zinc-300 shrink-0" />
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 border-t border-zinc-100 dark:border-zinc-800/80">
            {members.map((m) => (
              <div key={m.uid} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-900 dark:text-white">{m.displayLabel}</span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  {m.role === 'admin' ? 'Administrador' : 'Parceiro(a)'}
                </span>
              </div>
            ))}
          </div>

          {isOwner && (
            <div className="space-y-3 border-t border-zinc-100 dark:border-zinc-800/80 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateInvite}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 dark:bg-zinc-100 px-3.5 py-2 text-xs font-medium text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 min-h-[40px]"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Gerar Convite
                </button>
                <button
                  type="button"
                  onClick={handleSync}
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900 min-h-[40px]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sincronizar
                </button>
              </div>

              {inviteCode && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-white break-all">
                      {inviteCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="inline-flex items-center gap-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 shrink-0"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Partilhe este código único e a Chave Secreta E2EE com o seu cônjuge.
                  </p>
                </div>
              )}

              {syncMessage && (
                <p className="text-xs text-zinc-700 dark:text-zinc-300 font-medium">{syncMessage}</p>
              )}
            </div>
          )}

          <div className="border-t border-zinc-100 dark:border-zinc-800/80 pt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900 min-h-[40px]"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {darkMode ? 'Tema Claro' : 'Tema Escuro'}
            </button>

            <button
              type="button"
              onClick={requestPushPermission}
              disabled={notifPermission === 'granted' || notifPermission === 'unsupported'}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-60 min-h-[40px]"
            >
              <BellRing className="h-3.5 w-3.5" />
              {notifPermission === 'granted' ? 'Alertas Ativos' : 'Ativar Alertas'}
            </button>

            <PWAInstallButton />
          </div>

          <div className="flex items-start gap-2 text-[11px] text-zinc-400 dark:text-zinc-500">
            <KeyRound className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>
              Instale no ecrã principal em Android ou iOS para experiência nativa e cache offline.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
