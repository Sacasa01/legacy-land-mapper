'use client';

import { useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  ExternalLink,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  CROP_LIST,
  type LandCropType,
  type Parcel,
  type UserPreferences,
} from '@/domain/parcel.types';
import { getAllFormattedAreas } from '@/domain/area-converter';
import { buildOfficialCatastroUrl } from '@/domain/cadastre-validator';
import { compressImageFileToWebP } from '@/infrastructure/db/local-parcel-db';
import { CropBadge } from './crop-badge';

interface ParcelDetailCardProps {
  readonly parcel: Parcel;
  readonly preferences: UserPreferences;
  readonly onBack: () => void;
  readonly onUpdate: (
    id: string,
    patch: Partial<Pick<Parcel, 'name' | 'cropType' | 'notes'>>,
  ) => Promise<void>;
  readonly onAddPhoto: (id: string, dataUrl: string) => Promise<void>;
  readonly onRemovePhoto: (parcelId: string, photoId: string) => Promise<void>;
  readonly onDelete: (id: string) => Promise<void>;
}

export function ParcelDetailCard({
  parcel,
  preferences,
  onBack,
  onUpdate,
  onAddPhoto,
  onRemovePhoto,
  onDelete,
}: ParcelDetailCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState(parcel.name);
  const [cropType, setCropType] = useState<LandCropType>(parcel.cropType);
  const [notes, setNotes] = useState(parcel.notes);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const areas = getAllFormattedAreas(parcel.areaSqm, preferences.ferradoSqm);
  const catastroUrl = buildOfficialCatastroUrl(parcel.cadastralRef);

  const handleSave = async () => {
    await onUpdate(parcel.id, {
      name: name.trim() || parcel.name,
      cropType,
      notes: notes.trim(),
    });
    setIsEditing(false);
  };

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsUploadingPhoto(true);
    try {
      const dataUrl = await compressImageFileToWebP(file);
      await onAddPhoto(parcel.id, dataUrl);
    } finally {
      setIsUploadingPhoto(false);
      event.target.value = '';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver a lista</span>
        </button>

        {!isEditing && (
          <button
            type="button"
            onClick={() => {
              setName(parcel.name);
              setCropType(parcel.cropType);
              setNotes(parcel.notes);
              setIsEditing(true);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-sm font-bold text-white hover:bg-slate-800"
          >
            <Pencil className="h-4 w-4" />
            <span>Editar</span>
          </button>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
          <div>
            <label htmlFor="edit-parcel-name" className="block text-sm font-bold text-slate-800">
              Nombre familiar de la finca
            </label>
            <input
              id="edit-parcel-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <p className="text-sm font-bold text-slate-800">Cultivo / Plantación</p>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {CROP_LIST.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => setCropType(item.type)}
                  className={`flex min-h-11 items-center gap-1.5 rounded-xl border px-2.5 text-left text-xs font-bold transition-all ${
                    cropType === item.type
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span>{item.emoji}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="edit-parcel-notes" className="block text-sm font-bold text-slate-800">
              Notas (lindes, accesos, limpieza)
            </label>
            <textarea
              id="edit-parcel-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Entrada por pista de tierra al norte, marco de pinos 2021…"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleSave}
              className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 text-sm font-bold text-white hover:bg-emerald-800"
            >
              <Check className="h-4 w-4" />
              <span>Guardar cambios</span>
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="flex min-h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">{parcel.name}</h2>
            <p className="mt-0.5 text-sm font-medium text-slate-600">
              {parcel.municipality}
              {parcel.province ? ` (${parcel.province})` : ''}
            </p>
            <div className="mt-2.5">
              <CropBadge cropType={parcel.cropType} />
            </div>
          </div>

          {/* Superficie simultánea en las 3 unidades */}
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
            <div>
              <p className="text-xs font-bold uppercase text-slate-500">Hectáreas</p>
              <p className="mt-0.5 text-base font-extrabold text-slate-900">{areas.ha}</p>
            </div>
            <div className="border-x border-slate-200 px-1">
              <p className="text-xs font-bold uppercase text-emerald-700">
                Ferrados ({preferences.ferradoSqm}m²)
              </p>
              <p className="mt-0.5 text-base font-extrabold text-emerald-900">
                {areas.ferrados}
              </p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-slate-500">Metros²</p>
              <p className="mt-0.5 text-base font-extrabold text-slate-900">{areas.sqm}</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <p className="text-xs font-bold uppercase text-slate-500">Referencia Catastral</p>
            <p className="mt-0.5 break-all font-mono text-sm font-bold text-slate-900">
              {parcel.cadastralRef}
            </p>
          </div>

          {parcel.notes && (
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold uppercase text-slate-500">Notas</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                {parcel.notes}
              </p>
            </div>
          )}

          {/* Fotos locales en IndexedDB */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase text-slate-500">
                Fotos en este dispositivo ({parcel.photos.length})
              </p>
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-800 hover:bg-slate-200">
                <Camera className="h-4 w-4" />
                <span>{isUploadingPhoto ? 'Comprimiendo…' : 'Añadir foto'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoChange}
                  className="hidden"
                  disabled={isUploadingPhoto}
                />
              </label>
            </div>

            {parcel.photos.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {parcel.photos.map((photo) => (
                  <div
                    key={photo.id}
                    className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.dataUrl}
                      alt={`Foto de ${parcel.name}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => void onRemovePhoto(parcel.id, photo.id)}
                      className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-slate-950/80 text-white"
                      aria-label="Eliminar foto"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <a
            href={catastroUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-emerald-50 text-sm font-bold text-emerald-900 hover:bg-emerald-100"
          >
            <ExternalLink className="h-4 w-4" />
            <span>Abrir ficha oficial en Sede del Catastro</span>
          </a>

          {/* Borrado seguro en 2 toques */}
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 text-sm font-bold text-rose-800 hover:bg-rose-100"
            >
              <Trash2 className="h-4 w-4" />
              <span>Eliminar esta finca</span>
            </button>
          ) : (
            <div className="rounded-xl border-2 border-rose-400 bg-rose-50 p-3">
              <p className="text-sm font-bold text-rose-950">
                ¿Seguro que quieres borrar &quot;{parcel.name}&quot; de este dispositivo?
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => void onDelete(parcel.id)}
                  className="min-h-11 flex-1 rounded-xl bg-rose-700 text-sm font-bold text-white hover:bg-rose-800"
                >
                  Sí, borrar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
