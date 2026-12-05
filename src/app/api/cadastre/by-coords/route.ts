import { NextRequest, NextResponse } from 'next/server';
import {
  CadastreError,
  fetchCadastreParcelByRef,
  lookupCadastralRefByCoords,
} from '@/infrastructure/cadastre/inspire-wfs-client';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const latParam = request.nextUrl.searchParams.get('lat');
  const lonParam = request.nextUrl.searchParams.get('lon');

  const lat = Number(latParam);
  const lon = Number(lonParam);

  if (!latParam || !lonParam || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return NextResponse.json(
      { error: 'Parámetros "lat" y "lon" numéricos obligatorios.' },
      { status: 400 },
    );
  }

  try {
    const lookup = await lookupCadastralRefByCoords(lat, lon);
    const parcel = await fetchCadastreParcelByRef(lookup.cadastralRef14);

    return NextResponse.json(
      {
        ...parcel,
        address: lookup.address,
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof CadastreError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    return NextResponse.json(
      { error: 'Error inesperado obteniendo la parcela por coordenadas.' },
      { status: 500 },
    );
  }
}
