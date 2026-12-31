import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createBiometricPushRouter, createIntegrationsInternalRouter } from './server/integrations.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BOOTSTRAP_ADMIN_EMAIL = 'waledahmed5544@gmail.com';
const PORT = Number(process.env.PORT || 3000);

type ApiScope =
  | 'products:read'
  | 'products:write'
  | 'invoices:read'
  | 'orders:create'
  | 'settings:read';

type WebhookEvent =
  | 'order.created'
  | 'invoice.created'
  | 'product.updated'
  | 'stock.low';

interface SyncedApiKey {
  id: string;
  label: string;
  prefix: string;
  keyHash: string;
  scopes: ApiScope[];
  allowedOrigins: string[];
  rateLimitPerMin: number;
  active: boolean;
}

interface SyncedWebhook {
  id: string;
  label: string;
  url: string;
  signingSecret: string;
  events: WebhookEvent[];
  active: boolean;
}

interface SyncedProduct {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  unit: string;
  buyPrice: number;
  sellPrice: number;
  quantity: number;
  minStock: number;
  supplier: string;
  notes: string;
  updatedAt?: string;
}

interface SyncedInvoiceItem {
  productId: string;
  name: string;
  barcode: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface SyncedInvoice {
  id: string;
  invoiceNumber: string;
  type: 'sale' | 'purchase';
  customerName: string;
  items: SyncedInvoiceItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: 'cash' | 'card' | 'transfer' | 'credit';
  status: 'completed' | 'cancelled';
  dateKey: string;
  notes: string;
  createdAt?: string;
}

interface SyncedSettings {
  businessName: string;
  businessPhone: string;
  businessAddress: string;
  currency: string;
  taxRate: number;
}

type PendingAction =
  | {
      actionId: string;
      kind: 'create_order';
      createdAt: string;
      keyLabel: string;
      payload: {
        customerName: string;
        customerContact: string;
        items: Array<{ productId: string; quantity: number; unitPrice: number }>;
        discount: number;
        taxRate: number;
        paymentMethod: 'cash' | 'card' | 'transfer' | 'credit';
        notes: string;
      };
    }
  | {
      actionId: string;
      kind: 'create_product';
      createdAt: string;
      keyLabel: string;
      payload: {
        name: string;
        sku: string;
        barcode: string;
        category: string;
        unit: string;
        buyPrice: number;
        sellPrice: number;
        quantity: number;
        minStock: number;
        supplier: string;
        notes: string;
      };
    }
  | {
      actionId: string;
      kind: 'adjust_stock';
      createdAt: string;
      keyLabel: string;
      payload: {
        productId: string;
        deltaQty: number;
        note: string;
      };
    };

interface ApiRequestLog {
  id: string;
  method: string;
  path: string;
  status: number;
  keyLabel: string;
  summary: string;
  timestamp: string;
}

interface WorkspaceState {
  workspaceId: string;
  lastSyncAt: string;
  keys: SyncedApiKey[];
  webhooks: SyncedWebhook[];
  products: SyncedProduct[];
  invoices: SyncedInvoice[];
  settings: SyncedSettings;
  pendingActions: PendingAction[];
  logs: ApiRequestLog[];
}

interface KeyUsageMeta {
  requestsCount: number;
  lastUsedAt: string;
}

interface FirebaseConfigFile {
  projectId: string;
  firestoreDatabaseId: string;
}

const VALID_SCOPES = new Set<ApiScope>([
  'products:read',
  'products:write',
  'invoices:read',
  'orders:create',
  'settings:read',
]);

const VALID_WEBHOOK_EVENTS = new Set<WebhookEvent>([
  'order.created',
  'invoice.created',
  'product.updated',
  'stock.low',
]);

const VALID_PAYMENT_METHODS = new Set(['cash', 'card', 'transfer', 'credit']);

function loadFirebaseConfig(): FirebaseConfigFile {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf-8');
  const parsed = JSON.parse(raw) as Partial<FirebaseConfigFile>;
  if (!parsed.projectId || typeof parsed.projectId !== 'string') {
    throw new Error('Missing projectId in firebase-applet-config.json');
  }
  return {
    projectId: parsed.projectId,
    firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
  };
}

const firebaseCfg = loadFirebaseConfig();

// ---------- In-memory isolated workspace gateway store ----------
const workspaces = new Map<string, WorkspaceState>();
const keyUsageMap = new Map<string, KeyUsageMeta>(); // `${workspaceId}:${keyId}`
const rateBuckets = new Map<string, number[]>(); // `${workspaceId}:${keyId}` -> epoch ms array

function getOrCreateWorkspace(workspaceId: string): WorkspaceState {
  let ws = workspaces.get(workspaceId);
  if (!ws) {
    ws = {
      workspaceId,
      lastSyncAt: '',
      keys: [],
      webhooks: [],
      products: [],
      invoices: [],
      settings: {
        businessName: 'RaHaF_Soft',
        businessPhone: '',
        businessAddress: '',
        currency: 'ج.م',
        taxRate: 0,
      },
      pendingActions: [],
      logs: [],
    };
    workspaces.set(workspaceId, ws);
  }
  return ws;
}

function recordLog(
  ws: WorkspaceState,
  method: string,
  reqPath: string,
  status: number,
  keyLabel: string,
  summary: string
): void {
  ws.logs.unshift({
    id: 'log_' + crypto.randomBytes(6).toString('hex'),
    method,
    path: reqPath.slice(0, 120),
    status,
    keyLabel: keyLabel.slice(0, 80),
    summary: summary.slice(0, 180),
    timestamp: new Date().toISOString(),
  });
  if (ws.logs.length > 50) {
    ws.logs.length = 50;
  }
}

// ---------- Safe sanitization helpers ----------
function clampStr(val: unknown, max: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

function clampNum(val: unknown, min: number, max: number, fallback = min): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isSafeId(val: unknown): val is string {
  return typeof val === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(val);
}

function isValidWorkspaceId(val: unknown): val is string {
  return typeof val === 'string' && /^[a-zA-Z0-9_-]{2,64}$/.test(val);
}

function isSha256Hex(val: unknown): val is string {
  return typeof val === 'string' && /^[a-f0-9]{64}$/.test(val);
}

function hasUnsafeKeys(obj: unknown): boolean {
  if (!obj || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) return obj.some((item) => hasUnsafeKeys(item));
  for (const key of Object.keys(obj as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return true;
    if (hasUnsafeKeys((obj as Record<string, unknown>)[key])) return true;
  }
  return false;
}

// ---------- Google / Firebase ID Token verification (no IAM required) ----------
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(5000) });
  if (!resp.ok) {
    throw new Error('Failed to fetch Google public certificates');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const match = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Math.min(Number(match[1]), 3600) : 300;
  cachedCerts = {
    certs,
    expiresAt: now + maxAgeSec * 1000,
  };
  return certs;
}

function decodeBase64Url(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  rawToken: string;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseToken> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed token');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token algorithm or key ID');
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown signing key');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const validSig = verifier.verify(cert, decodeBase64Url(signatureB64));
  if (!validSig) {
    throw new Error('Invalid token signature');
  }

  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf-8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIss = `https://securetoken.google.com/${firebaseCfg.projectId}`;
  if (payload.aud !== firebaseCfg.projectId) {
    throw new Error('Invalid token audience');
  }
  if (payload.iss !== expectedIss) {
    throw new Error('Invalid token issuer');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Invalid token subject');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new Error('Invalid token issue time');
  }
  if (payload.email_verified !== true) {
    throw new Error('Email not verified');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: true,
    rawToken: token,
  };
}

