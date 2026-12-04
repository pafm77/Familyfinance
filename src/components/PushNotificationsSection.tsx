import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BellOff,
  BellRing,
  Check,
  Copy,
  KeyRound,
  Send,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Dispositivo';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone/.test(ua)) return 'iPhone';
  if (/ipad/.test(ua)) return 'iPad';
  if (/android/.test(ua)) return 'Telemóvel Android';
  if (/macintosh|mac os/.test(ua)) return 'Mac';
  if (/windows/.test(ua)) return 'Windows';
  return 'Navegador';
}

export const PushNotificationsSection: React.FC = () => {
  const {
    user,
    isGuestDemo,
    exitGuestDemo,
    familySettings,
    savePushSubscription,
    removePushSubscription,
  } = useFamilyVault();

  const [configLoaded, setConfigLoaded] = useState(false);
  const [pushConfigured, setPushConfigured] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);

  const [generatedKeys, setGeneratedKeys] = useState<{
    publicKey: string;
    privateKey: string;
  } | null>(null);
  const [generatingKeys, setGeneratingKeys] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'pub' | 'priv' | null>(null);

  const [deviceLabel, setDeviceLabel] = useState(() => detectDeviceLabel());
  const [activeEndpoint, setActiveEndpoint] = useState<string>('');
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const pushSupported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;

  const isIOS =
    typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);

  useEffect(() => {
    let active = true;
    fetch('/api/push/config')
      .then((res) => res.json())
      .then((data: { configured?: boolean; publicKey?: string | null }) => {
        if (!active) return;
        setPushConfigured(Boolean(data.configured && data.publicKey));
        setVapidPublicKey(data.publicKey ?? null);
        setConfigLoaded(true);
      })
      .catch(() => {
        if (active) setConfigLoaded(true);
      });

    if (pushSupported) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.pushManager?.getSubscription())
        .then((sub) => {
          if (active && sub) {
            setActiveEndpoint(sub.endpoint);
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [pushSupported]);

  const enrolledDevices = familySettings.pushSubscriptions ?? [];
  const isThisDeviceActive = Boolean(
    activeEndpoint && enrolledDevices.some((d) => d.endpoint === activeEndpoint)
  );

  const handleGenerateVapid = async () => {
    if (!user) return;
    setGeneratingKeys(true);
    setErrorMsg('');
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/push/generate-vapid', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await res.json()) as {
        publicKey?: string;
        privateKey?: string;
        error?: string;
      };
      if (!res.ok || !data.publicKey || !data.privateKey) {
        setErrorMsg(data.error || 'Não foi possível gerar as chaves.');
        return;
      }
      setGeneratedKeys({ publicKey: data.publicKey, privateKey: data.privateKey });
    } catch {
      setErrorMsg('Erro ao contactar o servidor para gerar as chaves.');
    } finally {
      setGeneratingKeys(false);
    }
  };

  const handleSubscribeDevice = async () => {
    if (!pushSupported || !vapidPublicKey) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');

    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        setErrorMsg(
          'As notificações foram bloqueadas no navegador. Ative a permissão nas definições do site para receber alertas.'
        );
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const jsonSub = sub.toJSON();
      const p256dh = jsonSub.keys?.p256dh ?? '';
      const auth = jsonSub.keys?.auth ?? '';
      if (!sub.endpoint || !p256dh || !auth) {
        setErrorMsg('O navegador não devolveu chaves Web Push válidas.');
        return;
      }

      await savePushSubscription({
        deviceLabel: deviceLabel.trim() || detectDeviceLabel(),
        endpoint: sub.endpoint,
        keys: { p256dh, auth },
      });
      setActiveEndpoint(sub.endpoint);
      setStatusMsg(
        'Notificações Push ativadas! Este dispositivo passa a receber alertas familiares mesmo com a aplicação fechada.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível subscrever este dispositivo às notificações push.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUnsubscribeDevice = async () => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      if (pushSupported) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager?.getSubscription();
        if (sub) {
          await sub.unsubscribe();
          await removePushSubscription(sub.endpoint);
        } else if (activeEndpoint) {
          await removePushSubscription(activeEndpoint);
        }
      }
      setActiveEndpoint('');
      setStatusMsg('Notificações Push desativadas neste dispositivo.');
    } catch {
      setErrorMsg('Não foi possível desativar a subscrição neste dispositivo.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestPush = async (delaySeconds: number) => {
    if (!user || !pushSupported) return;
    setTesting(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!sub) {
        setErrorMsg('Ative primeiro as notificações Push neste dispositivo.');
        return;
      }
      const jsonSub = sub.toJSON();
      const idToken = await user.getIdToken();
      const res = await fetch('/api/push/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          subscription: {
            endpoint: sub.endpoint,
            keys: jsonSub.keys,
          },
          delaySeconds,
        }),
      });
      const data = (await res.json()) as {
        scheduled?: boolean;
        sent?: boolean;
        expired?: boolean;
        error?: string;
      };
      if (!res.ok) {
        if (data.expired) {
          await removePushSubscription(sub.endpoint);
          await sub.unsubscribe();
          setActiveEndpoint('');
        }
        setErrorMsg(data.error || 'Erro ao enviar notificação de teste.');
        return;
      }

      setStatusMsg(
        delaySeconds > 0
          ? `Notificação agendada para daqui a ${delaySeconds} segundos — já pode fechar a app ou bloquear o ecrã para testar!`
          : 'Notificação push de teste enviada!'
      );
    } catch {
      setErrorMsg('Falha ao contactar o servidor para testar a notificação.');
    } finally {
      setTesting(false);
    }
  };

  const copySecretValue = async (val: string, kind: 'pub' | 'priv') => {
    await navigator.clipboard.writeText(val);
    setCopiedKey(kind);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-5">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#162640] dark:text-white">
            Notificações Push no Telemóvel (App Fechada)
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            100% gratuito via protocolo Web Push padrão. Quando outro membro da família adiciona compras, lançamentos ou eventos, recebe o aviso no telemóvel mesmo com a aplicação fechada.
          </p>
        </div>
        <BellRing className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
      </div>

      {isIOS && !isStandalone && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-300">
          <Smartphone className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            No iPhone/iPad (iOS 16.4+), toque primeiro em <strong>Partilhar &gt; Adicionar ao ecrã principal</strong> e abra a aplicação a partir desse ícone para poder receber notificações com a app fechada.
          </span>
        </div>
      )}

      {isGuestDemo ? (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Crie uma conta gratuita para associar o seu telemóvel e receber notificações Push entre membros da família.
          </p>
          <button
            type="button"
            onClick={exitGuestDemo}
            className="inline-flex items-center justify-center rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] shrink-0 min-h-[38px]"
          >
            Criar Conta Grátis
          </button>
        </div>
      ) : !configLoaded ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          A verificar estado das notificações Push no servidor...
        </p>
      ) : !pushConfigured ? (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] p-4 space-y-3">
          <div className="flex items-start gap-2">
            <KeyRound className="h-4 w-4 text-[#283E63] dark:text-[#7CE0BD] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-[#162640] dark:text-white">
                Falta apenas 1 passo gratuito para ativar o Push em background
              </p>
              <p>
                Gere abaixo um par de chaves Web Push (VAPID) gratuitas e cole-as em <strong>Settings &gt; Secrets</strong> com os nomes <code className="font-mono">VAPID_PUBLIC_KEY</code> e <code className="font-mono">VAPID_PRIVATE_KEY</code>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateVapid}
            disabled={generatingKeys}
            className="inline-flex items-center gap-2 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[40px] disabled:opacity-60"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {generatingKeys ? 'A gerar chaves...' : 'Gerar Chaves Push Gratuitas (VAPID)'}
          </button>

          {generatedKeys && (
            <div className="space-y-2.5 pt-2">
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#158060] dark:text-[#7CE0BD]">
                    VAPID_PUBLIC_KEY
                  </span>
                  <button
                    type="button"
                    onClick={() => copySecretValue(generatedKeys.publicKey, 'pub')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#283E63] dark:text-[#7CE0BD]"
                  >
                    {copiedKey === 'pub' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'pub' ? 'Copiada' : 'Copiar'}
                  </button>
                </div>
                <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
                  {generatedKeys.publicKey}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                    VAPID_PRIVATE_KEY
                  </span>
                  <button
                    type="button"
                    onClick={() => copySecretValue(generatedKeys.privateKey, 'priv')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#283E63] dark:text-[#7CE0BD]"
                  >
                    {copiedKey === 'priv' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'priv' ? 'Copiada' : 'Copiar'}
                  </button>
                </div>
                <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
                  {generatedKeys.privateKey}
                </p>
              </div>
            </div>
          )}
        </div>
      ) : !pushSupported ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Este navegador não suporta notificações Web Push em segundo plano.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Nome deste dispositivo
              </label>
              <input
                type="text"
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="Ex: Telemóvel do Pedro"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white min-h-[40px]"
              />
            </div>

            {!isThisDeviceActive ? (
              <button
                type="button"
                onClick={handleSubscribeDevice}
                disabled={busy || permission === 'denied'}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#158060] hover:bg-[#11694F] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[40px] disabled:opacity-60"
              >
                <BellRing className="h-4 w-4" />
                {busy ? 'A ativar...' : 'Ativar Push neste Telemóvel'}
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleTestPush(5)}
                  disabled={testing || busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[40px] disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {testing ? 'A enviar...' : 'Testar c/ App Fechada (5s)'}
                </button>
                <button
                  type="button"
                  onClick={handleUnsubscribeDevice}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                >
                  <BellOff className="h-3.5 w-3.5" />
                  Desativar
                </button>
              </div>
            )}
          </div>

          {enrolledDevices.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/70">
              {enrolledDevices.map((dev) => (
                <div
                  key={dev.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#162640] dark:text-white truncate">
                      {dev.deviceLabel}
                      {dev.endpoint === activeEndpoint && (
                        <span className="ml-2 text-[11px] font-semibold text-[#158060] dark:text-[#7CE0BD]">
                          · Este dispositivo
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      Ativado em {new Date(dev.updatedAtMs).toLocaleDateString('pt-PT')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePushSubscription(dev.endpoint)}
                    aria-label={`Remover dispositivo ${dev.deviceLabel}`}
                    className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-[#85D9BB] dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 px-4 py-3 text-xs font-medium text-[#162640] dark:text-[#7CE0BD]">
          <Check className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}
    </div>
  );
};
