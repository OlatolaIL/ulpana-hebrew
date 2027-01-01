import React from 'react';
import { Volume2, ArrowLeft, ArrowRight } from 'lucide-react';
import { Word, UserProfile } from '@/types';

interface ListeningModeProps {
  currentWord: Word;
  currentIndex: number;
  quizOptions: string[];
  selectedAnswer: string | null;
  userProfile: UserProfile;
  onQuizSelect: (option: string) => void;
  onPrevWord: () => void;
  onAdvanceNext: () => void;
  onSpeakHebrew: (text: string) => void;
}

export const ListeningMode: React.FC<ListeningModeProps> = ({
  currentWord,
  currentIndex,
  quizOptions,
  selectedAnswer,
  userProfile,
  onQuizSelect,
  onPrevWord,
  onAdvanceNext,
  onSpeakHebrew,
}) => {
  if (!currentWord) return null;
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-[28px] p-4 sm:p-6 border-2 border-zinc-200 dark:border-zinc-800 shadow-lg space-y-5">
      <div className="text-center py-3 sm:py-5">
        <button
          onClick={() => onSpeakHebrew(currentWord.hebrew)}
          className="w-24 h-24 mx-auto rounded-full bg-blue-600 text-white flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition cursor-pointer"
          title="Прослушать снова"
        >
          <Volume2 className="w-10 h-10" />
        </button>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 font-medium mt-3">
          Нажмите, чтобы прослушать слово ещё раз
        </p>
      </div>

      {/* Варианты ответов */}
      <div className="grid grid-cols-1 gap-2.5">
        {quizOptions.map((opt, i) => {
          const isSelected = selectedAnswer === opt;
          const correctOpt = currentWord.translation;
          const isCorrect = opt === correctOpt;

          let btnClass =
            'bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 border-zinc-200 dark:border-zinc-700';

          if (selectedAnswer) {
            if (isCorrect) {
              btnClass = 'bg-emerald-600 text-white border-emerald-600 font-bold';
            } else if (isSelected) {
              btnClass = 'bg-red-600 text-white border-red-600';
            }
          }

          return (
            <button
              key={i}
              disabled={selectedAnswer !== null}
              onClick={() => onQuizSelect(opt)}
              dir="ltr"
              className={`min-h-[56px] p-4 rounded-2xl border-2 text-base font-bold transition cursor-pointer text-left active:scale-[0.99] ${btnClass}`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {/* Навигация в режиме аудирования */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
        <button
          type="button"
          disabled={currentIndex === 0}
          onClick={onPrevWord}
          className="h-12 px-4 rounded-2xl border border-zinc-200 dark:border-zinc-700 text-sm font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-25 disabled:cursor-not-allowed transition flex items-center gap-1.5 cursor-pointer"
          title="Предыдущее слово"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Назад</span>
        </button>

        <button
          type="button"
          onClick={onAdvanceNext}
          className="h-12 px-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-sm font-bold text-zinc-700 dark:text-zinc-200 transition flex items-center gap-1.5 cursor-pointer"
          title="Перейти к следующему слову"
        >
          <span>Пропустить</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
