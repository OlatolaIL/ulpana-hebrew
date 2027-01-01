import React, { useState } from 'react';
import {
  Layers,
  Hammer,
  Headphones,
  Play,
  Columns2,
  ArrowLeftRight,
  Shuffle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Radio,
  X,
  Settings,
} from 'lucide-react';
import { Word, UserProfile } from '@/types';
import { isMainAdmin } from '@/lib/vipUsers';
import { stripNikkud } from '@/lib/transcription';
import { calculateWordMastery } from '@/lib/storage';
import { TrainerMode } from './types';

export type CardTextScale = 'normal' | 'large' | 'xl';

interface TrainerHeaderProps {
  displayTitle?: string;
  lessonId?: number;
  hasVerbs?: boolean;
  hasComplex?: boolean;
  isSplitMode: boolean;
  canSplit: boolean;
  activePartIndex: number;
  parts: Word[][];
  completedPartIndices: number[];
  currentWord?: Word;
  userProfile: UserProfile;
  mode: TrainerMode;
  cardDirection: 'he-ru' | 'ru-he' | 'carousel';
  isShuffled: boolean;
  shuffleToast: boolean;
  currentIndex: number;
  wordsLength: number;
  masterWordsLength: number;
  textScale?: CardTextScale;
  onChangeTextScale?: (scale: CardTextScale) => void;
  onToggleNikkud?: () => void;
  onToggleTranscription?: () => void;
  onClose?: () => void;
  onSetMode: (mode: TrainerMode) => void;
  onToggleSplitMode: () => void;
  onToggleDirection: () => void;
  onShuffleWords: () => void;
  onToggleFontStyle: () => void;
  onPrevWord: () => void;
  onAdvanceNext: () => void;
  onSelectPart: (index: number) => void;
  onOpenAdminTutor?: () => void;
}

