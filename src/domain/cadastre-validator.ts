/**
 * Reglas de validación para Referencias Catastrales de España (rústica y urbana):
 * - Parcela catastral (INSPIRE WFS): 14 caracteres alfanuméricos.
 * - Bien inmueble completo (IBI / Escrituras): 20 caracteres alfanuméricos.
 */

const CADASTRAL_REF_STRICT_REGEX = /^[0-9A-Z]{14}([0-9A-Z]{6})?$/;
const CADASTRAL_REF_SCAN_REGEX = /\b[0-9]{5}[A-Z][0-9]{8}(?:[0-9]{4}[A-Z]{2})?\b|\b[0-9]{7}[A-Z]{2}[0-9]{4}[A-Z](?:[0-9]{4}[A-Z]{2})?\b/g;

export interface CadastralValidationResult {
  readonly isValid: boolean;
  readonly normalized: string;
  readonly parcelRef14: string;
  readonly kind: 'rural' | 'urban' | 'generic' | null;
  readonly error?: string;
}

export function normalizeCadastralRef(rawInput: string): string {
  return rawInput
    .toUpperCase()
    .replace(/[\s\-_./]+/g, '')
    .trim();
}

export function validateCadastralRef(rawInput: string): CadastralValidationResult {
  const normalized = normalizeCadastralRef(rawInput);

  if (!normalized) {
    return {
      isValid: false,
      normalized: '',
      parcelRef14: '',
      kind: null,
      error: 'La referencia catastral está vacía.',
    };
  }

  if (normalized.length !== 14 && normalized.length !== 20) {
    return {
      isValid: false,
      normalized,
      parcelRef14: normalized.slice(0, 14),
      kind: null,
      error: `Debe tener 14 o 20 caracteres (tiene ${normalized.length}).`,
    };
  }

  if (!CADASTRAL_REF_STRICT_REGEX.test(normalized)) {
    return {
      isValid: false,
      normalized,
      parcelRef14: normalized.slice(0, 14),
      kind: null,
      error: 'Solo puede contener letras (A-Z) y números (0-9).',
    };
  }

  const isRuralPattern = /^[0-9]{5}[A-Z][0-9]{8}/.test(normalized);
  const isUrbanPattern = /^[0-9]{7}[A-Z]{2}[0-9]{4}[A-Z]/.test(normalized);

  return {
    isValid: true,
    normalized,
    parcelRef14: normalized.slice(0, 14),
    kind: isRuralPattern ? 'rural' : isUrbanPattern ? 'urban' : 'generic',
  };
}

export function extractCadastralRefsFromText(rawText: string): string[] {
  const upper = rawText.toUpperCase();
  const matches = new Set<string>();

  for (const match of upper.matchAll(CADASTRAL_REF_SCAN_REGEX)) {
    const candidate = match[0];
    if (validateCadastralRef(candidate).isValid) {
      matches.add(candidate);
    }
  }

  // Fallback para referencias separadas por espacios o guiones en recibos OCR
  const compactTokens = upper.split(/[\n,;]+/);
  for (const line of compactTokens) {
    const stripped = line.replace(/[^0-9A-Z]/g, '');
    for (const match of stripped.matchAll(CADASTRAL_REF_SCAN_REGEX)) {
      const candidate = match[0];
      if (validateCadastralRef(candidate).isValid) {
        matches.add(candidate);
      }
    }
  }

  return Array.from(matches);
}

export function buildOfficialCatastroUrl(cadastralRef: string): string {
  const normalized = normalizeCadastralRef(cadastralRef);
  const ref14 = normalized.slice(0, 14);
  const del = ref14.slice(0, 2);
  const mun = ref14.slice(2, 5);
  return `https://www1.sedecatastro.gob.es/CYCBienInmueble/OVCConCiud.aspx?del=${encodeURIComponent(del)}&mun=${encodeURIComponent(mun)}&RefC=${encodeURIComponent(normalized)}`;
}
