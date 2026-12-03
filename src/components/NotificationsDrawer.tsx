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
    if (kind === 'compras') return <ShoppingCart className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
    if (kind === 'calendario') return <Calendar className="h-4 w-4 text-rose-600 dark:text-rose-400" />;
    if (kind === 'alerta') return <ShieldAlert className="h-4 w-4 text-[#283E63] dark:text-[#7FA6DE]" />;
    return <Bell className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD]" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-[#131E30] border-l border-slate-200 dark:border-slate-800 h-full flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h2 className="font-display text-base font-semibold text-[#162640] dark:text-white">
              Notificações
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Atividade familiar em tempo real
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-[#85D9BB]/20 dark:hover:bg-[#7CE0BD]/10"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Marcar lidas
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar notificações"
              className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {notifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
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
                  className={`w-full text-left px-6 py-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50 ${
                    !isRead ? 'bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 shrink-0">{iconForKind(n.kind)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-[#162640] dark:text-white truncate">
                          {n.title}
                        </p>
                        {!isRead && (
                          <span className="text-[11px] font-semibold text-[#158060] dark:text-[#7CE0BD] shrink-0">
                            Nova
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {n.message}
                      </p>
                      <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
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
