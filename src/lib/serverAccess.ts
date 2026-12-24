import type { Pool } from 'pg';
import type { UserSession } from '@/types';
import { IS_EARLY_ACCESS_FREE } from './config';
import { isLessonPromoFree } from './permissions';

let cachedBetaFlag: { value: boolean; expiresAt: number } | null = null;

/**
 * Единый серверный источник истины для флага открытой беты (isEarlyAccessFree).
 * Читает настройку из таблицы ulpana_access_rules (управляемой в /admin) с кэшем 15 сек
 * и безопасным фолбэком на IS_EARLY_ACCESS_FREE из config.ts.
 */
export async function getServerEarlyAccessFree(db: Pool | null): Promise<boolean> {
  if (!db) return IS_EARLY_ACCESS_FREE;
  const now = Date.now();
  if (cachedBetaFlag && cachedBetaFlag.expiresAt > now) {
    return cachedBetaFlag.value;
  }
  try {
    const res = await db.query(
      'SELECT rules_json FROM ulpana_access_rules WHERE id = $1',
      ['content_access']
    );
    if (res.rows.length > 0 && typeof res.rows[0].rules_json?.isEarlyAccessFree === 'boolean') {
      const val = Boolean(res.rows[0].rules_json.isEarlyAccessFree);
      cachedBetaFlag = { value: val, expiresAt: now + 15_000 };
      return val;
    }
  } catch {
    // Fallback to config constant if DB table is not initialized yet
  }
  cachedBetaFlag = { value: IS_EARLY_ACCESS_FREE, expiresAt: now + 15_000 };
  return IS_EARLY_ACCESS_FREE;
}

export function invalidateServerEarlyAccessCache(): void {
  cachedBetaFlag = null;
}

/**
 * Строгая серверная проверка активного PRO/Admin-статуса с учётом реального срока истечения subscriptionExpiresAt
 * (защита от устаревшей 30-дневной JWT-куки).
 */
export function isActiveProSession(session: UserSession | null | undefined): boolean {
  if (!session) return false;
  if (session.subscriptionTier === 'admin') return true;
  if (session.subscriptionTier !== 'pro') return false;
  if (session.subscriptionExpiresAt && Number(session.subscriptionExpiresAt) <= Date.now()) {
    return false;
  }
  return true;
}

/**
 * Проверка доступа к PRO-этапам ИИ (звонок, диалог, проверка эссе для уроков 3–100) при выключенной бете.
 */
export function hasProStageServerAccess(
  lessonNumber: number,
  session: UserSession | null | undefined,
  isEarlyAccessFree: boolean
): boolean {
  if (isEarlyAccessFree) return true;
  if (lessonNumber <= 2) return true;
  if (isActiveProSession(session)) return true;
  if (session && isLessonPromoFree(lessonNumber, null, session)) return true;
  return false;
}
