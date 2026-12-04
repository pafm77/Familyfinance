import type { ProductPriceRecord } from '@/src/types/family';

export const SUPERMARKET_STORES = [
  'Continente',
  'Pingo Doce',
  'Lidl',
  'Aldi',
  'Auchan',
  'Mercadona',
  'Intermarché',
  'Minipreço',
  'Outro',
] as const;

export interface SupermarketSearchProvider {
  id: string;
  name: string;
  buildSearchUrl: (query: string) => string;
}

export const SUPERMARKET_SEARCH_PROVIDERS: SupermarketSearchProvider[] = [
  {
    id: 'continente',
    name: 'Continente',
    buildSearchUrl: (q) => `https://www.continente.pt/pesquisa/?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'auchan',
    name: 'Auchan',
    buildSearchUrl: (q) => `https://www.auchan.pt/pt/pesquisa?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'pingo-doce',
    name: 'Pingo Doce (Mercadão)',
    buildSearchUrl: (q) =>
      `https://mercadao.pt/store/pingo-doce/search?query=${encodeURIComponent(q)}`,
  },
  {
    id: 'lidl',
    name: 'Lidl',
    buildSearchUrl: (q) => `https://www.lidl.pt/q/search?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'aldi',
    name: 'Aldi',
    buildSearchUrl: (q) => `https://www.aldi.pt/pesquisa.html?query=${encodeURIComponent(q)}`,
  },
  {
    id: 'intermarche',
    name: 'Intermarché',
    buildSearchUrl: (q) =>
      `https://lojaonline.intermarche.pt/pesquisa?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'kuantokusta',
    name: 'KuantoKusta',
    buildSearchUrl: (q) => `https://www.kuantokusta.pt/search?q=${encodeURIComponent(q)}`,
  },
];

const STOPWORDS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'em',
  'com',
  'sem',
  'para',
  'por',
  'e',
  'o',
  'a',
  'os',
  'as',
  'unid',
  'pack',
]);

export function normalizeProductKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token))
    .join(' ')
    .trim();
}

export function findMatchingPriceRecords(
  query: string,
  history: ProductPriceRecord[]
): ProductPriceRecord[] {
  const qKey = normalizeProductKey(query);
  if (!qKey) return [];
  const qTokens = qKey.split(' ').filter(Boolean);

  const scored: Array<{ rec: ProductPriceRecord; score: number }> = [];
  for (const rec of history) {
    const rKey = rec.normalizedKey || normalizeProductKey(rec.productName);
    if (!rKey) continue;

    if (rKey === qKey) {
      scored.push({ rec, score: 100 });
      continue;
    }

    if (rKey.includes(qKey) || qKey.includes(rKey)) {
      scored.push({ rec, score: 75 });
      continue;
    }

    const rTokens = new Set(rKey.split(' ').filter(Boolean));
    const overlap = qTokens.filter((t) => rTokens.has(t)).length;
    if (overlap >= 2 || (qTokens.length === 1 && overlap === 1)) {
      scored.push({ rec, score: 40 + overlap * 10 });
    }
  }

  // Keep latest record per (normalizedKey + store)
  const latestByStoreProduct = new Map<string, { rec: ProductPriceRecord; score: number }>();
  for (const item of scored) {
    const key = `${item.rec.normalizedKey}::${item.rec.store.trim().toLowerCase()}`;
    const existing = latestByStoreProduct.get(key);
    if (!existing || item.rec.recordedAtMs > existing.rec.recordedAtMs) {
      latestByStoreProduct.set(key, item);
    }
  }

  return Array.from(latestByStoreProduct.values())
    .sort((a, b) => b.score - a.score || a.rec.price - b.rec.price)
    .map((entry) => entry.rec);
}

export interface CheapestComparisonSummary {
  cheapest: ProductPriceRecord;
  alternatives: ProductPriceRecord[];
}

export function getCheapestStoreSummary(
  title: string,
  history: ProductPriceRecord[]
): CheapestComparisonSummary | null {
  const matches = findMatchingPriceRecords(title, history);
  if (matches.length === 0) return null;

  const byStore = new Map<string, ProductPriceRecord>();
  for (const m of matches) {
    const storeKey = m.store.trim().toLowerCase();
    const prev = byStore.get(storeKey);
    if (!prev || m.recordedAtMs > prev.recordedAtMs) {
      byStore.set(storeKey, m);
    }
  }

  const sortedByPrice = Array.from(byStore.values()).sort((a, b) => a.price - b.price);
  if (sortedByPrice.length === 0) return null;

  return {
    cheapest: sortedByPrice[0],
    alternatives: sortedByPrice.slice(1, 3),
  };
}

export function mergePriceRecords(
  existing: ProductPriceRecord[],
  incoming: Array<{
    productName: string;
    store: string;
    price: number;
    quantity?: string;
    source: 'manual' | 'receipt';
  }>
): ProductPriceRecord[] {
  const byKeyStore = new Map<string, ProductPriceRecord>();

  for (const rec of existing) {
    const nKey = rec.normalizedKey || normalizeProductKey(rec.productName);
    if (!nKey || !rec.store || rec.price <= 0) continue;
    const mapKey = `${nKey}::${rec.store.trim().toLowerCase()}`;
    const prev = byKeyStore.get(mapKey);
    if (!prev || rec.recordedAtMs > prev.recordedAtMs) {
      byKeyStore.set(mapKey, { ...rec, normalizedKey: nKey });
    }
  }

  const now = Date.now();
  incoming.forEach((item, idx) => {
    const cleanName = item.productName.trim().slice(0, 100);
    const cleanStore = item.store.trim().slice(0, 60);
    const nKey = normalizeProductKey(cleanName);
    if (!cleanName || !cleanStore || !nKey || !Number.isFinite(item.price) || item.price <= 0) {
      return;
    }
    const mapKey = `${nKey}::${cleanStore.toLowerCase()}`;
    byKeyStore.set(mapKey, {
      id: `prc_${now}_${idx}`,
      productName: cleanName,
      normalizedKey: nKey,
      store: cleanStore,
      price: Number(item.price.toFixed(2)),
      quantity: item.quantity?.trim().slice(0, 40) || undefined,
      source: item.source,
      recordedAtMs: now + idx,
    });
  });

  // Cap at 100 most recent entries so encrypted settings stay compact within Firestore limits
  return Array.from(byKeyStore.values())
    .sort((a, b) => b.recordedAtMs - a.recordedAtMs)
    .slice(0, 100);
}

export async function compressReceiptImage(file: File): Promise<{
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}> {
  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const fallbackMime = allowed.has(file.type)
    ? (file.type as 'image/jpeg' | 'image/png' | 'image/webp')
    : 'image/jpeg';

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1500;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Não foi possível processar a imagem neste navegador.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        URL.revokeObjectURL(objectUrl);
        const base64 = dataUrl.split(',')[1] ?? '';
        resolve({ base64, mimeType: 'image/jpeg' });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Erro ao comprimir imagem.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result ?? '');
        const base64 = res.split(',')[1] ?? '';
        if (!base64) {
          reject(new Error('Ficheiro de imagem inválido.'));
          return;
        }
        resolve({ base64, mimeType: fallbackMime });
      };
      reader.onerror = () => reject(new Error('Não foi possível ler o ficheiro selecionado.'));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}
