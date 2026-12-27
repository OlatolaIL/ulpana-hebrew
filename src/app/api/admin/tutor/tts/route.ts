import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';
// Выполняем строго в регионе США (iad1), так как в EEA превью аудио-вывода Gemini блокируется (finishReason: OTHER)
export const preferredRegion = ['iad1'];

const GEMINI_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const DEFAULT_VOICE = 'Orus';

function getActiveGeminiTtsKeys(): string[] {
  const candidates = [
    process.env.GEMINI_PRIMARY_API_KEY?.trim(),
    process.env.GEMINI_API_KEY?.trim(),
    process.env.GEMINI_SECONDARY_API_KEY?.trim(),
  ].filter((k): k is string => Boolean(k && k.length > 15));

  return Array.from(new Set(candidates));
}

/**
 * Фонетическая нормализация иврита для Gemini TTS (R-04, R-08, R-24):
 * сохраняем полный כתיב מלא и огласовки (ניקוד), нормализуем מַיִּים и אוּלְפָּן.
 */
function normalizeForGeminiTts(text: string): string {
  if (!text) return '';
  let res = text
    .replace(/וְעַכְשָׁו/g, 'וְעַכְשָׁיו')
    .replace(/ועכשו/g, 'ועכשיו')
    .replace(/בְּתֵאָבוֹן/g, 'בְּתֵיאָבוֹן')
    .replace(/בתאבון/g, 'בתיאבון')
    .replace(/([לבמה]?ָ?)אוּלְפָן/g, '$1אוּלְפָּן')
    .replace(/([לבמה]?)אולפן/g, '$1אוּלְפָּן');

  res = res.replace(
    /(^|[\s.,!?:;«»"״׳()[\]{}—])([בלהומכ]?[\u0591-\u05C7]*)מ[\u0591-\u05C7]*י[\u0591-\u05C7]*ם(?=[\s.,!?:;«»"״׳()[\]{}—]|$)/g,
    (_m, p1, prefix) => {
      const p = prefix || '';
      if (!p) return `${p1}מַיִּים`;
      if (p.includes('בַּ') || p.includes('בַּ') || p.includes('בַ') || p === 'ב') return `${p1}בַּמַּיִּים`;
      if (p.includes('בְּ') || p.includes('בְּ') || p.includes('בְ')) return `${p1}בְּמַיִּים`;
      if (p.includes('הַ') || p === 'ה') return `${p1}הַמַּיִּים`;
      if (p.includes('וּ') || p.includes('וְ') || p === 'ו') return `${p1}וּמַיִּים`;
      if (p.includes('לַ') || p.includes('לְ') || p === 'ל') return `${p1}לַמַּיִּים`;
      if (p.includes('מִ') || p.includes('מֵ') || p === 'מ') return `${p1}מִמַּיִּים`;
      return `${p1}${p}מַיִּים`;
    }
  );

  return res
    .replace(/[♂♀⚥✔️❌①②③④⑤👉📦🌸🎙️👥↗️➡️⬅️⬆️⬇️✨💫\u200D\uFE0F\uFE0E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Санитаризация 24 kHz 16-bit PCM от Gemini TTS (Superseded Log R-28):
 * 2мс тишины + 10мс косинусный fade-in, срез водяного знака SynthID в хвосте + 15мс fade-out, упаковка в RIFF WAV.
 */
function sanitizeGeminiPcmToWav(rawBuf: Buffer, sampleRate: number = 24000): Buffer {
  let pcmBuf = rawBuf;
  if (rawBuf.length > 44 && rawBuf.subarray(0, 4).toString('ascii') === 'RIFF') {
    const dataIdx = rawBuf.indexOf(Buffer.from('data', 'ascii'));
    if (dataIdx !== -1 && dataIdx + 8 <= rawBuf.length) {
      const dataLen = rawBuf.readUInt32LE(dataIdx + 4);
      pcmBuf = rawBuf.subarray(dataIdx + 8, Math.min(rawBuf.length, dataIdx + 8 + dataLen));
    } else {
      pcmBuf = rawBuf.subarray(44);
    }
  }

  const byteLen = pcmBuf.length - (pcmBuf.length % 2);
  const sampleCount = byteLen / 2;
  if (sampleCount <= 0) return Buffer.alloc(0);

  const samples = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = pcmBuf.readInt16LE(i * 2);
  }

  // 1. Anti-click start (2ms silence + 10ms cosine fade-in)
  const headerSilence = Math.floor(sampleRate * 0.002);
  const fadeIn = Math.floor(sampleRate * 0.01);
  for (let i = 0; i < headerSilence && i < sampleCount; i++) {
    samples[i] = 0;
  }
  for (let i = headerSilence; i < headerSilence + fadeIn && i < sampleCount; i++) {
    const fade = 0.5 * (1 - Math.cos((Math.PI * (i - headerSilence)) / fadeIn));
    samples[i] = Math.round(samples[i] * fade);
  }

  // 2. SynthID tail burst detection & trim in last 200ms
  const last200ms = Math.floor(sampleRate * 0.2);
  const tailStart = Math.max(0, sampleCount - last200ms);
  let tailMax = 0;
  for (let j = tailStart; j < sampleCount; j++) {
    const v = Math.abs(samples[j]);
    if (v > tailMax) tailMax = v;
  }

  let finalLength = sampleCount;
  if (tailMax > 5000) {
    const minSilence = Math.floor(sampleRate * 0.025);
    let silenceCount = 0;
    for (let k = sampleCount - 1; k >= 0; k--) {
      if (Math.abs(samples[k]) < 800) {
        silenceCount++;
        if (silenceCount >= minSilence) {
          finalLength = k + minSilence;
          break;
        }
      } else {
        silenceCount = 0;
      }
    }
  }

  // 3. Smooth 15ms cosine fade-out
  const fadeOut = Math.floor(sampleRate * 0.015);
  const fadeOutStart = Math.max(0, finalLength - fadeOut);
  for (let i = fadeOutStart; i < finalLength; i++) {
    const fade = 0.5 * (1 - Math.cos((Math.PI * (finalLength - i)) / fadeOut));
    samples[i] = Math.round(samples[i] * fade);
  }

  const dataByteLen = finalLength * 2;
  const out = Buffer.allocUnsafe(44 + dataByteLen);
  out.write('RIFF', 0, 'ascii');
  out.writeUInt32LE(36 + dataByteLen, 4);
  out.write('WAVE', 8, 'ascii');
  out.write('fmt ', 12, 'ascii');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); // PCM
  out.writeUInt16LE(1, 22); // Mono
  out.writeUInt32LE(sampleRate, 24);
  out.writeUInt32LE(sampleRate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36, 'ascii');
  out.writeUInt32LE(dataByteLen, 40);

  for (let i = 0; i < finalLength; i++) {
    out.writeInt16LE(samples[i], 44 + i * 2);
  }

  return out;
}

export async function POST(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.authorized) {
    return NextResponse.json(
      { ok: false, error: auth.error || 'Forbidden' },
      { status: auth.status || 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: { text?: string; slot?: number; voice?: string } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }

  const cleanText = normalizeForGeminiTts(String(body.text || '').slice(0, 650));
  if (!cleanText) {
    return NextResponse.json({ ok: false, error: 'Empty text' }, { status: 400 });
  }

  const keys = getActiveGeminiTtsKeys();
  if (keys.length === 0) {
    return NextResponse.json({ ok: false, error: 'No Gemini TTS keys configured' }, { status: 503 });
  }

  const voiceName = body.voice === 'Charon' || body.voice === 'Aoede' ? body.voice : DEFAULT_VOICE;
  const startSlot = Math.abs(Number(body.slot || 0)) % keys.length;
  const prompt = `Say warmly at normal speed: ${cleanText}`;

  for (let attempt = 0; attempt < keys.length; attempt++) {
    const key = keys[(startSlot + attempt) % keys.length];
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL}:generateContent?key=${key}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(14000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
        }
      );

      if (!res.ok) {
        continue;
      }

      const data = await res.json();
      const b64 = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!b64 || typeof b64 !== 'string') {
        continue;
      }

      const wavBuf = sanitizeGeminiPcmToWav(Buffer.from(b64, 'base64'), 24000);
      if (wavBuf.length <= 44) {
        continue;
      }

      return new NextResponse(new Uint8Array(wavBuf), {
        status: 200,
        headers: {
          'Content-Type': 'audio/wav',
          'Cache-Control': 'no-store',
          'X-Voice-Engine': `gemini-tts:${voiceName}`,
        },
      });
    } catch {
      continue;
    }
  }

  return NextResponse.json(
    { ok: false, error: 'Gemini TTS quota or upstream temporarily unavailable' },
    { status: 502, headers: { 'Cache-Control': 'no-store' } }
  );
}
