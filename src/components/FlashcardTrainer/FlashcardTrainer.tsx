'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { BookOpen } from 'lucide-react';
import { Word, UserProfile, VerbConjugation } from '@/types';
import { speakHebrew, speakRussian, stopSpeech, preloadAdminRussianSpeech } from '@/lib/speech';
import {
  updateCardSRS,
  loadUserProfile,
  saveUserProfile,
  markLessonTabCompleted,
  sortWordsBySRSPriority,
  shuffleWords,
} from '@/lib/storage';
import { stripNikkud } from '@/lib/transcription';
import { findOfflineVerbConjugation } from '@/lib/verbConjugations';
import { useModalHistory } from '@/lib/useHistoryState';
import { TrainerMode, Tile, FlashcardTrainerProps, VerbAudioTarget } from './types';
import { splitWordsIntoParts, getCleanHebrewTarget, generateCarouselDirections } from './helpers';
import { TrainerHeader, CardTextScale } from './TrainerHeader';
import { TrainerVictoryModal } from './TrainerVictoryModal';
import { FlipCardMode } from './modes/FlipCardMode';
import { BuilderMode } from './modes/BuilderMode';
import { ListeningMode } from './modes/ListeningMode';
import { AutoAudioMode } from './modes/AutoAudioMode';
import { ComplexDrillMode } from './modes/ComplexDrillMode';
import { hasComplexDrill } from '@/data/drills';
import { extractVerbTriad } from '@/lib/verbTriad';
import { PealimModal } from './PealimModal';

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const result = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = result.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}

