import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, UserPlus, Users, WifiOff } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { PWAInstallButton } from './PWAInstallButton';

export const AuthOnboardingView: React.FC = () => {
  const {
    user,
    authReady,
    vaultLoading,
    userIndex,
    vault,
    isUnlocked,
    signInWithGoogle,
    signOutUser,
    createFamilyVault,
    joinFamilyWithInvite,
    unlockVault,
  } = useFamilyVault();

  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [familyName, setFamilyName] = useState('Família Machado');
  const [displayLabel, setDisplayLabel] = useState('Pedro');
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [seed2026Pdf, setSeed2026Pdf] = useState(true);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!authReady || vaultLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-teal-700" />
          <p className="mt-4 text-sm font-medium text-slate-700 dark:text-slate-300">
            A carregar cofre encriptado...
          </p>
        </div>
      </div>
    );
  }

  // Step 1: Not signed in yet
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between p-6 lg:p-12">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
          <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            LarSeguro
          </span>
          <PWAInstallButton />
        </header>

        <main className="mx-auto my-12 grid w-full max-w-5xl grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-medium tracking-wide text-teal-700 dark:text-teal-400">
              Finanças Partilhadas · Compras · Calendário Familiar
            </p>
            <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 dark:text-white text-balance leading-tight">
              O centro financeiro e familiar privado para os dois e para a Alice.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              Sincronize o orçamento familiar de 2026, listas de compras e compromissos entre telemóvel e computador em tempo real, com encriptação ponta a ponta no dispositivo e funcionamento completo offline.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <ShieldCheck className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                <h2 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                  Encriptação Ponta a Ponta
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Chave AES-256-GCM derivada localmente; os dados viajam cifrados.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <WifiOff className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                <h2 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                  Modo Offline Nativo
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Consulte e registe despesas sem rede; sincroniza ao voltar online.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <Users className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                <h2 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                  Web, Android e iOS
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Instalável no ecrã principal com alertas instantâneos entre o casal.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-sm">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Aceder ao Espaço Familiar
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Inicie sessão de forma segura com a sua conta Google para criar ou associar-se ao cofre da família.
              </p>

              {errorMsg && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/50 p-3 text-xs text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={async () => {
                  setErrorMsg('');
                  try {
                    await signInWithGoogle();
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Falha na autenticação Google.');
                  }
                }}
                className="mt-6 w-full flex items-center justify-center gap-3 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 transition-colors min-h-[48px]"
              >
                <Lock className="h-4 w-4" />
                Continuar com Google
              </button>

              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Cada membro autentica-se com a sua conta pessoal e desbloqueia os dados com a chave secreta partilhada da família.
              </p>
            </div>
          </div>
        </main>

        <footer className="mx-auto w-full max-w-5xl text-xs text-slate-500 dark:text-slate-400">
          LarSeguro · Orçamento Familiar 2026 & Gestão Partilhada
        </footer>
      </div>
    );
  }

  // Step 2: Signed in, vault exists, needs E2EE passphrase unlock
  if (userIndex && vault && !isUnlocked) {
    const handleUnlock = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMsg('');
      if (passphrase.trim().length < 6) {
        setErrorMsg('Introduza a palavra-passe secreta do cofre (mínimo 6 caracteres).');
        return;
      }
      setSubmitting(true);
      try {
        const ok = await unlockVault(passphrase, rememberDevice);
        if (!ok) {
          setErrorMsg('Palavra-passe secreta incorreta para este cofre familiar.');
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao desencriptar o cofre.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
              Cofre Encriptado · {vault.name}
            </span>
            <button
              type="button"
              onClick={signOutUser}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Terminar sessão
            </button>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">
            Desbloquear Cofre Familiar
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Sessão iniciada como <span className="font-medium text-slate-900 dark:text-slate-200">{user.email}</span>. Introduza a chave secreta familiar para desencriptar os dados localmente.
          </p>

          <form onSubmit={handleUnlock} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Chave Secreta da Família
              </label>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Introduza a palavra-passe do cofre"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
                required
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              Manter chave não-extraível guardada neste dispositivo (offline rápido)
            </label>

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/50 p-3 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors min-h-[44px]"
            >
              <KeyRound className="h-4 w-4" />
              {submitting ? 'A desencriptar...' : 'Desbloquear Dados'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Step 3: Signed in, no vault yet -> Create or Join
  const handleCreateOrJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (passphrase.trim().length < 6) {
      setErrorMsg('A chave secreta deve ter pelo menos 6 caracteres para garantir encriptação robusta.');
      return;
    }

    if (mode === 'create' && passphrase !== confirmPassphrase) {
      setErrorMsg('As chaves secretas introduzidas não coincidem.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        await createFamilyVault({
          familyName,
          displayLabel,
          passphrase,
          seed2026Pdf,
          rememberDevice,
        });
      } else {
        await joinFamilyWithInvite({
          inviteCode,
          displayLabel: displayLabel || 'Cônjuge',
          passphrase,
          rememberDevice,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível concluir a configuração.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
            Configuração Inicial · {user.email}
          </span>
          <button
            type="button"
            onClick={signOutUser}
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            Sair
          </button>
        </div>

        <h1 className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">
          Configurar Cofre Familiar E2EE
        </h1>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setDisplayLabel('Pedro');
              setErrorMsg('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'create'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Criar Novo Cofre
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setDisplayLabel('Cônjuge');
              setErrorMsg('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'join'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Entrar com Convite
          </button>
        </div>

        <form onSubmit={handleCreateOrJoin} className="mt-5 space-y-4">
          {mode === 'create' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nome do Agregado Familiar
              </label>
              <input
                type="text"
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
                required
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Código de Convite do Cônjuge
              </label>
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="ex: inv_fam_a1b2c3d4..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              O seu nome no espaço familiar
            </label>
            <input
              type="text"
              value={displayLabel}
              onChange={(e) => setDisplayLabel(e.target.value)}
              placeholder="Pedro ou Cônjuge"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Chave Secreta E2EE
              </label>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Mín. 6 caracteres"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
                required
              />
            </div>
            {mode === 'create' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirmar Chave Secreta
                </label>
                <input
                  type="password"
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  placeholder="Repita a chave"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
                  required
                />
              </div>
            )}
          </div>

          {mode === 'create' && (
            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={seed2026Pdf}
                onChange={(e) => setSeed2026Pdf(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>
                <strong className="block text-slate-900 dark:text-white">
                  Importar parâmetros do Orçamento Familiar 2026 (PDF)
                </strong>
                Carrega automaticamente as receitas, despesas essenciais (D1), não essenciais (D2), regras recorrentes, Alice, reservas e fundo de emergência (€2.649,04).
              </span>
            </label>
          )}

          <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            Guardar chave encriptada neste dispositivo para acesso offline rápido
          </label>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/50 p-3 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors min-h-[48px]"
          >
            {mode === 'create' ? <ShieldCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            {submitting
              ? 'A encriptar e sincronizar...'
              : mode === 'create'
              ? 'Criar Cofre Familiar 2026'
              : 'Associar-me ao Cofre'}
          </button>
        </form>
      </div>
    </div>
  );
};
