/**
 * Pure demonstratives (כִּנּוּיֵי רֶמֶז) data & exercise engine.
 *
 * Reuses existing SSOT datasets without duplicating sentences or audio (R-01, R-27):
 *  - NOUN_DRILLS_DATA (1 539 nouns + 169 demonstrative MP3 sentences + gender/plural exceptions)
 *  - ADJECTIVE_DRILLS_DATA (74 adjectives with full 4-form ms/fs/mp/fp grids + 28 MP3 sentences)
 *  - VERB_SENTENCES_DATA (17 demonstrative MP3 sentences)
 *  - PREPOSITION_DRILLS_DATA (2 demonstrative MP3 sentences)
 *  - MOM_DRILLS_DATA (1 demonstrative MP3 sentence)
 *
 * Orthography & pedagogy invariants:
 *  - R-04/R-05/R-06: modern כתיב מלא, no archaic naked kubutz.
 *  - R-07: strict minLesson filtering by user scope.
 *  - R-08/R-09: זוֹ is transcribed as «зо» (never «зу»); gender/number agreement verified.
 */

import { NOUN_DRILLS_DATA } from '@/data/drills/nounDrillsData';
import { ADJECTIVE_DRILLS_DATA } from '@/data/drills/adjectiveDrillsData';
import { PREPOSITION_DRILLS_DATA } from '@/data/drills/prepositionDrillsData';
import { MOM_DRILLS_DATA } from '@/data/drills/momDrillsData';
import { VERB_SENTENCES_DATA } from '@/data/verbSentencesData';
import { STAGE2_DEMONSTRATIVE_SENTENCES } from '@/data/drills/demonstrativeSentencesData';
import { stripNikkud } from '@/lib/transcription';

export type DemonstrativeCanonicalForm =
  | 'זה'
  | 'זאת'
  | 'זו'
  | 'אלה'
  | 'הזה'
  | 'הזאת'
  | 'האלה'
  | 'ההוא'
  | 'ההיא'
  | 'ההם'
  | 'ההן';

export type DemonstrativeConstruction = 'predicative' | 'attributive';
export type DemonstrativeDistance = 'proximal' | 'distal';
export type DemonstrativeGenderNumber = 'ms' | 'fs' | 'p';
export type DemonstrativeLevelScope = 'alef10' | 'alef25' | 'all';
export type DemonstrativeSource = 'noun' | 'adjective' | 'verb' | 'preposition' | 'mom' | 'demonstrative';
export type DemonstrativeSessionMode = 'cloze' | 'position';

export interface DemonstrativeSentenceItem {
  id: string;
  source: DemonstrativeSource;
  sentenceHe: string;
  sentencePlain: string;
  sentenceTranscription: string;
  sentenceRu: string;
  targetWord: string;
  targetTokenIndex: number;
  targetTokenRaw: string;
  targetDisplayHe: string;
  canonicalForm: DemonstrativeCanonicalForm;
  construction: DemonstrativeConstruction;
  distance: DemonstrativeDistance;
  genderNumber: DemonstrativeGenderNumber;
  hasFusedPreposition: boolean;
  minLesson: number;
  lessonTheme: string;
  options: string[];
  correctOption: string;
  explanationRu: string;
}

export interface TrapDrillItem {
  id: string;
  singularHe: string;
  pluralHe: string;
  gender: 'm' | 'f';
  number: 'sg' | 'pl';
  isEndingTrap: boolean;
  trapKind: 'm_ot' | 'f_im' | 'regular_m' | 'regular_f' | 'plural_m' | 'plural_f';
  translationRu: string;
  construction: DemonstrativeConstruction;
  promptHe: string;
  promptPlain: string;
  blankPosition: 'before' | 'after';
  options: string[];
  correctOption: string;
  answerHe: string;
  answerPlain: string;
  explanationRu: string;
  minLesson: number;
}

export interface BuilderDrillItem {
  id: string;
  kind: 'attributive_phrase' | 'predicative_adj' | 'plural_transform';
  promptRu: string;
  sourcePhraseHe?: string;
  sourcePhrasePlain?: string;
  hintRu: string;
  construction: DemonstrativeConstruction;
  genderNumber: DemonstrativeGenderNumber;
  targetTokens: string[];
  distractorTokens: string[];
  fullHe: string;
  fullPlain: string;
  fullRu: string;
  explanationRu: string;
  minLesson: number;
}

export interface DemonstrativesBankStats {
  totalSentences: number;
  predicativeCount: number;
  attributiveCount: number;
  distalCount: number;
  msCount: number;
  fsCount: number;
  pluralCount: number;
  cleanNounsCount: number;
  endingTrapsCount: number;
  mOtTrapsCount: number;
  fImTrapsCount: number;
}

export interface DemonstrativeCheatRow {
  label: string;
  predicativeHe: string;
  predicativeTrans: string;
  attributiveHe: string;
  attributiveTrans: string;
  distalHe: string;
  distalTrans: string;
  noteRu: string;
}

export const DEMONSTRATIVE_CHEAT_SHEET: DemonstrativeCheatRow[] = [
  {
    label: 'Мужской род (ед.ч.)',
    predicativeHe: 'זֶה',
    predicativeTrans: 'зэ',
    attributiveHe: 'הַ... הַזֶּה',
    attributiveTrans: 'hа-... hа-зэ́',
    distalHe: 'הַ... הַהוּא',
    distalTrans: 'hа-... hа-hу',
    noteRu: '«Это книга» — זֶה סֵפֶר. «Эта книга» — הַסֵּפֶר הַזֶּה.',
  },
  {
    label: 'Женский род (ед.ч.)',
    predicativeHe: 'זֹאת / זוֹ',
    predicativeTrans: 'зот / зо',
    attributiveHe: 'הַ... הַזֹּאת',
    attributiveTrans: 'hа-... hа-зо́т',
    distalHe: 'הַ... הַהִיא',
    distalTrans: 'hа-... hа-hи',
    noteRu: 'В современном иврите זוֹ читается «зо» (не «зу»!) и равно זֹאת.',
  },
  {
    label: 'Множественное (м. и ж.)',
    predicativeHe: 'אֵלֶּה',
    predicativeTrans: 'э́ле',
    attributiveHe: 'הַ... הָאֵלֶּה',
    attributiveTrans: 'hа-... hа-э́ле',
    distalHe: 'הַ... הַהֵם / הַהֵן',
    distalTrans: 'hа-... hа-hэ́м / hа-hэ́н',
    noteRu: 'אֵלֶּה и הָאֵלֶּה общие для обоих родов — даже для исключений (-ות / -ים).',
  },
];

