import React, { useMemo } from 'react';
import { Sparkles, Volume2 } from 'lucide-react';
import { Word, UserProfile } from '@/types';
import { getVerbDrillSentences } from '@/data/verbSentencesData';
import { adaptSentenceForGender } from '@/lib/drills/sentenceGenderAdapter';
import { stripNikkud, tokenizeText, cleanHebrewToken } from '@/lib/transcription';

export interface SentenceLookupPayload {
  word: string;
  context: string;
  sentenceTranslation?: string;
  sentenceTranscription?: string;
}

export interface ComplexVerbHintBlockProps {
  currentWord: Word;
  userProfile: UserProfile;
  isFlipped: boolean;
  selectedTense: 'present' | 'past';
  onSelectTense: (tense: 'present' | 'past') => void;
  onPlayHint: (tense?: 'present' | 'past') => void;
  isPlaying: boolean;
  onLookupWord?: (payload: SentenceLookupPayload) => void;
}

export const ComplexVerbHintBlock: React.FC<ComplexVerbHintBlockProps> = ({
  currentWord,
  userProfile,
  isFlipped,
  selectedTense,
  onSelectTense,
  onPlayHint,
  isPlaying,
  onLookupWord,
}) => {
  const raw = (currentWord.hebrewPlain || currentWord.hebrew || '').trim();

  // Извлекаем фразы из матрицы предложений Комплекса (R-18)
  const drillSentences = useMemo(() => {
    return getVerbDrillSentences(raw);
  }, [raw]);

  // Если это не глагол или для него нет фраз в Комплексе — компонент не отображается
  if (drillSentences.length === 0) {
    return null;
  }

  const hasPresent = drillSentences.some((s) => s.tense === 'present');
  const hasPast = drillSentences.some((s) => s.tense === 'past');

  const activeSentence = useMemo(() => {
    const match = drillSentences.find((s) => s.tense === selectedTense) || drillSentences[0];
    if (userProfile.gender === 'female' && match?.sentenceHe) {
      const adapted = adaptSentenceForGender(
        match.sentenceHe,
        match.sentenceTranscription || '',
        'female'
      );
      return {
        ...match,
        sentenceHe: adapted.sentenceHe,
        sentenceTranscription: adapted.sentenceTranscription,
      };
    }
    return match;
  }, [drillSentences, selectedTense, userProfile.gender]);

  const sentenceDisplayText = activeSentence
    ? userProfile.showNikkud
      ? activeSentence.sentenceHe
      : stripNikkud(activeSentence.sentenceHe)
    : '';

  const sentenceTokens = useMemo(() => {
    if (!isFlipped || !activeSentence?.sentenceHe) return [];
    return tokenizeText(activeSentence.sentenceHe);
  }, [isFlipped, activeSentence?.sentenceHe]);

  // Оборотная сторона: единый блок с кликабельными словами (R-20) и переключением Наст./Прош.
  if (isFlipped && activeSentence) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-2xl bg-blue-50/80 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-800/60 p-3 space-y-2.5 text-left select-none"
      >
        <div className={`grid gap-2 ${hasPresent && hasPast ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {hasPresent && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectTense('present');
                onPlayHint('present');
              }}
              className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer border ${
                selectedTense === 'present'
                  ? isPlaying
                    ? 'bg-blue-700 border-blue-700 text-white ring-2 ring-blue-400/50 animate-pulse shadow-xs'
                    : 'bg-blue-600 border-blue-600 text-white shadow-xs'
                  : 'bg-white/90 dark:bg-zinc-900/90 border-blue-200/80 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-blue-400'
              }`}
              title="Воспроизвести фразу (настоящее время)"
              aria-label="Воспроизвести фразу: настоящее время"
            >
              <Volume2 className={`w-4 h-4 shrink-0 ${isPlaying && selectedTense === 'present' ? 'animate-pulse' : ''}`} />
              <span>Наст.</span>
            </button>
          )}

          {hasPast && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectTense('past');
                onPlayHint('past');
              }}
              className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer border ${
                selectedTense === 'past'
                  ? isPlaying
                    ? 'bg-blue-700 border-blue-700 text-white ring-2 ring-blue-400/50 animate-pulse shadow-xs'
                    : 'bg-blue-600 border-blue-600 text-white shadow-xs'
                  : 'bg-white/90 dark:bg-zinc-900/90 border-blue-200/80 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-blue-400'
              }`}
              title="Воспроизвести фразу (прошедшее время)"
              aria-label="Воспроизвести фразу: прошедшее время"
            >
              <Volume2 className={`w-4 h-4 shrink-0 ${isPlaying && selectedTense === 'past' ? 'animate-pulse' : ''}`} />
              <span>Прош.</span>
            </button>
          )}
        </div>

        {/* Кликабельные слова предложения (R-20) */}
        <div
          dir="rtl"
          role="group"
          aria-label={sentenceDisplayText}
          className="flex flex-wrap gap-1.5 items-center"
        >
          {sentenceTokens.map((tok, idx) => {
            const label = userProfile.showNikkud ? tok.text : stripNikkud(tok.text);
            if (!tok.isHebrew || !onLookupWord) {
              return (
                <span
                  key={idx}
                  className="text-xl sm:text-2xl font-bold font-hebrew text-zinc-900 dark:text-zinc-100 leading-[1.35]"
                >
                  {label}
                </span>
              );
            }
            return (
              <button
                key={idx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const clean = cleanHebrewToken(tok.text);
                  onLookupWord({
                    word: clean || tok.cleanText || tok.text,
                    context: activeSentence.sentenceHe,
                    sentenceTranslation: activeSentence.sentenceRu,
                    sentenceTranscription: activeSentence.sentenceTranscription,
                  });
                }}
                className="text-xl sm:text-2xl font-bold font-hebrew text-zinc-900 dark:text-zinc-50 bg-white dark:bg-zinc-900 border border-blue-200/80 dark:border-blue-800/60 hover:border-blue-500 px-2 py-0.5 rounded-xl transition active:scale-95 cursor-pointer leading-[1.35]"
                title="Нажмите для разбора слова"
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="space-y-0.5">
          {userProfile.showTranscription && activeSentence.sentenceTranscription && (
            <div className="text-xs sm:text-sm font-medium text-zinc-600 dark:text-zinc-400">
              {activeSentence.sentenceTranscription}
            </div>
          )}
          {activeSentence.sentenceRu && (
            <div className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100">
              {activeSentence.sentenceRu}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Лицевая сторона: 1 компактная строка — кнопки «🔊 Наст.» и «🔊 Прош.» (без лишней третьей кнопки!)
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-md mx-auto select-none"
    >
      <div className="flex items-center gap-2">
        <div className="hidden sm:flex items-center gap-1 text-amber-700 dark:text-amber-300 font-bold text-xs shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>Подсказка:</span>
        </div>
        <span className="sr-only sm:hidden">Подсказка:</span>

        <div className={`flex-1 grid gap-2 ${hasPresent && hasPast ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {hasPresent && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectTense('present');
                onPlayHint('present');
              }}
              className={`h-10 px-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer border shadow-2xs ${
                selectedTense === 'present'
                  ? isPlaying
                    ? 'bg-amber-600 border-amber-600 text-white ring-2 ring-amber-400/50 animate-pulse'
                    : 'bg-gradient-to-r from-amber-500 to-orange-500 border-amber-500 text-white hover:from-amber-600 hover:to-orange-600'
                  : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300/70 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50'
              }`}
              title="Воспроизвести фразу (настоящее время)"
              aria-label="Воспроизвести фразу: настоящее время"
            >
              <Volume2 className={`w-4 h-4 shrink-0 ${isPlaying && selectedTense === 'present' ? 'animate-pulse' : ''}`} />
              <span>Наст.</span>
            </button>
          )}

          {hasPast && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectTense('past');
                onPlayHint('past');
              }}
              className={`h-10 px-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer border shadow-2xs ${
                selectedTense === 'past'
                  ? isPlaying
                    ? 'bg-amber-600 border-amber-600 text-white ring-2 ring-amber-400/50 animate-pulse'
                    : 'bg-gradient-to-r from-amber-500 to-orange-500 border-amber-500 text-white hover:from-amber-600 hover:to-orange-600'
                  : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300/70 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50'
              }`}
              title="Воспроизвести фразу (прошедшее время)"
              aria-label="Воспроизвести фразу: прошедшее время"
            >
              <Volume2 className={`w-4 h-4 shrink-0 ${isPlaying && selectedTense === 'past' ? 'animate-pulse' : ''}`} />
              <span>Прош.</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
