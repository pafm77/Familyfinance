import React, { useMemo, useState } from 'react';
import { Check, CheckSquare, Plus, ShoppingBag, Square, Trash2 } from 'lucide-react';
import { useFamilyVault } from '@/src/context/FamilyVaultContext';
import { ALL_BUDGET_CATEGORIES, MONTH_NAMES_PT } from '@/src/data/budget2026Seed';
import { formatEuro } from '@/src/lib/analytics';
import type { ShoppingListName } from '@/src/types/family';

interface ShoppingListViewProps {
  selectedYear: number;
  selectedMonth: number;
}

const LIST_TABS: Array<'Todas' | ShoppingListName> = [
  'Todas',
  'Supermercado',
  'Alice & Farmácia',
  'Casa & Animal',
  'Outros',
];

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({
  selectedYear,
  selectedMonth,
}) => {
  const {
    shoppingItems,
    addShoppingItem,
    toggleShoppingItem,
    deleteShoppingItem,
    checkoutShoppingToBudget,
  } = useFamilyVault();

  const [activeList, setActiveList] = useState<'Todas' | ShoppingListName>('Todas');
  const [title, setTitle] = useState('');
  const [listName, setListName] = useState<ShoppingListName>('Supermercado');
  const [budgetCategory, setBudgetCategory] = useState('Supermercado');
  const [quantity, setQuantity] = useState('1 unid.');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [assignee, setAssignee] = useState<'Pedro' | 'Cônjuge' | 'Ambos'>('Ambos');
  const [checkoutBanner, setCheckoutBanner] = useState('');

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
        `${count} item(ns) (${formatEuro(checkedTotal)}) registados em ${MONTH_NAMES_PT[selectedMonth - 1]} ${selectedYear}.`
      );
      setTimeout(() => setCheckoutBanner(''), 5000);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold text-zinc-950 dark:text-white">
            Listas de Compras
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 tabular-nums">
            Pendentes: {formatEuro(pendingTotal)} · No carrinho: {formatEuro(checkedTotal)}
          </p>
        </div>

        {checkedItems.length > 0 && (
          <button
            type="button"
            onClick={handleCheckout}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 dark:bg-zinc-100 px-4 py-2 text-xs font-medium text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <ShoppingBag className="h-4 w-4" />
            Lançar {checkedItems.length} no Orçamento ({formatEuro(checkedTotal)})
          </button>
        )}
      </div>

      {checkoutBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] px-4 py-3 text-xs font-medium text-zinc-900 dark:text-zinc-100">
          <Check className="h-4 w-4 shrink-0" />
          <span>{checkoutBanner}</span>
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Adicionar produto (ex: Fraldas Alice, Leite...)"
            className="lg:col-span-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white min-h-[44px]"
            required
          />
          <select
            aria-label="Lista"
            value={listName}
            onChange={(e) => {
              const ln = e.target.value as ShoppingListName;
              setListName(ln);
              if (ln === 'Supermercado') setBudgetCategory('Supermercado');
              else if (ln === 'Alice & Farmácia') setBudgetCategory('ALICE (fraldas, roupa)');
              else if (ln === 'Casa & Animal') setBudgetCategory('Despesas com alimentação de animal doméstico');
            }}
            className="lg:col-span-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2.5 text-sm text-zinc-900 dark:text-white min-h-[44px]"
          >
            <option value="Supermercado">Supermercado</option>
            <option value="Alice & Farmácia">Alice & Farmácia</option>
            <option value="Casa & Animal">Casa & Animal</option>
            <option value="Outros">Outros</option>
          </select>
          <select
            aria-label="Categoria do Orçamento"
            value={budgetCategory}
            onChange={(e) => setBudgetCategory(e.target.value)}
            className="lg:col-span-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2.5 text-sm text-zinc-900 dark:text-white min-h-[44px]"
          >
            {ALL_BUDGET_CATEGORIES.D1.map((c) => (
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
            className="lg:col-span-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2.5 text-sm text-zinc-900 dark:text-white min-h-[44px]"
          />
          <input
            type="number"
            step="0.01"
            min="0"
            value={estimatedPrice}
            onChange={(e) => setEstimatedPrice(e.target.value)}
            placeholder="€ Est."
            className="lg:col-span-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2.5 text-sm font-mono text-zinc-900 dark:text-white min-h-[44px]"
          />
          <select
            aria-label="Responsável"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value as 'Pedro' | 'Cônjuge' | 'Ambos')}
            className="lg:col-span-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] px-2.5 py-2.5 text-sm text-zinc-900 dark:text-white min-h-[44px]"
          >
            <option value="Ambos">Ambos</option>
            <option value="Pedro">Pedro</option>
            <option value="Cônjuge">Cônjuge</option>
          </select>
          <button
            type="submit"
            className="lg:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-950 dark:bg-zinc-100 px-3 py-2.5 text-sm font-medium text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            <span className="lg:hidden">Adicionar</span>
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
        <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center gap-1 overflow-x-auto">
          {LIST_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveList(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeList === tab
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Lista vazia nesta categoria.
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3 min-h-[60px] hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40"
              >
                <button
                  type="button"
                  onClick={() => toggleShoppingItem(item)}
                  className="flex items-center gap-3 text-left flex-1 min-w-0 min-h-[44px]"
                >
                  {item.checked ? (
                    <CheckSquare className="h-4.5 w-4.5 text-zinc-900 dark:text-zinc-100 shrink-0" />
                  ) : (
                    <Square className="h-4.5 w-4.5 text-zinc-300 dark:text-zinc-600 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium truncate ${
                        item.checked
                          ? 'line-through text-zinc-400 dark:text-zinc-500'
                          : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="text-xs text-zinc-400 dark:text-zinc-500 truncate">
                      {item.listName} · {item.quantity} · {item.assignee} · {item.budgetCategory}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {item.estimatedPrice > 0 && (
                    <span className="font-mono text-xs font-medium text-zinc-600 dark:text-zinc-300 tabular-nums">
                      {formatEuro(item.estimatedPrice)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteShoppingItem(item.id)}
                    aria-label={`Remover ${item.title}`}
                    className="p-2 text-zinc-400 hover:text-red-700 dark:hover:text-red-400 min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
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
