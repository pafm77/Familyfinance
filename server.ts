import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import webpush from 'web-push';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function readFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
      projectId?: unknown;
    };
    if (
      typeof raw.projectId === 'string' &&
      raw.projectId.trim() &&
      raw.projectId !== 'remixed-project-id'
    ) {
      return raw.projectId.trim();
    }
    return null;
  } catch {
    return null;
  }
}

let cachedAdminAuth: Auth | null = null;
function getFirebaseAdminAuth(): Auth | null {
  if (cachedAdminAuth) return cachedAdminAuth;
  const projectId = readFirebaseProjectId();
  if (!projectId) return null;
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  cachedAdminAuth = getAuth(app);
  return cachedAdminAuth;
}

async function requireFirebaseUser(req: Request, res: Response): Promise<string | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação necessária para esta operação.' });
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({ error: 'Token de sessão inválido.' });
    return null;
  }

  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) {
    res.status(503).json({ error: 'Configuração Firebase indisponível no servidor.' });
    return null;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return decoded.uid;
  } catch {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Volte a iniciar sessão.' });
    return null;
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getVapidConfig(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) {
    return null;
  }
  const rawSubject = process.env.VAPID_SUBJECT?.trim() || 'mailto:suporte@famfinanceapp.vercel.app';
  const subject =
    rawSubject.startsWith('mailto:') || rawSubject.startsWith('https://')
      ? rawSubject
      : 'mailto:suporte@famfinanceapp.vercel.app';
  return { publicKey, privateKey, subject };
}

function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }

  const ipType = net.isIP(lower);
  if (ipType === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    return false;
  }
  if (ipType === 6) {
    if (lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
      return true;
    }
  }
  return false;
}

interface ValidatedPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

function validatePushSubscription(raw: unknown): ValidatedPushSubscription | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof obj.endpoint !== 'string' || obj.endpoint.length < 16 || obj.endpoint.length > 1024) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(obj.endpoint);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || isPrivateOrLoopbackHost(parsed.hostname)) {
    return null;
  }

  const p256dh = typeof obj.keys?.p256dh === 'string' ? obj.keys.p256dh.trim() : '';
  const authKey = typeof obj.keys?.auth === 'string' ? obj.keys.auth.trim() : '';
  if (p256dh.length < 20 || p256dh.length > 256 || authKey.length < 10 || authKey.length > 128) {
    return null;
  }

  return {
    endpoint: obj.endpoint,
    keys: {
      p256dh,
      auth: authKey,
    },
  };
}

interface ParsedReceiptItem {
  name: string;
  quantity: string;
  price: number;
  categoryHint: string;
}

interface ParsedReceiptOutput {
  storeName: string;
  date: string;
  total: number;
  items: ParsedReceiptItem[];
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  // Health & capability status (boolean only, never exposes secrets)
  app.get('/api/health', (_req, res) => {
    const vapid = getVapidConfig();
    res.json({
      ok: true,
      aiConfigured: Boolean(getGeminiClient()),
      pushConfigured: Boolean(vapid),
    });
  });

  // Web Push public config
  app.get('/api/push/config', (_req, res) => {
    const vapid = getVapidConfig();
    res.json({
      configured: Boolean(vapid),
      publicKey: vapid?.publicKey ?? null,
    });
  });

  // Generate free VAPID keys on demand for user to paste into Settings > Secrets
  app.post('/api/push/generate-vapid', async (req, res) => {
    const uid = await requireFirebaseUser(req, res);
    if (!uid) return;

    const keys = webpush.generateVAPIDKeys();
    return res.json({
      publicKey: keys.publicKey,
      privateKey: keys.privateKey,
    });
  });

