'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  X,
  RotateCcw,
  Sparkles,
  BookOpen,
  CheckCircle2,
  Pause,
  Play,
  Send,
  Radio,
  Cpu,
} from 'lucide-react';
import { UserProfile, Word, PartOfSpeech } from '@/types';
import { isMainAdmin } from '@/lib/vipUsers';
import { getLessonById, LESSONS_CATALOG } from '@/data/lessonsData';
import {
  speakHebrew,
  speakRussian,
  stopSpeech,
  getStudioAudioForWord,
  getCuratedSentenceAudio,
  loadSentenceManifest,
  normalizeSentenceKey,
} from '@/lib/speech';
import { stripNikkud, tokenizeText } from '@/lib/transcription';
import {
  addWordToPersonalDict,
  markLessonTabCompleted,
  updateCardSRS,
  loadUserProfile,
} from '@/lib/storage';
import { computeFrameRmsDb, encodePcmChunksToWav } from '@/lib/wavEncoder';
import { WordLookupModal } from './WordLookupModal';

export type TutorStartMode =
  | 'teach'
  | 'theory'
  | 'vocab'
  | 'exercises'
  | 'roleplay'
  | 'phone'
  | 'flashcards';

export interface TutorFlashcardDeck {
  title: string;
  words: Word[];
}

export interface AdminVoiceTutorModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  initialLessonId?: number;
  flashcardDeck?: TutorFlashcardDeck | null;
  onSelectLesson?: (lessonId: number) => void;
  onUpdateProfile?: (updated: UserProfile) => void;
}

type TutorPhase =
  | 'idle'
  | 'connecting'
  | 'speaking'
  | 'listening'
  | 'recording'
  | 'thinking'
  | 'paused'
  | 'error';

type TutorModelId =
  | 'gemini-helium-low'
  | 'gemini-4-carbon-low'
  | 'claude-sonnet-5-5-low';

interface SpeechSegment {
  lang: 'ru' | 'he' | 'bilingual';
  text: string;
  audioBase64?: string;
  audioMime?: string;
  voiceEngine?: string;
}

interface TutorAction {
  type:
    | 'select_lesson'
    | 'complete_stage'
    | 'add_vocab'
    | 'mark_card_srs'
    | 'set_speed'
    | 'end_session';
  lessonId?: number;
  stage?: string;
  wordId?: string;
  remembered?: boolean;
  hebrew?: string;
  hebrewPlain?: string;
  transcription?: string;
  translation?: string;
  partOfSpeech?: PartOfSpeech;
  root?: string;
  rate?: number;
}

interface TutorTurnResponse {
  ok?: boolean;
  silentOrNoise?: boolean;
  heardTranscript?: string;
  mode?: string;
  currentStage?: string;
  combinedAudioBase64?: string;
  combinedAudioMime?: string;
  ttsEngine?: string;
  speechSegments?: SpeechSegment[];
  displayHebrew?: string;
  displayTranscription?: string;
  displayTranslation?: string;
  pronunciationNote?: string | null;
  actions?: TutorAction[];
  error?: string;
  _meta?: {
    latencyMs?: number;
    model?: string;
    turn?: number;
  };
}

interface BridgeCredentials {
  bridgeUrl: string;
  token: string;
  expiresAt: number;
}

