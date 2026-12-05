import type { Parcel, UserPreferences } from '@/domain/parcel.types';

export interface BackupPayload {
  readonly schemaVersion: 2;
  readonly exportedAt: string;
  readonly parcels: Parcel[];
  readonly preferences?: UserPreferences;
}

export interface EncryptedLandmapEnvelope {
  readonly format: 'legacy-land-mapper-encrypted';
  readonly version: 1;
  readonly kdf: 'PBKDF2-SHA256';
  readonly iterations: number;
  readonly cipher: 'AES-256-GCM';
  readonly salt: string;
  readonly iv: string;
  readonly ciphertext: string;
}

// 210.000 iteraciones PBKDF2-SHA256 según recomendación OWASP para derivación de clave en cliente.
const PBKDF2_ITERATIONS = 210_000;
const SALT_LENGTH_BYTES = 16;
const IV_LENGTH_BYTES = 12;

function getCryptoApi(): Crypto {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API no disponible en este entorno.');
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64, 'base64');
    const copy = new Uint8Array(new ArrayBuffer(buf.length));
    copy.set(buf);
    return copy;
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const cryptoApi = getCryptoApi();
  const encoder = new TextEncoder();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export async function encryptLandmapBackup(
  payload: BackupPayload,
  password: string,
): Promise<string> {
  if (password.trim().length < 4) {
    throw new Error('La contraseña debe tener al menos 4 caracteres.');
  }

  const cryptoApi = getCryptoApi();
  const salt = new Uint8Array(new ArrayBuffer(SALT_LENGTH_BYTES));
  const iv = new Uint8Array(new ArrayBuffer(IV_LENGTH_BYTES));
  cryptoApi.getRandomValues(salt);
  cryptoApi.getRandomValues(iv);

  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS, ['encrypt']);
  const plaintextBytes = new TextEncoder().encode(JSON.stringify(payload));

  const encryptedBuffer = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintextBytes,
  );

  const envelope: EncryptedLandmapEnvelope = {
    format: 'legacy-land-mapper-encrypted',
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    cipher: 'AES-256-GCM',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function decryptLandmapBackup(
  rawFileContent: string,
  password: string,
): Promise<BackupPayload> {
  let envelope: EncryptedLandmapEnvelope;
  try {
    envelope = JSON.parse(rawFileContent) as EncryptedLandmapEnvelope;
  } catch {
    throw new Error('El archivo .landmap no tiene un formato JSON válido.');
  }

  if (
    envelope.format !== 'legacy-land-mapper-encrypted' ||
    envelope.cipher !== 'AES-256-GCM' ||
    !envelope.salt ||
    !envelope.iv ||
    !envelope.ciphertext
  ) {
    throw new Error('Archivo .landmap incompatible o corrupto.');
  }

  const cryptoApi = getCryptoApi();
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const iterations = Number.isFinite(envelope.iterations)
    ? envelope.iterations
    : PBKDF2_ITERATIONS;

  const key = await deriveAesKey(password, salt, iterations, ['decrypt']);

  try {
    const decryptedBuffer = await cryptoApi.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext,
    );
    const decodedText = new TextDecoder().decode(decryptedBuffer);
    const parsed = JSON.parse(decodedText) as BackupPayload;

    if (!Array.isArray(parsed.parcels)) {
      throw new Error('La copia descifrada no contiene una lista válida de fincas.');
    }
    return parsed;
  } catch (error) {
    if (error instanceof Error && error.message.includes('lista válida')) {
      throw error;
    }
    throw new Error('Contraseña incorrecta o archivo modificado.');
  }
}
