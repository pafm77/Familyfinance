import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  CheckSquare,
  Pencil,
  Plus,
  Scale,
  ShoppingBag,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { PriceCompareModal } from '@/src/components/PriceCompareModal';
import { ReceiptScannerModal } from '@/src/components/ReceiptScannerModal';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import { SUPERMARKET_STORES, getCheapestStoreSummary } from '@/src/lib/supermarkets';
import type { ShoppingItem, ShoppingListName } from '@/src/types/family';

interface ShoppingListViewProps {
  selectedYear: number;
  selectedMonth: number;
}

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({
  selectedYear,
  selectedMonth,
}) => {
  const {
    familySettings,
    shoppingItems,
    addShoppingItem,
    updateShoppingItem,
    toggleShoppingItem,
    deleteShoppingItem,
    checkoutShoppingToBudget,
    recordProductPrices,
  } = useFamilyVault();
  const { maskEuro } = usePrivacy();

  const availableLists = useMemo(() => {
    const base = new Set<string>(familySettings.shoppingLists);
    for (const item of shoppingItems) {
      if (item.listName) base.add(item.listName);
    }
    return base.size > 0 ? Array.from(base) : ['Geral'];
  }, [familySettings.shoppingLists, shoppingItems]);

  const budgetCategoryOptions = useMemo(() => {
    const combined = [
      ...(familySettings.categories.D1 ?? []),
      ...(familySettings.categories.D2 ?? []),
    ];
    return Array.from(new Set(combined)).length > 0
      ? Array.from(new Set(combined))
      : ['Supermercado'];
  }, [familySettings.categories]);

  const assigneeOptions = useMemo(() => {
    const names = familySettings.members.map((m) => m.name);
    return ['Todos', ...names];
  }, [familySettings.members]);

  const [activeList, setActiveList] = useState<'Todas' | ShoppingListName>('Todas');
  const [title, setTitle] = useState('');
  const [listName, setListName] = useState<ShoppingListName>(availableLists[0]);
  const [budgetCategory, setBudgetCategory] = useState(budgetCategoryOptions[0]);
  const [store, setStore] = useState('');
  const [quantity, setQuantity] = useState('1 unid.');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [assignee, setAssignee] = useState('Todos');
  const [statusBanner, setStatusBanner] = useState('');

  // Inline edit state for a shopping item
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editStore, setEditStore] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editQuantity, setEditQuantity] = useState('');

  // Modals
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareQuery, setCompareQuery] = useState('');
  const [compareItem, setCompareItem] = useState<ShoppingItem | null>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);

  useEffect(() => {
    if (!availableLists.includes(listName)) {
      setListName(availableLists[0]);
    }
  }, [availableLists, listName]);

  useEffect(() => {
    if (!budgetCategoryOptions.includes(budgetCategory)) {
      setBudgetCategory(budgetCategoryOptions[0]);
    }
  }, [budgetCategoryOptions, budgetCategory]);

  const showBanner = (message: string) => {
    setStatusBanner(message);
    setTimeout(() => setStatusBanner(''), 5500);
  };

  const priceHistory = familySettings.priceHistory ?? [];

  const draftComparison = useMemo(() => {
    if (title.trim().length < 2) return null;
    return getCheapestStoreSummary(title, priceHistory);
  }, [title, priceHistory]);

  const filtered = useMemo(
    () =>
      shoppingItems.filter((i) => (activeList === 'Todas' ? true : i.listName === activeList)),
    [shoppingItems, activeList]
  );

  const pendingTotal = useMemo(
    () => filtered.filter((i) => !i.checked).reduce((acc, i) => acc + i.estimatedPrice, 0),
    [filtered]
  );

  const checkedItems = useMemo(
    () => shoppingItems.filter((i) => i.checked),
    [shoppingItems]
  );
  const checkedTotal = useMemo(
    () => checkedItems.reduce((acc, i) => acc + i.estimatedPrice, 0),
    [checkedItems]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const rawPrice = estimatedPrice ? Number(estimatedPrice.replace(',', '.')) : 0;
    const normalizedPrice =
      Number.isFinite(rawPrice) && rawPrice > 0 ? Number(rawPrice.toFixed(2)) : 0;
    const cleanQty = quantity.trim() || '1 unid.';
    const cleanStore = store.trim();

    await addShoppingItem({
      title: cleanTitle,
      listName,
      budgetCategory,
      quantity: cleanQty,
      estimatedPrice: normalizedPrice,
      assignee,
      store: cleanStore || undefined,
    });

    if (cleanStore && normalizedPrice > 0) {
      await recordProductPrices([
        {
          productName: cleanTitle,
          store: cleanStore,
          price: normalizedPrice,
          quantity: cleanQty,
          source: 'manual',
        },
      ]);
    }

    setTitle('');
    setEstimatedPrice('');
    setStore('');
  };

  const handleCheckout = async () => {
    const count = await checkoutShoppingToBudget(selectedMonth, selectedYear);
    if (count > 0) {
      showBanner(
        `${count} item(ns) (${maskEuro(checkedTotal)}) registados em ${MONTH_NAMES_PT[selectedMonth - 1]} ${selectedYear}.`
      );
    }
  };

  const openCompareForProduct = (queryText: string, item: ShoppingItem | null = null) => {
    setCompareQuery(queryText);
    setCompareItem(item);
    setCompareModalOpen(true);
  };

  const handleApplyStorePriceToItem = async (
    item: ShoppingItem,
    nextStore: string,
    nextPrice: number
  ) => {
    await updateShoppingItem(item.id, {
      title: item.title,
      listName: item.listName,
      budgetCategory: item.budgetCategory,
      quantity: item.quantity,
      estimatedPrice: Number(nextPrice.toFixed(2)),
      assignee: item.assignee,
      store: nextStore,
      notes: item.notes,
    });
  };

  const startInlineEdit = (item: ShoppingItem) => {
    setEditingItemId(item.id);
    setEditStore(item.store ?? '');
    setEditPrice(item.estimatedPrice > 0 ? item.estimatedPrice.toFixed(2) : '');
    setEditQuantity(item.quantity);
  };

  const saveInlineEdit = async (item: ShoppingItem) => {
    const parsed = editPrice ? Number(editPrice.replace(',', '.')) : 0;
    const finalPrice = Number.isFinite(parsed) && parsed > 0 ? Number(parsed.toFixed(2)) : 0;
    const finalQty = editQuantity.trim() || item.quantity;
    const finalStore = editStore.trim();

    await updateShoppingItem(item.id, {
      title: item.title,
      listName: item.listName,
      budgetCategory: item.budgetCategory,
      quantity: finalQty,
      estimatedPrice: finalPrice,
      assignee: item.assignee,
      store: finalStore || undefined,
      notes: item.notes,
    });

    if (finalStore && finalPrice > 0) {
      await recordProductPrices([
        {
          productName: item.title,
          store: finalStore,
          price: finalPrice,
          quantity: finalQty,
          source: 'manual',
        },
      ]);
    }

    setEditingItemId(null);
  };

  const listTabs = useMemo(() => ['Todas', ...availableLists], [availableLists]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#162640] dark:text-white">
            Listas de Compras
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            {familySettings.texts.shoppingSubtitle ? `${familySettings.texts.shoppingSubtitle} · ` : ''}
            Pendentes: <span className="font-medium text-amber-700 dark:text-amber-400">{maskEuro(pendingTotal)}</span> · No carrinho:{' '}
            <span className="font-medium text-[#158060] dark:text-[#7CE0BD]">{maskEuro(checkedTotal)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReceiptModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#162640] dark:text-slate-100 whitespace-nowrap min-h-[42px]"
          >
            <Camera className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD]" />
            Digitalizar Talão
          </button>

          <button
            type="button"
            onClick={() => openCompareForProduct(title.trim(), null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#283E63] dark:text-[#7CE0BD] whitespace-nowrap min-h-[42px]"
          >
            <Scale className="h-4 w-4" />
            Comparar Preços
          </button>

          {checkedItems.length > 0 && (
            <button
              type="button"
              onClick={handleCheckout}
              className="inline-flex items-center gap-2 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] whitespace-nowrap shrink-0 min-h-[42px]"
            >
              <ShoppingBag className="h-4 w-4" />
              Lançar {checkedItems.length} no Orçamento ({maskEuro(checkedTotal)})
            </button>
          )}
        </div>
      </div>

      {statusBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-[#85D9BB] dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 px-4 py-3 text-xs font-medium text-[#162640] dark:text-[#7CE0BD]">
          <Check className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-5 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Adicionar produto (ex: Leite, azeite, detergente...)"
            className="sm:col-span-2 lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
            required
          />
          <select
            aria-label="Lista"
            value={listName}
            onChange={(e) => {
              const ln = e.target.value;
              setListName(ln);
              const matchingCat = budgetCategoryOptions.find(
                (c) => c.toLowerCase() === ln.toLowerCase()
              );
              if (matchingCat) {
                setBudgetCategory(matchingCat);
              }
            }}
            className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
          >
            {availableLists.map((ln) => (
              <option key={ln} value={ln}>
                {ln}
              </option>
            ))}
          </select>
          <select
            aria-label="Categoria do Orçamento"
            value={budgetCategory}
            onChange={(e) => setBudgetCategory(e.target.value)}
            className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
          >
            {budgetCategoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            aria-label="Supermercado"
            value={store}
            onChange={(e) => setStore(e.target.value)}
            className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
          >
            <option value="">Qualquer loja</option>
            {SUPERMARKET_STORES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="Qtd."
            aria-label="Quantidade"
            className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-12 gap-3 items-center">
          <input
            type="number"
            step="0.01"
            min="0"
            value={estimatedPrice}
            onChange={(e) => setEstimatedPrice(e.target.value)}
            placeholder="Preço est. (€)"
            aria-label="Preço estimado em euros"
            className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm font-mono text-[#162640] dark:text-white min-h-[44px]"
          />
          <select
            aria-label="Responsável"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
          >
            {assigneeOptions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => openCompareForProduct(title.trim(), null)}
            className="lg:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7FA] dark:bg-[#0B1320] hover:border-[#283E63] dark:hover:border-[#7CE0BD] px-3 py-2.5 text-xs font-semibold text-[#283E63] dark:text-[#7CE0BD] min-h-[44px]"
          >
            <Scale className="h-3.5 w-3.5" />
            Comparar nas Lojas
          </button>
          <button
            type="submit"
            className="lg:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2.5 text-sm font-semibold text-white dark:text-[#0B1320] min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            Adicionar
          </button>
        </div>

        {draftComparison && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#85D9BB]/60 dark:border-[#7CE0BD]/25 bg-[#85D9BB]/10 dark:bg-[#7CE0BD]/10 px-3 py-2 text-xs">
            <p className="text-[#162640] dark:text-slate-200 tabular-nums">
              Histórico da família: mais barato no{' '}
              <strong className="text-[#158060] dark:text-[#7CE0BD]">
                {draftComparison.cheapest.store} ({maskEuro(draftComparison.cheapest.price)})
              </strong>
              {draftComparison.alternatives.length > 0 && (
                <span className="text-slate-500 dark:text-slate-400">
                  {' '}
                  ·{' '}
                  {draftComparison.alternatives
                    .map((alt) => `${alt.store} (${maskEuro(alt.price)})`)
                    .join(' · ')}
                </span>
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                setStore(draftComparison.cheapest.store);
                setEstimatedPrice(draftComparison.cheapest.price.toFixed(2));
              }}
              className="text-xs font-semibold text-[#158060] dark:text-[#7CE0BD] hover:underline"
            >
              Aplicar melhor preço
            </button>
          </div>
        )}
      </form>

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30]">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-1 overflow-x-auto">
          {listTabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveList(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeList === tab
                  ? 'bg-[#283E63] text-white dark:bg-[#7CE0BD] dark:text-[#0B1320] font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#162640] dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Lista vazia nesta categoria.
            </div>
          ) : (
            filtered.map((item) => {
              const comparison = getCheapestStoreSummary(item.title, priceHistory);
              const isEditing = editingItemId === item.id;

              return (
                <div
                  key={item.id}
                  className="px-4 py-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3 min-h-[48px]">
                    <button
                      type="button"
                      onClick={() => toggleShoppingItem(item)}
                      className="flex items-center gap-3 text-left flex-1 min-w-0 min-h-[44px]"
                    >
                      {item.checked ? (
                        <CheckSquare className="h-4.5 w-4.5 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
                      ) : (
                        <Square className="h-4.5 w-4.5 text-slate-300 dark:text-slate-600 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium truncate ${
                            item.checked
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-[#162640] dark:text-slate-100'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 truncate">
                          {item.listName} · {item.quantity} · {item.assignee} · {item.budgetCategory}
                          {item.store ? ` · ${item.store}` : ''}
                        </p>
                        {comparison && (
                          <p className="text-[11px] text-[#158060] dark:text-[#7CE0BD] truncate tabular-nums mt-0.5">
                            Mais barato: {comparison.cheapest.store} ({maskEuro(comparison.cheapest.price)})
                            {comparison.alternatives.length > 0 && (
                              <span className="text-slate-400 dark:text-slate-500">
                                {' '}
                                ·{' '}
                                {comparison.alternatives
                                  .map((alt) => `${alt.store} (${maskEuro(alt.price)})`)
                                  .join(' · ')}
                              </span>
                            )}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                      {item.estimatedPrice > 0 && (
                        <span className="font-mono text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums mr-1">
                          {maskEuro(item.estimatedPrice)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => openCompareForProduct(item.title, item)}
                        aria-label={`Comparar preços de ${item.title}`}
                        title="Comparar preços nas lojas"
                        className="p-2 text-slate-400 hover:text-[#158060] dark:hover:text-[#7CE0BD] min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
                      >
                        <Scale className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingItemId(null) : startInlineEdit(item)
                        }
                        aria-label={`Editar preço e loja de ${item.title}`}
                        title="Editar preço e loja"
                        className="p-2 text-slate-400 hover:text-[#283E63] dark:hover:text-[#7CE0BD] min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteShoppingItem(item.id)}
                        aria-label={`Remover ${item.title}`}
                        className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] p-3">
                      <select
                        aria-label="Supermercado do artigo"
                        value={editStore}
                        onChange={(e) => setEditStore(e.target.value)}
                        className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-2 text-xs text-[#162640] dark:text-white min-h-[38px]"
                      >
                        <option value="">Qualquer loja</option>
                        {SUPERMARKET_STORES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        placeholder="Preço (€)"
                        aria-label="Preço (€)"
                        className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-2 text-xs font-mono text-[#162640] dark:text-white min-h-[38px]"
                      />
                      <input
                        type="text"
                        value={editQuantity}
                        onChange={(e) => setEditQuantity(e.target.value)}
                        placeholder="Qtd."
                        aria-label="Quantidade"
                        className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] px-2.5 py-2 text-xs text-[#162640] dark:text-white min-h-[38px]"
                      />
                      <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => saveInlineEdit(item)}
                          aria-label="Guardar alterações"
                          className="inline-flex items-center justify-center rounded-lg bg-[#158060] dark:bg-[#7CE0BD] text-white dark:text-[#0B1320] px-3 py-2 text-xs font-semibold min-h-[38px]"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingItemId(null)}
                          aria-label="Cancelar edição"
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131E30] text-slate-500 px-2.5 py-2 text-xs min-h-[38px]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <PriceCompareModal
        open={compareModalOpen}
        onClose={() => setCompareModalOpen(false)}
        initialQuery={compareQuery}
        initialItem={compareItem}
        onApplyStorePrice={handleApplyStorePriceToItem}
      />

      <ReceiptScannerModal
        open={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        onSuccess={showBanner}
      />
    </div>
  );
};