const DEMO_META: Record<
  string,
  {
    canonicalForm: DemonstrativeCanonicalForm;
    displayHe: string;
    construction: DemonstrativeConstruction;
    distance: DemonstrativeDistance;
    genderNumber: DemonstrativeGenderNumber;
  }
> = {
  זה: { canonicalForm: 'זה', displayHe: 'זֶה', construction: 'predicative', distance: 'proximal', genderNumber: 'ms' },
  זאת: { canonicalForm: 'זאת', displayHe: 'זֹאת', construction: 'predicative', distance: 'proximal', genderNumber: 'fs' },
  זו: { canonicalForm: 'זו', displayHe: 'זוֹ', construction: 'predicative', distance: 'proximal', genderNumber: 'fs' },
  אלה: { canonicalForm: 'אלה', displayHe: 'אֵלֶּה', construction: 'predicative', distance: 'proximal', genderNumber: 'p' },
  אלו: { canonicalForm: 'אלה', displayHe: 'אֵלֶּה', construction: 'predicative', distance: 'proximal', genderNumber: 'p' },
  הזה: { canonicalForm: 'הזה', displayHe: 'הַזֶּה', construction: 'attributive', distance: 'proximal', genderNumber: 'ms' },
  הזאת: { canonicalForm: 'הזאת', displayHe: 'הַזֹּאת', construction: 'attributive', distance: 'proximal', genderNumber: 'fs' },
  הזו: { canonicalForm: 'הזאת', displayHe: 'הַזֹּאת', construction: 'attributive', distance: 'proximal', genderNumber: 'fs' },
  האלה: { canonicalForm: 'האלה', displayHe: 'הָאֵלֶּה', construction: 'attributive', distance: 'proximal', genderNumber: 'p' },
  האלו: { canonicalForm: 'האלה', displayHe: 'הָאֵלֶּה', construction: 'attributive', distance: 'proximal', genderNumber: 'p' },
  ההוא: { canonicalForm: 'ההוא', displayHe: 'הַהוּא', construction: 'attributive', distance: 'distal', genderNumber: 'ms' },
  ההיא: { canonicalForm: 'ההיא', displayHe: 'הַהִיא', construction: 'attributive', distance: 'distal', genderNumber: 'fs' },
  ההם: { canonicalForm: 'ההם', displayHe: 'הַהֵם', construction: 'attributive', distance: 'distal', genderNumber: 'p' },
  ההן: { canonicalForm: 'ההן', displayHe: 'הַהֵן', construction: 'attributive', distance: 'distal', genderNumber: 'p' },
};

// Sentences with known normative mismatches in source datasets (kept out of trainer drills).
const EXCLUDED_SENTENCE_KEYS = new Set<string>([
  'אלה מספריים בטוחות לילדים',
]);