interface VerifiedManagerSession {
  uid: string;
  email: string;
  role: 'admin' | 'manager';
  workspaceId: string;
}

async function resolveManagerFromFirestore(
  verified: VerifiedFirebaseToken
): Promise<VerifiedManagerSession> {
  if (!isSafeId(verified.uid)) {
    throw new Error('Invalid user ID');
  }
  const encodedDb = encodeURIComponent(firebaseCfg.firestoreDatabaseId);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseCfg.projectId
  )}/databases/${encodedDb}/documents/users/${encodeURIComponent(verified.uid)}`;

  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${verified.rawToken}` },
    signal: AbortSignal.timeout(5000),
  });

  const isBootAdmin = verified.email === BOOTSTRAP_ADMIN_EMAIL && verified.emailVerified;

  if (!resp.ok) {
    if (isBootAdmin) {
      return {
        uid: verified.uid,
        email: verified.email,
        role: 'admin',
        workspaceId: 'main',
      };
    }
    throw new Error('Unauthorized workspace profile');
  }

  const docJson = (await resp.json()) as {
    fields?: Record<string, { stringValue?: string; booleanValue?: boolean }>;
  };
  const fields = docJson.fields || {};
  const roleStr = fields.role?.stringValue || 'viewer';
  const active = fields.active?.booleanValue === true;
  const wsFromDoc = fields.workspaceId?.stringValue || '';

  if (isBootAdmin) {
    return {
      uid: verified.uid,
      email: verified.email,
      role: 'admin',
      workspaceId: isValidWorkspaceId(wsFromDoc) ? wsFromDoc : 'main',
    };
  }

  if (!active || (roleStr !== 'admin' && roleStr !== 'manager')) {
    throw new Error('Manager or admin role required');
  }
  if (!isValidWorkspaceId(wsFromDoc)) {
    throw new Error('No isolated workspace assigned to this account');
  }

  return {
    uid: verified.uid,
    email: verified.email,
    role: roleStr,
    workspaceId: wsFromDoc,
  };
}

// ---------- SSRF-hardened Webhook Validation & Dispatch ----------
function isPrivateOrReservedIp(ip: string): boolean {
  const ipVersion = net.isIP(ip);
  if (ipVersion === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (ipVersion === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::' || normalized === '0:0:0:0:0:0:0:1') {
      return true;
    }
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80') || normalized.startsWith('ff')) return true;
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7);
      if (net.isIP(mapped) === 4) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }
  return true;
}

async function assertSafeWebhookUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('رابط Webhook غير صالح.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('يُسمح فقط بروابط HTTP أو HTTPS.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('غير مسموح بوجود بيانات اعتماد داخل رابط Webhook.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('غير مسموح باستهداف عناوين محلية أو داخلية.');
  }
  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('غير مسموح باستهداف شبكات خاصة أو محلية.');
    }
    return parsed;
  }
  const resolved = await dns.lookup(hostname, { all: true });
  if (!resolved.length) {
    throw new Error('تعذر تحليل نطاق رابط Webhook.');
  }
  for (const addr of resolved) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new Error('النطاق يشير إلى عنوان داخلي غير مسموح به.');
    }
  }
  return parsed;
}

async function sendSignedWebhook(
  hook: SyncedWebhook,
  event: WebhookEvent,
  workspaceId: string,
  data: Record<string, unknown>
): Promise<{ ok: boolean; status: number; error?: string }> {
  try {
    const safeUrl = await assertSafeWebhookUrl(hook.url);
    const bodyStr = JSON.stringify({
      event,
      workspaceId,
      timestamp: new Date().toISOString(),
      data,
    });
    const sig = crypto
      .createHmac('sha256', hook.signingSecret)
      .update(bodyStr)
      .digest('hex');

    const resp = await fetch(safeUrl.toString(), {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'RaHaF-Soft-Webhook/1.0',
        'X-RaHaF-Event': event,
        'X-RaHaF-Signature': `sha256=${sig}`,
      },
      body: bodyStr,
      signal: AbortSignal.timeout(5000),
    });

    return { ok: resp.ok, status: resp.status };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Webhook delivery failed',
    };
  }
}

