import type { GeoJsonParcelGeometry } from './parcel.types';

export interface BoundingBox {
  readonly minLon: number;
  readonly minLat: number;
  readonly maxLon: number;
  readonly maxLat: number;
}

export interface ParcelVisualAnchor {
  readonly point: readonly [number, number];
  readonly inscribedRadiusMeters: number;
  readonly minLabelZoom: number;
}

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getAllPolygons(
  geometry: GeoJsonParcelGeometry,
): readonly (readonly (readonly [number, number][])[])[] {
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
}

export function getParcelBoundingBox(geometry: GeoJsonParcelGeometry): BoundingBox | null {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;

  for (const polygon of getAllPolygons(geometry)) {
    for (const ring of polygon) {
      for (const [lon, lat] of ring) {
        if (lon < minLon) minLon = lon;
        if (lat < minLat) minLat = lat;
        if (lon > maxLon) maxLon = lon;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }

  if (!Number.isFinite(minLon)) return null;
  return { minLon, minLat, maxLon, maxLat };
}

function isPointInRing(lon: number, lat: number, ring: readonly [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const ptI = ring[i];
    const ptJ = ring[j];
    if (!ptI || !ptJ) continue;
    const xi = ptI[0];
    const yi = ptI[1];
    const xj = ptJ[0];
    const yj = ptJ[1];

    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isPointInPolygonRings(
  lon: number,
  lat: number,
  rings: readonly (readonly [number, number][])[],
): boolean {
  const exterior = rings[0];
  if (!exterior || !isPointInRing(lon, lat, exterior)) return false;

  // Excluir huecos interiores si existen
  for (let i = 1; i < rings.length; i += 1) {
    const hole = rings[i];
    if (hole && isPointInRing(lon, lat, hole)) return false;
  }
  return true;
}

export function isPointInParcel(
  lon: number,
  lat: number,
  geometry: GeoJsonParcelGeometry,
): boolean {
  for (const polygon of getAllPolygons(geometry)) {
    if (isPointInPolygonRings(lon, lat, polygon)) return true;
  }
  return false;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  let x = ax;
  let y = ay;
  let dx = bx - x;
  let dy = by - y;

  if (dx !== 0 || dy !== 0) {
    const t = ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = bx;
      y = by;
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }

  dx = px - x;
  dy = py - y;
  return dx * dx + dy * dy;
}

function signedDistanceToPolygon(
  lon: number,
  lat: number,
  rings: readonly (readonly [number, number][])[],
  cosLat: number,
): number {
  let minDistSq = Infinity;
  const px = lon * cosLat;

  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const a = ring[j];
      const b = ring[i];
      if (!a || !b) continue;
      const distSq = pointToSegmentDistSq(px, lat, a[0] * cosLat, a[1], b[0] * cosLat, b[1]);
      if (distSq < minDistSq) minDistSq = distSq;
    }
  }

  const inside = isPointInPolygonRings(lon, lat, rings);
  return (inside ? 1 : -1) * Math.sqrt(minDistSq);
}

function getLargestPolygonRings(
  geometry: GeoJsonParcelGeometry,
): readonly (readonly [number, number][])[] {
  const polygons = getAllPolygons(geometry);
  if (polygons.length <= 1) {
    return polygons[0] ?? [];
  }

  let best = polygons[0] ?? [];
  let bestScore = -1;
  for (const poly of polygons) {
    const ext = poly[0];
    if (!ext || ext.length < 3) continue;
    let area = 0;
    for (let i = 0, j = ext.length - 1; i < ext.length; j = i, i += 1) {
      const p1 = ext[j];
      const p2 = ext[i];
      if (p1 && p2) {
        area += p1[0] * p2[1] - p2[0] * p1[1];
      }
    }
    const absArea = Math.abs(area);
    if (absArea > bestScore) {
      bestScore = absArea;
      best = poly;
    }
  }
  return best;
}

/**
 * Encuentra el punto interior más profundo (Pole of Inaccessibility) mediante subdivisión por celdas.
 * Garantiza que las etiquetas de parcelas en "L" o cintas estrechas gallegas caigan siempre dentro.
 */
export function findParcelVisualAnchor(
  geometry: GeoJsonParcelGeometry,
  areaSqm = 0,
): ParcelVisualAnchor {
  const rings = getLargestPolygonRings(geometry);
  const exterior = rings[0];

  if (!exterior || exterior.length === 0) {
    return { point: [-7.8662, 42.8805], inscribedRadiusMeters: 0, minLabelZoom: 17.8 };
  }

  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of exterior) {
    if (lon < minLon) minLon = lon;
    if (lat < minLat) minLat = lat;
    if (lon > maxLon) maxLon = lon;
    if (lat > maxLat) maxLat = lat;
  }

  const width = maxLon - minLon;
  const height = maxLat - minLat;
  const midLat = (minLat + maxLat) / 2;
  const cosLat = Math.max(0.1, Math.cos(toRadians(midLat)));

  if (width === 0 || height === 0) {
    return {
      point: [(minLon + maxLon) / 2, midLat],
      inscribedRadiusMeters: 0,
      minLabelZoom: 17.8,
    };
  }

  interface Cell {
    x: number;
    y: number;
    h: number;
    d: number;
    max: number;
  }

  const makeCell = (x: number, y: number, h: number): Cell => {
    const d = signedDistanceToPolygon(x, y, rings, cosLat);
    return { x, y, h, d, max: d + h * Math.SQRT2 };
  };

  const cellSize = Math.min(width, height);
  const hInit = cellSize / 2;
  const queue: Cell[] = [];

  // Rejilla inicial acotada a un máximo razonable para mantener <1ms por parcela
  const stepX = Math.max(hInit * 2, width / 6);
  const stepY = Math.max(hInit * 2, height / 6);
  for (let x = minLon; x < maxLon; x += stepX) {
    for (let y = minLat; y < maxLat; y += stepY) {
      queue.push(makeCell(x + stepX / 2, y + stepY / 2, Math.max(stepX, stepY) / 2));
    }
  }

  let bestCell = makeCell((minLon + maxLon) / 2, midLat, 0);
  const precision = Math.max(width, height) / 48;
  let iterations = 0;

  while (queue.length > 0 && iterations < 120) {
    iterations += 1;
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i += 1) {
      const candidate = queue[i];
      const currentBest = queue[bestIdx];
      if (candidate && currentBest && candidate.max > currentBest.max) {
        bestIdx = i;
      }
    }
    const cell = queue.splice(bestIdx, 1)[0];
    if (!cell) break;

    if (cell.d > bestCell.d) {
      bestCell = cell;
    }

    if (cell.max - bestCell.d <= precision) continue;

    const h = cell.h / 2;
    queue.push(makeCell(cell.x - h, cell.y - h, h));
    queue.push(makeCell(cell.x + h, cell.y - h, h));
    queue.push(makeCell(cell.x - h, cell.y + h, h));
    queue.push(makeCell(cell.x + h, cell.y + h, h));
  }

  const inscribedRadiusMeters = Math.max(0, bestCell.d * 111_320);

  return {
    point: [bestCell.x, bestCell.y],
    inscribedRadiusMeters,
    minLabelZoom: computeMinLabelZoom(inscribedRadiusMeters, areaSqm),
  };
}

