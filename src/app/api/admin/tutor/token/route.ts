import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/adminAuth';
import {
  DEFAULT_ULPANA_TUTOR_BRIDGE_URL,
  mintAdminTutorToken,
} from '@/lib/adminTutorAuth';

export const dynamic = 'force-dynamic';

/**
 * Выдача короткоживущего токена для голосового ИИ-Учителя на Hetzner.
 * Строго только для главного администратора (@osa_il / ADMIN_TELEGRAM_IDS).
 */
export async function POST(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.authorized || !auth.session) {
    return NextResponse.json(
      { ok: false, error: auth.error || 'Forbidden' },
      {
        status: auth.status || 403,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }

  try {
    const { token, expiresAt } = mintAdminTutorToken({
      userId: auth.session.id,
      telegramId: auth.session.telegramId,
      ttlSeconds: 7200,
    });

    const bridgeUrl = (
      process.env.ULPANA_TUTOR_BRIDGE_URL?.trim() || DEFAULT_ULPANA_TUTOR_BRIDGE_URL
    ).replace(/\/+$/, '');

    return NextResponse.json(
      {
        ok: true,
        bridgeUrl,
        token,
        expiresAt,
      },
      {
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch (error) {
    console.error('[admin/tutor/token] Failed to mint tutor token:', error);
    return NextResponse.json(
      { ok: false, error: 'Tutor bridge credentials are not configured' },
      {
        status: 500,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }
}

export async function GET(req: NextRequest) {
  return POST(req);
}