function dispatchWorkspaceWebhooks(
  ws: WorkspaceState,
  event: WebhookEvent,
  data: Record<string, unknown>
): void {
  const activeHooks = ws.webhooks.filter((h) => h.active && h.events.includes(event));
  for (const hook of activeHooks) {
    void sendSignedWebhook(hook, event, ws.workspaceId, data);
  }
}

// ---------- API Key auth & rate limit helpers ----------
interface ResolvedApiCaller {
  workspace: WorkspaceState;
  key: SyncedApiKey;
}

function extractApiKey(req: Request): string {
  const headerKey = req.header('x-api-key');
  if (headerKey && headerKey.trim()) return headerKey.trim();
  const auth = req.header('authorization') || '';
  if (auth.startsWith('Bearer ')) {
    const candidate = auth.slice(7).trim();
    if (candidate.startsWith('rhf_live_')) return candidate;
  }
  return '';
}

function authenticateApiKey(rawKey: string): ResolvedApiCaller | null {
  if (!rawKey || !rawKey.startsWith('rhf_live_') || rawKey.length > 160) {
    return null;
  }
  const incomingHashBuf = crypto.createHash('sha256').update(rawKey).digest();
  let matched: ResolvedApiCaller | null = null;

  for (const ws of workspaces.values()) {
    for (const key of ws.keys) {
      if (!key.active || !isSha256Hex(key.keyHash)) continue;
      const storedHashBuf = Buffer.from(key.keyHash, 'hex');
      if (
        storedHashBuf.length === incomingHashBuf.length &&
        crypto.timingSafeEqual(storedHashBuf, incomingHashBuf)
      ) {
        matched = { workspace: ws, key };
      }
    }
  }
  return matched;
}

function checkRateLimit(workspaceId: string, key: SyncedApiKey): { allowed: boolean; retryAfterSec: number } {
  const bucketKey = `${workspaceId}:${key.id}`;
  const now = Date.now();
  const windowMs = 60_000;
  const limit = Math.max(10, Math.min(300, Number(key.rateLimitPerMin) || 60));
  const recent = (rateBuckets.get(bucketKey) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= limit) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    rateBuckets.set(bucketKey, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  rateBuckets.set(bucketKey, recent);
  return { allowed: true, retryAfterSec: 0 };
}

function applyKeyCorsHeaders(req: Request, res: Response, key: SyncedApiKey): boolean {
  const origin = req.header('origin');
  if (!origin) return true;
  if (!Array.isArray(key.allowedOrigins) || key.allowedOrigins.length === 0) {
    return true;
  }
  if (key.allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key, Authorization');
    return true;
  }
  return false;
}

function requireManagerAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token' });
    return;
  }
  verifyFirebaseIdToken(token)
    .then((verified) => resolveManagerFromFirestore(verified))
    .then((session) => {
      (req as Request & { manager?: VerifiedManagerSession }).manager = session;
      next();
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : 'Unauthorized';
      const status = msg.includes('required') || msg.includes('workspace') ? 403 : 401;
      res.status(status).json({ error: msg });
    });
}

