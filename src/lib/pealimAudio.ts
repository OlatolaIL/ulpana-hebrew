'use client';

import { useState, useEffect } from 'react';

export interface PealimAudioPayload {
  infinitive: string | null;
  forms: Record<string, string>;
}

const pealimAudioClientCache = new Map<string, PealimAudioPayload>();

/**
 * Предзагружает и кэширует студийные аудиоссылки Pealim для форм спряжения
 * и однокоренных слов («Смотрите также»). Позволяет вызывать Audio.play()
 * синхронно в обработчике клика (сохранение User Activation на iOS/Android).
 */
export function usePealimAudio(pealimPath?: string): PealimAudioPayload | null {
  const [payload, setPayload] = useState<PealimAudioPayload | null>(() =>
    pealimPath ? pealimAudioClientCache.get(pealimPath) || null : null
  );

  useEffect(() => {
    if (!pealimPath) {
      setPayload(null);
      return;
    }

    const cached = pealimAudioClientCache.get(pealimPath);
    if (cached) {
      setPayload(cached);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    fetch(`/api/pealim/audio?path=${encodeURIComponent(pealimPath)}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PealimAudioPayload | null) => {
        if (cancelled || !data || !data.forms) return;
        pealimAudioClientCache.set(pealimPath, data);
        setPayload(data);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [pealimPath]);

  return payload;
}

export function resolvePealimFormAudioUrl(
  payload: PealimAudioPayload | null,
  text: string,
  cellId?: string,
  explicitAudio?: string
): string | undefined {
  if (explicitAudio) return explicitAudio;
  if (!payload) return undefined;
  if (cellId === 'inf' && payload.infinitive) return payload.infinitive;
  if (cellId && payload.forms[cellId]) return payload.forms[cellId];
  const nfc = text.replace(/!/g, '').trim().normalize('NFC');
  return payload.forms[nfc];
}
