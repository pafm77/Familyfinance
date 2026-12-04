import React, { useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import {
  buildDefaultFamilySettings,
  buildMembersFromNames,
  buildProfileDefaultMembers,
  HOUSEHOLD_PROFILES,
  type HouseholdProfileId,
} from '@/src/data/familyDefaults';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

const CODE_WORDS_A = ['casa', 'lar', 'familia', 'porto', 'sol', 'verde', 'mar', 'brisa'];
const CODE_WORDS_B = ['azul', 'claro', 'calmo', 'seguro', 'norte', 'pinho', 'valle', 'luz'];

function generateEasyVaultCode(): string {
  const a = CODE_WORDS_A[Math.floor(Math.random() * CODE_WORDS_A.length)];
  const b = CODE_WORDS_B[Math.floor(Math.random() * CODE_WORDS_B.length)];
  const num = Math.floor(100 + Math.random() * 900);
  return `${a}-${b}-${num}`;
}

function formatUiError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message.trim();
  if (msg.startsWith('{') && msg.includes('"error"')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error?.toLowerCase().includes('insufficient permissions')) {
        return 'Permissões insuficientes ao gravar o cofre. Atualize a página ou tente novamente dentro de instantes.';
      }
      return parsed.error || fallback;
    } catch {
      return fallback;
    }
  }
  return msg || fallback;
}

