'use client';

import { useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  MousePointerClick,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  CROP_LIST,
  type CadastreParcelResponse,
  type LandCropType,
  type Parcel,
  type UserPreferences,
} from '@/domain/parcel.types';
import { formatArea, formatSecondaryAreas } from '@/domain/area-converter';
import { validateCadastralRef } from '@/domain/cadastre-validator';
import {
  exportParcelsToExcelBlob,
  exportParcelsToGeoJsonString,
  parseSpreadsheetBuffer,
} from '@/infrastructure/importers/spreadsheet-io';
import {
  decryptLandmapBackup,
  encryptLandmapBackup,
} from '@/infrastructure/crypto/encrypted-backup';
import { SegmentedTabs, type SegmentedOption } from '../ui/segmented-tabs';
import { CropIcon } from './crop-badge';

type ModalTab = 'manual' | 'ai_scan' | 'excel' | 'backup';

const MODAL_TABS: readonly SegmentedOption<ModalTab>[] = [
  { id: 'manual', label: 'Ref / Mapa', shortLabel: 'Mapa' },
  { id: 'ai_scan', label: 'Foto IA', shortLabel: 'Foto' },
  { id: 'excel', label: 'Excel' },
  { id: 'backup', label: 'Copia' },
];

interface AddParcelModalProps {
  readonly isOpen: boolean;
  readonly initialTab: ModalTab;
  readonly preloadedCadastre: CadastreParcelResponse | null;
  readonly parcels: Parcel[];
  readonly preferences: UserPreferences;
  readonly onClose: () => void;
  readonly onStartMapPick: () => void;
  readonly onSaveParcel: (input: {
    cadastreData: CadastreParcelResponse;
    name: string;
    cropType: LandCropType;
    notes: string;
  }) => Promise<void>;
  readonly onBulkImport: (incoming: Parcel[], replace?: boolean) => Promise<void>;
  readonly onRestorePreferences?: (prefs: UserPreferences) => Promise<void>;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function AddParcelModal({
  isOpen,
  initialTab,
  preloadedCadastre,
  parcels,
  preferences,
  onClose,
  onStartMapPick,
  onSaveParcel,
  onBulkImport,
  onRestorePreferences,
}: AddParcelModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [refInput, setRefInput] = useState(preloadedCadastre?.cadastralRef ?? '');
  const [cadastreResult, setCadastreResult] = useState<CadastreParcelResponse | null>(
    preloadedCadastre,
  );
  const [name, setName] = useState('');
  const [cropType, setCropType] = useState<LandCropType>('forest_pine');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [extractedRefs, setExtractedRefs] = useState<string[]>([]);
  const [aiModeUsed, setAiModeUsed] = useState<string | null>(null);

  const [importProgress, setImportProgress] = useState<{
    done: number;
    total: number;
    failures: string[];
  } | null>(null);

  const [backupPassword, setBackupPassword] = useState('');
  const [restorePassword, setRestorePassword] = useState('');

  if (!isOpen) return null;

  const lookupReference = async (rawRef: string) => {
    const validation = validateCadastralRef(rawRef);
    if (!validation.isValid) {
      setError(validation.error ?? 'Referencia no válida.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/cadastre/parcel?ref=${encodeURIComponent(validation.normalized)}`,
      );
      const data = (await response.json()) as CadastreParcelResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? 'No se encontró la parcela en el Catastro.');
      }
      setCadastreResult(data);
      if (!name.trim()) {
        setName(`Finca ${data.parcelRef14.slice(-5)}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error consultando el Catastro.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSingle = async () => {
    if (!cadastreResult) return;
    setLoading(true);
    setError(null);
    try {
      await onSaveParcel({
        cadastreData: cadastreResult,
        name: name.trim() || `Finca ${cadastreResult.parcelRef14.slice(-5)}`,
        cropType,
        notes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la finca.');
    } finally {
      setLoading(false);
    }
  };

  const handleScanReceipt = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);
    setExtractedRefs([]);
    setAiModeUsed(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await fetch('/api/extract-references', {
        method: 'POST',
        body: formData,
      });
      const data = (await response.json()) as {
        references?: string[];
        mode?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? 'No se pudieron leer referencias del documento.');
      }
      setExtractedRefs(data.references ?? []);
      setAiModeUsed(data.mode ?? null);
      if ((data.references ?? []).length === 0) {
        setError('No se detectaron referencias catastrales legibles en el archivo.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error analizando el documento.');
    } finally {
      setLoading(false);
      event.target.value = '';
    }
  };

  const handleImportExtractedRefs = async () => {
    if (extractedRefs.length === 0) return;
    setLoading(true);
    setError(null);
    const imported: Parcel[] = [];
    const failures: string[] = [];

    for (const ref of extractedRefs) {
      try {
        const res = await fetch(`/api/cadastre/parcel?ref=${encodeURIComponent(ref)}`);
        const data = (await res.json()) as CadastreParcelResponse & { error?: string };
        if (!res.ok) throw new Error(data.error ?? 'No encontrada');
        const now = new Date().toISOString();
        imported.push({
          id: crypto.randomUUID(),
          cadastralRef: data.cadastralRef,
          name: `Recibo ${data.parcelRef14.slice(-5)}`,
          cropType: 'other',
          areaSqm: data.areaSqm,
          municipality: data.municipality,
          province: data.province,
          geometry: data.geometry,
          notes: 'Importada desde recibo/escritura',
          photos: [],
          createdAt: now,
          updatedAt: now,
        });
      } catch (err) {
        failures.push(`${ref}: ${err instanceof Error ? err.message : 'error'}`);
      }
    }

    if (imported.length > 0) {
      await onBulkImport(imported);
    }
    setLoading(false);

    if (failures.length === 0) {
      onClose();
    } else {
      setSuccessMsg(`Importadas ${imported.length} parcelas. Fallaron: ${failures.join(' | ')}`);
    }
  };

  const handleExcelFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccessMsg(null);
    const buffer = await file.arrayBuffer();
    const parsed = parseSpreadsheetBuffer(buffer);

    if (parsed.rows.length === 0) {
      setError(
        parsed.skippedRows[0]?.reason ??
          'No se encontraron filas con referencias catastrales válidas.',
      );
      event.target.value = '';
      return;
    }

    const total = parsed.rows.length;
    const failures: string[] = parsed.skippedRows.map(
      (s) => `Fila ${s.rowNumber}: ${s.reason}`,
    );
    const imported: Parcel[] = [];
    let completed = 0;

    setImportProgress({ done: 0, total, failures: [...failures] });

    const concurrency = 4;
    let cursor = 0;

    const worker = async () => {
      while (cursor < parsed.rows.length) {
        const row = parsed.rows[cursor];
        cursor += 1;
        if (!row) continue;

        try {
          const res = await fetch(
            `/api/cadastre/parcel?ref=${encodeURIComponent(row.cadastralRef)}`,
          );
          const data = (await res.json()) as CadastreParcelResponse & { error?: string };
          if (!res.ok) throw new Error(data.error ?? 'Error Catastro');

          const now = new Date().toISOString();
          imported.push({
            id: crypto.randomUUID(),
            cadastralRef: data.cadastralRef,
            name: row.name,
            cropType: row.cropType,
            areaSqm: data.areaSqm,
            municipality: data.municipality,
            province: data.province,
            geometry: data.geometry,
            notes: row.notes,
            photos: [],
            createdAt: now,
            updatedAt: now,
          });
        } catch (err) {
          failures.push(
            `${row.name} (${row.cadastralRef}): ${err instanceof Error ? err.message : 'fallo'}`,
          );
        } finally {
          completed += 1;
          setImportProgress({ done: completed, total, failures: [...failures] });
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));

    if (imported.length > 0) {
      await onBulkImport(imported);
      setSuccessMsg(`Se importaron ${imported.length} de ${total} fincas correctamente.`);
    }
    event.target.value = '';
  };

  const handleExportEncrypted = async () => {
    setError(null);
    setSuccessMsg(null);
    try {
      const content = await encryptLandmapBackup(
        {
          schemaVersion: 2,
          exportedAt: new Date().toISOString(),
          parcels,
          preferences,
        },
        backupPassword,
      );
      const blob = new Blob([content], { type: 'application/json' });
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `mis-fincas-familiar-${dateStr}.landmap`);
      setSuccessMsg(
        'Copia familiar cifrada (.landmap) descargada. Puedes compartirla por WhatsApp o AirDrop.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cifrando la copia.');
    }
  };

  const handleImportEncrypted = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setSuccessMsg(null);
    try {
      const text = await file.text();
      const payload = await decryptLandmapBackup(text, restorePassword);
      await onBulkImport(payload.parcels);
      if (payload.preferences && onRestorePreferences) {
        await onRestorePreferences(payload.preferences);
      }
      setSuccessMsg(`Copia familiar restaurada: ${payload.parcels.length} fincas cargadas.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error descifrando la copia.');
    } finally {
      event.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="glass-panel callout-enter flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px]">
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
          <h2 className="text-lg font-extrabold text-slate-950">
            {activeTab === 'backup' ? 'Copia familiar y exportación' : 'Añadir fincas'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="pressable flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 hover:bg-slate-200"
            aria-label="Cerrar ventana"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-200/80 px-4 py-2.5">
          <SegmentedTabs
            options={MODAL_TABS}
            value={activeTab}
            onChange={(tab) => {
              setActiveTab(tab);
              setError(null);
              setSuccessMsg(null);
            }}
            ariaLabel="Modo de añadir o exportar fincas"
            size="sm"
          />
        </div>

        <div className="overflow-y-auto p-5">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-semibold text-rose-900">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {activeTab === 'manual' && (
            <div className="space-y-4">
              {!cadastreResult && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartMapPick();
                  }}
                  className="pressable flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-emerald-600 bg-emerald-50 px-4 text-base font-extrabold text-emerald-950 hover:bg-emerald-100"
                >
                  <MousePointerClick className="h-5 w-5 text-emerald-700" />
                  <span>Lo más fácil: Tocar mi parcela en el mapa</span>
                </button>
              )}

              <div>
                <label
                  htmlFor="manual-ref-input"
                  className="block text-sm font-bold text-slate-900"
                >
                  O escribe una Referencia Catastral (14 o 20 caracteres)
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="manual-ref-input"
                    type="text"
                    value={refInput}
                    onChange={(e) => setRefInput(e.target.value.toUpperCase())}
                    placeholder="Ej. 15001A00100001"
                    className="min-h-12 flex-1 rounded-2xl border border-slate-300 bg-white px-3.5 font-mono text-base font-bold text-slate-950 focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void lookupReference(refInput)}
                    className="pressable flex min-h-12 items-center gap-1.5 rounded-2xl bg-slate-900 px-4 text-sm font-extrabold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    <span>Buscar</span>
                  </button>
                </div>
              </div>

              {cadastreResult && (
                <div className="space-y-3.5 rounded-3xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold uppercase text-emerald-800">
                        Parcela encontrada en Catastro
                      </p>
                      <p className="truncate font-mono text-sm font-extrabold text-slate-950">
                        {cadastreResult.cadastralRef}
                      </p>
                      <p className="text-xs font-semibold text-slate-600">
                        {cadastreResult.municipality}
                        {cadastreResult.province ? ` (${cadastreResult.province})` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 rounded-2xl bg-white px-3 py-2 text-right shadow-2xs">
                      <p className="tabular-nums text-base font-extrabold text-emerald-950">
                        {formatArea(
                          cadastreResult.areaSqm,
                          preferences.unit,
                          preferences.ferradoSqm,
                        )}
                      </p>
                      <p className="tabular-nums text-[11px] font-semibold text-slate-500">
                        {formatSecondaryAreas(
                          cadastreResult.areaSqm,
                          preferences.unit,
                          preferences.ferradoSqm,
                        )}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="new-parcel-name"
                      className="block text-sm font-bold text-slate-900"
                    >
                      ¿Cómo llamáis a esta finca?
                    </label>
                    <input
                      id="new-parcel-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ej. Leira do Río, Monte Camiño…"
                      className="mt-1 min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-950 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <p className="text-sm font-bold text-slate-900">¿Qué hay plantado?</p>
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
                    <label
                      htmlFor="new-parcel-notes"
                      className="block text-sm font-bold text-slate-900"
                    >
                      Notas opcionales
                    </label>
                    <input
                      id="new-parcel-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Acceso, lindes, año de plantación…"
                      className="mt-1 min-h-11 w-full rounded-2xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleSaveSingle()}
                    className="pressable flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 text-base font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
                    <span>Guardar finca en mi dispositivo</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'ai_scan' && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-white/90 p-4">
                <div className="flex items-center gap-2 text-emerald-800">
                  <Sparkles className="h-5 w-5" />
                  <p className="text-sm font-extrabold">
                    Escanear recibo IBI, Nota Simple o escritura
                  </p>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Haz una foto o sube un PDF/TXT. Extraemos las referencias catastrales de 14 o 20
                  caracteres sin guardar nunca el documento en servidores.
                </p>

                <label className="pressable mt-3 flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 text-sm font-extrabold text-white hover:bg-emerald-800">
                  {loading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Camera className="h-5 w-5" />
                  )}
                  <span>{loading ? 'Analizando documento…' : 'Hacer foto o subir archivo'}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf,text/plain"
                    capture="environment"
                    onChange={handleScanReceipt}
                    className="hidden"
                    disabled={loading}
                  />
                </label>
              </div>

              {extractedRefs.length > 0 && (
                <div className="space-y-3 rounded-3xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <p className="text-sm font-extrabold text-emerald-950">
                    Detectadas {extractedRefs.length} referencias{' '}
                    {aiModeUsed ? `(${aiModeUsed})` : ''}:
                  </p>
                  <ul className="space-y-1.5">
                    {extractedRefs.map((ref) => (
                      <li
                        key={ref}
                        className="rounded-xl bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 shadow-2xs"
                      >
                        {ref}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleImportExtractedRefs()}
                    className="pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 text-sm font-extrabold text-white hover:bg-emerald-800"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    <span>Cargar todas desde el Catastro</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'excel' && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-white/90 p-4">
                <div className="flex items-center gap-2 text-slate-900">
                  <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
                  <p className="text-sm font-extrabold">
                    Importar Excel (.xlsx / .csv)
                  </p>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Compatible con columnas <code>referencia</code>, <code>nombre</code>,{' '}
                  <code>tipo</code> y <code>notas</code>. Descargamos las geometrías del Catastro
                  en paralelo directamente a tu dispositivo.
                </p>

                <label className="pressable mt-3 flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 text-sm font-extrabold text-white hover:bg-slate-800">
                  <Upload className="h-5 w-5" />
                  <span>Seleccionar archivo .xlsx o .csv</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleExcelFile}
                    className="hidden"
                  />
                </label>
              </div>

              {importProgress && (
                <div className="space-y-2 rounded-3xl border border-slate-200 bg-white/90 p-4">
                  <div className="flex justify-between text-sm font-bold text-slate-800">
                    <span>Progreso de importación</span>
                    <span className="tabular-nums">
                      {importProgress.done} / {importProgress.total}
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{
                        width: `${Math.round((importProgress.done / Math.max(1, importProgress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                  {importProgress.failures.length > 0 && (
                    <div className="mt-2 max-h-32 overflow-y-auto rounded-2xl bg-amber-50 p-3 text-xs text-amber-950">
                      <p className="font-bold">Incidencias ({importProgress.failures.length}):</p>
                      <ul className="mt-1 list-disc pl-4">
                        {importProgress.failures.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'backup' && (
            <div className="space-y-4">
              <div className="space-y-3 rounded-3xl border border-emerald-200 bg-emerald-50/50 p-4">
                <div className="flex items-center gap-2 text-emerald-950">
                  <KeyRound className="h-5 w-5 text-emerald-700" />
                  <p className="text-sm font-extrabold">
                    Copia familiar cifrada (.landmap — AES-256-GCM)
                  </p>
                </div>
                <p className="text-xs text-slate-600">
                  Cifra todas tus fincas y fotos en tu propio navegador antes de compartir el
                  archivo por AirDrop o WhatsApp.
                </p>

                <div className="flex gap-2">
                  <input
                    type="password"
                    value={backupPassword}
                    onChange={(e) => setBackupPassword(e.target.value)}
                    placeholder="Contraseña familiar (mín. 4 chars)"
                    className="min-h-11 flex-1 rounded-2xl border border-slate-300 bg-white px-3 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void handleExportEncrypted()}
                    className="pressable flex min-h-11 items-center gap-1.5 rounded-2xl bg-emerald-700 px-4 text-sm font-extrabold text-white hover:bg-emerald-800"
                  >
                    <Download className="h-4 w-4" />
                    <span>Exportar</span>
                  </button>
                </div>

                <div className="flex gap-2 border-t border-emerald-200/70 pt-3">
                  <input
                    type="password"
                    value={restorePassword}
                    onChange={(e) => setRestorePassword(e.target.value)}
                    placeholder="Contraseña para abrir copia"
                    className="min-h-11 flex-1 rounded-2xl border border-slate-300 bg-white px-3 text-sm"
                  />
                  <label className="pressable flex min-h-11 cursor-pointer items-center gap-1.5 rounded-2xl bg-slate-900 px-4 text-sm font-extrabold text-white hover:bg-slate-800">
                    <Upload className="h-4 w-4" />
                    <span>Restaurar</span>
                    {/* Sin atributo accept para que Archivos de iOS/iPadOS permita seleccionar .landmap */}
                    <input
                      type="file"
                      onChange={handleImportEncrypted}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const blob = exportParcelsToExcelBlob(parcels, preferences.ferradoSqm);
                    downloadBlob(blob, 'mis-fincas.xlsx');
                  }}
                  className="pressable flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white text-sm font-extrabold text-slate-800 hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                  <span>Exportar Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const geojson = exportParcelsToGeoJsonString(parcels);
                    downloadBlob(
                      new Blob([geojson], { type: 'application/geo+json' }),
                      'mis-fincas.geojson',
                    );
                  }}
                  className="pressable flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white text-sm font-extrabold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 text-emerald-700" />
                  <span>Exportar GeoJSON</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
