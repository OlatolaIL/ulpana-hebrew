'use client';

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Volume2,
  BookOpen,
  CheckCircle2,
  XCircle,
  RotateCcw,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Undo2,
  Sparkles,
  AlertTriangle,
  Headphones,
  Layers,
  Shuffle,
  Award,
} from 'lucide-react';
import { UserProfile, Word } from '@/types';
import {
  DEMONSTRATIVE_CHEAT_SHEET,
  DemonstrativeLevelScope,
  DemonstrativeSentenceItem,
  TrapDrillItem,
  BuilderDrillItem,
  buildBalancedSentenceSession,
  buildTrapSession,
  buildAgreementBuilderSession,
  formatBlankedSentence,
  getDemonstrativesBankStats,
} from '@/lib/demonstratives';
import { getRecordedSentenceAudio, speakHebrew, stopSpeech } from '@/lib/speech';
import { loadUserProfile } from '@/lib/storage';
import { stripNikkud, tokenizeText, TextToken } from '@/lib/transcription';
import { WordLookupModal } from '@/components/WordLookupModal';

type TrainerTabMode = 'cloze' | 'position' | 'traps' | 'builder';

interface DemonstrativesTrainerProps {
  userProfile: UserProfile;
  onUpdateProfile?: (profile: UserProfile) => void;
}

interface TileEntry {
  id: string;
  text: string;
}

const SCOPE_OPTIONS: Array<{ id: DemonstrativeLevelScope; label: string; shortLabel: string }> = [
  { id: 'alef10', label: 'Уроки 1–10', shortLabel: '1–10' },
  { id: 'alef25', label: 'Уроки 1–25', shortLabel: '1–25' },
  { id: 'all', label: 'Весь курс', shortLabel: '1–100' },
];

