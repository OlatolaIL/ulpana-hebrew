'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Users,
  Award,
  BookOpen,
  TrendingUp,
  ShieldCheck,
  Search,
  RefreshCw,
  ArrowLeft,
  Crown,
  KeyRound,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronRight,
  ExternalLink,
  Plus,
  Trash2,
  Copy,
  Check,
  Sparkles,
  BookMarked,
  Activity,
  AlertCircle,
  Database,
  Calendar,
  Phone,
  MessageSquare,
  Volume2,
  Pause,
  Lock,
  Globe,
  Sliders,
  Save,
  Send,
  PenTool,
  Link2,
  X,
  Video,
  Gift,
} from 'lucide-react';
import { AdminMarketingHub } from './components/AdminMarketingHub';
import { AdminAudioSentencesTab } from './components/AdminAudioSentencesTab';
import { getLessonById, LESSONS_CATALOG } from '@/data/lessonsData';
import { loadLocalCallLogs } from '@/lib/storage';
import { isVipUser } from '@/lib/vipUsers';
import { SmartConversationPlayer } from '@/components/PhoneCallSimulator/SmartConversationPlayer';
import { speakHebrew, stopSpeech } from '@/lib/speech';
import { getStageNumber, getStageTitle, LESSON_STAGES } from '@/lib/config';
import {
  AccessRequirement,
  getAccessRequirementLabel,
  getDefaultLessonRequirement,
} from '@/lib/accessPolicy';
import { DEFAULT_BUNDLES, PromoAccessBundle } from '@/lib/promoBundles';

interface AdminStats {
  totalUsers: number;
  todayUsers: number;
  weekUsers: number;
  proUsers: number;
  totalCompletedLessons: number;
  activeUsersWeek: number;
  funnel?: {
    activatedUsers: number;
    voiceCallUsers: number;
    promoCapturedUsers: number;
    d7RetentionPct: number;
  };
  topSources?: Array<{
    source: string;
    usersCount: number;
    activeCount: number;
  }>;
}

interface RecentActivityItem {
  id: number;
  userId: string;
  userName: string;
  userUsername?: string;
  userAvatar?: string;
  lessonId: number;
  isCompleted: boolean;
  score: number;
  updatedAt: string;
}

interface AdminCallLog {
  id: string;
  user_id: string;
  user_name: string;
  lesson_id: number;
  caller_name: string;
  caller_role: string;
  duration_seconds: number;
  messages_count: number;
  transcript: Array<{
    role: string;
    hebrew: string;
    translation?: string;
    transcription?: string;
    userAudioUrl?: string;
  }>;
  feedback?: string;
  created_at: string;
}

interface AdminUser {
  id: string;
  telegramId?: number;
  email?: string;
  name: string;
  username?: string;
  avatarUrl?: string;
  gender: string;
  fontStyle: string;
  subscriptionTier: string;
  subscriptionExpiresAt?: number | null;
  createdAt: string;
  lastActiveAt: string;
  completedLessonsCount: number;
  maxLessonId: number;
  avgScore: number;
  vocabWordsCount: number;
}

interface PromoCode {
  id: string;
  code: string;
  daysValid: number;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  codeType?: 'general' | 'post';
  channel?: string;
  postLink?: string | null;
  description?: string | null;
  bundleId?: string | null;
  bundleName?: string | null;
  bundleIcon?: string | null;
  unlockedLessons?: number[];
  unlockedDecks?: string[];
  unlockedCategories?: string[];
  createdAt: string;
}

interface UserDetailData {
  user: AdminUser;
  progress: Array<{
    lessonId: number;
    completedTabs: string[];
    isCompleted: boolean;
    score: number;
    lastVisited: number;
    updatedAt: string;
  }>;
  vocabulary: Array<{
    id: string;
    hebrew: string;
    hebrewPlain: string;
    transcription?: string;
    translation: string;
    partOfSpeech: string;
    root?: string;
    lessonId: number;
    createdAt: string;
    repetitions?: number;
    interval?: number;
  }>;
  flashcardStats?: Record<string, any>;
}

interface AdminEssay {
  id: string;
  user_id: string;
  user_name: string;
  lesson_id: number;
  topic_title: string;
  essay_text: string;
  score: number;
  rating: string;
  evaluation: any;
  created_at: string;
  updated_at: string;
}