export const AuthOnboardingView: React.FC = () => {
  const {
    user,
    authReady,
    vaultLoading,
    userIndex,
    vault,
    isUnlocked,
    signInWithEmail,
    registerWithEmail,
    resetPasswordWithEmail,
    signOutUser,
    createFamilyVault,
    joinFamilyWithInvite,
    unlockVault,
    enterGuestDemo,
  } = useFamilyVault();

  // Step 1: Email / Password Login & Registration state
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'reset'>('login');
  const [accountName, setAccountName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authInfoMsg, setAuthInfoMsg] = useState('');

  // Step 2 & 3: Vault unlock / onboarding state
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [selectedProfile, setSelectedProfile] = useState<HouseholdProfileId>('couple');
  const [familyName, setFamilyName] = useState('');
  const [displayLabel, setDisplayLabel] = useState('');
  const [memberNamesInput, setMemberNamesInput] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [showVaultPass, setShowVaultPass] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [pendingInviteBanner, setPendingInviteBanner] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const urlInvite = params.get('invite')?.trim();
    if (urlInvite) {
      sessionStorage.setItem('famfinance_pending_invite', urlInvite);
      params.delete('invite');
      const nextSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
    const savedInvite = sessionStorage.getItem('famfinance_pending_invite')?.trim();
    if (savedInvite) {
      setInviteCode(savedInvite);
      setMode('join');
      setPendingInviteBanner(true);
    }
  }, []);

  useEffect(() => {
    setErrorMsg('');
    setAuthInfoMsg('');
  }, [user?.uid]);

  useEffect(() => {
    if (user?.displayName && !displayLabel) {
      const firstName = user.displayName.split(' ')[0]?.trim() ?? '';
      if (firstName) {
        setDisplayLabel(firstName);
      }
    }
  }, [user?.displayName, displayLabel]);

  if (!authReady || vaultLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FA] dark:bg-[#0B1320] p-6">
        <div className="w-full max-w-sm text-center space-y-4">
          <div className="flex justify-center">
            <BrandLogo size="md" />
          </div>
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#283E63] dark:border-slate-800 dark:border-t-[#7CE0BD]" />
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            A preparar cofre encriptado...
          </p>
        </div>
      </div>
    );
  }

  // Step 1: Not signed in yet -> Email & Password Login / Register
  if (!user) {
    const handleEmailAuth = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMsg('');
      setAuthInfoMsg('');

      const cleanEmail = email.trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setErrorMsg('Introduza um endereço de e-mail válido.');
        return;
      }

      if (authTab === 'reset') {
        setSubmitting(true);
        try {
          await resetPasswordWithEmail(cleanEmail);
          setAuthInfoMsg(
            'Se existir uma conta associada a este e-mail, enviámos uma ligação para redefinir a palavra-passe.'
          );
        } catch (err) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Não foi possível enviar o e-mail de recuperação.'
          );
        } finally {
          setSubmitting(false);
        }
        return;
      }

      if (authTab === 'register') {
        if (!accountName.trim()) {
          setErrorMsg('Introduza o seu nome.');
          return;
        }
        if (password.length < 8) {
          setErrorMsg('A palavra-passe da conta deve ter pelo menos 8 caracteres.');
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg('As palavras-passe introduzidas não coincidem.');
          return;
        }
      } else if (password.length < 6) {
        setErrorMsg('Introduza a palavra-passe da sua conta.');
        return;
      }

      setSubmitting(true);
      try {
        if (authTab === 'register') {
          await registerWithEmail(accountName, cleanEmail, password);
        } else {
          await signInWithEmail(cleanEmail, password);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Falha na autenticação.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#F4F7FA] dark:bg-[#0B1320] flex flex-col justify-between p-6 lg:p-12">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
          <BrandLogo size="lg" />
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => enterGuestDemo()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-3.5 py-2 text-xs font-semibold text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[40px] whitespace-nowrap"
            >
              <Compass className="h-3.5 w-3.5" />
              Experimentar sem Registo
            </button>
            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>
          </div>
        </header>

        <main className="mx-auto my-10 grid w-full max-w-5xl grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-semibold tracking-wide text-[#158060] dark:text-[#7CE0BD]">
              Finanças Partilhadas · Listas de Compras · Calendário Sincronizado
            </p>
            <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-[#162640] dark:text-white text-balance leading-[1.15]">
              Gestão familiar tranquila, segura e adaptável à sua casa.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Personalize nomes, categorias, listas e textos ao seu ritmo. Organize orçamento, compras e agenda entre telemóvel e computador com encriptação ponta a ponta e modo offline completo.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => enterGuestDemo()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#283E63]/25 dark:border-[#7CE0BD]/40 bg-white dark:bg-[#131E30] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[44px]"
              >
                <Compass className="h-4 w-4" />
                Explorar Demonstração Interativa (sem registo)
              </button>
              <div className="sm:hidden">
                <PWAInstallButton />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-5 border-t border-slate-200/80 dark:border-slate-800/80">
              <div className="space-y-2">
                <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#283E63]/10 dark:bg-[#283E63]/50 text-[#283E63] dark:text-[#7CE0BD]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-[#162640] dark:text-white">
                  Encriptação E2EE
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Chave AES-256-GCM derivada localmente; os dados viajam cifrados.
                </p>
              </div>
              <div className="space-y-2">
                <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#85D9BB]/25 dark:bg-[#7CE0BD]/15 text-[#158060] dark:text-[#7CE0BD]">
                  <WifiOff className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-[#162640] dark:text-white">
                  Modo Offline
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Consulte e registe despesas sem rede; sincroniza ao voltar online.
                </p>
              </div>
              <div className="space-y-2">
                <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400">
                  <Smartphone className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-[#162640] dark:text-white">
                  Web, Android & iOS
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Instalável no ecrã principal com alertas instantâneos entre membros.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131E30] p-8 shadow-xs">
              <div className="flex items-center justify-between">
                <BrandLogo size="sm" />
                <span className="text-[11px] font-medium text-[#158060] dark:text-[#7CE0BD]">
                  Passo 1 de 2 · Conta Pessoal
                </span>
              </div>

              {pendingInviteBanner && (
                <div className="mt-4 rounded-xl border border-[#85D9BB] bg-[#85D9BB]/15 dark:border-[#7CE0BD]/30 dark:bg-[#7CE0BD]/10 p-3 text-xs text-[#162640] dark:text-[#7CE0BD]">
                  Recebeu um convite familiar. Entre ou crie a sua conta pessoal abaixo para se juntar automaticamente.
                </div>
              )}

              <h2 className="mt-5 font-display text-xl font-semibold text-[#162640] dark:text-white">
                {authTab === 'register'
                  ? 'Criar Conta Pessoal'
                  : authTab === 'reset'
                  ? 'Recuperar Palavra-passe'
                  : 'Entrar na Sua Conta'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {authTab === 'register'
                  ? 'Primeiro crie o seu acesso pessoal. De seguida entra no cofre da família.'
                  : authTab === 'reset'
                  ? 'Indique o seu e-mail para receber uma ligação de recuperação.'
                  : 'Aceda com o seu e-mail e palavra-passe pessoal.'}
              </p>

              {authTab !== 'reset' && (
                <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setErrorMsg('');
                      setAuthInfoMsg('');
                    }}
                    className={`rounded-lg py-2 text-xs font-medium transition-colors ${
                      authTab === 'login'
                        ? 'bg-white dark:bg-[#0B1320] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Entrar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('register');
                      setErrorMsg('');
                      setAuthInfoMsg('');
                    }}
                    className={`rounded-lg py-2 text-xs font-medium transition-colors ${
                      authTab === 'register'
                        ? 'bg-white dark:bg-[#0B1320] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Criar Conta
                  </button>
                </div>
              )}

              <form onSubmit={handleEmailAuth} className="mt-5 space-y-4">
                {authTab === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      O seu nome
                    </label>
                    <input
                      type="text"
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="Ex: Ana Silva"
                      autoComplete="name"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
                      required
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Endereço de e-mail
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nome@exemplo.pt"
                      autoComplete="email"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
                      required
                    />
                  </div>
                </div>

                {authTab !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Palavra-passe
                      </label>
                      {authTab === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab('reset');
                            setErrorMsg('');
                            setAuthInfoMsg('');
                          }}
                          className="text-[11px] font-medium text-[#283E63] dark:text-[#7CE0BD] hover:underline"
                        >
                          Esqueceu-se?
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={authTab === 'register' ? 'Mínimo 8 caracteres' : '••••••••'}
                      autoComplete={authTab === 'register' ? 'new-password' : 'current-password'}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
                      required
                    />
                  </div>
                )}

                {authTab === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Confirmar palavra-passe
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a palavra-passe"
                      autoComplete="new-password"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
                      required
                    />
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300 break-words">
                    {errorMsg}
                  </div>
                )}

                {authInfoMsg && (
                  <div className="rounded-lg border border-[#85D9BB] bg-[#85D9BB]/15 dark:border-[#7CE0BD]/30 dark:bg-[#7CE0BD]/10 p-3 text-xs text-[#162640] dark:text-[#7CE0BD]">
                    {authInfoMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-5 py-3 text-sm font-medium text-white dark:text-[#0B1320] disabled:opacity-60 transition-colors min-h-[48px]"
                >
                  {authTab === 'register' ? (
                    <UserPlus className="h-4 w-4" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                  {submitting
                    ? 'A autenticar...'
                    : authTab === 'register'
                    ? 'Criar Conta'
                    : authTab === 'reset'
                    ? 'Enviar Ligação de Recuperação'
                    : 'Entrar'}
                </button>

                {authTab === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setErrorMsg('');
                      setAuthInfoMsg('');
                    }}
                    className="w-full text-center text-xs font-medium text-slate-500 hover:text-[#283E63] dark:text-slate-400 dark:hover:text-white"
                  >
                    Voltar ao início de sessão
                  </button>
                )}
              </form>

              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Cada membro utiliza o seu e-mail e palavra-passe pessoal, desbloqueando o cofre com a chave secreta partilhada.
              </p>
            </div>
          </div>
        </main>

        <footer className="mx-auto w-full max-w-5xl text-xs text-slate-400 dark:text-slate-500">
          Family Finance · Gestão Familiar Privada & Encriptada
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
      <div className="min-h-screen bg-[#F4F7FA] dark:bg-[#0B1320] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131E30] p-8 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={signOutUser}
              className="text-xs text-slate-500 hover:text-[#283E63] dark:hover:text-white"
            >
              Sair
            </button>
            <BrandLogo size="sm" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-semibold text-[#162640] dark:text-white">
            Desbloquear Cofre Familiar
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            {vault.name} · <span className="font-medium text-slate-800 dark:text-slate-200">{user.email}</span>
          </p>
          <p className="mt-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Introduza o <strong>Código Secreto do Cofre</strong> definido quando criou a família (este código é diferente da sua password de e-mail).
          </p>

          <form onSubmit={handleUnlock} className="mt-5 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Código Secreto do Cofre
                </label>
                <button
                  type="button"
                  onClick={() => setShowVaultPass((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#283E63] dark:text-[#7CE0BD] hover:underline"
                >
                  {showVaultPass ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  {showVaultPass ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
              <input
                type={showVaultPass ? 'text' : 'password'}
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Ex: casa-azul-428"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
                required
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#283E63] focus:ring-[#283E63]"
              />
              <span>
                Manter desbloqueado neste dispositivo (não volta a pedir neste browser e funciona offline)
              </span>
            </label>

            {errorMsg && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300 break-words">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] py-3 text-sm font-medium text-white dark:text-[#0B1320] disabled:opacity-60 transition-colors min-h-[44px]"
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

    const trimmedDisplay = displayLabel.trim() || 'Titular 1';

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const parsedMembers = memberNamesInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        const combinedMembers =
          parsedMembers.length > 0
            ? [trimmedDisplay, ...parsedMembers]
            : buildProfileDefaultMembers(selectedProfile, trimmedDisplay);

        const customSettings = buildDefaultFamilySettings({
          profile: selectedProfile,
          customMemberNames: combinedMembers,
          primaryMemberName: trimmedDisplay,
          categoriesVerified: true,
        });

        customSettings.members = buildMembersFromNames(combinedMembers);

        await createFamilyVault({
          familyName: familyName.trim() || 'O Nosso Lar',
          displayLabel: trimmedDisplay,
          passphrase,
          seed2026Pdf: false,
          rememberDevice,
          customSettings,
        });
      } else {
        await joinFamilyWithInvite({
          inviteCode,
          displayLabel: trimmedDisplay,
          passphrase,
          rememberDevice,
        });
        sessionStorage.removeItem('famfinance_pending_invite');
      }
    } catch (err) {
      setErrorMsg(formatUiError(err, 'Não foi possível concluir a configuração.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] dark:bg-[#0B1320] flex items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131E30] p-8 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={signOutUser}
            className="text-xs text-slate-500 hover:text-[#283E63] dark:hover:text-white truncate"
          >
            Sair ({user.displayName || user.email})
          </button>
          <BrandLogo size="sm" />
        </div>

        <p className="mt-5 text-xs font-semibold text-[#158060] dark:text-[#7CE0BD]">
          Passo 2 de 2 · Último passo antes de entrar
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-[#162640] dark:text-white">
          Configurar Espaço Familiar
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Entra logo no painel principal. As categorias já vêm preparadas e poderá carregá-las com dados de exemplo em 1 clique se quiser experimentar primeiro.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setErrorMsg('');
            }}
            className={`rounded-lg py-2 text-xs font-medium transition-colors ${
              mode === 'create'
                ? 'bg-white dark:bg-[#0B1320] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Criar Novo Cofre
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setErrorMsg('');
            }}
            className={`rounded-lg py-2 text-xs font-medium transition-colors ${
              mode === 'join'
                ? 'bg-white dark:bg-[#0B1320] text-[#283E63] dark:text-[#7CE0BD] shadow-xs font-semibold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Entrar com Convite
          </button>
        </div>

        <form onSubmit={handleCreateOrJoin} className="mt-5 space-y-4">
          {mode === 'create' ? (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Perfil Inicial (1 toque)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {HOUSEHOLD_PROFILES.map((profile) => {
                    const active = selectedProfile === profile.id;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => setSelectedProfile(profile.id)}
                        className={`text-left rounded-xl border p-2.5 transition-colors ${
                          active
                            ? 'border-[#283E63] dark:border-[#7CE0BD] bg-[#283E63]/8 dark:bg-[#7CE0BD]/12'
                            : 'border-slate-200 dark:border-slate-800 bg-[#F4F7FA]/70 dark:bg-[#0B1320]/70 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <p
                          className={`text-xs font-semibold ${
                            active
                              ? 'text-[#283E63] dark:text-[#7CE0BD]'
                              : 'text-[#162640] dark:text-white'
                          }`}
                        >
                          {profile.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {profile.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Nome do Agregado / Espaço
                </label>
                <input
                  type="text"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="Ex: Família Silva ou Casa Lisboa"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
                  required
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Código de Convite
              </label>
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="inv_fam_..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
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
              placeholder="Ex: Ana ou João"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
              required
            />
          </div>

          {mode === 'create' && selectedProfile !== 'individual' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Outros membros da família (opcional, separados por vírgula)
              </label>
              <input
                type="text"
                value={memberNamesInput}
                onChange={(e) => setMemberNamesInput(e.target.value)}
                placeholder={
                  selectedProfile === 'family'
                    ? 'Ex: Maria, Sofia, Família'
                    : 'Ex: Maria, Família'
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
              />
            </div>
          )}

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA]/80 dark:bg-[#0B1320]/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#162640] dark:text-white">
                  Código Secreto do Cofre (Encriptação)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Diferente da password de e-mail: serve para encriptar os dados e partilhar o acesso com o seu cônjuge.
                </p>
              </div>
              {mode === 'create' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const generated = generateEasyVaultCode();
                      setPassphrase(generated);
                      setConfirmPassphrase(generated);
                      setShowVaultPass(true);
                      setCopiedCode(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-1.5 text-[11px] font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Sparkles className="h-3 w-3" />
                    Gerar código fácil
                  </button>
                  {passphrase && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(passphrase);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 2500);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      {copiedCode ? <Check className="h-3 w-3 text-[#158060]" /> : <Copy className="h-3 w-3" />}
                      {copiedCode ? 'Copiado' : 'Copiar'}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Código do cofre
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowVaultPass((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#283E63] dark:text-[#7CE0BD] hover:underline"
                  >
                    {showVaultPass ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {showVaultPass ? 'Ocultar' : 'Ver'}
                  </button>
                </div>
                <input
                  type={showVaultPass ? 'text' : 'password'}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Ex: casa-azul-428"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
                  required
                />
              </div>
              {mode === 'create' && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Confirmar código
                  </label>
                  <input
                    type={showVaultPass ? 'text' : 'password'}
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                    placeholder="Repita o código"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#283E63] dark:focus:border-[#7CE0BD] focus:outline-none"
                    required
                  />
                </div>
              )}
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#283E63] focus:ring-[#283E63]"
            />
            <span>
              Memorizar código neste dispositivo (entra direto da próxima vez e funciona offline)
            </span>
          </label>

          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300 break-words">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] py-3 text-sm font-medium text-white dark:text-[#0B1320] disabled:opacity-60 transition-colors min-h-[48px]"
          >
            {mode === 'create' ? <ShieldCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            {submitting
              ? 'A encriptar e sincronizar...'
              : mode === 'create'
              ? 'Criar Cofre Familiar'
              : 'Associar-me ao Cofre'}
          </button>
        </form>
      </div>
    </div>
  );
};
