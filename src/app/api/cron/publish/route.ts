import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/adminAuth';
import { getDbPool, initDatabase } from '@/lib/db';
import { executePublish, PublishRequestBody } from '@/lib/marketingPublisher';
import { seedPublications } from '@/lib/marketingSeeder';

export const maxDuration = 120;

export async function GET(req: NextRequest) {
  return handleCronPublish(req);
}

export async function POST(req: NextRequest) {
  return handleCronPublish(req);
}

async function handleCronPublish(req: NextRequest) {
  try {
    // 1. Authorization: either valid CRON_SECRET, JWT_SECRET, Vercel cron invocation header, or Admin Session
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET?.trim();
    const jwtSecret = process.env.JWT_SECRET?.trim();
    const isVercelCron = req.headers.get('x-vercel-cron') === '1' || req.headers.get('user-agent')?.includes('vercel-cron');

    let isAuthorized = false;

    if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
      isAuthorized = true;
    } else if (jwtSecret && authHeader === `Bearer ${jwtSecret}`) {
      isAuthorized = true;
    } else if (isVercelCron) {
      isAuthorized = true;
    } else {
      const adminAuth = await verifyAdminRequest(req);
      if (adminAuth.authorized) {
        isAuthorized = true;
      }
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { error: 'Unauthorized: Требуется Bearer токен CRON_SECRET или авторизованная сессия администратора' },
        { status: 401 }
      );
    }

    await initDatabase();
    const db = getDbPool();
    if (!db) {
      return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
    }

    // 1.5 Автоматическая синхронизация расписания в базу данных (автопилот)
    await seedPublications(db);

    // 1.6 Автоматическая разблокировка очереди: упавшие ранее задачи переводятся в failed
    await db.query(`
      UPDATE ulpana_publications
      SET status = 'failed', updated_at = NOW()
      WHERE status = 'scheduled' AND notes LIKE '%[Крон ошибка%'
    `);

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const todayYmd = nowIso.split('T')[0];

    // 2. Query for pending scheduled publications
    const scheduledResult = await db.query(
      `SELECT * FROM ulpana_publications
       WHERE status = 'scheduled'
       ORDER BY scheduled_at ASC NULLS LAST, created_at ASC`
    );

    // 2.1 Точная фильтрация созревших публикаций по реальному времени с балансировкой каналов
    const channelCounts: Record<string, number> = {};
    const dueItems = scheduledResult.rows
      .filter((row) => {
        if (row.scheduled_at) {
          const parsedMs = Date.parse(row.scheduled_at);
          if (!isNaN(parsedMs)) {
            return parsedMs <= nowMs;
          }
        }
        if (row.date) {
          return row.date <= todayYmd;
        }
        return false;
      })
      .filter((row) => {
        // Балансировка каналов: не более 2 задач на платформу за один прогон,
        // чтобы сбой одного канала (например Meta или TikTok) не блокировал остальные
        const ch = row.channel || 'unknown';
        channelCounts[ch] = (channelCounts[ch] || 0) + 1;
        return channelCounts[ch] <= 2;
      })
      .slice(0, 10);

    if (dueItems.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'Нет запланированных публикаций, созревших для выгрузки',
        checkedAt: nowIso,
        processedCount: 0,
        results: [],
      });
    }

    const results = [];

    // 3. Process each due item sequentially
    for (const row of dueItems) {
      const channel = row.channel as 'youtube' | 'telegram' | 'facebook' | 'tiktok' | 'instagram';
      const publishParams: PublishRequestBody = {
        channel,
        publicationId: row.id,
        title: row.title,
        description: row.caption || row.title,
        campaignTitle: row.campaign_title || undefined,
        version: row.version || undefined,
        videoPath: row.video_path || undefined,
        privacy: 'public',
        register: true,
        link: row.full_url_with_promo || undefined,
      };

      try {
        const pubResult = await executePublish(publishParams);
        if (pubResult.success) {
          results.push({
            id: row.id,
            channel: row.channel,
            title: row.title,
            success: true,
            livePostUrl: pubResult.livePostUrl,
          });
        } else {
          // Log error to notes and mark as failed so it does not block future queue items
          const errNote = `[Крон ошибка ${nowIso.slice(0, 16)}]: ${pubResult.error || 'Неизвестная ошибка'}`;
          await db.query(
            `UPDATE ulpana_publications
             SET status = 'failed',
                 notes = CASE
                   WHEN notes IS NULL OR notes = '' THEN $2
                   ELSE notes || E'\n' || $2
                 END,
                 updated_at = NOW()
             WHERE id = $1`,
            [row.id, errNote]
          );

          results.push({
            id: row.id,
            channel: row.channel,
            title: row.title,
            success: false,
            error: pubResult.error,
          });
        }
      } catch (itemErr: any) {
        const errNote = `[Крон исключение ${nowIso.slice(0, 16)}]: ${itemErr.message}`;
        await db.query(
          `UPDATE ulpana_publications
           SET status = 'failed',
               notes = CASE
                 WHEN notes IS NULL OR notes = '' THEN $2
                 ELSE notes || E'\n' || $2
               END,
               updated_at = NOW()
           WHERE id = $1`,
          [row.id, errNote]
        );

        results.push({
          id: row.id,
          channel: row.channel,
          title: row.title,
          success: false,
          error: itemErr.message,
        });
      }
    }

    const successCount = results.filter((r) => r.success).length;
    const failCount = results.filter((r) => !r.success).length;

    return NextResponse.json({
      success: true,
      message: `Обработано: ${results.length}. Успешно: ${successCount}, Ошибок: ${failCount}`,
      checkedAt: nowIso,
      processedCount: results.length,
      successCount,
      failCount,
      results,
    });
  } catch (error: any) {
    console.error('[API Cron Publish] Fatal Error:', error);
    return NextResponse.json(
      { error: `Ошибка выполнения крон-выгрузки: ${error.message}` },
      { status: 500 }
    );
  }
}
