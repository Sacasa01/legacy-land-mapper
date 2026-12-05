import { XMLParser } from 'fast-xml-parser';
import { validateCadastralRef } from '@/domain/cadastre-validator';
import type {
  CadastreParcelResponse,
  GeoJsonParcelGeometry,
} from '@/domain/parcel.types';

const INSPIRE_WFS_URL = 'https://ovc.catastro.meh.es/INSPIRE/wfsCP.aspx';
const OVC_RCCOOR_JSON_URL =
  'https://ovc.catastro.meh.es/OVCServWeb/OVCWcfCallejero/COVCCoordenadas.svc/json/Consulta_RCCOOR';
const OVC_RCCOOR_XML_URL =
  'https://ovc.catastro.meh.es/ovcservweb/OVCSWLocalizacionRC/OVCCoordenadas.asmx/Consulta_RCCOOR';
const OVC_DNPRC_JSON_URL =
  'https://ovc.catastro.meh.es/OVCServWeb/OVCWcfCallejero/COVCCallejero.svc/json/Consulta_DNPRC';

const DEFAULT_TIMEOUT_MS = 12_000;
const MAX_RETRIES = 2;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
  parseTagValue: false,
  trimValues: true,
});

export class CadastreError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'CadastreError';
    this.statusCode = statusCode;
  }
}

async function fetchWithRetry(
  url: string,
  retries = MAX_RETRIES,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/xml, application/json, text/xml, */*',
          'User-Agent': 'LegacyLandMapper/2.0 (+https://github.com/Sacasa01/legacy-land-mapper)',
        },
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);

      if (response.ok) {
        return response;
      }

      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        throw new CadastreError(
          `El Catastro devolvió un error HTTP ${response.status}.`,
          response.status,
        );
      }

      lastError = new CadastreError(`HTTP ${response.status} del servicio del Catastro.`, 502);
    } catch (error) {
      clearTimeout(timer);
      if (error instanceof CadastreError && error.statusCode < 500) {
        throw error;
      }
      lastError = error;
    }

    if (attempt < retries) {
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }

  throw new CadastreError(
    lastError instanceof Error
      ? `No se pudo conectar con el Catastro: ${lastError.message}`
      : 'No se pudo conectar con el Catastro tras varios reintentos.',
    504,
  );
}

/**
 * El GML 3.2 EPSG:4326 del Catastro devuelve pares "lat lon".
 * GeoJSON exige orden [lon, lat], por lo que invertimos los ejes aquí.
 */
export function parsePosListToRing(posListText: string): [number, number][] {
  const rawTokens = posListText.trim().split(/\s+/);
  const ring: [number, number][] = [];

  for (let i = 0; i + 1 < rawTokens.length; i += 2) {
    const lat = Number(rawTokens[i]);
    const lon = Number(rawTokens[i + 1]);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      ring.push([lon, lat]);
    }
  }

  if (ring.length >= 3) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
      ring.push([first[0], first[1]]);
    }
  }

  return ring;
}

function collectValuesByKey(node: unknown, targetKey: string, out: unknown[] = []): unknown[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectValuesByKey(item, targetKey, out);
    }
    return out;
  }

  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === targetKey) {
      out.push(value);
    } else if (value && typeof value === 'object') {
      collectValuesByKey(value, targetKey, out);
    }
  }
  return out;
}

function extractTextValue(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object' && '#text' in (value as Record<string, unknown>)) {
    return extractTextValue((value as Record<string, unknown>)['#text']);
  }
  return '';
}

function extractPolygonRings(polygonNode: Record<string, unknown>): [number, number][][] {
  const rings: [number, number][][] = [];

  const exteriorPosLists = collectValuesByKey(polygonNode.exterior, 'posList');
  for (const pos of exteriorPosLists) {
    const ring = parsePosListToRing(extractTextValue(pos));
    if (ring.length >= 4) {
      rings.push(ring);
    }
  }

  const interiorPosLists = collectValuesByKey(polygonNode.interior, 'posList');
  for (const pos of interiorPosLists) {
    const ring = parsePosListToRing(extractTextValue(pos));
    if (ring.length >= 4) {
      rings.push(ring);
    }
  }

  return rings;
}

