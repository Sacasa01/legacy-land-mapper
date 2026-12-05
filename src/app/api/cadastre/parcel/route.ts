import { NextRequest, NextResponse } from 'next/server';
import {
  CadastreError,
  fetchCadastreParcelByRef,
} from '@/infrastructure/cadastre/inspire-wfs-client';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const ref = request.nextUrl.searchParams.get('ref');

  if (!ref) {
    return NextResponse.json(
      { error: 'Falta el parámetro obligatorio "ref".' },
      { status: 400 },
    );
  }

  try {
    const parcel = await fetchCadastreParcelByRef(ref);
    return NextResponse.json(parcel, {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      },
    });
  } catch (error) {
    if (error instanceof CadastreError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    return NextResponse.json(
      { error: 'Error inesperado consultando el Catastro.' },
      { status: 500 },
    );
  }
}
