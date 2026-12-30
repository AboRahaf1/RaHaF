import type { EInvoiceRecord } from '../types';

export const SUPPORTED_FX_CODES = [
  'EGP',
  'SAR',
  'AED',
  'USD',
  'EUR',
  'GBP',
  'KWD',
  'QAR',
  'JOD',
  'BHD',
  'OMR',
  'TRY',
  'CNY',
] as const;

export const CURRENCY_NAMES_AR: Record<string, string> = {
  EGP: 'جنيه مصري',
  SAR: 'ريال سعودي',
  AED: 'درهم إماراتي',
  USD: 'دولار أمريكي',
  EUR: 'يورو أوروبي',
  GBP: 'جنيه إسترليني',
  KWD: 'دينار كويتي',
  QAR: 'ريال قطري',
  JOD: 'دينار أردني',
  BHD: 'دينار بحريني',
  OMR: 'ريال عماني',
  TRY: 'ليرة تركية',
  CNY: 'يوان صيني',
};

export function mapCurrencyToIso(label?: string): string {
  const raw = String(label || '').trim().toUpperCase();
  if ((SUPPORTED_FX_CODES as readonly string[]).includes(raw)) return raw;
  const orig = String(label || '').trim();
  if (orig.includes('ر.س') || orig.includes('ريال سعودي')) return 'SAR';
  if (orig.includes('د.إ') || orig.includes('درهم')) return 'AED';
  if (orig.includes('د.ك') || orig.includes('كويتي')) return 'KWD';
  if (orig.includes('ر.ق') || orig.includes('قطري')) return 'QAR';
  if (orig.includes('د.أ') || orig.includes('أردني')) return 'JOD';
  if (orig.includes('د.ب') || orig.includes('بحريني')) return 'BHD';
  if (orig.includes('ر.ع') || orig.includes('عماني')) return 'OMR';
  if (orig.includes('$') || orig.includes('دولار')) return 'USD';
  if (orig.includes('€') || orig.includes('يورو')) return 'EUR';
  if (orig.includes('£') || orig.includes('إسترليني')) return 'GBP';
  return 'EGP';
}

function encodeTlvField(tag: number, value: string): Uint8Array {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(value);
  const len = Math.min(255, bytes.length);
  const out = new Uint8Array(2 + len);
  out[0] = tag;
  out[1] = len;
  out.set(bytes.slice(0, len), 2);
  return out;
}

/**
 * Generates real ZATCA Phase 1 TLV Base64 QR payload (Tags 1-5):
 * 1: Seller Name
 * 2: Seller VAT Registration Number
 * 3: Invoice Timestamp (ISO 8601)
 * 4: Invoice Total (with VAT)
 * 5: VAT Total
 */
export function buildZatcaTlvBase64(params: {
  sellerName: string;
  sellerTaxNumber: string;
  timestampIso: string;
  totalWithVat: number;
  vatTotal: number;
}): string {
  const parts = [
    encodeTlvField(1, params.sellerName.trim()),
    encodeTlvField(2, params.sellerTaxNumber.trim()),
    encodeTlvField(3, params.timestampIso),
    encodeTlvField(4, Number(params.totalWithVat || 0).toFixed(2)),
    encodeTlvField(5, Number(params.vatTotal || 0).toFixed(2)),
  ];
  const totalLen = parts.reduce((s, p) => s + p.length, 0);
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    merged.set(p, offset);
    offset += p.length;
  }
  let binary = '';
  for (let i = 0; i < merged.length; i++) {
    binary += String.fromCharCode(merged[i]);
  }
  return btoa(binary);
}

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildEInvoiceXml(rec: EInvoiceRecord): string {
  const isoCur = mapCurrencyToIso(rec.currency);
  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ProfileID>${escapeXml(rec.standard)}</cbc:ProfileID>
  <cbc:ID>${escapeXml(rec.invoiceNumber)}</cbc:ID>
  <cbc:UUID>${escapeXml(rec.uuid)}</cbc:UUID>
  <cbc:IssueDate>${escapeXml(rec.issueDate)}</cbc:IssueDate>
  <cbc:IssueTime>${escapeXml(rec.issueTime)}</cbc:IssueTime>
  <cbc:DocumentCurrencyCode>${escapeXml(isoCur)}</cbc:DocumentCurrencyCode>
  <cac:AdditionalDocumentReference>
    <cbc:ID>QR</cbc:ID>
    <cac:Attachment>
      <cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${escapeXml(rec.tlvQrBase64)}</cbc:EmbeddedDocumentBinaryObject>
    </cac:Attachment>
  </cac:AdditionalDocumentReference>
  <cac:AdditionalDocumentReference>
    <cbc:ID>PIH_SHA256</cbc:ID>
    <cbc:DocumentDescription>${escapeXml(rec.hashHex)}</cbc:DocumentDescription>
  </cac:AdditionalDocumentReference>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${escapeXml(rec.sellerTaxNumber)}</cbc:CompanyID>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(rec.sellerName)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${escapeXml(rec.buyerTaxNumber)}</cbc:CompanyID>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(rec.buyerName)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${escapeXml(isoCur)}">${rec.taxAmount.toFixed(2)}</cbc:TaxAmount>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:TaxExclusiveAmount currencyID="${escapeXml(isoCur)}">${rec.subtotal.toFixed(2)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${escapeXml(isoCur)}">${rec.totalAmount.toFixed(2)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="${escapeXml(isoCur)}">${rec.totalAmount.toFixed(2)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
</Invoice>`;
}

export function buildEInvoiceJson(rec: EInvoiceRecord): string {
  const isoCur = mapCurrencyToIso(rec.currency);
  return JSON.stringify(
    {
      standard: rec.standard,
      uuid: rec.uuid,
      invoiceNumber: rec.invoiceNumber,
      issueDate: rec.issueDate,
      issueTime: rec.issueTime,
      currency: isoCur,
      seller: {
        name: rec.sellerName,
        taxNumber: rec.sellerTaxNumber,
      },
      buyer: {
        name: rec.buyerName,
        taxNumber: rec.buyerTaxNumber,
      },
      totals: {
        subtotal: Number(rec.subtotal.toFixed(2)),
        taxAmount: Number(rec.taxAmount.toFixed(2)),
        totalAmount: Number(rec.totalAmount.toFixed(2)),
      },
      qrTlvBase64: rec.tlvQrBase64,
      sha256Hash: rec.hashHex,
      status: rec.status,
      notes: rec.notes,
    },
    null,
    2
  );
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
