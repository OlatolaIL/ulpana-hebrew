const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getStudioAudioForWord,
  getCuratedSentenceAudio,
  cleanHebrewForSpeech,
  speakHebrew,
  stopSpeech,
} = require('../src/lib/speech.ts');

test('getStudioAudioForWord: exact Pealim lemma matching for root ח-ת-ן and studio audio availability', () => {
  // 1. חתונה (свадьба)
  const chatunaAudio = getStudioAudioForWord('חתונה');
  assert.ok(chatunaAudio, 'Must find studio audio for חתונה');
  assert.match(chatunaAudio, /^https:\/\/audio\.pealim\.com\/.*\.mp3$/, 'Must point to Pealim mp3');
  assert.equal(chatunaAudio, 'https://audio.pealim.com/v0/18/18fljifnr07w9.mp3');

  // 2. חֲתוּנָּה (with vocalization)
  const chatunaVocalizedAudio = getStudioAudioForWord('חֲתוּנָּה');
  assert.equal(chatunaVocalizedAudio, chatunaAudio, 'Vocalized input must match clean lemma');

  // 3. חתן (жених / зять)
  const chatanAudio = getStudioAudioForWord('חתן');
  assert.ok(chatanAudio, 'Must find studio audio for חתן');
  assert.equal(chatanAudio, 'https://audio.pealim.com/v0/aj/ajlxya3po2ke.mp3');

  // 4. לחתן (поженить)
  const lechatenAudio = getStudioAudioForWord('לחתן');
  assert.ok(lechatenAudio, 'Must find studio audio for לחתן');
  assert.equal(lechatenAudio, 'https://audio.pealim.com/v0/2n/2nlfxhlczh2n.mp3');

  // 5. להתחתן (жениться)
  const lehitchatenAudio = getStudioAudioForWord('להתחתן');
  assert.ok(lehitchatenAudio, 'Must find studio audio for להתחתן');
  assert.equal(lehitchatenAudio, 'https://audio.pealim.com/v0/hb/hbbxgtbm7dl6.mp3');

  // 6. Full phrase / sentence must NOT return single word studio audio
  const sentenceAudio = getStudioAudioForWord('הם מתחתנים בקיץ הקרוב בישראל');
  assert.equal(sentenceAudio, null, 'Multi-word sentence must not match single word studio audio');

  const twoWords = getStudioAudioForWord('בוקר טוב');
  assert.equal(twoWords, null, 'Two-word phrase must not match single word studio audio');
});

test('cleanHebrewForSpeech: phonetic protection for חתונה / חתונות prevents TTS saying "хетуна"', () => {
  // Input with hataf-patah חֲתוּנָּה
  const cleaned1 = cleanHebrewForSpeech('חֲתוּנָּה');
  assert.equal(cleaned1, 'חַתּוּנָה', 'Must replace hataf-patah with pure patah for speech');
  assert.ok(cleaned1.includes('\u05B7'), 'Must contain pure patah character (0x05B7)');

  // Input unvocalized חתונה
  const cleaned2 = cleanHebrewForSpeech('חתונה');
  assert.equal(cleaned2, 'חַתּוּנָה', 'Unvocalized חתונה must be vocalized with patah for TTS');

  // Input plural חתונות / חֲתוּנּוֹת
  const cleanedPlural = cleanHebrewForSpeech('חֲתוּנּוֹת');
  assert.equal(cleanedPlural, 'חַתּוּנוֹת', 'Plural must be vocalized with patah for TTS');

  // Inside a phrase
  const inPhrase = cleanHebrewForSpeech('יש חתונה גדולה');
  assert.equal(inPhrase, 'יש חַתּוּנָה גדולה');
});

