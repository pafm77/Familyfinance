import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { useFamilyVault, type BatchLedgerImportItem } from '@/src/context/FamilyVaultContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import { formatEuro } from '@/src/lib/analytics';
import {
  parseBudgetRows,
  readSpreadsheetFile,
  type ParsedSheetResult,
  type ParsedWorkbookData,
} from '@/src/lib/excelImporter';
import type { LedgerGroup } from '@/src/types/family';

interface ExcelImportModalProps {
  open: boolean;
  onClose: () => void;
  selectedYear: number;
  selectedMonth: number;
  onImportSuccess: (count: number, targetYear: number, firstMonth?: number) => void;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  open,
  onClose,
  selectedYear,
  selectedMonth,
  onImportSuccess,
}) => {
  const {
    user,
    userIndex,
    members,
    familySettings,
    saveFamilySettings,
    importLedgerEntriesBatch,
  } = useFamilyVault();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [workbook, setWorkbook] = useState<ParsedWorkbookData | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [targetYear, setTargetYear] = useState<number>(selectedYear);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [addNewCategories, setAddNewCategories] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [parsing, setParsing] = useState<boolean>(false);
  const [importing, setImporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const ownerMemberName =
    members.find((m) => m.uid === user?.uid)?.displayLabel?.trim() ||
    userIndex?.displayLabel?.trim() ||
    user?.displayName?.split(' ')[0]?.trim() ||
    '';

  const defaultMemberName =
    familySettings.members.find(
      (m) => m.name.trim().toLowerCase() === 'família' || m.name.trim().toLowerCase() === 'familia'
    )?.name ??
    (ownerMemberName || familySettings.members[0]?.name || 'Família');
  const [selectedMember, setSelectedMember] = useState<string>(defaultMemberName);

  const parsedResult: ParsedSheetResult | null = useMemo(() => {
    if (!workbook || !selectedSheet) return null;
    const rows = workbook.rowsBySheet[selectedSheet];
    if (!rows) return null;
    return parseBudgetRows(selectedSheet, rows, familySettings.categories, selectedMonth);
  }, [workbook, selectedSheet, familySettings.categories, selectedMonth]);

  const newCategoriesCount = useMemo(() => {
    if (!parsedResult) return 0;
    return (
      parsedResult.newCategoriesByGroup.R.length +
      parsedResult.newCategoriesByGroup.D1.length +
      parsedResult.newCategoriesByGroup.D2.length +
      parsedResult.newCategoriesByGroup.RESERVA.length
    );
  }, [parsedResult]);

  const memberOptions = useMemo(() => {
    const names: string[] = [];
    const pushUnique = (raw?: string) => {
      const clean = raw?.trim();
      if (!clean) return;
      if (!names.some((n) => n.toLowerCase() === clean.toLowerCase())) {
        names.push(clean);
      }
    };
    for (const m of familySettings.members) pushUnique(m.name);
    pushUnique(ownerMemberName);
    for (const vm of members) pushUnique(vm.displayLabel);
    return names.length > 0 ? names : ['Família'];
  }, [familySettings.members, ownerMemberName, members]);

  if (!open) return null;

  const resetState = () => {
    setWorkbook(null);
    setSelectedSheet('');
    setErrorMsg('');
    setParsing(false);
    setImporting(false);
  };

  const handleClose = () => {
    if (importing) return;
    resetState();
    onClose();
  };

  const processFile = async (file: File) => {
    setParsing(true);
    setErrorMsg('');
    try {
      const wb = await readSpreadsheetFile(file);
      if (wb.sheetNames.length === 0) {
        setErrorMsg('O ficheiro selecionado não contém folhas de cálculo.');
        setWorkbook(null);
        return;
      }

      // Auto-pick first sheet that contains parsed budget entries
      let bestSheet = wb.sheetNames[0];
      let bestResult = parseBudgetRows(
        bestSheet,
        wb.rowsBySheet[bestSheet] ?? [],
        familySettings.categories,
        selectedMonth
      );

      for (const name of wb.sheetNames) {
        const res = parseBudgetRows(
          name,
          wb.rowsBySheet[name] ?? [],
          familySettings.categories,
          selectedMonth
        );
        if (res.entries.length > bestResult.entries.length) {
          bestSheet = name;
          bestResult = res;
        }
      }

      setWorkbook(wb);
      setSelectedSheet(bestSheet);
      if (bestResult.detectedYear) {
        setTargetYear(bestResult.detectedYear);
      } else {
        setTargetYear(selectedYear);
      }
    } catch {
      setErrorMsg(
        'Não foi possível ler este ficheiro. Certifique-se de que é um Excel (.xlsx, .xls) ou CSV válido.'
      );
      setWorkbook(null);
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const handleConfirmImport = async () => {
    if (!parsedResult || parsedResult.entries.length === 0) return;
    setImporting(true);
    setErrorMsg('');

    try {
      // 1. Add newly discovered categories to settings if requested
      if (addNewCategories && newCategoriesCount > 0) {
        const nextCategories = {
          R: [...familySettings.categories.R],
          D1: [...familySettings.categories.D1],
          D2: [...familySettings.categories.D2],
          RESERVA: [...familySettings.categories.RESERVA],
        };
        for (const grp of ['R', 'D1', 'D2', 'RESERVA'] as const) {
          for (const newCat of parsedResult.newCategoriesByGroup[grp]) {
            if (!nextCategories[grp].some((c) => c.toLowerCase() === newCat.toLowerCase())) {
              nextCategories[grp].push(newCat);
            }
          }
        }
        await saveFamilySettings({
          ...familySettings,
          categories: nextCategories,
        });
      }

      // 2. Build encrypted batch items
      const batchItems: BatchLedgerImportItem[] = parsedResult.entries.map((entry) => ({
        year: targetYear,
        month: entry.month,
        group: entry.group,
        payload: {
          category: entry.category,
          amount: entry.amount,
          member: entry.member || selectedMember,
          notes: entry.notes || `Importado de ${workbook?.fileName ?? 'Excel'}`,
        },
      }));

      const count = await importLedgerEntriesBatch(batchItems, {
        replaceYear: importMode === 'replace' ? targetYear : undefined,
      });

      const firstMonth = parsedResult.activeMonths[0];
      resetState();
      onImportSuccess(count, targetYear, firstMonth);
      onClose();
    } catch {
      setErrorMsg('Ocorreu um erro ao guardar os lançamentos no cofre encriptado.');
    } finally {
      setImporting(false);
    }
  };

  const groupLabel: Record<LedgerGroup, string> = {
    R: 'Receita (R)',
    D1: 'Essencial (D1)',
    D2: 'Não Essencial (D2)',
    RESERVA: 'Reserva',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1320]/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div className="flex items-start gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-[#158060] dark:text-[#7CE0BD] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[#162640] dark:text-white">
                Importar Excel / CSV com Valores
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Carregue um ficheiro <strong>.xlsx</strong>, <strong>.xls</strong> ou <strong>.csv</strong> (como o orçamento anual de 12 meses) para importar automaticamente para o cofre encriptado.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar janela de importação"
            className="p-2 text-slate-400 hover:text-[#162640] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border border-dashed p-6 text-center transition-colors ${
            isDragging
              ? 'border-[#158060] dark:border-[#7CE0BD] bg-[#85D9BB]/10 dark:bg-[#7CE0BD]/10'
              : 'border-slate-300 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.ods"
            onChange={handleFileChange}
            className="hidden"
          />
          <Upload className="mx-auto h-6 w-6 text-[#283E63] dark:text-[#7CE0BD]" />
          <p className="mt-2 text-xs font-medium text-[#162640] dark:text-white">
            {workbook
              ? `Ficheiro carregado: ${workbook.fileName}`
              : 'Arraste o ficheiro Excel ou CSV para aqui'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Suporta a matriz mensal completa (Jan–Dez) e tabelas de lançamentos exportadas.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={parsing || importing}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-4 py-2 text-xs font-semibold text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
          >
            {parsing ? 'A ler ficheiro...' : workbook ? 'Escolher Outro Ficheiro' : 'Selecionar Ficheiro'}
          </button>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Configuration + Preview */}
        {workbook && parsedResult && (
          <div className="space-y-4">
            {/* Options Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {workbook.sheetNames.length > 1 && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Folha do Excel
                  </label>
                  <select
                    value={selectedSheet}
                    onChange={(e) => setSelectedSheet(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white"
                  >
                    {workbook.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Ano de Destino
                </label>
                <input
                  type="number"
                  min={2020}
                  max={2040}
                  value={targetYear}
                  onChange={(e) => setTargetYear(Number(e.target.value) || selectedYear)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs font-mono text-[#162640] dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Membro por Omissão
                </label>
                <select
                  value={selectedMember}
                  onChange={(e) => setSelectedMember(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white"
                >
                  {memberOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className={workbook.sheetNames.length > 1 ? 'sm:col-span-3' : ''}>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Modo de Importação
                </label>
                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as 'append' | 'replace')}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white"
                >
                  <option value="append">Adicionar aos valores existentes</option>
                  <option value="replace">Substituir valores de {targetYear}</option>
                </select>
              </div>
            </div>

            {parsedResult.entries.length === 0 ? (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/20 p-4 text-xs text-amber-800 dark:text-amber-300">
                Não foram detetados valores numéricos preenchidos nesta folha. Verifique se selecionou a folha correta ou se os meses têm valores superiores a zero.
              </div>
            ) : (
              <>
                {/* Summary Band */}
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320]">
                  <div className="p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Receitas (R)</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-[#158060] dark:text-[#7CE0BD] tabular-nums">
                      {formatEuro(parsedResult.totalsByGroup.R)}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Essenciais (D1)</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-[#283E63] dark:text-[#7FA6DE] tabular-nums">
                      {formatEuro(parsedResult.totalsByGroup.D1)}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Não Essenciais (D2)</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                      {formatEuro(parsedResult.totalsByGroup.D2)}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Reservas</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
                      {formatEuro(parsedResult.totalsByGroup.RESERVA)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#158060] dark:text-[#7CE0BD]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {parsedResult.entries.length} lançamento(s) prontos a importar
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Meses: {parsedResult.activeMonths.map((m) => MONTH_NAMES_PT[m - 1].slice(0, 3)).join(', ')}
                  </span>
                </div>

                {newCategoriesCount > 0 && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addNewCategories}
                      onChange={(e) => setAddNewCategories(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-[#283E63] dark:accent-[#7CE0BD]"
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      Adicionar automaticamente <strong>{newCategoriesCount} nova(s) categoria(s)</strong> encontradas no Excel às definições da aplicação.
                    </span>
                  </label>
                )}

                {/* Preview Table */}
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                  <div className="max-h-56 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-50 dark:bg-[#0B1320] border-b border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="py-2 px-3">Mês</th>
                          <th className="py-2 px-3">Grupo</th>
                          <th className="py-2 px-3">Categoria</th>
                          <th className="py-2 px-3 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {parsedResult.entries.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                            <td className="py-2 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                              {MONTH_NAMES_PT[item.month - 1].slice(0, 3)} {targetYear}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                              {groupLabel[item.group]}
                            </td>
                            <td className="py-2 px-3 text-[#162640] dark:text-slate-100">
                              {item.category}
                              {item.isNewCategory && (
                                <span className="ml-1.5 text-[10px] font-semibold text-[#158060] dark:text-[#7CE0BD]">
                                  · Nova
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-semibold text-[#162640] dark:text-white tabular-nums whitespace-nowrap">
                              {formatEuro(item.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            onClick={handleClose}
            disabled={importing}
            className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 min-h-[40px]"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirmImport}
            disabled={importing || !parsedResult || parsedResult.entries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] disabled:opacity-50 min-h-[40px]"
          >
            <Upload className="h-3.5 w-3.5" />
            {importing
              ? 'A encriptar e importar...'
              : parsedResult && parsedResult.entries.length > 0
              ? `Importar ${parsedResult.entries.length} Lançamento(s)`
              : 'Importar Valores'}
          </button>
        </div>
      </div>
    </div>
  );
};