export function computeGeometryCentroid(
  geometry: GeoJsonParcelGeometry,
): readonly [number, number] {
  const ring =
    geometry.type === 'Polygon'
      ? geometry.coordinates[0]
      : geometry.coordinates[0]?.[0];

  if (!ring || ring.length === 0) {
    return [-7.86, 42.88];
  }

  let sumLon = 0;
  let sumLat = 0;
  for (const point of ring) {
    sumLon += point[0];
    sumLat += point[1];
  }

  return [sumLon / ring.length, sumLat / ring.length];
}

export function parseInspireParcelXml(
  xmlText: string,
  originalRef: string,
): CadastreParcelResponse {
  const parsed = xmlParser.parse(xmlText) as Record<string, unknown>;

  const polygonNodesRaw = collectValuesByKey(parsed, 'Polygon');
  const polygonList: Record<string, unknown>[] = [];
  for (const entry of polygonNodesRaw) {
    if (Array.isArray(entry)) {
      for (const item of entry) {
        if (item && typeof item === 'object') {
          polygonList.push(item as Record<string, unknown>);
        }
      }
    } else if (entry && typeof entry === 'object') {
      polygonList.push(entry as Record<string, unknown>);
    }
  }

  const polygons: [number, number][][][] = [];
  for (const polyNode of polygonList) {
    const rings = extractPolygonRings(polyNode);
    if (rings.length > 0) {
      polygons.push(rings);
    }
  }

  if (polygons.length === 0) {
    const fallbackPosLists = collectValuesByKey(parsed, 'posList');
    for (const pos of fallbackPosLists) {
      const ring = parsePosListToRing(extractTextValue(pos));
      if (ring.length >= 4) {
        polygons.push([ring]);
      }
    }
  }

  if (polygons.length === 0) {
    throw new CadastreError(
      `No se encontró geometría en el Catastro para la referencia ${originalRef}.`,
      404,
    );
  }

  const geometry: GeoJsonParcelGeometry =
    polygons.length === 1 && polygons[0]
      ? { type: 'Polygon', coordinates: polygons[0] }
      : { type: 'MultiPolygon', coordinates: polygons };

  const areaValues = collectValuesByKey(parsed, 'areaValue');
  const parsedArea = areaValues.length > 0 ? Number(extractTextValue(areaValues[0])) : 0;
  const areaSqm = Number.isFinite(parsedArea) && parsedArea > 0 ? parsedArea : 0;

  const textNodes = collectValuesByKey(parsed, 'text');
  const municipality =
    textNodes.length > 0 && extractTextValue(textNodes[0])
      ? extractTextValue(textNodes[0])
      : 'Desconocido';

  const validation = validateCadastralRef(originalRef);

  return {
    cadastralRef: validation.isValid ? validation.normalized : originalRef.trim().toUpperCase(),
    parcelRef14: validation.isValid ? validation.parcelRef14 : originalRef.trim().slice(0, 14).toUpperCase(),
    areaSqm,
    municipality,
    province: '',
    geometry,
    centroid: computeGeometryCentroid(geometry),
  };
}

interface OvcMetadata {
  readonly municipality: string;
  readonly province: string;
}