test('speakHebrew: plays studio audio for single words when available', async (t) => {
  const playedUrls = [];
  const originalAudio = global.Audio;
  const originalWindow = global.window;

  global.Audio = class {
    constructor(src) {
      this.src = src;
      this.onended = null;
      this.onerror = null;
    }
    play() {
      playedUrls.push(this.src);
      queueMicrotask(() => this.onended?.());
      return Promise.resolve();
    }
    pause() {}
  };

  global.window = {
    speechSynthesis: {
      speaking: false,
      pending: false,
      cancel() {},
      getVoices: () => [],
      speak() {
        assert.fail('Should not call TTS when studio audio is present and preferStudioAudio is true');
      },
    },
  };

  try {
    await speakHebrew('חתונה');
    assert.equal(playedUrls.length, 1);
    assert.equal(playedUrls[0], 'https://audio.pealim.com/v0/18/18fljifnr07w9.mp3');

    await speakHebrew('חֲתוּנָּה');
    assert.equal(playedUrls.length, 2);
    assert.equal(playedUrls[1], 'https://audio.pealim.com/v0/18/18fljifnr07w9.mp3');

    // Curated studio audio for slang words (sababa, tachles)
    await speakHebrew('סבבה');
    assert.equal(playedUrls.length, 3);
    assert.equal(playedUrls[2], '/audio/words/sababa.mp3');

    await speakHebrew('סַבָּבָה');
    assert.equal(playedUrls.length, 4);
    assert.equal(playedUrls[3], '/audio/words/sababa.mp3');

    await speakHebrew('תַּכְלֶס');
    assert.equal(playedUrls.length, 5);
    assert.equal(playedUrls[4], '/audio/words/tachles.mp3');

    // Curated pre-rendered audio for slang sentences (R-24)
    await speakHebrew('הַכֹּל סַבָּבָה, תּוֹדָה רַבָּה!');
    assert.equal(playedUrls.length, 6);
    assert.equal(playedUrls[5], '/audio/sentences/hakol_sababa.mp3');

    await speakHebrew('תַּכְלֶס, אַתָּה מַמָּשׁ צוֹדֵק.');
    assert.equal(playedUrls.length, 7);
    assert.equal(playedUrls[6], '/audio/sentences/tachles_tsodek.mp3');

    stopSpeech();
  } finally {
    global.Audio = originalAudio;
    global.window = originalWindow;
    stopSpeech();
  }
});

test('getStudioAudioForWord: curated studio audio overrides for slang words and loanwords (11 words)', () => {
  assert.equal(getStudioAudioForWord('סבבה'), '/audio/words/sababa.mp3');
  assert.equal(getStudioAudioForWord('סַבָּבָה'), '/audio/words/sababa.mp3');
  assert.equal(getStudioAudioForWord('סַבָּבָּה'), '/audio/words/sababa.mp3');
  assert.equal(getStudioAudioForWord('תכלס'), '/audio/words/tachles.mp3');
  assert.equal(getStudioAudioForWord('תַּכְלֶס'), '/audio/words/tachles.mp3');
  assert.equal(getStudioAudioForWord('פראייר'), '/audio/words/fraier.mp3');
  assert.equal(getStudioAudioForWord('פְרָאיֶיר'), '/audio/words/fraier.mp3');
  assert.equal(getStudioAudioForWord('סחבק'), '/audio/words/sahbak.mp3');
  assert.equal(getStudioAudioForWord('סַחְבָּק'), '/audio/words/sahbak.mp3');
  assert.equal(getStudioAudioForWord('פנצר'), '/audio/words/pancher.mp3');
  assert.equal(getStudioAudioForWord("פנצ'ר"), '/audio/words/pancher.mp3');
  assert.equal(getStudioAudioForWord("פַּנְצֶ'ר"), '/audio/words/pancher.mp3');
  assert.equal(getStudioAudioForWord('צימר'), '/audio/words/tzimer.mp3');
  assert.equal(getStudioAudioForWord('צִימֶר'), '/audio/words/tzimer.mp3');
  assert.equal(getStudioAudioForWord('טאבו'), '/audio/words/tabu.mp3');
  assert.equal(getStudioAudioForWord('טַאבּוּ'), '/audio/words/tabu.mp3');
  assert.equal(getStudioAudioForWord('סילבוס'), '/audio/words/syllabus.mp3');
  assert.equal(getStudioAudioForWord('סִילָבּוּס'), '/audio/words/syllabus.mp3');
  assert.equal(getStudioAudioForWord('צהל'), '/audio/words/zahal.mp3');
  assert.equal(getStudioAudioForWord('צה"ל'), '/audio/words/zahal.mp3');
  assert.equal(getStudioAudioForWord('צה״ל'), '/audio/words/zahal.mp3');
  assert.equal(getStudioAudioForWord('צַהַ"ל'), '/audio/words/zahal.mp3');
  assert.equal(getStudioAudioForWord('צַהַ״ל'), '/audio/words/zahal.mp3');
  assert.equal(getStudioAudioForWord('באסה'), '/audio/words/baasa.mp3');
  assert.equal(getStudioAudioForWord('בָּאסָה'), '/audio/words/baasa.mp3');
  assert.equal(getStudioAudioForWord('יאללה'), '/audio/words/yalla.mp3');
  assert.equal(getStudioAudioForWord('יַאלְלָה'), '/audio/words/yalla.mp3');
});

