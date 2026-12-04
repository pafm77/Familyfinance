import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Receipt,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import { SUPERMARKET_STORES, compressReceiptImage } from '@/src/lib/supermarkets';

interface ReceiptScannerModalProps {
  open: boolean;
  onClose: () => void;
  selectedYear: number;
  selectedMonth: number;
  onSuccess?: (message: string) => void;
}

interface EditableReceiptItem {
  id: string;
  checked: boolean;
  name: string;
  quantity: string;
  price: string;
}

interface ParsedReceiptResponse {
  storeName?: string;
  date?: string;
  total?: number;
  items?: Array<{
    name: string;
    quantity: string;
    price: number;
    categoryHint?: string;
  }>;
  error?: string;
}

export const ReceiptScannerModal: React.FC<ReceiptScannerModalProps> = ({
  open,
  onClose,
  selectedYear,
  selectedMonth,
  onSuccess,
}) => {
  const { familySettings, recordProductPrices, addLedgerEntry } = useFamilyVault();
  const { maskEuro } = usePrivacy();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const budgetCategories = useMemo(() => {
    const combined = [
      ...(familySettings.categories.D1 ?? []),
      ...(familySettings.categories.D2 ?? []),
    ];
    const unique = Array.from(new Set(combined));
    return unique.length > 0 ? unique : ['Supermercado'];
  }, [familySettings.categories]);

  const defaultCategory = useMemo(() => {
    const found = budgetCategories.find((c) => c.toLowerCase().includes('supermercado'));
    return found ?? budgetCategories[0];
  }, [budgetCategories]);

  const memberOptions = useMemo(
    () =>
      familySettings.members.length > 0
        ? familySettings.members.map((m) => m.name)
        : ['Família'],
    [familySettings.members]
  );

  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [storeName, setStoreName] = useState<string>('Continente');
  const [receiptDate, setReceiptDate] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [items, setItems] = useState<EditableReceiptItem[]>([]);
  const [hasParsed, setHasParsed] = useState(false);

  const [alsoLogBudget, setAlsoLogBudget] = useState(true);
  const [budgetCategory, setBudgetCategory] = useState(defaultCategory);
  const [budgetMember, setBudgetMember] = useState(memberOptions[0]);

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setHasParsed(false);
    setItems([]);
    setTotalAmount('');
    setReceiptDate('');
    setStoreName('Continente');
    setAlsoLogBudget(true);
    setBudgetCategory(defaultCategory);
    setBudgetMember(memberOptions[0]);
    setPreviewUrl('');
  }, [open, defaultCategory, memberOptions]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const checkedItemsCount = useMemo(
    () => items.filter((it) => it.checked && it.name.trim()).length,
    [items]
  );

  if (!open) return null;

  const handleFileSelected = async (file: File | undefined | null) => {
    if (!file) return;
    setErrorMsg('');
    setAnalyzing(true);
    setHasParsed(false);

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    const nextPreview = URL.createObjectURL(file);
    setPreviewUrl(nextPreview);

    try {
      const { base64, mimeType } = await compressReceiptImage(file);
      const res = await fetch('/api/receipts/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });

      const data = (await res.json()) as ParsedReceiptResponse;
      if (!res.ok) {
        setErrorMsg(data.error || 'Não foi possível analisar o talão.');
        return;
      }

      const extractedItems: EditableReceiptItem[] = Array.isArray(data.items)
        ? data.items.map((it, idx) => ({
            id: `rcpt_${Date.now()}_${idx}`,
            checked: true,
            name: it.name,
            quantity: it.quantity || '1 unid.',
            price: Number.isFinite(it.price) ? it.price.toFixed(2) : '',
          }))
        : [];

      setStoreName(data.storeName?.trim() || 'Supermercado');
      setReceiptDate(data.date?.trim() || '');
      const computedSum = extractedItems.reduce(
        (acc, it) => acc + (Number(it.price.replace(',', '.')) || 0),
        0
      );
      const totalNum =
        typeof data.total === 'number' && data.total > 0 ? data.total : computedSum;
      setTotalAmount(totalNum > 0 ? totalNum.toFixed(2) : '');
      setItems(extractedItems);
      setHasParsed(true);

      if (extractedItems.length === 0) {
        setErrorMsg(
          'O talão foi lido, mas não foram detetadas linhas de produtos nítidas. Pode tentar outra fotografia mais próxima ou introduzir os valores manualmente.'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao enviar o talão para leitura.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleItemChange = (
    id: string,
    patch: Partial<Pick<EditableReceiptItem, 'checked' | 'name' | 'quantity' | 'price'>>
  ) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleSaveReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanStore = storeName.trim() || 'Supermercado';
    const priceEntries = items
      .filter((it) => it.checked && it.name.trim())
      .map((it) => ({
        productName: it.name.trim(),
        store: cleanStore,
        price: Number(it.price.replace(',', '.')),
        quantity: it.quantity.trim() || '1 unid.',
        source: 'receipt' as const,
      }))
      .filter((it) => Number.isFinite(it.price) && it.price > 0);

    const parsedTotal = Number(totalAmount.replace(',', '.'));
    if (priceEntries.length === 0 && (!alsoLogBudget || !Number.isFinite(parsedTotal) || parsedTotal <= 0)) {
      setErrorMsg('Selecione pelo menos um artigo com preço válido para guardar.');
      return;
    }

    setSaving(true);
    try {
      if (priceEntries.length > 0) {
        await recordProductPrices(priceEntries);
      }

      let loggedExpense = false;
      if (alsoLogBudget && Number.isFinite(parsedTotal) && parsedTotal > 0) {
        const finalTotal = Number(parsedTotal.toFixed(2));
        await addLedgerEntry(selectedYear, selectedMonth, 'D1', {
          category: budgetCategory,
          amount: finalTotal,
          member: budgetMember,
          notes: `Talão ${cleanStore}${receiptDate ? ` (${receiptDate})` : ''} · ${priceEntries.length} artigos`,
        });
        loggedExpense = true;
      }

      const parts: string[] = [];
      if (priceEntries.length > 0) {
        parts.push(`${priceEntries.length} preço(s) guardados no histórico da família (${cleanStore})`);
      }
      if (loggedExpense) {
        parts.push(
          `despesa de ${maskEuro(parsedTotal)} lançada em ${MONTH_NAMES_PT[selectedMonth - 1]} ${selectedYear}`
        );
      }
      onSuccess?.(`${parts.join(' e ')}.`);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível guardar os dados do talão.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1320]/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] p-5 sm:p-6 shadow-xl space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div className="flex items-start gap-2.5">
            <Receipt className="h-5 w-5 text-[#158060] dark:text-[#7CE0BD] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[#162640] dark:text-white">
                Digitalizar Talão de Supermercado
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Fotografe ou carregue um talão para registar automaticamente os preços por loja no histórico encriptado da família.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar leitura de talão"
            className="p-2 text-slate-400 hover:text-[#162640] dark:hover:text-white min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Upload / Camera controls */}
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] p-5 text-center space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />

          {previewUrl ? (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <img
                src={previewUrl}
                alt="Pré-visualização do talão"
                className="h-28 w-24 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
              />
              <div className="text-left space-y-2">
                <p className="text-xs font-medium text-[#162640] dark:text-white">
                  {analyzing ? 'A extrair artigos e preços do talão...' : 'Talão carregado'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={analyzing || saving}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-semibold text-[#283E63] dark:text-[#7CE0BD] min-h-[38px]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Nova Foto
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={analyzing || saving}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-semibold text-[#283E63] dark:text-[#7CE0BD] min-h-[38px]"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Outra Imagem
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <Sparkles className="mx-auto h-6 w-6 text-[#158060] dark:text-[#7CE0BD]" />
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#162640] dark:text-white">
                  Escolha uma fotografia nítida do talão de compras
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  A imagem é analisada apenas para extrair loja, artigos e preços — não fica guardada no servidor.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={analyzing}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[42px]"
                >
                  <Camera className="h-4 w-4" />
                  Tirar Foto ao Talão
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={analyzing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-4 py-2 text-xs font-semibold text-[#162640] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]"
                >
                  <ImagePlus className="h-4 w-4" />
                  Escolher da Galeria
                </button>
              </div>
            </>
          )}

          {analyzing && (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#158060] dark:text-[#7CE0BD] pt-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>A ler loja, produtos e preços...</span>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Review & confirm extracted items */}
        {hasParsed && (
          <form onSubmit={handleSaveReceipt} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Supermercado
                </label>
                <input
                  type="text"
                  list="receipt-store-suggestions"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white min-h-[40px]"
                  required
                />
                <datalist id="receipt-store-suggestions">
                  {SUPERMARKET_STORES.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Data do talão
                </label>
                <input
                  type="text"
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
                  placeholder="AAAA-MM-DD"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white min-h-[40px]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Total do talão (€)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs font-mono text-[#162640] dark:text-white min-h-[40px]"
                />
              </div>
            </div>

            {/* Extracted items table */}
            {items.length > 0 && (
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                <div className="bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#162640] dark:text-white">
                    Artigos detetados ({checkedItemsCount}/{items.length})
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pode corrigir nomes ou preços antes de guardar
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-64 overflow-y-auto">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="grid grid-cols-12 items-center gap-2 px-3 py-2 bg-white dark:bg-[#131E30]"
                    >
                      <div className="col-span-1 flex justify-center">
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={(e) =>
                            handleItemChange(item.id, { checked: e.target.checked })
                          }
                          aria-label={`Selecionar ${item.name}`}
                          className="rounded border-slate-300 dark:border-slate-700"
                        />
                      </div>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleItemChange(item.id, { name: e.target.value })}
                        aria-label="Nome do produto"
                        className="col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-2.5 py-1.5 text-xs text-[#162640] dark:text-white min-h-[36px]"
                      />
                      <input
                        type="text"
                        value={item.quantity}
                        onChange={(e) =>
                          handleItemChange(item.id, { quantity: e.target.value })
                        }
                        aria-label="Quantidade"
                        className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-2.5 py-1.5 text-xs text-[#162640] dark:text-white min-h-[36px]"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.price}
                        onChange={(e) => handleItemChange(item.id, { price: e.target.value })}
                        aria-label="Preço em euros"
                        className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-2 py-1.5 text-xs font-mono text-[#162640] dark:text-white min-h-[36px]"
                      />
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          aria-label={`Remover ${item.name}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Optional budget expense logging */}
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA]/70 dark:bg-[#0B1320]/60 p-3.5 space-y-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#162640] dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoLogBudget}
                  onChange={(e) => setAlsoLogBudget(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700"
                />
                Lançar total também nas despesas de {MONTH_NAMES_PT[selectedMonth - 1]} {selectedYear}
              </label>

              {alsoLogBudget && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Categoria do Orçamento
                    </label>
                    <select
                      value={budgetCategory}
                      onChange={(e) => setBudgetCategory(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs text-[#162640] dark:text-white min-h-[40px]"
                    >
                      {budgetCategories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Membro responsável
                    </label>
                    <select
                      value={budgetMember}
                      onChange={(e) => setBudgetMember(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs text-[#162640] dark:text-white min-h-[40px]"
                    >
                      {memberOptions.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 min-h-[42px]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#158060] hover:bg-[#11694F] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[42px] disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                {saving ? 'A guardar...' : 'Guardar Preços do Talão'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
