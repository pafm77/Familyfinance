import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '@/src/hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="w-full lg:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-[#283E63]/20 dark:border-[#7CE0BD]/30 bg-[#85D9BB]/20 dark:bg-[#7CE0BD]/10 px-3 py-2 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-[#85D9BB]/35 dark:hover:bg-[#7CE0BD]/20 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Download className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD]" />
        Instalar App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full lg:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-[#283E63]/20 dark:border-[#7CE0BD]/30 bg-[#85D9BB]/20 dark:bg-[#7CE0BD]/10 px-3 py-2 text-xs font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-[#85D9BB]/35 dark:hover:bg-[#7CE0BD]/20 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Smartphone className="h-3.5 w-3.5 text-[#158060] dark:text-[#7CE0BD]" />
          Instalar iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#162640] dark:text-white">
                  Instalar no iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fechar"
                  className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-[#283E63] dark:text-[#7CE0BD]">1.</span>
                  <span>
                    Toque no botão <strong className="inline-flex items-center gap-1 text-slate-900 dark:text-white">Partilhar <Share className="h-3.5 w-3.5" /></strong> na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-[#283E63] dark:text-[#7CE0BD]">2.</span>
                  <span>
                    Deslize para baixo e toque em <strong className="text-slate-900 dark:text-white">Adicionar ao ecrã principal</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-[#283E63] dark:text-[#7CE0BD]">3.</span>
                  <span>
                    Confirme em <strong className="text-slate-900 dark:text-white">Adicionar</strong> para usar em ecrã completo e modo offline.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] py-2.5 text-sm font-medium text-white dark:text-[#0B1320] transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