test('getStudioAudioForWord: Pealim human studio audio for Lesson 1 & core vocabulary (no phrase-collision wipeout)', () => {
  const { PEALIM_MASTER_LEXICON } = require('../src/lib/ulpanDictionary.ts');

  // מַיִם обязано возвращать живую запись диктора Pealim (Ма́йм), включая варианты со знаками препинания и двойным йодом
  const mayimPealimUrl = 'https://audio.pealim.com/v0/bv/bvwoq8yw5l76.mp3';
  assert.equal(getStudioAudioForWord('מים'), mayimPealimUrl);
  assert.equal(getStudioAudioForWord('מַיִם'), mayimPealimUrl);
  assert.equal(getStudioAudioForWord('מַיִם.'), mayimPealimUrl);
  assert.equal(getStudioAudioForWord('מים?'), mayimPealimUrl);
  assert.equal(getStudioAudioForWord('מַיִּים'), mayimPealimUrl);
  assert.equal(PEALIM_MASTER_LEXICON['מים']?.translation, 'вода', 'Phrase keys must never overwrite single-word translation of מים');

  // Ключевые слова первых уроков, которые ранее затирались многословными фразами в syncMasterLexicon()
  const coreWords = [
    ['שָׁלוֹם', 'https://audio.pealim.com/v0/1q/1qrki1b0xic16.mp3'],
    ['תּוֹדָה', 'https://audio.pealim.com/v0/ks/ks35c0ii3j3c.mp3'],
    ['בְּבַקָּשָׁה', 'https://audio.pealim.com/v0/1w/1w2r800q7lamd.mp3'],
    ['קָפֶה', 'https://audio.pealim.com/v0/1h/1ht818pklxpx9.mp3'],
    ['חָלָב', 'https://audio.pealim.com/v0/aj/ajialuffycyy.mp3'],
    ['חֶשְׁבּוֹן', 'https://audio.pealim.com/v0/1m/1m03ncsueg6lk.mp3'],
    ['סְלִיחָה', 'https://audio.pealim.com/v0/1l/1lbpgz0oiy0zw.mp3'],
    ['לְהִתְרָאוֹת', 'https://audio.pealim.com/v0/wm/wmoqwteukidj.mp3'],
    ['בַּיִת', 'https://audio.pealim.com/v0/b5/b54233n3284g.mp3'],
    ['לִרְצוֹת', 'https://audio.pealim.com/v0/1g/1gjugr28q4q8u.mp3'],
  ];
  for (const [word, expectedUrl] of coreWords) {
    assert.equal(getStudioAudioForWord(word), expectedUrl, `Must return Pealim human studio audio for ${word}`);
  }
});

test('getCuratedSentenceAudio: returns pre-rendered audio for all 9 slang sentences (R-24)', () => {
  assert.equal(getCuratedSentenceAudio('הַכֹּל סַבָּבָה, תּוֹדָה רַבָּה!'), '/audio/sentences/hakol_sababa.mp3');
  assert.equal(getCuratedSentenceAudio('הכל סבבה תודה רבה'), '/audio/sentences/hakol_sababa.mp3');

  assert.equal(getCuratedSentenceAudio('תַּכְלֶס, אַתָּה מַמָּשׁ צוֹדֵק.'), '/audio/sentences/tachles_tsodek.mp3');
  assert.equal(getCuratedSentenceAudio('תכלס אתה ממש צודק'), '/audio/sentences/tachles_tsodek.mp3');

  assert.equal(getCuratedSentenceAudio('אַף אֶחָד לֹא פְרָאיֶיר.'), '/audio/sentences/lo_fraier.mp3');
  assert.equal(getCuratedSentenceAudio('אף אחד לא פראייר'), '/audio/sentences/lo_fraier.mp3');

  assert.equal(getCuratedSentenceAudio('הוּא סַחְבָּק אֲמִתִּי שֶׁלָּנוּ.'), '/audio/sentences/sahbak_amiti.mp3');
  assert.equal(getCuratedSentenceAudio('הוא סחבק אמיתי שלנו'), '/audio/sentences/sahbak_amiti.mp3');

  assert.equal(getCuratedSentenceAudio("יֵשׁ לִי פַּנְצֶ'ר בָּאוֹטוֹ."), '/audio/sentences/pancher_baoto.mp3');
  assert.equal(getCuratedSentenceAudio('יש לי פנצר באוטו'), '/audio/sentences/pancher_baoto.mp3');

  assert.equal(getCuratedSentenceAudio('שָׂכַרְנוּ צִימֶר יָפֶה בַּצָּפוֹן.'), '/audio/sentences/tzimer_tzafon.mp3');
  assert.equal(getCuratedSentenceAudio('שכרנו צימר יפה בצפון'), '/audio/sentences/tzimer_tzafon.mp3');

  assert.equal(getCuratedSentenceAudio('הַדִּירָה כְּבָר רְשׁוּמָה בַּטַּאבּוּ.'), '/audio/sentences/tabu_dira.mp3');
  assert.equal(getCuratedSentenceAudio('הדירה כבר רשומה בטאבו'), '/audio/sentences/tabu_dira.mp3');

  assert.equal(getCuratedSentenceAudio('הַסִּילָבּוּס מְפוֹרָט מְאֹד הַשָּׁנָה.'), '/audio/sentences/syllabus_mevorat.mp3');
  assert.equal(getCuratedSentenceAudio('הסילבוס מפורט מאוד השנה'), '/audio/sentences/syllabus_mevorat.mp3');

  assert.equal(getCuratedSentenceAudio('צַהַ"ל מֵגֵן עַל הַמְּדִינָה.'), '/audio/sentences/zahal_megen.mp3');
  assert.equal(getCuratedSentenceAudio('צהל מגן על המדינה'), '/audio/sentences/zahal_megen.mp3');

  // Обычное предложение без сленга возвращает null (идёт в стандартный TTS)
  assert.equal(getCuratedSentenceAudio('שלום מה נשמע הבוקר'), null);
});

