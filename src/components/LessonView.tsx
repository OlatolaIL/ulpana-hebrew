'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Home,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Layers,
  Sparkles,
  Bot,
  CheckCircle2,
  ListTodo,
  Phone,
  MessageSquare,
  Crown,
  X,
  PenTool,
  LogIn,
  RotateCcw,
  ExternalLink,
} from 'lucide-react';
import { Lesson, UserProfile, Word } from '@/types';
import { LessonTheory } from './LessonTheory';
import { LessonVocabulary } from './LessonVocabulary';
import { LessonExercises } from './LessonExercises';
import { LessonEssay } from './LessonEssay';
import { LessonAiChat } from './LessonAiChat';
import { ScriptedDialogueTrainer } from './ScriptedDialogueTrainer';
import { PhoneCallSimulator } from './PhoneCallSimulator';
import { getLessonById, LESSONS_CATALOG } from '@/data/lessonsData';
import {
  loadUserProfile,
  getFirstIncompleteLessonTab,
  normalizeHebrewWord,
  sanitizePersonalVocabulary,
  resetLessonProgress,
} from '@/lib/storage';
import { isStageAlwaysFree, isLessonPromoFree } from '@/lib/permissions';
import { TierBadge } from './TierBadge';
import { useBannerCooldown } from '@/lib/useBannerCooldown';
import { IS_EARLY_ACCESS_FREE, isLessonAuthRequired, LESSON_STAGES, LessonStageId } from '@/lib/config';

export type LessonTab = LessonStageId;

const STAGE_ICONS: Record<LessonStageId, React.ComponentType<{ className?: string }>> = {
  theory: BookOpen,
  vocab: Layers,
  exercises: ListTodo,
  essay: PenTool,
  chat: Bot,
  phone: Phone,
};

interface LessonViewProps {
  lessonId: number;
  initialTab?: LessonTab;
  userProfile: UserProfile;
  demoLessonId?: number | null;
  isEarlyAccessFree?: boolean;
  onBack: () => void;
  onSelectLesson: (id: number) => void;
  onStartFlashcards: (words: Word[], lessonId?: number) => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onResetLessonProgress?: (lessonId: number) => void;
  onOpenFeedback?: (tab?: LessonTab) => void;
  onOpenAuth?: (tab?: LessonTab) => void;
  onOpenSubscription?: () => void;
}

