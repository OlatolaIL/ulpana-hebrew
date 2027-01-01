/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const repoRoot = path.join(__dirname, '..');
const dictPath = path.join(repoRoot, 'src/data/pealimMasterDictionary.json');
const dbPath = path.join(repoRoot, 'src/lib/verbConjugations/database.ts');

test('pealimMasterDictionary.json has no artifact spaces in single words and root ש-א-ר', () => {
  assert.ok(fs.existsSync(dictPath), 'pealimMasterDictionary.json must exist');
  const dict = JSON.parse(fs.readFileSync(dictPath, 'utf8'));

  // Test root ש-א-ר specific words from user report
  const lehashir = dict['להשאיר'];
  assert.ok(lehashir, 'Word להשאיר must exist in master dictionary');
  assert.equal(lehashir.transcription, 'леhашъир');

  const rfHisharut = lehashir.rootFamily?.find((w) => w.hebrewPlain === 'הישארות');
  assert.ok(rfHisharut, 'הישארות must exist in root family of להשאיר');
  assert.equal(rfHisharut.transcription, 'hишаарут');

  const rfShear = lehashir.rootFamily?.find((w) => w.hebrewPlain === 'שאר');
  assert.ok(rfShear, 'שאר must exist in root family of להשאיר');
  assert.equal(rfShear.transcription, 'шеар');

  const rfSheerit = lehashir.rootFamily?.find((w) => w.hebrewPlain === 'שארית');
  assert.ok(rfSheerit, 'שארית must exist in root family of להשאיר');
  assert.equal(rfSheerit.transcription, 'шеэрит');

  const rfLehishaer = lehashir.rootFamily?.find((w) => w.hebrewPlain === 'להישאר');
  assert.ok(rfLehishaer, 'להישאר must exist in root family of להשאיר');
  assert.equal(rfLehishaer.transcription, 'леhишаэр');

  // Verify verb conjugations for להישאר
  const lehishaer = dict['להישאר'];
  assert.ok(lehishaer, 'Word להישאר must exist in master dictionary');
  assert.ok(lehishaer.conjugation?.present, 'Present tense forms must exist');
  const nishar = lehishaer.conjugation.present.find((p) => p.hebrew === 'נִשְׁאָר');
  assert.ok(nishar, 'Form נִשְׁאָר must exist');
  assert.equal(nishar.transcription, 'нишъар');

  const nisheret = lehishaer.conjugation.present.find((p) => p.hebrew === 'נִשְׁאֶרֶת');
  assert.ok(nisheret, 'Form נִשְׁאֶרֶת must exist');
  assert.equal(nisheret.transcription, 'нишъэрет');
});

test('verbConjugations/database.ts contains clean transcriptions without artifact spaces', () => {
  assert.ok(fs.existsSync(dbPath), 'database.ts must exist');
  const content = fs.readFileSync(dbPath, 'utf8');

  // Must not contain broken artifact fragments
  assert.ok(!content.includes('"hишаар у т"'), 'Must not contain "hишаар у т"');
  assert.ok(!content.includes('"ше а р"'), 'Must not contain "ше а р"');
  assert.ok(!content.includes('"леhашъ и р"'), 'Must not contain "леhашъ и р"');
  assert.ok(!content.includes('"шеэр и т"'), 'Must not contain "шеэр и т"');
  assert.ok(!content.includes('"нишъ а р"'), 'Must not contain "нишъ а р"');
  assert.ok(!content.includes('"нишъ э рет"'), 'Must not contain "нишъ э рет"');

  // Must contain normalized clean transcriptions
  assert.ok(content.includes('"hишаарут"'), 'Must contain "hишаарут"');
  assert.ok(content.includes('"шеар"'), 'Must contain "шеар"');
  assert.ok(content.includes('"леhашъир"'), 'Must contain "леhашъир"');
  assert.ok(content.includes('"шеэрит"'), 'Must contain "шеэрит"');
  assert.ok(content.includes('"нишъар"'), 'Must contain "нишъар"');
  assert.ok(content.includes('"нишъэрет"'), 'Must contain "нишъэрет"');
});