export const TrainerHeader: React.FC<TrainerHeaderProps> = ({
  displayTitle,
  lessonId,
  hasVerbs,
  hasComplex,
  isSplitMode,
  canSplit,
  activePartIndex,
  parts,
  completedPartIndices,
  currentWord,
  userProfile,
  mode,
  cardDirection,
  isShuffled,
  shuffleToast,
  currentIndex,
  wordsLength,
  masterWordsLength,
  textScale = 'large',
  onChangeTextScale,
  onToggleNikkud,
  onToggleTranscription,
  onClose,
  onSetMode,
  onToggleSplitMode,
  onToggleDirection,
  onShuffleWords,
  onToggleFontStyle,
  onPrevWord,
  onAdvanceNext,
  onSelectPart,
  onOpenAdminTutor,
}) => {
  const isAdmin = isMainAdmin(userProfile);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const mastery = currentWord
    ? (() => {
        const stats =
          userProfile.flashcardStats?.[currentWord.id] ||
          userProfile.flashcardProgress?.[currentWord.id] ||
          (currentWord.hebrewPlain
            ? userProfile.flashcardStats?.[stripNikkud(currentWord.hebrewPlain)]
            : undefined) ||
          userProfile.flashcardStats?.[stripNikkud(currentWord.hebrew)];
        return calculateWordMastery(stats);
      })()
    : null;

  const progressPercent = wordsLength > 0 ? ((currentIndex + 1) / wordsLength) * 100 : 0;

  return (
    <div className="space-y-2">
      {/* 1. Компактная Focus-шапка в 1 строку: Закрыть · Заголовок/Счётчик/Прогресс · Настройки */}
      <div className="flex items-center gap-2 sm:gap-3 pt-0.5">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={lessonId ? `Вернуться в урок ${lessonId}` : 'Вернуться в словарик'}
            title={lessonId ? `Вернуться в урок ${lessonId}` : 'Вернуться в словарик'}
            className="w-10 h-10 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center shadow-xs transition active:scale-95 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-bold leading-none">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-zinc-900 dark:text-zinc-100 truncate">
                {displayTitle || 'Карточки'}
              </span>
              <span className="text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">
                · {currentIndex + 1}/{wordsLength}
              </span>
              {isSplitMode && canSplit && activePartIndex >= 0 && (
                <span className="hidden xs:inline text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 shrink-0">
                  Ч.{activePartIndex + 1}/{parts.length}
                </span>
              )}
            </div>
            {mastery && (
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${mastery.badgeBg}`}
                title={`Знание: ${mastery.score}% (${mastery.label})`}
              >
                <span className="sm:hidden">{mastery.score}%</span>
                <span className="hidden sm:inline">{`Знание: ${mastery.score}% (${mastery.label})`}</span>
              </span>
            )}
          </div>

          {/* Прогресс-бар */}
          <div className="w-full bg-zinc-200 dark:bg-zinc-800 h-2 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isSplitMode && canSplit && activePartIndex >= 0 ? 'bg-blue-600' : 'bg-indigo-600'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsSettingsOpen(true)}
          aria-label="Настройки тренировки"
          title="Размер текста, огласовки и дополнительные настройки"
          className="w-10 h-10 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center shadow-xs transition active:scale-95 shrink-0 cursor-pointer"
        >
          <Settings className="w-5 h-5" />
        </button>
      </div>

      {/* 2. Строка режимов с ПОДПИСЯМИ на мобильных (5 режимов в 1 тап) */}
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
        <button
          type="button"
          onClick={() => onSetMode('flip')}
          title="Флип (Классические карточки)"
          aria-label="Флип"
          className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0 whitespace-nowrap cursor-pointer ${
            mode === 'flip'
              ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span>Флип</span>
        </button>

        <button
          type="button"
          onClick={() => onSetMode('builder')}
          title="Конструктор (Сборка слова)"
          aria-label="Конструктор"
          className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0 whitespace-nowrap cursor-pointer ${
            mode === 'builder'
              ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          <Hammer className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Сборка</span>
          <span className="hidden sm:inline">Конструктор</span>
        </button>

        <button
          type="button"
          onClick={() => onSetMode('listening')}
          title="На слух (Викторина по аудио)"
          aria-label="На слух"
          className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0 whitespace-nowrap cursor-pointer ${
            mode === 'listening'
              ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          <Headphones className="w-3.5 h-3.5 shrink-0" />
          <span>На слух</span>
        </button>

        <button
          type="button"
          onClick={() => onSetMode('auto_audio')}
          title="Авто на слух (Пассивный плеер)"
          aria-label="Авто на слух"
          className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0 whitespace-nowrap cursor-pointer ${
            mode === 'auto_audio'
              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 border-indigo-600 text-white shadow-xs'
              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current shrink-0" />
          <span>Авто</span>
        </button>

        {(hasComplex ?? hasVerbs) && (
          <button
            type="button"
            onClick={() => onSetMode('complex')}
            title="Комплекс (Микро-фразы 3–4 слова, активная пауза и слуховой разбор)"
            aria-label="Комплекс"
            className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0 whitespace-nowrap cursor-pointer ${
              mode === 'complex'
                ? 'bg-gradient-to-r from-amber-500 to-orange-600 border-amber-500 text-white shadow-xs'
                : 'bg-white dark:bg-zinc-900 border-amber-200/80 dark:border-amber-900/60 text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Комплекс</span>
          </button>
        )}
      </div>

      {/* 3. Быстрые видимые переключатели в 1 компактную строку: Направление, Шрифт (דפוס/כתב), Части, Вразброс, Пагинация (десктоп) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {/* Переключатель направления карточек (Иврит ↔ Русский ↔ Карусель) */}
          <button
            type="button"
            onClick={onToggleDirection}
            className={`h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shadow-xs transition active:scale-95 shrink-0 cursor-pointer ${
              cardDirection === 'ru-he'
                ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                : cardDirection === 'carousel'
                ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-300 dark:border-purple-700 text-purple-900 dark:text-purple-200'
                : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
            }`}
            title={
              cardDirection === 'ru-he'
                ? 'Обратный: Русский → Иврит. Нажмите для режима Карусель'
                : cardDirection === 'carousel'
                ? 'Карусель: случайный/чередующийся порядок (то иврит, то русский). Нажмите для Иврит → Русский'
                : 'Прямой: Иврит → Русский. Нажмите для режима Русский → Иврит'
            }
          >
            <ArrowLeftRight
              className={`w-3.5 h-3.5 shrink-0 ${
                cardDirection === 'ru-he'
                  ? 'text-amber-600 dark:text-amber-400'
                  : cardDirection === 'carousel'
                  ? 'text-purple-600 dark:text-purple-400'
                  : 'text-blue-600 dark:text-blue-400'
              }`}
            />
            <span className="font-bold flex items-center gap-0.5 whitespace-nowrap">
              {cardDirection === 'ru-he' ? (
                <>
                  <span className="text-amber-700 dark:text-amber-300">Рус</span>
                  <span className="text-zinc-400">→</span>
                  <span>Ивр</span>
                </>
              ) : cardDirection === 'carousel' ? (
                <span className="text-purple-700 dark:text-purple-300">Карусель</span>
              ) : (
                <>
                  <span className="text-blue-600 dark:text-blue-400">Ивр</span>
                  <span className="text-zinc-400">→</span>
                  <span>Рус</span>
                </>
              )}
            </span>
          </button>

          {/* Переключатель шрифта (всегда видим!) */}
          <button
            type="button"
            onClick={onToggleFontStyle}
            className={`h-9 px-2.5 rounded-xl border shadow-xs text-xs font-semibold flex items-center gap-1.5 transition shrink-0 cursor-pointer active:scale-95 ${
              userProfile.fontStyle === 'cursive'
                ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
            }`}
            title="Переключить шрифт карточек: Печатный / Рукописный"
          >
            {userProfile.fontStyle === 'cursive' ? (
              <>
                <span className="font-cursive font-bold text-base text-blue-600 dark:text-blue-400 leading-none">
                  כתב
                </span>
                <span className="sm:hidden font-bold">Рук.</span>
                <span className="hidden sm:inline font-bold">Рукописный</span>
              </>
            ) : (
              <>
                <span className="font-hebrew font-bold text-xs text-zinc-700 dark:text-zinc-300 leading-none">
                  דפוס
                </span>
                <span className="sm:hidden font-bold">Печ.</span>
                <span className="hidden sm:inline font-bold">Печатный</span>
              </>
            )}
          </button>

          {/* Кнопка деления на части (если в колоде > 12 слов) */}
          {canSplit && (
            <button
              type="button"
              onClick={onToggleSplitMode}
              className={`h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shadow-xs transition active:scale-95 shrink-0 cursor-pointer ${
                isSplitMode
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-400 dark:border-blue-600 text-blue-700 dark:text-blue-300'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
              title={
                isSplitMode
                  ? 'Отключить режим частей'
                  : 'Разбить колоду на части по 7–10 слов'
              }
            >
              <Columns2
                className={`w-3.5 h-3.5 shrink-0 ${
                  isSplitMode ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-500 dark:text-zinc-400'
                }`}
              />
              <span>Части</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  isSplitMode
                    ? 'bg-blue-200 dark:bg-blue-800 text-blue-800 dark:text-blue-200'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                }`}
              >
                {parts.length}
              </span>
            </button>
          )}

          {/* Кнопка перемешивания слов (Shuffle) */}
          <button
            type="button"
            onClick={onShuffleWords}
            className={`h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shadow-xs transition active:scale-95 shrink-0 cursor-pointer ${
              shuffleToast
                ? 'bg-purple-100 dark:bg-purple-950/80 border-purple-400 dark:border-purple-600 text-purple-800 dark:text-purple-200 ring-2 ring-purple-400/50'
                : isShuffled
                ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 hover:bg-purple-100'
                : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
            }`}
            title="Перемешать слова (случайный порядок)"
            aria-label="Перемешать слова"
          >
            <Shuffle
              className={`w-3.5 h-3.5 transition-transform duration-300 ${
                shuffleToast
                  ? 'rotate-180 text-purple-600 dark:text-purple-400'
                  : isShuffled
                  ? 'text-purple-600 dark:text-purple-400'
                  : 'text-zinc-500'
              }`}
            />
            <span className="hidden sm:inline">
              {shuffleToast ? 'Перемешано!' : 'Вразброс'}
            </span>
          </button>

          {/* Голосовая тренировка карточек с ИИ-Учителем Аври (десктоп; на мобильном внутри ⚙️) */}
          {isAdmin && onOpenAdminTutor && (
            <button
              type="button"
              onClick={onOpenAdminTutor}
              className="hidden sm:flex h-9 px-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 shadow-xs text-xs font-bold items-center gap-1.5 transition active:scale-95 shrink-0 cursor-pointer"
              title="Учить эти карточки голосом в режиме Hands-Free с ИИ-Учителем Аври"
            >
              <Radio className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>С учителем Аври</span>
            </button>
          )}
        </div>

        {/* Пагинация на планшете и десктопе */}
        <div className="hidden sm:flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl border border-zinc-200/60 dark:border-zinc-700/60 shrink-0">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={onPrevWord}
            className="p-1 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-white dark:hover:bg-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-25 disabled:cursor-not-allowed transition cursor-pointer"
            title="Предыдущее слово (Стрелка влево)"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <div className="text-xs font-bold text-zinc-700 dark:text-zinc-300 px-1.5 min-w-[65px] text-center select-none font-hebrew flex flex-col items-center justify-center leading-tight">
            <span>{currentIndex + 1} из {wordsLength}</span>
            {isSplitMode && canSplit && activePartIndex >= 0 && (
              <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                Ч. {activePartIndex + 1}/{parts.length}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={currentIndex + 1 >= wordsLength}
            onClick={onAdvanceNext}
            className="p-1 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-white dark:hover:bg-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-25 disabled:cursor-not-allowed transition cursor-pointer"
            title="Следующее слово (Стрелка вправо)"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Навигация по частям (если включен режим частей) */}
      {isSplitMode && canSplit && (
        <div className="bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm p-2 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 flex items-center gap-1.5 overflow-x-auto scrollbar-none animate-in fade-in slide-in-from-top-1 duration-200">
          <span className="text-xs font-bold text-zinc-400 dark:text-zinc-500 pl-1.5 shrink-0">
            Части:
          </span>
          {parts.map((part, idx) => {
            const isActive = activePartIndex === idx;
            const isDone = completedPartIndices.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectPart(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-500/20'
                    : isDone
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/40'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                <span>Часть {idx + 1}</span>
                <span
                  className={`text-[11px] px-1.5 py-0.2 rounded-full font-semibold ${
                    isActive
                      ? 'bg-blue-700 text-white'
                      : isDone
                      ? 'bg-emerald-200/60 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200'
                      : 'bg-zinc-200/70 dark:bg-zinc-700/70 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {part.length}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onSelectPart(-1)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activePartIndex === -1
                ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-500/20'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Все вместе</span>
            <span
              className={`text-[11px] px-1.5 py-0.2 rounded-full font-semibold ${
                activePartIndex === -1
                  ? 'bg-indigo-700 text-white'
                  : 'bg-zinc-200/70 dark:bg-zinc-700/70 text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {masterWordsLength}
            </span>
          </button>
        </div>
      )}

      {/* Нижняя шторка дополнительных настроек тренировки (Bottom Sheet) */}
      {isSettingsOpen && (
        <div
          onClick={() => setIsSettingsOpen(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 shadow-2xl animate-in slide-in-from-bottom-4 duration-200"
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-zinc-900 dark:text-zinc-50">
                Настройки тренировки
              </h3>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                aria-label="Закрыть настройки"
                className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {onChangeTextScale && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Размер текста карточки
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'normal', label: 'Обычный' },
                      { id: 'large', label: 'Крупный' },
                      { id: 'xl', label: 'XL' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeTextScale(item.id)}
                      className={`h-11 rounded-xl border text-sm font-bold transition cursor-pointer ${
                        textScale === item.id
                          ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                          : 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-sm font-bold">
              {onToggleNikkud && (
                <button
                  type="button"
                  onClick={onToggleNikkud}
                  className={`h-11 px-3 rounded-xl border transition cursor-pointer ${
                    userProfile.showNikkud
                      ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                      : 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {userProfile.showNikkud ? 'Огласовки: ВКЛ' : 'Огласовки: ВЫКЛ'}
                </button>
              )}

              {onToggleTranscription && (
                <button
                  type="button"
                  onClick={onToggleTranscription}
                  className={`h-11 px-3 rounded-xl border transition cursor-pointer ${
                    userProfile.showTranscription
                      ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                      : 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {userProfile.showTranscription ? 'Транскр.: ВКЛ' : 'Транскр.: ВЫКЛ'}
                </button>
              )}

              <button
                type="button"
                onClick={onToggleFontStyle}
                className="h-11 px-3 rounded-xl border bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                {userProfile.fontStyle === 'cursive' ? 'כתב Рукописный' : 'דפוס Печатный'}
              </button>

              <button
                type="button"
                onClick={onToggleDirection}
                className="h-11 px-3 rounded-xl border bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                {cardDirection === 'ru-he'
                  ? 'Рус → Ивр'
                  : cardDirection === 'carousel'
                  ? 'Карусель'
                  : 'Ивр → Рус'}
              </button>
            </div>

            {isAdmin && onOpenAdminTutor && (
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  onOpenAdminTutor();
                }}
                className="w-full h-11 px-4 rounded-xl border border-emerald-500/40 bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Radio className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Учить с ИИ-Учителем Аври</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsSettingsOpen(false)}
              className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition cursor-pointer"
            >
              Готово
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