export function normalizeDemoSentenceKey(sentence: string): string {
  return stripNikkud(sentence)
    .replace(/["״׳']/g, '')
    .replace(/[.,!?:;«»()[\]{}—–\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTokenPlain(raw: string): string {
  return stripNikkud(raw)
    .replace(/^[.,!?;:"'״׳()[\]{}—–\-]+|[.,!?;:"'״׳()[\]{}—–\-]+$/g, '')
    .trim();
}

function extractTokenPunctuation(raw: string): { leading: string; core: string; trailing: string } {
  const match = raw.match(/^([.,!?;:"'״׳()[\]{}—–\-]*)(.*?)([.,!?;:"'״׳()[\]{}—–\-]*)$/);
  if (!match) return { leading: '', core: raw, trailing: '' };
  return { leading: match[1] || '', core: match[2] || raw, trailing: match[3] || '' };
}

export function getScopeMaxLesson(scope: DemonstrativeLevelScope): number {
  if (scope === 'alef10') return 10;
  if (scope === 'alef25') return 25;
  return 100;
}

/**
 * Adds definite article הַ / הָ / הֶ to an indefinite Hebrew noun.
 * Keeps modern כתיב מלא intact and avoids breaking already-vocalized roots.
 */
export function addDefiniteArticle(word: string): string {
  const trimmed = (word || '').trim();
  if (!trimmed) return trimmed;
  // Take first letter and any immediate vowel marks belonging to it
  const firstLetter = trimmed[0];
  const restMarksMatch = trimmed.slice(1).match(/^[\u0591-\u05C7]*/);
  const firstMarks = restMarksMatch ? restMarksMatch[0] : '';

  // Before unaccented kamatz on ה, ח, ע -> הֶ (e.g. חָתוּל -> הֶחָתוּל, חָבֵר -> הֶחָבֵר)
  const hasKamatz = firstMarks.includes('\u05B8');
  if ((firstLetter === 'ח' || firstLetter === 'ה' || firstLetter === 'ע') && hasKamatz) {
    return `הֶ${trimmed}`;
  }
  // Before gutturals א, ע, ר -> הָ
  if (firstLetter === 'א' || firstLetter === 'ע' || firstLetter === 'ר') {
    return `הָ${trimmed}`;
  }
  // Standard definite article
  return `הַ${trimmed}`;
}

function seededRandom(seed: number): () => number {
  let s = Math.floor(Math.abs(seed)) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function detectFusedPreposition(tokens: string[], demoIdx: number): boolean {
  if (demoIdx <= 0) return false;
  const prev = tokens[demoIdx - 1] || '';
  const prevPlain = cleanTokenPlain(prev);
  // Preposition + article fusion in vocalized Hebrew: בַּ/בָּ/בֶּ, לַ/לָּ/לֶּ, כַּ/כָּ, מֵהַ/מֵהָ
  if (/^[בלכ][\u05BC\u0591-\u05C7]*[\u05B7\u05B8\u05B6]/.test(prev)) return true;
  if (prev.startsWith('מֵה')) return true;
  if (prevPlain.startsWith('מה') && prevPlain.length >= 4) return true;
  return false;
}

function buildSentenceExplanation(
  meta: {
    canonicalForm: DemonstrativeCanonicalForm;
    displayHe: string;
    construction: DemonstrativeConstruction;
    distance: DemonstrativeDistance;
    genderNumber: DemonstrativeGenderNumber;
  },
  prevWordHe: string | undefined,
  hasFusedPreposition: boolean
): string {
  if (meta.distance === 'distal') {
    const prepNote = hasFusedPreposition && prevWordHe
      ? ` Предлог перед «${prevWordHe}» уже содержит הַ (בַּ / לַ / מֵהַ), поэтому дальнее указательное тоже с הַ.`
      : '';
    if (meta.canonicalForm === 'ההוא') {
      return `Дальнее указательное הַהוּא («тот» — м.р. ед.ч.): строится из הַ + личное местоимение הוּא («он»).${prepNote}`;
    }
    if (meta.canonicalForm === 'ההיא') {
      return `Дальнее указательное הַהִיא («та» — ж.р. ед.ч.): строится из הַ + личное местоимение הִיא («она»).${prepNote}`;
    }
    if (meta.canonicalForm === 'ההם') {
      return `Дальнее указательное הַהֵם («те» — м.р. мн.ч.): строится из הַ + הֵם («они» м.р.). Даже для исключений на -ות (שׁוּלְחָנוֹת, חַלּוֹנוֹת) выбирается הַהֵם!${prepNote}`;
    }
    return `Дальнее указательное הַהֵן («те» — ж.р. мн.ч.): строится из הַ + הֵן («они» ж.р.). Даже для исключений на -ים (עָרִים, בֵּיצִים) выбирается הַהֵן!${prepNote}`;
  }

  const gnLabel =
    meta.genderNumber === 'ms'
      ? 'мужского рода ед.ч.'
      : meta.genderNumber === 'fs'
      ? 'женского рода ед.ч.'
      : 'множественного числа (единая форма для м. и ж. рода)';

  if (meta.construction === 'attributive') {
    const prepNote = hasFusedPreposition && prevWordHe
      ? ` Предлог перед «${prevWordHe}» уже содержит скрытый артикль הַ (בַּ / לַ / מֵהַ), поэтому указательное тоже получает הַ.`
      : ' В конструкции «этот / эта / эти X» нужен двойной артикль: הַ… הַ….';
    return `Определённая форма ${meta.displayHe} — согласование для ${gnLabel}.${prepNote}`;
  }

  if (meta.canonicalForm === 'זו') {
    return 'Разговорный вариант женского рода זוֹ (читается «зо», не «зу»!) — полный синоним זֹאת.';
  }

  return `Указательная связка ${meta.displayHe} («это…») для ${gnLabel}. Стоит перед или вместо существительного без двойного артикля.`;
}

function buildClozeOptions(
  canonicalForm: DemonstrativeCanonicalForm,
  displayHe: string,
  construction: DemonstrativeConstruction,
  distance: DemonstrativeDistance,
  genderNumber: DemonstrativeGenderNumber,
  mode: DemonstrativeSessionMode
): string[] {
  if (distance === 'distal') {
    if (mode === 'position') {
      // Contrast proximal vs distal of same gender/number
      if (canonicalForm === 'ההוא') return ['הַהוּא', 'הַזֶּה', 'הַהִיא', 'זֶה'];
      if (canonicalForm === 'ההיא') return ['הַהִיא', 'הַזֹּאת', 'הַהוּא', 'זֹאת'];
      if (canonicalForm === 'ההם') return ['הַהֵם', 'הַהֵן', 'הָאֵלֶּה', 'אֵלֶּה'];
      return ['הַהֵן', 'הַהֵם', 'הָאֵלֶּה', 'אֵלֶּה'];
    }
    return ['הַהוּא', 'הַהִיא', 'הַהֵם', 'הַהֵן'];
  }

  if (mode === 'position') {
    // Contrast predicative vs attributive directly
    if (genderNumber === 'ms') return ['זֶה', 'הַזֶּה', 'זֹאת', 'הַזֹּאת'];
    if (genderNumber === 'fs') {
      return canonicalForm === 'זו'
        ? ['זוֹ', 'הַזֹּאת', 'זֶה', 'הַזֶּה']
        : ['זֹאת', 'הַזֹּאת', 'זֶה', 'הַזֶּה'];
    }
    return ['אֵלֶּה', 'הָאֵלֶּה', 'זֶה', 'הַזֶּה'];
  }

  // Standard cloze: 3 gender/number forms + 1 contrast for double-article trap
  if (construction === 'attributive') {
    const contrast = genderNumber === 'ms' ? 'זֶה' : genderNumber === 'fs' ? 'זֹאת' : 'אֵלֶּה';
    return ['הַזֶּה', 'הַזֹּאת', 'הָאֵלֶּה', contrast];
  }

  if (canonicalForm === 'זו') {
    return ['זֶה', 'זוֹ', 'אֵלֶּה', 'הַזֹּאת'];
  }
  const contrast = genderNumber === 'ms' ? 'הַזֶּה' : genderNumber === 'fs' ? 'הַזֹּאת' : 'הָאֵלֶּה';
  return ['זֶה', 'זֹאת', 'אֵלֶּה', contrast];
}

let cachedSentences: DemonstrativeSentenceItem[] | null = null;

/**
 * Extracts and deduplicates all demonstrative-bearing sentences from the 5 existing course repositories.
 * All 217 extracted items are backed by verified studio MP3 files in public/audio/sentences/.
 */
export function getAllDemonstrativeSentences(): DemonstrativeSentenceItem[] {
  if (cachedSentences) return cachedSentences;

  const results: DemonstrativeSentenceItem[] = [];
  const seenKeys = new Set<string>();

  const pushCandidate = (raw: {
    id: string;
    source: DemonstrativeSource;
    sentenceHe: string;
    sentenceTranscription: string;
    sentenceRu: string;
    targetWord: string;
    minLesson: number;
    lessonTheme: string;
  }) => {
    const he = (raw.sentenceHe || '').trim();
    if (!he) return;
    const normKey = normalizeDemoSentenceKey(he);
    if (!normKey || EXCLUDED_SENTENCE_KEYS.has(normKey) || seenKeys.has(normKey)) return;

    const tokens = he.split(/\s+/);
    const matches = tokens
      .map((t, idx) => ({ raw: t, plain: cleanTokenPlain(t), idx }))
      .filter((t) => Boolean(DEMO_META[t.plain]));

    // Only single-demonstrative sentences are used for unambiguous cloze drills
    if (matches.length !== 1) return;

    const hit = matches[0];
    const meta = DEMO_META[hit.plain];
    const prevWordHe = hit.idx > 0 ? tokens[hit.idx - 1] : undefined;
    const hasFusedPreposition = meta.construction === 'attributive' && detectFusedPreposition(tokens, hit.idx);

    seenKeys.add(normKey);
    results.push({
      id: raw.id,
      source: raw.source,
      sentenceHe: he,
      sentencePlain: stripNikkud(he),
      sentenceTranscription: raw.sentenceTranscription || '',
      sentenceRu: raw.sentenceRu || '',
      targetWord: raw.targetWord || '',
      targetTokenIndex: hit.idx,
      targetTokenRaw: hit.raw,
      targetDisplayHe: meta.displayHe,
      canonicalForm: meta.canonicalForm,
      construction: meta.construction,
      distance: meta.distance,
      genderNumber: meta.genderNumber,
      hasFusedPreposition,
      minLesson: Math.max(1, Number(raw.minLesson) || 1),
      lessonTheme: raw.lessonTheme || 'Курс',
      options: buildClozeOptions(
        meta.canonicalForm,
        meta.displayHe,
        meta.construction,
        meta.distance,
        meta.genderNumber,
        'cloze'
      ),
      correctOption: meta.displayHe,
      explanationRu: buildSentenceExplanation(meta, prevWordHe, hasFusedPreposition),
    });
  };

  for (const [key, item] of Object.entries(NOUN_DRILLS_DATA)) {
    if (!item?.sentenceHe) continue;
    pushCandidate({
      id: `demo_${item.id}`,
      source: 'noun',
      sentenceHe: item.sentenceHe,
      sentenceTranscription: item.sentenceTranscription,
      sentenceRu: item.sentenceRu,
      targetWord: item.targetWordVocalized || key,
      minLesson: item.minLesson || 1,
      lessonTheme: item.lessonTheme || 'Существительные',
    });
  }

  for (const [key, item] of Object.entries(ADJECTIVE_DRILLS_DATA)) {
    if (!item?.sentenceHe) continue;
    pushCandidate({
      id: `demo_${item.id}`,
      source: 'adjective',
      sentenceHe: item.sentenceHe,
      sentenceTranscription: item.sentenceTranscription,
      sentenceRu: item.sentenceRu,
      targetWord: item.targetWordVocalized || key,
      minLesson: item.minLesson || 1,
      lessonTheme: item.lessonTheme || 'Прилагательные',
    });
  }

  for (const [inf, group] of Object.entries(VERB_SENTENCES_DATA)) {
    if (!group?.sentences) continue;
    for (const s of group.sentences) {
      if (!s?.sentenceHe) continue;
      pushCandidate({
        id: `demo_${s.id}`,
        source: 'verb',
        sentenceHe: s.sentenceHe,
        sentenceTranscription: s.sentenceTranscription,
        sentenceRu: s.sentenceRu,
        targetWord: s.verbInfinitive || inf,
        minLesson: s.minLesson || group.sourceLessonId || 1,
        lessonTheme: s.lessonTheme || group.sourceLessonTitle || 'Глаголы',
      });
    }
  }

  for (const [key, item] of Object.entries(PREPOSITION_DRILLS_DATA)) {
    if (!item?.sentenceHe) continue;
    pushCandidate({
      id: `demo_${item.id}`,
      source: 'preposition',
      sentenceHe: item.sentenceHe,
      sentenceTranscription: item.sentenceTranscription,
      sentenceRu: item.sentenceRu,
      targetWord: item.targetWordVocalized || key,
      minLesson: item.minLesson || 1,
      lessonTheme: item.lessonTheme || 'Предлоги',
    });
  }

  for (const [key, item] of Object.entries(MOM_DRILLS_DATA)) {
    if (!item?.sentenceHe) continue;
    pushCandidate({
      id: `demo_${item.id}`,
      source: 'mom',
      sentenceHe: item.sentenceHe,
      sentenceTranscription: item.sentenceTranscription,
      sentenceRu: item.sentenceRu,
      targetWord: item.targetWordVocalized || key,
      minLesson: Math.max(1, item.minLesson || 1),
      lessonTheme: item.lessonTheme || 'Мамы в Израиле',
    });
  }

  for (const item of STAGE2_DEMONSTRATIVE_SENTENCES) {
    pushCandidate({
      id: `demo_${item.id}`,
      source: 'demonstrative',
      sentenceHe: item.sentenceHe,
      sentenceTranscription: item.sentenceTranscription,
      sentenceRu: item.sentenceRu,
      targetWord: item.targetFormPlain,
      minLesson: item.minLesson,
      lessonTheme: item.lessonTheme,
    });
  }

  cachedSentences = results;
  return results;
}

/**
 * Formats a sentence with the target demonstrative replaced by a blank placeholder,
 * preserving surrounding punctuation and respecting showNikkud (R-17).
 */
export function formatBlankedSentence(
  item: DemonstrativeSentenceItem,
  showNikkud: boolean
): string {
  const tokens = item.sentenceHe.split(/\s+/);
  const replaced = tokens.map((tok, idx) => {
    if (idx === item.targetTokenIndex) {
      const { leading, trailing } = extractTokenPunctuation(tok);
      return `${leading}______${trailing}`;
    }
    return showNikkud ? tok : stripNikkud(tok);
  });
  return replaced.join(' ');
}

function roundRobinPick<T>(buckets: T[][], limit: number): T[] {
  const out: T[] = [];
  let idx = 0;
  let progressed = true;
  while (out.length < limit && progressed) {
    progressed = false;
    for (const bucket of buckets) {
      if (idx < bucket.length && out.length < limit) {
        out.push(bucket[idx]);
        progressed = true;
      }
    }
    idx++;
  }
  return out;
}

/**
 * Builds a balanced cloze or position-contrast session from pre-recorded MP3 sentences.
 * Respects minLesson (R-07) and prevents masculine-only overload.
 */
export function buildBalancedSentenceSession(options: {
  scope: DemonstrativeLevelScope;
  count?: number;
  seed?: number;
  mode: DemonstrativeSessionMode;
}): DemonstrativeSentenceItem[] {
  const { scope, count = 10, seed = 42, mode } = options;
  const maxLesson = getScopeMaxLesson(scope);
  const rng = seededRandom(seed);

  const eligible = getAllDemonstrativeSentences().filter((s) => s.minLesson <= maxLesson);

  let picked: DemonstrativeSentenceItem[];
  if (mode === 'position') {
    const attrMs = shuffleWithRng(eligible.filter((s) => s.distance === 'proximal' && s.construction === 'attributive' && s.genderNumber === 'ms'), rng);
    const distal = shuffleWithRng(eligible.filter((s) => s.distance === 'distal'), rng);
    const predFs = shuffleWithRng(eligible.filter((s) => s.distance === 'proximal' && s.construction === 'predicative' && s.genderNumber === 'fs'), rng);
    const attrFs = shuffleWithRng(eligible.filter((s) => s.distance === 'proximal' && s.construction === 'attributive' && s.genderNumber === 'fs'), rng);
    const predMs = shuffleWithRng(eligible.filter((s) => s.distance === 'proximal' && s.construction === 'predicative' && s.genderNumber === 'ms'), rng);
    const plurals = shuffleWithRng(eligible.filter((s) => s.distance === 'proximal' && s.genderNumber === 'p'), rng);
    picked = roundRobinPick([distal, attrMs, predFs, plurals, attrFs, predMs], count);
  } else {
    const distalBucket = shuffleWithRng(eligible.filter((s) => s.distance === 'distal'), rng);
    const fsBucket = shuffleWithRng(eligible.filter((s) => s.distance === 'proximal' && s.genderNumber === 'fs'), rng);
    const pBucket = shuffleWithRng(eligible.filter((s) => s.distance === 'proximal' && s.genderNumber === 'p'), rng);
    const msAttrBucket = shuffleWithRng(eligible.filter((s) => s.distance === 'proximal' && s.genderNumber === 'ms' && s.construction === 'attributive'), rng);
    const msPredBucket = shuffleWithRng(eligible.filter((s) => s.distance === 'proximal' && s.genderNumber === 'ms' && s.construction === 'predicative'), rng);
    picked = roundRobinPick([distalBucket, fsBucket, msAttrBucket, pBucket, msPredBucket], count);
  }

  return shuffleWithRng(picked, rng).map((item) => ({
    ...item,
    options: shuffleWithRng(
      buildClozeOptions(
        item.canonicalForm,
        item.targetDisplayHe,
        item.construction,
        item.distance,
        item.genderNumber,
        mode
      ),
      rng
    ),
  }));
}

interface CleanNoun {
  key: string;
  singularHe: string;
  pluralHe: string;
  gender: 'm' | 'f';
  translationRu: string;
  minLesson: number;
  trapKind: 'm_ot' | 'f_im' | 'none';
}

function getCleanNouns(): CleanNoun[] {
  const out: CleanNoun[] = [];
  for (const [key, item] of Object.entries(NOUN_DRILLS_DATA)) {
    if (!item?.singularHe || !item?.pluralHe || !item?.gender) continue;
    const sg = item.singularHe.trim();
    const pl = item.pluralHe.trim();
    if (sg.includes(' ') || pl.includes(' ') || sg.includes('/') || pl.includes('/')) continue;
    const sgPlain = stripNikkud(sg);
    const plPlain = stripNikkud(pl);
    if (!sgPlain || !plPlain || sgPlain === plPlain) continue;
    // Skip archaic/ambiguous lexical forms that confuse beginners in traps
    if (key === 'אבא' || key === 'דו') continue;

    let trapKind: 'm_ot' | 'f_im' | 'none' = 'none';
    if (item.gender === 'm' && plPlain.endsWith('ות')) {
      trapKind = 'm_ot';
    } else if (item.gender === 'f' && plPlain.endsWith('ים')) {
      trapKind = 'f_im';
    }

    out.push({
      key,
      singularHe: sg,
      pluralHe: pl,
      gender: item.gender,
      translationRu: (item.targetWordTranslation || '').split(',')[0].split(';')[0].trim(),
      minLesson: Math.max(1, Number(item.minLesson) || 1),
      trapKind,
    });
  }
  return out;
}

/**
 * Generates gender, number & ending-trap drills (-ות masculine / -ים feminine)
 * directly from NOUN_DRILLS_DATA, covering both predicative and attributive positions.
 */
export function buildTrapSession(options: {
  scope: DemonstrativeLevelScope;
  count?: number;
  seed?: number;
  trapsOnly?: boolean;
}): TrapDrillItem[] {
  const { scope, count = 10, seed = 77, trapsOnly = false } = options;
  const maxLesson = getScopeMaxLesson(scope);
  const rng = seededRandom(seed);

  const nouns = getCleanNouns().filter((n) => n.minLesson <= maxLesson);
  const mOt = shuffleWithRng(nouns.filter((n) => n.trapKind === 'm_ot'), rng);
  const fIm = shuffleWithRng(nouns.filter((n) => n.trapKind === 'f_im'), rng);
  const regF = shuffleWithRng(nouns.filter((n) => n.trapKind === 'none' && n.gender === 'f'), rng);
  const regM = shuffleWithRng(nouns.filter((n) => n.trapKind === 'none' && n.gender === 'm'), rng);

  const pool = trapsOnly
    ? roundRobinPick([mOt, fIm], count)
    : roundRobinPick([mOt, regF, fIm, regM], count);

  return pool.map((n, i): TrapDrillItem => {
    const isPlural = i % 3 === 2;
    const isAttributive = i % 2 === 1;
    const baseHe = isPlural ? n.pluralHe : n.singularHe;
    const basePlain = stripNikkud(baseHe);
    const defHe = addDefiniteArticle(baseHe);
    const defPlain = stripNikkud(defHe);

    let correctOption: string;
    let optionsList: string[];
    if (isAttributive) {
      correctOption = isPlural ? 'הָאֵלֶּה' : n.gender === 'm' ? 'הַזֶּה' : 'הַזֹּאת';
      const contrast = isPlural ? 'אֵלֶּה' : n.gender === 'm' ? 'זֶה' : 'זֹאת';
      optionsList = ['הַזֶּה', 'הַזֹּאת', 'הָאֵלֶּה', contrast];
    } else {
      correctOption = isPlural ? 'אֵלֶּה' : n.gender === 'm' ? 'זֶה' : 'זֹאת';
      const contrast = isPlural ? 'הָאֵלֶּה' : n.gender === 'm' ? 'הַזֶּה' : 'הַזֹּאת';
      optionsList = ['זֶה', 'זֹאת', 'אֵלֶּה', contrast];
    }

    const promptHe = isAttributive ? `${defHe} ______` : `______ ${baseHe}`;
    const promptPlain = isAttributive ? `${defPlain} ______` : `______ ${basePlain}`;
    const answerHe = isAttributive ? `${defHe} ${correctOption}` : `${correctOption} ${baseHe}`;
    const answerPlain = isAttributive ? `${defPlain} ${stripNikkud(correctOption)}` : `${stripNikkud(correctOption)} ${basePlain}`;

    let explanationRu: string;
    if (n.trapKind === 'm_ot') {
      explanationRu = isPlural
        ? `Ловушка! «${n.singularHe}» (${n.translationRu}) — муж. род с мн.ч. на -ות (${n.pluralHe}). Во мн.ч. всегда ${correctOption}!`
        : `Ловушка! «${n.singularHe}» (${n.translationRu}) — муж. род (несмотря на мн.ч. ${n.pluralHe} с -ות) → ${correctOption}.`;
    } else if (n.trapKind === 'f_im') {
      explanationRu = isPlural
        ? `Ловушка! «${n.singularHe}» (${n.translationRu}) — жен. род с мн.ч. на -ים (${n.pluralHe}). Во мн.ч. всегда ${correctOption}!`
        : `Ловушка! «${n.singularHe}» (${n.translationRu}) — жен. род (несмотря на мн.ч. ${n.pluralHe} с -ים) → ${correctOption}.`;
    } else {
      const gRu = n.gender === 'm' ? 'муж. род' : 'жен. род';
      explanationRu = isPlural
        ? `«${n.pluralHe}» — множественное число от «${n.singularHe}» (${n.translationRu}, ${gRu}). Для обоих родов во мн.ч. используется ${correctOption}.`
        : `«${n.singularHe}» (${n.translationRu}) — ${gRu}, поэтому нужно ${correctOption}.`;
    }

    return {
      id: `trap_${n.key}_${isPlural ? 'pl' : 'sg'}_${isAttributive ? 'attr' : 'pred'}`,
      singularHe: n.singularHe,
      pluralHe: n.pluralHe,
      gender: n.gender,
      number: isPlural ? 'pl' : 'sg',
      isEndingTrap: n.trapKind !== 'none',
      trapKind:
        n.trapKind !== 'none'
          ? n.trapKind
          : isPlural
          ? n.gender === 'm'
            ? 'plural_m'
            : 'plural_f'
          : n.gender === 'm'
          ? 'regular_m'
          : 'regular_f',
      translationRu: n.translationRu,
      construction: isAttributive ? 'attributive' : 'predicative',
      promptHe,
      promptPlain,
      blankPosition: isAttributive ? 'after' : 'before',
      options: shuffleWithRng(optionsList, rng),
      correctOption,
      answerHe,
      answerPlain,
      explanationRu,
      minLesson: n.minLesson,
    };
  });
}

// Curated semantically natural noun + adjective pairs referencing SSOT keys only (no duplicate lexical data)
interface BuilderPairSpec {
  nounKey: string;
  adjKey: string;
  ruSg: string;
  ruPl: string;
  ruPredSg: string;
  adjRuSg: string;
  adjRuPl: string;
}

const BUILDER_PAIRS: BuilderPairSpec[] = [
  { nounKey: 'ספר', adjKey: 'חדש', ruSg: 'эта новая книга', ruPl: 'эти новые книги', ruPredSg: 'эта книга — новая', adjRuSg: 'новая', adjRuPl: 'новые' },
  { nounKey: 'מחברת', adjKey: 'חדש', ruSg: 'эта новая тетрадь', ruPl: 'эти новые тетради', ruPredSg: 'эта тетрадь — новая', adjRuSg: 'новая', adjRuPl: 'новые' },
  { nounKey: 'שולחן', adjKey: 'גדול', ruSg: 'этот большой стол', ruPl: 'эти большие столы', ruPredSg: 'этот стол — большой', adjRuSg: 'большой', adjRuPl: 'большие' },
  { nounKey: 'כיסא', adjKey: 'נוח', ruSg: 'этот удобный стул', ruPl: 'эти удобные стулья', ruPredSg: 'этот стул — удобный', adjRuSg: 'удобный', adjRuPl: 'удобные' },
  { nounKey: 'עיר', adjKey: 'יפה', ruSg: 'этот красивый город', ruPl: 'эти красивые города', ruPredSg: 'этот город — красивый', adjRuSg: 'красивый', adjRuPl: 'красивые' },
  { nounKey: 'עוגה', adjKey: 'טעים', ruSg: 'этот вкусный торт', ruPl: 'эти вкусные торты', ruPredSg: 'этот торт — вкусный', adjRuSg: 'вкусный', adjRuPl: 'вкусные' },
  { nounKey: 'חדר', adjKey: 'קטן', ruSg: 'эта маленькая комната', ruPl: 'эти маленькие комнаты', ruPredSg: 'эта комната — маленькая', adjRuSg: 'маленькая', adjRuPl: 'маленькие' },
  { nounKey: 'חלון', adjKey: 'נקי', ruSg: 'это чистое окно', ruPl: 'эти чистые окна', ruPredSg: 'это окно — чистое', adjRuSg: 'чистое', adjRuPl: 'чистые' },
  { nounKey: 'דירה', adjKey: 'גדול', ruSg: 'эта большая квартира', ruPl: 'эти большие квартиры', ruPredSg: 'эта квартира — большая', adjRuSg: 'большая', adjRuPl: 'большие' },
  { nounKey: 'רחוב', adjKey: 'שקט', ruSg: 'эта тихая улица', ruPl: 'эти тихие улицы', ruPredSg: 'эта улица — тихая', adjRuSg: 'тихая', adjRuPl: 'тихие' },
  { nounKey: 'תפוח', adjKey: 'אדום', ruSg: 'это красное яблоко', ruPl: 'эти красные яблоки', ruPredSg: 'это яблоко — красное', adjRuSg: 'красное', adjRuPl: 'красные' },
  { nounKey: 'חולצה', adjKey: 'לבן', ruSg: 'эта белая рубашка', ruPl: 'эти белые рубашки', ruPredSg: 'эта рубашка — белая', adjRuSg: 'белая', adjRuPl: 'белые' },
  { nounKey: 'מורה', adjKey: 'נחמד', ruSg: 'этот приятный учитель', ruPl: 'эти приятные учителя', ruPredSg: 'этот учитель — приятный', adjRuSg: 'приятный', adjRuPl: 'приятные' },
  { nounKey: 'ספר', adjKey: 'מעניין', ruSg: 'эта интересная книга', ruPl: 'эти интересные книги', ruPredSg: 'эта книга — интересная', adjRuSg: 'интересная', adjRuPl: 'интересные' },
  { nounKey: 'שאלה', adjKey: 'חשוב', ruSg: 'этот важный вопрос', ruPl: 'эти важные вопросы', ruPredSg: 'этот вопрос — важный', adjRuSg: 'важный', adjRuPl: 'важные' },
  { nounKey: 'מפתח', adjKey: 'חדש', ruSg: 'этот новый ключ', ruPl: 'эти новые ключи', ruPredSg: 'этот ключ — новый', adjRuSg: 'новый', adjRuPl: 'новые' },
  { nounKey: 'ארון', adjKey: 'ישן', ruSg: 'этот старый шкаф', ruPl: 'эти старые шкафы', ruPredSg: 'этот шкаф — старый', adjRuSg: 'старый', adjRuPl: 'старые' },
  { nounKey: 'תיק', adjKey: 'שחור', ruSg: 'эта чёрная сумка', ruPl: 'эти чёрные сумки', ruPredSg: 'эта сумка — чёрная', adjRuSg: 'чёрная', adjRuPl: 'чёрные' },
];

/**
 * Generates tile-ordering exercises contrasting:
 *  - attributive phrase:  הַסֵּפֶר הֶחָדָשׁ הַזֶּה ("эта новая книга")
 *  - predicative clause:  הַסֵּפֶר הַזֶּה חָדָשׁ ("эта книга — новая")
 *  - plural transform:    הַמַּחְבֶּרֶת הַזֹּאת -> הַמַּחְבָּרוֹת הָאֵלֶּה
 */
export function buildAgreementBuilderSession(options: {
  scope: DemonstrativeLevelScope;
  count?: number;
  seed?: number;
}): BuilderDrillItem[] {
  const { scope, count = 9, seed = 101 } = options;
  const maxLesson = getScopeMaxLesson(scope);
  const rng = seededRandom(seed);

  const items: BuilderDrillItem[] = [];

  for (const spec of BUILDER_PAIRS) {
    const noun = NOUN_DRILLS_DATA[spec.nounKey];
    const adj = ADJECTIVE_DRILLS_DATA[spec.adjKey];
    if (!noun || !adj) continue;

    const minLesson = Math.max(noun.minLesson || 1, adj.minLesson || 1);
    if (minLesson > maxLesson) continue;

    const isM = noun.gender === 'm';
    const defNounSg = addDefiniteArticle(noun.singularHe);
    const defNounPl = addDefiniteArticle(noun.pluralHe);
    const adjSg = isM ? adj.forms.ms.hebrew : adj.forms.fs.hebrew;
    const adjPl = isM ? adj.forms.mp.hebrew : adj.forms.fp.hebrew;
    const defAdjSg = addDefiniteArticle(adjSg);
    const defAdjPl = addDefiniteArticle(adjPl);
    const demoSg = isM ? 'הַזֶּה' : 'הַזֹּאת';
    const bareDemoSg = isM ? 'זֶה' : 'זֹאת';

    // 1. Attributive noun + adj + demo (e.g., "эта новая книга")
    const attrTokens = [defNounSg, defAdjSg, demoSg];
    items.push({
      id: `bld_attr_${spec.nounKey}_${spec.adjKey}`,
      kind: 'attributive_phrase',
      promptRu: `Соберите: «${spec.ruSg}»`,
      hintRu: 'Артикль הַ ставится у всех трёх слов; указательное — в самом конце.',
      construction: 'attributive',
      genderNumber: isM ? 'ms' : 'fs',
      targetTokens: attrTokens,
      distractorTokens: [adjSg, bareDemoSg],
      fullHe: attrTokens.join(' '),
      fullPlain: stripNikkud(attrTokens.join(' ')),
      fullRu: spec.ruSg,
      explanationRu: `Полное согласование: существительное + прилагательное + указательное — все три слова с הַ (${attrTokens.join(' ')}).`,
      minLesson,
    });

    // 2. Predicative adjective clause ("эта книга — новая")
    const predTokens = [defNounSg, demoSg, adjSg];
    items.push({
      id: `bld_pred_${spec.nounKey}_${spec.adjKey}`,
      kind: 'predicative_adj',
      promptRu: `Соберите предложение: «${spec.ruPredSg}»`,
      hintRu: 'Здесь прилагательное — сказуемое: перед ним артикль הַ НЕ нужен!',
      construction: 'attributive',
      genderNumber: isM ? 'ms' : 'fs',
      targetTokens: predTokens,
      distractorTokens: [defAdjSg, bareDemoSg],
      fullHe: predTokens.join(' '),
      fullPlain: stripNikkud(predTokens.join(' ')),
      fullRu: spec.ruPredSg,
      explanationRu: `Контраст: «${spec.ruSg}» = ${attrTokens.join(' ')}, а «${spec.ruPredSg}» = ${predTokens.join(' ')} (сказуемое без הַ).`,
      minLesson,
    });

    // 3. Plural transformation ("поставь во множественное число")
    const plTokens = [defNounPl, defAdjPl, 'הָאֵלֶּה'];
    items.push({
      id: `bld_pl_${spec.nounKey}_${spec.adjKey}`,
      kind: 'plural_transform',
      promptRu: `Поставьте во множественное число: «${spec.ruPl}»`,
      sourcePhraseHe: attrTokens.join(' '),
      sourcePhrasePlain: stripNikkud(attrTokens.join(' ')),
      hintRu: isM && stripNikkud(noun.pluralHe).endsWith('ות')
        ? `Внимание на ловушку! «${noun.singularHe}» — м.р., но мн.ч. на -ות. Прилагательное сохраняет мужской род (-ים), а указательное — הָאֵלֶּה.`
        : !isM && stripNikkud(noun.pluralHe).endsWith('ים')
        ? `Внимание на ловушку! «${noun.singularHe}» — ж.р., но мн.ч. на -ים. Прилагательное сохраняет женский род (-ות), а указательное — הָאֵלֶּה.`
        : 'Во множественном числе указательное всегда הָאֵלֶּה, а прилагательное согласуется по роду слова.',
      construction: 'attributive',
      genderNumber: 'p',
      targetTokens: plTokens,
      distractorTokens: [demoSg, 'אֵלֶּה', adjPl],
      fullHe: plTokens.join(' '),
      fullPlain: stripNikkud(plTokens.join(' ')),
      fullRu: spec.ruPl,
      explanationRu: `Мн.ч. от ${attrTokens.join(' ')} → ${plTokens.join(' ')}. Указательное הָאֵלֶּה общее для обоих родов.`,
      minLesson,
    });
  }

  const attr = shuffleWithRng(items.filter((i) => i.kind === 'attributive_phrase'), rng);
  const pred = shuffleWithRng(items.filter((i) => i.kind === 'predicative_adj'), rng);
  const pl = shuffleWithRng(items.filter((i) => i.kind === 'plural_transform'), rng);

  return roundRobinPick([attr, pred, pl], count);
}

/**
 * Returns live ground-truth statistics of the demonstratives training bank.
 */
export function getDemonstrativesBankStats(scope: DemonstrativeLevelScope = 'all'): DemonstrativesBankStats {
  const maxLesson = getScopeMaxLesson(scope);
  const sentences = getAllDemonstrativeSentences().filter((s) => s.minLesson <= maxLesson);
  const nouns = getCleanNouns().filter((n) => n.minLesson <= maxLesson);
  const mOt = nouns.filter((n) => n.trapKind === 'm_ot').length;
  const fIm = nouns.filter((n) => n.trapKind === 'f_im').length;

  return {
    totalSentences: sentences.length,
    predicativeCount: sentences.filter((s) => s.construction === 'predicative').length,
    attributiveCount: sentences.filter((s) => s.construction === 'attributive').length,
    distalCount: sentences.filter((s) => s.distance === 'distal').length,
    msCount: sentences.filter((s) => s.genderNumber === 'ms').length,
    fsCount: sentences.filter((s) => s.genderNumber === 'fs').length,
    pluralCount: sentences.filter((s) => s.genderNumber === 'p').length,
    cleanNounsCount: nouns.length,
    endingTrapsCount: mOt + fIm,
    mOtTrapsCount: mOt,
    fImTrapsCount: fIm,
  };
}