function requireApiScope(scope: ApiScope) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const rawKey = extractApiKey(req);
    const caller = authenticateApiKey(rawKey);
    if (!caller) {
      res.status(401).json({
        error: 'invalid_api_key',
        message: 'مفتاح API غير صحيح أو غير مفعّل أو لم تتم مزامنة البرنامج بعد.',
      });
      return;
    }

    const { workspace, key } = caller;
    const corsOk = applyKeyCorsHeaders(req, res, key);
    if (req.header('origin') && key.allowedOrigins.length > 0 && !corsOk) {
      res.status(403).json({
        error: 'origin_not_allowed',
        message: 'هذا النطاق غير مسموح له باستخدام مفتاح API هذا.',
      });
      return;
    }

    if (!key.scopes.includes(scope)) {
      recordLog(workspace, req.method, req.originalUrl, 403, key.label, `رفض صلاحية: ${scope}`);
      res.status(403).json({
        error: 'insufficient_scope',
        message: `هذا المفتاح لا يملك الصلاحية المطلوبة: ${scope}`,
      });
      return;
    }

    const rate = checkRateLimit(workspace.workspaceId, key);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      recordLog(workspace, req.method, req.originalUrl, 429, key.label, 'تجاوز حد الطلبات');
      res.status(429).json({
        error: 'rate_limit_exceeded',
        message: 'تم تجاوز الحد المسموح للطلبات في الدقيقة.',
        retryAfterSeconds: rate.retryAfterSec,
      });
      return;
    }

    const usageKey = `${workspace.workspaceId}:${key.id}`;
    const prevUsage = keyUsageMap.get(usageKey) || { requestsCount: 0, lastUsedAt: '' };
    keyUsageMap.set(usageKey, {
      requestsCount: prevUsage.requestsCount + 1,
      lastUsedAt: new Date().toISOString(),
    });

    (req as Request & { apiCaller?: ResolvedApiCaller }).apiCaller = caller;
    next();
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers for API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Block prototype pollution keys on parsed JSON
  const checkBodySafety = (req: Request, res: Response, next: NextFunction) => {
    if (req.body && hasUnsafeKeys(req.body)) {
      res.status(400).json({ error: 'invalid_payload', message: 'Invalid JSON keys detected.' });
      return;
    }
    next();
  };

  // ---------- Internal Sync Routes (Verified Firebase Manager/Admin) ----------
  const internalRouter = express.Router();
  internalRouter.use(express.json({ limit: '2mb' }));
  internalRouter.use(checkBodySafety);
  internalRouter.use(requireManagerAuth);

  internalRouter.post('/sync', (req, res) => {
    const manager = (req as Request & { manager: VerifiedManagerSession }).manager;
    const ws = getOrCreateWorkspace(manager.workspaceId);
    const body = (req.body || {}) as Record<string, unknown>;

    if (Array.isArray(body.keys)) {
      ws.keys = body.keys.slice(0, 50).flatMap((raw) => {
        if (!raw || typeof raw !== 'object') return [];
        const k = raw as Record<string, unknown>;
        if (!isSafeId(k.id) || !isSha256Hex(k.keyHash)) return [];
        const scopes = Array.isArray(k.scopes)
          ? (k.scopes.filter((s): s is ApiScope => typeof s === 'string' && VALID_SCOPES.has(s as ApiScope)))
          : [];
        const allowedOrigins = Array.isArray(k.allowedOrigins)
          ? k.allowedOrigins
              .filter((o): o is string => typeof o === 'string')
              .map((o) => o.trim())
              .filter((o) => {
                try {
                  const u = new URL(o);
                  return (u.protocol === 'https:' || u.protocol === 'http:') && u.origin === o;
                } catch {
                  return false;
                }
              })
              .slice(0, 10)
          : [];
        return [
          {
            id: k.id,
            label: clampStr(k.label, 120) || 'API Key',
            prefix: clampStr(k.prefix, 40),
            keyHash: k.keyHash,
            scopes,
            allowedOrigins,
            rateLimitPerMin: clampNum(k.rateLimitPerMin, 10, 300, 60),
            active: k.active === true,
          },
        ];
      });
    }

    if (Array.isArray(body.webhooks)) {
      ws.webhooks = body.webhooks.slice(0, 20).flatMap((raw) => {
        if (!raw || typeof raw !== 'object') return [];
        const h = raw as Record<string, unknown>;
        const urlStr = clampStr(h.url, 500);
        if (!isSafeId(h.id) || !/^https?:\/\/.+/.test(urlStr)) return [];
        const secret = clampStr(h.signingSecret, 128);
        if (secret.length < 16) return [];
        const events = Array.isArray(h.events)
          ? h.events.filter(
              (ev): ev is WebhookEvent => typeof ev === 'string' && VALID_WEBHOOK_EVENTS.has(ev as WebhookEvent)
            )
          : [];
        return [
          {
            id: h.id,
            label: clampStr(h.label, 120) || 'Webhook',
            url: urlStr,
            signingSecret: secret,
            events,
            active: h.active === true,
          },
        ];
      });
    }

    if (Array.isArray(body.products)) {
      ws.products = body.products.slice(0, 500).flatMap((raw) => {
        if (!raw || typeof raw !== 'object') return [];
        const p = raw as Record<string, unknown>;
        if (!isSafeId(p.id)) return [];
        return [
          {
            id: p.id,
            name: clampStr(p.name, 160),
            sku: clampStr(p.sku, 64),
            barcode: clampStr(p.barcode, 64),
            category: clampStr(p.category, 80),
            unit: clampStr(p.unit, 40),
            buyPrice: clampNum(p.buyPrice, 0, 100_000_000, 0),
            sellPrice: clampNum(p.sellPrice, 0, 100_000_000, 0),
            quantity: clampNum(p.quantity, 0, 100_000_000, 0),
            minStock: clampNum(p.minStock, 0, 10_000_000, 0),
            supplier: clampStr(p.supplier, 120),
            notes: clampStr(p.notes, 1000),
            updatedAt: clampStr(p.updatedAt, 40) || undefined,
          },
        ];
      });
    }

    if (Array.isArray(body.invoices)) {
      ws.invoices = body.invoices.slice(0, 250).flatMap((raw) => {
        if (!raw || typeof raw !== 'object') return [];
        const inv = raw as Record<string, unknown>;
        if (!isSafeId(inv.id)) return [];
        const rawItems = Array.isArray(inv.items) ? inv.items.slice(0, 50) : [];
        const items: SyncedInvoiceItem[] = rawItems.flatMap((it) => {
          if (!it || typeof it !== 'object') return [];
          const i = it as Record<string, unknown>;
          return [
            {
              productId: clampStr(i.productId, 128),
              name: clampStr(i.name, 160),
              barcode: clampStr(i.barcode, 64),
              quantity: clampNum(i.quantity, 0, 1_000_000, 0),
              unitPrice: clampNum(i.unitPrice, 0, 100_000_000, 0),
              lineTotal: clampNum(i.lineTotal, 0, 100_000_000, 0),
            },
          ];
        });
        return [
          {
            id: inv.id,
            invoiceNumber: clampStr(inv.invoiceNumber, 64),
            type: inv.type === 'purchase' ? 'purchase' : 'sale',
            customerName: clampStr(inv.customerName, 160),
            items,
            subtotal: clampNum(inv.subtotal, 0, 100_000_000, 0),
            discount: clampNum(inv.discount, 0, 100_000_000, 0),
            tax: clampNum(inv.tax, 0, 100_000_000, 0),
            total: clampNum(inv.total, 0, 100_000_000, 0),
            paymentMethod: VALID_PAYMENT_METHODS.has(String(inv.paymentMethod))
              ? (inv.paymentMethod as SyncedInvoice['paymentMethod'])
              : 'cash',
            status: inv.status === 'cancelled' ? 'cancelled' : 'completed',
            dateKey: clampStr(inv.dateKey, 10),
            notes: clampStr(inv.notes, 500),
            createdAt: clampStr(inv.createdAt, 40) || undefined,
          },
        ];
      });
    }

    if (body.settings && typeof body.settings === 'object') {
      const s = body.settings as Record<string, unknown>;
      ws.settings = {
        businessName: clampStr(s.businessName, 120) || 'RaHaF_Soft',
        businessPhone: clampStr(s.businessPhone, 40),
        businessAddress: clampStr(s.businessAddress, 240),
        currency: clampStr(s.currency, 16) || 'ج.م',
        taxRate: clampNum(s.taxRate, 0, 100, 0),
      };
    }

    ws.lastSyncAt = new Date().toISOString();

    const usageByKey: Record<string, KeyUsageMeta> = {};
    for (const key of ws.keys) {
      const usage = keyUsageMap.get(`${ws.workspaceId}:${key.id}`);
      if (usage) usageByKey[key.id] = usage;
    }

    res.json({
      ok: true,
      workspaceId: ws.workspaceId,
      lastSyncAt: ws.lastSyncAt,
      pendingActions: ws.pendingActions,
      logs: ws.logs,
      usageByKey,
    });
  });

  internalRouter.post('/ack', (req, res) => {
    const manager = (req as Request & { manager: VerifiedManagerSession }).manager;
    const ws = getOrCreateWorkspace(manager.workspaceId);
    const body = (req.body || {}) as { actionIds?: unknown };
    const ids = Array.isArray(body.actionIds)
      ? new Set(body.actionIds.filter((id): id is string => typeof id === 'string'))
      : new Set<string>();
    ws.pendingActions = ws.pendingActions.filter((a) => !ids.has(a.actionId));
    res.json({ ok: true, remaining: ws.pendingActions.length });
  });

  internalRouter.post('/webhook/test', async (req, res) => {
    const manager = (req as Request & { manager: VerifiedManagerSession }).manager;
    const body = (req.body || {}) as { url?: unknown; signingSecret?: unknown; label?: unknown };
    const urlStr = clampStr(body.url, 500);
    const secret = clampStr(body.signingSecret, 128);
    if (!urlStr || secret.length < 16) {
      res.status(400).json({ ok: false, error: 'الرابط أو مفتاح التوقيع غير صالح.' });
      return;
    }
    const result = await sendSignedWebhook(
      {
        id: 'test',
        label: clampStr(body.label, 120) || 'Test',
        url: urlStr,
        signingSecret: secret,
        events: ['order.created'],
        active: true,
      },
      'order.created',
      manager.workspaceId,
      {
        test: true,
        message: 'رسالة اختبار من نظام RaHaF_Soft للتحقق من ربط Webhook.',
      }
    );
    res.status(result.ok ? 200 : 502).json(result);
  });

  internalRouter.post('/webhook/emit', (req, res) => {
    const manager = (req as Request & { manager: VerifiedManagerSession }).manager;
    const ws = getOrCreateWorkspace(manager.workspaceId);
    const body = (req.body || {}) as { event?: unknown; data?: unknown };
    const ev = typeof body.event === 'string' && VALID_WEBHOOK_EVENTS.has(body.event as WebhookEvent)
      ? (body.event as WebhookEvent)
      : null;
    if (!ev) {
      res.status(400).json({ ok: false, error: 'Invalid event type' });
      return;
    }
    const data =
      body.data && typeof body.data === 'object' && !Array.isArray(body.data)
        ? (body.data as Record<string, unknown>)
        : {};
    dispatchWorkspaceWebhooks(ws, ev, data);
    res.json({ ok: true });
  });

  internalRouter.use('/integrations', createIntegrationsInternalRouter());
  app.use('/api/internal', internalRouter);

  // ---------- Live FX Rates Proxy (/api/fx/rates) ----------
  const ALLOWED_FX_CODES = new Set([
    'EGP', 'SAR', 'AED', 'USD', 'EUR', 'GBP', 'KWD', 'QAR', 'JOD', 'BHD', 'OMR', 'TRY', 'CNY',
  ]);
  const fxCache = new Map<string, { fetchedAt: number; base: string; timeLastUpdateUtc: string; rates: Record<string, number> }>();
  const FX_CACHE_TTL_MS = 30 * 60 * 1000;

  app.get('/api/fx/rates', async (req, res) => {
    const rawBase = typeof req.query.base === 'string' ? req.query.base.trim().toUpperCase() : 'EGP';
    if (!ALLOWED_FX_CODES.has(rawBase)) {
      res.status(400).json({ ok: false, error: 'رمز العملة الأساسية غير مدعوم.' });
      return;
    }

    const cached = fxCache.get(rawBase);
    if (cached && Date.now() - cached.fetchedAt < FX_CACHE_TTL_MS) {
      res.json({
        ok: true,
        base: cached.base,
        timeLastUpdateUtc: cached.timeLastUpdateUtc,
        rates: cached.rates,
        cached: true,
      });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const upstream = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(rawBase)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!upstream.ok) {
        res.status(502).json({ ok: false, error: 'تعذر جلب أسعار الصرف الحية حالياً.' });
        return;
      }
      const data = (await upstream.json()) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, unknown>;
      };
      if (data.result !== 'success' || !data.rates || typeof data.rates !== 'object') {
        res.status(502).json({ ok: false, error: 'استجابة مزود أسعار الصرف غير صالحة.' });
        return;
      }
      const filtered: Record<string, number> = {};
      for (const code of ALLOWED_FX_CODES) {
        const val = data.rates[code];
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          filtered[code] = val;
        }
      }
      const entry = {
        fetchedAt: Date.now(),
        base: rawBase,
        timeLastUpdateUtc: typeof data.time_last_update_utc === 'string' ? data.time_last_update_utc : new Date().toUTCString(),
        rates: filtered,
      };
      fxCache.set(rawBase, entry);
      res.json({
        ok: true,
        base: entry.base,
        timeLastUpdateUtc: entry.timeLastUpdateUtc,
        rates: entry.rates,
        cached: false,
      });
    } catch {
      res.status(502).json({ ok: false, error: 'انتهت مهلة الاتصال بمزود أسعار الصرف الحية.' });
    } finally {
      clearTimeout(timer);
    }
  });

  // ---------- Public Client REST API (/api/v1/*) ----------
  const v1 = express.Router();
  v1.use(express.json({ limit: '100kb' }));
  v1.use(checkBodySafety);

  // Explicit CORS preflight for browser-based storefronts configured in key.allowedOrigins
  v1.options('*', (req, res) => {
    const origin = req.header('origin');
    if (!origin) {
      res.status(204).end();
      return;
    }
    // Check if any active key explicitly allows this exact origin (no wildcard '*')
    let allowed = false;
    for (const ws of workspaces.values()) {
      for (const k of ws.keys) {
        if (k.active && k.allowedOrigins.includes(origin)) {
          allowed = true;
          break;
        }
      }
      if (allowed) break;
    }
    if (!allowed) {
      res.status(403).end();
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key, Authorization');
    res.status(204).end();
  });

  v1.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'RaHaF_Soft API',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
    });
  });

  v1.get('/products', requireApiScope('products:read'), (req, res) => {
    const { workspace, key } = (req as Request & { apiCaller: ResolvedApiCaller }).apiCaller;
    const search = clampStr(req.query.search, 120).toLowerCase();
    const barcode = clampStr(req.query.barcode, 64);
    const category = clampStr(req.query.category, 80).toLowerCase();
    const inStock = req.query.inStock === 'true' || req.query.inStock === '1';
    const limitNum = clampNum(req.query.limit, 1, 200, 50);

    let list = workspace.products;
    if (barcode) {
      list = list.filter((p) => p.barcode === barcode);
    }
    if (category) {
      list = list.filter((p) => p.category.toLowerCase() === category);
    }
    if (inStock) {
      list = list.filter((p) => p.quantity > 0);
    }
    if (search) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.sku.toLowerCase().includes(search) ||
          p.barcode.includes(search)
      );
    }

    const sliced = list.slice(0, limitNum).map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category,
      unit: p.unit,
      sellPrice: p.sellPrice,
      quantity: p.quantity,
      minStock: p.minStock,
      inStock: p.quantity > 0,
      notes: p.notes,
      updatedAt: p.updatedAt,
    }));

    recordLog(workspace, 'GET', req.originalUrl, 200, key.label, `جلب ${sliced.length} صنف`);
    res.json({
      count: sliced.length,
      total: list.length,
      currency: workspace.settings.currency,
      products: sliced,
    });
  });

  v1.get('/products/:id', requireApiScope('products:read'), (req, res) => {
    const { workspace, key } = (req as Request & { apiCaller: ResolvedApiCaller }).apiCaller;
    const idOrBarcode = clampStr(req.params.id, 128);
    const product = workspace.products.find(
      (p) => p.id === idOrBarcode || (p.barcode && p.barcode === idOrBarcode)
    );
    if (!product) {
      recordLog(workspace, 'GET', req.originalUrl, 404, key.label, `صنف غير موجود: ${idOrBarcode}`);
      res.status(404).json({ error: 'product_not_found', message: 'الصنف غير موجود.' });
      return;
    }
    recordLog(workspace, 'GET', req.originalUrl, 200, key.label, `عرض الصنف: ${product.name}`);
    res.json({
      product: {
        id: product.id,
        name: product.name,
        sku: product.sku,
        barcode: product.barcode,
        category: product.category,
        unit: product.unit,
        sellPrice: product.sellPrice,
        quantity: product.quantity,
        minStock: product.minStock,
        inStock: product.quantity > 0,
        notes: product.notes,
        updatedAt: product.updatedAt,
      },
    });
  });

  v1.post('/products', requireApiScope('products:write'), (req, res) => {
    const { workspace, key } = (req as Request & { apiCaller: ResolvedApiCaller }).apiCaller;
    if (workspace.pendingActions.length >= 100) {
      res.status(503).json({
        error: 'queue_full',
        message: 'قائمة العمليات المعلقة ممتلئة، يرجى فتح برنامج RaHaF_Soft لإتمام المزامنة.',
      });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const name = clampStr(body.name, 160);
    const sku = clampStr(body.sku, 64) || 'API-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const sellPrice = clampNum(body.sellPrice, 0, 100_000_000, -1);
    const buyPrice = clampNum(body.buyPrice, 0, 100_000_000, 0);
    const quantity = clampNum(body.quantity, 0, 100_000_000, 0);
    if (!name || sellPrice < 0) {
      res.status(400).json({
        error: 'validation_error',
        message: 'الحقل name وسعر البيع sellPrice مطلوبان وبقيم صحيحة.',
      });
      return;
    }

    const actionId = 'act_' + crypto.randomBytes(8).toString('hex');
    workspace.pendingActions.push({
      actionId,
      kind: 'create_product',
      createdAt: new Date().toISOString(),
      keyLabel: key.label,
      payload: {
        name,
        sku,
        barcode: clampStr(body.barcode, 64),
        category: clampStr(body.category, 80) || 'عام',
        unit: clampStr(body.unit, 40) || 'قطعة',
        buyPrice,
        sellPrice,
        quantity,
        minStock: clampNum(body.minStock, 0, 10_000_000, 5),
        supplier: clampStr(body.supplier, 120),
        notes: clampStr(body.notes, 1000),
      },
    });

    recordLog(workspace, 'POST', req.originalUrl, 202, key.label, `طلب إضافة صنف: ${name}`);
    dispatchWorkspaceWebhooks(workspace, 'product.updated', {
      action: 'create_queued',
      actionId,
      name,
      sku,
      quantity,
      sellPrice,
    });

    res.status(202).json({
      accepted: true,
      actionId,
      status: 'queued_for_sync',
      message: 'تم استلام الصنف وسيتم حفظه فور مزامنة البرنامج.',
    });
  });

  v1.patch('/products/:id/stock', requireApiScope('products:write'), (req, res) => {
    const { workspace, key } = (req as Request & { apiCaller: ResolvedApiCaller }).apiCaller;
    const idOrBarcode = clampStr(req.params.id, 128);
    const product = workspace.products.find(
      (p) => p.id === idOrBarcode || (p.barcode && p.barcode === idOrBarcode)
    );
    if (!product) {
      recordLog(workspace, 'PATCH', req.originalUrl, 404, key.label, `صنف غير موجود: ${idOrBarcode}`);
      res.status(404).json({ error: 'product_not_found', message: 'الصنف غير موجود.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    let deltaQty: number;
    if (body.delta !== undefined) {
      deltaQty = Number(body.delta);
    } else if (body.quantity !== undefined) {
      const targetQty = clampNum(body.quantity, 0, 100_000_000, -1);
      if (targetQty < 0) {
        res.status(400).json({ error: 'validation_error', message: 'الكمية غير صالحة.' });
        return;
      }
      deltaQty = targetQty - product.quantity;
    } else {
      res.status(400).json({
        error: 'validation_error',
        message: 'يجب إرسال delta أو quantity كقيمة رقمية.',
      });
      return;
    }

    if (!Number.isFinite(deltaQty) || deltaQty === 0 || Math.abs(deltaQty) > 10_000_000) {
      res.status(400).json({ error: 'validation_error', message: 'قيمة التعديل غير صالحة أو تساوي صفر.' });
      return;
    }
    if (product.quantity + deltaQty < 0) {
      res.status(409).json({
        error: 'insufficient_stock',
        message: 'الكمية المطلوبة أكبر من الرصيد المتاح.',
        available: product.quantity,
      });
      return;
    }

    const actionId = 'act_' + crypto.randomBytes(8).toString('hex');
    workspace.pendingActions.push({
      actionId,
      kind: 'adjust_stock',
      createdAt: new Date().toISOString(),
      keyLabel: key.label,
      payload: {
        productId: product.id,
        deltaQty,
        note: clampStr(body.note, 400) || `تعديل عبر API (${key.label})`,
      },
    });

    const nextQty = Math.max(0, product.quantity + deltaQty);
    product.quantity = nextQty;
    recordLog(
      workspace,
      'PATCH',
      req.originalUrl,
      202,
      key.label,
      `تعديل مخزون ${product.name} (${deltaQty > 0 ? '+' : ''}${deltaQty})`
    );
    dispatchWorkspaceWebhooks(workspace, 'product.updated', {
      action: 'stock_adjusted',
      productId: product.id,
      name: product.name,
      newQuantity: nextQty,
      delta: deltaQty,
    });
    if (nextQty <= product.minStock) {
      dispatchWorkspaceWebhooks(workspace, 'stock.low', {
        productId: product.id,
        name: product.name,
        quantity: nextQty,
        minStock: product.minStock,
      });
    }

    res.status(202).json({
      accepted: true,
      actionId,
      productId: product.id,
      estimatedQuantity: nextQty,
      status: 'queued_for_sync',
    });
  });

  v1.get('/invoices', requireApiScope('invoices:read'), (req, res) => {
    const { workspace, key } = (req as Request & { apiCaller: ResolvedApiCaller }).apiCaller;
    const limitNum = clampNum(req.query.limit, 1, 100, 30);
    const typeFilter = clampStr(req.query.type, 16);
    const dateFilter = clampStr(req.query.dateKey, 10);

    let list = workspace.invoices;
    if (typeFilter === 'sale' || typeFilter === 'purchase') {
      list = list.filter((i) => i.type === typeFilter);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      list = list.filter((i) => i.dateKey === dateFilter);
    }

    const sliced = list.slice(0, limitNum);
    recordLog(workspace, 'GET', req.originalUrl, 200, key.label, `جلب ${sliced.length} فاتورة`);
    res.json({
      count: sliced.length,
      total: list.length,
      currency: workspace.settings.currency,
      invoices: sliced,
    });
  });

  v1.post('/orders', requireApiScope('orders:create'), (req, res) => {
    const { workspace, key } = (req as Request & { apiCaller: ResolvedApiCaller }).apiCaller;
    if (workspace.pendingActions.length >= 100) {
      res.status(503).json({
        error: 'queue_full',
        message: 'قائمة الطلبات المعلقة ممتلئة مؤقتاً.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length < 1 || rawItems.length > 50) {
      res.status(400).json({
        error: 'validation_error',
        message: 'يجب إرسال قائمة items تحتوي على صنف واحد على الأقل (حد أقصى 50).',
      });
      return;
    }

    const resolvedItems: Array<{ productId: string; quantity: number; unitPrice: number; name: string }> = [];
    let subtotal = 0;

    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') {
        res.status(400).json({ error: 'validation_error', message: 'عنصر غير صالح في items.' });
        return;
      }
      const it = raw as Record<string, unknown>;
      const ref = clampStr(it.productId, 128) || clampStr(it.barcode, 64);
      const qty = clampNum(it.quantity, 0, 100_000, 0);
      if (!ref || qty <= 0) {
        res.status(400).json({
          error: 'validation_error',
          message: 'كل صنف يجب أن يحتوي على productId (أو barcode) و quantity أكبر من صفر.',
        });
        return;
      }
      const prod = workspace.products.find((p) => p.id === ref || (p.barcode && p.barcode === ref));
      if (!prod) {
        res.status(404).json({
          error: 'product_not_found',
          message: `الصنف غير موجود: ${ref}`,
        });
        return;
      }
      if (prod.quantity < qty) {
        res.status(409).json({
          error: 'insufficient_stock',
          message: `الكمية غير كافية للصنف: ${prod.name}`,
          productId: prod.id,
          available: prod.quantity,
        });
        return;
      }
      const unitPrice = prod.sellPrice;
      subtotal += unitPrice * qty;
      resolvedItems.push({ productId: prod.id, quantity: qty, unitPrice, name: prod.name });
    }

    const discount = clampNum(body.discount, 0, subtotal, 0);
    const taxRate = workspace.settings.taxRate;
    const taxable = Math.max(0, subtotal - discount);
    const tax = Number(((taxable * taxRate) / 100).toFixed(2));
    const total = Number((taxable + tax).toFixed(2));
    const paymentMethod = VALID_PAYMENT_METHODS.has(String(body.paymentMethod))
      ? (body.paymentMethod as 'cash' | 'card' | 'transfer' | 'credit')
      : 'transfer';
    const customerName = clampStr(body.customerName, 160) || 'عميل متجر إلكتروني';
    const customerContact = clampStr(body.customerContact, 200);
    const notes = clampStr(body.notes, 450) || `طلب خارجي عبر API (${key.label})`;

    // Reserve stock in gateway snapshot to prevent overselling before sync completes
    for (const item of resolvedItems) {
      const prod = workspace.products.find((p) => p.id === item.productId);
      if (prod) {
        prod.quantity = Math.max(0, prod.quantity - item.quantity);
      }
    }

    const actionId = 'ord_' + crypto.randomBytes(8).toString('hex');
    workspace.pendingActions.push({
      actionId,
      kind: 'create_order',
      createdAt: new Date().toISOString(),
      keyLabel: key.label,
      payload: {
        customerName,
        customerContact,
        items: resolvedItems.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
        })),
        discount,
        taxRate,
        paymentMethod,
        notes,
      },
    });

    recordLog(
      workspace,
      'POST',
      req.originalUrl,
      202,
      key.label,
      `طلب جديد من ${customerName} بقيمة ${total} ${workspace.settings.currency}`
    );

    dispatchWorkspaceWebhooks(workspace, 'order.created', {
      orderRef: actionId,
      customerName,
      itemsCount: resolvedItems.length,
      subtotal,
      discount,
      tax,
      total,
      currency: workspace.settings.currency,
      paymentMethod,
    });

    res.status(202).json({
      accepted: true,
      orderRef: actionId,
      status: 'queued_for_sync',
      summary: {
        customerName,
        items: resolvedItems,
        subtotal,
        discount,
        taxRate,
        tax,
        total,
        currency: workspace.settings.currency,
      },
    });
  });

  v1.get('/settings', requireApiScope('settings:read'), (req, res) => {
    const { workspace, key } = (req as Request & { apiCaller: ResolvedApiCaller }).apiCaller;
    recordLog(workspace, 'GET', req.originalUrl, 200, key.label, 'قراءة إعدادات المتجر');
    res.json({
      settings: {
        businessName: workspace.settings.businessName,
        businessPhone: workspace.settings.businessPhone,
        currency: workspace.settings.currency,
        taxRate: workspace.settings.taxRate,
      },
    });
  });

  v1.use('/biometric', createBiometricPushRouter());
  v1.use((_req, res) => {
    res.status(404).json({ error: 'not_found', message: 'مسار API غير موجود.' });
  });

  app.use('/api/v1', v1);

  // Unknown API route fallback (never serve index.html for /api/*)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });

  // Frontend middleware / static serving
  if (process.env.NODE_ENV !== 'production') {
    const viteClientShim = [
      'const sheetsMap = new Map();',
      'const linkSheetsMap = new Map();',
      'if (typeof document !== "undefined") {',
      '  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => sheetsMap.set(el.getAttribute("data-vite-dev-id"), el));',
      '  document.querySelectorAll("link[rel=\\"stylesheet\\"][data-vite-dev-id]").forEach((el) => linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el));',
      '}',
      'let lastInsertedStyle;',
      'export function updateStyle(id, content) {',
      '  if (linkSheetsMap.has(id)) return;',
      '  let style = sheetsMap.get(id);',
      '  if (!style) {',
      '    style = document.createElement("style");',
      '    style.setAttribute("type", "text/css");',
      '    style.setAttribute("data-vite-dev-id", id);',
      '    style.textContent = content;',
      '    if (!lastInsertedStyle) {',
      '      document.head.appendChild(style);',
      '      setTimeout(() => { lastInsertedStyle = undefined; }, 0);',
      '    } else {',
      '      lastInsertedStyle.insertAdjacentElement("afterend", style);',
      '    }',
      '    lastInsertedStyle = style;',
      '  } else if (style.textContent !== content) {',
      '    style.textContent = content;',
      '  }',
      '  sheetsMap.set(id, style);',
      '}',
      'export function removeStyle(id) {',
      '  if (linkSheetsMap.has(id)) {',
      '    document.querySelectorAll(`link[rel="stylesheet"][data-vite-dev-id="${CSS.escape(id)}"]`).forEach((el) => el.remove());',
      '    linkSheetsMap.delete(id);',
      '  }',
      '  const style = sheetsMap.get(id);',
      '  if (style && style.parentNode) {',
      '    style.parentNode.removeChild(style);',
      '    sheetsMap.delete(id);',
      '  }',
      '}',
      'const noop = () => {};',
      'export function createHotContext() {',
      '  return { data: {}, accept: noop, acceptExports: noop, dispose: noop, prune: noop, invalidate: noop, on: noop, off: noop, send: noop };',
      '}',
      'export function injectQuery(url, queryToInject) {',
      '  if (url[0] !== "." && url[0] !== "/") return url;',
      '  const pathname = url.replace(/[?#].*$/, "");',
      '  const { search, hash } = new URL(url, "http://vite.dev");',
      '  return `${pathname}?${queryToInject}${search ? "&" + search.slice(1) : ""}${hash || ""}`;',
      '}',
      'export class ErrorOverlay extends (typeof HTMLElement !== "undefined" ? HTMLElement : class {}) {}',
    ].join('\n');

    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(viteClientShim);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RaHaF_Soft server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
