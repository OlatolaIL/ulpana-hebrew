import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_PATH_RE = /^\/(?:ru|en|he)\/dict\/[a-z0-9-]+\/?$/i;
const PEALIM_AUDIO_RE = /^https:\/\/audio\.pealim\.com\/v0\/[a-z0-9/_-]+\.mp3$/i;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

interface CachedAudioMap {
  infinitive: string | null;
  forms: Record<string, string>;
  expiresAt: number;
}

const audioCache = new Map<string, CachedAudioMap>();

function cleanHebrewMenukad(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/&rlm;|&lrm;/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/!/g, '')
    .trim()
    .normalize('NFC');
}

function parsePealimAudioMap(html: string): { infinitive: string | null; forms: Record<string, string> } {
  const forms: Record<string, string> = {};

  const firstAudioMatch = html.match(/class="audio-play"[^>]*data-audio="(https:\/\/audio\.pealim\.com\/[^"]+)"/i);
  const infinitive = firstAudioMatch && PEALIM_AUDIO_RE.test(firstAudioMatch[1]) ? firstAudioMatch[1] : null;

  // Парсим ячейки таблицы спряжений Pealim по ID (AP-ms, PERF-1s, IMPF-1s, IMP-2ms и т.д.)
  const cellRegex = /<div[^>]*id="(AP-[a-z0-9]+|PERF-[a-z0-9]+|IMPF-[a-z0-9]+|IMP-[a-z0-9]+)"[^>]*>([\s\S]*?)<\/td>/gi;
  let match: RegExpExecArray | null;
  while ((match = cellRegex.exec(html)) !== null) {
    const cellId = match[1];
    const cellHtml = match[2];
    const audioMatch = cellHtml.match(/class="audio-play"[^>]*data-audio="(https:\/\/audio\.pealim\.com\/[^"]+)"/i);
    if (!audioMatch || !PEALIM_AUDIO_RE.test(audioMatch[1])) continue;
    const url = audioMatch[1];
    forms[cellId] = url;

    const hebMatch = cellHtml.match(/<span class="menukad">([\s\S]*?)<\/span>/i);
    if (hebMatch) {
      const nfcHeb = cleanHebrewMenukad(hebMatch[1]);
      if (nfcHeb && !forms[nfcHeb]) {
        forms[nfcHeb] = url;
      }
    }
  }

  // Также парсим аудио однокоренных слов из блока «Смотрите также» (dict-table-t),
  // чтобы закрыть редкие омографы семьи корня (לְכַתֵּב, לְעַבֵּד и т.п.)
  const relatedRowRegex =
    /<span class="dict-lemma">[\s\S]*?data-audio="(https:\/\/audio\.pealim\.com\/[^"]+)"[\s\S]*?<span class="menukad">([\s\S]*?)<\/span>/gi;
  while ((match = relatedRowRegex.exec(html)) !== null) {
    const url = match[1];
    if (!PEALIM_AUDIO_RE.test(url)) continue;
    const nfcHeb = cleanHebrewMenukad(match[2]);
    if (nfcHeb && !forms[nfcHeb]) {
      forms[nfcHeb] = url;
    }
  }

  return { infinitive, forms };
}

export async function GET(request: NextRequest) {
  const rawPath = request.nextUrl.searchParams.get('path') || '';
  const trimmed = rawPath.trim();

  if (!ALLOWED_PATH_RE.test(trimmed)) {
    return NextResponse.json({ error: 'Invalid pealim path' }, { status: 400 });
  }

  const normalizedPath = trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
  const now = Date.now();
  const cached = audioCache.get(normalizedPath);
  if (cached && cached.expiresAt > now) {
    return NextResponse.json(
      { infinitive: cached.infinitive, forms: cached.forms },
      {
        headers: {
          'Cache-Control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400',
        },
      }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`https://www.pealim.com${normalizedPath}`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; UlpanAleph/1.0)',
        Accept: 'text/html',
      },
    });
    if (!res.ok) {
      return NextResponse.json({ error: 'Pealim upstream error' }, { status: 502 });
    }
    const html = await res.text();
    const parsed = parsePealimAudioMap(html);

    if (audioCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = audioCache.keys().next().value;
      if (oldestKey) audioCache.delete(oldestKey);
    }
    audioCache.set(normalizedPath, {
      infinitive: parsed.infinitive,
      forms: parsed.forms,
      expiresAt: now + CACHE_TTL_MS,
    });

    return NextResponse.json(parsed, {
      headers: {
        'Cache-Control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch Pealim audio' }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
}
