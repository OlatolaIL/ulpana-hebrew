import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/adminAuth';
import { prewarmEdgeNeuralChannel, synthesizeEdgeNeuralMp3 } from '@/lib/edgeNeuralTts';

export const dynamic = 'force-dynamic';
// Выполняем на узле США (iad1) рядом с восточным кластером Microsoft Speech для минимальной задержки (<0.6с)
export const preferredRegion = ['iad1'];

// Серверный LRU-кэш готовых MP3-сегментов (мгновенная отдача повторных фраз учителя, R-27)
const MP3_CACHE = new Map<string, { buf: Buffer; voice: string }>();
const MAX_MP3_CACHE = 160;

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.authorized) {
    return NextResponse.json(
      { ok: false, error: auth.error || 'Forbidden' },
      { status: auth.status || 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  const warmed = await prewarmEdgeNeuralChannel();
  return NextResponse.json(
    { ok: true, warmed },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.authorized) {
    return NextResponse.json(
      { ok: false, error: auth.error || 'Forbidden' },
      { status: auth.status || 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: { text?: string; lang?: string } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }

  const rawText = String(body.text || '').slice(0, 650).trim();
  if (!rawText) {
    return NextResponse.json({ ok: false, error: 'Empty text' }, { status: 400 });
  }

  const lang: 'he' | 'ru' = body.lang === 'he' ? 'he' : 'ru';
  const cacheKey = `${lang}::${rawText}`;
  const cached = MP3_CACHE.get(cacheKey);
  if (cached) {
    return new NextResponse(new Uint8Array(cached.buf), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
        'X-Voice-Engine': `edge-neural:${cached.voice}:cached`,
      },
    });
  }

  try {
    const { buffer, voiceUsed } = await synthesizeEdgeNeuralMp3({
      text: rawText,
      lang,
      timeoutMs: 8500,
      maxRetries: 2,
    });

    if (!buffer || buffer.length <= 200) {
      return NextResponse.json(
        { ok: false, error: 'Empty neural audio response' },
        { status: 502, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    MP3_CACHE.set(cacheKey, { buf: buffer, voice: voiceUsed });
    if (MP3_CACHE.size > MAX_MP3_CACHE) {
      const oldest = MP3_CACHE.keys().next().value;
      if (oldest) MP3_CACHE.delete(oldest);
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
        'X-Voice-Engine': `edge-neural:${voiceUsed}`,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Edge Neural synthesis error';
    return NextResponse.json(
      { ok: false, error: msg },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