test('getStudioAudioForWord: homographs disambiguation (את - ат vs эт)', () => {
  const atAudioExpected = 'https://audio.pealim.com/v0/sv/sv6n9j9pyogt.mp3';
  const etAudioExpected = 'https://audio.pealim.com/v0/11/117v9h4zrv9ra.mp3';

  // 1. Урок 1: форма אַתְּ (шева + дагеш) обязана возвращать аутентичное аудио [ат]
  const atLessonAudio = getStudioAudioForWord('אַתְּ');
  assert.equal(atLessonAudio, atAudioExpected, 'אַתְּ (sheva + dagesh) must return studio audio for [ат]');

  // 2. Каталог Pealim: форма אַתְּ (дагеш + шева) обязана возвращать аутентичное аудио [ат]
  const atCatalogAudio = getStudioAudioForWord('אַתְּ');
  assert.equal(atCatalogAudio, atAudioExpected, 'אַתְּ (dagesh + sheva) must return studio audio for [ат]');

  // 3. Предлог אֶת (с сеголем) обязан возвращать студийное аудио [эт]
  const etVocalizedAudio = getStudioAudioForWord('אֶת');
  assert.equal(etVocalizedAudio, etAudioExpected, 'אֶת (with segol) must return studio audio for [эт]');

  // 4. Гарантируем, что [ат] и [эт] не равны друг другу
  assert.notEqual(atLessonAudio, etVocalizedAudio, '[ат] and [эт] audio must be different');
});

// R-17: speakHebrew передаёт speechRate в audio.playbackRate для студийных mp3 (Chirp 3 HD / Pealim)
test('speakHebrew: studio audio respects playbackRate from rate option (R-17)', async () => {
  const capturedRates = [];
  const originalAudio = global.Audio;
  const originalWindow = global.window;

  global.Audio = class {
    constructor(src) {
      this.src = src;
      this.playbackRate = 1.0; // браузерный дефолт
      this.onended = null;
      this.onerror = null;
    }
    play() {
      capturedRates.push(this.playbackRate);
      queueMicrotask(() => this.onended?.());
      return Promise.resolve();
    }
    pause() {}
  };

  global.window = {
    speechSynthesis: {
      speaking: false,
      pending: false,
      cancel() {},
      getVoices: () => [],
      speak() {
        assert.fail('Should not use TTS when studio audio is available');
      },
    },
  };

  try {
    // 1. Медленная скорость: rate=0.5 — для начинающих
    await speakHebrew('חתונה', { rate: 0.5 });
    assert.equal(capturedRates.length, 1, 'One audio element should have played');
    assert.equal(capturedRates[0], 0.5, 'playbackRate must be 0.5 when rate=0.5');

    // 2. Стандартная скорость: rate=0.7 (дефолт профиля)
    await speakHebrew('חתונה', { rate: 0.7 });
    assert.equal(capturedRates.length, 2);
    assert.equal(capturedRates[1], 0.7, 'playbackRate must be 0.7 when rate=0.7');

    // 3. Нормальная скорость: rate=1.0
    await speakHebrew('חתונה', { rate: 1.0 });
    assert.equal(capturedRates.length, 3);
    assert.equal(capturedRates[2], 1.0, 'playbackRate must be 1.0 when rate=1.0');

    // 4. Превышение верхней границы зажимается до 1.5
    await speakHebrew('חתונה', { rate: 2.5 });
    assert.equal(capturedRates.length, 4);
    assert.equal(capturedRates[3], 1.5, 'playbackRate must be clamped to 1.5 maximum');

    // 5. Нижняя граница зажимается до 0.5
    await speakHebrew('חתונה', { rate: 0.1 });
    assert.equal(capturedRates.length, 5);
    assert.equal(capturedRates[4], 0.5, 'playbackRate must be clamped to 0.5 minimum');

    stopSpeech();
  } finally {
    global.Audio = originalAudio;
    global.window = originalWindow;
    stopSpeech();
  }
});
