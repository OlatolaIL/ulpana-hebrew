import crypto from 'crypto';
import { ADMIN_TELEGRAM_IDS } from '@/lib/vipUsers';

export const DEFAULT_ULPANA_TUTOR_BRIDGE_URL = 'https://bridge.olatola.co.il/ulpana-tutor';
const TUTOR_KEY_DOMAIN = 'ulpana-admin-voice-tutor-bridge-v1';

export interface AdminTutorTokenPayload {
  sub: string;
  tg?: number;
  exp: number;
}

/**
 * Вычисляет изолированный 256-битный ключ подписи для моста ИИ-Учителя на Hetzner.
 * Использует ULPANA_TUTOR_SECRET (если задан явно) либо одностороннюю HMAC-деривацию
 * от серверного секрета бота, не раскрывая исходный секрет (R-16).
 */
export function deriveAdminTutorSigningKey(explicitBaseSecret?: string): Buffer {
  const base =
    explicitBaseSecret?.trim() ||
    process.env.ULPANA_TUTOR_SECRET?.trim() ||
    process.env.TELEGRAM_BOT_TOKEN?.trim();

  if (!base || base.length < 16) {
    throw new Error('Tutor signing secret is not configured in server environment');
  }

  return crypto.createHmac('sha256', base).update(TUTOR_KEY_DOMAIN).digest();
}

/**
 * Выпускает короткоживущий HMAC-подписанный токен администратора для прямого
 * голосового соединения браузера с изолированным демоном ulpana-tutor на Hetzner.
 */
export function mintAdminTutorToken(params: {
  userId: string;
  telegramId?: number;
  ttlSeconds?: number;
  explicitBaseSecret?: string;
}): { token: string; expiresAt: number } {
  const { userId, telegramId, ttlSeconds = 7200, explicitBaseSecret } = params;

  const isM2M = userId === 'm2m-admin-radar';
  if (!isM2M && (!telegramId || !ADMIN_TELEGRAM_IDS.includes(Number(telegramId)))) {
    throw new Error('Forbidden: tutor token can only be minted for main admin');
  }

  const clampedTtl = Math.max(60, Math.min(86400, Math.floor(ttlSeconds)));
  const exp = Math.floor(Date.now() / 1000) + clampedTtl;

  const payload: AdminTutorTokenPayload = {
    sub: userId,
    tg: telegramId ? Number(telegramId) : undefined,
    exp,
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signingKey = deriveAdminTutorSigningKey(explicitBaseSecret);
  const sigHex = crypto.createHmac('sha256', signingKey).update(payloadB64).digest('hex');

  return {
    token: `${payloadB64}.${sigHex}`,
    expiresAt: exp * 1000,
  };
}

/**
 * Проверка токена ИИ-Учителя (используется в серверных тестах инвариантов).
 */
export function verifyAdminTutorToken(
  token: string,
  explicitBaseSecret?: string
): AdminTutorTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, sigHex] = parts;
  try {
    const signingKey = deriveAdminTutorSigningKey(explicitBaseSecret);
    const expectedHex = crypto.createHmac('sha256', signingKey).update(payloadB64).digest('hex');
    const a = Buffer.from(expectedHex, 'utf8');
    const b = Buffer.from(sigHex.toLowerCase(), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as AdminTutorTokenPayload;

    const now = Math.floor(Date.now() / 1000);
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < now || parsed.exp > now + 86400) {
      return null;
    }
    const isM2M = parsed.sub === 'm2m-admin-radar';
    if (!isM2M && (!parsed.tg || !ADMIN_TELEGRAM_IDS.includes(Number(parsed.tg)))) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
