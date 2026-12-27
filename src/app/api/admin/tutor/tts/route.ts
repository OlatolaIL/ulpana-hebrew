import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/adminAuth';
import { prewarmEdgeNeuralChannel, synthesizeEdgeNeuralMp3 } from '@/lib/edgeNeuralTts';

export const dynamic = 'force-dynamic';
// Выполняем на узле США (iad1) рядом с восточным кластером Microsoft Speech для минимальной задержки (<0.4с)
export const preferredRegion = ['iad1'];

// Серверный LRU-кэш готовых MP3-сегментов (мгновенная отдача повторных фраз учителя, R-27)
const MP3_CACHE = new Map<string, { buf: Buffer; voice: string }>();
const MAX_MP3_CACHE = 200;

async function getOrSynthMp3(rawText: string, lang: 'he' | 'ru'): Promise<{ buf: Buffer; voice: string; cached: boolean }> {
  const cacheKey = `v3::${lang}::${rawText}`;
  const cached = MP3_CACHE.get(cacheKey);
  if (cached) {
    return { buf: cached.buf, voice: cached.voice, cached: true };
  }
  const { buffer, voiceUsed } = await synthesizeEdgeNeuralMp3({
    text: rawText,
    lang,
    timeoutMs: 8500,
    maxRetries: 2,
  });
  if (!buffer || buffer.length <= 200) {
    throw new Error('Empty neural audio response');
  }
  MP3_CACHE.set(cacheKey, { buf: buffer, voice: voiceUsed });
  if (MP3_CACHE.size > MAX_MP3_CACHE) {
    const oldest = MP3_CACHE.keys().next().value;
    if (oldest) MP3_CACHE.delete(oldest);
  }
  return { buf: buffer, voice: voiceUsed, cached: false };
}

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

  let body: {
    text?: string;
    lang?: string;
    batch?: Array<{ id?: number | string; text?: string; lang?: string }>;
  } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }

  // Пакетный синтез всех ивритских сегментов хода за 1 HTTP-запрос поверх одного тёплого WebSocket (~0.3с на сегмент, 0 холостых пауз!)
  if (Array.isArray(body.batch)) {
    const items: Array<{ id: number | string; ok: boolean; audioBase64?: string; audioMime?: string }> = [];
    for (const entry of body.batch.slice(0, 24)) {
      const id = entry?.id ?? items.length;
      const txt = String(entry?.text || '').slice(0, 650).trim();
      const lang: 'he' | 'ru' = entry?.lang === 'ru' ? 'ru' : 'he';
      if (!txt) {
        items.push({ id, ok: false });
        continue;
      }
      try {
        const { buf } = await getOrSynthMp3(txt, lang);
        items.push({
          id,
          ok: true,
          audioBase64: buf.toString('base64'),
          audioMime: 'audio/mpeg',
        });
      } catch {
        items.push({ id, ok: false });
      }
    }
    return NextResponse.json(
      { ok: true, items },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const rawText = String(body.text || '').slice(0, 650).trim();
  if (!rawText) {
    return NextResponse.json({ ok: false, error: 'Empty text' }, { status: 400 });
  }

  const lang: 'he' | 'ru' = body.lang === 'he' ? 'he' : 'ru';
  try {
    const { buf, voice, cached } = await getOrSynthMp3(rawText, lang);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
        'X-Voice-Engine': `edge-neural:${voice}${cached ? ':cached' : ''}`,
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