// Короткий мягкий 10-мс тихий WAV для разблокировки HTMLAudioElement на iOS Safari / Android в момент клика
const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export const AdminVoiceTutorModal: React.FC<AdminVoiceTutorModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  initialLessonId = 1,
  flashcardDeck = null,
  onSelectLesson,
  onUpdateProfile,
}) => {
  const isAdmin = isMainAdmin(userProfile);

  const [phase, setPhase] = useState<TutorPhase>('idle');
  const [lessonId, setLessonId] = useState<number>(initialLessonId || 1);
  const [selectedModel, setSelectedModel] = useState<TutorModelId>('gemini-helium-low');
  const [startMode, setStartMode] = useState<TutorStartMode>('teach');
  const [currentStage, setCurrentStage] = useState<string>('theory');
  const [bargeInEnabled, setBargeInEnabled] = useState<boolean>(true);
  // Живая разговорная скорость учителя по умолчанию 1.0x (не замедленная 0.7x от карточек слов)
  const [tutorSpeed, setTutorSpeed] = useState<number>(1.0);
  const tutorSpeedRef = useRef<number>(1.0);

  const [displayHebrew, setDisplayHebrew] = useState<string>('');
  const [displayTranscription, setDisplayTranscription] = useState<string>('');
  const [displayTranslation, setDisplayTranslation] = useState<string>('');
  const [pronunciationNote, setPronunciationNote] = useState<string | null>(null);
  const [heardTranscript, setHeardTranscript] = useState<string>('');
  const [activeCaption, setActiveCaption] = useState<string>('');
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [voiceLevel, setVoiceLevel] = useState<number>(0);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [manualText, setManualText] = useState<string>('');
  const [lookupWord, setLookupWord] = useState<string | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);

  // Refs для работы аудио-цикла без устаревших замыканий
  const phaseRef = useRef<TutorPhase>('idle');
  const lessonIdRef = useRef<number>(initialLessonId || 1);
  const modelRef = useRef<TutorModelId>('gemini-helium-low');
  const profileRef = useRef<UserProfile>(userProfile);
  const bargeInEnabledRef = useRef<boolean>(true);
  const credsRef = useRef<BridgeCredentials | null>(null);
  const playbackEpochRef = useRef<number>(0);
  const persistentAudioRef = useRef<HTMLAudioElement | null>(null);
  const secondaryAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const preloadedObjectUrlRef = useRef<string | null>(null);
  const activePlaybackCancelRef = useRef<(() => void) | null>(null);
  const echoGuardUntilRef = useRef<number>(0);
  const dialogueAudioMapRef = useRef<Record<string, string> | null>(null);
  const wakeLockRef = useRef<any>(null);

  // Web Audio / Microphone VAD refs
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);

  // Буферы VAD и записи реплики
  const preRollChunksRef = useRef<Float32Array[]>([]);
  const activeTurnChunksRef = useRef<Float32Array[]>([]);
  const ambientFloorDbRef = useRef<number>(-50);
  const consecutiveSpeechFramesRef = useRef<number>(0);
  const consecutiveBargeFramesRef = useRef<number>(0);
  const voicedFramesInTurnRef = useRef<number>(0);
  const silenceStartMsRef = useRef<number | null>(null);
  const recordingStartMsRef = useRef<number>(0);
  const submitTurnCallbackRef = useRef<((blob: Blob) => void) | null>(null);

  useEffect(() => {
    profileRef.current = userProfile;
  }, [userProfile]);

  useEffect(() => {
    bargeInEnabledRef.current = bargeInEnabled;
  }, [bargeInEnabled]);

  useEffect(() => {
    tutorSpeedRef.current = tutorSpeed;
  }, [tutorSpeed]);

  useEffect(() => {
    modelRef.current = selectedModel;
  }, [selectedModel]);

  useEffect(() => {
    if (isOpen && phase === 'idle') {
      if (initialLessonId) {
        setLessonId(initialLessonId);
        lessonIdRef.current = initialLessonId;
      }
      if (flashcardDeck && flashcardDeck.words.length > 0) {
        setStartMode('flashcards');
        setCurrentStage('flashcards');
      } else if (startMode === 'flashcards') {
        setStartMode('teach');
        setCurrentStage('theory');
      }
    }
  }, [isOpen, initialLessonId, flashcardDeck, phase, startMode]);

  const setPhaseSync = useCallback((next: TutorPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    setTimeout(() => {
      setActionToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  // Wake Lock для работы с телефоном без касания экрана
  const acquireWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    try {
      if (wakeLockRef.current) return;
      const sentinel = await (navigator as any).wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
          setWakeLockActive(false);
        }
      });
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {}
      wakeLockRef.current = null;
    }
    setWakeLockActive(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onVis = () => {
      if (
        document.visibilityState === 'visible' &&
        phaseRef.current !== 'idle' &&
        phaseRef.current !== 'paused'
      ) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [isOpen, acquireWakeLock]);

  // Остановка текущего воспроизведения учителя (при Barge-In, паузе или выходе)
  const stopTeacherAudio = useCallback(() => {
    playbackEpochRef.current += 1;
    const cancelPending = activePlaybackCancelRef.current;
    activePlaybackCancelRef.current = null;
    if (cancelPending) {
      try {
        cancelPending();
      } catch {}
    }
    stopSpeech();
    for (const audioEl of [persistentAudioRef.current, secondaryAudioRef.current]) {
      if (audioEl) {
        try {
          audioEl.onended = null;
          audioEl.onerror = null;
          audioEl.pause();
        } catch {}
      }
    }
    for (const ref of [activeObjectUrlRef, preloadedObjectUrlRef]) {
      if (ref.current) {
        if (ref.current.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(ref.current);
          } catch {}
        }
        ref.current = null;
      }
    }
  }, []);

  // Полная очистка микрофона и AudioContext
  const teardownMicrophone = useCallback(() => {
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {}
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {}
      sourceNodeRef.current = null;
    }
    if (muteGainRef.current) {
      try {
        muteGainRef.current.disconnect();
      } catch {}
      muteGainRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {}
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch {}
      mediaStreamRef.current = null;
    }
    preRollChunksRef.current = [];
    activeTurnChunksRef.current = [];
    setVoiceLevel(0);
  }, []);

  const shutdownAll = useCallback(() => {
    stopTeacherAudio();
    teardownMicrophone();
    void releaseWakeLock();
    setPhaseSync('idle');
    setActiveCaption('');
  }, [stopTeacherAudio, teardownMicrophone, releaseWakeLock, setPhaseSync]);

  useEffect(() => {
    if (!isOpen && phaseRef.current !== 'idle') {
      shutdownAll();
    }
  }, [isOpen, shutdownAll]);

  useEffect(() => {
    return () => {
      stopTeacherAudio();
      teardownMicrophone();
      void releaseWakeLock();
    };
  }, [stopTeacherAudio, teardownMicrophone, releaseWakeLock]);

  // Предзагрузка обоих готовых студийных манифестов (sentences 2669 MP3 + dialogues 2657 MP3, R-24/R-27)
  useEffect(() => {
    if (!isOpen || !isAdmin) return;
    loadSentenceManifest();
    if (dialogueAudioMapRef.current) return;
    fetch('/audio/dialogues/manifest.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((raw) => {
        if (!raw || typeof raw !== 'object') return;
        const map: Record<string, string> = {};
        for (const entry of Object.values(raw) as Array<{
          speakerGender?: string;
          fileName?: string;
          hebrew?: string;
        }>) {
          if (entry?.speakerGender !== 'male' || !entry?.fileName || !entry?.hebrew) continue;
          const k = normalizeSentenceKey(entry.hebrew);
          if (k && !map[k]) {
            map[k] = entry.fileName.startsWith('/')
              ? entry.fileName
              : `/audio/dialogues/${entry.fileName}`;
          }
        }
        dialogueAudioMapRef.current = map;
      })
      .catch(() => {});
  }, [isOpen, isAdmin]);

  // Получение / автообновление короткоживущего токена моста
  const ensureBridgeCredentials = useCallback(async (): Promise<BridgeCredentials> => {
    const cur = credsRef.current;
    if (cur && cur.expiresAt - Date.now() > 5 * 60 * 1000) {
      return cur;
    }
    const res = await fetch('/api/admin/tutor/token', {
      method: 'POST',
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.token || !data.bridgeUrl) {
      throw new Error(data.error || 'Не удалось получить токен голосового учителя');
    }
    const fresh: BridgeCredentials = {
      bridgeUrl: data.bridgeUrl,
      token: data.token,
      expiresAt: data.expiresAt,
    };
    credsRef.current = fresh;
    return fresh;
  }, []);

  // Оптимальная маршрутизация бесплатного нейро-синтеза без суточных лимитов:
  //   - если сегмент #1 уже предсинтезирован сервером в потоке ответа (seg.audioBase64) -> мгновенный старт за 0 мс;
  //   - русский язык (lang === 'ru') -> родной русский движок RUAccent + Silero v4 на Hetzner (/ulpana-tutor/tts, ~0.2с, точные ударения слОва/словА);
  //   - иврит (lang === 'he') -> родной израильский мужской голос AvriNeural через тёплый WebSocket (/api/admin/tutor/tts, ~0.3с).
  const fetchSegmentAudioObjectUrl = useCallback(
    async (seg: SpeechSegment): Promise<string | null> => {
      if (seg.lang === 'he') {
        const cleanHe = stripNikkud(seg.text).replace(/[.,!?:;«»"״׳()[\]{}—\-]/g, ' ').replace(/\s+/g, ' ').trim();
        const studioUrl =
          cleanHe && !cleanHe.includes(' ')
            ? getStudioAudioForWord(seg.text)
            : getCuratedSentenceAudio(seg.text, 'male');
        if (studioUrl) {
          return studioUrl;
        }
      }

      if (seg.audioBase64) {
        try {
          const binary = atob(seg.audioBase64);
          const bytes = new Uint8Array(binary.length);
          for (let k = 0; k < binary.length; k++) {
            bytes[k] = binary.charCodeAt(k);
          }
          const blob = new Blob([bytes], { type: seg.audioMime || 'audio/wav' });
          return URL.createObjectURL(blob);
        } catch {
          return null;
        }
      }

      const fetchFromHetzner = async (): Promise<string | null> => {
        try {
          const creds = await ensureBridgeCredentials();
          const hRes = await fetch(`${creds.bridgeUrl}/tts`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${creds.token}`,
            },
            body: JSON.stringify({ lang: seg.lang === 'he' ? 'he' : 'ru', text: seg.text }),
          });
          if (!hRes.ok) return null;
          const hData = await hRes.json();
          if (!hData.ok || !hData.audioBase64) return null;
          const binary = atob(hData.audioBase64);
          const bytes = new Uint8Array(binary.length);
          for (let k = 0; k < binary.length; k++) bytes[k] = binary.charCodeAt(k);
          return URL.createObjectURL(new Blob([bytes], { type: hData.audioMime || 'audio/wav' }));
        } catch {
          return null;
        }
      };

      const fetchFromVercelEdge = async (): Promise<string | null> => {
        try {
          const res = await fetch('/api/admin/tutor/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: seg.text,
              lang: seg.lang,
            }),
          });
          if (!res.ok) return null;
          const audioBlob = await res.blob();
          if (!audioBlob || audioBlob.size <= 200) return null;
          return URL.createObjectURL(audioBlob);
        } catch {
          return null;
        }
      };

      if (seg.lang === 'ru') {
        return (await fetchFromHetzner()) ?? (await fetchFromVercelEdge());
      }
      return (await fetchFromVercelEdge()) ?? (await fetchFromHetzner());
    },
    [ensureBridgeCredentials]
  );

  // Воспроизведение одного MP3/WAV URL через выбранный разблокированный слот (<audio> A или B) для нулевой паузы между RU и HE
  const playUrlOnPersistentAudio = useCallback(
    (
      srcUrl: string,
      rate: number,
      epoch: number,
      revokeAfter: boolean,
      slotIdx: number = 0
    ): Promise<boolean> => {
      return new Promise((resolve) => {
        if (playbackEpochRef.current !== epoch) {
          if (revokeAfter && srcUrl.startsWith('blob:')) {
            try {
              URL.revokeObjectURL(srcUrl);
            } catch {}
          }
          resolve(false);
          return;
        }
        const pool = [persistentAudioRef.current, secondaryAudioRef.current];
        const audioEl = pool[slotIdx % 2] || persistentAudioRef.current;
        if (!audioEl) {
          if (revokeAfter && srcUrl.startsWith('blob:')) {
            try {
              URL.revokeObjectURL(srcUrl);
            } catch {}
          }
          resolve(false);
          return;
        }

        if (activeObjectUrlRef.current && activeObjectUrlRef.current !== srcUrl) {
          if (activeObjectUrlRef.current.startsWith('blob:')) {
            try {
              URL.revokeObjectURL(activeObjectUrlRef.current);
            } catch {}
          }
          activeObjectUrlRef.current = null;
        }
        if (preloadedObjectUrlRef.current === srcUrl) {
          preloadedObjectUrlRef.current = null;
        }
        if (revokeAfter) {
          activeObjectUrlRef.current = srcUrl;
        }

        let settled = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          clearTimeout(safetyTimer);
          if (activePlaybackCancelRef.current === cancelNow) {
            activePlaybackCancelRef.current = null;
          }
          audioEl.onended = null;
          audioEl.onerror = null;
          try {
            if (!ok) audioEl.pause();
          } catch {}
          if (revokeAfter && activeObjectUrlRef.current === srcUrl) {
            if (srcUrl.startsWith('blob:')) {
              try {
                URL.revokeObjectURL(srcUrl);
              } catch {}
            }
            activeObjectUrlRef.current = null;
          }
          resolve(ok);
        };
        const cancelNow = () => finish(false);
        activePlaybackCancelRef.current = cancelNow;

        const safetyTimer = setTimeout(() => finish(true), 28000);

        audioEl.onended = () => finish(true);
        audioEl.onerror = () => finish(false);
        if (audioEl.src !== srcUrl) {
          audioEl.src = srcUrl;
        }
        (audioEl as any).preservesPitch = true;
        (audioEl as any).webkitPreservesPitch = true;
        // R-17: строго соблюдаем скорость речи
        audioEl.playbackRate = Math.max(0.55, Math.min(1.4, rate));

        const p = audioEl.play();
        if (p !== undefined) {
          p.catch(() => finish(false));
        }
      });
    },
    []
  );

  // Воспроизведение всех двуязычных сегментов ответа учителя с параллельным префетчем
  const playTeacherSegments = useCallback(
    async (segments: SpeechSegment[], shouldEndAfter: boolean) => {
      const epoch = ++playbackEpochRef.current;
      if (!segments || segments.length === 0) {
        if (shouldEndAfter) {
          shutdownAll();
        } else if (phaseRef.current !== 'paused' && phaseRef.current !== 'idle') {
          setPhaseSync('listening');
        }
        return;
      }

      setPhaseSync('speaking');
      consecutiveBargeFramesRef.current = 0;

      // Объединяем ТОЛЬКО соседние сегменты ОДНОГО языка (ru+ru или he+he), НИКОГДА не смешивая русский и иврит в одной строке TTS!
      // При этом контрастные одиночные ивритские формы (например רוֹצֶה. / רוֹצָה.) сохраняют паузу между собой через `. `.
      // Если внутри ru-сегмента встретились ивритские слова — НЕ вырезаем их и НЕ читаем по-русски,
      // а автоматически разрезаем на чередующиеся сегменты ru -> he -> ru, чтобы каждое слово иврита произнёс израильский диктор!
      const expandedSegments: SpeechSegment[] = [];
      for (const seg of segments) {
        const raw = (seg.text || '').trim();
        if (!raw) continue;
        if (seg.lang === 'ru' && !seg.audioBase64 && /[\u0590-\u05FF]/.test(raw)) {
          const parts = raw.split(/([\u0590-\u05FF\u0591-\u05C7]+(?:\s+[\u0590-\u05FF\u0591-\u05C7]+)*)/g);
          for (const part of parts) {
            const pTrim = part.replace(/^[\s«»"״׳—–-]+|[\s«»"״׳—–-]+$/g, '').trim();
            if (!pTrim) continue;
            if (/[\u0590-\u05FF]/.test(pTrim)) {
              expandedSegments.push({ lang: 'he', text: pTrim });
            } else if (/[а-яА-ЯёЁ0-9]/.test(pTrim)) {
              expandedSegments.push({ lang: 'ru', text: pTrim });
            }
          }
        } else {
          expandedSegments.push({ ...seg, text: raw });
        }
      }

      const resolveDirectStudioUrl = (s: SpeechSegment): string | null => {
        if (s.lang !== 'he') return null;
        const cleanHe = stripNikkud(s.text)
          .replace(/[.,!?:;«»"״׳()[\]{}—\-]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!cleanHe) return null;
        if (!cleanHe.includes(' ')) return getStudioAudioForWord(s.text);
        const sentUrl = getCuratedSentenceAudio(s.text, 'male');
        if (sentUrl) return sentUrl;
        const dKey = normalizeSentenceKey(s.text);
        return dialogueAudioMapRef.current?.[dKey] || null;
      };

      const HEBREW_LETTER_TO_RU: Record<string, string> = {
        'א': 'алеф', 'אלף': 'алеф',
        'ב': 'бет', 'בית': 'бет',
        'ג': 'гимель', 'גימל': 'гимель',
        'ד': 'далет', 'דלת': 'далет',
        'ה': 'хей', 'הא': 'хей', 'הי': 'хей',
        'ו': 'вав', 'וו': 'вав', 'ואו': 'вав',
        'ז': 'заин', 'זין': 'заин',
        'ח': 'хет', 'חית': 'хет',
        'ט': 'тет', 'טית': 'тет',
        'י': 'йод', 'יוד': 'йод',
        'כ': 'каф', 'ך': 'каф', 'כף': 'каф',
        'ל': 'ламед', 'למד': 'ламед',
        'מ': 'мем', 'ם': 'мем', 'מם': 'мем',
        'נ': 'нун', 'ן': 'нун', 'נון': 'нун',
        'ס': 'самех', 'סמך': 'самех',
        'ע': 'аин', 'עין': 'аин',
        'פ': 'пей', 'ף': 'пей', 'פא': 'пей', 'פי': 'пей',
        'צ': 'цади', 'ץ': 'цади', 'צדי': 'цади',
        'ק': 'куф', 'קוף': 'куф',
        'ר': 'реш', 'ריש': 'реш',
        'ש': 'шин', 'שין': 'шин',
        'ת': 'тав', 'תו': 'тав', 'תיו': 'тав',
      };
      const LETTER_CUE_RE = /(?:букв(?:а|е|у|ы|ой)|согласн(?:ая|ой|ую)|корнев(?:ая|ой|ую)|ламед[- ])\s*[:—–-]*$/i;

      const normalizedInput: SpeechSegment[] = [];
      for (const seg of expandedSegments) {
        const txt = (seg.text || '').trim();
        if (!txt) continue;
        if (seg.lang === 'he' && !seg.audioBase64 && normalizedInput.length > 0) {
          const prev = normalizedInput[normalizedInput.length - 1];
          const plainTok = stripNikkud(txt).replace(/[.,!?:;«»"״׳()[\]{}—–\-]/g, '').trim();
          const ruLetter = HEBREW_LETTER_TO_RU[plainTok];
          if (ruLetter && prev.lang === 'ru' && !prev.audioBase64 && LETTER_CUE_RE.test(prev.text.trim())) {
            const punct = /[.!?]$/.test(txt) ? txt.slice(-1) : '';
            prev.text = `${prev.text.replace(/[:—–\-\s]+$/, '')} ${ruLetter}${punct}`.trim();
            continue;
          }
        }
        normalizedInput.push({ ...seg, text: txt });
      }

      const groupedSegments: SpeechSegment[] = [];
      for (const seg of normalizedInput) {
        const txt = (seg.text || '').trim();
        if (!txt) continue;
        const segWithTxt: SpeechSegment = { ...seg, text: txt };
        if (seg.audioBase64 || groupedSegments.length === 0 || resolveDirectStudioUrl(segWithTxt)) {
          groupedSegments.push(segWithTxt);
        } else {
          const prev = groupedSegments[groupedSegments.length - 1];
          if (
            !prev.audioBase64 &&
            !resolveDirectStudioUrl(prev) &&
            prev.lang === seg.lang &&
            prev.text.length + txt.length + 1 <= 240
          ) {
            prev.text = `${prev.text} ${txt}`;
          } else {
            groupedSegments.push(segWithTxt);
          }
        }
      }

      // Мгновенный пакетный префетч ВСЕХ сегментов хода одновременно со стартом первого сегмента:
      //   1) встроенные inline-сегменты (seg.audioBase64) и студийные слова Pealim/CURATED_STUDIO_AUDIO готовы за 0 мс;
      //   2) все остальные he-сегменты уходят ОДНИМ пакетным запросом в /api/admin/tutor/tts (один тёплый WebSocket на iad1);
      //   3) все остальные ru-сегменты уходят ОДНИМ пакетным запросом в Hetzner /tts (RUAccent + Silero с подрезкой хвостовой тишины).
      // Плюс двойной <audio> буфер (A/B flip-flop) заранее декодирует сегмент i+1, пока звучит сегмент i -> переход RU <-> HE за ~20 мс!
      const b64ToBlobUrl = (b64: string, mime: string): string | null => {
        try {
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
          return URL.createObjectURL(new Blob([bytes], { type: mime || 'audio/wav' }));
        } catch {
          return null;
        }
      };

      const resolvers: Array<(url: string | null) => void> = [];
      const segPromises: Array<Promise<string | null>> = groupedSegments.map(
        () =>
          new Promise<string | null>((res) => {
            resolvers.push(res);
          })
      );

      const heBatch: Array<{ id: number; text: string; lang: 'he' }> = [];
      const ruBatch: Array<{ id: number; text: string; lang: 'ru' }> = [];

      groupedSegments.forEach((seg, idx) => {
        if (seg.lang === 'he') {
          const studioUrl = resolveDirectStudioUrl(seg);
          if (studioUrl) {
            resolvers[idx](studioUrl);
            return;
          }
        }
        if (seg.audioBase64) {
          resolvers[idx](b64ToBlobUrl(seg.audioBase64, seg.audioMime || 'audio/wav'));
          return;
        }
        if (seg.lang === 'he') {
          heBatch.push({ id: idx, text: seg.text, lang: 'he' });
        } else {
          ruBatch.push({ id: idx, text: seg.text, lang: 'ru' });
        }
      });

      // Прогрессивный конвейер (НИКАКИХ блокирующих пакетов на 7–11 сегментов!):
      // первый сегмент уходит одиночкой (~0.4с до готовности!), дальше короткими парами по 2,
      // чтобы пока звучат первые реплики, остальные уже были в памяти без единой длинной паузы!
      const makeProgressiveChunks = <T,>(items: T[]): T[][] => {
        if (items.length <= 1) return items.length ? [items] : [];
        const chunks: T[][] = [[items[0]]];
        for (let k = 1; k < items.length; k += 2) {
          chunks.push(items.slice(k, k + 2));
        }
        return chunks;
      };

      if (heBatch.length > 0) {
        void (async () => {
          const chunks = makeProgressiveChunks(heBatch);
          for (const chunk of chunks) {
            if (playbackEpochRef.current !== epoch) {
              for (const b of chunk) resolvers[b.id](null);
              continue;
            }
            const unresolved = new Set(chunk.map((b) => b.id));
            try {
              const res = await fetch('/api/admin/tutor/tts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ batch: chunk }),
              });
              if (res.ok) {
                const data = await res.json();
                for (const item of data?.items || []) {
                  const idx = Number(item?.id);
                  if (item?.ok && item.audioBase64 && unresolved.has(idx)) {
                    unresolved.delete(idx);
                    resolvers[idx](b64ToBlobUrl(item.audioBase64, item.audioMime || 'audio/mpeg'));
                  }
                }
              }
            } catch {}
            // БЕЗ дублирующего ретрая в тот же /api/admin/tutor/tts (который удваивал ожидание до 15.8с)!
            for (const idx of unresolved) {
              resolvers[idx](null);
            }
          }
        })();
      }

      if (ruBatch.length > 0) {
        void (async () => {
          const chunks = makeProgressiveChunks(ruBatch);
          for (const chunk of chunks) {
            if (playbackEpochRef.current !== epoch) {
              for (const b of chunk) resolvers[b.id](null);
              continue;
            }
            const unresolved = new Set(chunk.map((b) => b.id));
            try {
              const creds = await ensureBridgeCredentials();
              const hRes = await fetch(`${creds.bridgeUrl}/tts`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${creds.token}`,
                },
                body: JSON.stringify({ batch: chunk }),
              });
              if (hRes.ok) {
                const hData = await hRes.json();
                for (const item of hData?.items || []) {
                  const idx = Number(item?.id);
                  if (item?.ok && item.audioBase64 && unresolved.has(idx)) {
                    unresolved.delete(idx);
                    resolvers[idx](b64ToBlobUrl(item.audioBase64, item.audioMime || 'audio/wav'));
                  }
                }
              }
            } catch {}
            // БЕЗ дублирующего ретрая в тот же /api/admin/tutor/tts (который удваивал ожидание до 15.8с)!
            for (const idx of unresolved) {
              resolvers[idx](null);
            }
          }
        })();
      }

      const revokeUnusedFrom = (startIdx: number) => {
        for (let j = startIdx; j < segPromises.length; j++) {
          segPromises[j].then((u) => {
            if (u && u.startsWith('blob:')) {
              try {
                URL.revokeObjectURL(u);
              } catch {}
            }
          });
        }
      };

      for (let i = 0; i < groupedSegments.length; i++) {
        if (playbackEpochRef.current !== epoch) {
          revokeUnusedFrom(i);
          return;
        }
        const seg = groupedSegments[i];
        setActiveCaption(seg.text);

        const objUrl = await segPromises[i];

        if (playbackEpochRef.current !== epoch) {
          if (objUrl && objUrl.startsWith('blob:')) {
            try {
              URL.revokeObjectURL(objUrl);
            } catch {}
          }
          revokeUnusedFrom(i + 1);
          return;
        }

        // Пока сейчас зазвучит слот (i % 2), как только готов URL сегмента (i + 1) — заранее прогреваем декодер во втором <audio> слоте!
        if (i + 1 < segPromises.length) {
          const nextSlotEl = [persistentAudioRef.current, secondaryAudioRef.current][(i + 1) % 2];
          void segPromises[i + 1].then((nextUrl) => {
            if (playbackEpochRef.current === epoch && nextUrl && nextSlotEl) {
              try {
                preloadedObjectUrlRef.current = nextUrl.startsWith('blob:') ? nextUrl : null;
                nextSlotEl.src = nextUrl;
                nextSlotEl.load();
              } catch {}
            }
          });
        }

        // Мягкая пауза дыхания (180мс) при переходе RU -> HE, и выразительная учебная пауза (350мс)
        // перед отдельной фразой-заданием на перевод ("Скажи про женщину." -> пауза -> "Она хочет чай.")
        if (i > 0) {
          const prevSeg = groupedSegments[i - 1];
          const isTaskPhrasePause =
            prevSeg.lang === 'ru' &&
            seg.lang === 'ru' &&
            /(?:задание|скажи|переведи|повтори|про женщину|про мужчину|про себя|про них|вслух)\s*[.!?:—–-]*$/i.test(
              prevSeg.text.trim()
            ) &&
            seg.text.trim().length <= 80;
          const pauseMs =
            prevSeg.lang === 'ru' && seg.lang === 'he' ? 180 : isTaskPhrasePause ? 350 : 0;
          if (pauseMs > 0) {
            await new Promise<void>((r) => setTimeout(r, pauseMs));
            if (playbackEpochRef.current !== epoch) {
              if (objUrl && objUrl.startsWith('blob:')) {
                try {
                  URL.revokeObjectURL(objUrl);
                } catch {}
              }
              revokeUnusedFrom(i + 1);
              return;
            }
          }
        }

        // В живом диалоге с учителем используем естественную разговорную скорость tutorSpeed (по умолчанию 1.0x)
        const userRate = tutorSpeedRef.current || 1.0;

        let playedOk = false;

        // 1. Нейро-голос или студийная запись Pealim через чередующийся аудио-слот (0 мс на декодирование следующего сегмента!)
        if (objUrl && playbackEpochRef.current === epoch) {
          const isBlobUrl = objUrl.startsWith('blob:');
          playedOk = await playUrlOnPersistentAudio(objUrl, userRate, epoch, isBlobUrl, i % 2);
        }

        // 2. Аварийный фолбэк ТОЛЬКО если все серверные ключи Gemini TTS недоступны (с соблюдением R-17 и R-24)
        if (!playedOk && playbackEpochRef.current === epoch) {
          if (seg.lang === 'he') {
            const clean = stripNikkud(seg.text).trim();
            const studioUrl = !clean.includes(' ')
              ? getStudioAudioForWord(seg.text)
              : getCuratedSentenceAudio(seg.text, 'male');
            if (studioUrl) {
              playedOk = await playUrlOnPersistentAudio(studioUrl, userRate, epoch, false);
            }
          }
          if (!playedOk && playbackEpochRef.current === epoch) {
            if (seg.lang === 'he') {
              await speakHebrew(seg.text, {
                rate: profileRef.current.speechRate || 1.0,
                gender: 'male',
              });
            } else {
              await speakRussian(seg.text, {
                rate: Math.min(1.25, Math.max(0.85, userRate)),
                skipAdminNeural: true,
              });
            }
          }
        }
      }

      if (playbackEpochRef.current !== epoch) return;
      setActiveCaption('');

      if (shouldEndAfter) {
        shutdownAll();
        onClose();
        return;
      }

      if (phaseRef.current === 'speaking') {
        // Короткая пауза гашения хвоста эха динамика (220мс), чтобы не съедать быстрый ответ ученика (R-19)
        echoGuardUntilRef.current = Date.now() + 220;
        preRollChunksRef.current = [];
        activeTurnChunksRef.current = [];
        consecutiveSpeechFramesRef.current = 0;
        consecutiveBargeFramesRef.current = 0;
        silenceStartMsRef.current = null;
        setPhaseSync('listening');
      }
    },
    [
      ensureBridgeCredentials,
      fetchSegmentAudioObjectUrl,
      playUrlOnPersistentAudio,
      setPhaseSync,
      shutdownAll,
      onClose,
    ]
  );

  // Выполнение голосовых команд управления порталом (actions)
  const executeTutorActions = useCallback(
    (actions?: TutorAction[]): boolean => {
      if (!Array.isArray(actions) || actions.length === 0) return false;
      let shouldEnd = false;

      for (const act of actions) {
        if (!act || typeof act !== 'object') continue;

        if (act.type === 'select_lesson' && act.lessonId) {
          const nextId = Math.max(1, Math.min(100, Number(act.lessonId)));
          lessonIdRef.current = nextId;
          setLessonId(nextId);
          onSelectLesson?.(nextId);
          const lInfo = getLessonById(nextId);
          showToast(`Переход к уроку ${nextId}: ${lInfo.titleRussian}`);
        } else if (act.type === 'complete_stage') {
          const targetLesson = Number(act.lessonId || lessonIdRef.current);
          const stage = act.stage || 'chat';
          const updated = markLessonTabCompleted(targetLesson, stage);
          profileRef.current = updated;
          onUpdateProfile?.(updated);
          showToast(`Этап «${stage}» урока ${targetLesson} засчитан!`);
        } else if (act.type === 'add_vocab' && act.hebrew) {
          const added: Word = addWordToPersonalDict({
            hebrew: act.hebrew,
            hebrewPlain: act.hebrewPlain || stripNikkud(act.hebrew),
            transcription: act.transcription || '',
            translation: act.translation || 'новое слово',
            partOfSpeech: act.partOfSpeech || 'other',
            root: act.root || undefined,
            lessonId: lessonIdRef.current,
          });
          const refreshed = loadUserProfile();
          profileRef.current = refreshed;
          onUpdateProfile?.(refreshed);
          showToast(`В личный словарь: ${added.hebrew} — ${added.translation}`);
        } else if (act.type === 'mark_card_srs' && (act.wordId || act.hebrew)) {
          const cleanH = stripNikkud(act.hebrew || '').trim();
          const targetId = (act.wordId || '').trim() || cleanH;
          if (targetId) {
            updateCardSRS(targetId, act.remembered === false ? 1 : 4, cleanH || undefined);
            const refreshed = loadUserProfile();
            profileRef.current = refreshed;
            onUpdateProfile?.(refreshed);
            if (act.hebrew) {
              showToast(
                act.remembered === false
                  ? `Повторим позже: ${act.hebrew}`
                  : `Запомнили карточку: ${act.hebrew}`
              );
            }
          }
        } else if (act.type === 'set_speed' && typeof act.rate === 'number') {
          const nextRate = Math.max(0.75, Math.min(1.3, Number(act.rate)));
          tutorSpeedRef.current = nextRate;
          setTutorSpeed(nextRate);
          showToast(`Скорость учителя: ${nextRate.toFixed(2)}×`);
        } else if (act.type === 'end_session') {
          shouldEnd = true;
        }
      }

      return shouldEnd;
    },
    [onSelectLesson, onUpdateProfile, showToast]
  );

  // Обработка ответа от демона ИИ-Учителя на Hetzner
  const applyTutorResponse = useCallback(
    async (data: TutorTurnResponse) => {
      if (data._meta?.latencyMs) {
        setLastLatencyMs(data._meta.latencyMs);
      }

      // Если агент определил, что на записи был только кашель/шум/тишина — возвращаемся в прослушивание без лишних реплик
      if (data.silentOrNoise) {
        if (phaseRef.current !== 'paused' && phaseRef.current !== 'idle') {
          setPhaseSync('listening');
        }
        return;
      }

      if (data.currentStage) {
        setCurrentStage(data.currentStage);
      }
      if (data.heardTranscript) {
        setHeardTranscript(data.heardTranscript);
      }
      if (data.displayHebrew !== undefined) {
        setDisplayHebrew(data.displayHebrew || '');
      }
      if (data.displayTranscription !== undefined) {
        setDisplayTranscription(data.displayTranscription || '');
      }
      if (data.displayTranslation !== undefined) {
        setDisplayTranslation(data.displayTranslation || '');
      }
      setPronunciationNote(data.pronunciationNote || null);

      const shouldEnd = executeTutorActions(data.actions);

      // Единый двуязычный студийный MP3 (Azure Speech F0 multi-voice SSML: DmitryNeural + AvriNeural в 1 потоке!)
      if (data.combinedAudioBase64) {
        const epoch = ++playbackEpochRef.current;
        setPhaseSync('speaking');
        consecutiveBargeFramesRef.current = 0;
        const summaryCaption = (data.speechSegments || [])
          .map((s) => s.text)
          .filter(Boolean)
          .join(' ');
        setActiveCaption(summaryCaption);
        let blobUrl: string | null = null;
        try {
          const bin = atob(data.combinedAudioBase64);
          const bytes = new Uint8Array(bin.length);
          for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
          blobUrl = URL.createObjectURL(
            new Blob([bytes], { type: data.combinedAudioMime || 'audio/mpeg' })
          );
        } catch {}
        if (blobUrl && playbackEpochRef.current === epoch) {
          const userRate = tutorSpeedRef.current || 1.0;
          await playUrlOnPersistentAudio(blobUrl, userRate, epoch, true, 0);
          if (playbackEpochRef.current !== epoch) return;
          setActiveCaption('');
          if (shouldEnd) {
            shutdownAll();
            onClose();
            return;
          }
          if (phaseRef.current === 'speaking') {
            echoGuardUntilRef.current = Date.now() + 220;
            preRollChunksRef.current = [];
            activeTurnChunksRef.current = [];
            consecutiveSpeechFramesRef.current = 0;
            consecutiveBargeFramesRef.current = 0;
            silenceStartMsRef.current = null;
            setPhaseSync('listening');
          }
          return;
        }
      }

      await playTeacherSegments(data.speechSegments || [], shouldEnd);
    },
    [executeTutorActions, playTeacherSegments, playUrlOnPersistentAudio, setPhaseSync, shutdownAll, onClose]
  );

  // Отправка записанной голосовой реплики (.wav) на Hetzner
  const submitAudioTurn = useCallback(
    async (wavBlob: Blob) => {
      if (phaseRef.current === 'idle' || phaseRef.current === 'paused') return;
      setPhaseSync('thinking');
      setErrorMessage(null);
      // Параллельно прогреваем WebSocket голосового синтезатора на узле США, пока агент Helium думает на Hetzner
      void fetch('/api/admin/tutor/tts', { method: 'GET', cache: 'no-store' }).catch(() => {});

      try {
        const creds = await ensureBridgeCredentials();
        const form = new FormData();
        form.append('audio', wavBlob, 'turn.wav');
        form.append(
          'meta',
          JSON.stringify({
            lessonId: lessonIdRef.current,
            model: modelRef.current,
            speechRate: tutorSpeedRef.current || 1.0,
            skipTts: true,
            firstSegmentTts: true,
          })
        );

        const res = await fetch(`${creds.bridgeUrl}/turn`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${creds.token}`,
          },
          body: form,
        });
        const data = (await res.json()) as TutorTurnResponse;
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || `Ошибка сервера учителя (${res.status})`);
        }
        await applyTutorResponse(data);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Ошибка связи с голосовым учителем');
        setPhaseSync('listening');
      }
    },
    [ensureBridgeCredentials, applyTutorResponse, setPhaseSync]
  );

  useEffect(() => {
    submitTurnCallbackRef.current = (blob: Blob) => {
      void submitAudioTurn(blob);
    };
  }, [submitAudioTurn]);

  // Отправка текстовой реплики (резервный тихий ввод, если вокруг очень шумно)
  const submitTextTurn = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const txt = manualText.trim();
      if (!txt) return;
      setManualText('');
      stopTeacherAudio();
      setHeardTranscript(txt);
      setPhaseSync('thinking');
      setErrorMessage(null);
      void fetch('/api/admin/tutor/tts', { method: 'GET', cache: 'no-store' }).catch(() => {});

      try {
        const creds = await ensureBridgeCredentials();
        const res = await fetch(`${creds.bridgeUrl}/turn`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${creds.token}`,
          },
          body: JSON.stringify({
            lessonId: lessonIdRef.current,
            model: modelRef.current,
            textOverride: txt,
            skipTts: true,
            firstSegmentTts: true,
          }),
        });
        const data = (await res.json()) as TutorTurnResponse;
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || `Ошибка сервера (${res.status})`);
        }
        await applyTutorResponse(data);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Ошибка отправки реплики');
        setPhaseSync('listening');
      }
    },
    [manualText, stopTeacherAudio, setPhaseSync, ensureBridgeCredentials, applyTutorResponse]
  );

  // Принудительная финализация текущей записи (если ученик нажал на орб, не дожидаясь 1.2с паузы)
  const finalizeCurrentRecordingNow = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx || activeTurnChunksRef.current.length === 0) return;

    const chunks = activeTurnChunksRef.current;
    const voicedFrames = voicedFramesInTurnRef.current;
    activeTurnChunksRef.current = [];
    voicedFramesInTurnRef.current = 0;
    silenceStartMsRef.current = null;
    consecutiveSpeechFramesRef.current = 0;

    const encoded = encodePcmChunksToWav(chunks, ctx.sampleRate, 16000);
    // Audio Energy Gate: отсекаем только совсем короткие щелчки и тишину (< 320мс или тише -42 dBFS)
    if (encoded.durationMs < 320 || encoded.peakDb < -42 || voicedFrames < 3) {
      setPhaseSync('listening');
      return;
    }
    submitTurnCallbackRef.current?.(encoded.blob);
  }, [setPhaseSync]);

  // Запуск постоянного микрофона с Web Audio VAD + Pre-Roll + Barge-In
  const initContinuousMicrophone = useCallback(async () => {
    if (mediaStreamRef.current && audioCtxRef.current) {
      if (audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
      return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    mediaStreamRef.current = stream;

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new AudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    audioCtxRef.current = ctx;

    const source = ctx.createMediaStreamSource(stream);
    sourceNodeRef.current = source;

    // 2048 сэмплов @ 48kHz ≈ 42.6 мс на фрейм
    const processor = ctx.createScriptProcessor(2048, 1, 1);
    processorRef.current = processor;

    const muteGain = ctx.createGain();
    muteGain.gain.value = 0;
    muteGainRef.current = muteGain;

    source.connect(processor);
    processor.connect(muteGain);
    muteGain.connect(ctx.destination);

    const maxPreRollFrames = Math.max(16, Math.round((0.90 * ctx.sampleRate) / 2048)); // ~900 мс pre-roll — не режем начало фразы!

    processor.onaudioprocess = (ev: AudioProcessingEvent) => {
      const curPhase = phaseRef.current;
      if (curPhase === 'idle' || curPhase === 'paused' || curPhase === 'connecting' || curPhase === 'thinking') {
        return;
      }

      const input = ev.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);

      const { rmsDb } = computeFrameRmsDb(copy);
      // Визуальный уровень микрофона 0..1
      const normLevel = Math.max(0, Math.min(1, (rmsDb + 55) / 42));
      setVoiceLevel(normLevel);

      // 1. Режим Barge-In во время речи учителя: если ученик громко заговорил поверх (> -21 dBFS ~400мс)
      if (curPhase === 'speaking') {
        preRollChunksRef.current.push(copy);
        if (preRollChunksRef.current.length > maxPreRollFrames) {
          preRollChunksRef.current.shift();
        }

        // Безопасный адаптивный порог перебивания: игнорирует эхо из динамика, но слышит нормальный голос (~255мс)
        const bargeThresholdDb = Math.max(-27, Math.min(-21, ambientFloorDbRef.current + 16));
        if (bargeInEnabledRef.current && rmsDb > bargeThresholdDb) {
          consecutiveBargeFramesRef.current += 1;
          if (consecutiveBargeFramesRef.current >= 6) {
            // ~255мс уверенной речи ученика мгновенно прерывают объяснение учителя!
            consecutiveBargeFramesRef.current = 0;
            stopTeacherAudio();
            activeTurnChunksRef.current = [...preRollChunksRef.current];
            preRollChunksRef.current = [];
            voicedFramesInTurnRef.current = 5;
            recordingStartMsRef.current = Date.now();
            silenceStartMsRef.current = null;
            setPhaseSync('recording');
          }
        } else {
          consecutiveBargeFramesRef.current = Math.max(0, consecutiveBargeFramesRef.current - 1);
        }
        return;
      }

      // 2. Режим ожидания речи ученика ('listening')
      if (curPhase === 'listening') {
        if (Date.now() < echoGuardUntilRef.current) {
          preRollChunksRef.current = [];
          consecutiveSpeechFramesRef.current = 0;
          return;
        }
        preRollChunksRef.current.push(copy);
        if (preRollChunksRef.current.length > maxPreRollFrames) {
          preRollChunksRef.current.shift();
        }

        // Мягкий порог начала речи: ловит даже тихие первые слоги ("а-ни ро-цэ...") на расстоянии вытянутой руки
        const speechStartThreshold = Math.max(-44, Math.min(-34, ambientFloorDbRef.current + 8));
        if (rmsDb >= speechStartThreshold) {
          consecutiveSpeechFramesRef.current += 1;
          if (consecutiveSpeechFramesRef.current >= 2) {
            // Началась речь ученика! Подклеиваем 900 мс pre-roll, чтобы гарантированно захватить всю фразу с первого звука
            activeTurnChunksRef.current = [...preRollChunksRef.current];
            preRollChunksRef.current = [];
            voicedFramesInTurnRef.current = consecutiveSpeechFramesRef.current;
            consecutiveSpeechFramesRef.current = 0;
            recordingStartMsRef.current = Date.now();
            silenceStartMsRef.current = null;
            setPhaseSync('recording');
          }
        } else {
          consecutiveSpeechFramesRef.current = 0;
          // Плавная адаптация шумового порога комнаты (зажата в [-60..-45], чтобы шум не глушил микрофон!)
          const nextFloor = ambientFloorDbRef.current * 0.96 + Math.max(-60, rmsDb) * 0.04;
          ambientFloorDbRef.current = Math.max(-60, Math.min(-45, nextFloor));
        }
        return;
      }

      // 3. Активная запись реплики ученика ('recording')
      if (curPhase === 'recording') {
        activeTurnChunksRef.current.push(copy);
        const now = Date.now();
        const speechKeepThreshold = Math.max(-47, Math.min(-37, ambientFloorDbRef.current + 5));

        if (rmsDb >= speechKeepThreshold) {
          voicedFramesInTurnRef.current += 1;
          silenceStartMsRef.current = null;
        } else {
          if (silenceStartMsRef.current === null) {
            silenceStartMsRef.current = now;
          } else if (now - silenceStartMsRef.current >= 1350) {
            // 1.35 секунды паузы — не обрываем ученика посреди фразы на иврите, пока он вспоминает слово!
            finalizeCurrentRecordingNow();
            return;
          }
        }

        // Защитный потолок длины одной реплики (22 секунды)
        if (now - recordingStartMsRef.current >= 22000) {
          finalizeCurrentRecordingNow();
        }
      }
    };
  }, [finalizeCurrentRecordingNow, setPhaseSync, stopTeacherAudio]);

  // Единый клик старта Hands-Free урока (разблокирует звук, WakeLock, микрофон и вызывает учителя)
  const startHandsFreeSession = useCallback(
    async (overrideLessonId?: number, overrideMode?: TutorStartMode) => {
      const targetLesson = overrideLessonId ?? lessonIdRef.current;
      const effectiveMode = overrideMode ?? startMode;
      lessonIdRef.current = targetLesson;
      setLessonId(targetLesson);
      if (overrideMode) {
        setStartMode(overrideMode);
      }
      setErrorMessage(null);

      // 1. Строго синхронная разблокировка ОБОИХ слотов звука (A/B flip-flop) в стеке клика (iOS Safari / Android Chrome invariant)
      try {
        if (!persistentAudioRef.current) {
          persistentAudioRef.current = new Audio();
        }
        if (!secondaryAudioRef.current) {
          secondaryAudioRef.current = new Audio();
        }
        persistentAudioRef.current.src = SILENT_UNLOCK_WAV;
        persistentAudioRef.current.play().catch(() => {});
        secondaryAudioRef.current.src = SILENT_UNLOCK_WAV;
        secondaryAudioRef.current.play().catch(() => {});
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const u = new SpeechSynthesisUtterance('');
          u.volume = 0;
          window.speechSynthesis.speak(u);
        }
      } catch {}

      stopTeacherAudio();
      setPhaseSync('connecting');
      void fetch('/api/admin/tutor/tts', { method: 'GET', cache: 'no-store' }).catch(() => {});

      try {
        await Promise.all([acquireWakeLock(), initContinuousMicrophone()]);
        const creds = await ensureBridgeCredentials();

        const prof = profileRef.current;
        const lessonProg = prof.lessonProgress?.[targetLesson]?.completedTabs || [];
        const recentVocab = (prof.personalVocabulary || [])
          .slice(0, 12)
          .map((w) => w.hebrew);

        const res = await fetch(`${creds.bridgeUrl}/session/start`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${creds.token}`,
          },
          body: JSON.stringify({
            lessonId: targetLesson,
            model: modelRef.current,
            reset: true,
            mode: effectiveMode,
            customDeck:
              effectiveMode === 'flashcards' && flashcardDeck && flashcardDeck.words.length > 0
                ? {
                    title: flashcardDeck.title,
                    words: flashcardDeck.words.slice(0, 45),
                  }
                : undefined,
            skipTts: true,
            firstSegmentTts: true,
            profileSummary: {
              name: prof.name || 'Сергей',
              completedLessonsCount: (prof.completedLessons || []).length,
              completedTabsForLesson: lessonProg,
              recentVocab,
            },
          }),
        });

        const data = (await res.json()) as TutorTurnResponse;
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || `Не удалось запустить урок (${res.status})`);
        }
        await applyTutorResponse(data);
      } catch (err: any) {
        setErrorMessage(
          err?.name === 'NotAllowedError'
            ? 'Разрешите доступ к микрофону в браузере для голосового общения с учителем.'
            : err?.message || 'Не удалось подключиться к ИИ-Учителю на Hetzner.'
        );
        setPhaseSync('error');
      }
    },
    [
      acquireWakeLock,
      initContinuousMicrophone,
      ensureBridgeCredentials,
      stopTeacherAudio,
      startMode,
      flashcardDeck,
      applyTutorResponse,
      setPhaseSync,
    ]
  );

  const togglePause = useCallback(() => {
    if (phase === 'paused') {
      setPhaseSync('listening');
      void acquireWakeLock();
    } else {
      stopTeacherAudio();
      activeTurnChunksRef.current = [];
      setPhaseSync('paused');
    }
  }, [phase, setPhaseSync, acquireWakeLock, stopTeacherAudio]);

  if (!isOpen || !isAdmin) return null;

  const currentLesson = getLessonById(lessonId);
  const renderedHebrew = userProfile.showNikkud
    ? displayHebrew
    : stripNikkud(displayHebrew);
  const hebrewTokens = tokenizeText(renderedHebrew);

  const statusLabel =
    phase === 'idle'
      ? 'Готов начать голосовое занятие без рук'
      : phase === 'connecting'
      ? 'Подключаю ИИ-Учителя Аври (Hetzner)...'
      : phase === 'speaking'
      ? 'Говорит Аври — перебейте голосом или нажмите на шар'
      : phase === 'listening'
      ? 'Слушаю вас — просто говорите вслух...'
      : phase === 'recording'
      ? 'Слышу вас... (пауза 1.35с отправит ответ)'
      : phase === 'thinking'
      ? 'Аври обдумывает ваш ответ...'
      : phase === 'paused'
      ? 'На паузе — микрофон временно приглушён'
      : 'Ошибка подключения';

  const orbScaleClass =
    phase === 'recording'
      ? 'scale-110 ring-8 ring-emerald-500/30 bg-gradient-to-tr from-emerald-600 to-teal-400'
      : phase === 'speaking'
      ? 'scale-105 ring-8 ring-blue-500/30 bg-gradient-to-tr from-blue-600 to-indigo-500 animate-pulse'
      : phase === 'listening'
      ? 'scale-100 ring-4 ring-emerald-500/20 bg-gradient-to-tr from-zinc-800 to-zinc-700 hover:from-zinc-700 hover:to-zinc-600'
      : phase === 'thinking' || phase === 'connecting'
      ? 'scale-95 ring-4 ring-amber-500/30 bg-gradient-to-tr from-amber-600 to-orange-500 animate-pulse'
      : 'scale-100 bg-gradient-to-tr from-blue-600 to-indigo-600 hover:scale-105';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Личный голосовой ИИ-Учитель иврита"
      className="fixed inset-0 z-50 flex flex-col bg-zinc-950 text-zinc-50 overflow-y-auto"
    >
      {/* Верхняя панель управления */}
      <div className="shrink-0 border-b border-zinc-800/80 bg-zinc-900/70 backdrop-blur-md px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-blue-600 flex items-center justify-center text-white shadow-md shrink-0">
            <Radio className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm sm:text-base tracking-tight text-white truncate">
                ИИ-Учитель Аври · Hands-Free
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                Hetzner Agent
              </span>
              {wakeLockActive && (
                <span
                  className="hidden sm:inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30"
                  title="Экран не погаснет во время голосового урока"
                >
                  Экран активен
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-400 truncate">
              {startMode === 'flashcards' && flashcardDeck
                ? `Колода: ${flashcardDeck.title} (${flashcardDeck.words.length} карт.)`
                : `Урок ${lessonId}: ${currentLesson.titleRussian} (${currentLesson.titleHebrew})`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Выбор урока */}
          <select
            aria-label="Выбор урока для голосового занятия"
            value={lessonId}
            onChange={(e) => {
              const next = Number(e.target.value);
              setLessonId(next);
              lessonIdRef.current = next;
              onSelectLesson?.(next);
              if (phase !== 'idle') {
                void startHandsFreeSession(next);
              }
            }}
            className="h-9 max-w-[160px] sm:max-w-[230px] rounded-xl bg-zinc-900 border border-zinc-700 px-2.5 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-blue-500"
          >
            {LESSONS_CATALOG.map((l) => (
              <option key={l.id} value={l.id}>
                Урок {l.id}: {l.titleRussian}
              </option>
            ))}
          </select>

          {/* Выбор модели агента на Hetzner */}
          <select
            aria-label="Модель агента Antigravity на Hetzner"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value as TutorModelId)}
            className="hidden md:block h-9 rounded-xl bg-zinc-900 border border-zinc-700 px-2.5 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-blue-500"
            title="Модель агента Antigravity CLI на Hetzner"
          >
            <option value="gemini-helium-low">Helium Low (Быстрый)</option>
            <option value="gemini-4-carbon-low">Carbon Low (Глубокий)</option>
            <option value="claude-sonnet-5-5-low">Claude Sonnet (Ролевой)</option>
          </select>

          <button
            type="button"
            onClick={() => {
              shutdownAll();
              onClose();
            }}
            className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
            title="Завершить и закрыть"
            aria-label="Закрыть голосового учителя"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Уведомление о выполненных голосовых действиях */}
      {actionToast && (
        <div className="mx-auto mt-3 px-4 py-2 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{actionToast}</span>
        </div>
      )}

      {/* Центральная OLED-сцена Hands-Free */}
      <div className="flex-1 max-w-3xl w-full mx-auto px-4 py-5 flex flex-col items-center justify-between gap-5">
        {/* Переключатели этапов урока (Теория -> Словарь -> Фразы -> Диалог -> Звонок) + Колода карточек */}
        <div className="w-full space-y-2">
          <div className="w-full flex flex-wrap items-center justify-center gap-1.5 text-xs">
            {flashcardDeck && flashcardDeck.words.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setStartMode('flashcards');
                  setCurrentStage('flashcards');
                  if (phase !== 'idle') void startHandsFreeSession(lessonId, 'flashcards');
                }}
                className={`px-3 py-1.5 rounded-full font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                  startMode === 'flashcards' || currentStage === 'flashcards'
                    ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Карточки ({flashcardDeck.words.length})</span>
              </button>
            )}

            {(
              [
                { id: 'teach', stage: 'all', label: 'Полный урок (1→5)' },
                { id: 'theory', stage: 'theory', label: '1. Теория' },
                { id: 'vocab', stage: 'vocab', label: '2. Учить слова' },
                { id: 'exercises', stage: 'exercises', label: '3. Фразы' },
                { id: 'roleplay', stage: 'chat', label: '4. Диалог' },
                { id: 'phone', stage: 'phone', label: '5. Звонок' },
              ] as const
            ).map((item) => {
              const isSelected =
                phase === 'idle'
                  ? startMode === item.id
                  : item.stage === 'all'
                  ? startMode === 'teach'
                  : currentStage === item.stage;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setStartMode(item.id);
                    if (item.stage !== 'all') setCurrentStage(item.stage);
                    if (phase !== 'idle') {
                      void startHandsFreeSession(lessonId, item.id);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full font-semibold border transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600/25 border-blue-400 text-blue-200'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Настройки перебивания и темпа */}
          <div className="w-full flex flex-wrap items-center justify-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setBargeInEnabled((v) => !v)}
              className={`px-3 py-1 rounded-full font-semibold border transition cursor-pointer ${
                bargeInEnabled
                  ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-500'
              }`}
              title="Позволяет прервать речь учителя своим голосом без нажатия кнопок"
            >
              {bargeInEnabled ? 'Перебивание: ВКЛ' : 'Перебивание: ВЫКЛ'}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = tutorSpeed === 1.0 ? 1.12 : tutorSpeed > 1.0 ? 0.88 : 1.0;
                setTutorSpeed(next);
                tutorSpeedRef.current = next;
              }}
              className="px-3 py-1 rounded-full font-semibold border bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-blue-500 transition cursor-pointer"
              title="Переключить темп речи учителя (0.88× / 1.0× / 1.12×)"
            >
              Темп: {tutorSpeed}×
            </button>
            {lastLatencyMs !== null && (
              <span className="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-500 flex items-center gap-1">
                <Cpu className="w-3 h-3" />
                <span>{(lastLatencyMs / 1000).toFixed(1)}с</span>
              </span>
            )}
          </div>
        </div>

        {/* Крупная карточка текущей ключевой фразы урока (R-04, R-17, R-20: кликабельные слова!) */}
        <div className="w-full rounded-3xl bg-zinc-900/80 border border-zinc-800 p-5 sm:p-7 text-center space-y-3 shadow-xl min-h-[160px] flex flex-col items-center justify-center">
          {renderedHebrew ? (
            <>
              <div
                dir="rtl"
                className={`text-2xl sm:text-4xl font-bold leading-relaxed text-white flex flex-wrap items-center justify-center gap-x-2 gap-y-1 ${
                  userProfile.fontStyle === 'cursive' ? 'font-cursive' : 'font-hebrew'
                }`}
              >
                {hebrewTokens.map((tok) =>
                  tok.isHebrew ? (
                    <button
                      key={tok.id}
                      type="button"
                      onClick={() => {
                        if (phaseRef.current === 'listening' || phaseRef.current === 'speaking') {
                          stopTeacherAudio();
                          setPhaseSync('paused');
                        }
                        setLookupWord(tok.text.trim());
                      }}
                      className="px-1.5 py-0.5 rounded-xl hover:bg-blue-500/20 hover:text-blue-300 transition cursor-pointer underline decoration-zinc-700 underline-offset-8"
                      title="Нажмите для разбора слова в словаре Pealim"
                    >
                      {tok.text}
                    </button>
                  ) : (
                    <span key={tok.id}>{tok.text}</span>
                  )
                )}
              </div>

              {userProfile.showTranscription && displayTranscription && (
                <p className="text-sm sm:text-base font-medium text-amber-300/90">
                  [{displayTranscription}]
                </p>
              )}

              {displayTranslation && (
                <p className="text-sm sm:text-lg text-zinc-300">{displayTranslation}</p>
              )}

              <div className="pt-1 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void speakHebrew(displayHebrew, {
                      rate: userProfile.speechRate || 0.7,
                      gender: 'male',
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-300 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-blue-400" />
                  <span>Повторить иврит</span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-2 max-w-md">
              <p className="text-base sm:text-lg font-semibold text-zinc-200">
                Положите телефон рядом или наденьте наушники
              </p>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                Нажмите кнопку старта один раз. Дальше Аври сам поведёт вас по уроку, будет слушать ваше произношение, разыгрывать диалоги и переключать этапы по вашей голосовой команде.
              </p>
            </div>
          )}

          {pronunciationNote && (
            <div className="mt-2 px-3.5 py-2 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs sm:text-sm">
              💡 {pronunciationNote}
            </div>
          )}
        </div>

        {/* Центральный живой голосовой Орб */}
        <div className="flex flex-col items-center gap-4 my-2">
          {phase === 'idle' || phase === 'error' ? (
            <button
              type="button"
              onClick={() => void startHandsFreeSession()}
              className="px-8 py-5 rounded-full bg-gradient-to-r from-emerald-500 to-blue-600 hover:from-emerald-400 hover:to-blue-500 text-white font-extrabold text-base sm:text-lg shadow-2xl shadow-emerald-500/25 flex items-center gap-3 transition active:scale-95 cursor-pointer"
            >
              <Mic className="w-6 h-6" />
              <span>Начать голосовое занятие</span>
            </button>
          ) : (
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={togglePause}
                className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 text-zinc-200 flex items-center justify-center transition cursor-pointer"
                title={phase === 'paused' ? 'Продолжить урок' : 'Поставить микрофон на паузу'}
              >
                {phase === 'paused' ? (
                  <Play className="w-5 h-5 text-emerald-400" />
                ) : (
                  <Pause className="w-5 h-5 text-amber-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (phase === 'recording') {
                    finalizeCurrentRecordingNow();
                  } else if (phase === 'speaking') {
                    stopTeacherAudio();
                    setPhaseSync('listening');
                  } else if (phase === 'paused') {
                    togglePause();
                  }
                }}
                className={`w-28 h-28 sm:w-32 sm:h-32 rounded-full flex flex-col items-center justify-center text-white shadow-2xl transition-all duration-200 cursor-pointer ${orbScaleClass}`}
                title={
                  phase === 'recording'
                    ? 'Нажмите, чтобы отправить фразу прямо сейчас'
                    : phase === 'speaking'
                    ? 'Нажмите, чтобы прервать речь учителя'
                    : 'Индикатор голосового режима Hands-Free'
                }
              >
                {phase === 'paused' ? (
                  <MicOff className="w-10 h-10 text-zinc-400" />
                ) : phase === 'speaking' ? (
                  <Volume2 className="w-10 h-10" />
                ) : (
                  <Mic className="w-10 h-10" />
                )}
                <span className="mt-1.5 text-[11px] font-bold uppercase tracking-wider opacity-90">
                  {phase === 'recording'
                    ? 'Говорите'
                    : phase === 'listening'
                    ? 'Слушаю'
                    : phase === 'speaking'
                    ? 'Аври'
                    : phase === 'thinking'
                    ? 'Думаю'
                    : phase === 'paused'
                    ? 'Пауза'
                    : '...'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void startHandsFreeSession(lessonId)}
                className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 text-zinc-200 flex items-center justify-center transition cursor-pointer"
                title="Начать текущий урок заново"
              >
                <RotateCcw className="w-5 h-5 text-zinc-300" />
              </button>
            </div>
          )}

          {/* Индикатор уровня голоса (Tailwind width bins без inline style) */}
          {(phase === 'listening' || phase === 'recording' || phase === 'speaking') && (
            <div className="w-52 h-2 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-75 ${
                  phase === 'recording' ? 'bg-emerald-400' : 'bg-blue-400/70'
                } ${
                  voiceLevel > 0.75
                    ? 'w-full'
                    : voiceLevel > 0.55
                    ? 'w-4/5'
                    : voiceLevel > 0.38
                    ? 'w-3/5'
                    : voiceLevel > 0.22
                    ? 'w-2/5'
                    : voiceLevel > 0.1
                    ? 'w-1/5'
                    : 'w-2'
                }`}
              />
            </div>
          )}

          <p className="text-xs sm:text-sm font-semibold text-zinc-300 text-center">
            {statusLabel}
          </p>

          {activeCaption && (
            <p className="text-xs sm:text-sm text-blue-300/90 text-center max-w-xl px-3">
              «{activeCaption}»
            </p>
          )}

          {heardTranscript && (
            <p className="text-xs text-zinc-500 text-center max-w-lg">
              Услышано: <span className="text-zinc-300">«{heardTranscript}»</span>
            </p>
          )}

          {errorMessage && (
            <div className="px-4 py-2.5 rounded-2xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs sm:text-sm text-center max-w-md">
              {errorMessage}
            </div>
          )}
        </div>

        {/* Компактная строка тихого текстового ввода (на случай шумного места) */}
        {phase !== 'idle' && (
          <form onSubmit={submitTextTurn} className="w-full max-w-lg flex items-center gap-2">
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Или напишите голосовой команде текстом (если вокруг шумно)..."
              className="flex-1 h-10 rounded-2xl bg-zinc-900 border border-zinc-800 px-4 text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={!manualText.trim() || phase === 'thinking' || phase === 'connecting'}
              className="h-10 px-3.5 rounded-2xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-200 flex items-center justify-center transition cursor-pointer"
              aria-label="Отправить текст учителю"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>

      {/* Модалка словаря Pealim по клику на любое ивритское слово (R-20) */}
      <WordLookupModal
        word={lookupWord || ''}
        context={displayHebrew}
        sentenceTranslation={displayTranslation}
        sentenceTranscription={displayTranscription}
        isOpen={Boolean(lookupWord)}
        onClose={() => setLookupWord(null)}
        userProfile={userProfile}
        lessonId={lessonId}
        onWordAdded={() => {
          const refreshed = loadUserProfile();
          profileRef.current = refreshed;
          onUpdateProfile?.(refreshed);
        }}
      />
    </div>
  );
};
