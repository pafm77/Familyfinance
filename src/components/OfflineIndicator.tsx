import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-white/95 dark:bg-[#131E30]/95 backdrop-blur-sm px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 shadow-sm"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
      <span>Modo Offline · Alterações guardadas localmente</span>
    </div>
  );
};