async function fetchOvcParcelMetadata(parcelRef14: string): Promise<OvcMetadata | null> {
  try {
    const url = `${OVC_DNPRC_JSON_URL}?RefCat=${encodeURIComponent(parcelRef14)}`;
    const response = await fetchWithRetry(url, 0, 5_000);
    const data = (await response.json()) as Record<string, unknown>;
    const root = data.consulta_dnprcResult as Record<string, unknown> | undefined;
    const bico = root?.bico as Record<string, unknown> | undefined;
    const bi = bico?.bi as Record<string, unknown> | undefined;
    const dt = bi?.dt as Record<string, unknown> | undefined;

    const municipality = typeof dt?.nm === 'string' ? dt.nm.trim() : '';
    const province = typeof dt?.np === 'string' ? dt.np.trim() : '';

    if (municipality || province) {
      return { municipality, province };
    }

    const lrcdnp = root?.lrcdnp as Record<string, unknown> | undefined;
    const rcdnp = lrcdnp?.rcdnp as Record<string, unknown>[] | Record<string, unknown> | undefined;
    const firstItem = Array.isArray(rcdnp) ? rcdnp[0] : rcdnp;
    const listDt = firstItem?.dt as Record<string, unknown> | undefined;
    const listMuni = typeof listDt?.nm === 'string' ? listDt.nm.trim() : '';
    const listProv = typeof listDt?.np === 'string' ? listDt.np.trim() : '';

    if (listMuni || listProv) {
      return { municipality: listMuni, province: listProv };
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchCadastreParcelByRef(
  rawRef: string,
): Promise<CadastreParcelResponse> {
  const validation = validateCadastralRef(rawRef);
  if (!validation.isValid) {
    throw new CadastreError(validation.error ?? 'Referencia catastral no válida.', 400);
  }

  const params = new URLSearchParams({
    service: 'WFS',
    version: '2',
    request: 'GetFeature',
    STOREDQUERIE_ID: 'GetParcel',
    refcat: validation.parcelRef14,
    srsname: 'EPSG::4326',
  });

  const [wfsResponse, ovcMeta] = await Promise.all([
    fetchWithRetry(`${INSPIRE_WFS_URL}?${params.toString()}`),
    fetchOvcParcelMetadata(validation.parcelRef14),
  ]);

  const xmlText = await wfsResponse.text();
  const parcel = parseInspireParcelXml(xmlText, validation.normalized);

  return {
    ...parcel,
    municipality:
      ovcMeta?.municipality || parcel.municipality || 'Desconocido',
    province: ovcMeta?.province || parcel.province,
  };
}

export interface ReverseCoordinateResult {
  readonly cadastralRef14: string;
  readonly address: string;
}

export async function lookupCadastralRefByCoords(
  lat: number,
  lon: number,
): Promise<ReverseCoordinateResult> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new CadastreError('Coordenadas no válidas.', 400);
  }

  // Intento 1: servicio JSON oficial OVC
  try {
    const jsonUrl = `${OVC_RCCOOR_JSON_URL}?SRS=EPSG:4326&CoorX=${encodeURIComponent(String(lon))}&CoorY=${encodeURIComponent(String(lat))}`;
    const response = await fetchWithRetry(jsonUrl, 1, 8_000);
    const payload = (await response.json()) as Record<string, unknown>;
    const root = payload.Consulta_RCCOORResult as Record<string, unknown> | undefined;
    const coordenadas = root?.coordenadas as Record<string, unknown> | undefined;
    const coordEntry = coordenadas?.coord as
      | Record<string, unknown>[]
      | Record<string, unknown>
      | undefined;
    const first = Array.isArray(coordEntry) ? coordEntry[0] : coordEntry;
    const pc = first?.pc as Record<string, unknown> | undefined;
    const pc1 = typeof pc?.pc1 === 'string' ? pc.pc1.trim() : '';
    const pc2 = typeof pc?.pc2 === 'string' ? pc.pc2.trim() : '';
    const address = typeof first?.ldt === 'string' ? first.ldt.trim() : '';

    if (pc1 && pc2) {
      return { cadastralRef14: `${pc1}${pc2}`.toUpperCase(), address };
    }
  } catch {
    // Continuar con fallback XML si el endpoint JSON falla
  }

  // Intento 2: servicio XML clásico OVC sobre HTTPS
  const xmlParams = new URLSearchParams({
    SRS: 'EPSG:4326',
    Coordenada_X: String(lon),
    Coordenada_Y: String(lat),
  });
  const xmlResponse = await fetchWithRetry(`${OVC_RCCOOR_XML_URL}?${xmlParams.toString()}`, 1, 8_000);
  const xmlText = await xmlResponse.text();
  const parsed = xmlParser.parse(xmlText) as Record<string, unknown>;

  const pc1List = collectValuesByKey(parsed, 'pc1');
  const pc2List = collectValuesByKey(parsed, 'pc2');
  const ldtList = collectValuesByKey(parsed, 'ldt');

  const pc1 = pc1List.length > 0 ? extractTextValue(pc1List[0]) : '';
  const pc2 = pc2List.length > 0 ? extractTextValue(pc2List[0]) : '';
  const address = ldtList.length > 0 ? extractTextValue(ldtList[0]) : '';

  if (!pc1 || !pc2) {
    throw new CadastreError(
      'No se encontró ninguna parcela catastral en ese punto. Prueba tocando en el centro de la finca.',
      404,
    );
  }

  return {
    cadastralRef14: `${pc1}${pc2}`.toUpperCase(),
    address,
  };
}
