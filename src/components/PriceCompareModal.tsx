import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Globe,
  Plus,
  Scale,
  Search,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import {
  SUPERMARKET_SEARCH_PROVIDERS,
  SUPERMARKET_STORES,
  findMatchingPriceRecords,
  getCheapestStoreSummary,
} from '@/src/lib/supermarkets';
import type { ShoppingItem } from '@/src/types/family';

interface PriceCompareModalProps {
  open: boolean;
  onClose: () => void;
  initialQuery?: string;
  initialItem?: ShoppingItem | null;
  onApplyStorePrice?: (item: ShoppingItem, store: string, price: number) => Promise<void>;
}

interface OnlinePriceSearchResult {
  summary: string;
  sources: Array<{ title: string; uri: string }>;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const PriceCompareModal: React.FC<PriceCompareModalProps> = ({
  open,
  onClose,
  initialQuery = '',
  initialItem = null,
  onApplyStorePrice,
}) => {
  const { familySettings, saveFamilySettings, recordProductPrices } = useFamilyVault();
  const { maskEuro } = usePrivacy();

  const [query, setQuery] = useState(initialQuery);
  const [manualStore, setManualStore] = useState<string>(SUPERMARKET_STORES[0]);
  const [manualPrice, setManualPrice] = useState('');
  const [manualQty, setManualQty] = useState('1 unid.');
  const [applyToItem, setApplyToItem] = useState(true);
  const [savingManual, setSavingManual] = useState(false);
  const [manualSavedMsg, setManualSavedMsg] = useState('');
  const [manualError, setManualError] = useState('');

  const [webStoreFilter, setWebStoreFilter] = useState('');
  const [webLoading, setWebLoading] = useState(false);
  const [webResult, setWebResult] = useState<OnlinePriceSearchResult | null>(null);
  const [webError, setWebError] = useState('');

  useEffect(() => {
    if (!open) return;
    setQuery(initialItem?.title || initialQuery || '');
    setManualStore(
      initialItem?.store && initialItem.store.trim()
        ? initialItem.store
        : SUPERMARKET_STORES[0]
    );
    setManualPrice(
      initialItem?.estimatedPrice && initialItem.estimatedPrice > 0
        ? initialItem.estimatedPrice.toFixed(2)
        : ''
    );
    setManualQty(initialItem?.quantity || '1 unid.');
    setApplyToItem(Boolean(initialItem));
    setManualSavedMsg('');
    setManualError('');
    setWebResult(null);
    setWebError('');
  }, [open, initialQuery, initialItem]);

  const cleanQuery = query.trim();

  const matches = useMemo(() => {
    if (!cleanQuery) return [];
    return [...findMatchingPriceRecords(cleanQuery, familySettings.priceHistory ?? [])].sort(
      (a, b) => a.price - b.price
    );
  }, [cleanQuery, familySettings.priceHistory]);

  const cheapestSummary = useMemo(() => {
    if (!cleanQuery) return null;
    return getCheapestStoreSummary(cleanQuery, familySettings.priceHistory ?? []);
  }, [cleanQuery, familySettings.priceHistory]);

  if (!open) return null;

  const handleSaveManualPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualError('');
    setManualSavedMsg('');

    const productTitle = cleanQuery;
    const numericPrice = Number(manualPrice.replace(',', '.'));
    if (!productTitle) {
      setManualError('Indique o nome do produto antes de guardar o preço.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setManualError('Indique um preço válido superior a 0 €.');
      return;
    }

    setSavingManual(true);
    try {
      const normalizedPrice = Number(numericPrice.toFixed(2));
      await recordProductPrices([
        {
          productName: productTitle,
          store: manualStore,
          price: normalizedPrice,
          quantity: manualQty.trim() || '1 unid.',
          source: 'manual',
        },
      ]);
      if (initialItem && applyToItem && onApplyStorePrice) {
        await onApplyStorePrice(initialItem, manualStore, normalizedPrice);
      }
      setManualSavedMsg(`Preço guardado (${manualStore}: ${maskEuro(normalizedPrice)}).`);
      setManualPrice('');
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Não foi possível guardar o preço.');
    } finally {
      setSavingManual(false);
    }
  };

  const handleDeletePriceRecord = async (recordId: string) => {
    const nextHistory = (familySettings.priceHistory ?? []).filter((r) => r.id !== recordId);
    await saveFamilySettings({
      ...familySettings,
      priceHistory: nextHistory,
    });
  };

  const handleOnlineSearch = async () => {
    if (!cleanQuery) {
      setWebError('Escreva o nome de um produto para pesquisar online.');
      return;
    }
    setWebLoading(true);
    setWebError('');
    setWebResult(null);

    try {
      const res = await fetch('/api/prices/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: cleanQuery,
          store: webStoreFilter || undefined,
        }),
      });

