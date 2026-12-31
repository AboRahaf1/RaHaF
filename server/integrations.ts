import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';

function envVal(name: string): string {
  const v = process.env[name];
  return typeof v === 'string' ? v.trim() : '';
}

function missingVars(names: string[]): string[] {
  return names.filter((n) => !envVal(n));
}

function clampStr(val: unknown, max: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

function clampNum(val: unknown, min: number, max: number, fallback = min): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanPhone(val: unknown): string {
  const raw = clampStr(val, 24).replace(/[^\d+]/g, '');
  if (!/^\+?\d{8,15}$/.test(raw)) return '';
  return raw;
}

function cleanEmail(val: unknown): string {
  const raw = clampStr(val, 160);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return '';
  return raw;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface ConnectorStatus {
  id: string;
  category: 'tax' | 'messaging' | 'payments' | 'shipping' | 'biometric' | 'banking' | 'ecommerce';
  name: string;
  configured: boolean;
  requiredEnvVars: string[];
  missingEnvVars: string[];
}

export function getAllConnectorStatuses(): ConnectorStatus[] {
  const defs: Array<{ id: string; category: ConnectorStatus['category']; name: string; vars: string[] }> = [
    { id: 'zatca', category: 'tax', name: 'هيئة الزكاة والضريبة (ZATCA)', vars: ['ZATCA_CSID', 'ZATCA_SECRET'] },
    { id: 'eta', category: 'tax', name: 'مصلحة الضرائب المصرية (ETA)', vars: ['ETA_CLIENT_ID', 'ETA_CLIENT_SECRET'] },
    { id: 'whatsapp', category: 'messaging', name: 'WhatsApp Business Cloud API', vars: ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_ACCESS_TOKEN'] },
    { id: 'sms', category: 'messaging', name: 'رسائل SMS (Twilio)', vars: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER'] },
    { id: 'email', category: 'messaging', name: 'البريد الإلكتروني (Resend)', vars: ['RESEND_API_KEY', 'RESEND_FROM_EMAIL'] },
    { id: 'stripe', category: 'payments', name: 'بوابة الدفع Stripe', vars: ['STRIPE_SECRET_KEY'] },
    { id: 'paymob', category: 'payments', name: 'بوابة الدفع Paymob', vars: ['PAYMOB_API_KEY', 'PAYMOB_INTEGRATION_ID', 'PAYMOB_IFRAME_ID'] },
    { id: 'bosta', category: 'shipping', name: 'شركة الشحن Bosta', vars: ['BOSTA_API_KEY'] },
    { id: 'aramex', category: 'shipping', name: 'شركة الشحن Aramex', vars: ['ARAMEX_USERNAME', 'ARAMEX_PASSWORD', 'ARAMEX_ACCOUNT_NUMBER', 'ARAMEX_ACCOUNT_PIN', 'ARAMEX_ACCOUNT_ENTITY', 'ARAMEX_COUNTRY_CODE'] },
    { id: 'biometric', category: 'biometric', name: 'أجهزة البصمة (ZKTeco / Webhook)', vars: ['BIOMETRIC_SYNC_SECRET'] },
    { id: 'open_banking', category: 'banking', name: 'الربط البنكي المفتوح (Open Banking)', vars: ['OPEN_BANKING_PROVIDER', 'OPEN_BANKING_CLIENT_ID', 'OPEN_BANKING_SECRET'] },
    { id: 'woocommerce', category: 'ecommerce', name: 'متجر WooCommerce', vars: ['WOOCOMMERCE_URL', 'WOOCOMMERCE_CONSUMER_KEY', 'WOOCOMMERCE_CONSUMER_SECRET'] },
  ];

  return defs.map((d) => {
    const missing = missingVars(d.vars);
    return {
      id: d.id,
      category: d.category,
      name: d.name,
      configured: missing.length === 0,
      requiredEnvVars: d.vars,
      missingEnvVars: missing,
    };
  });
}

function respondNotConfigured(res: Response, label: string, missing: string[]) {
  res.status(503).json({
    ok: false,
    configured: false,
    error: `لم يتم ضبط مفاتيح ${label} بعد على الخادم.`,
    missingEnvVars: missing,
  });
}

export interface BiometricPunchRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  dateKey: string;
  status: 'present' | 'late' | 'absent' | 'leave';
  notes: string;
  receivedAt: string;
}

const biometricPunches: BiometricPunchRecord[] = [];

export function createIntegrationsInternalRouter() {
  const router = express.Router();

  // Status overview (names only — never exposes secret values)
  router.get('/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      connectors: getAllConnectorStatuses(),
      biometricPunchesCount: biometricPunches.length,
    });
  });

  // Biometric received punches queue
  router.get('/biometric/punches', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: Boolean(envVal('BIOMETRIC_SYNC_SECRET')),
      punches: biometricPunches.slice(0, 50),
    });
  });

  router.delete('/biometric/punches/:id', (req: Request, res: Response) => {
    const id = clampStr(req.params.id, 60);
    const idx = biometricPunches.findIndex((p) => p.id === id);
    if (idx >= 0) biometricPunches.splice(idx, 1);
    res.json({ ok: true, remaining: biometricPunches.length });
  });

  router.delete('/biometric/punches', (_req: Request, res: Response) => {
    biometricPunches.length = 0;
    res.json({ ok: true, remaining: 0 });
  });

  // 1) WhatsApp Business Cloud API
  router.post('/whatsapp/send', async (req: Request, res: Response) => {
    const reqVars = ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_ACCESS_TOKEN'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'WhatsApp Business Cloud', missing);
      return;
    }
    const phone = cleanPhone(req.body?.to).replace(/^\+/, '');
    const message = clampStr(req.body?.message, 1000);
    if (!phone || !message) {
      res.status(400).json({ ok: false, error: 'أدخل رقم الهاتف الدولي ونص الرسالة.' });
      return;
    }
    const phoneId = envVal('WHATSAPP_PHONE_NUMBER_ID');
    if (!/^\d{5,30}$/.test(phoneId)) {
      res.status(500).json({ ok: false, error: 'قيمة WHATSAPP_PHONE_NUMBER_ID غير صالحة.' });
      return;
    }
    try {
      const resp = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${envVal('WHATSAPP_ACCESS_TOKEN')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone,
          type: 'text',
          text: { body: message },
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: 'رفضت بوابة WhatsApp إرسال الرسالة.', details: data });
        return;
      }
      res.json({ ok: true, provider: 'whatsapp', result: data });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال بخادم WhatsApp Business.' });
    }
  });

  // 2) SMS via Twilio
  router.post('/sms/send', async (req: Request, res: Response) => {
    const reqVars = ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'Twilio SMS', missing);
      return;
    }
    const to = cleanPhone(req.body?.to);
    const message = clampStr(req.body?.message, 600);
    if (!to || !message) {
      res.status(400).json({ ok: false, error: 'أدخل رقم الهاتف ونص الرسالة.' });
      return;
    }
    const sid = envVal('TWILIO_ACCOUNT_SID');
    if (!/^AC[a-zA-Z0-9]{20,40}$/.test(sid)) {
      res.status(500).json({ ok: false, error: 'قيمة TWILIO_ACCOUNT_SID غير صالحة.' });
      return;
    }
    const auth = Buffer.from(`${sid}:${envVal('TWILIO_AUTH_TOKEN')}`).toString('base64');
    const body = new URLSearchParams({
      To: to.startsWith('+') ? to : `+${to}`,
      From: envVal('TWILIO_FROM_NUMBER'),
      Body: message,
    });
    try {
      const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
        signal: AbortSignal.timeout(8000),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: 'رفضت بوابة Twilio إرسال الرسالة.', details: data });
        return;
      }
      res.json({ ok: true, provider: 'twilio', sid: (data as { sid?: string }).sid });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال بخادم Twilio.' });
    }
  });

  // 3) Email via Resend
  router.post('/email/send', async (req: Request, res: Response) => {
    const reqVars = ['RESEND_API_KEY', 'RESEND_FROM_EMAIL'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'Resend Email', missing);
      return;
    }
    const to = cleanEmail(req.body?.to);
    const subject = clampStr(req.body?.subject, 160);
    const text = clampStr(req.body?.message, 4000);
    if (!to || !subject || !text) {
      res.status(400).json({ ok: false, error: 'أدخل البريد الإلكتروني والعنوان والنص.' });
      return;
    }
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${envVal('RESEND_API_KEY')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: envVal('RESEND_FROM_EMAIL'),
          to: [to],
          subject,
          text,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: 'رفضت خدمة Resend إرسال البريد.', details: data });
        return;
      }
      res.json({ ok: true, provider: 'resend', id: (data as { id?: string }).id });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال بخدمة Resend.' });
    }
  });

  // 4) ZATCA E-Invoicing submission (Saudi Arabia)
  router.post('/zatca/report', async (req: Request, res: Response) => {
    const reqVars = ['ZATCA_CSID', 'ZATCA_SECRET'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'ZATCA', missing);
      return;
    }
    const invoiceHash = clampStr(req.body?.invoiceHash, 200);
    const uuid = clampStr(req.body?.uuid, 80);
    const invoiceBase64 = clampStr(req.body?.invoiceBase64, 50000);
    if (!invoiceHash || !uuid || !invoiceBase64) {
      res.status(400).json({ ok: false, error: 'الحقول invoiceHash و uuid و invoiceBase64 مطلوبة.' });
      return;
    }
    const isProd = envVal('ZATCA_ENV').toLowerCase() === 'production';
    const mode = clampStr(req.body?.mode, 16) === 'clearance' ? 'clearance' : 'reporting';
    const envSeg = isProd ? 'core' : 'developer-portal';
    const endpoint = `https://gw-fatoora.zatca.gov.sa/e-invoicing/${envSeg}/invoices/${mode}/single`;
    const auth = Buffer.from(`${envVal('ZATCA_CSID')}:${envVal('ZATCA_SECRET')}`).toString('base64');
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Accept-Version': 'V2',
          'Accept-Language': 'ar',
          'Clearance-Status': mode === 'clearance' ? '1' : '0',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ invoiceHash, uuid, invoice: invoiceBase64 }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: 'رفضت بوابة ZATCA الفاتورة.', details: data });
        return;
      }
      res.json({ ok: true, provider: 'zatca', mode, env: isProd ? 'production' : 'sandbox', result: data });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال ببوابة ZATCA.' });
    }
  });

  // 5) Egyptian Tax Authority (ETA) OAuth2 connectivity test
  router.post('/eta/token', async (_req: Request, res: Response) => {
    const reqVars = ['ETA_CLIENT_ID', 'ETA_CLIENT_SECRET'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'مصلحة الضرائب المصرية (ETA)', missing);
      return;
    }
    const rawBase = envVal('ETA_BASE_URL');
    const ALLOWED_ETA = new Set(['https://id.eta.gov.eg', 'https://id.preprod.eta.gov.eg']);
    const idBase = ALLOWED_ETA.has(rawBase) ? rawBase : 'https://id.preprod.eta.gov.eg';
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: envVal('ETA_CLIENT_ID'),
      client_secret: envVal('ETA_CLIENT_SECRET'),
      scope: 'InvoicingAPI',
    });
    try {
      const resp = await fetch(`${idBase}/connect/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: 'تعذر توثيق بيانات مصلحة الضرائب المصرية.' });
        return;
      }
      res.json({ ok: true, provider: 'eta', environment: idBase.includes('preprod') ? 'preprod' : 'production' });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال بخادم ETA.' });
    }
  });

  // 5b) Egyptian Tax Authority (ETA) Document Submission
  router.post('/eta/submit', async (req: Request, res: Response) => {
    const reqVars = ['ETA_CLIENT_ID', 'ETA_CLIENT_SECRET'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'مصلحة الضرائب المصرية (ETA)', missing);
      return;
    }
    const rawDoc = clampStr(req.body?.documentJson, 60000);
    if (!rawDoc) {
      res.status(400).json({ ok: false, error: 'أدخل مستند الفاتورة الموقّع بصيغة JSON.' });
      return;
    }
    let parsedDoc: unknown;
    try {
      parsedDoc = JSON.parse(rawDoc);
    } catch {
      res.status(400).json({ ok: false, error: 'صيغة JSON غير صحيحة لمستند ETA.' });
      return;
    }
    const rawBase = envVal('ETA_BASE_URL');
    const isProd = rawBase === 'https://id.eta.gov.eg';
    const idBase = isProd ? 'https://id.eta.gov.eg' : 'https://id.preprod.eta.gov.eg';
    const apiBase = isProd ? 'https://api.invoicing.eta.gov.eg' : 'https://api.preprod.invoicing.eta.gov.eg';
    try {
      const tokenResp = await fetch(`${idBase}/connect/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: envVal('ETA_CLIENT_ID'),
          client_secret: envVal('ETA_CLIENT_SECRET'),
          scope: 'InvoicingAPI',
        }).toString(),
        signal: AbortSignal.timeout(8000),
      });
      const tokenData = (await tokenResp.json().catch(() => ({}))) as { access_token?: string };
      if (!tokenResp.ok || !tokenData.access_token) {
        res.status(tokenResp.status || 401).json({ ok: false, error: 'فشل الحصول على رمز التوثيق من ETA.' });
        return;
      }
      const docs = Array.isArray(parsedDoc) ? parsedDoc : [parsedDoc];
      const submitResp = await fetch(`${apiBase}/api/v1/documentsubmissions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ documents: docs }),
        signal: AbortSignal.timeout(10000),
      });
      const result = await submitResp.json().catch(() => ({}));
      if (!submitResp.ok) {
        res.status(submitResp.status).json({ ok: false, error: 'رفضت مصلحة الضرائب المصرية المستند.', details: result });
        return;
      }
      res.json({ ok: true, provider: 'eta', environment: isProd ? 'production' : 'preprod', result });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال ببوابة مصلحة الضرائب المصرية.' });
    }
  });

  // 6) Stripe Checkout link creation
  router.post('/stripe/checkout', async (req: Request, res: Response) => {
    const missing = missingVars(['STRIPE_SECRET_KEY']);
    if (missing.length > 0) {
      respondNotConfigured(res, 'Stripe', missing);
      return;
    }
    const amount = clampNum(req.body?.amount, 1, 1_000_000, 0);
    const currency = clampStr(req.body?.currency, 3).toLowerCase() || 'usd';
    const label = clampStr(req.body?.label, 120) || 'فاتورة RaHaF_Soft';
    const origin = envVal('APP_URL') || 'https://example.com';
    if (amount <= 0 || !/^[a-z]{3}$/.test(currency)) {
      res.status(400).json({ ok: false, error: 'المبلغ أو رمز العملة غير صالح.' });
      return;
    }
    const body = new URLSearchParams({
      mode: 'payment',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': currency,
      'line_items[0][price_data][unit_amount]': String(Math.round(amount * 100)),
      'line_items[0][price_data][product_data][name]': label,
      success_url: `${origin}/?payment=success`,
      cancel_url: `${origin}/?payment=cancelled`,
    });
    try {
      const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${envVal('STRIPE_SECRET_KEY')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await resp.json().catch(() => ({}))) as { id?: string; url?: string; error?: { message?: string } };
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: data.error?.message || 'رفضت Stripe إنشاء رابط الدفع.' });
        return;
      }
      res.json({ ok: true, provider: 'stripe', sessionId: data.id, checkoutUrl: data.url });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال ببوابة Stripe.' });
    }
  });

  // 7) Paymob Auth test
  router.post('/paymob/token', async (_req: Request, res: Response) => {
    const missing = missingVars(['PAYMOB_API_KEY']);
    if (missing.length > 0) {
      respondNotConfigured(res, 'Paymob', missing);
      return;
    }
    try {
      const resp = await fetch('https://accept.paymob.com/api/auth/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: envVal('PAYMOB_API_KEY') }),
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: 'بيانات Paymob غير صحيحة.' });
        return;
      }
      res.json({ ok: true, provider: 'paymob', message: 'تم التحقق من اتصال Paymob بنجاح.' });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال ببوابة Paymob.' });
    }
  });

  // 7b) Paymob Hosted Payment Link creation
  router.post('/paymob/checkout', async (req: Request, res: Response) => {
    const reqVars = ['PAYMOB_API_KEY', 'PAYMOB_INTEGRATION_ID', 'PAYMOB_IFRAME_ID'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'Paymob', missing);
      return;
    }
    const amount = clampNum(req.body?.amount, 1, 1_000_000, 0);
    const currency = clampStr(req.body?.currency, 3).toUpperCase() || 'EGP';
    const customerName = clampStr(req.body?.customerName, 100) || 'Customer';
    const email = cleanEmail(req.body?.email) || 'customer@example.com';
    const phone = cleanPhone(req.body?.phone) || '+201000000000';
    const integrationId = Number(envVal('PAYMOB_INTEGRATION_ID'));
    const iframeId = envVal('PAYMOB_IFRAME_ID');
    if (amount <= 0 || !Number.isInteger(integrationId) || integrationId <= 0 || !/^\d{2,15}$/.test(iframeId)) {
      res.status(400).json({ ok: false, error: 'تحقق من المبلغ ومن قيم PAYMOB_INTEGRATION_ID و PAYMOB_IFRAME_ID.' });
      return;
    }
    const amountCents = Math.round(amount * 100);
    const [firstName, ...rest] = customerName.split(/\s+/);
    const lastName = rest.join(' ') || firstName || 'NA';
    try {
      const authResp = await fetch('https://accept.paymob.com/api/auth/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: envVal('PAYMOB_API_KEY') }),
        signal: AbortSignal.timeout(8000),
      });
      const authData = (await authResp.json().catch(() => ({}))) as { token?: string };
      if (!authResp.ok || !authData.token) {
        res.status(authResp.status || 401).json({ ok: false, error: 'تعذر توثيق حساب Paymob.' });
        return;
      }
      const orderResp = await fetch('https://accept.paymob.com/api/ecommerce/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth_token: authData.token,
          delivery_needed: false,
          amount_cents: String(amountCents),
          currency,
          items: [],
        }),
        signal: AbortSignal.timeout(8000),
      });
      const orderData = (await orderResp.json().catch(() => ({}))) as { id?: number };
      if (!orderResp.ok || !orderData.id) {
        res.status(orderResp.status || 502).json({ ok: false, error: 'فشل إنشاء طلب الدفع لدى Paymob.' });
        return;
      }
      const keyResp = await fetch('https://accept.paymob.com/api/acceptance/payment_keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth_token: authData.token,
          amount_cents: String(amountCents),
          expiration: 3600,
          order_id: orderData.id,
          currency,
          integration_id: integrationId,
          billing_data: {
            apartment: 'NA',
            email,
            floor: 'NA',
            first_name: firstName || 'Customer',
            street: 'NA',
            building: 'NA',
            phone_number: phone,
            shipping_method: 'NA',
            postal_code: 'NA',
            city: 'Cairo',
            country: 'EG',
            last_name: lastName,
            state: 'NA',
          },
        }),
        signal: AbortSignal.timeout(8000),
      });
      const keyData = (await keyResp.json().catch(() => ({}))) as { token?: string };
      if (!keyResp.ok || !keyData.token) {
        res.status(keyResp.status || 502).json({ ok: false, error: 'فشل إصدار رابط الدفع من Paymob.' });
        return;
      }
      const checkoutUrl = `https://accept.paymob.com/api/acceptance/iframes/${iframeId}?payment_token=${encodeURIComponent(keyData.token)}`;
      res.json({ ok: true, provider: 'paymob', orderId: orderData.id, checkoutUrl });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال ببوابة Paymob.' });
    }
  });

  // 8) Bosta shipment creation
  router.post('/bosta/shipment', async (req: Request, res: Response) => {
    const missing = missingVars(['BOSTA_API_KEY']);
    if (missing.length > 0) {
      respondNotConfigured(res, 'Bosta', missing);
      return;
    }
    const customerName = clampStr(req.body?.customerName, 120);
    const phone = cleanPhone(req.body?.phone);
    const city = clampStr(req.body?.city, 60) || 'Cairo';
    const address = clampStr(req.body?.address, 240);
    const cod = clampNum(req.body?.cod, 0, 500_000, 0);
    if (!customerName || !phone || !address) {
      res.status(400).json({ ok: false, error: 'أدخل اسم المستلم والهاتف والعنوان.' });
      return;
    }
    try {
      const resp = await fetch('https://app.bosta.co/api/v2/deliveries', {
        method: 'POST',
        headers: {
          Authorization: envVal('BOSTA_API_KEY'),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 10,
          cod,
          dropOffAddress: { firstLine: address, city },
          receiver: { firstName: customerName, phone },
          notes: clampStr(req.body?.notes, 200),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await resp.json().catch(() => ({}))) as { trackingNumber?: string; message?: string };
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: data.message || 'رفضت Bosta إنشاء الشحنة.' });
        return;
      }
      res.json({ ok: true, provider: 'bosta', trackingNumber: data.trackingNumber });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال بخادم Bosta.' });
    }
  });

  // 8b) Aramex shipment creation (ShippingAPI V2 JSON)
  router.post('/aramex/shipment', async (req: Request, res: Response) => {
    const reqVars = [
      'ARAMEX_USERNAME',
      'ARAMEX_PASSWORD',
      'ARAMEX_ACCOUNT_NUMBER',
      'ARAMEX_ACCOUNT_PIN',
      'ARAMEX_ACCOUNT_ENTITY',
      'ARAMEX_COUNTRY_CODE',
    ];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'Aramex', missing);
      return;
    }
    const customerName = clampStr(req.body?.customerName, 120);
    const phone = cleanPhone(req.body?.phone);
    const city = clampStr(req.body?.city, 60) || 'Cairo';
    const countryCode = clampStr(req.body?.countryCode, 2).toUpperCase() || envVal('ARAMEX_COUNTRY_CODE').toUpperCase();
    const address = clampStr(req.body?.address, 240);
    const weightKg = clampNum(req.body?.weightKg, 0.1, 200, 1);
    const cod = clampNum(req.body?.cod, 0, 500_000, 0);
    const currency = clampStr(req.body?.currency, 3).toUpperCase() || 'EGP';
    if (!customerName || !phone || !address || !/^[A-Z]{2}$/.test(countryCode)) {
      res.status(400).json({ ok: false, error: 'أدخل اسم المستلم والهاتف والعنوان ورمز الدولة (مثال: EG / SA).' });
      return;
    }
    const shipperCity = envVal('ARAMEX_SHIPPER_CITY') || city;
    const shipperAddress = envVal('ARAMEX_SHIPPER_ADDRESS') || 'Main Warehouse';
    const shipperPhone = envVal('ARAMEX_SHIPPER_PHONE') || phone;
    const shipperCountry = envVal('ARAMEX_COUNTRY_CODE').toUpperCase();
    const nowMs = Date.now();
    const payload = {
      ClientInfo: {
        UserName: envVal('ARAMEX_USERNAME'),
        Password: envVal('ARAMEX_PASSWORD'),
        Version: 'v1',
        AccountNumber: envVal('ARAMEX_ACCOUNT_NUMBER'),
        AccountPin: envVal('ARAMEX_ACCOUNT_PIN'),
        AccountEntity: envVal('ARAMEX_ACCOUNT_ENTITY'),
        AccountCountryCode: shipperCountry,
        Source: 24,
      },
      Transaction: {
        Reference1: `RHF-${nowMs}`,
      },
      Shipments: [
        {
          Reference1: `RHF-${nowMs}`,
          Shipper: {
            Reference1: 'RaHaF_Soft',
            AccountNumber: envVal('ARAMEX_ACCOUNT_NUMBER'),
            PartyAddress: { Line1: shipperAddress, City: shipperCity, CountryCode: shipperCountry },
            Contact: { PersonName: 'Warehouse', CompanyName: 'RaHaF_Soft', PhoneNumber1: shipperPhone, CellPhone: shipperPhone, EmailAddress: envVal('RESEND_FROM_EMAIL') || 'ops@example.com' },
          },
          Consignee: {
            Reference1: customerName,
            PartyAddress: { Line1: address, City: city, CountryCode: countryCode },
            Contact: { PersonName: customerName, CompanyName: customerName, PhoneNumber1: phone, CellPhone: phone, EmailAddress: 'customer@example.com' },
          },
          ShippingDateTime: `/Date(${nowMs}+0000)/`,
          DueDate: `/Date(${nowMs + 86400000 * 2}+0000)/`,
          Details: {
            ActualWeight: { Unit: 'KG', Value: weightKg },
            ChargeableWeight: { Unit: 'KG', Value: weightKg },
            ProductGroup: shipperCountry === countryCode ? 'DOM' : 'EXP',
            ProductType: shipperCountry === countryCode ? 'ONP' : 'PPX',
            PaymentType: 'P',
            NumberOfPieces: 1,
            DescriptionOfGoods: clampStr(req.body?.notes, 150) || 'Order shipment',
            CashOnDeliveryAmount: cod > 0 ? { CurrencyCode: currency, Value: cod } : undefined,
          },
        },
      ],
    };
    try {
      const resp = await fetch('https://ws.aramex.net/ShippingAPI.V2/Shipping/Service_1_0.svc/json/CreateShipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(12000),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        HasErrors?: boolean;
        Shipments?: Array<{ ID?: string }>;
        Notifications?: Array<{ Message?: string }>;
      };
      if (!resp.ok || data.HasErrors) {
        const firstMsg = data.Notifications?.map((n) => n.Message).filter(Boolean).join(' | ');
        res.status(resp.ok ? 422 : resp.status).json({ ok: false, error: firstMsg || 'رفضت Aramex إنشاء الشحنة.' });
        return;
      }
      const trackingNumber = data.Shipments?.[0]?.ID || '';
      res.json({ ok: true, provider: 'aramex', trackingNumber });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال بخادم Aramex.' });
    }
  });

  // 9) Open Banking live connectivity check (allowlisted providers only — zero arbitrary URLs)
  router.post('/banking/check', async (_req: Request, res: Response) => {
    const reqVars = ['OPEN_BANKING_PROVIDER', 'OPEN_BANKING_CLIENT_ID', 'OPEN_BANKING_SECRET'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'الربط البنكي المفتوح (Open Banking)', missing);
      return;
    }
    const provider = envVal('OPEN_BANKING_PROVIDER').toLowerCase();
    try {
      if (provider === 'lean' || provider === 'lean_sandbox') {
        const tokenUrl =
          provider === 'lean'
            ? 'https://auth.leantech.me/oauth2/token'
            : 'https://auth.sandbox.leantech.me/oauth2/token';
        const resp = await fetch(tokenUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: envVal('OPEN_BANKING_CLIENT_ID'),
            client_secret: envVal('OPEN_BANKING_SECRET'),
            grant_type: 'client_credentials',
            scope: 'api',
          }).toString(),
          signal: AbortSignal.timeout(8000),
        });
        if (!resp.ok) {
          res.status(resp.status).json({ ok: false, error: 'تعذر توثيق حساب Lean Technologies.' });
          return;
        }
        res.json({ ok: true, configured: true, provider, message: 'تم التحقق من اتصال Lean Technologies بنجاح.' });
        return;
      }
      if (provider === 'tarabut_sandbox') {
        const resp = await fetch('https://oauth.tarabutgateway.io/sandbox/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientId: envVal('OPEN_BANKING_CLIENT_ID'),
            clientSecret: envVal('OPEN_BANKING_SECRET'),
            grantType: 'client_credentials',
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!resp.ok) {
          res.status(resp.status).json({ ok: false, error: 'تعذر توثيق حساب Tarabut Gateway Sandbox.' });
          return;
        }
        res.json({ ok: true, configured: true, provider, message: 'تم التحقق من اتصال Tarabut Gateway Sandbox بنجاح.' });
        return;
      }
      if (provider === 'plaid' || provider === 'plaid_sandbox') {
        const apiUrl =
          provider === 'plaid'
            ? 'https://production.plaid.com/institutions/get'
            : 'https://sandbox.plaid.com/institutions/get';
        const resp = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: envVal('OPEN_BANKING_CLIENT_ID'),
            secret: envVal('OPEN_BANKING_SECRET'),
            count: 1,
            offset: 0,
            country_codes: ['US'],
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!resp.ok) {
          res.status(resp.status).json({ ok: false, error: 'تعذر توثيق حساب Plaid.' });
          return;
        }
        res.json({ ok: true, configured: true, provider, message: 'تم التحقق من اتصال Plaid بنجاح.' });
        return;
      }
      res.json({
        ok: true,
        configured: true,
        provider: envVal('OPEN_BANKING_PROVIDER'),
        message: 'مفاتيح الربط البنكي متوفرة على الخادم. لاختبار الاتصال المباشر استخدم القيمة: lean / lean_sandbox / tarabut_sandbox / plaid / plaid_sandbox.',
      });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الاتصال بمزود الربط البنكي.' });
    }
  });

  // 10) WooCommerce Store Integration (REST API v3)
  function getSafeWooCommerceBaseUrl(): string | null {
    const raw = envVal('WOOCOMMERCE_URL');
    if (!raw) return null;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:') return null;
      const host = parsed.hostname.toLowerCase();
      if (
        !host ||
        host === 'localhost' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host === '[::1]' ||
        host.endsWith('.local') ||
        /^127\./.test(host) ||
        /^10\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
      ) {
        return null;
      }
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    } catch {
      return null;
    }
  }

  function getWooAuthHeader(): string {
    const raw = `${envVal('WOOCOMMERCE_CONSUMER_KEY')}:${envVal('WOOCOMMERCE_CONSUMER_SECRET')}`;
    return `Basic ${Buffer.from(raw).toString('base64')}`;
  }

  router.post('/woocommerce/test', async (_req: Request, res: Response) => {
    const reqVars = ['WOOCOMMERCE_URL', 'WOOCOMMERCE_CONSUMER_KEY', 'WOOCOMMERCE_CONSUMER_SECRET'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'متجر WooCommerce', missing);
      return;
    }
    const baseUrl = getSafeWooCommerceBaseUrl();
    if (!baseUrl) {
      res.status(400).json({ ok: false, error: 'قيمة WOOCOMMERCE_URL يجب أن تكون رابط HTTPS خارجي صحيح.' });
      return;
    }
    try {
      const resp = await fetch(`${baseUrl}/wp-json/wc/v3/products?per_page=1`, {
        method: 'GET',
        headers: { Authorization: getWooAuthHeader(), Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: 'تعذر التحقق من اتصال متجر WooCommerce.' });
        return;
      }
      res.json({ ok: true, provider: 'woocommerce', message: 'تم الاتصال بمتجر WooCommerce بنجاح.' });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر الوصول إلى خادم متجر WooCommerce.' });
    }
  });

  router.post('/woocommerce/products', async (_req: Request, res: Response) => {
    const reqVars = ['WOOCOMMERCE_URL', 'WOOCOMMERCE_CONSUMER_KEY', 'WOOCOMMERCE_CONSUMER_SECRET'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'متجر WooCommerce', missing);
      return;
    }
    const baseUrl = getSafeWooCommerceBaseUrl();
    if (!baseUrl) {
      res.status(400).json({ ok: false, error: 'قيمة WOOCOMMERCE_URL يجب أن تكون رابط HTTPS خارجي صحيح.' });
      return;
    }
    try {
      const resp = await fetch(`${baseUrl}/wp-json/wc/v3/products?per_page=50`, {
        method: 'GET',
        headers: { Authorization: getWooAuthHeader(), Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: 'رفض متجر WooCommerce طلب جلب المنتجات.' });
        return;
      }
      const rawList = (await resp.json().catch(() => [])) as Array<Record<string, unknown>>;
      const products = (Array.isArray(rawList) ? rawList : []).slice(0, 50).map((item) => {
        const cats = Array.isArray(item.categories) ? item.categories : [];
        const firstCat = cats[0] && typeof cats[0] === 'object' ? clampStr((cats[0] as Record<string, unknown>).name, 80) : '';
        return {
          id: String(item.id ?? ''),
          name: clampStr(item.name, 160),
          sku: clampStr(item.sku, 64),
          price: clampNum(item.price, 0, 100000000, 0),
          stockQty: clampNum(item.stock_quantity, 0, 10000000, 0),
          category: firstCat || 'متجر WooCommerce',
          status: clampStr(item.status, 24) || 'publish',
        };
      });
      res.json({ ok: true, provider: 'woocommerce', products });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر جلب المنتجات من متجر WooCommerce.' });
    }
  });

  router.post('/woocommerce/orders', async (_req: Request, res: Response) => {
    const reqVars = ['WOOCOMMERCE_URL', 'WOOCOMMERCE_CONSUMER_KEY', 'WOOCOMMERCE_CONSUMER_SECRET'];
    const missing = missingVars(reqVars);
    if (missing.length > 0) {
      respondNotConfigured(res, 'متجر WooCommerce', missing);
      return;
    }
    const baseUrl = getSafeWooCommerceBaseUrl();
    if (!baseUrl) {
      res.status(400).json({ ok: false, error: 'قيمة WOOCOMMERCE_URL يجب أن تكون رابط HTTPS خارجي صحيح.' });
      return;
    }
    try {
      const resp = await fetch(`${baseUrl}/wp-json/wc/v3/orders?per_page=25&orderby=date&order=desc`, {
        method: 'GET',
        headers: { Authorization: getWooAuthHeader(), Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) {
        res.status(resp.status).json({ ok: false, error: 'رفض متجر WooCommerce طلب جلب الطلبات.' });
        return;
      }
      const rawList = (await resp.json().catch(() => [])) as Array<Record<string, unknown>>;
      const orders = (Array.isArray(rawList) ? rawList : []).slice(0, 25).map((ord) => {
        const billing = ord.billing && typeof ord.billing === 'object' ? (ord.billing as Record<string, unknown>) : {};
        const first = clampStr(billing.first_name, 60);
        const last = clampStr(billing.last_name, 60);
        const lineItems = Array.isArray(ord.line_items) ? ord.line_items : [];
        return {
          id: String(ord.id ?? ''),
          number: clampStr(ord.number, 40) || String(ord.id ?? ''),
          status: clampStr(ord.status, 32) || 'pending',
          total: clampNum(ord.total, 0, 100000000, 0),
          currency: clampStr(ord.currency, 8) || '',
          customerName: `${first} ${last}`.trim() || 'عميل المتجر',
          dateCreated: clampStr(ord.date_created, 24),
          itemsCount: lineItems.length,
        };
      });
      res.json({ ok: true, provider: 'woocommerce', orders });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر جلب الطلبات من متجر WooCommerce.' });
    }
  });

  return router;
}

// Device push endpoint for biometric hardware agents (e.g. ZKTeco middleware)
export function createBiometricPushRouter() {
  const router = express.Router();

  router.post('/attendance', (req: Request, res: Response) => {
    const expectedSecret = envVal('BIOMETRIC_SYNC_SECRET');
    if (!expectedSecret) {
      respondNotConfigured(res, 'أجهزة البصمة', ['BIOMETRIC_SYNC_SECRET']);
      return;
    }
    const provided = String(req.header('x-biometric-secret') || '').trim();
    if (!timingSafeEqualStr(provided, expectedSecret)) {
      res.status(401).json({ ok: false, error: 'مفتاح جهاز البصمة غير صحيح.' });
      return;
    }
    const employeeId = clampStr(req.body?.employeeId, 80);
    const employeeName = clampStr(req.body?.employeeName, 120);
    const dateKey = clampStr(req.body?.dateKey, 10);
    const rawStatus = clampStr(req.body?.status, 16);
    const status: BiometricPunchRecord['status'] =
      rawStatus === 'late' || rawStatus === 'absent' || rawStatus === 'leave' ? rawStatus : 'present';
    if (!employeeId || !employeeName || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      res.status(400).json({ ok: false, error: 'الحقول employeeId و employeeName و dateKey (YYYY-MM-DD) مطلوبة.' });
      return;
    }
    const punch: BiometricPunchRecord = {
      id: 'bio_' + crypto.randomBytes(6).toString('hex'),
      employeeId,
      employeeName,
      dateKey,
      status,
      notes: clampStr(req.body?.notes, 200) || 'بصمة جهاز',
      receivedAt: new Date().toISOString(),
    };
    biometricPunches.unshift(punch);
    if (biometricPunches.length > 200) biometricPunches.length = 200;
    res.status(201).json({ ok: true, punch });
  });

  return router;
}
