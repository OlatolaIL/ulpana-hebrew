'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Layers,
  Settings,
  Sparkles,
  User,
  Heart,
  Zap,
  ShieldCheck,
  GraduationCap,
  HelpCircle,
  MessageSquare,
  LogIn,
  Activity,
  RefreshCw,
  Radio,
} from 'lucide-react';
import { UserProfile } from '@/types';
import { isMainAdmin } from '@/lib/vipUsers';
import { IS_EARLY_ACCESS_FREE } from '@/lib/config';
import { TierBadge } from './TierBadge';
import {
  collectDeviceDiagnostics,
  downloadDiagnosticsFile,
  DeviceDiagnosticsReport,
} from '@/lib/deviceDiagnostics';
import { DeviceDiagnosticsModal } from './DeviceDiagnosticsModal';

interface NavbarProps {
  currentView: 'map' | 'lesson' | 'flashcards' | 'dictionary' | 'alphabet';
  onNavigate: (view: 'map' | 'flashcards' | 'dictionary' | 'alphabet') => void;
  userProfile: UserProfile;
  onOpenSettings: () => void;
  onOpenFeedback?: () => void;
  onOpenGuide?: () => void;
  onToggleFontStyle?: () => void;
  onOpenAuth?: () => void;
  onOpenSubscription?: () => void;
  onOpenAdminTutor?: () => void;
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  userProfile,
  onOpenSettings,
  onOpenFeedback,
  onOpenGuide,
  onToggleFontStyle,
  onOpenAuth,
  onOpenSubscription,
  onOpenAdminTutor,
  onLogout,
}) => {
  const isPro = userProfile.subscriptionTier === 'pro' || userProfile.subscriptionTier === 'admin';
  const isAdmin = isMainAdmin(userProfile);

  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [diagReport, setDiagReport] = useState<DeviceDiagnosticsReport | null>(null);
  const [isDiagModalOpen, setIsDiagModalOpen] = useState(false);

  const handleRunDiagnostics = async () => {
    if (isDiagnosing) return;
    setIsDiagnosing(true);
    try {
      const report = await collectDeviceDiagnostics();
      setDiagReport(report);
      downloadDiagnosticsFile(report);
      try {
        await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      } catch {}
      setIsDiagModalOpen(true);
    } catch (e) {
      console.error('Diagnostic error:', e);
    } finally {
      setIsDiagnosing(false);
    }
  };

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.has('diag') || params.has('tts_diag')) {
        handleRunDiagnostics();
      }
    }
  }, []);

  return (
    <>
      {/* Верхний компактный навбар - скрыт в режиме погружения (урок и тренировка карточек) */}
      {currentView !== 'lesson' && currentView !== 'flashcards' && (
        <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-2 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-1 sm:gap-2">
          {/* Логотип: на мобильных только значок א, на десктопе с названием */}
          <div
            onClick={() => onNavigate('map')}
            className="flex items-center gap-2 cursor-pointer select-none group shrink-0"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition shrink-0">
              <span className="font-bold text-base sm:text-lg font-hebrew leading-none">א</span>
            </div>
            <div className="hidden sm:block">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base sm:text-lg tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                  Ульпана
                </span>
                <TierBadge tier="pro-beta" size="xs" customLabel="БЕТА" />
              </div>
              <span dir="rtl" className="text-[11px] text-zinc-400 font-hebrew font-medium block -mt-0.5">
                עִבְרִית מִן הַהַתְחָלָה
              </span>
            </div>
          </div>

          {/* Навигационные ссылки (десктоп) */}
          <nav className="hidden md:flex items-center gap-1">
            <button
              onClick={() => onNavigate('map')}
              className={`px-3.5 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition ${
                currentView === 'map'
                  ? 'bg-zinc-100 dark:bg-zinc-800 text-blue-600 dark:text-blue-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Уроки</span>
            </button>


            <button
              onClick={() => onNavigate('alphabet')}
              className={`px-3.5 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition ${
                currentView === 'alphabet'
                  ? 'bg-zinc-100 dark:bg-zinc-800 text-blue-600 dark:text-blue-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <span className="font-cursive font-bold text-lg leading-none text-blue-600 dark:text-blue-400">א</span>
              <span>Прописи</span>
            </button>

            <button
              onClick={() => onNavigate('dictionary')}
              className={`px-3.5 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition ${
                currentView === 'dictionary'
                  ? 'bg-zinc-100 dark:bg-zinc-800 text-blue-600 dark:text-blue-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Словарик</span>
            </button>
          </nav>

          {/* Правая часть: единый стиль кнопок — чуть крупнее, свободнее и гармоничнее */}
          <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">
            {/* Личный голосовой ИИ-Учитель (Hands-Free, строго только для главного администратора) */}
            {isAdmin && onOpenAdminTutor && (
              <button
                type="button"
                onClick={onOpenAdminTutor}
                className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-emerald-500/50 bg-emerald-600 text-white hover:bg-emerald-500 flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 shrink-0 cursor-pointer"
                title="Личный голосовой ИИ-Учитель Аври (Hands-Free на Hetzner)"
                aria-label="Личный голосовой ИИ-Учитель"
              >
                <Radio className="w-4 h-4 text-white shrink-0" />
                <span className="text-xs font-bold">Учитель</span>
              </button>
            )}

            {/* Кнопка Админки для osa_il */}
            {isAdmin && (
              <Link
                href="/admin"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-blue-500/30 bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 flex items-center justify-center shadow-xs transition active:scale-95 shrink-0"
                title="Панель администратора (@osa_il)"
                aria-label="Панель администратора"
              >
                <ShieldCheck className="w-4.5 h-4.5 text-blue-600 dark:text-blue-400 shrink-0" />
              </Link>
            )}

            {/* Кнопка подписки PRO / Бета */}
            <button
              onClick={onOpenSubscription}
              className={`h-9 sm:h-10 px-2 sm:px-3 rounded-xl border text-xs font-bold flex items-center justify-center shadow-xs transition active:scale-95 shrink-0 ${
                isPro
                  ? 'border-amber-400/80 bg-gradient-to-r from-amber-500 to-yellow-400 text-white shadow-amber-500/20'
                  : 'border-amber-300/80 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100'
              }`}
              title="Статус открытого бета-тестирования и доступ PRO"
            >
              <span className="tracking-wide">{IS_EARLY_ACCESS_FREE ? 'БЕТА' : 'PRO'}</span>
            </button>

            {/* Кнопка сбора диагностики аудио/речи для устранения багов на устройствах */}
            <button
              onClick={handleRunDiagnostics}
              disabled={isDiagnosing}
              className="hidden sm:flex w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-violet-300/80 dark:border-violet-800/60 bg-violet-50/80 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 items-center justify-center shadow-xs transition active:scale-95 shrink-0"
              title="Диагностика синтеза речи и аудио устройства (скачать JSON)"
              aria-label="Диагностика аудио устройства"
            >
              {isDiagnosing ? (
                <RefreshCw className="w-4 h-4 animate-spin text-violet-600 dark:text-violet-400" />
              ) : (
                <Activity className="w-4.5 h-4.5 text-violet-600 dark:text-violet-400 shrink-0" />
              )}
            </button>

            {/* Быстрый переключатель шрифта (десктоп) */}
            <button
              onClick={onToggleFontStyle}
              className="hidden md:inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition shrink-0"
              title="Быстрое переключение шрифта иврита: Печатный / Рукописный"
            >
              {userProfile.fontStyle === 'cursive' ? (
                <>
                  <span className="font-cursive font-bold text-base text-blue-600 dark:text-blue-400 leading-none">כתב</span>
                  <span className="hidden sm:inline text-zinc-700 dark:text-zinc-300">
                    Рукописный
                  </span>
                </>
              ) : (
                <>
                  <span className="font-hebrew font-bold text-xs text-zinc-700 dark:text-zinc-200 leading-none">דפוס</span>
                  <span className="hidden sm:inline text-zinc-700 dark:text-zinc-300">
                    Печатный
                  </span>
                </>
              )}
            </button>

            {/* Кнопка интерактивного Гида */}
            {onOpenGuide && (
              <button
                onClick={onOpenGuide}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-xs transition active:scale-95 shrink-0"
                title="Инструкция и подсказки по возможностям платформы"
                aria-label="Инструкция и подсказки"
              >
                <HelpCircle className="w-4.5 h-4.5 shrink-0" />
              </button>
            )}

            {/* Кнопка обратной связи / ошибки */}
            {onOpenFeedback && (
              <button
                onClick={onOpenFeedback}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400 flex items-center justify-center shadow-xs transition active:scale-95 shrink-0"
                title="Обратная связь и сообщение об ошибках (@Osa_IL)"
                aria-label="Обратная связь"
              >
                <MessageSquare className="w-4.5 h-4.5 shrink-0" />
              </button>
            )}

            {/* Кнопка настроек (перед профилем) */}
            <button
              onClick={onOpenSettings}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center justify-center shadow-xs transition active:scale-95 shrink-0"
              title="Настройки обучения"
              aria-label="Настройки обучения"
            >
              <Settings className="w-4.5 h-4.5 shrink-0" />
            </button>

            {/* Кнопка входа / Профиль пользователя (самый правый элемент) */}
            {userProfile.isLoggedIn ? (
              <button
                onClick={onOpenSettings}
                className="w-9 sm:w-auto h-9 sm:h-10 px-0 sm:px-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition shadow-xs flex items-center justify-center sm:justify-start gap-1.5 shrink-0"
                title={`Профиль: ${userProfile.name} (@${userProfile.username || 'user'})`}
                aria-label={`Профиль: ${userProfile.name}`}
              >
                {userProfile.avatarUrl ? (
                  <img
                    src={userProfile.avatarUrl}
                    alt={userProfile.name}
                    className="w-6 h-6 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {userProfile.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 max-w-[60px] sm:max-w-[110px] truncate hidden sm:inline">
                  {userProfile.name}
                </span>
              </button>
            ) : (
              <button
                onClick={onOpenAuth}
                className="w-9 sm:w-auto h-9 sm:h-10 px-0 sm:px-3 rounded-xl bg-[#229ED9] hover:bg-[#1E8CC0] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition active:scale-95 shrink-0"
                title="Бесплатная регистрация в 1 клик через Telegram или Google"
                aria-label="Войти / Регистрация"
              >
                <LogIn className="w-4.5 h-4.5 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span className="hidden sm:inline">Войти / Регистрация</span>
              </button>
            )}
          </div>
        </div>
      </header>
      )}

      {/* Мобильная нижняя панель навигации (Bottom Bar) - скрыта в режиме погружения (урок и тренировка карточек) */}
      {currentView !== 'lesson' && currentView !== 'flashcards' && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-lg border-t border-zinc-200 dark:border-zinc-800 px-3 py-1.5 flex items-center justify-around shadow-lg">
          <button
            onClick={() => onNavigate('map')}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition ${
              currentView === 'map'
                ? 'text-blue-600 dark:text-blue-400 font-bold'
                : 'text-zinc-400 font-medium'
            }`}
          >
            <BookOpen className="w-5 h-5 mb-0.5" />
            <span className="text-[11px] leading-tight">
              Уроки
            </span>
          </button>


          <button
            onClick={() => onNavigate('alphabet')}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition ${
              currentView === 'alphabet'
                ? 'text-blue-600 dark:text-blue-400 font-bold'
                : 'text-zinc-400 font-medium'
            }`}
          >
            <span className="font-cursive font-bold text-xl leading-none mb-0.5">א</span>
            <span className="text-[11px] leading-tight">
              Прописи
            </span>
          </button>

          <button
            onClick={() => onNavigate('dictionary')}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition ${
              currentView === 'dictionary'
                ? 'text-blue-600 dark:text-blue-400 font-bold'
                : 'text-zinc-400 font-medium'
            }`}
          >
            <div className="relative mb-0.5">
              <Sparkles className="w-5 h-5 text-amber-500" />
            </div>
            <span className="text-[11px] leading-tight">
              Словарик
            </span>
          </button>

          {isAdmin && onOpenAdminTutor && (
            <button
              type="button"
              onClick={onOpenAdminTutor}
              className="flex flex-col items-center justify-center py-1 px-3 rounded-xl text-emerald-600 dark:text-emerald-400 font-bold transition cursor-pointer"
            >
              <Radio className="w-5 h-5 mb-0.5" />
              <span className="text-[11px] leading-tight">
                Учитель
              </span>
            </button>
          )}
        </nav>
      )}

      {/* Модальное окно диагностики аудио и TTS устройства */}
      <DeviceDiagnosticsModal
        isOpen={isDiagModalOpen}
        onClose={() => setIsDiagModalOpen(false)}
        report={diagReport}
      />
    </>
  );
};