const CHANNEL_PRESETS = [
  { code: 'TG', name: 'Telegram (@ulpana_il)', channel: 'tg', type: 'general' as const, days: 30, uses: 5000, desc: 'Для канала Telegram @ulpana_il (30 дней PRO)', bundleId: null },
  { code: 'TG_GENERAL', name: 'Telegram (Общий)', channel: 'tg', type: 'general' as const, days: 14, uses: 2000, desc: 'Ссылка в описании / закреп канала @ulpana_il', bundleId: null },
  { code: 'TG_MAMA', name: 'Telegram (Пост для мам)', channel: 'tg', type: 'post' as const, days: 30, uses: 1000, desc: 'Пост для мам в канале @ulpana_il (пакет 7 колод)', bundleId: 'bundle_moms' },
  { code: 'LATTE_MAMA', name: 'FB Тыквенный латте (Мамы)', channel: 'fb', type: 'post' as const, days: 30, uses: 1000, desc: 'Пост для мам в группе «Тыквенный латте» (пакет 7 колод)', bundleId: 'bundle_moms' },
  { code: 'FB', name: 'Facebook (Общий)', channel: 'fb', type: 'general' as const, days: 30, uses: 5000, desc: 'Кнопка на странице FB / посты (30 дней PRO)', bundleId: null },
  { code: 'INSTA', name: 'Instagram', channel: 'insta', type: 'general' as const, days: 30, uses: 5000, desc: 'Ссылка в шапке профиля / Reels (30 дней PRO)', bundleId: null },
  { code: 'TIKTOK', name: 'TikTok', channel: 'tiktok', type: 'general' as const, days: 30, uses: 5000, desc: 'Ссылка в профиле / видео TikTok (30 дней PRO)', bundleId: null },
  { code: 'YT', name: 'YouTube', channel: 'yt', type: 'general' as const, days: 30, uses: 5000, desc: 'Описание видео и YouTube Shorts (30 дней PRO)', bundleId: null },
  { code: 'LATTE', name: 'Тыквенный латте (Общий)', channel: 'fb', type: 'general' as const, days: 30, uses: 2000, desc: 'Общий код для группы «Тыквенный латте»', bundleId: null },
  { code: 'MOMS', name: 'Мамы Израиля (Общий)', channel: 'other', type: 'general' as const, days: 30, uses: 1000, desc: 'Общий промокод для мам (пакет 7 колод)', bundleId: 'bundle_moms' },
  { code: 'OLE2026', name: 'Оле Хадаш', channel: 'other', type: 'general' as const, days: 30, uses: 2000, desc: 'Сообщества новых репатриантов', bundleId: null },
];

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<'stats' | 'users' | 'calls' | 'essays' | 'promos' | 'access' | 'marketing' | 'audio'>('stats');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDbConnected, setIsDbConnected] = useState(true);

  // Data states
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [recentActivity, setRecentActivity] = useState<RecentActivityItem[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [calls, setCalls] = useState<AdminCallLog[]>([]);
  const [selectedCall, setSelectedCall] = useState<AdminCallLog | null>(null);
  const [callTypeFilter, setCallTypeFilter] = useState<'all' | 'chat' | 'phone'>('all');
  const [essays, setEssays] = useState<AdminEssay[]>([]);
  const [selectedEssay, setSelectedEssay] = useState<AdminEssay | null>(null);
  const [essayFilter, setEssayFilter] = useState<'all' | 'high' | 'mid' | 'low'>('all');
  const [essaySearchQuery, setEssaySearchQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [promos, setPromos] = useState<PromoCode[]>([]);

  // Access Control states
  const [isEarlyAccessFree, setIsEarlyAccessFree] = useState(true);
  const [lessonRules, setLessonRules] = useState<Record<number, AccessRequirement>>({});
  const [accessRulesLoading, setAccessRulesLoading] = useState(false);
  const [accessRulesSaving, setAccessRulesSaving] = useState(false);
  const [accessRulesSuccess, setAccessRulesSuccess] = useState<string | null>(null);
  const [accessRulesError, setAccessRulesError] = useState<string | null>(null);
  const [accessSearchQuery, setAccessSearchQuery] = useState('');
  const [accessLevelFilter, setAccessLevelFilter] = useState<'all' | 'alef' | 'bet'>('all');
  const [accessRulesUpdatedAt, setAccessRulesUpdatedAt] = useState<string | null>(null);

  // User details modal
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userDetail, setUserDetail] = useState<UserDetailData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // New Promo form
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoDays, setNewPromoDays] = useState('30');
  const [newPromoUses, setNewPromoUses] = useState('100');
  const [newPromoType, setNewPromoType] = useState<'general' | 'post'>('general');
  const [newPromoChannel, setNewPromoChannel] = useState<string>('tg');
  const [newPromoPostLink, setNewPromoPostLink] = useState<string>('');
  const [newPromoDesc, setNewPromoDesc] = useState<string>('');
  const [promoFilterChannel, setPromoFilterChannel] = useState<string>('all');
  const [promoFilterType, setPromoFilterType] = useState<string>('all');
  const [promoCreating, setPromoCreating] = useState(false);
  const [promoSuccess, setPromoSuccess] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [isPromoModalOpen, setIsPromoModalOpen] = useState(false);
  const [batchCreating, setBatchCreating] = useState(false);

  // Access Bundles state
  const [bundles, setBundles] = useState<PromoAccessBundle[]>(DEFAULT_BUNDLES);
  const [bundlesLoading, setBundlesLoading] = useState(false);
  const [newPromoBundleId, setNewPromoBundleId] = useState<string>('bundle_moms');
  const [newPromoCustomMode, setNewPromoCustomMode] = useState<boolean>(false);
  const [newPromoUnlockedCategories, setNewPromoUnlockedCategories] = useState<string[]>(['mom']);
  const [newPromoUnlockedLessonsPreset, setNewPromoUnlockedLessonsPreset] = useState<'none' | '1-10' | '1-30' | 'all'>('none');

  // Sub action state
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Call audio player state
  const [playingAdminAudioUrl, setPlayingAdminAudioUrl] = useState<string | null>(null);
  const [activeAdminTranscriptIdx, setActiveAdminTranscriptIdx] = useState<number | null>(null);
  const adminAudioPlayerRef = useRef<HTMLAudioElement | null>(null);

  const handleToggleAdminAudio = (url: string) => {
    stopSpeech();
    if (adminAudioPlayerRef.current) {
      if (!adminAudioPlayerRef.current.paused && playingAdminAudioUrl === url) {
        adminAudioPlayerRef.current.pause();
        setPlayingAdminAudioUrl(null);
        return;
      }
      adminAudioPlayerRef.current.pause();
    }

    try {
      const audio = new Audio(url);
      adminAudioPlayerRef.current = audio;
      setPlayingAdminAudioUrl(url);
      audio.onended = () => setPlayingAdminAudioUrl(null);
      audio.onerror = () => setPlayingAdminAudioUrl(null);
      audio.play().catch(() => setPlayingAdminAudioUrl(null));
    } catch {
      setPlayingAdminAudioUrl(null);
    }
  };

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/stats');
      if (res.status === 401 || res.status === 403) {
        setError('Доступ запрещен. Админ-панель доступна только для пользователя @osa_il.');
        setLoading(false);
        return;
      }
      const data = await res.json();
      setIsDbConnected(data.isDbConnected ?? true);
      setStats(data.stats || null);
      setRecentActivity(data.recentActivity || []);
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки статистики');
    }
  }, []);

  const fetchUsers = useCallback(async (search = '') => {
    try {
      const url = search ? `/api/admin/users?search=${encodeURIComponent(search)}` : '/api/admin/users';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  const fetchCalls = useCallback(async () => {
    try {
      let serverCalls: AdminCallLog[] = [];
      try {
        const res = await fetch('/api/admin/calls');
        if (res.ok) {
          const data = await res.json();
          serverCalls = data.calls || [];
        }
      } catch {}

      const localCalls = loadLocalCallLogs();
      const allCallsMap = new Map<string, AdminCallLog>();
      serverCalls.forEach((c) => allCallsMap.set(c.id, c));
      localCalls.forEach((c) => {
        if (!allCallsMap.has(c.id)) {
          allCallsMap.set(c.id, c as any);
        }
      });
      const combined = Array.from(allCallsMap.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      setCalls(combined);
    } catch (e) {
      console.error(e);
      setCalls(loadLocalCallLogs() as any);
    }
  }, []);

  const fetchPromos = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/promos');
      if (res.ok) {
        const data = await res.json();
        setPromos(data.promos || []);
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  const fetchBundles = useCallback(async () => {
    try {
      setBundlesLoading(true);
      const res = await fetch('/api/admin/bundles');
      if (res.ok) {
        const data = await res.json();
        setBundles(data.bundles || DEFAULT_BUNDLES);
      }
    } catch (e) {
      console.error(e);
      setBundles(DEFAULT_BUNDLES);
    } finally {
      setBundlesLoading(false);
    }
  }, []);

  const fetchAccessRules = useCallback(async () => {
    try {
      setAccessRulesLoading(true);
      setAccessRulesError(null);
      const res = await fetch('/api/admin/access-rules');
      if (res.ok) {
        const data = await res.json();
        setIsEarlyAccessFree(Boolean(data.isEarlyAccessFree));
        if (data.lessonRules) {
          const formatted: Record<number, AccessRequirement> = {};
          for (let i = 1; i <= 100; i++) {
            formatted[i] = data.lessonRules[i] || data.lessonRules[String(i)] || getDefaultLessonRequirement(i);
          }
          setLessonRules(formatted);
        }
        if (data.updatedAt) {
          setAccessRulesUpdatedAt(data.updatedAt);
        }
      }
    } catch (e: any) {
      console.error(e);
      setAccessRulesError(e.message || 'Ошибка загрузки правил доступа');
    } finally {
      setAccessRulesLoading(false);
    }
  }, []);

  const handleSaveAccessRules = async () => {
    try {
      setAccessRulesSaving(true);
      setAccessRulesError(null);
      setAccessRulesSuccess(null);
      const res = await fetch('/api/admin/access-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isEarlyAccessFree,
          lessonRules,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Не удалось сохранить правила');
      }
      setAccessRulesSuccess('Правила доступа успешно сохранены в базе данных!');
      if (data.updatedAt) {
        setAccessRulesUpdatedAt(data.updatedAt);
      }
      setTimeout(() => setAccessRulesSuccess(null), 4000);
    } catch (e: any) {
      setAccessRulesError(e.message || 'Ошибка сохранения правил');
    } finally {
      setAccessRulesSaving(false);
    }
  };

  const applyPresetFunnel = () => {
    setLessonRules((prev) => {
      const updated = { ...prev };
      for (let i = 1; i <= 5; i++) updated[i] = 'always_free';
      for (let i = 6; i <= 10; i++) updated[i] = 'free_auth';
      for (let i = 11; i <= 20; i++) updated[i] = 'telegram_channel';
      for (let i = 21; i <= 100; i++) updated[i] = 'pro_only';
      return updated;
    });
  };

  const applyPresetStandard = () => {
    setLessonRules((prev) => {
      const updated = { ...prev };
      for (let i = 1; i <= 2; i++) updated[i] = 'always_free';
      for (let i = 3; i <= 30; i++) updated[i] = 'free_auth';
      for (let i = 31; i <= 100; i++) updated[i] = 'pro_only';
      return updated;
    });
  };

  const applyBatchRange = (from: number, to: number, requirement: AccessRequirement) => {
    setLessonRules((prev) => {
      const updated = { ...prev };
      for (let i = from; i <= to; i++) {
        updated[i] = requirement;
      }
      return updated;
    });
  };

  const handleLessonRuleChange = (lessonId: number, requirement: AccessRequirement) => {
    setLessonRules((prev) => ({
      ...prev,
      [lessonId]: requirement,
    }));
  };

  const fetchEssays = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/essays');
      if (res.ok) {
        const data = await res.json();
        setEssays(data.essays || []);
      }
    } catch (e) {
      console.error('Failed to fetch essays:', e);
    }
  }, []);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setError(null);
    await Promise.all([fetchStats(), fetchUsers(), fetchCalls(), fetchEssays(), fetchPromos(), fetchAccessRules(), fetchBundles()]);
    setLoading(false);
  }, [fetchStats, fetchUsers, fetchCalls, fetchEssays, fetchPromos, fetchAccessRules, fetchBundles]);

  useEffect(() => {
    loadAllData();

    const syncTabFromHash = () => {
      const hash = window.location.hash.replace('#', '').toLowerCase();
      if (['stats', 'users', 'calls', 'essays', 'promos', 'access', 'marketing', 'audio'].includes(hash)) {
        setActiveTab(hash as any);
      } else if (hash === 'voice' || hash === 'tts') {
        setActiveTab('audio');
      }
    };

    syncTabFromHash();
    window.addEventListener('hashchange', syncTabFromHash);
    return () => window.removeEventListener('hashchange', syncTabFromHash);
  }, [loadAllData]);

  const isChatCall = useCallback((call: AdminCallLog) => {
    const role = (call.caller_role || '').toLowerCase();
    return role.includes('чат') || role.includes('chat') || role.includes('диалог');
  }, []);

  const formatCallDuration = useCallback((seconds?: number, msgCount?: number) => {
    const sec = typeof seconds === 'number' && seconds > 0 ? seconds : 0;
    if (sec > 0) {
      const mins = Math.floor(sec / 60);
      const s = sec % 60;
      return `${mins}:${s.toString().padStart(2, '0')}`;
    }
    const estSec = msgCount && msgCount > 1 ? Math.max(15, (msgCount - 1) * 12) : 15;
    const mins = Math.floor(estSec / 60);
    const s = estSec % 60;
    return `~${mins}:${s.toString().padStart(2, '0')}`;
  }, []);

  // Load user details
  const handleOpenUserDetail = async (userId: string) => {
    setSelectedUserId(userId);
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/admin/users?userId=${encodeURIComponent(userId)}`);
      if (res.ok) {
        const data = await res.json();
        setUserDetail(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingDetail(false);
    }
  };

  // Change user subscription
  const handleSubscriptionAction = async (userId: string, action: 'grant_pro' | 'grant_vip' | 'revoke_pro', days = 30) => {
    setActionLoading(userId);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action, days }),
      });
      if (res.ok) {
        await fetchUsers(searchQuery);
        if (selectedUserId === userId) {
          handleOpenUserDetail(userId);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setActionLoading(null);
    }
  };

  // Delete user permanently
  const handleDeleteUser = async (userId: string, userName: string) => {
    const confirmed = window.confirm(
      `Вы уверены, что хотите навсегда удалить пользователя "${userName}"?\n\nВсе связанные данные (прогресс уроков, личный словарик, записи звонков и сочинения) будут безвозвратно удалены.`
    );
    if (!confirmed) return;

    setActionLoading(userId);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (selectedUserId === userId) {
          setSelectedUserId(null);
          setUserDetail(null);
        }
        await fetchUsers(searchQuery);
        await fetchStats();
      } else {
        alert(data.error || 'Ошибка при удалении пользователя');
      }
    } catch (err) {
      console.error(err);
      alert('Не удалось связаться с сервером при удалении пользователя');
    } finally {
      setActionLoading(null);
    }
  };

  // Select channel preset with custom days & limits
  const handleSelectPreset = (preset: (typeof CHANNEL_PRESETS)[0]) => {
    setNewPromoCode(preset.code);
    setNewPromoDays(String(preset.days));
    setNewPromoUses(String(preset.uses));
    setNewPromoType(preset.type || 'general');
    setNewPromoChannel(preset.channel || 'tg');
    setNewPromoDesc(preset.desc || '');
    if ((preset as any).bundleId) {
      setNewPromoBundleId((preset as any).bundleId);
      setNewPromoCustomMode(false);
    } else {
      setNewPromoBundleId('');
      setNewPromoCustomMode(false);
    }
  };

  // Batch create all missing marketing channels in 1 click
  const handleBatchCreateChannels = async () => {
    setBatchCreating(true);
    setPromoSuccess(null);
    try {
      const existingCodes = new Set(promos.map((p) => p.code.toUpperCase()));
      const toCreate = CHANNEL_PRESETS.filter((p) => !existingCodes.has(p.code));
      if (toCreate.length === 0) {
        alert('Все стандартные канальные промокоды (TG, FB, INSTA, YT, LATTE, MOMS, OLE2026) уже созданы!');
        return;
      }
      for (const item of toCreate) {
        await fetch('/api/admin/promos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: item.code,
            daysValid: item.days,
            maxUses: item.uses,
            codeType: item.type,
            channel: item.channel,
            description: item.desc,
            bundleId: item.bundleId,
          }),
        });
      }
      await fetchPromos();
      setPromoSuccess(`Успешно созданы промокоды для каналов: ${toCreate.map((c) => c.code).join(', ')}!`);
    } catch (e) {
      console.error(e);
      alert('Ошибка при создании промокодов каналов');
    } finally {
      setBatchCreating(false);
    }
  };

  // Create promo code
  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromoCode.trim()) return;
    setPromoCreating(true);
    setPromoSuccess(null);
    try {
      let unlockedLessons: number[] = [];
      if (newPromoCustomMode) {
        if (newPromoUnlockedLessonsPreset === '1-10') unlockedLessons = Array.from({ length: 10 }, (_, i) => i + 1);
        else if (newPromoUnlockedLessonsPreset === '1-30') unlockedLessons = Array.from({ length: 30 }, (_, i) => i + 1);
        else if (newPromoUnlockedLessonsPreset === 'all') unlockedLessons = Array.from({ length: 100 }, (_, i) => i + 1);
      }

      const res = await fetch('/api/admin/promos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: newPromoCode,
          daysValid: parseInt(newPromoDays, 10),
          maxUses: parseInt(newPromoUses, 10),
          codeType: newPromoType,
          channel: newPromoChannel,
          postLink: newPromoType === 'post' ? newPromoPostLink.trim() || null : null,
          description: newPromoDesc.trim() || null,
          bundleId: newPromoCustomMode ? null : newPromoBundleId || null,
          unlockedLessons: newPromoCustomMode ? unlockedLessons : [],
          unlockedCategories: newPromoCustomMode ? newPromoUnlockedCategories : [],
          unlockedDecks: [],
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setPromoSuccess(`Промокод "${data.promo.code}" успешно создан!`);
        setNewPromoCode('');
        setNewPromoPostLink('');
        setNewPromoDesc('');
        setNewPromoType('general');
        setIsPromoModalOpen(false);
        fetchPromos();
        fetchBundles();
      } else {
        alert(data.error || 'Ошибка при создании промокода');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setPromoCreating(false);
    }
  };

  // Toggle promo active
  const handleTogglePromo = async (id: string, currentActive: boolean) => {
    try {
      await fetch('/api/admin/promos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, isActive: !currentActive }),
      });
      fetchPromos();
    } catch (e) {
      console.error(e);
    }
  };

  // Delete promo
  const handleDeletePromo = async (id: string) => {
    if (!confirm('Вы уверены, что хотите удалить этот промокод?')) return;
    try {
      await fetch('/api/admin/promos', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      fetchPromos();
    } catch (e) {
      console.error(e);
    }
  };

  // Copy code to clipboard
  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // Copy referral link to clipboard (?promo=...)
  const handleCopyLink = (code: string) => {
    const origin = typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://ulpana-hebrew.vercel.app';
    const link = `${origin}/?promo=${encodeURIComponent(code)}`;
    navigator.clipboard.writeText(link);
    setCopiedLink(code);
    setTimeout(() => setCopiedLink(null), 2500);
  };

  const filteredPromos = promos.filter((p) => {
    if (promoFilterType !== 'all') {
      const pType = p.codeType || 'general';
      if (pType !== promoFilterType) return false;
    }
    if (promoFilterChannel !== 'all') {
      const pChan = p.channel || 'other';
      if (pChan !== promoFilterChannel) return false;
    }
    return true;
  });

  const renderChannelBadge = (channel?: string) => {
    switch (channel) {
      case 'tg':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-sans font-bold bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
            Telegram
          </span>
        );
      case 'fb':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-sans font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
            Facebook
          </span>
        );
      case 'insta':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-sans font-bold bg-pink-50 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300 border border-pink-200 dark:border-pink-800">
            Instagram
          </span>
        );
      case 'tiktok':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-sans font-bold bg-zinc-800 text-white dark:bg-zinc-700 border border-zinc-900">
            TikTok
          </span>
        );
      case 'yt':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-sans font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            YouTube
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-sans font-bold bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
            Канал
          </span>
        );
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center text-white animate-pulse mb-4 shadow-lg shadow-blue-500/20">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <p className="text-zinc-600 dark:text-zinc-400 font-medium animate-pulse">
          Загрузка панели администратора...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-zinc-900 rounded-3xl p-8 border border-zinc-200 dark:border-zinc-800 text-center shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 mb-2">
            Доступ ограничен
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-6 leading-relaxed">
            {error}
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold transition shadow-md"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Вернуться на главную</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 transition"
              title="Вернуться к курсу"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg tracking-tight text-zinc-900 dark:text-zinc-50">
                  Панель администратора
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>osa_il</span>
                </span>
              </div>
              <span className="text-xs text-zinc-400 font-medium hidden sm:block">
                Управление учениками, подписками и аналитика Ульпана
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* DB Status Badge */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                isDbConnected
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>{isDbConnected ? 'PostgreSQL подключена' : 'Offline / Локальный'}</span>
            </div>

            {/* Refresh Button */}
            <button
              onClick={loadAllData}
              className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 transition"
              title="Обновить данные"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 flex-1 flex flex-col gap-6">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2 overflow-x-auto no-scrollbar scroll-smooth">
          <button
            onClick={() => {
              setActiveTab('stats');
              window.location.hash = 'stats';
            }}
            className={`shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
              activeTab === 'stats'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Метрики & KPI</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('users');
              window.location.hash = 'users';
            }}
            className={`shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
              activeTab === 'users'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Ученики & Прогресс</span>
            {users.length > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === 'users' ? 'bg-blue-700 text-white' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'}`}>
                {users.length}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('calls');
              window.location.hash = 'calls';
            }}
            className={`shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
              activeTab === 'calls'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Диалоги и звонки</span>
            {calls.length > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === 'calls' ? 'bg-blue-700 text-white' : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'}`}>
                {calls.length}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('essays');
              window.location.hash = 'essays';
            }}
            className={`shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
              activeTab === 'essays'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <PenTool className="w-4 h-4" />
            <span>Сочинения</span>
            {essays.length > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === 'essays' ? 'bg-blue-700 text-white' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'}`}>
                {essays.length}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('promos');
              window.location.hash = 'promos';
            }}
            className={`shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
              activeTab === 'promos'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Промокоды & Оплаты</span>
            {promos.length > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === 'promos' ? 'bg-blue-700 text-white' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'}`}>
                {promos.length}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('access');
              window.location.hash = 'access';
              fetchAccessRules();
            }}
            className={`shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
              activeTab === 'access'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Доступ к контенту</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('marketing');
              window.location.hash = 'marketing';
            }}
            className={`shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
              activeTab === 'marketing'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>Маркетинг & Контент</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('audio');
              window.location.hash = 'audio';
            }}
            className={`shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
              activeTab === 'audio'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-purple-50 dark:hover:bg-purple-950/30 border border-purple-300/70 dark:border-purple-800/60'
            }`}
          >
            <Volume2 className={`w-4 h-4 ${activeTab === 'audio' ? 'text-white' : 'text-purple-600 dark:text-purple-400'}`} />
            <span>🎙️ Голосовая студия</span>
            <span className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded ${
              activeTab === 'audio'
                ? 'bg-white/20 text-white'
                : 'bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300'
            }`}>
              TTS
            </span>
          </button>
        </div>

        {/* TAB 1: STATS & DASHBOARD */}
        {activeTab === 'stats' && (
          <div className="flex flex-col gap-6">
            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Всего учеников</span>
                  <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-3xl font-extrabold text-zinc-900 dark:text-zinc-50">
                    {stats?.totalUsers || 0}
                  </div>
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-1 flex items-center gap-1">
                    <span>+{stats?.todayUsers || 0} сегодня</span>
                    <span className="text-zinc-300 dark:text-zinc-700">•</span>
                    <span>+{stats?.weekUsers || 0} за 7 дней</span>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">PRO Подписки</span>
                  <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <Crown className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-3xl font-extrabold text-amber-500">
                    {stats?.proUsers || 0}
                  </div>
                  <div className="text-xs text-zinc-500 font-medium mt-1">
                    {stats?.totalUsers
                      ? `${Math.round(((stats.proUsers || 0) / stats.totalUsers) * 100)}% от всех учеников`
                      : '0%'}
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Пройдено уроков</span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <BookOpen className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-3xl font-extrabold text-zinc-900 dark:text-zinc-50">
                    {stats?.totalCompletedLessons || 0}
                  </div>
                  <div className="text-xs text-zinc-500 font-medium mt-1">
                    Суммарно по всем 100 урокам курса
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Активные за неделю</span>
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Activity className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-3xl font-extrabold text-zinc-900 dark:text-zinc-50">
                    {stats?.activeUsersWeek || 0}
                  </div>
                  <div className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold mt-1">
                    Занимались за последние 7 дней
                  </div>
                </div>
              </div>
            </div>

            {/* Funnel, Retention & UTM Attribution Block */}
            {stats?.funnel && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Воронка активации и Retention
                    </span>
                    <TrendingUp className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60">
                      <div className="text-lg font-extrabold text-zinc-900 dark:text-zinc-100">
                        {stats.funnel.activatedUsers}
                      </div>
                      <div className="text-zinc-500">Начали уроки</div>
                    </div>
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60">
                      <div className="text-lg font-extrabold text-blue-600 dark:text-blue-400">
                        {stats.funnel.voiceCallUsers}
                      </div>
                      <div className="text-zinc-500">Звонили ИИ</div>
                    </div>
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60">
                      <div className="text-lg font-extrabold text-amber-500">
                        {stats.funnel.promoCapturedUsers}
                      </div>
                      <div className="text-zinc-500">С промокодом</div>
                    </div>
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60">
                      <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                        {stats.funnel.d7RetentionPct}%
                      </div>
                      <div className="text-zinc-500">Возврат D1+ (когорта 7д)</div>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Источники регистраций (UTM / Промокоды)
                    </span>
                    <Globe className="w-4 h-4 text-blue-500" />
                  </div>
                  {stats.topSources && stats.topSources.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {stats.topSources.map((src) => (
                        <div
                          key={src.source}
                          className="px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/70 text-xs flex items-center gap-2"
                        >
                          <span className="font-bold text-zinc-800 dark:text-zinc-200">{src.source}</span>
                          <span className="text-zinc-500">
                            {src.usersCount} учен. ({src.activeCount} акт.)
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-400">Данные UTM появятся по мере новых регистраций.</p>
                  )}
                </div>
              </div>
            )}

            {/* Quick-Access Hands-Free AI Voice Tutor Banner */}
            <div className="bg-gradient-to-r from-emerald-900/15 via-teal-900/10 to-blue-900/15 border border-emerald-300/70 dark:border-emerald-800/60 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-2 flex-wrap">
                    <span>Личный голосовой ИИ-Учитель Аври (Hands-Free)</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                      Hetzner Agent · Без кнопок
                    </span>
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    Персональный агент Antigravity на Hetzner: ведёт голосом по всем 100 урокам, проверяет произношение и играет роль живого собеседника.
                  </div>
                </div>
              </div>
              <Link
                href="/#tutor"
                className="shrink-0 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center gap-2"
              >
                <span>Начать голосовое занятие</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Quick-Access Voice Studio Banner */}
            <div className="bg-gradient-to-r from-purple-900/10 via-indigo-900/10 to-blue-900/10 border border-purple-200 dark:border-purple-800/50 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Volume2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                    <span>Голосовая студия и банк озвучки</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">
                      2 688 фраз
                    </span>
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    Управление нейросетевыми дикторами (Edge Neural Avri ♂ / Hila ♀), проверка ударений и генерация аудио.
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  setActiveTab('audio');
                  window.location.hash = 'audio';
                }}
                className="shrink-0 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center gap-2"
              >
                <span>Открыть голосовую студию</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Recent Activity Table */}
            <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-blue-600" />
                  <h2 className="font-bold text-base text-zinc-900 dark:text-zinc-50">
                    Лента активности учеников в реальном времени
                  </h2>
                </div>
                <span className="text-xs text-zinc-400">Последние 10 действий</span>
              </div>

              {recentActivity.length === 0 ? (
                <div className="p-8 text-center text-zinc-400 text-sm">
                  Активности пока не зафиксировано. Как только ученики начнут проходить уроки, данные появятся здесь.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-zinc-50 dark:bg-zinc-800/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase font-semibold">
                      <tr>
                        <th className="px-5 py-3.5">Ученик</th>
                        <th className="px-5 py-3.5">Урок</th>
                        <th className="px-5 py-3.5">Статус</th>
                        <th className="px-5 py-3.5">Балл</th>
                        <th className="px-5 py-3.5">Время</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {recentActivity.map((act) => {
                        const lessonInfo = getLessonById(act.lessonId);
                        return (
                          <tr key={act.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition">
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2.5">
                                {act.userAvatar ? (
                                  <img
                                    src={act.userAvatar}
                                    alt={act.userName}
                                    className="w-7 h-7 rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="w-7 h-7 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center">
                                    {act.userName.charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <div>
                                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                                    {act.userName}
                                  </div>
                                  {act.userUsername && (
                                    <div className="text-xs text-zinc-400">
                                      @{act.userUsername}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 font-medium">
                              <span className="text-blue-600 dark:text-blue-400 font-bold">
                                Урок {act.lessonId}
                              </span>
                              {lessonInfo && (
                                <span className="text-zinc-500 text-xs ml-1.5 hidden sm:inline">
                                  ({lessonInfo.titleRussian || lessonInfo.titleRu})
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              {act.isCompleted ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Завершен</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>В процессе</span>
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 font-bold">
                              {act.score > 0 ? `${act.score}%` : '—'}
                            </td>
                            <td className="px-5 py-3.5 text-zinc-400 text-xs">
                              {new Date(act.updatedAt).toLocaleString('ru-RU')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: USERS & PROGRESS */}
        {activeTab === 'users' && (
          <div className="flex flex-col gap-4">
            {/* Search and Filters */}
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Поиск ученика по имени, @username или Telegram ID..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    fetchUsers(e.target.value);
                  }}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Users Table */}
            <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden">
              {users.length === 0 ? (
                <div className="p-12 text-center text-zinc-400 text-sm">
                  {searchQuery ? 'Учеников по вашему запросу не найдено' : 'Список учеников пуст.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-zinc-50 dark:bg-zinc-800/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase font-semibold">
                      <tr>
                        <th className="px-5 py-3.5">Ученик</th>
                        <th className="px-5 py-3.5">Тариф</th>
                        <th className="px-5 py-3.5">Пройдено уроков</th>
                        <th className="px-5 py-3.5">Слов в словаре</th>
                        <th className="px-5 py-3.5">Средний балл</th>
                        <th className="px-5 py-3.5">Посл. активность</th>
                        <th className="px-5 py-3.5 text-right">Действия</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {users.map((u) => {
                        const isPro = u.subscriptionTier === 'pro';
                        return (
                          <tr key={u.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition">
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                {u.avatarUrl ? (
                                  <img
                                    src={u.avatarUrl}
                                    alt={u.name}
                                    className="w-9 h-9 rounded-full object-cover shrink-0"
                                  />
                                ) : (
                                  <div className="w-9 h-9 rounded-full bg-blue-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                                    {u.name.charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <div>
                                  <div className="font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                                    <span>{u.name}</span>
                                    {isVipUser(u.username, u.telegramId, u.name) && (
                                       <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-blue-600 text-white">
                                        ADMIN
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-zinc-400 flex items-center gap-1.5 mt-0.5">
                                    {u.username ? <span>@{u.username}</span> : <span>ID: {u.id}</span>}
                                    {u.telegramId && (
                                      <span className="text-[10px] text-zinc-500">
                                        (TG: {u.telegramId})
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-5 py-3.5">
                              {isPro ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-yellow-400 text-white shadow-sm">
                                  <span>👑</span>
                                  <span>PRO</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                                  Бесплатный
                                </span>
                              )}
                            </td>

                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2">
                                <div className="w-24 bg-zinc-200 dark:bg-zinc-800 rounded-full h-2 overflow-hidden">
                                  <div
                                    className="bg-blue-600 h-2 rounded-full transition-all"
                                    style={{ width: `${Math.min(100, (u.completedLessonsCount / 100) * 100)}%` }}
                                  />
                                </div>
                                <span className="font-bold text-xs text-zinc-700 dark:text-zinc-300">
                                  {u.completedLessonsCount} / 100
                                </span>
                              </div>
                            </td>

                            <td className="px-5 py-3.5 font-medium">
                              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                                <Sparkles className="w-3.5 h-3.5" />
                                {u.vocabWordsCount}
                              </span>
                            </td>

                            <td className="px-5 py-3.5 font-bold">
                              {u.avgScore > 0 ? `${u.avgScore}%` : '—'}
                            </td>

                            <td className="px-5 py-3.5 text-zinc-400 text-xs">
                              {new Date(u.lastActiveAt).toLocaleDateString('ru-RU')}
                            </td>

                            <td className="px-5 py-3.5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => handleOpenUserDetail(u.id)}
                                  className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-bold transition flex items-center gap-1"
                                >
                                  <span>Карточка</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>

                                {isPro ? (
                                  <button
                                    onClick={() => handleSubscriptionAction(u.id, 'revoke_pro')}
                                    disabled={actionLoading === u.id}
                                    className="px-2.5 py-1.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 hover:bg-red-100 text-xs font-semibold transition"
                                    title="Отозвать PRO"
                                  >
                                    Снять PRO
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleSubscriptionAction(u.id, 'grant_pro', 30)}
                                    disabled={actionLoading === u.id}
                                    className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition flex items-center gap-1 shadow-sm"
                                    title="Выдать PRO подписку на 30 дней"
                                  >
                                    <span>+ PRO 30д</span>
                                  </button>
                                )}

                                {!isVipUser(u.username, u.telegramId, u.name) && (
                                  <button
                                    onClick={() => handleDeleteUser(u.id, u.name)}
                                    disabled={actionLoading === u.id}
                                    className="p-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-red-300 dark:hover:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/40 text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition"
                                    title={`Удалить пользователя ${u.name}`}
                                    aria-label={`Удалить пользователя ${u.name}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: PROMOS & PAYMENTS */}
        {activeTab === 'promos' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Create Promo Card */}
            <div className="bg-white dark:bg-zinc-900 p-6 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-500" />
                <h2 className="font-bold text-base text-zinc-900 dark:text-zinc-50">
                  Создать новый промокод
                </h2>
              </div>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Сгенерируйте уникальный промокод для акций в Telegram-канале или персональной выдачи ученикам.
              </p>

              {promoSuccess && (
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{promoSuccess}</span>
                </div>
              )}

              <form onSubmit={handleCreatePromo} className="flex flex-col gap-3.5 mt-2">
                <div>
                  <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                    <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                      Код промокода
                    </label>
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[10px] text-zinc-400">Каналы:</span>
                      {CHANNEL_PRESETS.map((preset) => (
                        <button
                          key={preset.code}
                          type="button"
                          onClick={() => handleSelectPreset(preset)}
                          title={`${preset.name}: ${preset.days} дн. PRO, ${preset.uses} активаций`}
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition ${
                            newPromoCode === preset.code
                              ? 'bg-amber-500 text-white shadow-sm'
                              : 'bg-zinc-100 hover:bg-amber-100 hover:text-amber-800 dark:bg-zinc-800 dark:hover:bg-amber-950/60 dark:hover:text-amber-300 text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {preset.code}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Например: INSTA, LATTE или SHALOM"
                    value={newPromoCode}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setNewPromoCode(val);
                      if ((val.includes('MAMA') || val.includes('MOM')) && !newPromoCustomMode) {
                        setNewPromoBundleId('bundle_moms');
                      }
                    }}
                    className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 font-mono font-bold uppercase text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  {CHANNEL_PRESETS.find((c) => c.code === newPromoCode) ? (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 font-medium">
                      🎯 {CHANNEL_PRESETS.find((c) => c.code === newPromoCode)?.name}:{' '}
                      {CHANNEL_PRESETS.find((c) => c.code === newPromoCode)?.desc}
                    </p>
                  ) : (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 font-mono">
                      Ссылка: ?promo={newPromoCode || 'КОД'}
                    </p>
                  )}
                </div>

                {/* Type Selection: General vs Post-specific */}
                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                    Тип промокода
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewPromoType('general')}
                      className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition ${
                        newPromoType === 'general'
                          ? 'bg-blue-50 border-blue-500 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 shadow-sm'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50'
                      }`}
                    >
                      🌐 Общий канал
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewPromoType('post')}
                      className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition ${
                        newPromoType === 'post'
                          ? 'bg-purple-50 border-purple-500 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 shadow-sm'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50'
                      }`}
                    >
                      🎯 Под публикацию
                    </button>
                  </div>
                </div>

                {/* Channel Selection */}
                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                    Канал / Платформа
                  </label>
                  <select
                    value={newPromoChannel}
                    onChange={(e) => setNewPromoChannel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="tg">Telegram (@ulpana_il)</option>
                    <option value="fb">Facebook (Тыквенный латте / группы)</option>
                    <option value="insta">Instagram</option>
                    <option value="tiktok">TikTok</option>
                    <option value="yt">YouTube</option>
                    <option value="other">Другое / Сообщества</option>
                  </select>
                </div>

                {/* Conditional Post Link if type is post */}
                {newPromoType === 'post' && (
                  <div>
                    <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                      Ссылка на публикацию (URL)
                    </label>
                    <input
                      type="url"
                      placeholder="https://t.me/... или https://facebook.com/..."
                      value={newPromoPostLink}
                      onChange={(e) => setNewPromoPostLink(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                )}

                {/* Description */}
                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                    Описание / Назначение
                  </label>
                  <input
                    type="text"
                    placeholder="Например: Пост Сергея для мам в Тыквенный латте"
                    value={newPromoDesc}
                    onChange={(e) => setNewPromoDesc(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* Бессрочный доступ (Access Bundle) */}
                <div className="p-3.5 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-amber-950 dark:text-amber-200 uppercase tracking-wider flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Бессрочный доступ (Пакет)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewPromoCustomMode(!newPromoCustomMode)}
                      className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                    >
                      {newPromoCustomMode ? '← Готовые пакеты' : '⚙️ Настроить темы'}
                    </button>
                  </div>

                  {!newPromoCustomMode ? (
                    <select
                      value={newPromoBundleId}
                      onChange={(e) => setNewPromoBundleId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-zinc-800 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                    >
                      <option value="">— Только PRO-период (без бессрочных тем)</option>
                      {bundles.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.icon} {b.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex flex-col gap-2 pt-1 border-t border-amber-200/60 dark:border-amber-900/40">
                      <span className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                        Категории колод навсегда:
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 text-xs">
                        {[
                          { id: 'mom', label: '👩‍👧 Мамы (7 колод)' },
                          { id: 'caregiver', label: '🧓 Метапелет (Уход)' },
                          { id: 'autoRepair', label: '🚗 Автомеханик' },
                          { id: 'kindergarten', label: '🎨 Воспитатель' },
                          { id: 'doctor', label: '🩺 Врач / Клиника' },
                          { id: 'accounting', label: '📊 Бухгалтерия' },
                          { id: 'verbs', label: '🔤 Все глаголы' },
                          { id: 'food', label: '🍳 Еда и ресторан' },
                        ].map((cat) => {
                          const isChecked = newPromoUnlockedCategories.includes(cat.id);
                          return (
                            <label
                              key={cat.id}
                              className={`flex items-center gap-1.5 p-1.5 rounded-lg border cursor-pointer transition ${
                                isChecked
                                  ? 'bg-amber-100/80 dark:bg-amber-900/40 border-amber-400 font-bold'
                                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setNewPromoUnlockedCategories([...newPromoUnlockedCategories, cat.id]);
                                  } else {
                                    setNewPromoUnlockedCategories(newPromoUnlockedCategories.filter((c) => c !== cat.id));
                                  }
                                }}
                                className="rounded text-amber-600 focus:ring-amber-500 w-3.5 h-3.5"
                              />
                              <span className="text-[11px] truncate">{cat.label}</span>
                            </label>
                          );
                        })}
                      </div>

                      <div className="mt-1">
                        <span className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                          Уроки навсегда:
                        </span>
                        <div className="grid grid-cols-4 gap-1 text-[10px]">
                          {[
                            { id: 'none', label: 'Нет' },
                            { id: '1-10', label: '1–10' },
                            { id: '1-30', label: '1–30' },
                            { id: 'all', label: 'Все 100' },
                          ].map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setNewPromoUnlockedLessonsPreset(preset.id as any)}
                              className={`py-1 rounded border font-semibold transition ${
                                newPromoUnlockedLessonsPreset === preset.id
                                  ? 'bg-amber-500 text-white border-amber-600 font-bold'
                                  : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                      Срок (дней)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="3650"
                      required
                      value={newPromoDays}
                      onChange={(e) => setNewPromoDays(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                      Лимит активаций
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100000"
                      required
                      value={newPromoUses}
                      onChange={(e) => setNewPromoUses(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={promoCreating || !newPromoCode.trim()}
                  className="w-full mt-2 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-600 hover:to-yellow-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-md shadow-amber-500/20 active:scale-98 disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{promoCreating ? 'Создание...' : 'Создать промокод'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPromoModalOpen(true)}
                  className="w-full py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 font-semibold text-xs text-zinc-700 dark:text-zinc-300 transition flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Открыть окно с настройками каналов</span>
                </button>
              </form>
            </div>

            {/* Promo Codes List */}
            <div className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden flex flex-col">
              <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-bold text-base text-zinc-900 dark:text-zinc-50">
                    Активные промокоды
                  </h2>
                  <span className="text-xs text-zinc-400 font-medium">
                    ({filteredPromos.length}{filteredPromos.length !== promos.length ? ` из ${promos.length}` : ''})
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Type Filter */}
                  <select
                    value={promoFilterType}
                    onChange={(e) => setPromoFilterType(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
                  >
                    <option value="all">Все типы</option>
                    <option value="general">🌐 Общие</option>
                    <option value="post">🎯 Под посты</option>
                  </select>

                  {/* Channel Filter */}
                  <select
                    value={promoFilterChannel}
                    onChange={(e) => setPromoFilterChannel(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
                  >
                    <option value="all">Все каналы</option>
                    <option value="tg">Telegram</option>
                    <option value="fb">Facebook</option>
                    <option value="insta">Instagram</option>
                    <option value="tiktok">TikTok</option>
                    <option value="yt">YouTube</option>
                    <option value="other">Другое</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleBatchCreateChannels}
                    disabled={batchCreating}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-xs flex items-center gap-1.5 transition disabled:opacity-50 shadow-sm"
                    title="Создать все промокоды каналов: TG, FB, INSTA, LATTE, MOMS"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{batchCreating ? 'Создание...' : '⚡ Все каналы'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPromoModalOpen(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-sm active:scale-98"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Создать</span>
                  </button>
                </div>
              </div>

              {filteredPromos.length === 0 ? (
                <div className="p-12 text-center text-zinc-400 text-sm">
                  {promos.length === 0
                    ? 'Промокодов пока нет. Создайте первый промокод в форме слева или через кнопку выше.'
                    : 'Нет промокодов, соответствующих выбранным фильтрам.'}
                </div>
              ) : (
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-zinc-50 dark:bg-zinc-800/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase font-semibold">
                      <tr>
                        <th className="px-5 py-3.5">Код / Описание / Пост</th>
                        <th className="px-5 py-3.5">Тип / Канал</th>
                        <th className="px-5 py-3.5">Период PRO</th>
                        <th className="px-5 py-3.5">Бессрочный доступ</th>
                        <th className="px-5 py-3.5">Использовано</th>
                        <th className="px-5 py-3.5">Статус</th>
                        <th className="px-5 py-3.5 text-right">Управление</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {filteredPromos.map((p) => {
                        const matchedPreset = CHANNEL_PRESETS.find(
                          (c) => c.code === p.code.toUpperCase()
                        );
                        const isPost = p.codeType === 'post';
                        return (
                          <tr key={p.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition">
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2 flex-wrap font-mono font-bold text-zinc-900 dark:text-zinc-100">
                                <span>{p.code}</span>
                                {matchedPreset && (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-sans font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                    {matchedPreset.name}
                                  </span>
                                )}
                                <button
                                  onClick={() => handleCopyCode(p.code)}
                                  className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition rounded"
                                  title="Скопировать только код"
                                >
                                  {copiedCode === p.code ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  onClick={() => handleCopyLink(p.code)}
                                  className="p-1 text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400 transition rounded"
                                  title="Скопировать готовую ссылку с промокодом (?promo=...)"
                                >
                                  {copiedLink === p.code ? (
                                    <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 rounded font-sans font-bold">
                                      Ссылка скопирована!
                                    </span>
                                  ) : (
                                    <Link2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>

                              {p.description && (
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-sans mt-0.5 max-w-sm truncate">
                                  {p.description}
                                </div>
                              )}

                              {p.postLink && (
                                <a
                                  href={p.postLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 font-sans font-medium mt-1 hover:underline"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Открыть публикацию</span>
                                </a>
                              )}
                            </td>

                            <td className="px-5 py-3.5">
                              <div className="flex flex-col gap-1 items-start">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    isPost
                                      ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                                      : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700'
                                  }`}
                                >
                                  {isPost ? '🎯 Под пост' : '🌐 Общий'}
                                </span>
                                {renderChannelBadge(p.channel)}
                              </div>
                            </td>

                            <td className="px-5 py-3.5 font-semibold text-zinc-700 dark:text-zinc-300">
                              {p.daysValid} дней
                            </td>

                            <td className="px-5 py-3.5">
                              {p.bundleName || p.bundleIcon ? (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-pink-50 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300 border border-pink-200 dark:border-pink-800" title={p.bundleName || ''}>
                                  <span>{p.bundleIcon || '🎁'}</span>
                                  <span className="truncate max-w-[140px]">{p.bundleName}</span>
                                </div>
                              ) : (p.unlockedCategories && p.unlockedCategories.length > 0) || (p.unlockedLessons && p.unlockedLessons.length > 0) ? (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                  <span>⚙️</span>
                                  <span>Кастомный ({[p.unlockedCategories?.length ? `${p.unlockedCategories.length} тем` : null, p.unlockedLessons?.length ? `${p.unlockedLessons.length} ур.` : null].filter(Boolean).join(', ')})</span>
                                </div>
                              ) : (
                                <span className="text-xs text-zinc-400 font-medium">— (только PRO)</span>
                              )}
                            </td>

                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-zinc-900 dark:text-zinc-100">
                                  {p.usedCount} / {p.maxUses}
                                </span>
                              </div>
                            </td>

                            <td className="px-5 py-3.5">
                              <button
                                onClick={() => handleTogglePromo(p.id, p.isActive)}
                                className={`px-2 py-0.5 rounded-full text-xs font-bold transition ${
                                  p.isActive
                                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                                }`}
                              >
                                {p.isActive ? 'Активен' : 'Отключен'}
                              </button>
                            </td>

                            <td className="px-5 py-3.5 text-right">
                              <button
                                onClick={() => handleDeletePromo(p.id)}
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition"
                                title="Удалить промокод"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* MODAL: Отдельное окно создания промокода с индивидуальными параметрами для каждого канала */}
            {isPromoModalOpen && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in"
              >
                <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => setIsPromoModalOpen(false)}
                    className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                  >
                    <X className="w-5 h-5" />
                  </button>

                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
                        Параметры промокода
                      </h2>
                      <p className="text-xs text-zinc-500">
                        Выберите канал или задайте индивидуальные параметры вручную
                      </p>
                    </div>
                  </div>

                  {/* Выбор готового канала */}
                  <div>
                    <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-2">
                      Целевой канал продвижения:
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {CHANNEL_PRESETS.map((preset) => {
                        const isSelected = newPromoCode === preset.code;
                        return (
                          <button
                            key={preset.code}
                            type="button"
                            onClick={() => handleSelectPreset(preset)}
                            className={`p-2.5 rounded-2xl border text-left transition flex flex-col gap-1 ${
                              isSelected
                                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 shadow-sm ring-2 ring-amber-500/20'
                                : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-xs">{preset.code}</span>
                              <span className="text-[10px] text-zinc-400 font-semibold">{preset.days} дн.</span>
                            </div>
                            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                              {preset.name}
                            </span>
                            <span className="text-[10px] text-zinc-400 line-clamp-1">
                              {preset.desc}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Форма параметров */}
                  <form onSubmit={handleCreatePromo} className="space-y-4 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <div>
                      <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                        Код промокода
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Например: INSTA, LATTE или MOMS"
                        value={newPromoCode}
                        onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                        className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 font-mono font-bold uppercase text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 font-mono">
                        Готовая ссылка для рекламы: ?promo={newPromoCode || 'КОД'}
                      </p>
                    </div>

                    {/* Modal: Type Selection */}
                    <div>
                      <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                        Тип промокода
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setNewPromoType('general')}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                            newPromoType === 'general'
                              ? 'bg-blue-50 border-blue-500 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 shadow-sm'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50'
                          }`}
                        >
                          🌐 Общий канал
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewPromoType('post')}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                            newPromoType === 'post'
                              ? 'bg-purple-50 border-purple-500 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 shadow-sm'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50'
                          }`}
                        >
                          🎯 Под публикацию
                        </button>
                      </div>
                    </div>

                    {/* Modal: Channel Selection */}
                    <div>
                      <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                        Канал / Платформа
                      </label>
                      <select
                        value={newPromoChannel}
                        onChange={(e) => setNewPromoChannel(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="tg">Telegram (@ulpana_il)</option>
                        <option value="fb">Facebook (Тыквенный латте / группы)</option>
                        <option value="insta">Instagram</option>
                        <option value="tiktok">TikTok</option>
                        <option value="yt">YouTube</option>
                        <option value="other">Другое / Сообщества</option>
                      </select>
                    </div>

                    {/* Modal: Conditional Post Link */}
                    {newPromoType === 'post' && (
                      <div>
                        <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                          Ссылка на публикацию (URL поста)
                        </label>
                        <input
                          type="url"
                          placeholder="https://t.me/... или https://facebook.com/..."
                          value={newPromoPostLink}
                          onChange={(e) => setNewPromoPostLink(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                    )}

                    {/* Modal: Description */}
                    <div>
                      <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                        Описание / Назначение
                      </label>
                      <input
                        type="text"
                        placeholder="Например: Пост для мам в группе Тыквенный латте"
                        value={newPromoDesc}
                        onChange={(e) => setNewPromoDesc(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                          Срок PRO (дней)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="3650"
                          required
                          value={newPromoDays}
                          onChange={(e) => setNewPromoDays(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block mb-1.5">
                          Лимит активаций
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="100000"
                          required
                          value={newPromoUses}
                          onChange={(e) => setNewPromoUses(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                    </div>

                    <div className="flex gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsPromoModalOpen(false)}
                        className="flex-1 py-3 rounded-xl border border-zinc-200 dark:border-zinc-800 font-semibold text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800 transition"
                      >
                        Отмена
                      </button>
                      <button
                        type="submit"
                        disabled={promoCreating || !newPromoCode.trim()}
                        className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-600 hover:to-yellow-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-md shadow-amber-500/20 active:scale-98 disabled:opacity-50"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{promoCreating ? 'Создание...' : 'Создать промокод'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: CALL & CHAT LOGS */}
        {activeTab === 'calls' && (
          <div className="flex flex-col gap-5">
            <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-blue-600" />
                  <span>История диалогов и звонков с ИИ</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Полная стенограмма реальных разговоров учеников с AI (ИИ-чат {getStageNumber('chat')}-го этапа и Телефонные звонки {getStageNumber('phone')}-го этапа)
                </p>
              </div>

              {/* Type Filter */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setCallTypeFilter('all')}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      callTypeFilter === 'all'
                        ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    Все ({calls.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCallTypeFilter('chat')}
                    className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
                      callTypeFilter === 'chat'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    💬 Чаты ({calls.filter(isChatCall).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCallTypeFilter('phone')}
                    className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
                      callTypeFilter === 'phone'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    📞 Звонки ({calls.filter((c) => !isChatCall(c)).length})
                  </button>
                </div>
              </div>
            </div>

            {calls.length === 0 ? (
              <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-12 text-center text-zinc-400 text-sm">
                <MessageSquare className="w-10 h-10 mx-auto text-zinc-300 dark:text-zinc-700 mb-3" />
                <p className="font-bold text-zinc-700 dark:text-zinc-300">Записей пока нет</p>
                <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
                  Как только вы или ученики пообщаетесь в ИИ-диалоге (этап {getStageNumber('chat')}) или совершите звонок (этап {getStageNumber('phone')}) в любом из 100 уроков, полная стенограмма разговора появится здесь.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {calls
                  .filter((call) => {
                    const isChat = isChatCall(call);
                    if (callTypeFilter === 'chat') return isChat;
                    if (callTypeFilter === 'phone') return !isChat;
                    return true;
                  })
                  .map((call) => {
                    const isChat = isChatCall(call);
                    const isExpanded = selectedCall?.id === call.id;

                    return (
                      <div
                        key={call.id}
                        className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm space-y-4 hover:border-blue-400/50 transition"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-3">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-base ${
                                isChat
                                    ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                                    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              }`}
                            >
                              {isChat ? '💬' : '📞'}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
                                  Урок {call.lesson_id}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                    isChat
                                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300'
                                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                                  }`}
                                >
                                  {isChat
                                    ? `ИИ-чат (Этап ${getStageNumber('chat')})`
                                    : `Звонок (Этап ${getStageNumber('phone')})`}
                                </span>
                                <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                                  {call.caller_name}
                                </span>
                              </div>
                              <div className="text-xs text-zinc-400 mt-0.5 flex items-center gap-2">
                                <span>Ученик: <strong className="text-zinc-700 dark:text-zinc-300">{call.user_name || 'Ученик'}</strong></span>
                                <span>•</span>
                                <span>{new Date(call.created_at).toLocaleString('ru-RU')}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 self-end sm:self-center">
                            <div className="text-right text-xs">
                              <span
                                className="font-mono font-bold text-zinc-700 dark:text-zinc-300 block"
                                title={call.duration_seconds > 0 ? `Длительность: ${call.duration_seconds} сек.` : 'Расчетное время разговора'}
                              >
                                ⏱️ {formatCallDuration(call.duration_seconds, call.messages_count)}
                              </span>
                              <span className="text-[11px] text-zinc-400">
                                {call.messages_count} реплик
                              </span>
                            </div>

                            <button
                              onClick={() => setSelectedCall(isExpanded ? null : call)}
                              className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>{isExpanded ? 'Скрыть диалог' : 'Смотреть диалог'}</span>
                            </button>
                          </div>
                        </div>

                        {/* Expandable Transcript */}
                        {isExpanded && (
                          <div className="pt-2 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
                                Стенограмма разговора:
                              </h4>
                            </div>

                            {/* Умный плеер для учителя */}
                            {Array.isArray(call.transcript) && call.transcript.length > 0 && (
                              <SmartConversationPlayer
                                messages={call.transcript}
                                callerName={call.caller_name}
                                callerGender={/שרה|גלית|מרים|רחל|דנה|михал|хозяйка|секретарь/i.test(call.caller_name || '') ? 'female' : 'male'}
                                userName={call.user_name || 'Ученик'}
                                onActiveMessageChange={setActiveAdminTranscriptIdx}
                                className="mb-2"
                              />
                            )}

                            <div className="space-y-2.5 bg-zinc-50 dark:bg-zinc-950/60 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                              {Array.isArray(call.transcript) && call.transcript.length > 0 ? (
                                call.transcript.map((msg: any, idx: number) => {
                                  const isUser = msg.role === 'user';
                                  const isHighlighted = activeAdminTranscriptIdx === idx;
                                  return (
                                    <div
                                      key={idx}
                                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                                    >
                                      <div
                                        className={`max-w-[85%] rounded-2xl p-3 text-xs sm:text-sm transition-all duration-300 ${
                                          isHighlighted ? 'ring-2 ring-blue-500 scale-[1.01] shadow-md' : ''
                                        } ${
                                          isUser
                                            ? 'bg-blue-600 text-white rounded-tr-xs'
                                            : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-tl-xs shadow-xs'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2 mb-1">
                                          <div className="font-bold text-xs opacity-75 font-sans flex items-center gap-1.5">
                                            <span>{isUser ? 'Ученик' : call.caller_name}</span>
                                            {isUser && msg.userAudioUrl && (
                                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                                                🎙️ Запись голоса
                                              </span>
                                            )}
                                          </div>

                                          {isUser && msg.userAudioUrl ? (
                                            <button
                                              type="button"
                                              onClick={() => handleToggleAdminAudio(msg.userAudioUrl)}
                                              className={`p-1 rounded-md transition cursor-pointer ${
                                                playingAdminAudioUrl === msg.userAudioUrl
                                                  ? 'bg-white text-blue-600 animate-pulse'
                                                  : 'bg-white/10 hover:bg-white/20 text-white'
                                              }`}
                                              title={playingAdminAudioUrl === msg.userAudioUrl ? 'Пауза' : 'Слушать запись ученика'}
                                            >
                                              {playingAdminAudioUrl === msg.userAudioUrl ? (
                                                <Pause className="w-3.5 h-3.5" />
                                              ) : (
                                                <Volume2 className="w-3.5 h-3.5" />
                                              )}
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                speakHebrew(msg.hebrew, {
                                                  gender: isUser
                                                    ? undefined
                                                    : /שרה|גלית|מרים|רחל|דנה|михал|хозяйка|секретарь/i.test(call.caller_name || '')
                                                    ? 'female'
                                                    : 'male',
                                                })
                                              }
                                              className="p-1 rounded-md text-zinc-400 hover:text-blue-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                                              title="Озвучить реплику"
                                            >
                                              <Volume2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>

                                        <div className="font-hebrew font-bold text-base leading-relaxed">
                                          {msg.hebrew}
                                        </div>
                                        {msg.transcription && (
                                          <div className="text-[11px] opacity-85 font-mono mt-0.5">
                                            {msg.transcription}
                                          </div>
                                        )}
                                        {msg.translation && (
                                          <div className="text-xs opacity-90 mt-1">
                                            {msg.translation}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })
                              ) : (
                                <div className="text-xs text-zinc-400 text-center py-2">
                                  Нет текстовых записей
                                </div>
                              )}
                            </div>

                            {call.feedback && (
                              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
                                <span>Подсказка грамматики: {call.feedback}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* TAB: ESSAYS (СОЧИНЕНИЯ) */}
        {activeTab === 'essays' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                  <PenTool className="w-5 h-5 text-amber-500" />
                  <span>Сочинения учеников и рецензии ИИ</span>
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Все тексты сочинений, оценки и разбор грамматики от ИИ по урокам ульпана.
                </p>
              </div>

              {/* Filters */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={essaySearchQuery}
                    onChange={(e) => setEssaySearchQuery(e.target.value)}
                    placeholder="Поиск по ученику или теме..."
                    className="pl-9 pr-4 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 w-52"
                  />
                </div>

                <div className="inline-flex p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setEssayFilter('all')}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      essayFilter === 'all'
                        ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    Все ({essays.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEssayFilter('high')}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      essayFilter === 'high'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    🌟 80+ ({essays.filter((e) => (e.score || 0) >= 80).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEssayFilter('mid')}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      essayFilter === 'mid'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    👍 60–79 ({essays.filter((e) => (e.score || 0) >= 60 && (e.score || 0) < 80).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEssayFilter('low')}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      essayFilter === 'low'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    ✏️ &lt;60 ({essays.filter((e) => (e.score || 0) < 60).length})
                  </button>
                </div>
              </div>
            </div>

            {essays.length === 0 ? (
              <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-12 text-center text-zinc-400 text-sm">
                <PenTool className="w-10 h-10 mx-auto text-zinc-300 dark:text-zinc-700 mb-3" />
                <p className="font-bold text-zinc-700 dark:text-zinc-300">Сочинений пока нет</p>
                <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
                  Как только ученики напишут сочинение на этапе {getStageNumber('essay')} и отправят его на проверку ИИ, все тексты и рецензии появятся здесь.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {essays
                  .filter((essay) => {
                    if (essayFilter === 'high') return (essay.score || 0) >= 80;
                    if (essayFilter === 'mid') return (essay.score || 0) >= 60 && (essay.score || 0) < 80;
                    if (essayFilter === 'low') return (essay.score || 0) < 60;
                    return true;
                  })
                  .filter((essay) => {
                    if (!essaySearchQuery.trim()) return true;
                    const q = essaySearchQuery.toLowerCase();
                    return (
                      (essay.user_name || '').toLowerCase().includes(q) ||
                      (essay.topic_title || '').toLowerCase().includes(q) ||
                      (essay.essay_text || '').toLowerCase().includes(q) ||
                      String(essay.lesson_id) === q
                    );
                  })
                  .map((essay) => {
                    const isSelected = selectedEssay?.id === essay.id;
                    const evalData = typeof essay.evaluation === 'string' ? JSON.parse(essay.evaluation || '{}') : (essay.evaluation || {});
                    const score = essay.score || 0;

                    return (
                      <div
                        key={essay.id}
                        className={`bg-white dark:bg-zinc-900 rounded-2xl border transition overflow-hidden ${
                          isSelected
                            ? 'border-blue-500 shadow-md ring-2 ring-blue-500/10'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <div
                          className="p-4 cursor-pointer flex items-center justify-between gap-4"
                          onClick={() => setSelectedEssay(isSelected ? null : essay)}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="shrink-0 px-2.5 py-1 rounded-lg text-xs font-black bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                              Урок {essay.lesson_id}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                                  {essay.topic_title || 'Сочинение'}
                                </span>
                                <span className="text-xs text-zinc-400">•</span>
                                <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                  {essay.user_name || 'Ученик'}
                                </span>
                              </div>
                              <div className="text-[11px] text-zinc-400 mt-0.5 flex items-center gap-2">
                                <span>{new Date(essay.updated_at || essay.created_at).toLocaleString('ru-RU')}</span>
                                <span>•</span>
                                <span>{essay.essay_text.length} символов</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-black ${
                                score >= 80
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : score >= 60
                                  ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {score} / 100
                            </span>
                            <ChevronRight
                              className={`w-4 h-4 text-zinc-400 transition-transform ${isSelected ? 'rotate-90' : ''}`}
                            />
                          </div>
                        </div>

                        {/* Expandable details */}
                        {isSelected && (
                          <div className="border-t border-zinc-100 dark:border-zinc-800/80 p-5 bg-zinc-50/50 dark:bg-zinc-950/50 space-y-4">
                            {/* Original Hebrew text */}
                            <div>
                              <div className="text-xs font-bold text-zinc-500 mb-1.5 flex items-center gap-1.5">
                                <span>Текст сочинения:</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    speakHebrew(essay.essay_text);
                                  }}
                                  className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-blue-600 transition"
                                  title="Озвучить"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div
                                dir="rtl"
                                className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-base leading-relaxed font-hebrew text-zinc-900 dark:text-zinc-50 select-text"
                              >
                                {essay.essay_text}
                              </div>
                            </div>

                            {/* AI Review */}
                            {evalData && (
                              <div className="space-y-3">
                                {evalData.overallFeedback && (
                                  <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded-xl text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
                                    <span className="font-bold">Рецензия преподавателя: </span>
                                    {evalData.overallFeedback}
                                  </div>
                                )}

                                {Array.isArray(evalData.corrections) && evalData.corrections.length > 0 && (
                                  <div className="space-y-1.5">
                                    <div className="text-xs font-bold text-zinc-500">Замечания и исправления:</div>
                                    <div className="space-y-1.5">
                                      {evalData.corrections.map((corr: any, cIdx: number) => (
                                        <div
                                          key={cIdx}
                                          className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs flex flex-col gap-1"
                                        >
                                          <div className="flex items-center gap-2">
                                            <span className="font-hebrew text-rose-600 dark:text-rose-400 font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 border border-rose-200/60 dark:border-rose-800/40">
                                              {corr.original || corr.wrong}
                                            </span>
                                            <span>→</span>
                                            <span className="font-hebrew font-bold text-emerald-700 dark:text-emerald-400 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-200/60 dark:border-emerald-800/40">
                                              {corr.corrected || corr.correct}
                                            </span>
                                          </div>
                                          {corr.explanation && (
                                            <span className="text-zinc-500 text-[11px]">
                                              {corr.explanation}
                                            </span>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: CONTENT ACCESS CONTROL */}
        {activeTab === 'access' && (
          <div className="flex flex-col gap-6">
            {/* Header / Save Bar */}
            <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-6 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                  <ShieldCheck className="w-6 h-6 text-blue-600" />
                  <span>Управление доступом к урокам</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Настройка правил раннего доступа (бета), проверки Telegram-канала @ulpana_il и PRO-тарифов для 100 уроков курса.
                </p>
                {accessRulesUpdatedAt && (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                    Последнее сохранение: {new Date(accessRulesUpdatedAt).toLocaleString('ru-RU')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={fetchAccessRules}
                  disabled={accessRulesLoading}
                  className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 transition"
                  title="Перезагрузить правила из базы"
                >
                  <RefreshCw className={`w-4 h-4 ${accessRulesLoading ? 'animate-spin' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={handleSaveAccessRules}
                  disabled={accessRulesSaving}
                  className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{accessRulesSaving ? 'Сохранение...' : 'Сохранить правила'}</span>
                </button>
              </div>
            </div>

            {/* Notification messages */}
            {accessRulesSuccess && (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl flex items-center gap-3 text-sm text-emerald-800 dark:text-emerald-300 animate-in fade-in">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="font-medium">{accessRulesSuccess}</span>
              </div>
            )}

            {accessRulesError && (
              <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-2xl flex items-center gap-3 text-sm text-rose-800 dark:text-rose-300 animate-in fade-in">
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                <span className="font-medium">{accessRulesError}</span>
              </div>
            )}

            {/* Global Early Access Switch */}
            <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-6 shadow-sm flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                    <Globe className="w-5 h-5 text-blue-500" />
                    <span>Глобальный режим доступа платформы</span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Определяет, открыт ли весь курс для бесплатного бета-тестирования или действуют правила доступа ниже.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEarlyAccessFree(true)}
                  className={`p-4 rounded-2xl border text-left transition flex flex-col gap-2 ${
                    isEarlyAccessFree
                      ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20 ring-2 ring-emerald-500/20'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                      Бета-режим (Открытый доступ)
                    </span>
                    {isEarlyAccessFree && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                        АКТИВЕН
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Все 100 уроков, словарь, тесты, ИИ-диалоги и звонки открыты бесплатно для всех учеников.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setIsEarlyAccessFree(false)}
                  className={`p-4 rounded-2xl border text-left transition flex flex-col gap-2 ${
                    !isEarlyAccessFree
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 ring-2 ring-blue-500/20'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                      Боевой режим (Production)
                    </span>
                    {!isEarlyAccessFree && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                        АКТИВЕН
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Доступ строго регулируется правилами каждого урока (гость, авторизация, Telegram-канал, PRO).
                  </p>
                </button>
              </div>
            </div>

            {/* Batch Action Presets */}
            <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-6 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                    <Sliders className="w-5 h-5 text-indigo-500" />
                    <span>Быстрые пакетные шаблоны (Presets)</span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Примените готовые сценарии доступа в один клик перед сохранением:
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={applyPresetFunnel}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-900 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition"
                >
                  🚀 Воронка: 1-5 Free | 6-10 Auth | 11-20 @ulpana_il | 21+ PRO
                </button>

                <button
                  type="button"
                  onClick={applyPresetStandard}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition"
                >
                  🎁 Базовый стандарт: 1-2 Free | 3-30 Auth | 31+ PRO
                </button>

                <button
                  type="button"
                  onClick={() => applyBatchRange(1, 5, 'always_free')}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900 hover:bg-emerald-100 transition"
                >
                  Уроки 1-5: Free
                </button>

                <button
                  type="button"
                  onClick={() => applyBatchRange(6, 10, 'free_auth')}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 hover:bg-blue-100 transition"
                >
                  Уроки 6-10: Регистрация
                </button>

                <button
                  type="button"
                  onClick={() => applyBatchRange(11, 20, 'telegram_channel')}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-900 hover:bg-sky-100 transition"
                >
                  Уроки 11-20: Канал @ulpana_il
                </button>

                <button
                  type="button"
                  onClick={() => applyBatchRange(21, 100, 'pro_only')}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900 hover:bg-amber-100 transition"
                >
                  Уроки 21+: PRO
                </button>

                <button
                  type="button"
                  onClick={() => applyBatchRange(1, 100, 'always_free')}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-200 transition"
                >
                  Все 100 уроков: Free
                </button>
              </div>
            </div>

            {/* Access Bundles Table */}
            <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-6 shadow-sm flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-pink-100 dark:bg-pink-950/60 text-pink-600 dark:text-pink-400 flex items-center justify-center font-bold">
                    <Gift className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                      <span>Пакеты бессрочного доступа (Access Bundles)</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-100 dark:bg-pink-950/60 text-pink-700 dark:text-pink-300">
                        {bundles.length} пакетов
                      </span>
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Наборы тем и уроков, которые промокод открывает ученикам навсегда (доступ не сгорает даже после окончания периода PRO).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('promos');
                    setIsPromoModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-pink-600 hover:bg-pink-700 text-white transition flex items-center gap-1.5 self-start sm:self-auto shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Создать промокод</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-bold uppercase tracking-wider text-zinc-400 bg-zinc-50/50 dark:bg-zinc-800/30">
                      <th className="px-4 py-3">Пакет</th>
                      <th className="px-4 py-3">Открытый контент</th>
                      <th className="px-4 py-3">Привязанные промокоды</th>
                      <th className="px-4 py-3">Статус</th>
                      <th className="px-4 py-3 text-right">Действие</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {bundles.map((bundle) => {
                      const attachedPromos = promos.filter(
                        (p) =>
                          p.bundleId === bundle.id ||
                          (bundle.id === 'bundle_moms' && ['LATTE_MAMA', 'MOMS', 'TG_MAMA'].includes(p.code))
                      );

                      return (
                        <tr key={bundle.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/20 transition">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              <span className="text-2xl p-2 rounded-2xl bg-zinc-100 dark:bg-zinc-800">
                                {bundle.icon}
                              </span>
                              <div>
                                <div className="font-bold text-xs text-zinc-900 dark:text-zinc-100">
                                  {bundle.name}
                                </div>
                                <div className="text-[11px] text-zinc-400 max-w-sm mt-0.5 line-clamp-2">
                                  {bundle.description}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="flex flex-col gap-1 text-xs">
                              {bundle.unlockedCategories && bundle.unlockedCategories.length > 0 && (
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-zinc-700 dark:text-zinc-300 text-[11px]">Темы:</span>
                                  <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-200 font-medium text-[11px]">
                                    {bundle.unlockedCategories.join(', ')}
                                  </span>
                                </div>
                              )}
                              {bundle.unlockedDecks && bundle.unlockedDecks.length > 0 && (
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-zinc-700 dark:text-zinc-300 text-[11px]">Колоды:</span>
                                  <span className="px-2 py-0.5 rounded-md bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800/50 text-pink-800 dark:text-pink-200 font-medium text-[11px]">
                                    {bundle.unlockedDecks.length} колод
                                  </span>
                                </div>
                              )}
                              {bundle.unlockedLessons && bundle.unlockedLessons.length > 0 ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-zinc-700 dark:text-zinc-300 text-[11px]">Уроки:</span>
                                  <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/50 text-blue-800 dark:text-blue-200 font-medium text-[11px]">
                                    {bundle.unlockedLessons.length === 100
                                      ? 'Все 100 уроков'
                                      : `1–${bundle.unlockedLessons.length} (${bundle.unlockedLessons.length} ур.)`}
                                  </span>
                                </div>
                              ) : (
                                !bundle.unlockedCategories?.length && !bundle.unlockedDecks?.length && (
                                  <span className="text-zinc-400 text-[11px]">Только PRO</span>
                                )
                              )}
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            {attachedPromos.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 max-w-xs">
                                {attachedPromos.map((p) => (
                                  <span
                                    key={p.id || p.code}
                                    className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 font-mono text-[11px] font-bold text-zinc-800 dark:text-zinc-200"
                                    title={p.description || p.code}
                                  >
                                    {p.code}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[11px] text-zinc-400 italic">Нет привязанных кодов</span>
                            )}
                          </td>

                          <td className="px-4 py-3.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                              {bundle.isSystem ? 'Системный' : 'Кастомный'}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setNewPromoBundleId(bundle.id);
                                setNewPromoCustomMode(false);
                                setActiveTab('promos');
                                setIsPromoModalOpen(true);
                              }}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-pink-50 dark:bg-pink-950/40 text-pink-700 dark:text-pink-300 hover:bg-pink-100 dark:hover:bg-pink-900/60 border border-pink-200 dark:border-pink-800/60 transition"
                            >
                              Выпустить код
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Lessons Table with Individual Selectors */}
            <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden flex flex-col">
              {/* Table Toolbar */}
              <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-50">
                    Правила доступа для уроков
                  </h3>
                  <span className="text-xs text-zinc-400">Каталог (100 уроков)</span>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  {/* Filter by Level */}
                  <div className="flex rounded-xl bg-zinc-100 dark:bg-zinc-800 p-1 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => setAccessLevelFilter('all')}
                      className={`px-3 py-1.5 rounded-lg transition ${
                        accessLevelFilter === 'all'
                          ? 'bg-white dark:bg-zinc-700 font-bold shadow-xs text-zinc-900 dark:text-zinc-50'
                          : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      Все
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccessLevelFilter('alef')}
                      className={`px-3 py-1.5 rounded-lg transition ${
                        accessLevelFilter === 'alef'
                          ? 'bg-white dark:bg-zinc-700 font-bold shadow-xs text-zinc-900 dark:text-zinc-50'
                          : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      Алеф (1–50)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccessLevelFilter('bet')}
                      className={`px-3 py-1.5 rounded-lg transition ${
                        accessLevelFilter === 'bet'
                          ? 'bg-white dark:bg-zinc-700 font-bold shadow-xs text-zinc-900 dark:text-zinc-50'
                          : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      Бет (51–100)
                    </button>
                  </div>

                  {/* Search */}
                  <div className="relative flex-1 sm:w-60">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      placeholder="Поиск по уроку..."
                      value={accessSearchQuery}
                      onChange={(e) => setAccessSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-4 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-zinc-50 dark:bg-zinc-800/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase font-semibold sticky top-0 z-10 backdrop-blur-sm">
                    <tr>
                      <th className="px-5 py-3.5 w-16">№</th>
                      <th className="px-5 py-3.5 w-24">Уровень</th>
                      <th className="px-5 py-3.5">Название урока</th>
                      <th className="px-5 py-3.5 w-72">Правило доступа</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {LESSONS_CATALOG.filter((lesson) => {
                      if (accessLevelFilter === 'alef' && lesson.id > 50) return false;
                      if (accessLevelFilter === 'bet' && lesson.id <= 50) return false;
                      if (accessSearchQuery.trim()) {
                        const q = accessSearchQuery.toLowerCase();
                        const matchNum = String(lesson.id) === q || String(lesson.number) === q;
                        const matchRu = lesson.titleRussian.toLowerCase().includes(q);
                        const matchHe = lesson.titleHebrew.includes(q);
                        return matchNum || matchRu || matchHe;
                      }
                      return true;
                    }).map((lesson) => {
                      const currentRule: AccessRequirement =
                        lessonRules[lesson.id] || getDefaultLessonRequirement(lesson.id);

                      return (
                        <tr key={lesson.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition">
                          <td className="px-5 py-3 font-mono font-bold text-xs text-zinc-500">
                            #{lesson.id}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                lesson.id <= 50
                                  ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                  : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {lesson.level.toUpperCase()}
                            </span>
                          </td>
                          <td className="px-5 py-3">
                            <div className="font-semibold text-xs text-zinc-900 dark:text-zinc-100">
                              {lesson.titleRussian}
                            </div>
                            <div className="text-[11px] text-zinc-400 font-hebrew" dir="rtl">
                              {lesson.titleHebrew}
                            </div>
                          </td>
                          <td className="px-5 py-3">
                            <select
                              value={currentRule}
                              onChange={(e) =>
                                handleLessonRuleChange(lesson.id, e.target.value as AccessRequirement)
                              }
                              className={`w-full py-1.5 px-3 rounded-xl text-xs font-bold border transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                                currentRule === 'always_free'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                                  : currentRule === 'free_auth'
                                  ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200'
                                  : currentRule === 'telegram_channel'
                                  ? 'bg-sky-50 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800 text-sky-800 dark:text-sky-200'
                                  : currentRule === 'pro_only'
                                  ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                                  : currentRule === 'pro_or_channel'
                                  ? 'bg-purple-50 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800 text-purple-800 dark:text-purple-200'
                                  : 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200'
                              }`}
                            >
                              <option value="always_free">🟢 Бесплатно для всех</option>
                              <option value="free_auth">🔵 Нужна регистрация</option>
                              <option value="telegram_channel">📱 Канал @ulpana_il</option>
                              <option value="pro_only">👑 Только PRO</option>
                              <option value="pro_or_channel">🟣 PRO или Канал @ulpana_il</option>
                              <option value="pro_and_channel">🔷 PRO + Канал @ulpana_il</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Bottom Sticky Save Bar */}
              <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Не забудьте нажать «Сохранить правила», чтобы изменения вступили в силу.
                </span>
                <button
                  type="button"
                  onClick={handleSaveAccessRules}
                  disabled={accessRulesSaving}
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold text-xs flex items-center gap-2 shadow-sm transition disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{accessRulesSaving ? 'Сохранение...' : 'Сохранить правила'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: MARKETING & CONTENT HUB */}
        {activeTab === 'marketing' && (
          <AdminMarketingHub />
        )}

        {/* TAB 8: AUDIO SENTENCES STUDIO */}
        {activeTab === 'audio' && (
          <AdminAudioSentencesTab />
        )}
      </main>

      {/* MODAL: USER DETAIL PROGRESS CARD */}
      {selectedUserId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white font-bold flex items-center justify-center text-lg">
                  {userDetail?.user.name.charAt(0).toUpperCase() || 'У'}
                </div>
                <div>
                  <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-50">
                    Карточка ученика: {userDetail?.user.name}
                  </h3>
                  <div className="text-xs text-zinc-400">
                    {userDetail?.user.username ? `@${userDetail.user.username}` : userDetail?.user.id}
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  setSelectedUserId(null);
                  setUserDetail(null);
                }}
                className="p-2 rounded-xl text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-6">
              {loadingDetail ? (
                <div className="py-12 text-center text-zinc-400 text-sm animate-pulse">
                  Загрузка данных ученика...
                </div>
              ) : userDetail ? (
                <>
                  {/* Quick Student Stats */}
                  <div className="grid grid-cols-3 gap-3 bg-zinc-50 dark:bg-zinc-800/40 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-center">
                    <div>
                      <div className="text-xs text-zinc-400 font-medium">Статус</div>
                      <div className="text-sm font-bold mt-0.5 text-zinc-900 dark:text-zinc-100">
                        {userDetail.user.subscriptionTier === 'pro' ? '👑 PRO' : 'Бесплатный'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-400 font-medium">Пройдено уроков</div>
                      <div className="text-sm font-bold mt-0.5 text-blue-600 dark:text-blue-400">
                        {userDetail.progress.filter((p) => p.isCompleted).length} / 100
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-400 font-medium">Слов в словаре</div>
                      <div className="text-sm font-bold mt-0.5 text-amber-500">
                        {userDetail.vocabulary.length}
                      </div>
                    </div>
                  </div>

                  {/* Lessons Progress Breakdown */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-3 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      <span>Пройденные уроки и этапы</span>
                    </h4>

                    {userDetail.progress.length === 0 ? (
                      <div className="p-6 rounded-2xl bg-zinc-50 dark:bg-zinc-800/30 text-center text-zinc-400 text-xs">
                        Ученик еще не начал прохождение уроков.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
                        {userDetail.progress.map((p) => {
                          const lesson = getLessonById(p.lessonId);
                          return (
                            <div
                              key={p.lessonId}
                              className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/30 flex items-center justify-between text-xs"
                            >
                              <div>
                                <span className="font-bold text-zinc-900 dark:text-zinc-100">
                                  Урок {p.lessonId}: {lesson?.titleRussian || lesson?.titleRu || 'Урок курса'}
                                </span>
                                <div className="text-[11px] text-zinc-400 mt-0.5">
                                  Этапы: {p.completedTabs.map((t) => getStageTitle(t as any) || t).join(', ') || 'нет данных'}
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <span className="font-bold">{p.score}%</span>
                                {p.isCompleted ? (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 font-bold text-[10px]">
                                    Завершен
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 font-bold text-[10px]">
                                    В процессе
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Vocabulary Added */}
                  {userDetail.vocabulary.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-3 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-amber-500" />
                        <span>Слова в личном словарике ({userDetail.vocabulary.length})</span>
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                        {userDetail.vocabulary.map((w) => {
                          const reps = w.repetitions || 0;
                          const interval = w.interval || 0;
                          return (
                            <div
                              key={w.id}
                              className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/20 flex items-center justify-between text-xs gap-2"
                            >
                              <div className="flex flex-col min-w-0">
                                <span dir="rtl" className="font-hebrew font-bold text-sm text-blue-600 dark:text-blue-400 truncate">
                                  {w.hebrew}
                                </span>
                                <span className="text-zinc-600 dark:text-zinc-400 font-medium truncate">
                                  {w.translation}
                                </span>
                              </div>

                              <div className="shrink-0 text-right">
                                {reps >= 4 ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                                    🟢 Выучено ({interval}д)
                                  </span>
                                ) : reps > 0 ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                                    🔵 В процессе ({reps} повт.)
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                                    ⚪ Новое
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {userDetail?.user.subscriptionTier !== 'pro' ? (
                  <button
                    onClick={() => userDetail && handleSubscriptionAction(userDetail.user.id, 'grant_pro', 30)}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center gap-1 shadow-sm transition"
                  >
                    <span>Выдать PRO на 30 дней</span>
                  </button>
                ) : (
                  <button
                    onClick={() => userDetail && handleSubscriptionAction(userDetail.user.id, 'revoke_pro')}
                    className="px-4 py-2 rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-600 text-xs font-bold transition"
                  >
                    <span>Отозвать PRO</span>
                  </button>
                )}

                {/* Удалить ученика навсегда (кроме администраторов) */}
                {userDetail && !isVipUser(userDetail.user.username, userDetail.user.telegramId, userDetail.user.name) && (
                  <button
                    onClick={() => handleDeleteUser(userDetail.user.id, userDetail.user.name)}
                    disabled={actionLoading === userDetail.user.id}
                    className="px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 font-semibold text-xs flex items-center gap-1.5 transition"
                    title="Удалить пользователя навсегда"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Удалить ученика</span>
                  </button>
                )}
              </div>

              <button
                onClick={() => {
                  setSelectedUserId(null);
                  setUserDetail(null);
                }}
                className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold transition"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
