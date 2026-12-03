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
        : 'Todos os registos já estão sincronizados com os membros atuais.'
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
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          Segurança E2EE, Partilha & Dispositivos
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Gestão criptográfica do cofre, acesso do cônjuge, notificações e instalação Web / Android / iOS
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* E2EE & Offline Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Cofre Criptográfico Familiar
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                AES-256-GCM · Derivação PBKDF2-SHA256 (250.000 iterações) · IndexedDB Offline
              </p>
            </div>
            <ShieldCheck className="h-5 w-5 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>

          <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="flex justify-between">
              <span>Agregado Familiar</span>
              <strong className="text-slate-900 dark:text-white">{vault?.name}</strong>
            </div>
            <div className="flex justify-between">
              <span>Estado da Ligação</span>
              <strong className="text-slate-900 dark:text-white">
                {isOnline ? 'Online · Sincronização automática' : 'Offline · Cache local ativa'}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Conta Autenticada</span>
              <strong className="text-slate-900 dark:text-white">{user?.email}</strong>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Meta do Fundo de Emergência (meses de despesas essenciais)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={36}
                value={targetMonths}
                onChange={(e) => setTargetMonths(Number(e.target.value))}
                className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => updateEmergencyTargetMonths(targetMonths)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
              >
                Atualizar Meta
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={lockVault}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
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

        {/* Spouse Sharing & Preferences */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Partilha com Cônjuge & Dispositivos
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Convide a sua esposa para aceder em tempo real no Android, iOS ou computador
              </p>
            </div>
            <Users className="h-5 w-5 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
            {members.map((m) => (
              <div key={m.uid} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-900 dark:text-white">{m.displayLabel}</span>
                <span className="text-slate-500 dark:text-slate-400">
                  {m.role === 'admin' ? 'Administrador' : 'Parceiro(a)'}
                </span>
              </div>
            ))}
          </div>

          {isOwner && (
            <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateInvite}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 min-h-[40px]"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Gerar Código de Convite
                </button>
                <button
                  type="button"
                  onClick={handleSync}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sincronizar Permissões
                </button>
              </div>

              {inviteCode && (
                <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/30 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white break-all">
                      {inviteCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="inline-flex items-center gap-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 shrink-0"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-teal-700" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Envie este código único juntamente com a Chave Secreta E2EE para a sua esposa associar o telemóvel dela.
                  </p>
                </div>
              )}

              {syncMessage && (
                <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">{syncMessage}</p>
              )}
            </div>
          )}

          {/* Device App Preferences */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {darkMode ? 'Modo Claro' : 'Modo Escuro'}
            </button>

            <button
              type="button"
              onClick={requestPushPermission}
              disabled={notifPermission === 'granted' || notifPermission === 'unsupported'}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 min-h-[40px]"
            >
              <BellRing className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              {notifPermission === 'granted'
                ? 'Notificações Push Ativas'
                : 'Ativar Alertas no Dispositivo'}
            </button>

            <PWAInstallButton />
          </div>

          <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <KeyRound className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>
              Dica Android/iOS: Instale a aplicação no ecrã principal para acesso instantâneo em ecrã completo e cache offline persistente.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
