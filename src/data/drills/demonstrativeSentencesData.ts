/**
 * Stage 2 demonstrative pronouns pack (כִּנּוּיֵי רֶמֶז — дальние формы и баланс мн.ч.).
 *
 * Fills the exact gaps found in the existing 218 pre-recorded course sentences (34 phrases total):
 *  - Distal ms  הַהוּא  (8 phrases, previously 0)
 *  - Distal fs  הַהִיא  (8 phrases, previously 0)
 *  - Distal mp  הַהֵם   (5 phrases, previously 0, incl. masculine -ות traps)
 *  - Distal fp  הַהֵן   (5 phrases, previously 0, incl. feminine -ים traps)
 *  - Plural     אֵלֶּה / הָאֵלֶּה (8 phrases, previously 8 total)
 *
 * Orthography & pedagogy invariants:
 *  - R-04 / R-05 / R-06: strict modern כתיב מלא (מְאוֹד, шурук וּ, no naked kubutz).
 *  - R-07: graded minLesson tags (L2..L18).
 *  - R-08 / R-09: academic Pealim transcription ('h' for ה, stress accents), 1 demonstrative per sentence.
 */

export interface Stage2DemonstrativePhrase {
  id: string;
  targetFormPlain: 'ההוא' | 'ההיא' | 'ההם' | 'ההן' | 'אלה' | 'האלה' | 'הזאת';
  sentenceHe: string;
  sentenceTranscription: string;
  sentenceRu: string;
  minLesson: number;
  lessonTheme: string;
}

