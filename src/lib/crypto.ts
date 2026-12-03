import type { EncryptedEnvelope } from '@/src/types/family';

const VERIFIER_TOKEN = 'LARSEGURO_VAULT_OK_V1';
const PBKDF2_ITERATIONS = 250000;
const KEY_DB_NAME = 'larseguro_e2ee_keystore';
const KEY_STORE_NAME = 'keys';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltBase64(): string {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return toBase64(salt);
}

export function generateSecureId(prefix: string): string {
  const random = crypto.getRandomValues(new Uint8Array(8));
  const hex = Array.from(random, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export async function deriveVaultKey(passphrase: string, saltBase64: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const saltBytes = fromBase64(saltBase64);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false, // Non-extractable CryptoKey for XSS resilience
    ['encrypt', 'decrypt']
  );
}

export async function encryptJson<T>(key: CryptoKey, data: T): Promise<EncryptedEnvelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );
  return {
    encryptedPayload: toBase64(new Uint8Array(cipherBuffer)),
    iv: toBase64(iv),
  };
}

export async function decryptJson<T>(
  key: CryptoKey,
  encryptedPayload: string,
  ivBase64: string
): Promise<T> {
  const cipherBytes = fromBase64(encryptedPayload);
  const ivBytes = fromBase64(ivBase64);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes as BufferSource },
    key,
    cipherBytes as BufferSource
  );
  const jsonText = new TextDecoder().decode(plainBuffer);
  return JSON.parse(jsonText) as T;
}

export async function createKeyVerifier(key: CryptoKey): Promise<{
  e2eeVerifier: string;
  e2eeVerifierIv: string;
}> {
  const { encryptedPayload, iv } = await encryptJson(key, { token: VERIFIER_TOKEN });
  return {
    e2eeVerifier: encryptedPayload,
    e2eeVerifierIv: iv,
  };
}

export async function verifyVaultKey(
  key: CryptoKey,
  e2eeVerifier: string,
  e2eeVerifierIv: string
): Promise<boolean> {
  try {
    const decrypted = await decryptJson<{ token: string }>(key, e2eeVerifier, e2eeVerifierIv);
    return decrypted?.token === VERIFIER_TOKEN;
  } catch {
    return false;
  }
}

// Optional trusted-device persistence of the non-extractable CryptoKey in IndexedDB
function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(KEY_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(KEY_STORE_NAME)) {
        req.result.createObjectStore(KEY_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function storeTrustedDeviceKey(familyId: string, key: CryptoKey): Promise<void> {
  try {
    const db = await openKeyDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(KEY_STORE_NAME, 'readwrite');
      tx.objectStore(KEY_STORE_NAME).put(key, familyId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal if IndexedDB is restricted
  }
}

export async function loadTrustedDeviceKey(familyId: string): Promise<CryptoKey | null> {
  try {
    const db = await openKeyDb();
    return await new Promise<CryptoKey | null>((resolve, reject) => {
      const tx = db.transaction(KEY_STORE_NAME, 'readonly');
      const req = tx.objectStore(KEY_STORE_NAME).get(familyId);
      req.onsuccess = () => resolve((req.result as CryptoKey | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearTrustedDeviceKey(familyId: string): Promise<void> {
  try {
    const db = await openKeyDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(KEY_STORE_NAME, 'readwrite');
      tx.objectStore(KEY_STORE_NAME).delete(familyId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore cleanup errors
  }
}