const MODE_TABS: Array<{
  id: TrainerTabMode;
  label: string;
  shortLabel: string;
  desc: string;
}> = [
  {
    id: 'cloze',
    label: 'Аудио-вставка',
    shortLabel: 'Аудио',
    desc: 'Готовые студийные записи фраз курса — выберите пропущенное указательное слово.',
  },
  {
    id: 'position',
    label: 'זֶה vs הַזֶּה',
    shortLabel: 'זֶה/הַזֶּה',
    desc: 'Тренировка двойного артикля הַ… הַ… и слитных предлогов בַּ / לַ / מֵהַ.',
  },
  {
    id: 'traps',
    label: 'Род и ловушки',
    shortLabel: 'Ловушки',
    desc: 'Исключения м.р. на -ות и ж.р. на -ים, единственное и множественное число.',
  },
  {
    id: 'builder',
    label: 'Сборка фразы',
    shortLabel: 'Сборка',
    desc: 'Порядок слов с прилагательным и перевод во множественное число.',
  },
];

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const copy = [...items];
  let s = Math.floor(Math.abs(seed)) || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = Math.floor((s / 4294967296) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const DemonstrativesTrainer: React.FC<DemonstrativesTrainerProps> = ({
  userProfile,
  onUpdateProfile,
}) => {
  const [mode, setMode] = useState<TrainerTabMode>('cloze');
  const [scope, setScope] = useState<DemonstrativeLevelScope>('all');
  const [trapsOnly, setTrapsOnly] = useState(false);
  const [sessionSeed, setSessionSeed] = useState(42);
  const [showCheatSheet, setShowCheatSheet] = useState(false);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [selectedTileIds, setSelectedTileIds] = useState<string[]>([]);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [retryIds, setRetryIds] = useState<string[] | null>(null);
  const [isFinished, setIsFinished] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  // Word lookup modal (R-20)
  const [lookupState, setLookupState] = useState<{
    word: string;
    context: string;
    translation?: string;
    transcription?: string;
  } | null>(null);

  // Profile preferences (R-17)
  const showNikkud = userProfile.showNikkud !== false;
  const showTranscription = userProfile.showTranscription !== false;
  const isCursive = userProfile.fontStyle === 'cursive';
  const speechRate = userProfile.speechRate || 0.7;
  const userGender: 'male' | 'female' = userProfile.gender === 'female' ? 'female' : 'male';
  const hebrewFontClass = isCursive ? 'font-cursive' : 'font-hebrew';

  // Cached studio MP3 URLs so Audio.play() executes synchronously on click (iOS/Android activation)
  const mp3CacheRef = useRef<Map<string, string | null>>(new Map());
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);

  const bankStats = useMemo(() => getDemonstrativesBankStats(scope), [scope]);

  // Build deterministic active session items
  const sentenceItems = useMemo<DemonstrativeSentenceItem[]>(() => {
    if (mode !== 'cloze' && mode !== 'position') return [];
    const base = buildBalancedSentenceSession({
      scope,
      count: 10,
      seed: sessionSeed,
      mode,
    });
    if (retryIds && retryIds.length > 0) {
      const subset = base.filter((x) => retryIds.includes(x.id));
      if (subset.length > 0) return subset;
    }
    return base;
  }, [mode, scope, sessionSeed, retryIds]);

  const trapItems = useMemo<TrapDrillItem[]>(() => {
    if (mode !== 'traps') return [];
    const base = buildTrapSession({
      scope,
      count: 10,
      seed: sessionSeed,
      trapsOnly,
    });
    if (retryIds && retryIds.length > 0) {
      const subset = base.filter((x) => retryIds.includes(x.id));
      if (subset.length > 0) return subset;
    }
    return base;
  }, [mode, scope, sessionSeed, trapsOnly, retryIds]);

  const builderItems = useMemo<BuilderDrillItem[]>(() => {
    if (mode !== 'builder') return [];
    const base = buildAgreementBuilderSession({
      scope,
      count: 9,
      seed: sessionSeed,
    });
    if (retryIds && retryIds.length > 0) {
      const subset = base.filter((x) => retryIds.includes(x.id));
      if (subset.length > 0) return subset;
    }
    return base;
  }, [mode, scope, sessionSeed, retryIds]);

  const sessionLength =
    mode === 'cloze' || mode === 'position'
      ? sentenceItems.length
      : mode === 'traps'
      ? trapItems.length
      : builderItems.length;

  const activeSentence =
    mode === 'cloze' || mode === 'position' ? sentenceItems[currentIdx] : undefined;
  const activeTrap = mode === 'traps' ? trapItems[currentIdx] : undefined;
  const activeBuilder = mode === 'builder' ? builderItems[currentIdx] : undefined;

  const [audioCacheVersion, setAudioCacheVersion] = useState(0);

  // Preload studio MP3 URLs for the current sentence session (0 API/TTS requests — manifest only)
  useEffect(() => {
    if ((mode !== 'cloze' && mode !== 'position') || sentenceItems.length === 0) return;
    let cancelled = false;

    Promise.all(
      sentenceItems.map(async (item) => {
        const cacheKey = `${item.sentenceHe}::${userGender}`;
        if (mp3CacheRef.current.has(cacheKey)) return;
        const url = await getRecordedSentenceAudio(item.sentenceHe, userGender);
        if (!cancelled) {
          mp3CacheRef.current.set(cacheKey, url);
        }
      })
    ).then(() => {
      if (!cancelled) setAudioCacheVersion((v) => v + 1);
    });

    return () => {
      cancelled = true;
    };
  }, [mode, sentenceItems, userGender]);

  const stopActiveAudio = useCallback(() => {
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.currentTime = 0;
      } catch {}
      activeAudioRef.current = null;
    }
    stopSpeech();
    setIsPlayingAudio(false);
  }, []);

  useEffect(() => {
    return () => {
      stopActiveAudio();
    };
  }, [stopActiveAudio]);

  // Play studio MP3 synchronously if cached, else speakHebrew with userProfile.speechRate (R-17)
  const playHebrewPhrase = useCallback(
    (sentenceHe: string, preferRecordedMp3: boolean) => {
      if (!sentenceHe) return;
      stopActiveAudio();

      if (preferRecordedMp3) {
        const cacheKey = `${sentenceHe}::${userGender}`;
        const url = mp3CacheRef.current.get(cacheKey);
        if (url && typeof Audio !== 'undefined') {
          try {
            const audio = new Audio(url);
            audio.playbackRate = userProfile.speechRate
              ? Math.max(0.7, Math.min(1.25, userProfile.speechRate))
              : 1.0;
            activeAudioRef.current = audio;
            setIsPlayingAudio(true);
            audio.onended = () => {
              if (activeAudioRef.current === audio) activeAudioRef.current = null;
              setIsPlayingAudio(false);
            };
            audio.onerror = () => {
              if (activeAudioRef.current === audio) activeAudioRef.current = null;
              setIsPlayingAudio(false);
              speakHebrew(sentenceHe, { rate: speechRate, gender: userGender });
            };
            const playPromise = audio.play();
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch(() => {
                setIsPlayingAudio(false);
                speakHebrew(sentenceHe, { rate: speechRate, gender: userGender });
              });
            }
            return;
          } catch {}
        }
      }

      setIsPlayingAudio(true);
      speakHebrew(sentenceHe, { rate: speechRate, gender: userGender }).finally(() => {
        setIsPlayingAudio(false);
      });
    },
    [stopActiveAudio, userGender, userProfile.speechRate, speechRate]
  );

  const resetProgress = useCallback(
    (nextRetryIds: string[] | null = null) => {
      stopActiveAudio();
      setCurrentIdx(0);
      setSelectedOption(null);
      setSelectedTileIds([]);
      setIsAnswered(false);
      setIsCorrect(false);
      setCorrectCount(0);
      setWrongIds([]);
      setRetryIds(nextRetryIds);
      setIsFinished(false);
    },
    [stopActiveAudio]
  );

  const handleModeChange = (nextMode: TrainerTabMode) => {
    setMode(nextMode);
    resetProgress(null);
  };

  const handleScopeChange = (nextScope: DemonstrativeLevelScope) => {
    setScope(nextScope);
    resetProgress(null);
  };

  const handleNewSession = () => {
    setSessionSeed((s) => s + 17);
    resetProgress(null);
  };

  const handleToggleTrapsOnly = () => {
    setTrapsOnly((prev) => !prev);
    resetProgress(null);
  };

  const handleSelectOption = (option: string) => {
    if (isAnswered) return;
    let targetCorrect = '';
    let itemId = '';
    let phraseToSpeak = '';
    let isRecorded = false;

    if (activeSentence) {
      targetCorrect = activeSentence.correctOption;
      itemId = activeSentence.id;
      phraseToSpeak = activeSentence.sentenceHe;
      isRecorded = true;
    } else if (activeTrap) {
      targetCorrect = activeTrap.correctOption;
      itemId = activeTrap.id;
      phraseToSpeak = activeTrap.answerHe;
      isRecorded = false;
    } else {
      return;
    }

    const correct = stripNikkud(option) === stripNikkud(targetCorrect);
    setSelectedOption(option);
    setIsAnswered(true);
    setIsCorrect(correct);

    if (correct) {
      setCorrectCount((c) => c + 1);
    } else {
      setWrongIds((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
    }

    if (phraseToSpeak) {
      playHebrewPhrase(phraseToSpeak, isRecorded);
    }
  };

  // Builder tile pool (deterministic shuffle per item + seed)
  const builderTiles = useMemo<TileEntry[]>(() => {
    if (!activeBuilder) return [];
    const raw = [
      ...activeBuilder.targetTokens.map((t, idx) => ({ id: `t-${idx}-${activeBuilder.id}`, text: t })),
      ...activeBuilder.distractorTokens.map((t, idx) => ({ id: `d-${idx}-${activeBuilder.id}`, text: t })),
    ];
    return deterministicShuffle(raw, sessionSeed + currentIdx * 13);
  }, [activeBuilder, sessionSeed, currentIdx]);

  const handleToggleTile = (tileId: string) => {
    if (isAnswered) return;
    setSelectedTileIds((prev) =>
      prev.includes(tileId) ? prev.filter((id) => id !== tileId) : [...prev, tileId]
    );
  };

  const handleCheckBuilder = () => {
    if (!activeBuilder || isAnswered || selectedTileIds.length === 0) return;
    const chosenWords = selectedTileIds
      .map((id) => builderTiles.find((t) => t.id === id)?.text || '')
      .map((w) => stripNikkud(w).trim());
    const expectedWords = activeBuilder.targetTokens.map((w) => stripNikkud(w).trim());

    const correct =
      chosenWords.length === expectedWords.length &&
      chosenWords.every((w, i) => w === expectedWords[i]);

    setIsAnswered(true);
    setIsCorrect(correct);
    if (correct) {
      setCorrectCount((c) => c + 1);
    } else {
      setWrongIds((prev) => (prev.includes(activeBuilder.id) ? prev : [...prev, activeBuilder.id]));
    }

    playHebrewPhrase(activeBuilder.fullHe, false);
  };

  const handleNext = () => {
    stopActiveAudio();
    if (currentIdx + 1 >= sessionLength) {
      setIsFinished(true);
      return;
    }
    setCurrentIdx((i) => i + 1);
    setSelectedOption(null);
    setSelectedTileIds([]);
    setIsAnswered(false);
    setIsCorrect(false);
  };

  const displayHebrew = (text: string) => (showNikkud ? text : stripNikkud(text));

  // Clickable tokenized Hebrew sentence (R-20)
  const renderTokenizedHebrew = (
    hebrewText: string,
    sentenceRu?: string,
    sentenceTranscription?: string,
    extraClassName = ''
  ) => {
    const shown = displayHebrew(hebrewText);
    const tokens = tokenizeText(shown);
    return (
      <div
        dir="rtl"
        className={`flex flex-wrap items-center justify-center gap-x-1 gap-y-1 leading-relaxed ${hebrewFontClass} ${extraClassName}`}
      >
        {tokens.map((tok: TextToken) => {
          if (!tok.isHebrew) {
            return (
              <span key={tok.id} className="whitespace-pre">
                {tok.text}
              </span>
            );
          }
          return (
            <button
              key={tok.id}
              type="button"
              onClick={() =>
                setLookupState({
                  word: tok.cleanText,
                  context: shown,
                  translation: sentenceRu,
                  transcription: sentenceTranscription,
                })
              }
              title={`Нажмите для разбора слова «${tok.cleanText}»`}
              className="px-1 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/50 hover:text-indigo-700 dark:hover:text-indigo-300 underline decoration-dotted decoration-slate-300 dark:decoration-slate-600 underline-offset-4 transition cursor-pointer"
            >
              {tok.text}
            </button>
          );
        })}
      </div>
    );
  };

  const activeModeMeta = MODE_TABS.find((t) => t.id === mode)!;
  const activeCachedMp3 =
    activeSentence && audioCacheVersion >= 0
      ? mp3CacheRef.current.get(`${activeSentence.sentenceHe}::${userGender}`) || null
      : null;

  const accuracyPct = sessionLength > 0 ? Math.round((correctCount / sessionLength) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Header card with live counts & Cheat Sheet toggle */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-3.5 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>Тренажёр указательных местоимений</span>
              </h2>
              <span
                dir="rtl"
                className={`text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800 ${hebrewFontClass}`}
              >
                {displayHebrew('כִּנּוּיֵי רֶמֶז')}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {`${bankStats.totalSentences} готовых фраз с озвучкой (в т.ч. ${bankStats.distalCount} дальних הַהוּא/הַהִיא/הַהֵם/הַהֵן) · ${bankStats.endingTrapsCount} ловушек (-ות / -ים)`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCheatSheet((v) => !v)}
            className="self-start sm:self-center px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition cursor-pointer shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Шпаргалка</span>
            {showCheatSheet ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Collapsible Cheat Sheet */}
        {showCheatSheet && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[520px]">
              <thead>
                <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-1.5 pr-3 font-bold">Род и число</th>
                  <th className="py-1.5 px-2 font-bold">«Это — …»</th>
                  <th className="py-1.5 px-2 font-bold">«Этот …» (артикль ×2)</th>
                  <th className="py-1.5 pl-2 font-bold">«Тот / та / те …»</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {DEMONSTRATIVE_CHEAT_SHEET.map((row) => (
                  <tr key={row.label}>
                    <td className="py-2 pr-3 font-semibold text-slate-800 dark:text-slate-200 align-top">
                      <div>{row.label}</div>
                      <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400 mt-0.5">
                        {row.noteRu}
                      </div>
                    </td>
                    <td className="py-2 px-2 align-top">
                      <div dir="rtl" className={`text-base font-bold text-indigo-700 dark:text-indigo-300 ${hebrewFontClass}`}>
                        {displayHebrew(row.predicativeHe)}
                      </div>
                      {showTranscription && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.predicativeTrans}</div>
                      )}
                    </td>
                    <td className="py-2 px-2 align-top">
                      <div dir="rtl" className={`text-base font-bold text-purple-700 dark:text-purple-300 ${hebrewFontClass}`}>
                        {displayHebrew(row.attributiveHe)}
                      </div>
                      {showTranscription && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.attributiveTrans}</div>
                      )}
                    </td>
                    <td className="py-2 pl-2 align-top opacity-75">
                      <div dir="rtl" className={`text-base font-bold text-slate-700 dark:text-slate-300 ${hebrewFontClass}`}>
                        {displayHebrew(row.distalHe)}
                      </div>
                      {showTranscription && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.distalTrans}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/60 rounded-xl px-3 py-2 mt-2.5">
              Со слитными предлогами <strong>בַּ / לַ / מֵהַ</strong> артикль <strong>הַ</strong> уже внутри слова, поэтому указательное тоже идёт с <strong>הַ</strong>: например, <span dir="rtl" className={hebrewFontClass}>{displayHebrew('בַּמִּשְׂרָד הַזֶּה')}</span> («в этом офисе»).
            </p>
          </div>
        )}

        {/* Mode selector + scope selector */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-1">
          <div className="grid grid-cols-2 sm:flex items-center gap-1.5">
            {MODE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleModeChange(tab.id)}
                className={`px-2.5 sm:px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  mode === tab.id
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                }`}
              >
                {tab.id === 'cloze' && <Headphones className="w-3.5 h-3.5 shrink-0" />}
                {tab.id === 'traps' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                {tab.id === 'builder' && <Layers className="w-3.5 h-3.5 shrink-0" />}
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleScopeChange(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  scope === opt.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="hidden sm:inline">{opt.label}</span>
                <span className="sm:hidden">{opt.shortLabel}</span>
              </button>
            ))}

            {mode === 'traps' && (
              <button
                type="button"
                onClick={handleToggleTrapsOnly}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  trapsOnly
                    ? 'bg-amber-500 border-amber-500 text-white'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                }`}
              >
                Только -ות/-ים
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">{activeModeMeta.desc}</p>
      </div>

      {/* Empty state if narrow filter has no items */}
      {sessionLength === 0 && (
        <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Для выбранного диапазона уроков пока нет заданий в этом режиме.
          </p>
          <button
            type="button"
            onClick={() => handleScopeChange('all')}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer"
          >
            Показать весь курс (1–100)
          </button>
        </div>
      )}

      {/* Session Finished Summary */}
      {sessionLength > 0 && isFinished && (
        <div className="bg-white dark:bg-slate-800/95 rounded-3xl border border-slate-200 dark:border-slate-700 p-6 sm:p-8 text-center space-y-5 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-100 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-300">
            <Award className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Серия завершена!
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {`Верно ${correctCount} из ${sessionLength} (${accuracyPct}%)`}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {wrongIds.length > 0 && (
              <button
                type="button"
                onClick={() => resetProgress(wrongIds)}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold flex items-center gap-2 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{`Повторить ошибки (${wrongIds.length})`}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleNewSession}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2 transition cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
              <span>Новая серия</span>
            </button>
          </div>
        </div>
      )}

      {/* Active Drill Card */}
      {sessionLength > 0 && !isFinished && (
        <div className="bg-white dark:bg-slate-800/95 rounded-3xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6 shadow-sm space-y-5">
          {/* Progress header */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span className="text-slate-900 dark:text-white tabular-nums">
                  {`Вопрос ${currentIdx + 1} из ${sessionLength}`}
                </span>
                {retryIds && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px]">
                    Работа над ошибками
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {`✓ ${correctCount}`}
                </span>
                <button
                  type="button"
                  onClick={handleNewSession}
                  className="text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center gap-1 cursor-pointer"
                  title="Перемешать и начать новую серию"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="w-full h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                style={{ width: `${((currentIdx + (isAnswered ? 1 : 0)) / sessionLength) * 100}%` }}
              />
            </div>
          </div>

          {/* === MODE 1 & 2: CLOZE & POSITION (217 pre-recorded MP3 sentences) === */}
          {activeSentence && (
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                  {`Урок ${activeSentence.minLesson}+`}
                </span>
                {activeSentence.distance === 'distal' && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                    Дальнее («тот / та / те»)
                  </span>
                )}
                {activeSentence.hasFusedPreposition && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    Слитный предлог (בַּ/לַ/מֵהַ)
                  </span>
                )}
                {activeCachedMp3 && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800">
                    Студийное аудио
                  </span>
                )}
              </div>

              <div className="text-center space-y-3 py-2">
                {!isAnswered ? (
                  <div
                    dir="rtl"
                    className={`text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-relaxed ${hebrewFontClass}`}
                  >
                    {formatBlankedSentence(activeSentence, showNikkud)}
                  </div>
                ) : (
                  renderTokenizedHebrew(
                    activeSentence.sentenceHe,
                    activeSentence.sentenceRu,
                    activeSentence.sentenceTranscription,
                    'text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white'
                  )
                )}

                {isAnswered && showTranscription && activeSentence.sentenceTranscription && (
                  <p className="text-sm text-indigo-600 dark:text-indigo-300 font-medium">
                    {activeSentence.sentenceTranscription}
                  </p>
                )}

                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium">
                  {activeSentence.sentenceRu}
                </p>

                <button
                  type="button"
                  onClick={() => playHebrewPhrase(activeSentence.sentenceHe, true)}
                  className={`mx-auto px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-2 transition active:scale-95 cursor-pointer ${
                    isPlayingAudio
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100'
                  }`}
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{isAnswered ? 'Прослушать фразу' : 'Слушать подсказку'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                {activeSentence.options.map((opt) => {
                  const isPicked = selectedOption === opt;
                  const isRight = stripNikkud(opt) === stripNikkud(activeSentence.correctOption);
                  let cls =
                    'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:border-indigo-400 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30';
                  if (isAnswered) {
                    if (isRight) {
                      cls =
                        'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-200';
                    } else if (isPicked && !isRight) {
                      cls =
                        'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-200';
                    } else {
                      cls =
                        'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600';
                    }
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(opt)}
                      dir="rtl"
                      className={`py-3.5 px-4 rounded-2xl border-2 text-xl sm:text-2xl font-bold transition cursor-pointer disabled:cursor-default ${hebrewFontClass} ${cls}`}
                    >
                      {displayHebrew(opt)}
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div
                  className={`rounded-2xl p-3.5 sm:p-4 border text-xs sm:text-sm space-y-1.5 ${
                    isCorrect
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100'
                  }`}
                >
                  <div className="font-extrabold flex items-center gap-1.5">
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Верно!</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span>
                          Правильный ответ:{' '}
                          <span dir="rtl" className={hebrewFontClass}>
                            {displayHebrew(activeSentence.correctOption)}
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                  <p className="leading-relaxed opacity-90">{activeSentence.explanationRu}</p>
                  <p className="text-[11px] opacity-75">
                    Нажмите на любое слово во фразе выше, чтобы открыть карточку разбора.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* === MODE 3: GENDER, NUMBER & ENDING TRAPS (-ות / -ים) === */}
          {activeTrap && (
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                  {`Урок ${activeTrap.minLesson}+`}
                </span>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                  {activeTrap.construction === 'attributive' ? '«Этот / эта / эти …»' : '«Это — …»'}
                </span>
                {activeTrap.isEndingTrap && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-800">
                    {activeTrap.trapKind === 'm_ot' ? 'Исключение: м.р. на -ות' : 'Исключение: ж.р. на -ים'}
                  </span>
                )}
              </div>

              <div className="text-center space-y-2.5 py-2">
                {!isAnswered ? (
                  <div
                    dir="rtl"
                    className={`text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white leading-relaxed ${hebrewFontClass}`}
                  >
                    {showNikkud ? activeTrap.promptHe : activeTrap.promptPlain}
                  </div>
                ) : (
                  renderTokenizedHebrew(
                    activeTrap.answerHe,
                    activeTrap.translationRu,
                    undefined,
                    'text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white'
                  )
                )}

                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium">
                  {`${activeTrap.translationRu} (${activeTrap.number === 'pl' ? 'мн.ч.' : 'ед.ч.'})`}
                </p>

                <button
                  type="button"
                  onClick={() =>
                    playHebrewPhrase(
                      isAnswered ? activeTrap.answerHe : activeTrap.number === 'pl' ? activeTrap.pluralHe : activeTrap.singularHe,
                      false
                    )
                  }
                  className="mx-auto px-4 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs sm:text-sm font-bold flex items-center gap-2 hover:bg-indigo-100 transition cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{isAnswered ? 'Прослушать ответ' : 'Озвучить слово'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                {activeTrap.options.map((opt) => {
                  const isPicked = selectedOption === opt;
                  const isRight = stripNikkud(opt) === stripNikkud(activeTrap.correctOption);
                  let cls =
                    'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:border-indigo-400 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30';
                  if (isAnswered) {
                    if (isRight) {
                      cls =
                        'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-200';
                    } else if (isPicked && !isRight) {
                      cls =
                        'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-200';
                    } else {
                      cls =
                        'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600';
                    }
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(opt)}
                      dir="rtl"
                      className={`py-3.5 px-4 rounded-2xl border-2 text-xl sm:text-2xl font-bold transition cursor-pointer disabled:cursor-default ${hebrewFontClass} ${cls}`}
                    >
                      {displayHebrew(opt)}
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div
                  className={`rounded-2xl p-3.5 sm:p-4 border text-xs sm:text-sm space-y-1.5 ${
                    isCorrect
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100'
                  }`}
                >
                  <div className="font-extrabold flex items-center gap-1.5">
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Отлично!</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span>
                          Нужно:{' '}
                          <span dir="rtl" className={hebrewFontClass}>
                            {displayHebrew(activeTrap.correctOption)}
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                  <p className="leading-relaxed opacity-90">{activeTrap.explanationRu}</p>
                  <p className="text-[11px] opacity-80">
                    Ед.ч.: <span dir="rtl" className={hebrewFontClass}>{displayHebrew(activeTrap.singularHe)}</span> · Мн.ч.:{' '}
                    <span dir="rtl" className={hebrewFontClass}>{displayHebrew(activeTrap.pluralHe)}</span>
                  </p>
                </div>
              )}
            </div>
          )}

          {/* === MODE 4: PHRASE BUILDER (ATTR vs PRED ADJECTIVE + PLURAL TRANSFORM) === */}
          {activeBuilder && (
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                  {`Урок ${activeBuilder.minLesson}+`}
                </span>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                  {activeBuilder.kind === 'attributive_phrase'
                    ? 'Словосочетание (הַ… הַ… הַ…)'
                    : activeBuilder.kind === 'predicative_adj'
                    ? 'Сказуемое (без הַ у прил.)'
                    : 'Множественное число'}
                </span>
              </div>

              <div className="text-center space-y-2">
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  {activeBuilder.promptRu}
                </h3>
                {activeBuilder.sourcePhraseHe && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700/70 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>Исходная форма:</span>
                    <span dir="rtl" className={`text-base font-bold ${hebrewFontClass}`}>
                      {displayHebrew(activeBuilder.sourcePhraseHe)}
                    </span>
                  </div>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400">{activeBuilder.hintRu}</p>
              </div>

              {/* Assembled RTL tile tray */}
              <div
                dir="rtl"
                className="min-h-[68px] p-3 rounded-2xl border-2 border-dashed border-indigo-300/80 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 flex flex-wrap items-center justify-center gap-2"
              >
                {selectedTileIds.length === 0 ? (
                  <span dir="ltr" className="text-xs text-slate-400 dark:text-slate-500 font-medium">
                    Нажимайте на слова ниже в правильном порядке (справа налево)
                  </span>
                ) : (
                  selectedTileIds.map((tileId) => {
                    const tile = builderTiles.find((t) => t.id === tileId);
                    if (!tile) return null;
                    return (
                      <button
                        key={tileId}
                        type="button"
                        disabled={isAnswered}
                        onClick={() => handleToggleTile(tileId)}
                        className={`px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-lg sm:text-xl font-bold shadow-xs transition cursor-pointer disabled:cursor-default ${hebrewFontClass}`}
                      >
                        {displayHebrew(tile.text)}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Tile pool */}
              <div dir="rtl" className="flex flex-wrap items-center justify-center gap-2">
                {builderTiles.map((tile) => {
                  const isUsed = selectedTileIds.includes(tile.id);
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={isAnswered || isUsed}
                      onClick={() => handleToggleTile(tile.id)}
                      className={`px-3.5 py-2 rounded-xl border-2 text-lg sm:text-xl font-bold transition ${hebrewFontClass} ${
                        isUsed
                          ? 'opacity-30 border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-default'
                          : 'border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white hover:border-indigo-400 cursor-pointer'
                      }`}
                    >
                      {displayHebrew(tile.text)}
                    </button>
                  );
                })}
              </div>

              {!isAnswered && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={selectedTileIds.length === 0}
                    onClick={() => setSelectedTileIds((prev) => prev.slice(0, -1))}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Назад</span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedTileIds.length === 0}
                    onClick={handleCheckBuilder}
                    className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-bold transition cursor-pointer"
                  >
                    Проверить
                  </button>
                </div>
              )}

              {isAnswered && (
                <div
                  className={`rounded-2xl p-3.5 sm:p-4 border text-xs sm:text-sm space-y-2 ${
                    isCorrect
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100'
                  }`}
                >
                  <div className="font-extrabold flex items-center gap-1.5">
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Точно!</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span>Правильный вариант:</span>
                      </>
                    )}
                  </div>
                  {renderTokenizedHebrew(
                    activeBuilder.fullHe,
                    activeBuilder.fullRu,
                    undefined,
                    'text-2xl font-bold'
                  )}
                  <p className="leading-relaxed opacity-90">{activeBuilder.explanationRu}</p>
                  <button
                    type="button"
                    onClick={() => playHebrewPhrase(activeBuilder.fullHe, false)}
                    className="px-3 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-current/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Озвучить</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Next button */}
          {isAnswered && (
            <button
              type="button"
              onClick={handleNext}
              className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition active:scale-[0.99] cursor-pointer"
            >
              <span>{currentIdx + 1 >= sessionLength ? 'Показать итог' : 'Дальше'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Word Lookup Modal (R-20) */}
      {lookupState && (
        <WordLookupModal
          word={lookupState.word}
          context={lookupState.context}
          sentenceTranslation={lookupState.translation}
          sentenceTranscription={lookupState.transcription}
          isOpen={true}
          onClose={() => setLookupState(null)}
          userProfile={userProfile}
          onWordAdded={(_w: Word) => {
            if (onUpdateProfile) {
              onUpdateProfile(loadUserProfile());
            }
          }}
        />
      )}
    </div>
  );
};
