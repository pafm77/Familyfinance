import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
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
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#09090B] p-6">
        <div className="w-full max-w-sm text-center">
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-900 dark:border-zinc-800 dark:border-t-zinc-100" />
          <p className="mt-4 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            A preparar cofre encriptado...
          </p>
        </div>
      </div>
    );
  }

  // Step 1: Not signed in yet
  if (!user) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] flex flex-col justify-between p-6 lg:p-12">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
          <span className="font-display text-lg font-semibold tracking-tight text-zinc-950 dark:text-white">
            LarSeguro
          </span>
          <PWAInstallButton />
        </header>

        <main className="mx-auto my-12 grid w-full max-w-5xl grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Finanças Partilhadas · Compras · Calendário Familiar
            </p>
            <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white text-balance leading-[1.15]">
              Gestão familiar silenciosa, privada e sincronizada para os dois e para a Alice.
            </h1>
            <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
              Organize o orçamento de 2026, listas de compras e compromissos entre telemóvel e computador com encriptação ponta a ponta no dispositivo e acesso offline.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Encriptação E2EE
                </h2>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Chave AES-256-GCM derivada localmente; os dados viajam cifrados.
                </p>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Modo Offline
                </h2>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Consulte e registe despesas sem rede; sincroniza ao voltar online.
                </p>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Multiplataforma
                </h2>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Instalável em Web, Android e iOS com alertas em tempo real.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-8">
              <h2 className="font-display text-xl font-semibold text-zinc-950 dark:text-white">
                Entrar no Cofre Familiar
              </h2>
              <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                Autentique-se com a sua conta Google para criar ou aceder ao espaço partilhado.
              </p>

              {errorMsg && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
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
                className="mt-6 w-full flex items-center justify-center gap-2.5 rounded-xl bg-zinc-950 dark:bg-zinc-100 px-5 py-3 text-sm font-medium text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors min-h-[48px]"
              >
                <Lock className="h-4 w-4" />
                Continuar com Google
              </button>

              <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Cada cônjuge utiliza a sua conta pessoal e desbloqueia o cofre com a chave secreta da família.
              </p>
            </div>
          </div>
        </main>

        <footer className="mx-auto w-full max-w-5xl text-xs text-zinc-400 dark:text-zinc-500">
          LarSeguro · Orçamento Familiar 2026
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
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-8">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {vault.name}
            </span>
            <button
              type="button"
              onClick={signOutUser}
              className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Sair
            </button>
          </div>
          <h1 className="mt-2 font-display text-2xl font-semibold text-zinc-950 dark:text-white">
            Desbloquear Cofre
          </h1>
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Conta: <span className="font-medium text-zinc-800 dark:text-zinc-200">{user.email}</span>
          </p>

          <form onSubmit={handleUnlock} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Chave Secreta da Família
              </label>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Palavra-passe do cofre"
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:border-zinc-900 dark:focus:border-zinc-300 focus:outline-none"
                required
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-800"
              />
              Manter desbloqueado neste dispositivo (acesso offline)
            </label>

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-zinc-950 dark:bg-zinc-100 py-3 text-sm font-medium text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60 transition-colors min-h-[44px]"
            >
              <KeyRound className="h-4 w-4" />
              {submitting ? 'A desencriptar...' : 'Desbloquear'}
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
      setErrorMsg('A chave secreta deve ter pelo menos 6 caracteres.');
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
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] flex items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-8">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {user.email}
          </span>
          <button
            type="button"
            onClick={signOutUser}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            Sair
          </button>
        </div>

        <h1 className="mt-2 font-display text-2xl font-semibold text-zinc-950 dark:text-white">
          Configurar Cofre Familiar
        </h1>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setDisplayLabel('Pedro');
              setErrorMsg('');
            }}
            className={`rounded-lg py-2 text-xs font-medium transition-colors ${
              mode === 'create'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900'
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
            className={`rounded-lg py-2 text-xs font-medium transition-colors ${
              mode === 'join'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900'
            }`}
          >
            Entrar com Convite
          </button>
        </div>

        <form onSubmit={handleCreateOrJoin} className="mt-5 space-y-4">
          {mode === 'create' ? (
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Nome do Agregado Familiar
              </label>
              <input
                type="text"
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:border-zinc-900 focus:outline-none"
                required
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Código de Convite do Cônjuge
              </label>
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="inv_fam_..."
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2.5 text-sm font-mono text-zinc-900 dark:text-white focus:border-zinc-900 focus:outline-none"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              O seu nome no espaço familiar
            </label>
            <input
              type="text"
              value={displayLabel}
              onChange={(e) => setDisplayLabel(e.target.value)}
              placeholder="Pedro ou Cônjuge"
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:border-zinc-900 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Chave Secreta E2EE
              </label>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Mín. 6 caracteres"
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:border-zinc-900 focus:outline-none"
                required
              />
            </div>
            {mode === 'create' && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Confirmar Chave Secreta
                </label>
                <input
                  type="password"
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  placeholder="Repita a chave"
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:border-zinc-900 focus:outline-none"
                  required
                />
              </div>
            )}
          </div>

          {mode === 'create' && (
            <label className="flex items-start gap-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={seed2026Pdf}
                onChange={(e) => setSeed2026Pdf(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-800"
              />
              <span>
                <strong className="block text-zinc-900 dark:text-white">
                  Importar Orçamento Familiar 2026 (PDF)
                </strong>
                Carrega as receitas, despesas essenciais (D1), não essenciais (D2), regras recorrentes, Alice e fundo de emergência (€ 2.649,04).
              </span>
            </label>
          )}

          <label className="flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-800"
            />
            Guardar chave neste dispositivo para acesso offline rápido
          </label>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-zinc-950 dark:bg-zinc-100 py-3 text-sm font-medium text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60 transition-colors min-h-[48px]"
          >
            {mode === 'create' ? <ShieldCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            {submitting
              ? 'A encriptar e sincronizar...'
              : mode === 'create'
              ? 'Criar Cofre 2026'
              : 'Associar-me ao Cofre'}
          </button>
        </form>
      </div>
    </div>
  );
};
