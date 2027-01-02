/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * scripts/generate_demonstratives_audio.cjs
 *
 * Синтез студийного аудио для мини-пакета Этапа 2 указательных местоимений
 * (36 фраз: הַהוּא / הַהִיא / הַהֵם / הַהֵן / אֵלֶּה / הָאֵלֶּה / הַזֹּאת).
 *
 * Инварианты:
 *  - R-16: ключи читаются из .env.local, выводятся строго в маске.
 *  - R-27: Zero-Waste Quota Policy — пропуск фраз, уже присутствующих в manifest.json и на диске.
 *  - R-28: 1 модель на весь пакет (по умолчанию gemini-3.8-flash-tts, голос Orus),
 *          фабричный FFmpeg Anti-Click (fade-in 50ms + trim 150ms tail + reverse fade-out 80ms),
 *          автоопределение WAV-контейнера vs raw PCM.
 *
 * Запуск:
 *   node scripts/generate_demonstratives_audio.cjs --dry-run
 *   node scripts/generate_demonstratives_audio.cjs --test-one
 *   node scripts/generate_demonstratives_audio.cjs --all
 *   node scripts/generate_demonstratives_audio.cjs --all --model=gemini-3.1-flash-tts-preview
 *   node scripts/generate_demonstratives_audio.cjs --all --include-tts-keys
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cp = require('child_process');

require('../tests/register.cjs');
const { STAGE2_DEMONSTRATIVE_SENTENCES } = require('../src/data/drills/demonstrativeSentencesData.ts');
const { getGeminiApiKeys, maskKey } = require('./gemini_carousel.cjs');
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;

const SENTENCES_DIR = path.resolve(__dirname, '../public/audio/sentences');
const MANIFEST_PATH = path.resolve(SENTENCES_DIR, 'manifest.json');
const METADATA_PATH = path.resolve(SENTENCES_DIR, 'audio_metadata.json');

const FREE_KEY_PRIORITY = ['GEMINI_PRIMARY_API_KEY', 'GEMINI_SECONDARY_API_KEY', 'GEMINI_API_KEY'];
const ANTI_CLICK_FILTER = 'afade=t=in:st=0:d=0.05,areverse,atrim=start=0.15,afade=t=in:st=0:d=0.08,areverse';

function stripNikkud(text) {
  return text ? text.replace(/[\u0591-\u05C7]/g, '') : '';
}

