import type { AreaUnit } from './parcel.types';

export const SQM_PER_HECTARE = 10_000;
export const DEFAULT_FERRADO_SQM = 500;
export const MIN_FERRADO_SQM = 100;
export const MAX_FERRADO_SQM = 2_000;

export function sanitizeFerradoSqm(ferradoSqm: number): number {
  if (!Number.isFinite(ferradoSqm) || ferradoSqm <= 0) {
    return DEFAULT_FERRADO_SQM;
  }
  return Math.min(MAX_FERRADO_SQM, Math.max(MIN_FERRADO_SQM, ferradoSqm));
}

export function sqmToHectares(sqm: number): number {
  if (!Number.isFinite(sqm) || sqm < 0) return 0;
  return sqm / SQM_PER_HECTARE;
}

export function hectaresToSqm(hectares: number): number {
  if (!Number.isFinite(hectares) || hectares < 0) return 0;
  return hectares * SQM_PER_HECTARE;
}

export function sqmToFerrados(sqm: number, ferradoSqm = DEFAULT_FERRADO_SQM): number {
  if (!Number.isFinite(sqm) || sqm < 0) return 0;
  const validFerrado = sanitizeFerradoSqm(ferradoSqm);
  return sqm / validFerrado;
}

export function ferradosToSqm(ferrados: number, ferradoSqm = DEFAULT_FERRADO_SQM): number {
  if (!Number.isFinite(ferrados) || ferrados < 0) return 0;
  const validFerrado = sanitizeFerradoSqm(ferradoSqm);
  return ferrados * validFerrado;
}

export function convertAreaFromSqm(
  sqm: number,
  unit: AreaUnit,
  ferradoSqm = DEFAULT_FERRADO_SQM,
): number {
  switch (unit) {
    case 'ha':
      return sqmToHectares(sqm);
    case 'ferrados':
      return sqmToFerrados(sqm, ferradoSqm);
    case 'sqm':
      return Number.isFinite(sqm) && sqm >= 0 ? sqm : 0;
  }
}

export function getUnitShortSuffix(unit: AreaUnit): string {
  switch (unit) {
    case 'ha':
      return 'ha';
    case 'ferrados':
      return 'ferr.';
    case 'sqm':
      return 'm²';
  }
}

export function getUnitFullName(unit: AreaUnit): string {
  switch (unit) {
    case 'ha':
      return 'Hectáreas';
    case 'ferrados':
      return 'Ferrados';
    case 'sqm':
      return 'Metros²';
  }
}

/**
 * Precisión adaptativa: evita mostrar "0,00 ha" en huertas pequeñas y reduce ruido decimal en totales grandes.
 */
export function formatArea(
  sqm: number,
  unit: AreaUnit,
  ferradoSqm = DEFAULT_FERRADO_SQM,
): string {
  const value = convertAreaFromSqm(sqm, unit, ferradoSqm);

  switch (unit) {
    case 'ha': {
      const decimals = value > 0 && value < 1 ? 3 : 2;
      return `${value.toLocaleString('es-ES', {
        minimumFractionDigits: 2,
        maximumFractionDigits: decimals,
      })} ha`;
    }
    case 'ferrados': {
      const decimals = value >= 100 ? 1 : 2;
      return `${value.toLocaleString('es-ES', {
        minimumFractionDigits: 1,
        maximumFractionDigits: decimals,
      })} ferr.`;
    }
    case 'sqm':
      return `${Math.round(value).toLocaleString('es-ES')} m²`;
  }
}

export function formatSecondaryAreas(
  sqm: number,
  activeUnit: AreaUnit,
  ferradoSqm = DEFAULT_FERRADO_SQM,
): string {
  const otherUnits: AreaUnit[] = (['ferrados', 'ha', 'sqm'] as const).filter(
    (u) => u !== activeUnit,
  );
  return otherUnits.map((u) => formatArea(sqm, u, ferradoSqm)).join(' · ');
}

export function getAllFormattedAreas(
  sqm: number,
  ferradoSqm = DEFAULT_FERRADO_SQM,
): { readonly ha: string; readonly ferrados: string; readonly sqm: string } {
  return {
    ha: formatArea(sqm, 'ha', ferradoSqm),
    ferrados: formatArea(sqm, 'ferrados', ferradoSqm),
    sqm: formatArea(sqm, 'sqm', ferradoSqm),
  };
}