      const data = (await res.json()) as {
        summary?: string;
        sources?: Array<{ title: string; uri: string }>;
        error?: string;
      };

      if (!res.ok) {
        setWebError(data.error || 'Não foi possível consultar preços online.');
        return;
      }

      const safeSources = Array.isArray(data.sources)
        ? data.sources.filter((s) => s && typeof s.uri === 'string' && isSafeHttpUrl(s.uri))
        : [];

      setWebResult({
        summary: typeof data.summary === 'string' ? data.summary : '',
        sources: safeSources,
      });
    } catch {
      setWebError('Falha de ligação ao servidor ao consultar preços online.');
    } finally {
      setWebLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1320]/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] p-5 sm:p-6 shadow-xl space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div className="flex items-start gap-2.5">
            <Scale className="h-5 w-5 text-[#158060] dark:text-[#7CE0BD] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[#162640] dark:text-white">
                Comparar Preços de Supermercado
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Consulte o histórico da família, abra pesquisas diretas nas lojas ou pesquise folhetos públicos online.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar comparação de preços"
            className="p-2 text-slate-400 hover:text-[#162640] dark:hover:text-white min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Product search bar */}
        <div>
          <label
            htmlFor="compare-product-input"
            className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
          >
            Produto a comparar
          </label>
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="compare-product-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex: Azeite Virgem Extra, Leite Meio-Gordo, Detergente..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] pl-10 pr-4 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
            />
          </div>
        </div>

        {/* Section 1: Family Encrypted Price History */}
        <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-[#F4F7FA]/70 dark:bg-[#0B1320]/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-[#283E63] dark:text-[#7CE0BD]" />
              <h4 className="text-sm font-semibold text-[#162640] dark:text-white">
                Histórico de Preços da Família
              </h4>
            </div>
            {cheapestSummary && (
              <span className="text-xs font-medium text-[#158060] dark:text-[#7CE0BD] tabular-nums">
                Mais barato: {cheapestSummary.cheapest.store} ({maskEuro(cheapestSummary.cheapest.price)})
              </span>
            )}
          </div>

          {!cleanQuery ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Escreva o nome de um produto acima para ver onde a família o comprou mais barato.
            </p>
          ) : matches.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ainda não existem registos da família para “{cleanQuery}”. Registe um preço abaixo ou digitalize um talão.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131E30]">
              {matches.map((rec, index) => {
                const isCheapest = index === 0 && matches.length > 1;
                return (
                  <div
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[#162640] dark:text-white">
                          {rec.store}
                        </span>
                        {isCheapest && (
                          <span className="text-[11px] font-semibold text-[#158060] dark:text-[#7CE0BD]">
                            · Melhor preço registado
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {rec.productName}
                        {rec.quantity ? ` · ${rec.quantity}` : ''} ·{' '}
                        {rec.source === 'receipt' ? 'Talão' : 'Manual'} ·{' '}
                        {new Date(rec.recordedAtMs).toLocaleDateString('pt-PT')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          index === 0
                            ? 'text-[#158060] dark:text-[#7CE0BD]'
                            : 'text-[#162640] dark:text-slate-200'
                        }`}
                      >
                        {maskEuro(rec.price)}
                      </span>
                      {initialItem && onApplyStorePrice && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onApplyStorePrice(initialItem, rec.store, rec.price);
                            setManualSavedMsg(
                              `Artigo atualizado para ${rec.store} (${maskEuro(rec.price)}).`
                            );
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-[#283E63] dark:text-[#7CE0BD] hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[34px]"
                        >
                          Usar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeletePriceRecord(rec.id)}
                        aria-label={`Remover preço de ${rec.store}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 min-h-[34px] min-w-[34px] inline-flex items-center justify-center"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick manual price recorder */}
          <form onSubmit={handleSaveManualPrice} className="pt-2 space-y-2.5">
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Registar preço visto em loja ou folheto:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <select
                aria-label="Supermercado"
                value={manualStore}
                onChange={(e) => setManualStore(e.target.value)}
                className="sm:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs text-[#162640] dark:text-white min-h-[40px]"
              >
                {SUPERMARKET_STORES.map((store) => (
                  <option key={store} value={store}>
                    {store}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={manualPrice}
                onChange={(e) => setManualPrice(e.target.value)}
                placeholder="Preço (€)"
                aria-label="Preço em euros"
                className="sm:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs font-mono text-[#162640] dark:text-white min-h-[40px]"
              />
              <input
                type="text"
                value={manualQty}
                onChange={(e) => setManualQty(e.target.value)}
                placeholder="Qtd. (ex: 1 L)"
                aria-label="Quantidade"
                className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131E30] px-3 py-2 text-xs text-[#162640] dark:text-white min-h-[40px]"
              />
              <button
                type="submit"
                disabled={savingManual}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[40px] disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                {savingManual ? 'A guardar...' : 'Guardar Preço'}
              </button>
            </div>

            {initialItem && onApplyStorePrice && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyToItem}
                  onChange={(e) => setApplyToItem(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700"
                />
                Atualizar também o artigo “{initialItem.title}” na lista com esta loja e preço
              </label>
            )}

            {manualError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{manualError}</p>
            )}
            {manualSavedMsg && (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#158060] dark:text-[#7CE0BD]">
                <Check className="h-3.5 w-3.5" />
                {manualSavedMsg}
              </p>
            )}
          </form>
        </section>

        {/* Section 2: Direct Supermarket Search Links */}
        <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ExternalLink className="h-4 w-4 text-[#283E63] dark:text-[#7CE0BD]" />
            <h4 className="text-sm font-semibold text-[#162640] dark:text-white">
              Links Diretos dos Supermercados
            </h4>
          </div>

          {!cleanQuery ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Introduza um artigo acima para abrir a pesquisa direta nas lojas portuguesas.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {SUPERMARKET_SEARCH_PROVIDERS.map((provider) => (
                <a
                  key={provider.id}
                  href={provider.buildSearchUrl(cleanQuery)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] hover:border-[#283E63] dark:hover:border-[#7CE0BD] px-3 py-2.5 text-xs font-medium text-[#162640] dark:text-slate-100 transition-colors min-h-[42px]"
                >
                  <span className="truncate">{provider.name}</span>
                  <ExternalLink className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Public Web Flyer & Price Search via Gemini Grounding */}
        <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD]" />
              <div>
                <h4 className="text-sm font-semibold text-[#162640] dark:text-white">
                  Pesquisa de Folhetos & Preços Online
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Procura preços e campanhas públicas recentes na web com ligações às fontes originais.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar supermercado na pesquisa online"
                value={webStoreFilter}
                onChange={(e) => setWebStoreFilter(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2 text-xs text-[#162640] dark:text-white min-h-[40px]"
              >
                <option value="">Todos os supermercados</option>
                {SUPERMARKET_STORES.filter((s) => s !== 'Outro').map((store) => (
                  <option key={store} value={store}>
                    {store}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleOnlineSearch}
                disabled={webLoading || !cleanQuery}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#158060] hover:bg-[#11694F] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#0B1320] min-h-[40px] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {webLoading ? 'A pesquisar...' : 'Consultar Preços Online'}
              </button>
            </div>
          </div>

          {webError && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{webError}</span>
            </div>
          )}

          {webResult && (
            <div className="space-y-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F4F7FA]/80 dark:bg-[#0B1320]/70 p-4">
              <div className="text-xs leading-relaxed text-[#162640] dark:text-slate-200 whitespace-pre-line">
                {webResult.summary}
              </div>

              {webResult.sources.length > 0 && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/80 space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Fontes consultadas:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {webResult.sources.map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-1.5 text-[11px] font-medium text-[#283E63] dark:text-[#7CE0BD] hover:underline"
                      >
                        <span className="max-w-[220px] truncate">{src.title}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