export const LessonView: React.FC<LessonViewProps> = ({
  lessonId,
  initialTab,
  userProfile,
  demoLessonId,
  isEarlyAccessFree,
  onBack,
  onSelectLesson,
  onStartFlashcards,
  onUpdateProfile,
  onResetLessonProgress,
  onOpenFeedback,
  onOpenAuth,
  onOpenSubscription,
}) => {
  const [activeTab, setActiveTab] = useState<LessonTab>(() => {
    return initialTab || getFirstIncompleteLessonTab(lessonId, userProfile);
  });
  const [dialogueSubTab, setDialogueSubTab] = useState<'scripted' | 'free_ai'>('scripted');
  const { isVisible: isBetaBannerVisible, dismiss: dismissBetaBanner } = useBannerCooldown('lesson_view_pro_beta');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    } else {
      setActiveTab(getFirstIncompleteLessonTab(lessonId, userProfile));
    }
  }, [initialTab, lessonId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stageSuffix = activeTab !== 'theory' ? `/${activeTab}` : '';
    const newHash = `#lesson-${lessonId}${stageSuffix}`;
    if (window.location.hash !== newHash) {
      window.history.replaceState(null, '', newHash);
    }
  }, [activeTab, lessonId]);

  const lesson = getLessonById(lessonId);

  const prevLesson = lessonId > 1 ? lessonId - 1 : null;
  const nextLesson = lessonId < 100 ? lessonId + 1 : null;

  const progress = userProfile.lessonProgress[lessonId];
  const completedTabs = progress?.completedTabs || [];
  const isCompleted = userProfile.completedLessons.includes(lessonId);
  const hasProgress = isCompleted || completedTabs.length > 0;
  const isGuestDemo = !userProfile.isLoggedIn && demoLessonId === lessonId && lessonId > 2;
  const isAuthReq = isLessonAuthRequired(lessonId, Boolean(userProfile.isLoggedIn), demoLessonId);
  const effectiveBetaFree = isEarlyAccessFree !== undefined ? isEarlyAccessFree : IS_EARLY_ACCESS_FREE;
  const isProUser = userProfile.subscriptionTier === 'pro' || userProfile.subscriptionTier === 'admin';
  const isProStageLocked =
    !effectiveBetaFree &&
    !isProUser &&
    !isGuestDemo &&
    !isStageAlwaysFree(lessonId, activeTab) &&
    !isLessonPromoFree(lessonId, null, userProfile);

  const handleResetLesson = () => {
    if (!lesson) return;
    const confirmed = window.confirm(
      `Сбросить прогресс урока ${lesson.number} («${lesson.titleRussian}»)?\n\nВсе пройденные этапы этого урока будут сброшены, и вы сможете пройти его заново.`
    );
    if (!confirmed) return;

    if (onResetLessonProgress) {
      onResetLessonProgress(lessonId);
    } else {
      const updated = resetLessonProgress(lessonId);
      onUpdateProfile(updated);
    }
    setActiveTab('theory');
  };

  const handleToggleFont = () => {
    const nextStyle: 'print' | 'cursive' = userProfile.fontStyle === 'cursive' ? 'print' : 'cursive';
    const updated: UserProfile = { ...userProfile, fontStyle: nextStyle };
    try {
      localStorage.setItem('ulpana_user_profile', JSON.stringify(updated));
    } catch {}
    onUpdateProfile(updated);
  };

  const STAGES = LESSON_STAGES.map((s) => ({
    id: s.id as LessonTab,
    num: s.num,
    labelRu: s.labelRu,
    labelHe: s.labelHe,
    icon: STAGE_ICONS[s.id] || BookOpen,
  }));


  return (
    <div className="flex flex-col h-full min-h-0 w-full overflow-hidden">
      {/* 1. Единый компактный бар навигации со встроенным прогрессом 6 этапов */}
      <div className="px-2 sm:px-3 py-1.5 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-1.5 shrink-0 mb-2">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          {/* Слева: Выход на главную (Домой) + Индикатор урока */}
          <div className="flex items-center gap-1.5 shrink-0 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition cursor-pointer shrink-0"
              title="На главную (к карте уроков)"
            >
              <Home className="w-4 h-4" />
            </button>

            <span
              className="px-2.5 py-1 rounded-xl text-xs font-extrabold shrink-0 font-hebrew tracking-wide bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400"
              title={`Урок ${lesson.number}`}
            >
              {lesson.level === 'bet' ? 'ב' : 'א'}{lesson.number}
            </span>
          </div>

          {/* Центр (десктоп): 6 симметричных Stories-сегментов */}
          <div className="hidden sm:flex flex-1 items-center justify-center gap-1 max-w-md mx-2 min-w-0">
            {STAGES.map((stage) => {
              const isCompleted = completedTabs.includes(stage.id);
              const isActive = activeTab === stage.id;
              const StageIcon = stage.icon;

              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setActiveTab(stage.id)}
                  className={`flex-1 flex flex-col justify-between py-1 px-1 rounded-xl transition-all cursor-pointer select-none min-w-0 ${
                    isActive
                      ? 'bg-blue-50/80 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-bold border border-blue-300/80 dark:border-blue-800 shadow-2xs'
                      : isCompleted
                      ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 border border-transparent'
                      : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-transparent'
                  }`}
                  title={`${stage.num}. ${stage.labelRu}${isCompleted ? ' (Завершено)' : ''}`}
                >
                  <div className="w-full h-1 rounded-full mb-0.5 overflow-hidden bg-zinc-200 dark:bg-zinc-700">
                    <div
                      className={`h-full w-full transition-all duration-300 ${
                        isCompleted
                          ? 'bg-emerald-500'
                          : isActive
                          ? 'bg-blue-600 dark:bg-blue-400'
                          : 'bg-transparent'
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-center gap-1 min-w-0 h-5">
                    <span className="shrink-0">
                      {isCompleted ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <StageIcon className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <span className="truncate text-xs font-medium tracking-tight">
                      {stage.labelRu}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Справа: Шрифт דפוס/כתב + Сброс + Отзыв + Предыдущий / Следующий урок */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleToggleFont}
              className={`h-9 px-2.5 rounded-xl border text-xs font-hebrew font-bold transition cursor-pointer select-none shrink-0 ${
                userProfile.fontStyle === 'cursive'
                  ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title="Переключить шрифт (Печатный / Пропись)"
            >
              {userProfile.fontStyle === 'cursive' ? (
                <span className="font-cursive text-sm">כתב</span>
              ) : (
                <span>דפוס</span>
              )}
            </button>

            <button
              type="button"
              onClick={handleResetLesson}
              className={`hidden sm:inline-flex w-9 h-9 items-center justify-center rounded-xl border transition cursor-pointer shrink-0 active:scale-95 ${
                hasProgress
                  ? 'border-zinc-200 dark:border-zinc-700 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                  : 'border-zinc-200/60 dark:border-zinc-800/60 text-zinc-400/60 hover:text-rose-600 dark:hover:text-rose-400'
              }`}
              title={`Сбросить прогресс урока ${lesson.number}`}
              aria-label={`Сбросить прогресс урока ${lesson.number}`}
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {onOpenFeedback && (
              <button
                type="button"
                onClick={() => onOpenFeedback(activeTab)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                aria-label="Сообщить об ошибке в уроке"
                title="Сообщить об ошибке в уроке / на вкладке (@Osa_IL)"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
            )}

            {prevLesson && (
              <button
                type="button"
                onClick={() => onSelectLesson(prevLesson)}
                className="hidden sm:inline-flex w-9 h-9 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                title={`Предыдущий урок ${prevLesson}`}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            {nextLesson && (
              <button
                type="button"
                onClick={() => onSelectLesson(nextLesson)}
                className="inline-flex w-9 h-9 items-center justify-center rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer shrink-0 shadow-xs"
                title={`Следующий урок ${nextLesson}`}
                aria-label={`Следующий урок ${nextLesson}`}
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Мобильная строка 6 этапов с удобными подписями и тап-зонами */}
        <div className="sm:hidden flex items-center gap-1 overflow-x-auto scrollbar-none pb-0.5">
          {STAGES.map((stage) => {
            const isCompleted = completedTabs.includes(stage.id);
            const isActive = activeTab === stage.id;
            const StageIcon = stage.icon;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setActiveTab(stage.id)}
                className={`h-8 px-2.5 rounded-xl text-xs font-bold shrink-0 whitespace-nowrap flex items-center gap-1 border transition cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                    : isCompleted
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : 'bg-zinc-50 dark:bg-zinc-800/80 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <StageIcon className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{stage.labelRu}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Индикатор гостевого демо-доступа по прямой ссылке из соцсетей */}
      {isGuestDemo && (
        <div className="mb-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-600/10 via-indigo-500/10 to-blue-600/10 border border-blue-500/25 flex items-center justify-between gap-2 text-xs text-blue-950 dark:text-blue-200 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="font-semibold truncate">
              Пробный доступ к уроку открыт — попробуйте тренажёр, а затем сохраните результат
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenAuth?.(activeTab)}
            className="shrink-0 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] transition cursor-pointer"
          >
            Войти за 5 сек →
          </button>
        </div>
      )}

      {/* Индикатор этапа PRO в режиме Бета */}
      {effectiveBetaFree && !isAuthReq && !isStageAlwaysFree(lessonId, activeTab) && isBetaBannerVisible && (
        <div className="mb-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 shrink-0 animate-in fade-in duration-200">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-semibold truncate">
              Этот этап бесплатен на время беты
            </span>
          </div>
          <div className="shrink-0 flex items-center gap-2">
            <TierBadge tier="pro-beta" size="xs" />
            <button
              type="button"
              onClick={dismissBetaBanner}
              className="p-1 rounded-lg text-amber-700/70 hover:text-amber-900 dark:text-amber-300/70 dark:hover:text-amber-100 hover:bg-amber-500/20 transition cursor-pointer"
              title="Скрыть на 5 дней"
              aria-label="Скрыть на 5 дней"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Рабочая область выбранного этапа (или плашка бесплатной регистрации) */}
      {isAuthReq ? (
        <div className="flex-1 min-h-0 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-zinc-900 rounded-3xl p-6 sm:p-8 border border-zinc-200 dark:border-zinc-800 shadow-xl text-center space-y-4 animate-in fade-in">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-inner">
              <LogIn className="w-7 h-7" />
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>100% БЕСПЛАТНАЯ РЕГИСТРАЦИЯ</span>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
                Урок {lesson.number}: Доступ после входа
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-sm mx-auto">
                Уроки 1 и 2 открыты всем гостям без ограничений. Чтобы открыть Урок {lesson.number}, продолжить обучение и сохранять свой личный прогресс и словарь — войдите бесплатно в 1 клик.
              </p>
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={() => onOpenAuth?.(activeTab)}
                className="w-full py-3.5 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold text-sm shadow-md transition cursor-pointer flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>Войти / Зарегистрироваться бесплатно</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="w-full py-2.5 px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-semibold text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Вернуться к карте уроков
              </button>
            </div>
          </div>
        </div>
      ) : isProStageLocked ? (
        <div className="flex-1 min-h-0 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-zinc-900 rounded-3xl p-6 sm:p-8 border border-amber-500/30 shadow-xl text-center space-y-4 animate-in fade-in">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center shadow-inner">
              <Crown className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
                Речевой тренажёр PRO • Урок {lesson.number}
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-sm mx-auto">
                Теория, словарь и упражнения уроков 1–30 всегда бесплатны. Живые телефонные звонки, диалоги и проверка эссе с ИИ входят в подписку Ульпан PRO или активируются по промокоду.
              </p>
            </div>
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={() => onOpenSubscription?.()}
                className="w-full py-3.5 px-5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-zinc-950 font-bold text-sm shadow-md transition cursor-pointer flex items-center justify-center gap-2"
              >
                <Crown className="w-4 h-4" />
                <span>Открыть доступ PRO / Ввести промокод</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('exercises')}
                className="w-full py-2.5 px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-semibold text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Вернуться к бесплатным упражнениям урока
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className={`flex-1 min-h-0 ${activeTab === 'chat' ? 'flex flex-col min-h-0 h-full overflow-hidden' : 'overflow-y-auto pr-1'}`}>
          {activeTab === 'theory' && (
            <LessonTheory
              lesson={lesson}
              userProfile={userProfile}
              onCompleted={() => setActiveTab('vocab')}
              onUpdateProfile={onUpdateProfile}
            />
          )}

          {activeTab === 'vocab' && (
            <LessonVocabulary
              lessonId={lesson.id}
              words={(() => {
                const seen = new Set<string>();
                const result: Word[] = [];
                // 1. Слова самого урока
                for (const lv of lesson.vocabulary || []) {
                  const k = normalizeHebrewWord(lv.hebrewPlain || lv.hebrew);
                  const normalizedK = k === 'רהוט' || k === 'ריהוט' ? 'ריהוט' : k;
                  if (normalizedK && !seen.has(normalizedK)) {
                    seen.add(normalizedK);
                    result.push(lv);
                  }
                }
                // 2. Добавленные пользователем слова для этого урока (прошедшие жесткую дедупликацию и очистку от галлюцинаций)
                const cleanUserVocab = sanitizePersonalVocabulary(userProfile.personalVocabulary || []);
                for (const w of cleanUserVocab) {
                  if (w.lessonId === lesson.id) {
                    const k = normalizeHebrewWord(w.hebrewPlain || w.hebrew);
                    const normalizedK = k === 'רהוט' || k === 'ריהוט' ? 'ריהוט' : k;
                    if (normalizedK && !seen.has(normalizedK)) {
                      seen.add(normalizedK);
                      result.push(w);
                    }
                  }
                }
                return result;
              })()}
              userProfile={{
                ...userProfile,
                personalVocabulary: sanitizePersonalVocabulary(userProfile.personalVocabulary || []),
              }}
              onCompleted={() => setActiveTab('exercises')}
              onStartPractice={(wordsToTrain) => onStartFlashcards(wordsToTrain, lesson.id)}
              onUpdateProfile={onUpdateProfile}
            />
          )}

          {activeTab === 'exercises' && (
            <LessonExercises
              lesson={lesson}
              userProfile={userProfile}
              onCompleted={() => setActiveTab('essay')}
              onUpdateProfile={onUpdateProfile}
            />
          )}

          {activeTab === 'essay' && (
            <LessonEssay
              lesson={lesson}
              userProfile={userProfile}
              onCompleted={() => setActiveTab('chat')}
              onUpdateProfile={onUpdateProfile}
            />
          )}

          {activeTab === 'chat' && (
            <div className="flex flex-col h-full min-h-0 overflow-hidden space-y-1.5">
              {/* Подвкладки этапа: Диалог по ролям vs Свободный чат с ИИ (без обрезки на 390px!) */}
              <div className="shrink-0 flex items-center justify-between gap-2 px-0.5 pt-0.5">
                <div className="grid grid-cols-2 sm:inline-flex flex-1 sm:flex-none items-center p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-xl text-xs sm:text-sm font-semibold">
                  <button
                    type="button"
                    onClick={() => setDialogueSubTab('scripted')}
                    className={`h-9 px-2.5 sm:px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      dialogueSubTab === 'scripted'
                        ? 'bg-white dark:bg-zinc-900 text-blue-600 dark:text-blue-400 shadow-2xs font-bold'
                        : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    <span>🎭</span>
                    <span className="sm:hidden">По ролям</span>
                    <span className="hidden sm:inline">Диалог по ролям (Слушать и говорить)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDialogueSubTab('free_ai')}
                    className={`h-9 px-2.5 sm:px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      dialogueSubTab === 'free_ai'
                        ? 'bg-white dark:bg-zinc-900 text-blue-600 dark:text-blue-400 shadow-2xs font-bold'
                        : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    <span>🤖</span>
                    <span className="sm:hidden">Чат с ИИ</span>
                    <span className="hidden sm:inline">Свободный чат с ИИ</span>
                  </button>
                </div>

                <Link
                  href={`/dialogues/${lesson.id}`}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-zinc-500 hover:text-blue-600 dark:hover:text-blue-400 bg-zinc-100/60 dark:bg-zinc-800/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                  title="Открыть этот диалог по отдельному прямому URL с возможностью поделиться"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Прямой URL</span>
                </Link>
              </div>

              <div className="flex-1 min-h-0 overflow-hidden">
                {dialogueSubTab === 'scripted' ? (
                  <ScriptedDialogueTrainer
                    key={`dialogue-${lesson.id}-${userProfile.id ?? 'guest'}`}
                    lesson={lesson}
                    userProfile={userProfile}
                    onUpdateProfile={onUpdateProfile}
                    onWordAdded={() => onUpdateProfile(loadUserProfile())}
                    onGoToNextTab={() => setActiveTab('phone')}
                  />
                ) : (
                  <LessonAiChat
                    key={`ai-chat-${lesson.id}-${userProfile.id ?? 'guest'}-${userProfile.gender}`}
                    lesson={lesson}
                    userProfile={userProfile}
                    onUpdateProfile={onUpdateProfile}
                    onWordAdded={() => onUpdateProfile(loadUserProfile())}
                    onGoToPhone={() => setActiveTab('phone')}
                  />
                )}
              </div>
            </div>
          )}

          {activeTab === 'phone' && (
            <PhoneCallSimulator
              key={`phone-${lesson.id}-${userProfile.id ?? 'guest'}`}
              lesson={lesson}
              userProfile={userProfile}
              onUpdateProfile={onUpdateProfile}
              onWordAdded={() => onUpdateProfile(loadUserProfile())}
              onBackToLesson={() => setActiveTab('theory')}
            />
          )}
        </div>
      )}
    </div>
  );
};
