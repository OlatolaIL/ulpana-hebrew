/**
 * Скрипт ступенчатой догоняющей публикации пропущенных видео на YouTube с интервалом
 * 
 * Использование:
 *   node growth/scripts/staggered_catchup_youtube.cjs --status            # Просмотр статуса очереди
 *   node growth/scripts/staggered_catchup_youtube.cjs --preview           # Расчёт расписания (Dry Run)
 *   node growth/scripts/staggered_catchup_youtube.cjs --one               # Опубликовать только следующее видео из очереди
 *   node growth/scripts/staggered_catchup_youtube.cjs --run --interval=120 # Запуск автономного цикла с шагом в 120 минут
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');

const ROOT = path.resolve(__dirname, '../../');
const PUBS_PATH = path.join(ROOT, 'growth/data/publications.json');
const SYNC_TS_SCRIPT = path.join(ROOT, 'scripts/sync_marketing_publications_ts.cjs');
const LOGS_DIR = path.join(ROOT, 'growth/logs');
const LOG_FILE = path.join(LOGS_DIR, 'youtube_catchup.log');
const LOCAL_FACTORY_MAIN = 'C:/Users/azrie/.codex/Ulpana2/growth/video-factory/production-additional-100/handoff/new100/main';

// Целевые 4 ролика за 22 и 23 октября 2026 г. в хронологическом порядке
const MISSED_PUB_IDS = [
  'pub-yt-ulp-0127', // 22.10 13:30 - Диалог (Утренний распорядок)
  'pub-yt-ulp-0015', // 22.10 18:30 - Глагол (לבוא)
  'pub-yt-ulp-0128', // 23.10 13:30 - Диалог (Вечерний распорядок)
  'pub-yt-ulp-0016'  // 23.10 18:30 - Глагол (לעשות)
];

// Загрузка переменных окружения
try {
  const envPath = path.join(ROOT, '.env.local');
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    raw.split('\n').forEach(line => {
      const match = line.match(/^\s*([\w_]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        process.env[match[1]] = (match[2] || '').trim().replace(/^["']|["']$/g, '');
      }
    });
  }
} catch (e) {
  console.warn('Не удалось загрузить .env.local:', e.message);
}

const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();
const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN?.trim();

function log(msg) {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] ${msg}`;
  console.log(line);
  try {
    if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, line + '\n', 'utf8');
  } catch (_) {}
}

const args = process.argv.slice(2);
const isStatus = args.includes('--status');
const isPreview = args.includes('--preview') || args.includes('--dry-run');
const isOne = args.includes('--one');
const isRun = args.includes('--run');

const intervalArg = args.find(a => a.startsWith('--interval='));
const intervalMinutes = intervalArg ? parseInt(intervalArg.split('=')[1], 10) : 120;

async function getAccessToken() {
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Отсутствуют учетные данные YouTube API в .env.local');
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    })
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`Ошибка обновления токена: ${data.error_description || JSON.stringify(data)}`);
  }
  return data.access_token;
}

async function resolveVideoFile(pub) {
  const idMatch = pub.id.match(/ulp-(\d{4})/i);
  if (idMatch) {
    const epNum = idMatch[1];
    const epFolder = `ULP-${epNum}`;
    const localMp4 = path.join(LOCAL_FACTORY_MAIN, epFolder, `${epFolder}.mp4`);
    if (fs.existsSync(localMp4)) {
      return { path: localMp4, isTemp: false };
    }
  }

  if (pub.videoPath && (pub.videoPath.startsWith('http://') || pub.videoPath.startsWith('https://'))) {
    const tempPath = path.join(os.tmpdir(), `ulp_yt_${pub.id}_${Date.now()}.mp4`);
    log(`📥 Скачивание видео с CDN: ${pub.videoPath}...`);
    const res = await fetch(pub.videoPath);
    if (!res.ok) throw new Error(`Ошибка загрузки видео с CDN HTTP ${res.status}`);
    const buffer = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(tempPath, buffer);
    return { path: tempPath, isTemp: true };
  }

  if (pub.videoPath && fs.existsSync(pub.videoPath)) {
    return { path: pub.videoPath, isTemp: false };
  }

  return null;
}

async function uploadSingleVideo(pub) {
  log(`🚀 Запуск публикации видео: ${pub.id} («${pub.title}»)...`);
  
  const videoObj = await resolveVideoFile(pub);
  if (!videoObj || !fs.existsSync(videoObj.path)) {
    throw new Error(`Видеофайл не найден для публикации ${pub.id}`);
  }

  try {
    const accessToken = await getAccessToken();
    const stats = fs.statSync(videoObj.path);
    const ext = path.extname(videoObj.path).toLowerCase();
    const mimeType = ext === '.webm' ? 'video/webm' : 'video/mp4';

    let title = pub.title;
    if (!title.includes('#Shorts') && title.length + 8 <= 100) {
      title = `${title} #Shorts`;
    }

    let description = pub.caption || pub.title;
    if (pub.fullUrlWithPromo && !description.includes('ulpana-hebrew.vercel.app')) {
      description += `\n\n👉 Тренируйтесь в приложении «Ульпан Алеф»:\n${pub.fullUrlWithPromo}`;
    }

    const metadata = {
      snippet: {
        title,
        description,
        tags: ['Shorts', 'иврит', 'ульпан', 'израиль', 'ульпан алеф', 'разговорный иврит'],
        categoryId: '27'
      },
      status: {
        privacyStatus: 'public',
        selfDeclaredMadeForKids: false
      }
    };

    log(`📡 Инициализация Resumable Upload в YouTube Data API v3...`);
    const initRes = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': stats.size.toString(),
          'X-Upload-Content-Type': mimeType
        },
        body: JSON.stringify(metadata)
      }
    );

    if (!initRes.ok) {
      const errText = await initRes.text();
      if (initRes.status === 403 && errText.includes('quotaExceeded')) {
        throw new Error(`QUOTA_EXCEEDED: Исчерпана суточная квота YouTube Data API v3 (10 000 единиц). Квота сбросится в 10:00 утра IL.`);
      }
      throw new Error(`YouTube API init upload error (${initRes.status}): ${errText}`);
    }

    const uploadUrl = initRes.headers.get('location');
    if (!uploadUrl) throw new Error('YouTube API не вернул Location header');

    log(`📡 Передача видеопотока (${(stats.size / 1024 / 1024).toFixed(2)} MB)...`);
    const videoBuffer = fs.readFileSync(videoObj.path);
    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Length': videoBuffer.length.toString(),
        'Content-Type': mimeType
      },
      body: videoBuffer
    });

    const videoData = await uploadRes.json();
    if (!uploadRes.ok || !videoData.id) {
      throw new Error(`YouTube API upload error: ${JSON.stringify(videoData)}`);
    }

    const liveUrl = `https://www.youtube.com/shorts/${videoData.id}`;
    log(`🎉 Успешно опубликовано на YouTube Shorts: ${liveUrl}`);

    // Обновляем реестр publications.json
    const pubs = JSON.parse(fs.readFileSync(PUBS_PATH, 'utf8'));
    const idx = pubs.findIndex(p => p.id === pub.id);
    if (idx !== -1) {
      pubs[idx].status = 'published';
      pubs[idx].livePostUrl = liveUrl;
      pubs[idx].updatedAt = new Date().toISOString();
      fs.writeFileSync(PUBS_PATH, JSON.stringify(pubs, null, 2), 'utf8');
      log(`💾 Обновлен статус в publications.json`);
    }

    // Синхронизируем marketingPublicationsData.ts
    try {
      cp.execSync(`node "${SYNC_TS_SCRIPT}"`, { stdio: 'pipe' });
      log(`🔄 marketingPublicationsData.ts успешно синхронизирован`);
    } catch (syncErr) {
      log(`⚠️ Ошибка синхронизации TS: ${syncErr.message}`);
    }

    return liveUrl;
  } finally {
    if (videoObj.isTemp && fs.existsSync(videoObj.path)) {
      try { fs.unlinkSync(videoObj.path); } catch (_) {}
    }
  }
}

async function main() {
  if (!fs.existsSync(PUBS_PATH)) {
    console.error('Файл publications.json не найден');
    process.exit(1);
  }

  const pubs = JSON.parse(fs.readFileSync(PUBS_PATH, 'utf8'));
  const queue = MISSED_PUB_IDS.map(id => pubs.find(p => p.id === id)).filter(Boolean);

  if (isStatus || (!isPreview && !isOne && !isRun)) {
    console.log('=============================================================================');
    console.log('📋 СТАТУС ОЧЕРЕДИ ДОГОНЯЮЩИХ ПУБЛИКАЦИЙ YOUTUBE (13-14 ОКТЯБРЯ)');
    console.log('=============================================================================');
    queue.forEach((p, idx) => {
      const statusIcon = p.status === 'published' ? '✅ Опубликован' : '⏳ В очереди (scheduled)';
      console.log(`${idx + 1}. [${p.id}] ${p.date} ${p.scheduledAt ? p.scheduledAt.slice(11, 16) : ''}`);
      console.log(`   Название: ${p.title}`);
      console.log(`   Статус:   ${statusIcon}`);
      if (p.livePostUrl) console.log(`   Ссылка:   ${p.livePostUrl}`);
      console.log('');
    });
    const pendingCount = queue.filter(p => p.status !== 'published').length;
    console.log(`Итого: ожидают публикации ${pendingCount} из ${queue.length} роликов.`);
    console.log('Для запуска предпросмотра расписания: node growth/scripts/staggered_catchup_youtube.cjs --preview');
    console.log('Для публикации 1-го ролика:           node growth/scripts/staggered_catchup_youtube.cjs --one');
    console.log('Для автономного запуска по таймеру:   node growth/scripts/staggered_catchup_youtube.cjs --run --interval=120');
    return;
  }

  if (isPreview) {
    console.log('=============================================================================');
    console.log(`⏱ ПЛАН СТУПЕНЧАТОЙ ПУБЛИКАЦИИ С ИНТЕРВАЛОМ ${intervalMinutes} МИНУТ`);
    console.log('=============================================================================');
    let plannedTime = new Date();
    queue.forEach((p, idx) => {
      const timeStr = plannedTime.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      const isAlready = p.status === 'published';
      console.log(`${idx + 1}. ${isAlready ? '[УЖЕ ОПУБЛИКОВАН]' : `~${timeStr}`} [${p.id}]`);
      console.log(`   ${p.title}`);
      console.log(`   Оригинал: ${p.date} ${p.scheduledAt ? p.scheduledAt.slice(11, 16) : ''}`);
      console.log(`   Формат:   Shorts (YouTube Data API v3) | Квота: 1 600 units`);
      console.log('');
      if (!isAlready) {
        plannedTime = new Date(plannedTime.getTime() + intervalMinutes * 60 * 1000);
      }
    });
    return;
  }

  const pending = queue.filter(p => p.status !== 'published');
  if (pending.length === 0) {
    log('🎉 Все 6 пропущенных роликов уже успешно опубликованы на YouTube!');
    return;
  }

  if (isOne) {
    const nextItem = pending[0];
    log(`🎯 Выполняется публикация одного следующего ролика: ${nextItem.id}`);
    try {
      const url = await uploadSingleVideo(nextItem);
      log(`✅ Успех: ${url}`);
    } catch (err) {
      log(`❌ Ошибка публикации ${nextItem.id}: ${err.message}`);
      process.exit(1);
    }
    return;
  }

  if (isRun) {
    log(`🚀 Старт непрерывного цикла публикации с шагом ${intervalMinutes} мин. Ожидают: ${pending.length}`);
    for (let i = 0; i < pending.length; i++) {
      const item = pending[i];
      try {
        log(`\n--- Шаг ${i + 1}/${pending.length}: ${item.id} ---`);
        await uploadSingleVideo(item);
      } catch (err) {
        log(`❌ Ошибка на шаге ${i + 1} (${item.id}): ${err.message}`);
        if (err.message.includes('QUOTA_EXCEEDED')) {
          log('🛑 Остановка очереди до обновления суточной квоты YouTube API.');
          break;
        }
      }

      if (i < pending.length - 1) {
        log(`⏳ Ожидание ${intervalMinutes} минут перед следующим роликом (${pending[i + 1].id})...`);
        await new Promise(resolve => setTimeout(resolve, intervalMinutes * 60 * 1000));
      }
    }
    log('🏁 Цикл публикаций завершён.');
  }
}

main().catch(err => {
  log(`Критическая ошибка: ${err.message}`);
  process.exit(1);
});