export const FlashcardTrainer: React.FC<FlashcardTrainerProps> = ({
  initialWords,
  userProfile,
  onClose,
  onUpdateProfile,
  customTitle,
  initialMode,
  initialDirection,
  initialShuffle,
  lessonId,
  deckId,
  initialCardIndex,
  onCardChange,
  onContinueLesson,
  onOpenAdminTutor,
}) => {
  const [masterWords, setMasterWords] = useState<Word[]>(() => {
    const base = lessonId
      ? initialWords
      : sortWordsBySRSPriority(
          initialWords,
          userProfile.flashcardStats,
          userProfile.flashcardProgress
        );
    return initialShuffle ? shuffleWords(base) : base;
  });

  const canSplit = initialWords.length > 12;
  const [isSplitMode, setIsSplitMode] = useState(false);
  const stableCanonicalParts = useMemo(() => splitWordsIntoParts(initialWords), [initialWords]);
  const [parts, setParts] = useState<Word[][]>(() => stableCanonicalParts);
  const [activePartIndex, setActivePartIndex] = useState<number>(0);
  const [completedPartIndices, setCompletedPartIndices] = useState<number[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);
  const [partCompletionStatus, setPartCompletionStatus] = useState<
    'idle' | 'part_completed' | 'all_parts_completed'
  >('idle');

  const [mode, setMode] = useState<TrainerMode>(
    initialMode === 'conjugation' ? 'flip' : initialMode || 'flip'
  );
  const [isShuffled, setIsShuffled] = useState(Boolean(initialShuffle));
  const [shuffleToast, setShuffleToast] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(() => {
    if (typeof initialCardIndex === 'number' && initialCardIndex >= 0) {
      return initialCardIndex;
    }
    return 0;
  });
  const [isFlipped, setIsFlipped] = useState(false);

  // Активный набор слов: выбранная часть либо все слова колоды
  const rawWords =
    isSplitMode && canSplit && activePartIndex >= 0 && parts[activePartIndex]
      ? parts[activePartIndex]
      : masterWords;

  const complexWords = useMemo(() => {
    return rawWords.filter((w) => hasComplexDrill(w));
  }, [rawWords]);

  const words = useMemo(() => {
    if (mode === 'complex' && complexWords.length > 0) {
      return complexWords;
    }
    return rawWords;
  }, [mode, complexWords, rawWords]);

  // Для режима "Авто на слух"
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [autoPauseSec, setAutoPauseSec] = useState(3);
  const [autoPhase, setAutoPhase] = useState<'idle' | 'prompt' | 'pause' | 'reveal' | 'paused'>('idle');
  const [autoCountdown, setAutoCountdown] = useState(0);
  const [isAutoLooping, setIsAutoLooping] = useState(true);
  const [autoLoopCount, setAutoLoopCount] = useState(1);
  const [verbAudioTarget, setVerbAudioTarget] = useState<VerbAudioTarget>('standard');

  const hasVerbs = useMemo(() => {
    return words.some(
      (w) =>
        w.partOfSpeech === 'verb' ||
        w.hebrew.startsWith('לִ') ||
        w.hebrew.startsWith('לְ') ||
        w.hebrew.startsWith('לַ') ||
        w.hebrew.startsWith('לָ') ||
        Boolean(w.root)
    );
  }, [words]);

  const hasComplex = useMemo(() => {
    return hasVerbs || words.some((w) => hasComplexDrill(w));
  }, [words, hasVerbs]);

  // Фоновая предзагрузка русской нейро-озвучки (RUAccent + Silero Eugene) текущей и следующей карточки для администратора
  useEffect(() => {
    const cur = words[currentIndex];
    const nxt = words.length > 1 ? words[(currentIndex + 1) % words.length] : undefined;
    if (cur?.translation) preloadAdminRussianSpeech(cur.translation);
    if (nxt?.translation) preloadAdminRussianSpeech(nxt.translation);
  }, [words, currentIndex]);

  const handleShuffleWords = () => {
    setCarouselDirections(generateCarouselDirections(words.length));
    if (isSplitMode && canSplit && activePartIndex >= 0 && parts[activePartIndex]) {
      setParts((prev) => {
        const next = [...prev];
        next[activePartIndex] = shuffleWords(next[activePartIndex]);
        return next;
      });
    } else {
      const shuffled = shuffleWords(masterWords);
      setMasterWords(shuffled);
    }
    setCurrentIndex(0);
    setIsFlipped(false);
    setIsShuffled(true);
    setShuffleToast(true);
    setTimeout(() => setShuffleToast(false), 2000);
  };

  const handleToggleSplitMode = () => {
    if (!isSplitMode) {
      setParts(stableCanonicalParts);
      setIsSplitMode(true);
      setActivePartIndex(0);
      setCarouselDirections(
        generateCarouselDirections(stableCanonicalParts[0]?.length || initialWords.length)
      );
      setCurrentIndex(0);
      setIsFlipped(false);
      setPartCompletionStatus('idle');
      setIsCompleted(false);
    } else {
      setIsSplitMode(false);
      setActivePartIndex(-1);
      setCarouselDirections(generateCarouselDirections(masterWords.length));
      setCurrentIndex(0);
      setIsFlipped(false);
      setPartCompletionStatus('idle');
      setIsCompleted(false);
    }
  };

  const handleSelectPart = (idx: number) => {
    const targetLength = parts[idx]?.length || masterWords.length;
    setCarouselDirections(generateCarouselDirections(targetLength));
    setActivePartIndex(idx);
    setCurrentIndex(0);
    setIsFlipped(false);
    setPartCompletionStatus('idle');
    setIsCompleted(false);
  };

  // Направление карточек: 'he-ru', 'ru-he' или 'carousel'
  const [cardDirection, setCardDirection] = useState<'he-ru' | 'ru-he' | 'carousel'>(() => {
    if (initialDirection) return initialDirection;
    if (userProfile.flashcardDirection) return userProfile.flashcardDirection;
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('flashcard_direction');
      if (saved === 'ru-he' || saved === 'he-ru' || saved === 'carousel') return saved;
    }
    return 'he-ru';
  });

  // Направления карточек для режима "Карусель (микс)" (true = Русский -> Иврит, false = Иврит -> Русский)
  const [carouselDirections, setCarouselDirections] = useState<boolean[]>(() =>
    generateCarouselDirections(masterWords.length)
  );

  const handleToggleDirection = () => {
    const nextDir: 'he-ru' | 'ru-he' | 'carousel' =
      cardDirection === 'he-ru'
        ? 'ru-he'
        : cardDirection === 'ru-he'
        ? 'carousel'
        : 'he-ru';
    if (nextDir === 'carousel') {
      setCarouselDirections(generateCarouselDirections(words.length));
    }
    setCardDirection(nextDir);
    setIsFlipped(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('flashcard_direction', nextDir);
    }
    if (onUpdateProfile) {
      const profileDir: 'he-ru' | 'ru-he' | undefined = nextDir === 'carousel' ? undefined : nextDir;
      const updated: UserProfile = { ...userProfile, flashcardDirection: profileDir };
      saveUserProfile(updated);
      onUpdateProfile(updated);
    }
  };

  const handleToggleFontStyle = () => {
    const nextStyle: 'print' | 'cursive' =
      userProfile.fontStyle === 'cursive' ? 'print' : 'cursive';
    const updated: UserProfile = { ...userProfile, fontStyle: nextStyle };
    saveUserProfile(updated);
    if (onUpdateProfile) onUpdateProfile(updated);
  };

  // Масштаб текста карточек (SSR-safe: читается из localStorage в эффекте, R-11)
  const [cardTextScale, setCardTextScale] = useState<CardTextScale>('large');
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('ulpana_flashcard_text_scale');
        if (saved === 'normal' || saved === 'large' || saved === 'xl') {
          setCardTextScale(saved);
        }
      } catch {}
    }
  }, []);

  const handleChangeTextScale = useCallback((scale: CardTextScale) => {
    setCardTextScale(scale);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('ulpana_flashcard_text_scale', scale);
      } catch {}
    }
  }, []);

  const handleToggleNikkud = () => {
    const updated: UserProfile = { ...userProfile, showNikkud: !userProfile.showNikkud };
    saveUserProfile(updated);
    if (onUpdateProfile) onUpdateProfile(updated);
  };

  const handleToggleTranscription = () => {
    const updated: UserProfile = {
      ...userProfile,
      showTranscription: !userProfile.showTranscription,
    };
    saveUserProfile(updated);
    if (onUpdateProfile) onUpdateProfile(updated);
  };

  // Единый хелпер озвучки с учётом профиля (R-17)
  const handleSpeakHebrew = useCallback(
    (text: string, options?: { rate?: number }) => {
      return speakHebrew(text, {
        rate: options?.rate ?? (userProfile.speechRate || 0.7),
        gender: userProfile.gender,
      });
    },
    [userProfile.speechRate, userProfile.gender]
  );

  // Для режима конструктора букв
  const [builderAvailable, setBuilderAvailable] = useState<Tile[]>([]);
  const [builderSelected, setBuilderSelected] = useState<Tile[]>([]);
  const [builderSuccess, setBuilderSuccess] = useState(false);
  const [builderError, setBuilderError] = useState(false);
  const [showHint, setShowHint] = useState(false);

  // Для режима аудирования
  const [quizOptions, setQuizOptions] = useState<string[]>([]);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);

  // Для системы Pealim (спряжения и семья корней)
  const [pealimModalVerb, setPealimModalVerb] = useState<{
    word: Word;
    conjugation: VerbConjugation | null;
    loading: boolean;
  } | null>(null);

  useModalHistory(Boolean(pealimModalVerb), () => setPealimModalVerb(null), 'pealim-flashcards');

  const handleOpenPealim = async (word: Word) => {
    const offlineMatch =
      findOfflineVerbConjugation(word.hebrew) ||
      findOfflineVerbConjugation(word.hebrewPlain || stripNikkud(word.hebrew));

    if (offlineMatch) {
      setPealimModalVerb({
        word,
        conjugation: offlineMatch,
        loading: false,
      });
      return;
    }

    setPealimModalVerb({
      word,
      conjugation: null,
      loading: true,
    });

    try {
      const res = await fetch('/api/ai/conjugate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verb: word.hebrew,
          provider: userProfile.aiProvider,
          apiKey:
            userProfile.aiProvider === 'groq'
              ? userProfile.groqApiKey
              : userProfile.geminiApiKey,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data && !data.error && data.present) {
          setPealimModalVerb({
            word,
            conjugation: data,
            loading: false,
          });
          return;
        }
      }
    } catch (e) {
      console.error('Pealim fetch error:', e);
    }

    setPealimModalVerb((prev) => (prev ? { ...prev, loading: false } : null));
  };

  const safeIndex = words.length > 0 ? Math.min(Math.max(0, currentIndex), words.length - 1) : 0;
  const currentWord = words[safeIndex];
  const isCurrentCardFrontRussian =
    cardDirection === 'ru-he' ||
    (cardDirection === 'carousel' &&
      (carouselDirections[safeIndex] ?? (safeIndex % 2 === 1)));

  const lastReportedIndexRef = useRef<number>(safeIndex);
  const prevInitialCardIndexRef = useRef<number | undefined>(initialCardIndex);

  // Уведомление внешнего роутера об изменении активной карточки и режима
  useEffect(() => {
    if (words.length > 0 && currentWord) {
      lastReportedIndexRef.current = safeIndex;
      onCardChange?.(safeIndex, mode, currentWord);
    }
  }, [safeIndex, mode, words, onCardChange, currentWord]);

  // Синхронизация индекса при смене initialCardIndex извне (например, по URL или кнопке Назад браузера)
  useEffect(() => {
    if (
      typeof initialCardIndex === 'number' &&
      initialCardIndex >= 0 &&
      initialCardIndex !== prevInitialCardIndexRef.current
    ) {
      prevInitialCardIndexRef.current = initialCardIndex;
      // Применяем переход ТОЛЬКО если это внешняя смена, а не эхо нашего собственного перелистывания:
      if (initialCardIndex !== lastReportedIndexRef.current) {
        lastReportedIndexRef.current = initialCardIndex;
        if (words.length > 0 && initialCardIndex < words.length) {
          setCurrentIndex(initialCardIndex);
        }
      }
    }
  }, [initialCardIndex, words.length]);

  // Перезапуск цикла воспроизведения со случайным перемешиванием слов и направлений
  const reshuffleAndRestartLoop = () => {
    setAutoLoopCount((prev) => prev + 1);
    setCarouselDirections(generateCarouselDirections(words.length));

    const lastFinishedWord = words[currentIndex];
    if (isSplitMode && canSplit && activePartIndex >= 0 && parts[activePartIndex]) {
      setParts((prev) => {
        const next = [...prev];
        const currentPart = next[activePartIndex];
        let shuffled = shuffleWords(currentPart);
        if (currentPart.length > 1 && lastFinishedWord && shuffled[0]?.id === lastFinishedWord.id) {
          shuffled = [shuffled[1], shuffled[0], ...shuffled.slice(2)];
        }
        next[activePartIndex] = shuffled;
        return next;
      });
    } else {
      setMasterWords((prev) => {
        let shuffled = shuffleWords(prev);
        if (prev.length > 1 && lastFinishedWord && shuffled[0]?.id === lastFinishedWord.id) {
          shuffled = [shuffled[1], shuffled[0], ...shuffled.slice(2)];
        }
        return shuffled;
      });
    }
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  // Сброс и инициализация состояния для нового слова
  const [prevWordId, setPrevWordId] = useState<string | undefined>(undefined);
  const [prevMode, setPrevMode] = useState(mode);

  if (currentWord && (currentWord.id !== prevWordId || mode !== prevMode)) {
    setPrevWordId(currentWord.id);
    setPrevMode(mode);
    setIsFlipped(false);
    setSelectedAnswer(null);
    setBuilderError(false);
    setBuilderSuccess(false);
    setBuilderSelected([]);
    setShowHint(false);

    const targetText = getCleanHebrewTarget(currentWord);
    const rawChars = targetText.split('');
    const tiles: Tile[] = rawChars.map((char, index) => ({
      id: `tile-${currentWord.id}-${index}-${char}`,
      char: char,
    }));
    setBuilderAvailable(deterministicShuffle(tiles, `${currentWord.id}_tiles`));

    const pool = words.length >= 4 ? words : masterWords;
    const otherOptions = pool
      .filter((w) => w.id !== currentWord.id)
      .map((w) => w.translation);
    const currentOpt = currentWord.translation;

    const shuffledOthers = deterministicShuffle(otherOptions, `${currentWord.id}_others`).slice(0, 3);
    const allOpts = deterministicShuffle([...shuffledOthers, currentOpt], `${currentWord.id}_quiz`);
    setQuizOptions(allOpts);
  }

  useEffect(() => {
    if (currentWord && mode === 'listening') {
      speakHebrew(currentWord.hebrew);
    }
  }, [currentWord, mode]);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const triggerCelebration = useCallback(() => {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
    });
  }, []);

  const handleFinishSet = useCallback(() => {
    if (isSplitMode && canSplit && activePartIndex >= 0) {
      const nextCompleted = completedPartIndices.includes(activePartIndex)
        ? completedPartIndices
        : [...completedPartIndices, activePartIndex];
      setCompletedPartIndices(nextCompleted);

      triggerCelebration();

      const allDone = parts.every((_, idx) => nextCompleted.includes(idx));
      if (allDone || activePartIndex >= parts.length - 1) {
        if (lessonId) {
          const updated = markLessonTabCompleted(lessonId, 'vocab');
          if (onUpdateProfile) onUpdateProfile(updated);
        }
        setPartCompletionStatus('all_parts_completed');
      } else {
        setPartCompletionStatus('part_completed');
      }
    } else {
      setIsCompleted(true);
      if (lessonId) {
        const updated = markLessonTabCompleted(lessonId, 'vocab');
        if (onUpdateProfile) onUpdateProfile(updated);
      } else {
        const updated = loadUserProfile();
        if (onUpdateProfile) onUpdateProfile(updated);
      }
      triggerCelebration();
    }
  }, [
    activePartIndex,
    canSplit,
    completedPartIndices,
    isSplitMode,
    lessonId,
    onUpdateProfile,
    parts,
    triggerCelebration,
  ]);

  const handleRecordSRS = useCallback(
    (quality = 4) => {
      if (currentWord) {
        const cleanHeb = stripNikkud(currentWord.hebrewPlain || currentWord.hebrew || '');
        updateCardSRS(currentWord.id, quality, cleanHeb);
        const updated = loadUserProfile();
        if (onUpdateProfile) {
          onUpdateProfile(updated);
        }
      }
    },
    [currentWord, onUpdateProfile]
  );

  const handleNextWord = useCallback(
    (quality = 4) => {
      stopSpeech();
      handleRecordSRS(quality);

      if (currentIndex + 1 < words.length) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        handleFinishSet();
      }
    },
    [currentIndex, handleFinishSet, handleRecordSRS, words.length]
  );

  const handlePrevWord = useCallback(() => {
    stopSpeech();
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setIsFlipped(false);
    } else if (mode === 'auto_audio' && isAutoLooping && words.length > 1) {
      setCurrentIndex(words.length - 1);
      setIsFlipped(false);
    }
  }, [currentIndex, isAutoLooping, mode, words.length]);

  const handleFlipCard = useCallback(() => {
    setIsFlipped((prev) => {
      const next = !prev;
      if (next && isCurrentCardFrontRussian && currentWord) {
        speakHebrew(currentWord.hebrew);
      }
      return next;
    });
  }, [currentWord, isCurrentCardFrontRussian]);

  const handleFinishSetRef = useRef(handleFinishSet);
  const reshuffleRef = useRef(reshuffleAndRestartLoop);

  useEffect(() => {
    handleFinishSetRef.current = handleFinishSet;
    reshuffleRef.current = reshuffleAndRestartLoop;
  });

  // Авто на слух (Hands-Free)
  useEffect(() => {
    if (mode !== 'auto_audio' || !isAutoPlaying || isCompleted) {
      return;
    }

    let isCancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let countdownInterval: ReturnType<typeof setInterval> | null = null;

    const runCycle = async () => {
      if (isCancelled) return;
      const targetWord = words[currentIndex];
      if (!targetWord) return;

      const triad = extractVerbTriad(targetWord);
      const isVerbSpecialMode = Boolean(triad && verbAudioTarget !== 'standard');

      if (isVerbSpecialMode && triad) {
        if (verbAudioTarget === 'triad') {
          // Триада: последовательно озвучивает инфинитив -> настоящее -> прошедшее
          setAutoPhase('prompt');
          await speakHebrew(triad.infinitive.hebrew);
          if (isCancelled) return;
          await new Promise((r) => setTimeout(r, 400));
          if (isCancelled) return;
          await speakHebrew(triad.presentMasc.hebrew);
          if (isCancelled) return;
          await new Promise((r) => setTimeout(r, 400));
          if (isCancelled) return;
          await speakHebrew(triad.pastHe.hebrew);
          if (isCancelled) return;

          setAutoPhase('pause');
          setAutoCountdown(autoPauseSec);
          let count = autoPauseSec;
          await new Promise<void>((resolve) => {
            countdownInterval = setInterval(() => {
              count -= 1;
              if (count <= 0) {
                if (countdownInterval) clearInterval(countdownInterval);
                resolve();
              } else {
                setAutoCountdown(count);
              }
            }, 1000);
          });
          if (isCancelled) return;

          setAutoPhase('reveal');
          await speakRussian(targetWord.translation);
          if (isCancelled) return;
        } else if (verbAudioTarget === 'bridge') {
          // Мостик: настоящее время -> пауза (вспомнить прошедшее) -> форма он вчера + перевод
          setAutoPhase('prompt');
          await speakHebrew(triad.presentMasc.hebrew);
          if (isCancelled) return;

          setAutoPhase('pause');
          setAutoCountdown(autoPauseSec);
          let count = autoPauseSec;
          await new Promise<void>((resolve) => {
            countdownInterval = setInterval(() => {
              count -= 1;
              if (count <= 0) {
                if (countdownInterval) clearInterval(countdownInterval);
                resolve();
              } else {
                setAutoCountdown(count);
              }
            }, 1000);
          });
          if (isCancelled) return;

          setAutoPhase('reveal');
          await speakHebrew(triad.pastHe.hebrew);
          if (isCancelled) return;
          await new Promise((r) => setTimeout(r, 400));
          if (isCancelled) return;
          await speakRussian(targetWord.translation);
          if (isCancelled) return;
        }
      } else {
        const promptIsRussian = isCurrentCardFrontRussian;

        setAutoPhase('prompt');
        if (promptIsRussian) {
          await speakRussian(targetWord.translation);
        } else {
          await speakHebrew(targetWord.hebrew);
        }
        if (isCancelled) return;

        setAutoPhase('pause');
        setAutoCountdown(autoPauseSec);
        let count = autoPauseSec;
        await new Promise<void>((resolve) => {
          countdownInterval = setInterval(() => {
            count -= 1;
            if (count <= 0) {
              if (countdownInterval) clearInterval(countdownInterval);
              resolve();
            } else {
              setAutoCountdown(count);
            }
          }, 1000);
        });
        if (isCancelled) return;

        setAutoPhase('reveal');
        if (promptIsRussian) {
          await speakHebrew(targetWord.hebrew);
        } else {
          await speakRussian(targetWord.translation);
        }
        if (isCancelled) return;
      }

      await new Promise((resolve) => {
        timer = setTimeout(resolve, 1500);
      });
      if (isCancelled) return;

      if (currentIndex + 1 < words.length) {
        setCurrentIndex((prev) => prev + 1);
      } else if (isAutoLooping) {
        reshuffleRef.current();
      } else {
        setIsAutoPlaying(false);
        setAutoPhase('idle');
        handleFinishSetRef.current();
      }
    };

    runCycle();

    return () => {
      isCancelled = true;
      if (timer) clearTimeout(timer);
      if (countdownInterval) clearInterval(countdownInterval);
      stopSpeech();
    };
  }, [
    mode,
    isAutoPlaying,
    currentIndex,
    autoPauseSec,
    cardDirection,
    isCompleted,
    words,
    isAutoLooping,
    autoLoopCount,
    isCurrentCardFrontRussian,
    verbAudioTarget,
  ]);

  const handleAutoStart = () => {
    if (isAutoPlaying) return;
    setIsAutoPlaying(true);
  };

  const handleAutoPause = () => {
    setIsAutoPlaying(false);
    setAutoPhase('paused');
    stopSpeech();
  };

  const handleAutoStop = () => {
    setIsAutoPlaying(false);
    setAutoPhase('idle');
    setAutoCountdown(0);
    setCurrentIndex(0);
    setAutoLoopCount(1);
    stopSpeech();
  };

  const handleAdvanceNext = () => {
    stopSpeech();
    if (currentIndex + 1 < words.length) {
      setCurrentIndex((prev) => prev + 1);
    } else if (mode === 'auto_audio' && isAutoLooping) {
      reshuffleRef.current();
    } else {
      handleFinishSet();
    }
  };

  // Горячие клавиши для режима карточек
  useEffect(() => {
    if (mode !== 'flip' || !currentWord) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevWord();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (!isFlipped) {
          handleFlipCard();
        } else {
          handleNextWord(5);
        }
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!isFlipped) {
          handleFlipCard();
        } else {
          handleNextWord(5);
        }
      } else if (isFlipped) {
        if (e.key === '1') {
          e.preventDefault();
          handleNextWord(1);
        } else if (e.key === '2' || e.key === '3') {
          e.preventDefault();
          handleNextWord(3);
        } else if (e.key === '4' || e.key === '5') {
          e.preventDefault();
          handleNextWord(5);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentWord, handleFlipCard, handleNextWord, handlePrevWord, isFlipped, mode]);

  const handleUnselectTile = useCallback(
    (tile: Tile) => {
      if (builderSuccess) return;
      setBuilderSelected((prev) => prev.filter((t) => t.id !== tile.id));
      setBuilderAvailable((prev) => [...prev, tile]);
      setBuilderError(false);
    },
    [builderSuccess]
  );

  const handleSelectTile = useCallback(
    (tile: Tile) => {
      if (builderSuccess) return;
      const nextSelected = [...builderSelected, tile];
      const nextAvailable = builderAvailable.filter((t) => t.id !== tile.id);

      setBuilderSelected(nextSelected);
      setBuilderAvailable(nextAvailable);

      const targetWord = currentWord ? getCleanHebrewTarget(currentWord) : '';
      const currentInput = nextSelected.map((t) => t.char).join('');

      if (currentInput === targetWord) {
        setBuilderSuccess(true);
        setBuilderError(false);
        if (currentWord) speakHebrew(currentWord.hebrew);
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
      } else if (!targetWord.startsWith(currentInput)) {
        setBuilderError(true);
        setTimeout(() => {
          setBuilderError(false);
        }, 700);
      } else {
        setBuilderError(false);
      }
    },
    [builderAvailable, builderSelected, builderSuccess, currentWord]
  );

  const handleBackspace = useCallback(() => {
    if (builderSuccess || builderSelected.length === 0) return;
    const lastTile = builderSelected[builderSelected.length - 1];
    handleUnselectTile(lastTile);
  }, [builderSelected, builderSuccess, handleUnselectTile]);

  const handleResetBuilder = () => {
    if (builderSuccess || !currentWord) return;
    const targetText = getCleanHebrewTarget(currentWord);
    const rawChars = targetText.split('');
    const tiles: Tile[] = rawChars.map((char, index) => ({
      id: `tile-${currentWord.id}-${index}-${char}-${Date.now()}`,
      char: char,
    }));
    setBuilderAvailable(tiles);
    setBuilderSelected([]);
    setBuilderError(false);
    setBuilderSuccess(false);
  };

  const handleAutoAssemble = () => {
    if (builderSuccess || !currentWord) return;
    const targetText = getCleanHebrewTarget(currentWord);
    const fullTiles: Tile[] = targetText.split('').map((char, index) => ({
      id: `tile-auto-${currentWord.id}-${index}-${char}-${Date.now()}`,
      char: char,
    }));

    setBuilderSelected(fullTiles);
    setBuilderAvailable([]);
    setBuilderSuccess(true);
    setBuilderError(false);
    speakHebrew(currentWord.hebrew);
    confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
  };

  // Горячие клавиши для конструктора букв
  useEffect(() => {
    if (mode !== 'builder' || !currentWord) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (builderSuccess) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleNextWord(5);
        }
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        const spaceTile = builderAvailable.find((t) => t.char === ' ');
        if (spaceTile) {
          handleSelectTile(spaceTile);
        }
        return;
      }

      const tile = builderAvailable.find((t) => t.char === e.key);
      if (tile) {
        e.preventDefault();
        handleSelectTile(tile);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    builderAvailable,
    builderSuccess,
    currentWord,
    handleBackspace,
    handleNextWord,
    handleSelectTile,
    mode,
  ]);

  const handleQuizSelect = (option: string) => {
    setSelectedAnswer(option);
    const correctOpt = currentWord.translation;
    const isCorrect = option === correctOpt;

    if (isCorrect) {
      speakHebrew(currentWord.hebrew);
      setTimeout(() => handleNextWord(5), 900);
    } else {
      setTimeout(() => handleNextWord(1), 1500);
    }
  };

  // Если состояние победы/завершения:
  if (partCompletionStatus === 'part_completed') {
    return (
      <TrainerVictoryModal
        status="part_completed"
        lessonId={lessonId}
        activePartIndex={activePartIndex}
        parts={parts}
        wordsLength={words.length}
        masterWordsLength={masterWords.length}
        completedPartIndices={completedPartIndices}
        canSplit={canSplit}
        onNextPart={(nextIdx) => {
          setActivePartIndex(nextIdx);
          setCurrentIndex(0);
          setIsFlipped(false);
          setPartCompletionStatus('idle');
        }}
        onRepeatPart={() => {
          if (isSplitMode && canSplit && activePartIndex >= 0 && parts[activePartIndex]) {
            setParts((prev) => {
              const next = [...prev];
              next[activePartIndex] = shuffleWords(next[activePartIndex]);
              return next;
            });
          }
          setCarouselDirections(generateCarouselDirections(words.length));
          setCurrentIndex(0);
          setIsFlipped(false);
          setPartCompletionStatus('idle');
        }}
        onAllWordsTogether={() => {
          setActivePartIndex(-1);
          setCarouselDirections(generateCarouselDirections(masterWords.length));
          setCurrentIndex(0);
          setIsFlipped(false);
          setPartCompletionStatus('idle');
        }}
        onContinueLesson={onContinueLesson}
        onClose={onClose}
        onRestart={() => {}}
        onStartSplitMode={() => {}}
        onShuffleRestart={() => {}}
      />
    );
  }

  if (partCompletionStatus === 'all_parts_completed') {
    return (
      <TrainerVictoryModal
        status="all_parts_completed"
        lessonId={lessonId}
        activePartIndex={activePartIndex}
        parts={parts}
        wordsLength={words.length}
        masterWordsLength={masterWords.length}
        completedPartIndices={completedPartIndices}
        canSplit={canSplit}
        onNextPart={() => {}}
        onRepeatPart={() => {
          if (isSplitMode && canSplit && activePartIndex >= 0 && parts[activePartIndex]) {
            setParts((prev) => {
              const next = [...prev];
              next[activePartIndex] = shuffleWords(next[activePartIndex]);
              return next;
            });
          }
          setCarouselDirections(generateCarouselDirections(words.length));
          setCurrentIndex(0);
          setIsFlipped(false);
          setPartCompletionStatus('idle');
        }}
        onAllWordsTogether={() => {
          setActivePartIndex(-1);
          setCarouselDirections(generateCarouselDirections(masterWords.length));
          setCurrentIndex(0);
          setIsFlipped(false);
          setPartCompletionStatus('idle');
        }}
        onContinueLesson={onContinueLesson}
        onClose={onClose}
        onRestart={() => {
          setCarouselDirections(generateCarouselDirections(words.length));
          setCurrentIndex(0);
          setIsFlipped(false);
          setPartCompletionStatus('idle');
        }}
        onStartSplitMode={() => {}}
        onShuffleRestart={() => {}}
      />
    );
  }

  // Если в наборе нет слов — показываем понятное пустое состояние с кнопками перехода, а не победный экран с 0 слов
  if (masterWords.length === 0 || words.length === 0) {
    return (
      <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 sm:p-8 border border-zinc-200 dark:border-zinc-800 shadow-xl max-w-lg mx-auto text-center space-y-6 animate-in zoom-in-95">
        <div className="w-20 h-20 mx-auto rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-inner">
          <BookOpen className="w-10 h-10" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Нет слов для тренировки
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            В этой подборке пока нет слов. Выберите колоду в словарике или добавьте слова из уроков.
          </p>
        </div>
        <div className="pt-2 flex flex-col sm:flex-row gap-3">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3.5 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md transition active:scale-95 cursor-pointer"
            >
              Перейти в словарик
            </button>
          )}
          {onContinueLesson && lessonId && (
            <button
              type="button"
              onClick={() => onContinueLesson(lessonId, 'vocab')}
              className="flex-1 py-3.5 px-6 rounded-2xl border border-zinc-200 dark:border-zinc-700 font-bold text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition cursor-pointer"
            >
              К словарю урока
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!currentWord || isCompleted) {
    return (
      <TrainerVictoryModal
        status="completed"
        lessonId={lessonId}
        activePartIndex={activePartIndex}
        parts={parts}
        wordsLength={words.length}
        masterWordsLength={masterWords.length}
        completedPartIndices={completedPartIndices}
        canSplit={canSplit}
        onNextPart={() => {}}
        onRepeatPart={() => {}}
        onAllWordsTogether={() => {}}
        onContinueLesson={onContinueLesson}
        onClose={onClose}
        onRestart={() => {
          if (isShuffled) {
            setMasterWords((prev) => shuffleWords(prev));
          }
          setCarouselDirections(generateCarouselDirections(words.length));
          setCurrentIndex(0);
          setIsCompleted(false);
          setPartCompletionStatus('idle');
        }}
        onStartSplitMode={() => {
          setIsSplitMode(true);
          setActivePartIndex(0);
          setCompletedPartIndices([]);
          setCarouselDirections(generateCarouselDirections(parts[0]?.length || 10));
          setCurrentIndex(0);
          setIsCompleted(false);
          setPartCompletionStatus('idle');
        }}
        onShuffleRestart={() => {
          handleShuffleWords();
          setIsCompleted(false);
          setPartCompletionStatus('idle');
        }}
      />
    );
  }

  const displayTitle = customTitle;

  return (
    <div className="w-full max-w-3xl mx-auto flex-1 min-h-0 flex flex-col gap-2 sm:gap-2.5">
      <div className="shrink-0">
        <TrainerHeader
        displayTitle={displayTitle}
        lessonId={lessonId}
        hasVerbs={hasVerbs}
        hasComplex={hasComplex}
        isSplitMode={isSplitMode}
        canSplit={canSplit}
        activePartIndex={activePartIndex}
        parts={parts}
        completedPartIndices={completedPartIndices}
        currentWord={currentWord}
        userProfile={userProfile}
        mode={mode}
        cardDirection={cardDirection}
        isShuffled={isShuffled}
        shuffleToast={shuffleToast}
        currentIndex={currentIndex}
        wordsLength={words.length}
        masterWordsLength={masterWords.length}
        textScale={cardTextScale}
        onChangeTextScale={handleChangeTextScale}
        onToggleNikkud={handleToggleNikkud}
        onToggleTranscription={handleToggleTranscription}
        onClose={onClose}
        onSetMode={(m) => {
          stopSpeech();
          if (mode === 'auto_audio') handleAutoStop();
          setMode(m);
          setCurrentIndex(0);
          setIsFlipped(false);
          if (m === 'auto_audio') setIsAutoPlaying(true);
        }}
        onToggleSplitMode={handleToggleSplitMode}
        onToggleDirection={handleToggleDirection}
        onShuffleWords={handleShuffleWords}
        onToggleFontStyle={handleToggleFontStyle}
        onPrevWord={handlePrevWord}
        onAdvanceNext={handleAdvanceNext}
        onSelectPart={handleSelectPart}
        onOpenAdminTutor={
          onOpenAdminTutor
            ? () => {
                stopSpeech();
                if (mode === 'auto_audio') handleAutoStop();
                onOpenAdminTutor(
                  words,
                  displayTitle
                    ? isSplitMode && canSplit && activePartIndex >= 0
                      ? `${displayTitle} (Часть ${activePartIndex + 1})`
                      : displayTitle
                    : 'Карточки'
                );
              }
            : undefined
        }
      />
      </div>

      {mode === 'flip' && (
        <FlipCardMode
          currentWord={currentWord}
          userProfile={userProfile}
          isFlipped={isFlipped}
          isCurrentCardFrontRussian={isCurrentCardFrontRussian}
          cardDirection={cardDirection}
          currentIndex={currentIndex}
          textScale={cardTextScale}
          onFlipCard={handleFlipCard}
          onPrevWord={handlePrevWord}
          onNextWord={handleNextWord}
          onOpenPealim={handleOpenPealim}
          onSpeakHebrew={handleSpeakHebrew}
        />
      )}

      {mode !== 'flip' && (
        <div className="flex-1 min-h-0 overflow-y-auto pb-2">
          {mode === 'builder' && (
        <BuilderMode
          currentWord={currentWord}
          userProfile={userProfile}
          currentIndex={currentIndex}
          showHint={showHint}
          builderSuccess={builderSuccess}
          builderError={builderError}
          builderSelected={builderSelected}
          builderAvailable={builderAvailable}
          onToggleHint={() => setShowHint((prev) => !prev)}
          onSelectTile={handleSelectTile}
          onUnselectTile={handleUnselectTile}
          onBackspace={handleBackspace}
          onResetBuilder={handleResetBuilder}
          onAutoAssemble={handleAutoAssemble}
          onPrevWord={handlePrevWord}
          onNextWord={handleNextWord}
          onSpeakHebrew={speakHebrew}
        />
      )}

      {mode === 'listening' && (
        <ListeningMode
          currentWord={currentWord}
          currentIndex={currentIndex}
          quizOptions={quizOptions}
          selectedAnswer={selectedAnswer}
          userProfile={userProfile}
          onQuizSelect={handleQuizSelect}
          onPrevWord={handlePrevWord}
          onAdvanceNext={handleAdvanceNext}
          onSpeakHebrew={speakHebrew}
        />
      )}

      {mode === 'complex' && (
        <ComplexDrillMode
          currentWord={currentWord}
          userProfile={userProfile}
          currentIndex={currentIndex}
          wordsLength={words.length}
          onPrevWord={handlePrevWord}
          onAdvanceNext={handleAdvanceNext}
          onSpeakHebrew={speakHebrew}
          onUpdateProfile={onUpdateProfile}
        />
      )}

      {mode === 'auto_audio' && (
        <AutoAudioMode
          currentWord={currentWord}
          userProfile={userProfile}
          isCurrentCardFrontRussian={isCurrentCardFrontRussian}
          cardDirection={cardDirection}
          currentIndex={currentIndex}
          isAutoPlaying={isAutoPlaying}
          isAutoLooping={isAutoLooping}
          autoLoopCount={autoLoopCount}
          autoPhase={autoPhase}
          autoCountdown={autoCountdown}
          autoPauseSec={autoPauseSec}
          verbAudioTarget={verbAudioTarget}
          onSetVerbAudioTarget={setVerbAudioTarget}
          onToggleAutoLooping={() => setIsAutoLooping((prev) => !prev)}
          onSetAutoPauseSec={setAutoPauseSec}
          onAutoStart={handleAutoStart}
          onAutoPause={handleAutoPause}
          onAutoStop={handleAutoStop}
          onPrevWord={handlePrevWord}
          onAdvanceNext={handleAdvanceNext}
          onSpeakHebrew={speakHebrew}
          onShuffleWords={handleShuffleWords}
        />
      )}
        </div>
      )}

      <PealimModal
        verbData={pealimModalVerb}
        userProfile={userProfile}
        onClose={() => setPealimModalVerb(null)}
        onUpdateProfile={onUpdateProfile}
      />
    </div>
  );
};
