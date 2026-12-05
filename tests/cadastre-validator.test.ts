import { describe, expect, it } from 'vitest';
import {
  buildOfficialCatastroUrl,
  extractCadastralRefsFromText,
  normalizeCadastralRef,
  validateCadastralRef,
} from '@/domain/cadastre-validator';
import { parseInspireParcelXml, parsePosListToRing } from '@/infrastructure/cadastre/inspire-wfs-client';
import {
  exportParcelsToExcelBlob,
  exportParcelsToGeoJsonString,
  parseSpreadsheetBuffer,
} from '@/infrastructure/importers/spreadsheet-io';
import type { Parcel } from '@/domain/parcel.types';

describe('cadastre-validator', () => {
  it('normalizes and validates rural (14 & 20 char) and urban cadastral references', () => {
    expect(normalizeCadastralRef(' 15001a-001 00001 ')).toBe('15001A00100001');

    const rural14 = validateCadastralRef('15001A00100001');
    expect(rural14.isValid).toBe(true);
    expect(rural14.kind).toBe('rural');
    expect(rural14.parcelRef14).toBe('15001A00100001');

    const rural20 = validateCadastralRef('15001A001000010000AB');
    expect(rural20.isValid).toBe(true);
    expect(rural20.parcelRef14).toBe('15001A00100001');

    const urban20 = validateCadastralRef('9872023VH5797S0001WX');
    expect(urban20.isValid).toBe(true);
    expect(urban20.kind).toBe('urban');

    expect(validateCadastralRef('INVALID').isValid).toBe(false);
    expect(validateCadastralRef('').isValid).toBe(false);
  });

  it('extracts multiple valid cadastral references from messy OCR receipt text', () => {
    const sampleReceipt = `
      AYUNTAMIENTO - RECIBO IBI RUSTICA
      Ref. Catastral 1: 15001A001000010000AB
      Parcela colindante: 27028A01200045
      Inmueble urbano: 9872023VH5797S0001WX
      Codigo falso: 12345678
    `;
    const refs = extractCadastralRefsFromText(sampleReceipt);
    expect(refs).toContain('15001A001000010000AB');
    expect(refs).toContain('27028A01200045');
    expect(refs).toContain('9872023VH5797S0001WX');
    expect(refs).toHaveLength(3);
  });

  it('builds official HTTPS Sede del Catastro URLs', () => {
    const url = buildOfficialCatastroUrl('15001A001000010000AB');
    expect(url).toContain('https://www1.sedecatastro.gob.es');
    expect(url).toContain('del=15');
    expect(url).toContain('mun=001');
    expect(url).toContain('RefC=15001A001000010000AB');
  });
});

describe('inspire-wfs XML parser', () => {
  it('inverts GML EPSG:4326 lat/lon pairs to GeoJSON [lon, lat] and closes rings', () => {
    const ring = parsePosListToRing('42.88 -7.86 42.89 -7.86 42.89 -7.85');
    expect(ring).toEqual([
      [-7.86, 42.88],
      [-7.86, 42.89],
      [-7.85, 42.89],
      [-7.86, 42.88],
    ]);
  });

  it('parses INSPIRE WFS GetParcel GML XML cleanly', () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
      <wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0"
        xmlns:cp="http://inspire.ec.europa.eu/schemas/cp/4.0"
        xmlns:gml="http://www.opengis.net/gml/3.2"
        xmlns:gn="http://inspire.ec.europa.eu/schemas/gn/4.0">
        <wfs:member>
          <cp:CadastralParcel>
            <cp:areaValue uom="m2">4520</cp:areaValue>
            <gn:text>Abegondo</gn:text>
            <cp:geometry>
              <gml:Polygon>
                <gml:exterior>
                  <gml:LinearRing>
                    <gml:posList>43.22 -8.28 43.23 -8.28 43.23 -8.27 43.22 -8.28</gml:posList>
                  </gml:LinearRing>
                </gml:exterior>
              </gml:Polygon>
            </cp:geometry>
          </cp:CadastralParcel>
        </wfs:member>
      </wfs:FeatureCollection>`;

    const result = parseInspireParcelXml(xml, '15001A00100001');
    expect(result.areaSqm).toBe(4520);
    expect(result.municipality).toBe('Abegondo');
    expect(result.geometry.type).toBe('Polygon');
    expect(result.centroid[0]).toBeCloseTo(-8.2775, 3);
    expect(result.centroid[1]).toBeCloseTo(43.225, 3);
  });
});

describe('spreadsheet-io round-trip', () => {
  it('exports and re-parses Excel (.xlsx) and GeoJSON cleanly', async () => {
    const sampleParcel: Parcel = {
      id: 'p-1',
      cadastralRef: '15001A001000010000AB',
      name: 'Leira do Río',
      cropType: 'forest_pine',
      areaSqm: 5_000,
      municipality: 'Abegondo',
      province: 'A Coruña',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-8.28, 43.22],
            [-8.27, 43.22],
            [-8.27, 43.23],
            [-8.28, 43.22],
          ],
        ],
      },
      notes: 'Pinos plantados en 2022',
      photos: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const excelBlob = exportParcelsToExcelBlob([sampleParcel], 500);
    const parsed = parseSpreadsheetBuffer(await excelBlob.arrayBuffer());
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]?.cadastralRef).toBe('15001A001000010000AB');
    expect(parsed.rows[0]?.name).toBe('Leira do Río');
    expect(parsed.rows[0]?.cropType).toBe('forest_pine');

    const geojson = JSON.parse(exportParcelsToGeoJsonString([sampleParcel])) as {
      type: string;
      features: Array<{ properties: { name: string } }>;
    };
    expect(geojson.type).toBe('FeatureCollection');
    expect(geojson.features[0]?.properties.name).toBe('Leira do Río');
  });
});