test('fetch_pealim_dictionary.cjs parses new Pealim HTML strings without inserting spaces', () => {
  const scriptContent = fs.readFileSync(path.join(repoRoot, 'scripts/fetch_pealim_dictionary.cjs'), 'utf8');
  const fnMatch = scriptContent.match(/function pealimTransToCyrillic[\s\S]*?\n\}/);
  assert.ok(fnMatch, 'pealimTransToCyrillic must be defined');
  const pealimTransToCyrillic = new Function('text', fnMatch[0] + '; return pealimTransToCyrillic(text);');

  const testCases = [
    { html: 'hишаар<b>у</b>т', expected: 'hишаарут' },
    { html: 'ше<b>а</b>р', expected: 'шеар' },
    { html: 'леhашъ<b>и</b>р', expected: 'леhашъир' },
    { html: 'шеэр<b>и</b>т', expected: 'шеэрит' },
    { html: 'нишъ<b>а</b>р', expected: 'нишъар' },
    { html: 'нишъ<b>э</b>рет', expected: 'нишъэрет' },
    { html: 'нишъар<b>и</b>м', expected: 'нишъарим' },
    { html: 'hамлац<b>а</b>', expected: 'hамлаца' },
    { html: 'б<b>е</b>йт с<b>е</b>фер', expected: 'бейт сефер' }
  ];

  for (const tc of testCases) {
    assert.equal(pealimTransToCyrillic(tc.html), tc.expected);
  }
});

test('verbConjugations/database.ts preserves modern ktiv male homonyms and pealimPath', () => {
  assert.ok(fs.existsSync(dbPath), 'database.ts must exist');
  const content = fs.readFileSync(dbPath, 'utf8');

  const mustMatch = [
    ['לשבת', 'לָשֶׁבֶת', 'יוֹשֵׁב', '/ru/dict/9-lashevet/'],
    ['לשבות', 'לִשְׁבֹּת', 'שׁוֹבֵת', '/ru/dict/2139-lishbot/'],
    ['לשלם', 'לְשַׁלֵּם', 'מְשַׁלֵּם'],
    ['לקבל', 'לְקַבֵּל', 'מְקַבֵּל'],
    ['לבשל', 'לְבַשֵּׁל', 'מְבַשֵּׁל'],
    ['לשחק', 'לְשַׂחֵק', 'מְשַׂחֵק'],
    ['לספר', 'לְסַפֵּר', 'מְסַפֵּר'],
    ['לספור', 'לִסְפֹּר', 'סוֹפֵר'],
    ['לחשוב', 'לַחְשֹׁב', 'חוֹשֵׁב'],
    ['לחשב', 'לְחַשֵּׁב', 'מְחַשֵּׁב'],
    ['לשמור', 'לִשְׁמֹר', 'שׁוֹמֵר'],
    ['ללמוד', 'לִלְמֹד', 'לוֹמֵד'],
    ['לפתוח', 'לִפְתֹּחַ', 'פּוֹתֵחַ'],
    ['לשמוח', 'לִשְׂמֹחַ', 'שָׂמֵחַ'],
  ];

  for (const [key, expectedInf, expectedPresent, expectedPath] of mustMatch) {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const blockMatch = content.match(new RegExp(`^  "${escapedKey}": \\{[\\s\\S]*?^  \\},`, 'm'));
    assert.ok(blockMatch, `Key "${key}" must exist in database.ts`);
    const block = blockMatch[0];
    assert.ok(
      block.includes(`"hebrew":${JSON.stringify(expectedInf)}`),
      `Key "${key}" must point to infinitive ${expectedInf}, got: ${block.slice(0, 180)}`
    );
    assert.ok(
      block.includes(`"hebrew":${JSON.stringify(expectedPresent)}`),
      `Key "${key}" must contain present form ${expectedPresent}`
    );
    if (expectedPath) {
      assert.ok(
        block.includes(`pealimPath: ${JSON.stringify(expectedPath)}`),
        `Key "${key}" must include pealimPath ${expectedPath}`
      );
    }
  }
});

