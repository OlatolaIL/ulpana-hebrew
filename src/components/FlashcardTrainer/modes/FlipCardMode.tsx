import React, { useState, useMemo } from 'react';
import { Volume2, RotateCw, ArrowLeft, RotateCcw, Sparkles } from 'lucide-react';
import { Word, UserProfile } from '@/types';
import { getHebrewPictogram } from '@/lib/pictograms';
import { getWordTranscription } from '@/lib/transcription';
import { detectLinguisticTip } from '@/lib/linguisticTips';
import { LinguisticTipDrawer } from '@/components/ThematicDecks/LinguisticTipDrawer';
import { WordLookupModal } from '@/components/WordLookupModal';
import { extractVerbTriad } from '@/lib/verbTriad';
import { getVerbDrillSentences } from '@/data/verbSentencesData';
import { adaptSentenceForGender } from '@/lib/drills/sentenceGenderAdapter';
import { getRecordedSentenceAudio, speakHebrew, stopSpeech } from '@/lib/speech';
import { VerbTriadBlock } from '../VerbTriadBlock';
import { ComplexVerbHintBlock, SentenceLookupPayload } from '../ComplexVerbHintBlock';

interface FlipCardModeProps {
  currentWord: Word;
  userProfile: UserProfile;
  isFlipped: boolean;
  isCurrentCardFrontRussian: boolean;
  cardDirection: 'he-ru' | 'ru-he' | 'carousel';
  currentIndex: number;
  textScale?: 'normal' | 'large' | 'xl';
  onFlipCard: () => void;
  onPrevWord: () => void;
  onNextWord: (quality?: number) => void;
  onOpenPealim: (word: Word) => void;
  onSpeakHebrew: (text: string) => void;
}