export const STAGE2_DEMONSTRATIVE_SENTENCES: Stage2DemonstrativePhrase[] = [
  // === Distal ms: הַהוּא (8) ===
  {
    id: 'd2_hahu_01',
    targetFormPlain: 'ההוא',
    sentenceHe: 'הַסֵּפֶר הַהוּא מְעַנְיֵן מְאוֹד.',
    sentenceTranscription: 'hа-сэ́фер hа-hу мэанье́н мэо́д.',
    sentenceRu: 'Та книга очень интересная.',
    minLesson: 4,
    lessonTheme: 'Дальние указательные (הַהוּא)',
  },
  {
    id: 'd2_hahu_02',
    targetFormPlain: 'ההוא',
    sentenceHe: 'הַסֵּפֶר הַהוּא חָדָשׁ.',
    sentenceTranscription: 'hа-сэ́фер hа-hу хада́ш.',
    sentenceRu: 'Та книга новая.',
    minLesson: 4,
    lessonTheme: 'Дальние указательные (הַהוּא)',
  },
  {
    id: 'd2_hahu_03',
    targetFormPlain: 'ההוא',
    sentenceHe: 'הַמּוֹרֶה הַהוּא מִתֵּל אָבִיב.',
    sentenceTranscription: 'hа-морэ́ hа-hу ми-Тэль Авӣ́в.',
    sentenceRu: 'Тот учитель из Тель-Авива.',
    minLesson: 4,
    lessonTheme: 'Дальние указательные (הַהוּא)',
  },
  {
    id: 'd2_hahu_04',
    targetFormPlain: 'ההוא',
    sentenceHe: 'הַשּׁוּלְחָן הַהוּא גָּדוֹל מְאוֹד.',
    sentenceTranscription: 'hа-шульха́н hа-hу гадо́ль мэо́д.',
    sentenceRu: 'Тот стол очень большой.',
    minLesson: 6,
    lessonTheme: 'Дальние указательные (הַהוּא)',
  },
  {
    id: 'd2_hahu_05',
    targetFormPlain: 'ההוא',
    sentenceHe: 'הַבַּיִת הַהוּא קָטָן וְשָׁקֵט.',
    sentenceTranscription: 'hа-ба́йит hа-hу ката́н вэ-шакэ́т.',
    sentenceRu: 'Тот дом маленький и тихий.',
    minLesson: 7,
    lessonTheme: 'Дальние указательные (הַהוּא)',
  },
  {
    id: 'd2_hahu_06',
    targetFormPlain: 'ההוא',
    sentenceHe: 'הַחֶדֶר הַהוּא נָקִי מְאוֹד.',
    sentenceTranscription: 'hа-хэ́дэр hа-hу накӣ́ мэо́д.',
    sentenceRu: 'Та комната очень чистая.',
    minLesson: 7,
    lessonTheme: 'Дальние указательные (הַהוּא)',
  },
  {
    id: 'd2_hahu_07',
    targetFormPlain: 'ההוא',
    sentenceHe: 'אֲנִי אוֹהֵב אֶת הַשִּׁיר הַהוּא.',
    sentenceTranscription: 'анӣ́ оhэ́в эт hа-шӣ́р hа-hу.',
    sentenceRu: 'Я люблю ту песню.',
    minLesson: 8,
    lessonTheme: 'Дальние указательные (הַהוּא)',
  },
  {
    id: 'd2_hahu_08',
    targetFormPlain: 'ההוא',
    sentenceHe: 'אֲנִי גָּר בָּרְחוֹב הַהוּא.',
    sentenceTranscription: 'анӣ́ гар ба-рхо́в hа-hу.',
    sentenceRu: 'Я живу на той улице.',
    minLesson: 10,
    lessonTheme: 'Дальние указательные (הַהוּא)',
  },

  // === Distal fs: הַהִיא (8) ===
  {
    id: 'd2_hahi_01',
    targetFormPlain: 'ההיא',
    sentenceHe: 'הָעוּגָה הַהִיא טְעִימָה מְאוֹד.',
    sentenceTranscription: 'hа-уга́ hа-hи тэима́ мэо́д.',
    sentenceRu: 'Тот торт очень вкусный.',
    minLesson: 2,
    lessonTheme: 'Дальние указательные (הַהִיא)',
  },
  {
    id: 'd2_hahi_02',
    targetFormPlain: 'ההיא',
    sentenceHe: 'הָעִיר הַהִיא יָפָה מְאוֹד.',
    sentenceTranscription: 'hа-ӣр hа-hи яфа́ мэо́д.',
    sentenceRu: 'Тот город очень красивый.',
    minLesson: 3,
    lessonTheme: 'Дальние указательные (הַהִיא)',
  },
  {
    id: 'd2_hahi_03',
    targetFormPlain: 'ההיא',
    sentenceHe: 'הַמַּחְבֶּרֶת הַהִיא שֶׁלִּי.',
    sentenceTranscription: 'hа-махбэ́рэт hа-hи шелӣ́.',
    sentenceRu: 'Та тетрадь — моя.',
    minLesson: 4,
    lessonTheme: 'Дальние указательные (הַהִיא)',
  },
  {
    id: 'd2_hahi_04',
    targetFormPlain: 'ההיא',
    sentenceHe: 'הַדִּירָה הַהִיא גְּדוֹלָה מְאוֹד.',
    sentenceTranscription: 'hа-дира́ hа-hи гдола́ мэо́д.',
    sentenceRu: 'Та квартира очень большая.',
    minLesson: 7,
    lessonTheme: 'Дальние указательные (הַהִיא)',
  },
  {
    id: 'd2_hahi_05',
    targetFormPlain: 'ההיא',
    sentenceHe: 'הַתַּלְמִידָה הַהִיא מְאוֹד חֲכָמָה.',
    sentenceTranscription: 'hа-тальмида́ hа-hи мэо́д хахама́.',
    sentenceRu: 'Та ученица очень умная.',
    minLesson: 10,
    lessonTheme: 'Дальние указательные (הַהִיא)',
  },
  {
    id: 'd2_hahi_06',
    targetFormPlain: 'ההיא',
    sentenceHe: 'הַחוּלְצָה הַהִיא לְבָנָה.',
    sentenceTranscription: 'hа-хульца́ hа-hи лэвана́.',
    sentenceRu: 'Та рубашка белая.',
    minLesson: 13,
    lessonTheme: 'Дальние указательные (הַהִיא)',
  },
  {
    id: 'd2_hahi_07',
    targetFormPlain: 'ההיא',
    sentenceHe: 'הַשְּׁאֵלָה הַהִיא חֲשׁוּבָה מְאוֹד.',
    sentenceTranscription: 'hа-шээла́ hа-hи хашува́ мэо́д.',
    sentenceRu: 'Тот вопрос очень важный.',
    minLesson: 16,
    lessonTheme: 'Дальние указательные (הַהִיא)',
  },
  {
    id: 'd2_hahi_08',
    targetFormPlain: 'ההיא',
    sentenceHe: 'בַּשָּׁנָה הַהִיא גַּרְתִּי בִּירוּשָׁלַיִם.',
    sentenceTranscription: 'ба-шана́ hа-hи га́рти би-Йерушала́йим.',
    sentenceRu: 'В тот год я жил(а) в Иерусалиме.',
    minLesson: 18,
    lessonTheme: 'Дальние указательные (הַהִיא)',
  },

  // === Distal mp: הַהֵם (5, incl. -ות masculine traps) ===
  {
    id: 'd2_hahem_01',
    targetFormPlain: 'ההם',
    sentenceHe: 'הַסְּפָרִים הַהֵם חֲדָשִׁים.',
    sentenceTranscription: 'hа-сфарӣ́м hа-hэ́м хадашӣ́м.',
    sentenceRu: 'Те книги новые.',
    minLesson: 4,
    lessonTheme: 'Дальние указательные (הַהֵם)',
  },
  {
    id: 'd2_hahem_02',
    targetFormPlain: 'ההם',
    sentenceHe: 'הַתַּלְמִידִים הַהֵם בָּאוּלְפָּן.',
    sentenceTranscription: 'hа-тальмидӣ́м hа-hэ́м ба-ульпа́н.',
    sentenceRu: 'Те ученики в ульпане.',
    minLesson: 4,
    lessonTheme: 'Дальние указательные (הַהֵם)',
  },
  {
    id: 'd2_hahem_03',
    targetFormPlain: 'ההם',
    sentenceHe: 'הַשּׁוּלְחָנוֹת הַהֵם גְּדוֹלִים.',
    sentenceTranscription: 'hа-шульхано́т hа-hэ́м гдолӣ́м.',
    sentenceRu: 'Те столы большие.',
    minLesson: 6,
    lessonTheme: 'Дальние указательные (הַהֵם, ловушка -ות)',
  },
  {
    id: 'd2_hahem_04',
    targetFormPlain: 'ההם',
    sentenceHe: 'הַחַלּוֹנוֹת הַהֵם פְּתוּחִים.',
    sentenceTranscription: 'hа-халоно́т hа-hэ́м птухӣ́м.',
    sentenceRu: 'Те окна открытые.',
    minLesson: 7,
    lessonTheme: 'Дальние указательные (הַהֵם, ловушка -ות)',
  },
  {
    id: 'd2_hahem_05',
    targetFormPlain: 'ההם',
    sentenceHe: 'הָרְחוֹבוֹת הַהֵם שְׁקֵטִים מְאוֹד.',
    sentenceTranscription: 'hа-рхово́т hа-hэ́м шкэтӣ́м мэо́д.',
    sentenceRu: 'Те улицы очень тихие.',
    minLesson: 10,
    lessonTheme: 'Дальние указательные (הַהֵם, ловушка -ות)',
  },

  // === Distal fp: הַהֵן (5, incl. -ים feminine traps) ===
  {
    id: 'd2_hahen_01',
    targetFormPlain: 'ההן',
    sentenceHe: 'הַמַּחְבָּרוֹת הַהֵן עַל הַשּׁוּלְחָן.',
    sentenceTranscription: 'hа-махбаро́т hа-hэ́н аль hа-шульха́н.',
    sentenceRu: 'Те тетради на столе.',
    minLesson: 4,
    lessonTheme: 'Дальние указательные (הַהֵן)',
  },
  {
    id: 'd2_hahen_02',
    targetFormPlain: 'ההן',
    sentenceHe: 'הָעָרִים הַהֵן גְּדוֹלוֹת וְיָפוֹת.',
    sentenceTranscription: 'hа-арӣ́м hа-hэ́н гдоло́т вэ-яфо́т.',
    sentenceRu: 'Те города большие и красивые.',
    minLesson: 6,
    lessonTheme: 'Дальние указательные (הַהֵן, ловушка -ים)',
  },
  {
    id: 'd2_hahen_03',
    targetFormPlain: 'ההן',
    sentenceHe: 'הַדִּירוֹת הַהֵן יְקָרוֹת מְאוֹד.',
    sentenceTranscription: 'hа-диро́т hа-hэ́н екаро́т мэо́д.',
    sentenceRu: 'Те квартиры очень дорогие.',
    minLesson: 7,
    lessonTheme: 'Дальние указательные (הַהֵן)',
  },
  {
    id: 'd2_hahen_04',
    targetFormPlain: 'ההן',
    sentenceHe: 'הַבֵּיצִים הַהֵן טְרִיּוֹת מְאוֹד.',
    sentenceTranscription: 'hа-бэйцӣ́м hа-hэ́н трийо́т мэо́д.',
    sentenceRu: 'Те яйца очень свежие.',
    minLesson: 7,
    lessonTheme: 'Дальние указательные (הַהֵן, ловушка -ים)',
  },
  {
    id: 'd2_hahen_05',
    targetFormPlain: 'ההן',
    sentenceHe: 'הַחוּלְצוֹת הַהֵן לְבָנוֹת.',
    sentenceTranscription: 'hа-хульцо́т hа-hэ́н лэвано́т.',
    sentenceRu: 'Те рубашки белые.',
    minLesson: 13,
    lessonTheme: 'Дальние указательные (הַהֵן)',
  },

  // === Proximal plural balance: אֵלֶּה / הָאֵלֶּה (8) ===
  {
    id: 'd2_ele_01',
    targetFormPlain: 'אלה',
    sentenceHe: 'אֵלֶּה עוּגוֹת טְעִימוֹת מְאוֹד.',
    sentenceTranscription: 'э́ле уго́т тэимо́т мэо́д.',
    sentenceRu: 'Это очень вкусные пирожные.',
    minLesson: 2,
    lessonTheme: 'Множественное число (אֵלֶּה)',
  },
  {
    id: 'd2_ele_02',
    targetFormPlain: 'אלה',
    sentenceHe: 'אֵלֶּה הַסְּפָרִים שֶׁלִּי.',
    sentenceTranscription: 'э́ле hа-сфарӣ́м шелӣ́.',
    sentenceRu: 'Это мои книги.',
    minLesson: 4,
    lessonTheme: 'Множественное число (אֵלֶּה)',
  },
  {
    id: 'd2_ele_03',
    targetFormPlain: 'אלה',
    sentenceHe: 'אֵלֶּה מַחְבָּרוֹת חֲדָשׁוֹת.',
    sentenceTranscription: 'э́ле махбаро́т хадашо́т.',
    sentenceRu: 'Это новые тетради.',
    minLesson: 4,
    lessonTheme: 'Множественное число (אֵלֶּה)',
  },
  {
    id: 'd2_ele_04',
    targetFormPlain: 'אלה',
    sentenceHe: 'אֵלֶּה שְׁאֵלוֹת חֲשׁוּבוֹת מְאוֹד.',
    sentenceTranscription: 'э́ле шээло́т хашуво́т мэо́д.',
    sentenceRu: 'Это очень важные вопросы.',
    minLesson: 16,
    lessonTheme: 'Множественное число (אֵלֶּה)',
  },
  {
    id: 'd2_haele_01',
    targetFormPlain: 'האלה',
    sentenceHe: 'הַסְּפָרִים הָאֵלֶּה חֲדָשִׁים.',
    sentenceTranscription: 'hа-сфарӣ́м hа-э́ле хадашӣ́м.',
    sentenceRu: 'Эти книги новые.',
    minLesson: 4,
    lessonTheme: 'Множественное число (הָאֵלֶּה)',
  },
  {
    id: 'd2_haele_02',
    targetFormPlain: 'האלה',
    sentenceHe: 'הַשּׁוּלְחָנוֹת הָאֵלֶּה קְטַנִּים.',
    sentenceTranscription: 'hа-шульхано́т hа-э́ле ктанӣ́м.',
    sentenceRu: 'Эти столы маленькие.',
    minLesson: 6,
    lessonTheme: 'Множественное число (הָאֵלֶּה, ловушка -ות)',
  },
  {
    id: 'd2_haele_03',
    targetFormPlain: 'האלה',
    sentenceHe: 'הָעָרִים הָאֵלֶּה קְרוֹבוֹת לַיָּם.',
    sentenceTranscription: 'hа-арӣ́м hа-э́ле крово́т ла-я́м.',
    sentenceRu: 'Эти города близко к морю.',
    minLesson: 7,
    lessonTheme: 'Множественное число (הָאֵלֶּה, ловушка -ים)',
  },
  {
    id: 'd2_haele_04',
    targetFormPlain: 'האלה',
    sentenceHe: 'הַבְּגָדִים הָאֵלֶּה יְקָרִים מְאוֹד.',
    sentenceTranscription: 'hа-бгадӣ́м hа-э́ле екарӣ́м мэо́д.',
    sentenceRu: 'Эта одежда очень дорогая.',
    minLesson: 13,
    lessonTheme: 'Множественное число (הָאֵלֶּה)',
  },
];
