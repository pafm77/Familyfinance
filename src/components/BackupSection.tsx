import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Check,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import {
  exportFamilyBackupExcel,
  exportFamilyBackupJson,
  parseFamilyBackupJson,
  type FamilyBackupPayload,
} from '@/src/lib/backup';

export const BackupSection: React.FC = () => {
  const {
    vault,
    familySettings,
    ledgerEntries,
    recurringRules,
    shoppingItems,
    calendarEvents,
    restoreFamilyBackup,
  } = useFamilyVault();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingBackup, setPendingBackup] = useState<FamilyBackupPayload | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!vault) return null;

  const handleExportJson = () => {
    setErrorMsg('');
    exportFamilyBackupJson({
      vaultName: vault.name,
      emergencyFundTargetMonths: vault.emergencyFundTargetMonths,
      familySettings,
      ledgerEntries,
      recurringRules,
      shoppingItems,
      calendarEvents,
    });
    setSuccessMsg('Cópia de segurança completa (JSON) transferida.');
    setTimeout(() => setSuccessMsg(''), 5000);
  };

  const handleExportExcel = () => {
    setErrorMsg('');
    exportFamilyBackupExcel({
      vaultName: vault.name,
      familySettings,
      ledgerEntries,
      recurringRules,
      shoppingItems,
      calendarEvents,
    });
    setSuccessMsg('Folha Excel completa (.xlsx) transferida com todas as abas.');
    setTimeout(() => setSuccessMsg(''), 5000);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setSuccessMsg('');
    try {
      const text = await file.text();
      const parsed = parseFamilyBackupJson(text);
      setPendingBackup(parsed);
    } catch (err) {
      setPendingBackup(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível ler o ficheiro de backup.'
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup) return;
    setRestoring(true);
    setErrorMsg('');
    try {
      const stats = await restoreFamilyBackup(pendingBackup);
      setPendingBackup(null);
      setSuccessMsg(
        `Restauro concluído: ${stats.ledgerCount} lançamentos, ${stats.recurringCount} recorrentes, ${stats.shoppingCount} artigos de compras e ${stats.eventCount} eventos.`
      );
      setTimeout(() => setSuccessMsg(''), 7000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao restaurar cópia de segurança.'
      );
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-6 space-y-5">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#162640] dark:text-white">
            Cópia de Segurança Completa da Família
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Exporte todos os lançamentos, recorrentes, listas de compras, calendário, histórico de preços e definições num ficheiro único (para arquivo, Excel ou restauro total).
          </p>
        </div>
        <Archive className="h-5 w-5 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
      </div>

      {/* Summary counts */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
        {[
          { label: 'Lançamentos', value: ledgerEntries.length },
          { label: 'Recorrentes', value: recurringRules.length },
          { label: 'Compras', value: shoppingItems.length },
          { label: 'Eventos', value: calendarEvents.length },
          { label: 'Preços', value: (familySettings.priceHistory ?? []).length },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5"
          >
            <p className="font-mono text-base font-semibold text-[#162640] dark:text-white tabular-nums">
              {stat.value}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center gap-2 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2.5 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[42px]"
        >
          <Download className="h-4 w-4" />
          Exportar Backup Completo (JSON)
        </button>

        <button
          type="button"
          onClick={handleExportExcel}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A2840] hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-[#162640] dark:text-slate-100 min-h-[42px]"
        >
          <FileSpreadsheet className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD]" />
          Exportar Tudo para Excel (.xlsx)
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={restoring}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[42px]"
        >
          <Upload className="h-4 w-4" />
          Restaurar Backup (JSON)
        </button>
      </div>

      <p className="text-[11px] text-slate-400 dark:text-slate-500">
        Nota: o ficheiro exportado contém os dados da família em formato legível para poder abri-lo ou restaurá-lo facilmente; guarde-o num local privado.
      </p>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#85D9BB] dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 px-4 py-3 text-xs font-medium text-[#162640] dark:text-[#7CE0BD]">
          <Check className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {pendingBackup && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#162640] dark:text-white">
              Confirmar restauro de “{pendingBackup.vaultName}”
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              Backup de {new Date(pendingBackup.exportedAt).toLocaleString('pt-PT')} ·{' '}
              {pendingBackup.ledgerEntries.length} lançamentos, {pendingBackup.recurringRules.length} recorrentes,{' '}
              {pendingBackup.shoppingItems.length} artigos de compras e {pendingBackup.calendarEvents.length} eventos.
            </p>
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              Atenção: este restauro substitui os registos atuais do agregado pelos dados deste ficheiro.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleConfirmRestore}
              disabled={restoring}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[38px] disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              {restoring ? 'A restaurar...' : 'Confirmar Restauro'}
            </button>
            <button
              type="button"
              onClick={() => setPendingBackup(null)}
              disabled={restoring}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[38px]"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
