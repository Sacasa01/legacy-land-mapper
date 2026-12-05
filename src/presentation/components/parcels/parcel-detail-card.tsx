'use client';

import { useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Copy,
  ExternalLink,
  Navigation,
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
import {
  formatArea,
  formatSecondaryAreas,
  getUnitFullName,
} from '@/domain/area-converter';
import { buildOfficialCatastroUrl } from '@/domain/cadastre-validator';
import { findParcelVisualAnchor } from '@/domain/parcel-geometry';
import { compressImageFileToWebP } from '@/infrastructure/db/local-parcel-db';
import { CropBadge, CropIcon } from './crop-badge';
import { ParcelShapePreview } from './parcel-shape-preview';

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
  const [copiedRef, setCopiedRef] = useState(false);
  const [name, setName] = useState(parcel.name);
  const [cropType, setCropType] = useState<LandCropType>(parcel.cropType);
  const [notes, setNotes] = useState(parcel.notes);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const catastroUrl = buildOfficialCatastroUrl(parcel.cadastralRef);
  const anchor = findParcelVisualAnchor(parcel.geometry, parcel.areaSqm);
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${anchor.point[1]},${anchor.point[0]}`;

  const handleSave = async () => {
    await onUpdate(parcel.id, {
      name: name.trim() || parcel.name,
      cropType,
      notes: notes.trim(),
    });
    setIsEditing(false);
  };

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(parcel.cadastralRef);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // Ignorar si el navegador bloquea el portapapeles
    }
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
          className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 text-sm font-extrabold text-slate-800 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Todas las fincas</span>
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
            className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-2xl bg-slate-900 px-3.5 text-sm font-extrabold text-white hover:bg-slate-800"
          >
            <Pencil className="h-4 w-4" />
            <span>Editar</span>
          </button>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-3.5 rounded-3xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div>
            <label htmlFor="edit-parcel-name" className="block text-sm font-bold text-slate-900">
              Nombre familiar de la finca
            </label>
            <input
              id="edit-parcel-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-950 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <p className="text-sm font-bold text-slate-900">Cultivo / Plantación</p>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {CROP_LIST.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => setCropType(item.type)}
                  className={`pressable flex min-h-11 items-center gap-2 rounded-xl border px-3 text-left text-xs font-extrabold ${
                    cropType === item.type
                      ? 'border-slate-950 bg-slate-950 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <CropIcon cropType={item.type} className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.shortLabel}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="edit-parcel-notes" className="block text-sm font-bold text-slate-900">
              Notas (lindes, accesos, limpieza)
            </label>
            <textarea
              id="edit-parcel-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Entrada por pista de tierra al norte, pinos plantados en 2021…"
              className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white p-3 text-base text-slate-950 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleSave}
              className="pressable flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-700 text-sm font-extrabold text-white hover:bg-emerald-800"
            >
              <Check className="h-4 w-4" />
              <span>Guardar cambios</span>
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="pressable flex min-h-12 items-center justify-center rounded-2xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-xs">
          {/* Cabecera con silueta SVG real de la finca */}
          <div className="flex items-start gap-3.5">
            <ParcelShapePreview
              geometry={parcel.geometry}
              cropType={parcel.cropType}
              size={76}
            />
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-extrabold leading-tight text-slate-950">
                {parcel.name}
              </h2>
              <p className="mt-0.5 text-sm font-semibold text-slate-600">
                {parcel.municipality}
                {parcel.province ? ` (${parcel.province})` : ''}
              </p>
              <div className="mt-2">
                <CropBadge cropType={parcel.cropType} />
              </div>
            </div>
          </div>

          {/* Superficie protagonista en la unidad seleccionada + equivalencias abajo */}
          <div className="rounded-2xl bg-emerald-50/80 p-3.5 ring-1 ring-emerald-200/80">
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
              Superficie en {getUnitFullName(preferences.unit)}
              {preferences.unit === 'ferrados' ? ` (${preferences.ferradoSqm} m²)` : ''}
            </p>
            <p className="tabular-nums mt-0.5 text-3xl font-extrabold text-emerald-950">
              {formatArea(parcel.areaSqm, preferences.unit, preferences.ferradoSqm)}
            </p>
            <p className="tabular-nums mt-1 text-sm font-semibold text-slate-600">
              Equivale a{' '}
              {formatSecondaryAreas(
                parcel.areaSqm,
                preferences.unit,
                preferences.ferradoSqm,
              )}
            </p>
          </div>

          {/* Botón clave para el campo: Cómo llegar en Google / Apple Maps */}
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pressable flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 text-base font-extrabold text-white shadow-sm hover:bg-emerald-800"
          >
            <Navigation className="h-5 w-5" />
            <span>Cómo llegar a esta finca</span>
          </a>

          {/* Referencia Catastral con copia en 1 toque */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase text-slate-500">
                Referencia Catastral
              </p>
              <p className="mt-0.5 truncate font-mono text-sm font-extrabold text-slate-900">
                {parcel.cadastralRef}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyRef()}
              className="pressable inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
            >
              {copiedRef ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700">¡Copiada!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>

          {parcel.notes && (
            <div className="rounded-2xl border border-slate-200 p-3.5">
              <p className="text-xs font-bold uppercase text-slate-500">Notas</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                {parcel.notes}
              </p>
            </div>
          )}

          {/* Fotos guardadas localmente en IndexedDB */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase text-slate-500">
                Fotos en este dispositivo ({parcel.photos.length})
              </p>
              <label className="pressable inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-extrabold text-slate-900 hover:bg-slate-200">
                <Camera className="h-4 w-4" />
                <span>{isUploadingPhoto ? 'Guardando…' : 'Añadir foto'}</span>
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
                    className="relative aspect-square overflow-hidden rounded-2xl border border-slate-200"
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
                      className="pressable absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/80 text-white"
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
            className="pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white text-sm font-extrabold text-slate-900 hover:bg-slate-50"
          >
            <ExternalLink className="h-4 w-4 text-emerald-700" />
            <span>Ver ficha oficial en Sede del Catastro</span>
          </a>

          {/* Borrado seguro con confirmación clara + botón Deshacer durante 8s */}
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 text-sm font-extrabold text-rose-800 hover:bg-rose-100"
            >
              <Trash2 className="h-4 w-4" />
              <span>Eliminar esta finca</span>
            </button>
          ) : (
            <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-3.5">
              <p className="text-sm font-extrabold text-rose-950">
                ¿Eliminar &quot;{parcel.name}&quot; (
                {formatArea(parcel.areaSqm, preferences.unit, preferences.ferradoSqm)})?
              </p>
              <p className="mt-1 text-xs font-medium text-rose-800">
                Si te equivocas podrás pulsar <strong>Deshacer</strong> durante 8 segundos.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void onDelete(parcel.id)}
                  className="pressable min-h-11 flex-1 rounded-xl bg-rose-700 text-sm font-extrabold text-white hover:bg-rose-800"
                >
                  Sí, eliminar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="pressable min-h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-extrabold text-slate-800"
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
