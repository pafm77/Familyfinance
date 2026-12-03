import React from 'react';
import { Bell, Calendar, CheckCheck, ShoppingCart, ShieldAlert, X } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({ open, onClose }) => {
  const { user, notifications, markNotificationRead, markAllNotificationsRead } = useFamilyVault();

  if (!open) return null;

  const iconForKind = (kind: string) => {
    if (kind === 'compras') return <ShoppingCart className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />;
    if (kind === 'calendario') return <Calendar className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />;
    if (kind === 'alerta') return <ShieldAlert className="h-4 w-4 text-amber-700 dark:text-amber-400" />;
    return <Bell className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-[#111113] border-l border-zinc-200 dark:border-zinc-800 h-full flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 dark:border-zinc-800/80">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
              Notificações
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Atividade familiar em tempo real
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Marcar lidas
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar notificações"
              className="p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {notifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Sem notificações registadas.
            </div>
          ) : (
            notifications.map((n) => {
              const isRead = user ? n.readByUids.includes(user.uid) : true;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => markNotificationRead(n.id)}
                  className={`w-full text-left px-6 py-4 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60 ${
                    !isRead ? 'bg-zinc-50 dark:bg-zinc-900/40' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 shrink-0">{iconForKind(n.kind)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-zinc-950 dark:text-white truncate">
                          {n.title}
                        </p>
                        {!isRead && (
                          <span className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 shrink-0">
                            Nova
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {n.message}
                      </p>
                      <p className="mt-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                        {n.authorLabel} · {new Date(n.createdAtMs).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
