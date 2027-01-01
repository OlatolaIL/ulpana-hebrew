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
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center p-0.5 rounded-xl bg-white/90 dark:bg-zinc-900/90 border border-blue-200/70 dark:border-zinc-700">
            {hasPresent && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTense('present');
                  onPlayHint('present');
                }}
                className={`px-2.5 py-1 rounded-lg text-xs transition cursor-pointer ${
                  selectedTense === 'present'
                    ? 'bg-blue-600 text-white shadow-2xs font-bold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 font-semibold'
                }`}
                title="Настоящее время фразы из комплекса"
              >
                Наст.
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
                className={`px-2.5 py-1 rounded-lg text-xs transition cursor-pointer ${
                  selectedTense === 'past'
                    ? 'bg-blue-600 text-white shadow-2xs font-bold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 font-semibold'
                }`}
                title="Прошедшее время фразы из комплекса"
              >
                Прош.
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlayHint();
            }}
            className={`h-8 px-3 rounded-xl font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-xs shrink-0 ${
              isPlaying
                ? 'bg-blue-700 text-white ring-2 ring-blue-400/50 animate-pulse'
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
            title={`Воспроизвести фразу из комплекса (${
              selectedTense === 'present' ? 'настоящее' : 'прошедшее'
            } время)`}
          >
            <Volume2 className="w-3.5 h-3.5 shrink-0" />
            <span>{isPlaying ? 'Играет...' : 'Слушать'}</span>
          </button>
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

  // Лицевая сторона: компактная полоска выбора Наст./Прош. + кнопка аудио-подсказки (без спойлера текста!)
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-md mx-auto flex flex-col items-center select-none"
    >
      <div className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-2xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-300/70 dark:border-amber-700/60 shadow-2xs text-xs flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden sm:flex items-center gap-1 text-amber-700 dark:text-amber-300 font-bold text-xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>Подсказка:</span>
          </div>
          <span className="sr-only sm:hidden">Подсказка:</span>

          <div className="inline-flex items-center p-0.5 rounded-xl bg-amber-200/60 dark:bg-zinc-800/90 border border-amber-300/50 dark:border-zinc-700/70">
            {hasPresent && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTense('present');
                  onPlayHint('present');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                  selectedTense === 'present'
                    ? 'bg-white dark:bg-zinc-900 text-amber-800 dark:text-amber-200 shadow-2xs font-bold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 font-semibold'
                }`}
                title="Настоящее время фразы из комплекса (нажмите для переключения и озвучки)"
              >
                Наст.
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
                className={`px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                  selectedTense === 'past'
                    ? 'bg-white dark:bg-zinc-900 text-amber-800 dark:text-amber-200 shadow-2xs font-bold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 font-semibold'
                }`}
                title="Прошедшее время фразы из комплекса (нажмите для переключения и озвучки)"
              >
                Прош.
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlayHint();
          }}
          className={`flex-1 min-w-[140px] h-9 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer shadow-xs ${
            isPlaying
              ? 'bg-amber-600 text-white ring-2 ring-amber-400/50 animate-pulse'
              : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white'
          }`}
          title={`Воспроизвести фразу из комплекса (${
            selectedTense === 'present' ? 'настоящее' : 'прошедшее'
          } время)`}
        >
          <Volume2 className="w-4 h-4 shrink-0" />
          <span className="truncate">{isPlaying ? 'Играет...' : 'Воспроизвести фразу'}</span>
        </button>
      </div>
    </div>
  );
};
