import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckSquare, Plus, ShoppingBag, Square, Trash2 } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { usePrivacy } from '@/src/context/PrivacyContext';
import { MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import type { ShoppingListName } from '@/src/types/family';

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
    toggleShoppingItem,
    deleteShoppingItem,
    checkoutShoppingToBudget,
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
  const [quantity, setQuantity] = useState('1 unid.');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [assignee, setAssignee] = useState('Todos');
  const [checkoutBanner, setCheckoutBanner] = useState('');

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
    if (!title.trim()) return;
    const price = estimatedPrice ? Number(estimatedPrice.replace(',', '.')) : 0;
    await addShoppingItem({
      title: title.trim(),
      listName,
      budgetCategory,
      quantity: quantity.trim() || '1 unid.',
      estimatedPrice: Number.isFinite(price) && price > 0 ? Number(price.toFixed(2)) : 0,
      assignee,
    });
    setTitle('');
    setEstimatedPrice('');
  };

  const handleCheckout = async () => {
    const count = await checkoutShoppingToBudget(selectedMonth, selectedYear);
      if (count > 0) {
      setCheckoutBanner(
        `${count} item(ns) (${maskEuro(checkedTotal)}) registados em ${MONTH_NAMES_PT[selectedMonth - 1]} ${selectedYear}.`
      );
      setTimeout(() => setCheckoutBanner(''), 5000);
    }
  };

  const listTabs = useMemo(() => ['Todas', ...availableLists], [availableLists]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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

        {checkedItems.length > 0 && (
          <button
            type="button"
            onClick={handleCheckout}
            className="inline-flex items-center gap-2 rounded-lg bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-4 py-2 text-xs font-semibold text-white dark:text-[#0B1320] whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <ShoppingBag className="h-4 w-4" />
            Lançar {checkedItems.length} no Orçamento ({maskEuro(checkedTotal)})
          </button>
        )}
      </div>

      {checkoutBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-[#85D9BB] dark:border-[#7CE0BD]/30 bg-[#85D9BB]/15 dark:bg-[#7CE0BD]/10 px-4 py-3 text-xs font-medium text-[#162640] dark:text-[#7CE0BD]">
          <Check className="h-4 w-4 text-[#158060] dark:text-[#7CE0BD] shrink-0" />
          <span>{checkoutBanner}</span>
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131E30] p-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Adicionar produto (ex: Leite, pão, detergente...)"
            className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3.5 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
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
          <input
            type="text"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="Qtd."
            className="lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
          />
          <input
            type="number"
            step="0.01"
            min="0"
            value={estimatedPrice}
            onChange={(e) => setEstimatedPrice(e.target.value)}
            placeholder="€ Est."
            className="lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-3 py-2.5 text-sm font-mono text-[#162640] dark:text-white min-h-[44px]"
          />
          <select
            aria-label="Responsável"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            className="lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F4F7FA] dark:bg-[#0B1320] px-2.5 py-2.5 text-sm text-[#162640] dark:text-white min-h-[44px]"
          >
            {assigneeOptions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="lg:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#283E63] hover:bg-[#1E3252] dark:bg-[#7CE0BD] dark:hover:bg-[#91E5C8] px-3 py-2.5 text-sm font-semibold text-white dark:text-[#0B1320] min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            <span className="lg:hidden">Adicionar</span>
          </button>
        </div>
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
            filtered.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3 min-h-[60px] hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
              >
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
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {item.estimatedPrice > 0 && (
                    <span className="font-mono text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                      {maskEuro(item.estimatedPrice)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteShoppingItem(item.id)}
                    aria-label={`Remover ${item.title}`}
                    className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
