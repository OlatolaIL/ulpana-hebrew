import type { Pool } from 'pg';
import type { NextRequest } from 'next/server';

export interface ParsedAttribution {
  promo: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
}

function cleanParam(val: string | null | undefined, maxLen = 120): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

/**
 * Извлекает промокод и UTM-метки как из обычного ?search, так и из #hash?...
 * (для обратной совместимости с уже опубликованными ссылками вида /#lesson-8?promo=YT&utm_source=youtube).
 */
export function extractAttributionFromUrl(href: string): ParsedAttribution {
  try {
    const url = new URL(href, 'https://ulpana-hebrew.vercel.app');
    let hashParams: URLSearchParams | null = null;
    if (url.hash && url.hash.includes('?')) {
      const qIdx = url.hash.indexOf('?');
      hashParams = new URLSearchParams(url.hash.slice(qIdx + 1));
    }

    const getParam = (key: string): string | null => {
      return url.searchParams.get(key) || hashParams?.get(key) || null;
    };

    const rawPromo = getParam('promo') || getParam('ref');
    const promo = rawPromo ? rawPromo.trim().toUpperCase().slice(0, 64) || null : null;
    const utmSource = cleanParam(getParam('utm_source'), 64)?.toLowerCase() || null;
    const utmMedium = cleanParam(getParam('utm_medium'), 64)?.toLowerCase() || null;
    const utmCampaign = cleanParam(getParam('utm_campaign'), 120) || null;

    return { promo, utmSource, utmMedium, utmCampaign };
  } catch {
    return { promo: null, utmSource: null, utmMedium: null, utmCampaign: null };
  }
}

/**
 * Сохраняет захваченные промокод и UTM-метки в localStorage и first-party cookies (мост для всех типов OAuth/Telegram входа).
 */
export function persistClientAttribution(attr: ParsedAttribution): void {
  if (typeof window === 'undefined') return;
  const { promo, utmSource, utmMedium, utmCampaign } = attr;

  if (promo) {
    try {
      localStorage.setItem('ulpana_pending_promo', promo);
      localStorage.setItem('ulpana_referral_source', promo);
      localStorage.setItem('ulpana_promo_captured_at', Date.now().toString());
    } catch {}
    document.cookie = `ulpana_promo_ref=${encodeURIComponent(promo)}; Max-Age=604800; Path=/; SameSite=Lax`;
  }

  if (utmSource || utmMedium || utmCampaign || promo) {
    const payload = JSON.stringify({
      s: utmSource || undefined,
      m: utmMedium || undefined,
      c: utmCampaign || undefined,
      r: promo || undefined,
    });
    try {
      if (!localStorage.getItem('ulpana_first_utm')) {
        localStorage.setItem('ulpana_first_utm', payload);
      }
      localStorage.setItem('ulpana_last_utm', payload);
    } catch {}
    document.cookie = `ulpana_utm=${encodeURIComponent(payload)}; Max-Age=2592000; Path=/; SameSite=Lax`;
  }
}

/**
 * Проверка гостевого демо-доступа (1-часовой пропуск на конкретный урок по прямой ссылке из Reels/Shorts/TikTok).
 */
export function hasGuestDemoPassCookie(req: NextRequest, lessonId: number): boolean {
  if (!Number.isInteger(lessonId) || lessonId < 1 || lessonId > 100) return false;
  const raw = req.cookies.get('ulpana_demo_lesson')?.value;
  if (!raw) return false;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed === lessonId;
}

/**
 * Серверная привязка промокода (ulpana_promo_ref) и UTM-источника (ulpana_utm) к пользователю при любом способе входа
 * (Google OAuth, Telegram Widget/MiniApp, Telegram Bot 1-Click Polling, Magic Link).
 */
export async function applyAuthAttributionFromCookies(
  db: Pool,
  req: NextRequest,
  userId: string
): Promise<{ promoPending?: string }> {
  if (!userId) return {};
  let capturedPromo: string | undefined;

  try {
    const promoRefCookie = req.cookies.get('ulpana_promo_ref')?.value;
    if (promoRefCookie) {
      const promoCode = decodeURIComponent(promoRefCookie).trim().toUpperCase().slice(0, 64);
      if (promoCode && /^[A-Z0-9_-]{1,64}$/.test(promoCode)) {
        capturedPromo = promoCode;
        await db.query(
          `UPDATE ulpana_users
           SET promo_pending = $1,
               referral_source = COALESCE(referral_source, $1),
               updated_at = NOW()
           WHERE id = $2 AND (promo_pending IS NULL OR promo_pending = '')`,
          [promoCode, userId]
        );
      }
    }

    const utmCookie = req.cookies.get('ulpana_utm')?.value;
    if (utmCookie) {
      const parsed = JSON.parse(decodeURIComponent(utmCookie)) as {
        s?: string;
        m?: string;
        c?: string;
        r?: string;
      };
      const utmSource = cleanParam(parsed?.s, 64);
      const utmMedium = cleanParam(parsed?.m, 64);
      const utmCampaign = cleanParam(parsed?.c, 120);
      const refSource = cleanParam(parsed?.r, 64) || capturedPromo || null;

      if (utmSource || utmMedium || utmCampaign || refSource) {
        await db.query(
          `UPDATE ulpana_users
           SET utm_source = COALESCE(utm_source, $1),
               utm_medium = COALESCE(utm_medium, $2),
               utm_campaign = COALESCE(utm_campaign, $3),
               referral_source = COALESCE(referral_source, $4)
           WHERE id = $5`,
          [utmSource, utmMedium, utmCampaign, refSource, userId]
        );
      }
    }
  } catch (err) {
    console.warn('[Attribution] Non-fatal cookie attribution warning:', err);
  }

  return { promoPending: capturedPromo };
}
