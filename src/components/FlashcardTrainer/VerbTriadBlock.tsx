import React from 'react';
import { Volume2, Sparkles } from 'lucide-react';
import { VerbTriadInfo } from '@/lib/verbTriad';
import { RootRelatedWord } from '@/types';
import { stripNikkud } from '@/lib/transcription';
import { speakHebrew } from '@/lib/speech';
import { usePealimAudio, resolvePealimFormAudioUrl } from '@/lib/pealimAudio';

interface VerbTriadBlockProps {
  triad: VerbTriadInfo;
  showNikkud?: boolean;
  speechRate?: number;
  onSpeakHebrew: (text: string) => void;
  onOpenPealim?: () => void;
  onSelectRelatedWord?: (word: RootRelatedWord) => void;
}

export const VerbTriadBlock: React.FC<VerbTriadBlockProps> = ({
  triad,
  showNikkud = true,
  speechRate = 0.7,
  onSpeakHebrew,
  onOpenPealim,
  onSelectRelatedWord,
}) => {
  const pealimAudio = usePealimAudio(triad.conjugation?.pealimPath);

  const speakFormWithPealim = (text: string, cellId?: string) => {
    const audioUrl = resolvePealimFormAudioUrl(pealimAudio, text, cellId);
    if (audioUrl) {
      speakHebrew(text, { rate: speechRate, audioUrl });
      return;
    }
    onSpeakHebrew(text);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full space-y-2.5 text-left select-text"
    >
      {/* 2 крупные кликабельные формы: Настоящее (он) и Прошедшее (он) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            speakFormWithPealim(triad.presentMasc.hebrew, 'AP-ms');
          }}
          className="bg-zinc-50 dark:bg-zinc-800/80 hover:bg-blue-50/70 dark:hover:bg-blue-950/40 p-2.5 sm:p-3 rounded-2xl border border-zinc-200 dark:border-zinc-700 hover:border-blue-300 dark:hover:border-blue-700 flex flex-col justify-between text-left transition active:scale-[0.98] cursor-pointer shadow-2xs"
          title="Озвучить настоящее время"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Наст. (он)
            </span>
            <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <div
            dir="rtl"
            className="text-2xl sm:text-[26px] font-bold font-hebrew text-zinc-900 dark:text-zinc-50 mt-1 leading-[1.3] text-right w-full"
          >
            {showNikkud ? triad.presentMasc.hebrew : stripNikkud(triad.presentMasc.hebrew)}
          </div>
          {triad.presentMasc.transcription && (
            <div className="text-xs sm:text-sm text-blue-600 dark:text-blue-400 font-semibold truncate mt-0.5">
              {triad.presentMasc.transcription}
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            speakFormWithPealim(triad.pastHe.hebrew, 'PERF-3ms');
          }}
          className="bg-zinc-50 dark:bg-zinc-800/80 hover:bg-blue-50/70 dark:hover:bg-blue-950/40 p-2.5 sm:p-3 rounded-2xl border border-zinc-200 dark:border-zinc-700 hover:border-blue-300 dark:hover:border-blue-700 flex flex-col justify-between text-left transition active:scale-[0.98] cursor-pointer shadow-2xs"
          title="Озвучить прошедшее время"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Прош. (он)
            </span>
            <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <div
            dir="rtl"
            className="text-2xl sm:text-[26px] font-bold font-hebrew text-zinc-900 dark:text-zinc-50 mt-1 leading-[1.3] text-right w-full"
          >
            {showNikkud ? triad.pastHe.hebrew : stripNikkud(triad.pastHe.hebrew)}
          </div>
          {triad.pastHe.transcription && (
            <div className="text-xs sm:text-sm text-blue-600 dark:text-blue-400 font-semibold truncate mt-0.5">
              {triad.pastHe.transcription}
            </div>
          )}
        </button>
      </div>

      {/* Компактная строка: Управление предлогом + Корень (שורש) */}
      {(triad.prepositionInfo || triad.root) && (
        <div className="px-3 py-2 rounded-2xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-between gap-2 text-xs flex-wrap">
          {triad.prepositionInfo ? (
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <span className="text-zinc-500 dark:text-zinc-400">Управление:</span>
              <strong className="text-emerald-700 dark:text-emerald-400 font-bold">
                {triad.prepositionInfo.ruleRu}
              </strong>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSpeakHebrew(triad.prepositionInfo!.exampleHe);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300 font-bold cursor-pointer active:scale-95"
                title={`Озвучить пример: ${triad.prepositionInfo.exampleRu}`}
              >
                <span dir="rtl" className="font-hebrew">
                  {showNikkud
                    ? triad.prepositionInfo.exampleHe
                    : stripNikkud(triad.prepositionInfo.exampleHe)}
                </span>
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          ) : (
            <span className="text-zinc-500 dark:text-zinc-400 font-semibold">
              {triad.binyanClean || triad.binyan}
            </span>
          )}

          {triad.root && (
            <span
              className="font-bold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-200 border border-amber-300/50 shrink-0"
              dir="rtl"
            >
              שורש: {triad.root}
            </span>
          )}
        </div>
      )}

      {/* Семья корня: каждое слово с чёткой крупной кнопкой озвучки 🔊 и открытием карточки */}
      {triad.relatedWords && triad.relatedWords.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-zinc-500 dark:text-zinc-400 px-0.5">
            <span>Семья корня:</span>
            <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
              {triad.relatedWords.length}{' '}
              {triad.relatedWords.length === 1 ? 'слово' : 'слова'}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {triad.relatedWords.map((rw, idx) => (
              <div
                key={`rw-${idx}-${rw.hebrew}`}
                className="inline-flex items-center rounded-xl bg-zinc-50 dark:bg-zinc-800/90 border border-zinc-200 dark:border-zinc-700 hover:border-blue-300 dark:hover:border-blue-700 shadow-2xs transition overflow-hidden"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onSelectRelatedWord) {
                      onSelectRelatedWord(rw);
                    } else {
                      speakFormWithPealim(rw.hebrew);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-xs font-semibold hover:bg-blue-50/70 dark:hover:bg-blue-950/40 transition cursor-pointer"
                  title={`Открыть карточку слова: ${rw.translation}`}
                >
                  <span
                    dir="rtl"
                    className="font-hebrew text-base font-bold text-zinc-900 dark:text-zinc-100 leading-snug"
                  >
                    {showNikkud ? rw.hebrew : (rw.hebrewPlain || stripNikkud(rw.hebrew))}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-[130px]">
                    · {rw.translation}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    speakFormWithPealim(rw.hebrew);
                  }}
                  aria-label={`Озвучить: ${rw.translation}`}
                  title={`Озвучить: ${rw.translation}`}
                  className="w-9 h-9 flex items-center justify-center border-l border-zinc-200 dark:border-zinc-700 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition cursor-pointer shrink-0 active:scale-95"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Кнопка перехода в подробные таблицы Pealim */}
      {onOpenPealim && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenPealim();
          }}
          className="w-full h-10 px-3 rounded-xl bg-purple-50 dark:bg-purple-950/70 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 text-xs sm:text-sm font-bold border border-purple-300/60 dark:border-purple-800 shadow-2xs flex items-center justify-center gap-1.5 transition active:scale-[0.99] cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Пеалим — все времена и семья корня</span>
        </button>
      )}
    </div>
  );
};
