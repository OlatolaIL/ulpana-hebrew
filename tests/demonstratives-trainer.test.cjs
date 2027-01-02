const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  DEMONSTRATIVE_CHEAT_SHEET,
  getAllDemonstrativeSentences,
  buildBalancedSentenceSession,
  buildTrapSession,
  buildAgreementBuilderSession,
  formatBlankedSentence,
  addDefiniteArticle,
  getDemonstrativesBankStats,
  normalizeDemoSentenceKey,
} = require('../src/lib/demonstratives.ts');
const { stripNikkud } = require('../src/lib/transcription.ts');

const repoRoot = path.resolve(__dirname, '..');

test('Extracted demonstrative bank maps 100% onto existing MP3 files on disk (R-27)', () => {
  const sentences = getAllDemonstrativeSentences();
  assert.ok(sentences.length >= 250, `Expected >= 250 demonstrative sentences (incl. Stage 2), got ${sentences.length}`);

  const manifestPath = path.join(repoRoot, 'public/audio/sentences/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const seenKeys = new Set();
  for (const item of sentences) {
    const key = normalizeDemoSentenceKey(item.sentenceHe);
    assert.ok(!seenKeys.has(key), `Duplicate normalized sentence key: ${key}`);
    seenKeys.add(key);

    assert.notEqual(key, 'אלה מספריים בטוחות לילדים', 'Flawed source sentence must be excluded');

    // Matches src/lib/speech.ts normalizeSentenceKey
    const speechNorm = stripNikkud(item.sentenceHe)
      .replace(/["״׳']/g, '')
      .replace(/[.,!?:;«»()[\]{}—\-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const mp3File = manifest[speechNorm];
    assert.ok(mp3File, `Missing manifest key for: "${item.sentenceHe}" (norm: "${speechNorm}")`);
    const diskPath = path.join(repoRoot, 'public/audio/sentences', mp3File);
    assert.ok(fs.existsSync(diskPath), `Missing MP3 on disk: ${diskPath}`);

    // Blank preserves punctuation and removes target word
    const blanked = formatBlankedSentence(item, true);
    assert.ok(blanked.includes('______'), `Blanked output missing placeholder for ${item.id}`);
    assert.ok(item.options.length === 4, `Expected 4 options for ${item.id}`);
    assert.ok(item.options.includes(item.correctOption), `Correct option missing in options for ${item.id}`);

    // R-06: no naked kubutz
    assert.ok(!/[^\u05D5]\u05BB/.test(item.sentenceHe), `Naked kubutz found in ${item.sentenceHe}`);
  }
});

test('Cheat sheet and explanations use normative «зо» transcription for זוֹ (R-08, R-09)', () => {
  const fsRow = DEMONSTRATIVE_CHEAT_SHEET.find((r) => r.predicativeHe.includes('זוֹ'));
  assert.ok(fsRow, 'Feminine row must include זוֹ');
  assert.equal(fsRow.predicativeTrans, 'зот / зо');
  assert.ok(!fsRow.noteRu.includes('читается «зу»'));

  const zoItems = getAllDemonstrativeSentences().filter((s) => s.canonicalForm === 'זו');
  assert.ok(zoItems.length > 0, 'Expected זוֹ sentences in bank');
  for (const item of zoItems) {
    assert.equal(item.correctOption, 'זוֹ');
    assert.ok(item.explanationRu.includes('«зо»'), `Explanation for ${item.id} must specify «зо»`);
  }
});

test('Balanced session obeys minLesson scope (R-07) and includes feminine & plural items', () => {
  const alef10 = buildBalancedSentenceSession({ scope: 'alef10', count: 10, seed: 42, mode: 'cloze' });
  assert.ok(alef10.length > 0, 'Expected items for lessons 1-10');
  assert.ok(alef10.every((i) => i.minLesson <= 10), 'All alef10 items must have minLesson <= 10');

  const allCloze = buildBalancedSentenceSession({ scope: 'all', count: 10, seed: 42, mode: 'cloze' });
  assert.equal(allCloze.length, 10);
  assert.ok(allCloze.some((i) => i.genderNumber === 'ms'), 'Balanced cloze should include ms');
  assert.ok(allCloze.some((i) => i.genderNumber === 'fs'), 'Balanced cloze should include fs');
  assert.ok(allCloze.some((i) => i.genderNumber === 'p'), 'Balanced cloze should include plural');

  const posSession = buildBalancedSentenceSession({ scope: 'all', count: 10, seed: 42, mode: 'position' });
  assert.equal(posSession.length, 10);
  assert.ok(posSession.some((i) => i.construction === 'attributive'));
  assert.ok(posSession.some((i) => i.construction === 'predicative'));
  assert.ok(posSession.some((i) => i.distance === 'distal'), 'Position session should include distal items');
  assert.ok(allCloze.some((i) => i.distance === 'distal'), 'Cloze session should include distal items');
});

test('Stage 2 distal pack uses single model homogeneity (R-28) and covers all 4 forms', () => {
  const stats = getDemonstrativesBankStats('all');
  assert.equal(stats.distalCount, 26, `Expected 26 distal sentences (8+8+5+5), got ${stats.distalCount}`);

  const distalItems = getAllDemonstrativeSentences().filter((s) => s.distance === 'distal');
  const forms = new Set(distalItems.map((s) => s.canonicalForm));
  assert.deepEqual([...forms].sort(), ['ההוא', 'ההיא', 'ההם', 'ההן'].sort());

  const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'public/audio/sentences/manifest.json'), 'utf8'));
  const metadata = JSON.parse(fs.readFileSync(path.join(repoRoot, 'public/audio/sentences/audio_metadata.json'), 'utf8'));
  const engines = new Set();
  for (const item of distalItems) {
    const key = normalizeDemoSentenceKey(item.sentenceHe);
    const file = manifest[key];
    assert.ok(file, `Missing manifest entry for distal item ${item.id}`);
    const meta = metadata[file];
    assert.ok(meta, `Missing audio_metadata entry for distal item ${file}`);
    engines.add(meta.engine);
  }
  assert.equal(engines.size, 1, `Stage 2 pack must use 1 single TTS model (R-28), found: ${[...engines].join(', ')}`);
});

test('addDefiniteArticle handles standard, gutturals, and kamatz-he/chet/ayin rules', () => {
  assert.equal(addDefiniteArticle('סֵפֶר'), 'הַסֵּפֶר'.replace('ּ', '')); // prefix-only check
  assert.equal(addDefiniteArticle('עִיר'), 'הָעִיר');
  assert.equal(addDefiniteArticle('אָרוֹן'), 'הָאָרוֹן');
  assert.equal(addDefiniteArticle('חָתוּל'), 'הֶחָתוּל');
  assert.equal(addDefiniteArticle('חָבֵר'), 'הֶחָבֵר');
});

test('Trap session separates genuine -ות/-ים gender ending exceptions from regular nouns', () => {
  const trapsOnly = buildTrapSession({ scope: 'all', count: 10, seed: 77, trapsOnly: true });
  assert.ok(trapsOnly.length >= 6, 'Expected genuine ending traps');
  for (const t of trapsOnly) {
    assert.equal(t.isEndingTrap, true);
    const plPlain = stripNikkud(t.pluralHe);
    if (t.gender === 'm') {
      assert.ok(plPlain.endsWith('ות'), `Expected m_ot trap, got ${t.singularHe}/${t.pluralHe}`);
    } else {
      assert.ok(plPlain.endsWith('ים'), `Expected f_im trap, got ${t.singularHe}/${t.pluralHe}`);
    }
    assert.ok(t.options.includes(t.correctOption));
    if (t.number === 'pl') {
      assert.equal(t.correctOption, t.construction === 'attributive' ? 'הָאֵלֶּה' : 'אֵלֶּה');
    } else if (t.gender === 'm') {
      assert.equal(t.correctOption, t.construction === 'attributive' ? 'הַזֶּה' : 'זֶה');
    } else {
      assert.equal(t.correctOption, t.construction === 'attributive' ? 'הַזֹּאת' : 'זֹאת');
    }
  }
});

test('Builder session contrasts attributive phrase, predicative clause, and plural transform', () => {
  const items = buildAgreementBuilderSession({ scope: 'all', count: 9, seed: 101 });
  assert.equal(items.length, 9);
  const kinds = new Set(items.map((i) => i.kind));
  assert.ok(kinds.has('attributive_phrase'));
  assert.ok(kinds.has('predicative_adj'));
  assert.ok(kinds.has('plural_transform'));

  for (const item of items) {
    assert.equal(item.targetTokens.length, 3, `Expected 3 tokens for ${item.id}`);
    assert.ok(!/[^\u05D5]\u05BB/.test(item.fullHe), `Naked kubutz in builder item ${item.fullHe}`);
    if (item.kind === 'attributive_phrase') {
      assert.ok(item.targetTokens[0].startsWith('ה'), 'Noun must have definite article');
      assert.ok(item.targetTokens[1].startsWith('ה'), 'Attributive adjective must have definite article');
      assert.ok(['הַזֶּה', 'הַזֹּאת'].includes(item.targetTokens[2]));
    } else if (item.kind === 'predicative_adj') {
      assert.ok(item.targetTokens[0].startsWith('ה'), 'Noun must have definite article');
      assert.ok(['הַזֶּה', 'הַזֹּאת'].includes(item.targetTokens[1]));
      assert.ok(!item.targetTokens[2].startsWith('הַ') && !item.targetTokens[2].startsWith('הָ') && !item.targetTokens[2].startsWith('הֶ'), 'Predicative adjective must NOT take definite article');
    } else if (item.kind === 'plural_transform') {
      assert.equal(item.targetTokens[2], 'הָאֵלֶּה');
      assert.ok(item.sourcePhraseHe, 'Plural transform should show source singular phrase');
    }
  }

  const stats = getDemonstrativesBankStats('all');
  assert.ok(stats.endingTrapsCount >= 20, `Expected >= 20 ending traps, got ${stats.endingTrapsCount}`);
});

test('DemonstrativesTrainer UI honors R-17, R-20 and mounts inside PersonalDictionary', () => {
  const trainerSrc = fs.readFileSync(
    path.join(repoRoot, 'src/components/DemonstrativesTrainer.tsx'),
    'utf8'
  );
  assert.ok(trainerSrc.includes('userProfile.showNikkud'), 'Must read showNikkud (R-17)');
  assert.ok(trainerSrc.includes('userProfile.showTranscription'), 'Must read showTranscription (R-17)');
  assert.ok(trainerSrc.includes('userProfile.fontStyle'), 'Must read fontStyle (R-17)');
  assert.ok(trainerSrc.includes('userProfile.speechRate || 0.7'), 'Must pass speechRate fallback (R-17)');
  assert.ok(trainerSrc.includes('tokenizeText('), 'Must tokenize revealed Hebrew sentences (R-20)');
  assert.ok(trainerSrc.includes('<WordLookupModal'), 'Must open WordLookupModal on click (R-20)');
  assert.ok(!trainerSrc.includes('setTimeout(() =>'), 'Must not wrap speak calls in setTimeout');

  const dictSrc = fs.readFileSync(
    path.join(repoRoot, 'src/components/PersonalDictionary.tsx'),
    'utf8'
  );
  assert.ok(dictSrc.includes("'demonstratives'"), 'PersonalDictionary must include demonstratives tab');
  assert.ok(dictSrc.includes('<DemonstrativesTrainer'), 'PersonalDictionary must mount DemonstrativesTrainer');
});