export const FlipCardMode: React.FC<FlipCardModeProps> = ({
  currentWord,
  userProfile,
  isFlipped,
  isCurrentCardFrontRussian,
  cardDirection,
  currentIndex,
  textScale = 'large',
  onFlipCard,
  onPrevWord,
  onNextWord,
  onOpenPealim,
  onSpeakHebrew,
}) => {
  const hebrewFrontSizeClass =
    textScale === 'xl'
      ? 'text-[54px] sm:text-[64px]'
      : textScale === 'normal'
      ? 'text-[38px] sm:text-5xl'
      : 'text-[46px] sm:text-6xl';
  const russianFrontSizeClass =
    textScale === 'xl'
      ? 'text-[38px] sm:text-5xl'
      : textScale === 'normal'
      ? 'text-[28px] sm:text-4xl'
      : 'text-[34px] sm:text-[42px]';
  const transcriptionFrontSizeClass =
    textScale === 'xl'
      ? 'text-[21px] sm:text-2xl'
      : textScale === 'normal'
      ? 'text-[17px] sm:text-lg'
      : 'text-[19px] sm:text-xl';
  const backRussianSizeClass =
    textScale === 'xl'
      ? 'text-[30px] sm:text-4xl'
      : textScale === 'normal'
      ? 'text-2xl sm:text-3xl'
      : 'text-[27px] sm:text-3xl';
  const backHebrewSizeClass =
    textScale === 'xl'
      ? 'text-[36px] sm:text-[42px]'
      : textScale === 'normal'
      ? 'text-[28px] sm:text-3xl'
      : 'text-[32px] sm:text-[38px]';
  const backHebrewHeroSizeClass =
    textScale === 'xl'
      ? 'text-[44px] sm:text-5xl'
      : textScale === 'normal'
      ? 'text-[34px] sm:text-4xl'
      : 'text-[40px] sm:text-5xl';
  const isCursive = userProfile.fontStyle === 'cursive';
  const [isTipOpen, setIsTipOpen] = useState(false);
  const [selectedLookup, setSelectedLookup] = useState<SentenceLookupPayload | null>(null);
  const tip = currentWord ? detectLinguisticTip(currentWord) : null;

  // Поиск предложений в матрице Комплекса (R-18) для глаголов
  const rawWord = (currentWord?.hebrewPlain || currentWord?.hebrew || '').trim();
  const drillSentences = useMemo(() => {
    if (!rawWord) return [];
    return getVerbDrillSentences(rawWord);
  }, [rawWord]);

  // Выбранное время фразы-подсказки (настоящее / прошедшее)
  const [hintTense, setHintTense] = useState<'present' | 'past'>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('ulpana_flashcard_hint_tense');
        if (saved === 'present' || saved === 'past') return saved;
      } catch {}
    }
    return 'present';
  });

  const handleSelectTense = (tense: 'present' | 'past') => {
    setHintTense(tense);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('ulpana_flashcard_hint_tense', tense);
      } catch {}
    }
  };

  const [isPlayingHint, setIsPlayingHint] = useState(false);
  const hintAudioRef = React.useRef<HTMLAudioElement | null>(null);

  // Очистка воспроизведения при переключении карточки
  React.useEffect(() => {
    if (hintAudioRef.current) {
      try {
        hintAudioRef.current.pause();
        hintAudioRef.current = null;
      } catch {}
    }
    setIsPlayingHint(false);
  }, [currentIndex, currentWord]);

  // Воспроизведение фразы из комплекса (Инварианты R-17, R-18, R-24)
  const handlePlayHintPhrase = async (targetTense?: 'present' | 'past') => {
    const tenseToUse = targetTense || hintTense;
    if (targetTense && targetTense !== hintTense) {
      handleSelectTense(targetTense);
    }

    const targetSentence = drillSentences.find((s) => s.tense === tenseToUse) || drillSentences[0];
    if (!targetSentence?.sentenceHe) return;

    let textToPlay = targetSentence.sentenceHe;
    if (userProfile.gender === 'female') {
      textToPlay = adaptSentenceForGender(
        targetSentence.sentenceHe,
        targetSentence.sentenceTranscription || '',
        'female'
      ).sentenceHe;
    }

    if (hintAudioRef.current) {
      try {
        hintAudioRef.current.pause();
        hintAudioRef.current = null;
      } catch {}
    }
    stopSpeech();

    setIsPlayingHint(true);
    try {
      const gender = userProfile.gender ?? 'male';
      const speechRate = userProfile.speechRate || 1.0;
      const mp3Url = await getRecordedSentenceAudio(textToPlay, gender);

      if (mp3Url) {
        const audio = new Audio(mp3Url);
        hintAudioRef.current = audio;
        audio.playbackRate = Math.max(0.5, Math.min(1.5, speechRate));
        await new Promise<void>((resolve) => {
          audio.onended = () => resolve();
          audio.onerror = () => {
            speakHebrew(textToPlay, { rate: speechRate, gender }).then(resolve);
          };
          audio.play().catch(() => {
            speakHebrew(textToPlay, { rate: speechRate, gender }).then(resolve);
          });
        });
        return;
      }

      await speakHebrew(textToPlay, { rate: speechRate, gender });
    } finally {
      setIsPlayingHint(false);
    }
  };

  const triad = useMemo(() => {
    if (!currentWord) return null;
    if (
      currentWord.partOfSpeech === 'verb' ||
      currentWord.hebrew.startsWith('לִ') ||
      currentWord.hebrew.startsWith('לְ') ||
      currentWord.hebrew.startsWith('לַ') ||
      currentWord.hebrew.startsWith('לָ') ||
      Boolean(currentWord.root)
    ) {
      return extractVerbTriad(currentWord);
    }
    return null;
  }, [currentWord]);

  if (!currentWord) return null;

  const pictogram = getHebrewPictogram(currentWord.hebrew);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5">
      {/* Сама карточка (прокручивается внутри, чтобы нижние кнопки всегда оставались на первом экране) */}
      <div
        onClick={onFlipCard}
        className={`flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white dark:bg-zinc-900 border-2 rounded-[28px] p-3.5 sm:p-6 flex flex-col cursor-pointer shadow-lg transition duration-300 relative select-none ${
          !isFlipped
            ? 'border-zinc-200 dark:border-zinc-800 hover:border-blue-500/50 text-center justify-between'
            : 'border-blue-500/35 dark:border-blue-500/40 text-left gap-3'
        }`}
      >
        {!isFlipped ? (
          <>
            {/* Верхняя мета-строка внутри карточки (пиктограмма, управление, подсказка) */}
            <div className="w-full flex items-center justify-between gap-2 min-h-[36px]">
              <div className="flex items-center gap-1.5 flex-wrap">
                {pictogram && (() => {
                  const isMale = pictogram.includes('♂');
                  const isFemale = pictogram.includes('♀');
                  return (
                    <span
                      className={`inline-flex items-center justify-center text-base sm:text-lg px-2.5 py-0.5 rounded-xl border font-bold select-none shadow-2xs ${
                        isMale
                          ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                          : isFemale
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {pictogram}
                    </span>
                  );
                })()}

                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    isCurrentCardFrontRussian
                      ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300/60'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {isCurrentCardFrontRussian
                    ? 'Русский → Иврит'
                    : triad?.binyanClean || 'Иврит → Русский'}
                </span>

                {triad?.prepositionInfo && (
                  <span
                    className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300/60 shadow-2xs"
                    title={`Управление: ${triad.prepositionInfo.ruleRu}`}
                  >
                    + {triad.prepositionInfo.preposition}
                  </span>
                )}
              </div>

              {tip && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsTipOpen(true);
                  }}
                  className="h-9 px-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200/80 dark:border-amber-800/80 transition shadow-2xs cursor-pointer flex items-center gap-1 text-xs font-bold shrink-0"
                  title={`Лингвистическая подсказка: ${tip.ruleTitle}`}
                >
                  <span>💡</span>
                  <span className="hidden sm:inline">Правило</span>
                </button>
              )}
            </div>

            {/* Центральное крупное слово */}
            <div className="my-auto py-5 sm:py-6 space-y-3 w-full">
              {isCurrentCardFrontRussian ? (
                <>
                  <div className="text-xs uppercase tracking-wider font-semibold text-zinc-400">
                    Вспомните на иврите
                  </div>
                  <div
                    className={`${russianFrontSizeClass} font-extrabold text-zinc-900 dark:text-zinc-50 font-sans tracking-tight leading-tight max-w-md mx-auto break-words`}
                  >
                    {currentWord.translation}
                  </div>
                </>
              ) : (
                <>
                  <div
                    dir="rtl"
                    className={`${hebrewFrontSizeClass} font-bold leading-[1.42] text-zinc-900 dark:text-zinc-50 break-words ${
                      isCursive ? 'font-cursive text-blue-600 dark:text-blue-400' : 'font-hebrew'
                    }`}
                  >
                    {userProfile.showNikkud ? currentWord.hebrew : currentWord.hebrewPlain}
                  </div>
                  {userProfile.showTranscription && getWordTranscription(currentWord) && (
                    <p className={`${transcriptionFrontSizeClass} font-semibold text-blue-600 dark:text-blue-400`}>
                      [{getWordTranscription(currentWord)}]
                    </p>
                  )}
                </>
              )}
              <p className="text-xs sm:text-sm text-zinc-400 font-medium pt-1">
                Нажмите на карточку, чтобы увидеть ответ
              </p>
            </div>

            {/* Нижняя зона большого пальца внутри карточки: оба варианта фразы + крупная кнопка озвучки */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full space-y-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800"
            >
              <ComplexVerbHintBlock
                currentWord={currentWord}
                userProfile={userProfile}
                isFlipped={isFlipped}
                selectedTense={hintTense}
                onSelectTense={handleSelectTense}
                onPlayHint={handlePlayHintPhrase}
                isPlaying={isPlayingHint}
              />

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSpeakHebrew(currentWord.hebrew);
                }}
                className="w-full h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/70 font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-xs cursor-pointer"
                title={
                  isCurrentCardFrontRussian ? 'Озвучить инфинитив' : 'Озвучить'
                }
              >
                <Volume2 className="w-5 h-5" />
                <span>{isCurrentCardFrontRussian ? 'Озвучить подсказку' : 'Озвучить'}</span>
              </button>
            </div>
          </>
        ) : (
          /* Оборотная сторона («Всё сразу», без дублей и 9px текста, с кликабельной фразой R-20) */
          <div className="w-full space-y-3 animate-in fade-in">
            {/* 1. Герой-ответ: мета-строка + крупный перевод / иврит + кнопка озвучки */}
            <div className="space-y-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {pictogram && (() => {
                    const isMale = pictogram.includes('♂');
                    const isFemale = pictogram.includes('♀');
                    return (
                      <span
                        className={`inline-flex items-center justify-center text-sm sm:text-base px-2 py-0.5 rounded-lg border font-bold select-none ${
                          isMale
                            ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                            : isFemale
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        {pictogram}
                      </span>
                    );
                  })()}

                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                    {isCurrentCardFrontRussian ? 'Рус → Ивр' : 'Ивр → Рус'}
                  </span>

                  {triad && (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/70 text-blue-800 dark:text-blue-200">
                      {triad.binyanClean || triad.binyan}
                    </span>
                  )}

                  {triad?.prepositionInfo && (
                    <span
                      className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300/50"
                      title={`Управление: ${triad.prepositionInfo.ruleRu}`}
                    >
                      + {triad.prepositionInfo.preposition}
                    </span>
                  )}
                </div>

                {tip && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsTipOpen(true);
                    }}
                    className="h-8 px-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/70 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800 text-xs font-bold flex items-center gap-1 transition active:scale-95 cursor-pointer shrink-0"
                    title={`Лингвистическая подсказка: ${tip.ruleTitle}`}
                  >
                    <span>💡</span>
                    <span>Правило</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-0.5">
                <div className="min-w-0 flex-1 space-y-1">
                  {isCurrentCardFrontRussian ? (
                    <>
                      <div
                        dir="rtl"
                        className={`${backHebrewHeroSizeClass} font-bold leading-[1.3] text-zinc-900 dark:text-zinc-50 break-words text-right ${
                          isCursive ? 'font-cursive text-blue-600 dark:text-blue-400' : 'font-hebrew'
                        }`}
                      >
                        {userProfile.showNikkud ? currentWord.hebrew : currentWord.hebrewPlain}
                      </div>
                      <div className="flex items-baseline gap-2 flex-wrap">
                        {getWordTranscription(currentWord) && (
                          <span className={`${transcriptionFrontSizeClass} font-semibold text-blue-600 dark:text-blue-400`}>
                            [{getWordTranscription(currentWord)}]
                          </span>
                        )}
                        <span className="text-base sm:text-lg font-bold text-zinc-600 dark:text-zinc-300">
                          — {currentWord.translation}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className={`${backRussianSizeClass} font-extrabold text-zinc-900 dark:text-zinc-50 leading-tight break-words`}>
                        {currentWord.translation}
                      </div>
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <span
                          dir="rtl"
                          className={`${backHebrewSizeClass} font-bold leading-[1.3] ${
                            isCursive ? 'font-cursive text-blue-600 dark:text-blue-400' : 'font-hebrew text-blue-600 dark:text-blue-400'
                          }`}
                        >
                          {userProfile.showNikkud ? currentWord.hebrew : currentWord.hebrewPlain}
                        </span>
                        {getWordTranscription(currentWord) && (
                          <span className="text-base sm:text-lg font-semibold text-zinc-500 dark:text-zinc-400">
                            [{getWordTranscription(currentWord)}]
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSpeakHebrew(currentWord.hebrew);
                  }}
                  aria-label="Озвучить слово"
                  title="Озвучить"
                  className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-600 dark:text-blue-400 border border-blue-200/80 dark:border-blue-800/70 flex items-center justify-center shrink-0 transition active:scale-95 shadow-xs cursor-pointer"
                >
                  <Volume2 className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* 2. Единый блок фразы-примера (Наст. | Прош. + кликабельные слова R-20) */}
            <ComplexVerbHintBlock
              currentWord={currentWord}
              userProfile={userProfile}
              isFlipped={isFlipped}
              selectedTense={hintTense}
              onSelectTense={handleSelectTense}
              onPlayHint={handlePlayHintPhrase}
              isPlaying={isPlayingHint}
              onLookupWord={(payload) => setSelectedLookup(payload)}
            />

            {/* 3. Грамматика (VerbTriadBlock с кнопками озвучки в семье корня) */}
            {triad ? (
              <VerbTriadBlock
                triad={triad}
                showNikkud={userProfile.showNikkud}
                speechRate={userProfile.speechRate || 0.7}
                onSpeakHebrew={onSpeakHebrew}
                onOpenPealim={() => onOpenPealim(currentWord)}
                onSelectRelatedWord={(rw) =>
                  setSelectedLookup({
                    word: rw.hebrew || rw.hebrewPlain,
                    context: '',
                  })
                }
              />
            ) : (
              (currentWord.root ||
                currentWord.partOfSpeech === 'verb' ||
                currentWord.hebrew.startsWith('לִ') ||
                currentWord.hebrew.startsWith('לְ') ||
                currentWord.hebrew.startsWith('לַ') ||
                currentWord.hebrew.startsWith('לָ')) && (
                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  {currentWord.root && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300/40">
                      <span>שורש:</span>
                      <span dir="rtl">{currentWord.root}</span>
                    </span>
                  )}

                  {(currentWord.partOfSpeech === 'verb' ||
                    currentWord.hebrew.startsWith('לִ') ||
                    currentWord.hebrew.startsWith('לְ') ||
                    currentWord.hebrew.startsWith('לַ') ||
                    currentWord.hebrew.startsWith('לָ') ||
                    Boolean(currentWord.root)) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenPealim(currentWord);
                      }}
                      className="flex-1 min-w-[200px] h-10 px-3 rounded-xl bg-purple-50 dark:bg-purple-950/70 hover:bg-purple-100 text-purple-700 dark:text-purple-300 text-xs sm:text-sm font-bold border border-purple-300/60 dark:border-purple-800 flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>Пеалим — все времена и семья корня</span>
                    </button>
                  )}
                </div>
              )
            )}
          </div>
        )}
      </div>

      {/* Действия для лицевой стороны (!isFlipped) — всегда закреплены снизу */}
      {!isFlipped ? (
        <div className="shrink-0 space-y-2 pb-[max(2px,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={onPrevWord}
              className="h-13 w-13 sm:w-auto sm:px-5 rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 disabled:opacity-25 disabled:cursor-not-allowed hover:bg-zinc-50 dark:hover:bg-zinc-800 font-bold text-sm shadow-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer shrink-0"
              title="Предыдущее слово"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="hidden sm:inline">Назад</span>
            </button>

            <button
              type="button"
              onClick={onFlipCard}
              className="flex-1 h-13 px-5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-base shadow-md flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
            >
              <RotateCw className="w-5 h-5" />
              <span>Показать ответ</span>
            </button>
          </div>
        </div>
      ) : (
        /* Действия для открытой карточки (isFlipped) — всегда закреплены на первом экране */
        <div className="shrink-0 space-y-1.5 pb-[max(2px,env(safe-area-inset-bottom))] animate-in fade-in">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => onNextWord(1)}
              className="h-14 px-2 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-2 border-rose-400/80 dark:border-rose-700 font-extrabold text-[15px] sm:text-base shadow-sm transition active:scale-95 flex flex-col items-center justify-center cursor-pointer"
              title="Забыл (повторить скоро)"
            >
              <span>Забыл</span>
            </button>

            <button
              type="button"
              onClick={() => onNextWord(3)}
              className="h-14 px-2 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-2 border-amber-400/80 dark:border-amber-700 font-extrabold text-[15px] sm:text-base shadow-sm transition active:scale-95 flex flex-col items-center justify-center cursor-pointer"
              title="С трудом"
            >
              <span>С трудом</span>
            </button>

            <button
              type="button"
              onClick={() => onNextWord(5)}
              className="h-14 px-2 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-2 border-emerald-400/80 dark:border-emerald-700 font-extrabold text-[15px] sm:text-base shadow-sm transition active:scale-95 flex flex-col items-center justify-center cursor-pointer"
              title="Легко"
            >
              <span>Легко</span>
            </button>
          </div>

          <div className="flex items-center justify-between pt-0.5 px-1">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={onPrevWord}
              className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition inline-flex items-center gap-1 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer py-1"
              title="Предыдущее слово"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Назад</span>
            </button>

            <button
              type="button"
              onClick={onFlipCard}
              className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition inline-flex items-center gap-1 cursor-pointer py-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {cardDirection === 'ru-he'
                  ? 'Скрыть иврит'
                  : 'Перевернуть обратно'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Шторка лингвистической подсказки */}
      <LinguisticTipDrawer
        isOpen={isTipOpen}
        onClose={() => setIsTipOpen(false)}
        tip={tip}
        userProfile={userProfile}
      />

      {/* Всплывающая карточка разбора слова из фразы или семьи корня (R-20) */}
      {selectedLookup && (
        <WordLookupModal
          word={selectedLookup.word}
          context={selectedLookup.context || undefined}
          sentenceTranslation={selectedLookup.sentenceTranslation}
          sentenceTranscription={selectedLookup.sentenceTranscription}
          isOpen={Boolean(selectedLookup)}
          onClose={() => setSelectedLookup(null)}
          userProfile={userProfile}
        />
      )}
    </div>
  );
};
