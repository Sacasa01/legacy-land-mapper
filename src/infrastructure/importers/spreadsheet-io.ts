import * as XLSX from 'xlsx';
import {
  CROP_CATALOG,
  inferCropTypeFromLegacyLabel,
  type LandCropType,
  type Parcel,
} from '@/domain/parcel.types';
import { validateCadastralRef } from '@/domain/cadastre-validator';
import { sqmToFerrados, sqmToHectares } from '@/domain/area-converter';

export interface SpreadsheetImportRow {
  readonly cadastralRef: string;
  readonly name: string;
  readonly cropType: LandCropType;
  readonly notes: string;
}

export interface SpreadsheetParseResult {
  readonly rows: SpreadsheetImportRow[];
  readonly skippedRows: { readonly rowNumber: number; readonly reason: string }[];
}

function pickCell(
  record: Record<string, unknown>,
  candidateKeys: readonly string[],
): string {
  for (const key of candidateKeys) {
    const val = record[key];
    if (val !== undefined && val !== null && String(val).trim().length > 0) {
      return String(val).trim();
    }
  }
  return '';
}

export function parseSpreadsheetBuffer(buffer: ArrayBuffer): SpreadsheetParseResult {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { rows: [], skippedRows: [{ rowNumber: 1, reason: 'El archivo no tiene hojas.' }] };
  }

  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) {
    return { rows: [], skippedRows: [] };
  }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const rows: SpreadsheetImportRow[] = [];
  const skippedRows: { rowNumber: number; reason: string }[] = [];

  rawRows.forEach((rawRow, index) => {
    const normalizedRow: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawRow)) {
      normalizedRow[key.trim().toLowerCase()] = value;
    }

    const rawRef = pickCell(normalizedRow, [
      'referencia',
      'referencia catastral',
      'ref',
      'refcat',
      'cadastralref',
      'cadastral_ref',
    ]);

    const validation = validateCadastralRef(rawRef);
    if (!validation.isValid) {
      skippedRows.push({
        rowNumber: index + 2,
        reason: rawRef
          ? `Referencia inválida "${rawRef}": ${validation.error}`
          : 'Fila sin referencia catastral.',
      });
      return;
    }

    const rawName = pickCell(normalizedRow, ['nombre', 'name', 'finca', 'parcela']);
    const rawCrop = pickCell(normalizedRow, ['tipo', 'cultivo', 'croptype', 'crop_type', 'uso']);
    const rawNotes = pickCell(normalizedRow, ['notas', 'notes', 'observaciones', 'lindes']);

    rows.push({
      cadastralRef: validation.normalized,
      name: rawName || `Parcela ${validation.parcelRef14.slice(-5)}`,
      cropType: inferCropTypeFromLegacyLabel(rawCrop),
      notes: rawNotes,
    });
  });

  return { rows, skippedRows };
}

export function exportParcelsToExcelBlob(parcels: Parcel[], ferradoSqm: number): Blob {
  const sheetRows = parcels.map((parcel) => ({
    Referencia: parcel.cadastralRef,
    Nombre: parcel.name,
    Tipo: CROP_CATALOG[parcel.cropType].label,
    Municipio: parcel.municipality,
    Provincia: parcel.province,
    'Superficie (m2)': Math.round(parcel.areaSqm),
    'Superficie (ha)': Number(sqmToHectares(parcel.areaSqm).toFixed(4)),
    [`Superficie (ferrados ${ferradoSqm}m2)`]: Number(
      sqmToFerrados(parcel.areaSqm, ferradoSqm).toFixed(2),
    ),
    Notas: parcel.notes,
  }));

  const worksheet = XLSX.utils.json_to_sheet(sheetRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Fincas');
  const outBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([outBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function exportParcelsToGeoJsonString(parcels: Parcel[]): string {
  const featureCollection = {
    type: 'FeatureCollection',
    features: parcels.map((parcel) => ({
      type: 'Feature',
      properties: {
        id: parcel.id,
        cadastralRef: parcel.cadastralRef,
        name: parcel.name,
        cropType: parcel.cropType,
        cropLabel: CROP_CATALOG[parcel.cropType].label,
        areaSqm: parcel.areaSqm,
        municipality: parcel.municipality,
        province: parcel.province,
        notes: parcel.notes,
      },
      geometry: parcel.geometry,
    })),
  };

  return JSON.stringify(featureCollection, null, 2);
}
