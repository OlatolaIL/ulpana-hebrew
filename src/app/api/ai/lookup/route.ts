import { groqModels as configuredGroqModels, geminiModel, resolveAiKeys } from '@/lib/aiModels';
import { readAiJson, fetchAi, aiErrorResponse } from '@/lib/aiRequest';
import { NextRequest, NextResponse } from 'next/server';
import { lookupOfflineWord } from '@/lib/ulpanDictionary';
import { DETAILED_LESSONS } from '@/data/lessonsData';
import { HANDCRAFTED_DIALOGUES } from '@/data/dialogueLessons';
import { stripNikkud, ensureCyrillicHebrewTranscription } from '@/lib/transcription';
import { verifySessionToken } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rateLimit';

function normalizeLookup(parsed: any, defaultWord: string) {
  const hebrewWord = parsed.hebrew || defaultWord;
  const rawTranscription =
    parsed.cyrillic_transcription ||
    parsed.russian_transcription ||
    parsed.transcription_ru ||
    parsed.transcription ||
    '';

  const cleanTranscription = ensureCyrillicHebrewTranscription(rawTranscription, hebrewWord) || defaultWord;

  let exampleSentence = null;
  if (
    parsed.exampleSentence &&
    (parsed.exampleSentence.hebrew ||
      parsed.exampleSentence.translation ||
      parsed.exampleSentence.russian_translation)
  ) {
    const exHebrew = parsed.exampleSentence.hebrew || '';
    const exRawTranscription =
      parsed.exampleSentence.cyrillic_transcription ||
      parsed.exampleSentence.russian_transcription ||
      parsed.exampleSentence.transcription ||
      '';
    const exCleanTranscription = ensureCyrillicHebrewTranscription(exRawTranscription, exHebrew);

    exampleSentence = {
      hebrew: exHebrew,
      transcription: exCleanTranscription,
      translation:
        parsed.exampleSentence.russian_translation ||
        parsed.exampleSentence.translation ||
        '',
    };
  }

  return {
    hebrew: hebrewWord,
    transcription: cleanTranscription,
    translation:
      parsed.russian_translation ||
      parsed.translation_ru ||
      parsed.translation ||
      '',
    root: parsed.root || null,
    partOfSpeech: parsed.partOfSpeech || 'other',
    exampleSentence,
  };
}

