import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-sm px-3 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 shadow-sm"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
      <span>Modo Offline · Alterações guardadas localmente</span>
    </div>
  );
};
