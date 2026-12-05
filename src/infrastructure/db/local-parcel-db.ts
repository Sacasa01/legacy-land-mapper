import Dexie, { type EntityTable } from 'dexie';
import {
  DEFAULT_USER_PREFERENCES,
  normalizeUserPreferences,
  type Parcel,
  type UserPreferences,
} from '@/domain/parcel.types';

class LegacyLandDatabase extends Dexie {
  parcels!: EntityTable<Parcel, 'id'>;
  preferences!: EntityTable<UserPreferences, 'id'>;

  constructor() {
    super('legacy-land-mapper-db');
    this.version(1).stores({
      parcels: 'id, cadastralRef, name, cropType, municipality, updatedAt',
      preferences: 'id',
    });
  }
}

export const localParcelDb = new LegacyLandDatabase();

export async function getStoredPreferences(): Promise<UserPreferences> {
  const existing = await localParcelDb.preferences.get('default');
  if (existing) {
    const normalized = normalizeUserPreferences(existing);
    if (
      existing.sortBy === undefined ||
      existing.labelMode === undefined ||
      existing.dimSatellite === undefined
    ) {
      await localParcelDb.preferences.put(normalized);
    }
    return normalized;
  }
  await localParcelDb.preferences.put(DEFAULT_USER_PREFERENCES);
  return DEFAULT_USER_PREFERENCES;
}

export async function updateStoredPreferences(
  patch: Partial<Omit<UserPreferences, 'id'>>,
): Promise<UserPreferences> {
  const current = await getStoredPreferences();
  const next: UserPreferences = {
    ...current,
    ...patch,
    id: 'default',
  };
  await localParcelDb.preferences.put(next);
  return next;
}

export async function upsertParcel(parcel: Parcel): Promise<void> {
  await localParcelDb.parcels.put(parcel);
}

export async function upsertManyParcels(parcels: Parcel[]): Promise<void> {
  if (parcels.length === 0) return;
  await localParcelDb.parcels.bulkPut(parcels);
}

export async function removeParcelById(id: string): Promise<void> {
  await localParcelDb.parcels.delete(id);
}

export async function getAllStoredParcels(): Promise<Parcel[]> {
  return localParcelDb.parcels.orderBy('name').toArray();
}

export async function clearAllStoredParcels(): Promise<void> {
  await localParcelDb.parcels.clear();
}

const MAX_PHOTO_BYTES = 200 * 1024;
const MAX_PHOTO_DIMENSION = 1280;

/**
 * Comprime una imagen en navegador a WebP (<= 200 KB) para almacenarla en IndexedDB sin saturar la cuota.
 */
export async function compressImageFileToWebP(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_PHOTO_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('No se pudo inicializar el lienzo para comprimir la foto.');
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const qualities = [0.8, 0.65, 0.5, 0.35];
  let bestDataUrl = '';

  for (const quality of qualities) {
    const dataUrl = canvas.toDataURL('image/webp', quality);
    bestDataUrl = dataUrl;
    const approxBytes = Math.ceil((dataUrl.length * 3) / 4);
    if (approxBytes <= MAX_PHOTO_BYTES) {
      return dataUrl;
    }
  }

  return bestDataUrl;
}
