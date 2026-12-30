import type { ApiScope, WebhookEvent } from '../types';

export const API_SCOPE_META: Array<{ id: ApiScope; label: string; description: string }> = [
  { id: 'products:read', label: 'قراءة الأصناف والمخزون', description: 'عرض الأصناف والأسعار والكميات المتاحة عبر GET /products' },
  { id: 'products:write', label: 'إضافة وتعديل المخزون', description: 'إضافة أصناف جديدة أو تعديل الكميات عبر POST/PATCH' },
  { id: 'invoices:read', label: 'قراءة الفواتير', description: 'جلب قائمة الفواتير السابقة عبر GET /invoices' },
  { id: 'orders:create', label: 'إرسال طلبات بيع', description: 'إنشاء فواتير وطلبات من المتجر الخارجي عبر POST /orders' },
  { id: 'settings:read', label: 'قراءة إعدادات المتجر', description: 'اسم النشاط والعملة ونسبة الضريبة عبر GET /settings' },
];

export const WEBHOOK_EVENT_META: Array<{ id: WebhookEvent; label: string; description: string }> = [
  { id: 'order.created', label: 'طلب خارجي جديد', description: 'يُرسل فوراً عند استقبال طلب عبر POST /orders' },
  { id: 'invoice.created', label: 'فاتورة جديدة', description: 'يُرسل عند تسجيل فاتورة بيع أو شراء في البرنامج' },
  { id: 'product.updated', label: 'تحديث صنف / مخزون', description: 'يُرسل عند إضافة أو تعديل كمية صنف' },
  { id: 'stock.low', label: 'تنبيه انخفاض المخزون', description: 'يُرسل عند وصول صنف للحد الأدنى أو نفاده' },
];

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generatePlaintextApiKey(): { rawKey: string; prefix: string } {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = bytesToHex(bytes);
  const rawKey = `rhf_live_${hex}`;
  const prefix = `${rawKey.slice(0, 14)}...${rawKey.slice(-4)}`;
  return { rawKey, prefix };
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export function generateWebhookSecret(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return `whsec_${bytesToHex(bytes)}`;
}

export function parseAllowedOriginsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .flatMap((entry) => {
          try {
            const u = new URL(entry);
            if (u.protocol !== 'https:' && u.protocol !== 'http:') return [];
            return [u.origin];
          } catch {
            return [];
          }
        })
    )
  ).slice(0, 10);
}
