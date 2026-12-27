/**
 * Кроссбраузерный кодировщик 16 kHz Mono 16-bit PCM WAV для непрерывного
 * голосового режима Hands-Free (одинаково работает в iOS Safari, Android Chrome и Desktop).
 */

export interface EncodedWavTurn {
  blob: Blob;
  durationMs: number;
  rmsDb: number;
  peakDb: number;
}

/**
 * Вычисляет RMS-уровень фрейма в децибелах (dBFS, где 0 dB = полная шкала, -100 dB = тишина)
 */
export function computeFrameRmsDb(samples: Float32Array): { rmsDb: number; peak: number } {
  if (!samples || samples.length === 0) {
    return { rmsDb: -100, peak: 0 };
  }
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const abs = s < 0 ? -s : s;
    if (abs > peak) peak = abs;
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  const rmsDb = rms > 1e-5 ? 20 * Math.log10(rms) : -100;
  return { rmsDb, peak };
}

/**
 * Линейное ресемплирование моно-потока из sourceSampleRate (например 48000 / 44100 Hz)
 * в компактные 16000 Hz для мгновенной отправки голосовой реплики на сервер.
 */
export function downsampleFloat32(
  input: Float32Array,
  sourceSampleRate: number,
  targetSampleRate: number = 16000
): Float32Array {
  if (sourceSampleRate <= 0 || input.length === 0) return new Float32Array(0);
  if (sourceSampleRate === targetSampleRate) return input;

  const ratio = sourceSampleRate / targetSampleRate;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    result[i] = s0 + frac * (s1 - s0);
  }

  return result;
}

/**
 * Собирает массив PCM-чанков в стандартный RIFF WAV (16 kHz, 1 канал, 16-bit PCM)
 */
export function encodePcmChunksToWav(
  chunks: Float32Array[],
  sourceSampleRate: number,
  targetSampleRate: number = 16000
): EncodedWavTurn {
  let totalSamples = 0;
  for (const c of chunks) totalSamples += c.length;

  const merged = new Float32Array(totalSamples);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const { rmsDb, peak } = computeFrameRmsDb(merged);
  const peakDb = peak > 1e-5 ? 20 * Math.log10(peak) : -100;
  const durationMs = sourceSampleRate > 0 ? Math.round((totalSamples / sourceSampleRate) * 1000) : 0;

  const resampled = downsampleFloat32(merged, sourceSampleRate, targetSampleRate);
  const numSamples = resampled.length;
  const bytesPerSample = 2;
  const dataSize = numSamples * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  // RIFF WAVE header
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // Subchunk1Size (PCM)
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, 1, true); // NumChannels = 1 (Mono)
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * bytesPerSample, true); // ByteRate
  view.setUint16(32, bytesPerSample, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  let byteOffset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, resampled[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(byteOffset, int16, true);
    byteOffset += 2;
  }

  return {
    blob: new Blob([buffer], { type: 'audio/wav' }),
    durationMs,
    rmsDb,
    peakDb,
  };
}