/**
 * Calcula a partir de qué nivel de zoom cabe razonablemente el nombre de una finca sin tapar a sus vecinas.
 */
export function computeMinLabelZoom(inscribedRadiusMeters: number, areaSqm: number): number {
  if (inscribedRadiusMeters >= 24 || areaSqm >= 8_000) return 15.2;
  if (inscribedRadiusMeters >= 14 || areaSqm >= 3_000) return 16.0;
  if (inscribedRadiusMeters >= 8 || areaSqm >= 1_000) return 16.8;
  return 17.7;
}

export function distanceMetersToParcel(
  userLon: number,
  userLat: number,
  geometry: GeoJsonParcelGeometry,
): number {
  if (isPointInParcel(userLon, userLat, geometry)) return 0;
  const anchor = findParcelVisualAnchor(geometry);
  return haversineDistanceMeters(userLon, userLat, anchor.point[0], anchor.point[1]);
}

/**
 * Convierte la geometría GeoJSON real de la finca en un path SVG normalizado para la ficha detalle.
 */
export function geometryToSvgPath(
  geometry: GeoJsonParcelGeometry,
  width = 96,
  height = 96,
  padding = 10,
): string {
  const bbox = getParcelBoundingBox(geometry);
  if (!bbox) return '';

  const midLat = (bbox.minLat + bbox.maxLat) / 2;
  const cosLat = Math.max(0.1, Math.cos(toRadians(midLat)));

  const spanX = (bbox.maxLon - bbox.minLon) * cosLat;
  const spanY = bbox.maxLat - bbox.minLat;
  if (spanX === 0 && spanY === 0) return '';

  const availW = Math.max(1, width - padding * 2);
  const availH = Math.max(1, height - padding * 2);
  const scale = Math.min(
    spanX > 0 ? availW / spanX : availH,
    spanY > 0 ? availH / spanY : availW,
  );

  const offsetX = padding + (availW - spanX * scale) / 2;
  const offsetY = padding + (availH - spanY * scale) / 2;

  const commands: string[] = [];

  for (const polygon of getAllPolygons(geometry)) {
    for (const ring of polygon) {
      ring.forEach(([lon, lat], index) => {
        const x = offsetX + (lon - bbox.minLon) * cosLat * scale;
        const y = offsetY + (bbox.maxLat - lat) * scale;
        commands.push(`${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
      });
      if (ring.length > 0) commands.push('Z');
    }
  }

  return commands.join(' ');
}