export async function POST(req: NextRequest) {
  try {
    // 1. Проверка сессии (если есть) и ограничение частоты запросов (Rate Limiting)
    const sessionCookie = req.cookies.get('ulpana_session')?.value;
    const session = sessionCookie ? await verifySessionToken(sessionCookie) : null;

    const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || session?.id || 'guest';
    const rateLimitKey = `ai_lookup_${session?.id || clientIp}`;
    const rl = checkRateLimit(rateLimitKey, { limit: 60, windowMs: 60 * 1000 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Слишком много запросов. Подождите ${rl.resetInSeconds} сек.` },
        { status: 429 }
      );
    }

    const {
      word,
      context,
      sentenceTranslation,
      sentenceTranscription,
      provider = 'groq',
      apiKey,
    } = await readAiJson<{ word?: string; context?: string; sentenceTranslation?: string; sentenceTranscription?: string; apiKey?: string; provider?: string }>(req);

    if (!word) {
      return NextResponse.json({ error: 'Слово не указано' }, { status: 400 });
    }

    const cleanQuery = stripNikkud(word.trim());

    // 2. Сначала ищем во встроенном оффлайн-словаре Ульпана
    const offlineMatch = lookupOfflineWord(cleanQuery);
    if (offlineMatch) {
      return NextResponse.json({
        hebrew: offlineMatch.hebrew,
        transcription: offlineMatch.transcription,
        translation: offlineMatch.translation,
        root: offlineMatch.root || null,
        partOfSpeech: offlineMatch.partOfSpeech,
        exampleSentence: offlineMatch.exampleSentence || null,
      });
    }

    // 3. Проверяем словари всех детальных уроков
    if (typeof DETAILED_LESSONS === 'object' && DETAILED_LESSONS !== null) {
      for (const lesson of Object.values(DETAILED_LESSONS)) {
        if (!lesson?.vocabulary) continue;
        const lessonWord = lesson.vocabulary.find(
          (w) =>
            stripNikkud((w.hebrewPlain || '').toLowerCase()) === cleanQuery.toLowerCase() ||
            stripNikkud((w.hebrew || '').toLowerCase()) === cleanQuery.toLowerCase()
        );
        if (lessonWord) {
          return NextResponse.json({
            hebrew: lessonWord.hebrew,
            transcription: lessonWord.transcription,
            translation: lessonWord.translation,
            root: lessonWord.root || null,
            partOfSpeech: lessonWord.partOfSpeech || 'other',
            exampleSentence: lessonWord.exampleSentence || null,
          });
        }
      }
    }

    // 3.5. Проверяем словарь авторских диалогов уроков
    if (typeof HANDCRAFTED_DIALOGUES === 'object' && HANDCRAFTED_DIALOGUES !== null) {
      for (const diag of Object.values(HANDCRAFTED_DIALOGUES)) {
        if (!diag?.usefulWords) continue;
        const usefulWord = diag.usefulWords.find(
          (w) =>
            stripNikkud((w.hebrewPlain || '').toLowerCase()) === cleanQuery.toLowerCase() ||
            stripNikkud((w.hebrew || '').toLowerCase()) === cleanQuery.toLowerCase()
        );
        if (usefulWord) {
          return NextResponse.json({
            hebrew: usefulWord.hebrew,
            transcription: usefulWord.transcription,
            translation: usefulWord.translation,
            root: usefulWord.root || null,
            partOfSpeech: usefulWord.partOfSpeech || 'other',
            exampleSentence: usefulWord.exampleSentence || null,
          });
        }
      }
    }

    // 4. Если слово новое/нестандартное — обращаемся к Groq/Gemini AI
    const { groqKey, geminiKey, geminiKeys } = resolveAiKeys(provider, apiKey);

    const systemPrompt = `Ты — профессиональный лингвистический словарь иврита для русскоязычных студентов ульпана.
Пользователь нажал на слово на иврите: "${word}".
Контекст предложения на иврите: "${context || word}".
${sentenceTranslation ? `ОФИЦИАЛЬНЫЙ РУССКИЙ ПЕРЕВОД ПРЕДЛОЖЕНИЯ: "${sentenceTranslation}".` : ''}
${sentenceTranscription ? `ОФИЦИАЛЬНАЯ РУССКАЯ ТРАНСКРИПЦИЯ ПРЕДЛОЖЕНИЯ: "${sentenceTranscription}".` : ''}

Твоя задача — вернуть точный лингвистический анализ этого слова.
КРИТИЧЕСКИЕ ПРАВИЛА:
0. СТРОГО СВЕРЯЙСЯ С ПЕРЕВОДОМ ПРЕДЛОЖЕНИЯ:
${sentenceTranslation ? `   - В предложении уже дан официальный русский перевод: "${sentenceTranslation}". Поле "russian_translation" ОБЯЗАНО строго соответствовать значению слова в этом переводе! Категорически запрещено выдумывать ложные омонимы или значения, противоречащие смыслу предложения (например, если в предложении "איזה רהוט אתה צריך?" перевод "Какая мебель вам нужна?", то слово "רהוט" переводится ИСКЛЮЧИТЕЛЬНО как "мебель, обстановка", а НЕ "просторный" или "беглый"!).` : '   - Обязательно учитывай контекст всего предложения, не выдумывай ложных значений, опирайся на реальный современный иврит.'}
${sentenceTranscription ? `   - Русская транскрипция слова "cyrillic_transcription" ДОЛЖНА точно соответствовать официальной транскрипции предложения ("${sentenceTranscription}").` : ''}
1. ТРАНСКРИПЦИЯ: СТРОГО НА РУССКОЙ КИРИЛЛИЦЕ!
   - Категорически запрещено использовать буквы английского/латинского алфавита (c, a, e, i, o, p, k, x, y, v, s и т.д.)!
   - Единственное исключение — буква "h" для передачи звука буквы ה (например: "hа-ба́йит", "риhӯт", "hу").
   - Все остальные буквы ДОЛЖНЫ БЫТЬ русскими кириллическими буквами: "сéфер" (не "cefer"), "лекра" (не "lekra"), "мумлáц" (не "mumlatz").
   - Буквы ח и כ — строго как русское "х".
2. СОВРЕМЕННОЕ НАПИСАНИЕ (כתיב מלא) И ОГЛАСОВКИ:
   - В поле "hebrew": исходная словарная форма слова ОБЯЗАНА содержать точные огласовки (נִקּוּד) и отражать современную норму (например, "מוּמְלָץ", а не усеченное "ממלץ").
   - В поле "exampleSentence": предложение пишется на естественном современном иврите (в полном написании כתיב מלא с огласовками). Категорически запрещено опускать буквы вав и йод без огласовок (например, писать "ממלץ" вместо "מוּמְלָץ" — грубая ошибка).
3. "russian_translation": точный перевод на русский язык (согласованный с официальным переводом предложения).
4. "root": корень слова из 3-4 букв через дефис (например "כ-ת-ב" или "ר-ה-ט") если применимо, иначе null.
5. "partOfSpeech": одно из: 'noun', 'verb', 'adjective', 'preposition', 'expression', 'pronoun', 'other'.
6. "exampleSentence": пример короткого предложения с этим словом на иврите (с огласовками, русской транскрипцией с 'h' и русским переводом).

Ты ОБЯЗАН ответить СТРОГО валидным JSON-объектом:
{
  "hebrew": "слово с огласовками",
  "cyrillic_transcription": "русская транскрипция с 'h'",
  "russian_translation": "точный русский перевод",
  "root": "корень или null",
  "partOfSpeech": "verb",
  "exampleSentence": {
    "hebrew": "דֻּגְמָה קְצָרָה",
    "cyrillic_transcription": "дугмá кцарá",
    "russian_translation": "Короткий пример"
  }
}`;

    // 1. Запрос через Gemini (основной движок)
    const activeGeminiKeys = geminiKeys?.length ? geminiKeys : (geminiKey ? [geminiKey] : []);
    for (const currentGeminiKey of activeGeminiKeys) {
      try {
        const geminiRes = await fetchAi(
          `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel('lookup')}:generateContent?key=${currentGeminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: systemPrompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.1,
              },
            }),
          },
          4500
        );

        if (geminiRes.ok) {
          const data = await geminiRes.json();
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
          const parsed = JSON.parse(text);
          const normalized = normalizeLookup(parsed, word);
          return NextResponse.json(normalized);
        }
      } catch (geminiErr) {
        console.error('Gemini lookup error:', geminiErr);
      }
    }

    // 2. Страховочный запрос через Groq (fallback insurance)
    if (groqKey) {
      const modelsToTry = configuredGroqModels('lookup');

      for (const groqModel of modelsToTry) {
        try {
          const groqRes = await fetchAi('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify({
              model: groqModel,
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: `Сделай подробный разбор слова: "${word}". Контекст: "${context || word}"` },
              ],
              response_format: { type: 'json_object' },
              temperature: 0.1,
            }),
          }, 6000);

          if (groqRes.ok) {
            const data = await groqRes.json();
            const content = data.choices?.[0]?.message?.content;
            if (content) {
              const parsed = JSON.parse(content);
              const normalized = normalizeLookup(parsed, word);
              return NextResponse.json(normalized);
            }
          }
        } catch (groqErr) {
          console.error(`Groq lookup error with model ${groqModel}:`, groqErr);
        }
      }
    }

    // 5. Если ИИ недоступен и слово не в оффлайн-базе
    return NextResponse.json({
      hebrew: word,
      transcription: ensureCyrillicHebrewTranscription(word),
      translation: 'Перевод временно недоступен (сбой сети/ИИ)',
      root: null,
      partOfSpeech: 'other',
      exampleSentence: null,
    });
  } catch (err: any) { return aiErrorResponse(err); }
}
