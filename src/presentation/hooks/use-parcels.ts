'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  normalizeUserPreferences,
  type CadastreParcelResponse,
  type LandCropType,
  type Parcel,
  type ParcelPhoto,
  type UserPreferences,
} from '@/domain/parcel.types';
import {
  clearAllStoredParcels,
  getStoredPreferences,
  localParcelDb,
  removeParcelById,
  updateStoredPreferences,
  upsertManyParcels,
  upsertParcel,
} from '@/infrastructure/db/local-parcel-db';

export interface CreateParcelInput {
  readonly cadastreData: CadastreParcelResponse;
  readonly name: string;
  readonly cropType: LandCropType;
  readonly notes?: string;
}

const UNDO_TIMEOUT_MS = 8_000;

export function useParcels() {
  const parcels = useLiveQuery(() => localParcelDb.parcels.toArray(), []);
  const storedPreferences = useLiveQuery(() => localParcelDb.preferences.get('default'), []);
  const [recentlyDeleted, setRecentlyDeleted] = useState<Parcel | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void getStoredPreferences();
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const preferences: UserPreferences = normalizeUserPreferences(storedPreferences);

  const setPreferences = useCallback(
    async (patch: Partial<Omit<UserPreferences, 'id'>>) => {
      await updateStoredPreferences(patch);
    },
    [],
  );

  const addParcel = useCallback(async (input: CreateParcelInput): Promise<Parcel> => {
    const now = new Date().toISOString();
    const parcel: Parcel = {
      id: crypto.randomUUID(),
      cadastralRef: input.cadastreData.cadastralRef,
      name: input.name.trim() || `Parcela ${input.cadastreData.parcelRef14.slice(-5)}`,
      cropType: input.cropType,
      areaSqm: input.cadastreData.areaSqm,
      municipality: input.cadastreData.municipality,
      province: input.cadastreData.province,
      geometry: input.cadastreData.geometry,
      notes: (input.notes ?? '').trim(),
      photos: [],
      createdAt: now,
      updatedAt: now,
    };
    await upsertParcel(parcel);
    return parcel;
  }, []);

  const updateParcel = useCallback(
    async (
      id: string,
      patch: Partial<Pick<Parcel, 'name' | 'cropType' | 'notes' | 'photos'>>,
    ) => {
      const existing = await localParcelDb.parcels.get(id);
      if (!existing) return;
      await upsertParcel({
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      });
    },
    [],
  );

  const addPhotoToParcel = useCallback(async (id: string, dataUrl: string) => {
    const existing = await localParcelDb.parcels.get(id);
    if (!existing) return;
    const newPhoto: ParcelPhoto = {
      id: crypto.randomUUID(),
      dataUrl,
      createdAt: new Date().toISOString(),
    };
    await upsertParcel({
      ...existing,
      photos: [...existing.photos, newPhoto],
      updatedAt: new Date().toISOString(),
    });
  }, []);

  const removePhotoFromParcel = useCallback(async (parcelId: string, photoId: string) => {
    const existing = await localParcelDb.parcels.get(parcelId);
    if (!existing) return;
    await upsertParcel({
      ...existing,
      photos: existing.photos.filter((photo) => photo.id !== photoId),
      updatedAt: new Date().toISOString(),
    });
  }, []);

  const deleteParcel = useCallback(async (id: string) => {
    const existing = await localParcelDb.parcels.get(id);
    await removeParcelById(id);
    if (existing) {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      setRecentlyDeleted(existing);
      undoTimerRef.current = setTimeout(() => {
        setRecentlyDeleted(null);
      }, UNDO_TIMEOUT_MS);
    }
  }, []);

  const undoLastDelete = useCallback(async () => {
    if (!recentlyDeleted) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const toRestore = recentlyDeleted;
    setRecentlyDeleted(null);
    await upsertParcel(toRestore);
    return toRestore.id;
  }, [recentlyDeleted]);

  const dismissUndo = useCallback(() => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setRecentlyDeleted(null);
  }, []);

  const importParcelsBulk = useCallback(
    async (incoming: Parcel[], replaceExisting = false) => {
      if (replaceExisting) {
        await clearAllStoredParcels();
      }
      await upsertManyParcels(incoming);
    },
    [],
  );

  return {
    parcels: parcels ?? [],
    isLoading: parcels === undefined,
    preferences,
    setPreferences,
    addParcel,
    updateParcel,
    addPhotoToParcel,
    removePhotoFromParcel,
    deleteParcel,
    recentlyDeleted,
    undoLastDelete,
    dismissUndo,
    importParcelsBulk,
  };
}
