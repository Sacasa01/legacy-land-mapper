import { NextRequest, NextResponse } from 'next/server';
import {
  extractCadastralRefsFromText,
  validateCadastralRef,
} from '@/domain/cadastre-validator';

export const runtime = 'nodejs';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

interface GeminiStructuredResponse {
  readonly references?: unknown;
}

async function extractWithGemini(
  buffer: Buffer,
  mimeType: string,
  apiKey: string,
): Promise<string[]> {
  const base64Data = buffer.toString('base64');

  const body = {
    contents: [
      {
        parts: [
          {
            text: 'Extrae todas las Referencias Catastrales de España (códigos alfanuméricos de 14 o 20 caracteres, rústicas o urbanas) que aparezcan en este recibo IBI, Nota Simple o escritura. Elimina espacios y guiones. Devuelve solo el JSON estructurado.',
          },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          references: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
        },
        required: ['references'],
      },
    },
  };

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Gemini API respondió con estado HTTP ${response.status}.`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
  const parsed = JSON.parse(rawText) as GeminiStructuredResponse;
  const rawList = Array.isArray(parsed.references) ? parsed.references : [];

  // Validación determinista posterior: nunca confiar ciegamente en la salida del LLM.
  const validated = new Set<string>();
  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const check = validateCadastralRef(item);
    if (check.isValid) {
      validated.add(check.normalized);
    } else {
      for (const extracted of extractCadastralRefsFromText(item)) {
        validated.add(extracted);
      }
    }
  }

  return Array.from(validated);
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Adjunta una imagen, PDF o archivo de texto en el campo "file".' },
        { status: 400 },
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'El archivo supera el límite de 10 MB.' },
        { status: 413 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = file.type || 'application/octet-stream';
    const isTextLike =
      mimeType.startsWith('text/') ||
      file.name.toLowerCase().endsWith('.txt') ||
      file.name.toLowerCase().endsWith('.csv');

    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (apiKey && (mimeType.startsWith('image/') || mimeType === 'application/pdf')) {
      const references = await extractWithGemini(buffer, mimeType, apiKey);
      return NextResponse.json(
        {
          references,
          mode: 'gemini-2.5-flash',
        },
        { status: 200 },
      );
    }

    if (isTextLike || mimeType === 'application/pdf') {
      const textContent = buffer.toString('latin1');
      const references = extractCadastralRefsFromText(textContent);
      return NextResponse.json(
        {
          references,
          mode: 'regex-fallback',
        },
        { status: 200 },
      );
    }

    return NextResponse.json(
      {
        error:
          'El escáner de fotos con IA requiere configurar GEMINI_API_KEY en el entorno. Sin clave puedes subir texto/PDF con texto seleccionable o usar el modo manual / Excel.',
      },
      { status: 501 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Error procesando el documento.',
      },
      { status: 500 },
    );
  }
}