  // Dispatch Web Push notifications to family member subscriptions
  app.post('/api/push/notify', async (req, res) => {
    const uid = await requireFirebaseUser(req, res);
    if (!uid) return;

    const vapid = getVapidConfig();
    if (!vapid) {
      return res.status(503).json({
        error:
          'As chaves Push (VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY) ainda não estão configuradas nos Secrets do servidor.',
      });
    }

    const body = req.body as {
      subscriptions?: unknown;
      title?: unknown;
      body?: unknown;
      url?: unknown;
      tag?: unknown;
    };

    if (!Array.isArray(body?.subscriptions) || body.subscriptions.length === 0) {
      return res.status(400).json({ error: 'Nenhuma subscrição de dispositivo fornecida.' });
    }

    const cleanSubs = body.subscriptions
      .slice(0, 10)
      .map(validatePushSubscription)
      .filter((s): s is ValidatedPushSubscription => s !== null);

    if (cleanSubs.length === 0) {
      return res.status(400).json({ error: 'Subscrições de notificação inválidas.' });
    }

    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 80)
        : 'Family Finance';
    const messageBody =
      typeof body.body === 'string' && body.body.trim()
        ? body.body.trim().slice(0, 200)
        : 'Nova atualização no seu agregado familiar.';
    const url =
      typeof body.url === 'string' && body.url.startsWith('/') && body.url.length <= 120
        ? body.url
        : '/';
    const tag =
      typeof body.tag === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(body.tag)
        ? body.tag
        : 'family-finance-alert';

    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
    const payload = JSON.stringify({ title, body: messageBody, url, tag });

    const expiredEndpoints: string[] = [];
    let sentCount = 0;
    let failedCount = 0;

    const results = await Promise.allSettled(
      cleanSubs.map((sub) => webpush.sendNotification(sub, payload, { TTL: 86400 }))
    );

    results.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        sentCount += 1;
      } else {
        failedCount += 1;
        const statusCode = (result.reason as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.push(cleanSubs[idx].endpoint);
        }
      }
    });

    return res.json({
      sentCount,
      failedCount,
      expiredEndpoints,
    });
  });

  // Test push notification with optional 0-8s delay so user can lock phone / close app
  app.post('/api/push/test', async (req, res) => {
    const uid = await requireFirebaseUser(req, res);
    if (!uid) return;

    const vapid = getVapidConfig();
    if (!vapid) {
      return res.status(503).json({
        error:
          'Configure primeiro VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY nos Secrets para enviar notificações com a app fechada.',
      });
    }

    const body = req.body as {
      subscription?: unknown;
      delaySeconds?: unknown;
    };

    const sub = validatePushSubscription(body?.subscription);
    if (!sub) {
      return res.status(400).json({ error: 'Subscrição Push deste dispositivo inválida.' });
    }

    const rawDelay = typeof body?.delaySeconds === 'number' ? Math.round(body.delaySeconds) : 0;
    const delaySeconds = Math.max(0, Math.min(8, Number.isFinite(rawDelay) ? rawDelay : 0));

    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
    const payload = JSON.stringify({
      title: 'Family Finance · Teste Push',
      body: 'As notificações push estão ativas neste dispositivo, mesmo com a aplicação fechada.',
      url: '/',
      tag: 'family-finance-test',
    });

    if (delaySeconds > 0) {
      setTimeout(() => {
        void webpush.sendNotification(sub, payload, { TTL: 300 }).catch(() => {});
      }, delaySeconds * 1000);
      return res.status(202).json({ scheduled: true, delaySeconds });
    }

    try {
      await webpush.sendNotification(sub, payload, { TTL: 300 });
      return res.json({ sent: true });
    } catch (err) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        return res.status(410).json({
          expired: true,
          error: 'A subscrição deste navegador expirou. Volte a ativar as notificações neste dispositivo.',
        });
      }
      return res.status(502).json({
        error: 'Não foi possível entregar a notificação push neste momento.',
      });
    }
  });

  // 1. Public supermarket flyer & price search via Gemini Search Grounding
  app.post('/api/prices/search', async (req, res) => {
    try {
      const body = req.body as { query?: unknown; store?: unknown } | undefined;
      const rawQuery = typeof body?.query === 'string' ? body.query.trim() : '';
      const rawStore = typeof body?.store === 'string' ? body.store.trim() : '';

      if (!rawQuery || rawQuery.length > 120) {
        return res.status(400).json({
          error: 'Indique o nome do produto a pesquisar (máximo 120 caracteres).',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'A pesquisa online com IA requer a chave GEMINI_API_KEY configurada no servidor (Settings > Secrets). Pode continuar a usar os links diretos das lojas e o histórico da família.',
        });
      }

      const safeStore = rawStore.slice(0, 60);
      const storeScope = safeStore
        ? `com foco no supermercado ${safeStore} e alternativas em Portugal`
        : 'nos principais supermercados em Portugal (Continente, Pingo Doce, Lidl, Aldi, Auchan, Mercadona, Intermarché)';

      const prompt = `Pesquisa preços públicos atuais, promoções ou folhetos em Portugal para o produto: "${rawQuery}" ${storeScope}.

Regras obrigatórias:
- Responde em Português Europeu (pt-PT), de forma clara, curta e organizada por supermercado ou fonte.
- Indica sempre a embalagem/quantidade associada ao preço quando estiver visível (ex: 1 L, 6x1L, 500 g).
- Se não encontrares preço público indexado recente para um ou mais supermercados, diz isso com transparência e NUNCA inventes valores.
- Termina com uma linha rápida de resumo indicando a melhor referência encontrada.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          systemInstruction:
            'És um assistente de comparação de preços de supermercado em Portugal. Apresenta apenas preços e promoções reais encontrados na pesquisa web, sem inventar valores.',
        },
      });

      const summary = response.text?.trim() ?? '';
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUrls = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];

      for (const chunk of rawChunks) {
        const web = (chunk as { web?: { uri?: unknown; title?: unknown } }).web;
        if (web && isSafeHttpUrl(web.uri) && !seenUrls.has(web.uri)) {
          seenUrls.add(web.uri);
          sources.push({
            title:
              typeof web.title === 'string' && web.title.trim()
                ? web.title.trim().slice(0, 120)
                : new URL(web.uri).hostname,
            uri: web.uri,
          });
        }
      }

      return res.json({
        summary:
          summary ||
          'Não foram encontrados preços públicos indexados suficientes para este artigo neste momento. Utilize os links diretos dos supermercados acima.',
        sources: sources.slice(0, 8),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar preços online.';
      console.error('[api/prices/search]', msg);
      return res.status(502).json({
        error: 'Não foi possível concluir a pesquisa online neste momento. Tente novamente.',
      });
    }
  });

  // 2. Receipt photo OCR & price extraction via Gemini multimodal
  app.post('/api/receipts/parse', async (req, res) => {
    try {
      const body = req.body as { imageBase64?: unknown; mimeType?: unknown } | undefined;
      const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim() : '';
      let imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';

      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        return res.status(400).json({
          error: 'Formato de imagem não suportado. Utilize JPG, PNG ou WebP.',
        });
      }

      const dataPrefixIdx = imageBase64.indexOf('base64,');
      if (dataPrefixIdx !== -1) {
        imageBase64 = imageBase64.slice(dataPrefixIdx + 7);
      }

      if (!imageBase64 || imageBase64.length < 50 || imageBase64.length > 9_500_000) {
        return res.status(400).json({
          error: 'A imagem do talão é inválida ou demasiado grande.',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'A leitura automática de talões requer a chave GEMINI_API_KEY configurada no servidor (Settings > Secrets).',
        });
      }

      const prompt = `Analisa a fotografia deste talão de compras/supermercado em Portugal.
Extrai:
1. storeName: nome normalizado da loja (ex: "Continente", "Pingo Doce", "Lidl", "Aldi", "Auchan", "Mercadona", "Intermarché", "Minipreço", ou o nome impresso no topo).
2. date: data da compra no formato YYYY-MM-DD (ou string vazia se ilegível).
3. total: valor total pago em euros (número positivo, ou soma dos artigos se o total não estiver visível).
4. items: lista dos produtos comprados (ignora linhas de IVA, NIF, troco, subtotais ou descontos em cartão se não representarem um artigo). Para cada artigo devolve:
   - name: nome legível em Português (corrige abreviaturas óbvias de talão quando claro, ex: "LT M/G" -> "Leite Meio-Gordo")
   - quantity: quantidade ou peso (ex: "1 unid.", "2 unid.", "1,2 kg")
   - price: preço final da linha em euros (número decimal positivo)
   - categoryHint: sugestão curta de categoria (ex: "Supermercado", "Alimentação", "Farmácia", "Padaria")`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              storeName: { type: Type.STRING },
              date: { type: Type.STRING },
              total: { type: Type.NUMBER },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    quantity: { type: Type.STRING },
                    price: { type: Type.NUMBER },
                    categoryHint: { type: Type.STRING },
                  },
                  required: ['name', 'quantity', 'price', 'categoryHint'],
                },
              },
            },
            required: ['storeName', 'date', 'total', 'items'],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as Partial<ParsedReceiptOutput>;

      const cleanItems: ParsedReceiptItem[] = Array.isArray(parsed.items)
        ? parsed.items
            .map((it) => ({
              name: typeof it?.name === 'string' ? it.name.trim().slice(0, 100) : '',
              quantity:
                typeof it?.quantity === 'string' && it.quantity.trim()
                  ? it.quantity.trim().slice(0, 40)
                  : '1 unid.',
              price:
                typeof it?.price === 'number' && Number.isFinite(it.price) && it.price > 0
                  ? Number(it.price.toFixed(2))
                  : 0,
              categoryHint:
                typeof it?.categoryHint === 'string' && it.categoryHint.trim()
                  ? it.categoryHint.trim().slice(0, 60)
                  : 'Supermercado',
            }))
            .filter((it) => it.name.length > 0 && it.price > 0)
        : [];

      const computedSum = cleanItems.reduce((acc, it) => acc + it.price, 0);
      const total =
        typeof parsed.total === 'number' && Number.isFinite(parsed.total) && parsed.total > 0
          ? Number(parsed.total.toFixed(2))
          : Number(computedSum.toFixed(2));

      return res.json({
        storeName:
          typeof parsed.storeName === 'string' && parsed.storeName.trim()
            ? parsed.storeName.trim().slice(0, 60)
            : 'Supermercado',
        date: typeof parsed.date === 'string' ? parsed.date.trim().slice(0, 20) : '',
        total,
        items: cleanItems,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao analisar talão.';
      console.error('[api/receipts/parse]', msg);
      return res.status(502).json({
        error:
          'Não foi possível ler o talão. Certifique-se de que a fotografia está nítida e bem iluminada.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Family Finance server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
