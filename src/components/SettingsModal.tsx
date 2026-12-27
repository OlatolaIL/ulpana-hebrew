'use client';

import React from 'react';
import { useGuidePreference } from '@/lib/useGuidePreference';
import Link from 'next/link';
import { X, User, Volume2, Eye, CheckCircle2, ShieldCheck, MessageSquare, Download, Smartphone, Send, ExternalLink, Radio, RefreshCw } from 'lucide-react';
import { UserProfile } from '@/types';
import { isMainAdmin } from '@/lib/vipUsers';
import { speakHebrew } from '@/lib/speech';
import { usePwaInstall } from '@/lib/usePwaInstall';
import { PwaInstallGuideModal } from '@/components/PwaInstallGuideModal';
import { IS_EARLY_ACCESS_FREE } from '@/lib/config';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onUpdateProfile: (newProfile: UserProfile) => void;
  onOpenAuth?: () => void;
  onOpenSubscription?: () => void;
  onOpenFeedback?: () => void;
  onOpenAdminTutor?: () => void;
  showFloatingFeedback?: boolean;
  onToggleFloatingFeedback?: (show: boolean) => void;
  onLogout?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  profile,
  onUpdateProfile,
  onOpenAuth,
  onOpenSubscription,
  onOpenFeedback,
  onOpenAdminTutor,
  showFloatingFeedback = true,
  onToggleFloatingFeedback,
  onLogout,
}) => {
  const { isStandalone, isIOS, showGuide, setShowGuide, installApp } = usePwaInstall();
  const [autoShowGuides, setAutoShowGuides] = useGuidePreference();

  const isPro = profile.subscriptionTier === 'pro' || profile.subscriptionTier === 'admin';

  const handleChange = (fields: Partial<UserProfile>) => {
    const updated = { ...profile, ...fields };
    onUpdateProfile(updated);
  };

  if (!isOpen) {
    if (showGuide) {
      return (
        <PwaInstallGuideModal
          isOpen={showGuide}
          onClose={() => setShowGuide(false)}
          isIOS={isIOS}
        />
      );
    }
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 max-w-lg w-full max-h-[90vh] overflow-y-auto">
        {/* Заголовок */}
        <div className="sticky top-0 bg-white/90 dark:bg-zinc-900/90 backdrop-blur border-b border-zinc-200 dark:border-zinc-800 p-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-base text-zinc-900 dark:text-zinc-50">
                Настройки и профиль
              </h2>
              <p className="text-xs text-zinc-500">Аккаунт, подписка, пол и озвучка</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* 0. Секция аккаунта и подписки */}
          <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-2xl p-4 border border-zinc-200/80 dark:border-zinc-700/60 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.name}
                    className="w-10 h-10 rounded-full object-cover shadow-sm"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shadow-sm">
                    {profile.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                    {profile.name}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {profile.isLoggedIn
                      ? profile.username
                        ? `@${profile.username}${profile.telegramId ? ` · ID: ${profile.telegramId}` : ''}`
                        : `ID: ${profile.telegramId || (profile.id ? profile.id.replace(/^tg_/, '') : 'Telegram')}`
                      : 'Гостевой режим (локально)'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onOpenSubscription) onOpenSubscription();
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    isPro
                      ? 'bg-amber-500 text-white shadow-sm'
                      : IS_EARLY_ACCESS_FREE
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-700/60'
                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                  }`}
                  title={
                    IS_EARLY_ACCESS_FREE && !isPro
                      ? 'В период открытой беты все 100 уроков и функции ИИ доступны бесплатно'
                      : undefined
                  }
                >
                  {isPro ? '👑 PRO' : IS_EARLY_ACCESS_FREE ? 'Бета: открытый доступ' : 'Купить PRO'}
                </button>
              </div>
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
              {profile.isLoggedIn ? (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (onLogout) onLogout();
                      onClose();
                    }}
                    className="text-red-600 hover:underline font-semibold"
                  >
                    Выйти из аккаунта
                  </button>
                  {isMainAdmin(profile) && (
                    <Link
                      href="/admin"
                      onClick={onClose}
                      className="text-blue-600 dark:text-blue-400 font-bold hover:underline flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Панель админа →</span>
                    </Link>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onOpenAuth) onOpenAuth();
                  }}
                  className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                >
                  Войти через Telegram для синхронизации →
                </button>
              )}
            </div>
            {isMainAdmin(profile) && onOpenAdminTutor && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdminTutor();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <Radio className="w-4 h-4" />
                <span>Запустить голосового ИИ-Учителя Аври (Hands-Free)</span>
              </button>
            )}
          </div>

          {/* Секция: Установка приложения (PWA) */}
          <div className="bg-gradient-to-br from-blue-50/60 to-indigo-50/40 dark:from-blue-950/20 dark:to-indigo-950/20 rounded-2xl p-4 border border-blue-200/70 dark:border-blue-900/40 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-sm shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                    <span>Установить как приложение</span>
                    {isStandalone && (
                      <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold">
                        Установлено
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    {isStandalone
                      ? 'Ульпана работает в автономном полноэкранном режиме как отдельное приложение.'
                      : 'Полноэкранный режим без рамок браузера, быстрый запуск с рабочего стола и офлайн-кэш.'}
                  </p>
                </div>
              </div>
            </div>

            {isStandalone ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Приложение уже установлено на этом устройстве</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if ('caches' in window) {
                        const keys = await caches.keys();
                        await Promise.all(keys.map((k) => caches.delete(k)));
                      }
                      if ('serviceWorker' in navigator) {
                        const regs = await navigator.serviceWorker.getRegistrations();
                        await Promise.all(regs.map((r) => r.update()));
                      }
                    } catch {}
                    window.location.href = '/?_pwa_refresh=' + Date.now();
                  }}
                  className="w-full py-2 px-3 rounded-xl border border-blue-300/70 dark:border-blue-800/70 bg-white dark:bg-zinc-900 hover:bg-blue-50 dark:hover:bg-zinc-800 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Проверить и загрузить свежее обновление</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  await installApp();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm shadow-blue-600/30 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isIOS ? 'Инструкция по установке' : 'Установить на это устройство'}</span>
              </button>
            )}
          </div>

          {/* Telegram-сообщество и обсуждения */}
          <div className="p-4 rounded-2xl border border-sky-100 dark:border-sky-900/50 bg-sky-50/50 dark:bg-sky-950/20 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-sky-500/30">
                  <Send className="w-5 h-5 ml-[-1px] mt-[1px]" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                    <span>Телеграм-канал и клуб</span>
                    <span className="text-[10px] bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 px-2 py-0.5 rounded-full font-bold">
                      @ulpana_il
                    </span>
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    Живой иврит без страха говорить: разборы реальных ситуаций в Израиле, аудио и обсуждение постов в комментариях.
                  </p>
                </div>
              </div>
            </div>

            <a
              href="https://t.me/ulpana_il"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-600 active:scale-[0.99] text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm shadow-sky-500/30 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Перейти в канал и обсуждения</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-70" />
            </a>
          </div>

          <hr className="border-zinc-200 dark:border-zinc-800" />

          {/* 1. Грамматический пол ученика (Критично для иврита!) */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Грамматический пол говорящего
            </label>
            <p className="text-xs text-zinc-500 leading-relaxed">
              В иврите формы глаголов зависят от пола («אֲנִי רוֹצֶה» для мужчин и «אֲנִי רוֹצָה» для женщин). ИИ будет обращаться к вам соответственно.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleChange({ gender: 'female' })}
                className={`py-3 px-4 rounded-xl border flex flex-col items-center gap-1 transition ${
                  profile.gender === 'female'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold ring-2 ring-blue-600/20'
                    : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <span className="text-lg">👩 Женский</span>
                <span dir="rtl" className="text-xs text-zinc-500 font-hebrew">
                  נְקֵבָה (אַתְּ רוֹצָה)
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleChange({ gender: 'male' })}
                className={`py-3 px-4 rounded-xl border flex flex-col items-center gap-1 transition ${
                  profile.gender === 'male'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold ring-2 ring-blue-600/20'
                    : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <span className="text-lg">👨 Мужской</span>
                <span dir="rtl" className="text-xs text-zinc-500 font-hebrew">
                  זָכָר (אַתָּה רוֹצֶה)
                </span>
              </button>
            </div>
          </div>

          <hr className="border-zinc-200 dark:border-zinc-800" />

          {/* 2. Настройки отображения иврита */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Eye className="w-4 h-4 text-blue-600" />
              <span>Отображение текста</span>
            </h3>

            <div className="space-y-2">
              <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer">
                <div>
                  <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    Показывать огласовки (Никуд - נִקּוּד)
                  </span>
                  <p className="text-xs text-zinc-500">
                    Рекомендуется для уровня Алеф для правильного чтения
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={profile.showNikkud}
                  onChange={(e) => handleChange({ showNikkud: e.target.checked })}
                  className="w-5 h-5 accent-blue-600 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer">
                <div>
                  <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    Русская транскрипция (с буквой h для ה)
                  </span>
                  <p className="text-xs text-zinc-500">
                    Помогает освоить звуки и правильные ударения
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={profile.showTranscription}
                  onChange={(e) => handleChange({ showTranscription: e.target.checked })}
                  className="w-5 h-5 accent-blue-600 rounded cursor-pointer"
                />
              </label>

              {/* Настройка автопоказа подсказок к разделам */}
              <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer">
                <div>
                  <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    Автоматические подсказки к разделам
                  </span>
                  <p className="text-xs text-zinc-500">
                    Показывать шторку с возможностями при переходе на новые экраны
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={autoShowGuides}
                  onChange={(e) => {
                    const val = e.target.checked;
                    setAutoShowGuides(val);
                  }}
                  className="w-5 h-5 accent-blue-600 rounded cursor-pointer"
                />
              </label>

              {/* Переключатель печатного / рукописного шрифта */}
              <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div>
                  <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    Стиль шрифта иврита
                  </span>
                  <p className="text-xs text-zinc-500">
                    Печатный для учебников или рукописный (Ктав Яд) для записок и практики
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleChange({ fontStyle: 'print' })}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition ${
                      profile.fontStyle !== 'cursive'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold ring-2 ring-blue-600/20'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <span className="text-base font-hebrew font-bold">דפוס</span>
                    <span>Печатный</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleChange({ fontStyle: 'cursive' })}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition ${
                      profile.fontStyle === 'cursive'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold ring-2 ring-blue-600/20'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <span className="text-2xl font-cursive font-bold text-blue-600 dark:text-blue-400">כתב</span>
                    <span>Рукописный</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <hr className="border-zinc-200 dark:border-zinc-800" />

          {/* 3. Скорость речи и озвучки */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-emerald-600" />
                <span>Скорость речи и озвучки</span>
              </h3>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                {(profile.speechRate ?? 1.0).toFixed(2)}x
              </span>
            </div>

            <p className="text-xs text-zinc-500">
              Настройте темп голоса, чтобы отчетливо слышать каждый звук и окончание.
            </p>

            <div className="grid grid-cols-4 gap-2 pt-1">
              {[
                { label: '0.55x Медленно', rate: 0.55 },
                { label: '0.70x Учебная', rate: 0.7 },
                { label: '0.85x Средняя', rate: 0.85 },
                { label: '1.00x Обычная', rate: 1.0 },
              ].map((p) => (
                <button
                  key={p.rate}
                  type="button"
                  onClick={() => {
                    handleChange({ speechRate: p.rate });
                    speakHebrew('שָׁלוֹם, בּוֹקֶר טוֹב!', { rate: p.rate });
                  }}
                  className={`py-2 px-1 text-center rounded-xl border text-xs font-medium transition ${
                    (profile.speechRate ?? 1.0) === p.rate
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold ring-2 ring-emerald-600/20'
                      : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="pt-1 flex items-center gap-3">
              <input
                type="range"
                min="0.4"
                max="1.2"
                step="0.05"
                value={profile.speechRate ?? 1.0}
                onChange={(e) => handleChange({ speechRate: parseFloat(e.target.value) })}
                className="flex-1 accent-emerald-600 cursor-pointer"
              />
              <button
                type="button"
                onClick={() =>
                  speakHebrew('שָׁלוֹם! בּוֹקֶר טוֹב. אֲנִי לוֹמֵד עִבְרִית.', {
                    rate: profile.speechRate ?? 1.0,
                  })
                }
                className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Проверить</span>
              </button>
            </div>
          </div>

          {/* 4. Обратная связь и ошибки */}
          <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-2xl p-4 border border-zinc-200/80 dark:border-zinc-700/60 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                  Обратная связь и поддержка
                </h3>
                <p className="text-xs text-zinc-500">Сообщить об ошибке или написать разработчику @Osa_IL</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                if (onOpenFeedback) onOpenFeedback();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 hover:border-blue-500 text-xs font-bold text-zinc-800 dark:text-zinc-200 flex items-center justify-center gap-2 transition shadow-2xs hover:bg-blue-50/50 dark:hover:bg-blue-950/30 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Сообщить об ошибке / Написать в Telegram</span>
            </button>

            {/* Тумблер плавающей кнопки на экране */}
            <div className="flex items-center justify-between pt-1 border-t border-zinc-200/60 dark:border-zinc-700/50">
              <div className="text-xs">
                <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                  Плавающая кнопка на экране
                </div>
                <div className="text-[11px] text-zinc-500">
                  Круглая кнопка в нижнем углу (также доступна в шапке)
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (onToggleFloatingFeedback) {
                    onToggleFloatingFeedback(!showFloatingFeedback);
                  }
                }}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  showFloatingFeedback ? 'bg-blue-600' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
                title={showFloatingFeedback ? 'Скрыть плавающую кнопку' : 'Показать плавающую кнопку'}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    showFloatingFeedback ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Юридическая информация */}
          <div className="flex items-center justify-center gap-3 text-xs text-zinc-400 dark:text-zinc-500 pt-1">
            <Link href="/terms" target="_blank" className="hover:text-blue-500 transition-colors underline">
              Условия сервиса
            </Link>
            <span>•</span>
            <Link href="/privacy" target="_blank" className="hover:text-blue-500 transition-colors underline">
              Конфиденциальность
            </Link>
          </div>
        </div>

        {/* Кнопка закрытия */}
        <div className="sticky bottom-0 bg-zinc-50 dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 p-4">
          <button
            onClick={onClose}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium transition"
          >
            Сохранить и закрыть
          </button>
        </div>
      </div>

      {/* Модальное окно с подробной инструкцией установки PWA */}
      <PwaInstallGuideModal
        isOpen={showGuide}
        onClose={() => setShowGuide(false)}
        isIOS={isIOS}
      />
    </div>
  );
};