test('R-08: לומר top-3 rootFamily words are semantically relevant (not loanwords אָמִיר / אֶמִירוּת)', () => {
  const dict = JSON.parse(fs.readFileSync(dictPath, 'utf8'));
  const lomar = dict['לומר'];
  assert.ok(lomar && Array.isArray(lomar.rootFamily), 'לומר must have rootFamily in master dictionary');
  const top3Dict = lomar.rootFamily.filter((w) => w.partOfSpeech !== 'verb').slice(0, 3).map((w) => w.hebrewPlain);
  assert.deepEqual(top3Dict, ['אמור', 'כלומר', 'מאמר']);

  const dbContent = fs.readFileSync(dbPath, 'utf8');
  const lomarBlock = dbContent.match(/^  "לומר": \{[\s\S]*?^  \},/m);
  assert.ok(lomarBlock, 'Key "לומר" must exist in database.ts');
  const rfMatch = lomarBlock[0].match(/rootFamily: (\[[\s\S]*?\])/);
  assert.ok(rfMatch, 'לומר must have rootFamily in database.ts');
  const rfDb = JSON.parse(rfMatch[1]);
  const top3Db = rfDb.filter((w) => w.partOfSpeech !== 'verb').slice(0, 3).map((w) => w.hebrewPlain);
  assert.deepEqual(top3Db, ['אמור', 'כלומר', 'מאמר']);
});

test('R-08: Core verb deck rootFamily has no parser junk, Spanish text, or dupes and promotes primary words', () => {
  const dbContent = fs.readFileSync(dbPath, 'utf8');
  assert.ok(!dbContent.includes('extradición'), 'database.ts must not contain Spanish text "extradición"');

  const getRf = (key) => {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const block = dbContent.match(new RegExp(`^  "${escaped}": \\{[\\s\\S]*?^  \\},`, 'm'));
    assert.ok(block, `Key "${key}" must exist in database.ts`);
    const rfMatch = block[0].match(/rootFamily: (\[[\s\S]*?\])/);
    assert.ok(rfMatch, `Key "${key}" must have rootFamily in database.ts`);
    return JSON.parse(rfMatch[1]);
  };

  // Top-1 curated words check
  const expectedFirst = [
    ['לעבוד', 'עבודה'],
    ['להתלונן', 'תלונה'],
    ['להתפלל', 'תפילה'],
    ['לקבל', 'קבלה'],
    ['לישון', 'שינה'],
    ['לנוח', 'מנוחה'],
    ['לספר', 'סיפור'],
    ['לשאול', 'שאלה'],
    ['לנסוע', 'נסיעה'],
    ['להבין', 'הבנה'],
    ['לקום', 'מקום'],
    ['לשבת', 'ישיבה'],
    ['לשלם', 'תשלום'],
    ['לדבר', 'דיבור'],
    ['לגור', 'דירה'],
    ['למכור', 'מכירה'],
    ['לרוץ', 'ריצה'],
    ['לשנות', 'שינוי'],
    ['לנסות', 'ניסיון'],
    ['להיכנס', 'כניסה'],
    ['להיפרד', 'פרידה'],
    ['לסגור', 'סגור'],
    ['לפתוח', 'פתוח'],
    ['לשמור', 'שמירה'],
    ['להתקשר', 'קשר'],
    ['לעבור', 'מעבר'],
    ['לקנות', 'קנייה'],
  ];

  for (const [verb, expectedTop1] of expectedFirst) {
    const rf = getRf(verb);
    const nonVerbs = rf.filter((w) => w.partOfSpeech !== 'verb');
    assert.equal(nonVerbs[0]?.hebrewPlain, expectedTop1, `${verb} top-1 non-verb should be ${expectedTop1}, got ${nonVerbs[0]?.hebrewPlain}`);
    const plains = rf.map((w) => w.hebrewPlain);
    assert.equal(new Set(plains).size, plains.length, `${verb} rootFamily must not have duplicates`);
  }

  // Parser junk must be absent
  assert.ok(!getRf('לעבור').some((w) => w.hebrewPlain === 'אוניברסיטה'), 'לעבור must not include אוניברסיטה');
  assert.ok(!getRf('לטוס').some((w) => w.hebrewPlain === 'רימון'), 'לטוס must not include רימון');
  assert.ok(!getRf('להתלונן').some((w) => w.hebrewPlain === 'מלונה'), 'להתלונן must not include מלונה');
  assert.ok(!getRf('להתפלל').some((w) => w.hebrewPlain === 'פלילי'), 'להתפלל must not include פלילי');
});