function normalizeSentenceKey(sentence) {
  return stripNikkud(sentence)
    .replace(/["״׳']/g, '')
    .replace(/[.,!?:;«»()[\]{}—–\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeWriteJson(filePath, data) {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function getOrderedKeys(includeTtsKeys) {
  const all = getGeminiApiKeys();
  const filtered = includeTtsKeys
    ? all
    : all.filter((k) => FREE_KEY_PRIORITY.includes(k.name));
  filtered.sort((a, b) => {
    const ia = FREE_KEY_PRIORITY.indexOf(a.name);
    const ib = FREE_KEY_PRIORITY.indexOf(b.name);
    const wa = ia >= 0 ? ia : 100 + a.keyIndex;
    const wb = ib >= 0 ? ib : 100 + b.keyIndex;
    return wa - wb;
  });
  return filtered;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isWavBuffer(buf) {
  return buf.length >= 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WAVE';
}

function getFamilyFromModel(modelId) {
  if (modelId.includes('3.8')) return 'gemini-3.8';
  if (modelId.includes('3.1')) return 'gemini-3.1';
  if (modelId.includes('2.5')) return 'gemini-2.5';
  return 'gemini';
}

async function synthesizeOne({ text, model, voice, keys, exhaustedKeys, exhaustedDaily, destPath }) {
  for (const k of keys) {
    if (exhaustedKeys.has(k.name) || exhaustedDaily.has(k.name)) continue;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(k.key)}`;
    const payload = {
      contents: [{ parts: [{ text }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice },
          },
        },
      },
    };

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(25000),
        });
        const data = await res.json();

        if (res.status === 402 || data.error?.code === 402) {
          console.warn(`  [402] ${k.name} (${maskKey(k.key)}): billing/payment required — skipped.`);
          exhaustedKeys.add(k.name);
          break;
        }
        if (res.status === 403 || data.error?.code === 403) {
          console.warn(`  [403] ${k.name} (${maskKey(k.key)}): ${String(data.error?.message || '').slice(0, 120)}`);
          exhaustedKeys.add(k.name);
          break;
        }
        if (res.status === 429 || data.error?.code === 429) {
          const msg = `${data.error?.message || ''} ${JSON.stringify(data.error?.details || '')}`;
          const isDaily = /per_model_per_day|per_day|per day|PerDay|GenerateRequestsPerDay/i.test(msg);
          if (isDaily) {
            console.warn(`  [429 DAILY] ${k.name} (${maskKey(k.key)}) exhausted for ${model}.`);
            exhaustedDaily.add(k.name);
            break;
          }
          if (attempt < 3) {
            const waitSec = attempt === 1 ? 22 : 35;
            console.warn(`  [429 RPM] ${k.name} (${maskKey(k.key)}), waiting ${waitSec}s...`);
            await sleep(waitSec * 1000);
            continue;
          }
          break;
        }
        if (!res.ok || data.error) {
          console.warn(`  [HTTP ${res.status}] ${k.name} (${maskKey(k.key)}): ${String(data.error?.message || '').slice(0, 160)}`);
          break;
        }

        const part = data.candidates?.[0]?.content?.parts?.[0];
        const audioData = part?.inlineData?.data;
        if (!audioData) {
          console.warn(`  [NO AUDIO] ${k.name} (${maskKey(k.key)}): empty inlineData`);
          break;
        }

        const rawBuf = Buffer.from(audioData, 'base64');
        const mimeType = part?.inlineData?.mimeType || '';
        const wavDetected = isWavBuffer(rawBuf);
        const isRawPcm = !wavDetected && (/l16|pcm|raw/i.test(mimeType) || model.includes('3.1'));
        const tempExt = wavDetected ? 'wav' : isRawPcm ? 'pcm' : 'wav';
        const tempFile = path.join(SENTENCES_DIR, `tmp_d2_${Date.now()}_${Math.random().toString(36).slice(2)}.${tempExt}`);
        fs.writeFileSync(tempFile, rawBuf);

        try {
          const ffmpegArgs = isRawPcm
            ? ['-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', tempFile, '-af', ANTI_CLICK_FILTER, '-ar', '44100', '-b:a', '128k', destPath]
            : ['-y', '-i', tempFile, '-af', ANTI_CLICK_FILTER, '-ar', '44100', '-b:a', '128k', destPath];
          cp.execFileSync(ffmpegPath, ffmpegArgs, { stdio: 'ignore' });
        } finally {
          if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
        }

        const bytes = fs.statSync(destPath).size;
        return { ok: true, keyName: k.name, keyMasked: maskKey(k.key), model, voice, wavDetected, isRawPcm, bytes };
      } catch (err) {
        console.warn(`  [ERR attempt ${attempt}] ${k.name} (${maskKey(k.key)}): ${err.message}`);
        if (attempt === 1) await sleep(2000);
      }
    }
  }
  return { ok: false };
}

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const isTestOne = args.includes('--test-one');
  const isAll = args.includes('--all');
  const includeTtsKeys = args.includes('--include-tts-keys');
  const modelArg = args.find((a) => a.startsWith('--model='));
  const model = modelArg ? modelArg.split('=')[1].trim() : 'gemini-3.8-flash-tts';
  const voiceArg = args.find((a) => a.startsWith('--voice='));
  const voice = voiceArg ? voiceArg.split('=')[1].trim() : 'Orus';

  const manifest = fs.existsSync(MANIFEST_PATH) ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) : {};
  const metadata = fs.existsSync(METADATA_PATH) ? JSON.parse(fs.readFileSync(METADATA_PATH, 'utf8')) : {};

  const keys = getOrderedKeys(includeTtsKeys);
  console.log(`[Stage 2 Demonstratives TTS] model=${model} voice=${voice} keys=${keys.map((k) => `${k.name}(${k.masked})`).join(', ')}`);

  const pending = [];
  for (const item of STAGE2_DEMONSTRATIVE_SENTENCES) {
    const normKey = normalizeSentenceKey(item.sentenceHe);
    const hash = crypto.createHash('md5').update(normKey).digest('hex').slice(0, 12);
    const fileName = manifest[normKey] || `s_${hash}.mp3`;
    const filePath = path.join(SENTENCES_DIR, fileName);
    const existsOnDisk = fs.existsSync(filePath) && fs.statSync(filePath).size > 5000;
    if (existsOnDisk && manifest[normKey]) continue;
    pending.push({ ...item, normKey, fileName, filePath });
  }

  console.log(`Total phrases: ${STAGE2_DEMONSTRATIVE_SENTENCES.length} | Already recorded: ${STAGE2_DEMONSTRATIVE_SENTENCES.length - pending.length} | Pending: ${pending.length}`);

  if (isDryRun || (!isTestOne && !isAll)) {
    pending.slice(0, 5).forEach((p) => console.log(`  PENDING: ${p.id} -> ${p.fileName} | ${p.sentenceHe}`));
    if (!isDryRun) console.log('Pass --test-one or --all to synthesize.');
    return;
  }

  const batch = isTestOne ? pending.slice(0, 1) : pending;
  const exhaustedKeys = new Set();
  const exhaustedDaily = new Set();
  let okCount = 0;

  for (const item of batch) {
    console.log(`\nSynthesizing ${item.id} (${item.fileName}): ${item.sentenceHe}`);
    const result = await synthesizeOne({
      text: item.sentenceHe,
      model,
      voice,
      keys,
      exhaustedKeys,
      exhaustedDaily,
      destPath: item.filePath,
    });

    if (!result.ok) {
      console.error(`FAILED ${item.id} — stopping to avoid mixing models (R-28). Done: ${okCount}/${batch.length}`);
      process.exitCode = 2;
      break;
    }

    manifest[item.normKey] = item.fileName;
    const family = getFamilyFromModel(model);
    metadata[item.fileName] = {
      id: item.id,
      targetWord: item.targetFormPlain,
      sentenceHe: item.sentenceHe,
      sentenceRu: item.sentenceRu,
      category: 'demonstrative',
      deck: 'Указательные местоимения (Этап 2)',
      engine: model,
      modelFamily: family,
      voice,
      status: `verified_${family}`,
      fileSizeBytes: result.bytes,
      generatedAt: new Date().toISOString(),
    };
    safeWriteJson(MANIFEST_PATH, manifest);
    safeWriteJson(METADATA_PATH, metadata);

    okCount++;
    console.log(`  OK key=${result.keyName}(${result.keyMasked}) bytes=${result.bytes} wav=${result.wavDetected} pcm=${result.isRawPcm}`);

    if (!isTestOne && okCount < batch.length) {
      await sleep(1500);
    }
  }

  console.log(`\nSummary: synthesized ${okCount}/${batch.length} with model=${model}, voice=${voice}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
