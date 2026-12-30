/**
 * Client-side AES-GCM 256-bit Encryption Utility using Web Crypto API.
 * Encrypts sensitive customer PII (phone, email, address) and backup payloads
 * before storing them in Firestore or exporting files.
 */

const KEY_STORAGE = 'makhzani_crypto_key_b64';

function bufToB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function b64ToBuf(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getOrCreateKey(): Promise<CryptoKey> {
  const existing = localStorage.getItem(KEY_STORAGE);
  if (existing) {
    try {
      const raw = b64ToBuf(existing);
      return await crypto.subtle.importKey(
        'raw',
        raw.buffer as ArrayBuffer,
        { name: 'AES-GCM' },
        true,
        ['encrypt', 'decrypt']
      );
    } catch {
      // Regenerate if corrupt
    }
  }
  const key = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const exported = await crypto.subtle.exportKey('raw', key);
  localStorage.setItem(KEY_STORAGE, bufToB64(exported));
  return key;
}

export async function deriveKeyFromPassphrase(passphrase: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = enc.encode('makhzani-pro-erp-salt-v1');
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const derived = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const exported = await crypto.subtle.exportKey('raw', derived);
  const b64 = bufToB64(exported);
  localStorage.setItem(KEY_STORAGE, b64);
  return b64;
}

export function exportActiveKey(): string {
  return localStorage.getItem(KEY_STORAGE) || '';
}

export function importActiveKey(b64: string): boolean {
  try {
    const raw = b64ToBuf(b64.trim());
    if (raw.byteLength !== 32) return false;
    localStorage.setItem(KEY_STORAGE, b64.trim());
    return true;
  } catch {
    return false;
  }
}

export async function encryptText(plain: string): Promise<string> {
  if (!plain.trim()) return '';
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  const key = await getOrCreateKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plain);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return `AES256:${bufToB64(iv)}:${bufToB64(cipher)}`;
}

export async function decryptText(payload: string): Promise<string> {
  if (!payload || !payload.startsWith('AES256:')) return payload || '';
  if (typeof crypto === 'undefined' || !crypto.subtle) return 'بيانات مشفرة';
  try {
    const [, ivB64, cipherB64] = payload.split(':');
    if (!ivB64 || !cipherB64) return 'بيانات مشفرة';
    const key = await getOrCreateKey();
    const iv = b64ToBuf(ivB64);
    const cipher = b64ToBuf(cipherB64);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      cipher.buffer as ArrayBuffer
    );
    return new TextDecoder().decode(plain);
  } catch {
    return 'بيانات مشفرة (يتطلب مفتاح التشفير الأصلي)';
  }
}
