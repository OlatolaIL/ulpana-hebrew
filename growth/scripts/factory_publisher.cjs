/**
 * Единый диспетчер автопостинга материалов фабрики в соцсети
 * («Ульпан Алеф» • Growth Engine)
 * 
 * Поддерживаемые сети:
 *   - Facebook (видео 1:1 + Zero-Link протокол в первом комментарии)
 *   - Telegram (@ulpana_il: видео 1:1 + HTML-пост + inline-кнопка)
 * 
 * Использование:
 *   node growth/scripts/factory_publisher.cjs --id=sc-01-kindergarten --preview
 *   node growth/scripts/factory_publisher.cjs --id=sc-01-kindergarten --send
 *   node growth/scripts/factory_publisher.cjs --id=sc-01-kindergarten --network=facebook --send
 *   node growth/scripts/factory_publisher.cjs --id=sc-01-kindergarten --network=telegram --send
 */

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.resolve(__dirname, '../../');
const SCENARIOS_PATH = path.resolve(ROOT, 'growth/data/factory_scenarios_20.json');
const CAMPAIGNS_DIR = path.resolve(ROOT, 'growth/output/campaigns');
const PUBLICATIONS_PATH = path.resolve(ROOT, 'growth/data/publications.json');
const SYNC_SCRIPT = path.resolve(ROOT, 'scripts/sync_marketing_publications_ts.cjs');

// Загрузка переменных окружения
try {
  if (fs.existsSync(path.resolve(ROOT, '.env.local'))) {
    process.loadEnvFile(path.resolve(ROOT, '.env.local'));
  }
} catch (e) {
  try {
    const content = fs.readFileSync(path.resolve(ROOT, '.env.local'), 'utf8');
    content.split('\n').forEach(line => {
      const match = line.match(/^\s*([\w_]+)\s*=\s*(.*)?\s*$/);
      if (match) process.env[match[1]] = match[2] ? match[2].trim() : '';
    });
  } catch {}
}

const FB_PAGE_ID = process.env.FB_PAGE_ID?.trim();
const FB_ACCESS_TOKEN = process.env.META_ACCESS_TOKEN?.trim();
const TG_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN?.trim();
const TG_DEFAULT_CHAT = '@ulpana_il';

function registerPublicationEntry(entry) {
  try {
    let pubs = [];
    if (fs.existsSync(PUBLICATIONS_PATH)) {
      pubs = JSON.parse(fs.readFileSync(PUBLICATIONS_PATH, 'utf8'));
    }
    const existingIdx = pubs.findIndex(p => p.id === entry.id);
    if (existingIdx >= 0) {
      const existing = pubs[existingIdx];
      const preserveStatus = (existing.status === 'scheduled' || existing.status === 'published') && entry.status === 'ready';
      const statusToUse = preserveStatus ? existing.status : (entry.status || existing.status);
      const scheduledAtToUse = entry.scheduledAt || existing.scheduledAt;
      pubs[existingIdx] = {
        ...existing,
        ...entry,
        status: statusToUse,
        scheduledAt: scheduledAtToUse,
        updatedAt: new Date().toISOString()
      };
    } else {
      pubs.unshift({ ...entry, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    }
    fs.writeFileSync(PUBLICATIONS_PATH, JSON.stringify(pubs, null, 2), 'utf8');
    console.log(`   📝 Запись внесена в publications.json (ID: ${entry.id})`);

    // Синхронизация с src/data/marketingPublicationsData.ts
    if (fs.existsSync(SYNC_SCRIPT)) {
      cp.execSync(`node "${SYNC_SCRIPT}"`, { stdio: 'ignore' });
      console.log(`   🔄 Синхронизировано с src/data/marketingPublicationsData.ts`);
    }
  } catch (err) {
    console.warn(`   ⚠️ Ошибка синхронизации реестра:`, err.message);
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function formatTelegramPhotoCaption(sc) {
  const header = `<b>${sc.badge}</b>\n\n${sc.subtitle ? `${sc.subtitle}\n\n` : ''}`;
  const footer = `\n🎧 <b>Озвучка носителем — в 4 аудио ниже ⬇️</b>`;
  
  let phrasesBlock = sc.phrases.map(ph => {
    const cleanBadge = ph.badge ? ph.badge.replace(/^\d+️⃣\s*/, '') : '';
    return `${ph.num}️⃣ <b>${cleanBadge}:</b>\n<code>${ph.he}</code>\n<i>${ph.trans}</i>\n— ${ph.ru.replace(/^«|»$/g, '')}`;
  }).join('\n\n');

  let full = header + phrasesBlock + footer;
  if (full.length > 1024) {
    phrasesBlock = sc.phrases.map(ph => {
      const cleanBadge = ph.badge ? ph.badge.replace(/^\d+️⃣\s*/, '') : '';
      return `${ph.num}️⃣ <b>${cleanBadge}:</b>\n<code>${ph.he}</code>\n<i>${ph.trans}</i>`;
    }).join('\n\n');
    full = header + phrasesBlock + footer;
  }
  return full;
}

function ensureOggVoiceFile(mp3Path, oggPath) {
  if (fs.existsSync(oggPath)) return oggPath;
  if (!fs.existsSync(mp3Path)) return null;
  try {
    cp.execSync(`ffmpeg -y -i "${mp3Path}" -c:a libopus -b:a 32k "${oggPath}"`, { stdio: 'ignore' });
    if (fs.existsSync(oggPath)) return oggPath;
  } catch (err) {
    console.warn(`   ⚠️ Не удалось конвертировать в OGG Opus, используем MP3:`, err.message);
  }
  return mp3Path;
}

async function sendTelegramPhoto(chatId, imageFile, caption, markup) {
  const form = new FormData();
  form.append('chat_id', chatId);
  const buf = fs.readFileSync(imageFile);
  form.append('photo', new Blob([buf], { type: 'image/png' }), path.basename(imageFile));
  if (caption) {
    form.append('caption', caption);
    form.append('parse_mode', 'HTML');
  }
  if (markup) {
    form.append('reply_markup', JSON.stringify(markup));
  }
  const res = await fetch(`https://api.telegram.org/bot${TG_BOT_TOKEN}/sendPhoto`, {
    method: 'POST',
    body: form
  });
  return res.json();
}

async function sendTelegramVoice(chatId, voiceFile, caption) {
  const form = new FormData();
  form.append('chat_id', chatId);
  const buf = fs.readFileSync(voiceFile);
  const isOgg = voiceFile.endsWith('.ogg');
  form.append('voice', new Blob([buf], { type: isOgg ? 'audio/ogg' : 'audio/mpeg' }), path.basename(voiceFile));
  if (caption) {
    form.append('caption', caption);
    form.append('parse_mode', 'HTML');
  }
  const res = await fetch(`https://api.telegram.org/bot${TG_BOT_TOKEN}/sendVoice`, {
    method: 'POST',
    body: form
  });
  return res.json();
}

async function publishToFacebook(scenario, campaignDir, isSend = false) {
  // Стандарт Facebook Reels (R-29): полноэкранный вертикальный формат 9:16
  const verticalVideo = path.resolve(campaignDir, 'video_vertical_1080x1920.mp4');
  const squareVideo = path.resolve(campaignDir, 'video_square_1080x1080.mp4');
  const videoFile = fs.existsSync(verticalVideo) ? verticalVideo : squareVideo;
  const postFile = path.resolve(campaignDir, 'post_facebook.txt');

  if (!fs.existsSync(videoFile)) throw new Error(`Видеофайл не найден: ${videoFile}`);
  if (!fs.existsSync(postFile)) throw new Error(`Текст поста не найден: ${postFile}`);

  const rawPostText = fs.readFileSync(postFile, 'utf8').trim();
  const directLinkLine = `\n\n👉 Интерактивный тренажёр живой речи (30 дней бесплатно по промокоду FB_POST):\nhttps://ulpana-hebrew.vercel.app/#lesson-${scenario.lessonRef}?promo=FB_POST&utm_source=facebook&utm_medium=video&utm_campaign=${scenario.id}`;
  const postText = rawPostText.includes('ulpana-hebrew.vercel.app') ? rawPostText : (rawPostText + directLinkLine);

  console.log(`\n-------------------------------------------------------------`);
  console.log(`📘 FACEBOOK REELS (9:16): ${scenario.topic}`);
  console.log(`-------------------------------------------------------------`);
  console.log(`🎥 Видео: ${path.basename(videoFile)} (${(fs.statSync(videoFile).size / 1024 / 1024).toFixed(2)} MB)`);
  console.log(`📄 Текст со ссылкой в описании: ${postText.slice(0, 160).replace(/\n/g, ' ')}...`);

  if (!isSend) {
    console.log(`👀 Dry-run режим. Отправка пропущена.`);
    return { ok: true, dryRun: true };
  }

  if (!FB_PAGE_ID || !FB_ACCESS_TOKEN) {
    throw new Error('FB_PAGE_ID или META_ACCESS_TOKEN отсутствуют в .env.local');
  }

  console.log(`🚀 Отправка видео на страницу Facebook (${FB_PAGE_ID})...`);
  const formData = new FormData();
  formData.append('access_token', FB_ACCESS_TOKEN);
  formData.append('title', `${scenario.badge}: 4 фразы на иврите`);
  formData.append('description', postText);
  const buffer = fs.readFileSync(videoFile);
  formData.append('source', new Blob([buffer], { type: 'video/mp4' }), path.basename(videoFile));

  const res = await fetch(`https://graph.facebook.com/v26.0/${encodeURIComponent(FB_PAGE_ID)}/videos`, {
    method: 'POST',
    body: formData
  });

  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook API error: ${data.error ? data.error.message : JSON.stringify(data)}`);
  }

  const videoId = data.id;
  const liveUrl = `https://www.facebook.com/${videoId}`;
  console.log(`✅ Видео опубликовано в Facebook: ${liveUrl}`);

  registerPublicationEntry({
    id: `pub-fb-${scenario.id}`,
    date: new Date().toISOString().split('T')[0],
    channel: 'facebook',
    channelAccount: 'Ulpana - Иврит без паники',
    format: 'video',
    title: `${scenario.badge}: 4 фразы на иврите`,
    targetDeepLink: `/lesson/${scenario.lessonRef}`,
    promoCode: 'FB_POST',
    fullUrlWithPromo: `https://ulpana-hebrew.vercel.app/#lesson-${scenario.lessonRef}?promo=FB_POST&utm_source=facebook&utm_medium=video&utm_campaign=${scenario.id}`,
    livePostUrl: liveUrl,
    status: 'published',
    notes: `Автопостинг из фабрики: ${scenario.topic} (прямая ссылка в описании)`
  });

  return { ok: true, liveUrl, videoId };
}

async function publishToTelegram(scenario, campaignDir, isSend = false) {
  // Утверждённый стандарт R-29: Серия из 5 сообщений (1 фотопост + 4 голосовых)
  const coverPhoto = path.resolve(campaignDir, 'slides_square/slide_1.png');
  const fallbackPhoto = path.resolve(ROOT, 'public/images/marketing/latte_mama_kindergarten.jpg');
  const photoToSend = fs.existsSync(coverPhoto) ? coverPhoto : fallbackPhoto;

  if (!fs.existsSync(photoToSend)) throw new Error(`Фото-обложка не найдена: ${coverPhoto}`);

  const captionText = formatTelegramPhotoCaption(scenario);
  const btnUrl = `https://ulpana-hebrew.vercel.app/#lesson-${scenario.lessonRef}?promo=TG&utm_source=telegram&utm_medium=channel&utm_campaign=${scenario.id}`;
  const inlineMarkup = {
    inline_keyboard: [[{ text: '👉 Начать практику (промокод TG)', url: btnUrl }]]
  };

  console.log(`\n-------------------------------------------------------------`);
  console.log(`✈️ TELEGRAM: СЕРИЯ ИЗ 5 СООБЩЕНИЙ (R-29) -> ${TG_DEFAULT_CHAT}`);
  console.log(`   Тема: ${scenario.topic}`);
  console.log(`-------------------------------------------------------------`);
  console.log(`📸 Фото-обложка: ${photoToSend}`);
  console.log(`📏 Длина подписи к фото: ${captionText.length} символов (лимит TG: 1024)`);
  console.log(`🔘 Кнопка: [Начать практику (промокод TG)] -> ${btnUrl}`);
  console.log(`🎤 Голосовых сообщений в серии: ${scenario.phrases.length} (чистый иврит без диктора)`);

  if (!isSend) {
    console.log(`👀 Dry-run режим. Отправка серии пропущена.`);
    return { ok: true, dryRun: true };
  }

  if (!TG_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN отсутствует в .env.local');
  }

  // 1/5: Главный фотопост
  console.log(`📸 1/5. Отправка главного фото-поста...`);
  const photoRes = await sendTelegramPhoto(TG_DEFAULT_CHAT, photoToSend, captionText, inlineMarkup);
  if (!photoRes.ok) {
    throw new Error(`Telegram API sendPhoto error: ${photoRes.description || JSON.stringify(photoRes)}`);
  }
  const mainMsgId = photoRes.result.message_id;
  const channelName = TG_DEFAULT_CHAT.replace('@', '');
  const liveUrl = `https://t.me/${channelName}/${mainMsgId}`;
  console.log(`   ✅ Главный фото-пост опубликован! ID: ${mainMsgId} -> ${liveUrl}`);

  // Пауза 1.2 сек между сообщениями для строгого порядка отображения
  await sleep(1200);

  // 2..5: 4 отдельных голосовых сообщения
  const audioDir = path.resolve(ROOT, 'public/audio/factory');
  for (let i = 0; i < scenario.phrases.length; i++) {
    const ph = scenario.phrases[i];
    const phraseNum = i + 1;
    const mp3File = path.resolve(audioDir, `${scenario.id}_p${phraseNum}.mp3`);
    const oggFile = path.resolve(audioDir, `${scenario.id}_p${phraseNum}.ogg`);

    const voiceFile = ensureOggVoiceFile(mp3File, oggFile);
    if (!voiceFile || !fs.existsSync(voiceFile)) {
      console.warn(`   ⚠️ Аудиофайл не найден для фразы #${phraseNum}: ${mp3File}`);
      continue;
    }

    const cleanBadge = ph.badge ? ph.badge.replace(/^\d+️⃣\s*/, '') : '';
    const voiceCaption = `${ph.num}️⃣ <b>${cleanBadge}:</b>\n<code>${ph.he}</code>\n<i>${ph.trans}</i>`;

    console.log(`🎤 ${phraseNum + 1}/5. Отправка голосового #${phraseNum} (${path.basename(voiceFile)})...`);
    const voiceRes = await sendTelegramVoice(TG_DEFAULT_CHAT, voiceFile, voiceCaption);
    if (!voiceRes.ok) {
      console.error(`   ❌ Ошибка отправки голосового #${phraseNum}:`, voiceRes.description || voiceRes);
    } else {
      console.log(`   ✅ Голосовое #${phraseNum} опубликовано! ID: ${voiceRes.result.message_id}`);
    }

    if (i < scenario.phrases.length - 1) {
      await sleep(1200);
    }
  }

  registerPublicationEntry({
    id: `pub-tg-${scenario.id}`,
    date: new Date().toISOString().split('T')[0],
    channel: 'telegram',
    channelAccount: '@ulpana_il',
    format: 'series',
    title: `${scenario.badge}: Серия (фото + 4 аудио)`,
    targetDeepLink: `/lesson/${scenario.lessonRef}`,
    promoCode: 'TG',
    fullUrlWithPromo: btnUrl,
    livePostUrl: liveUrl,
    status: 'published',
    notes: `Серия по стандарту R-29: 1 фото-пост + 4 голосовых (${scenario.topic})`
  });

  return { ok: true, liveUrl, messageId: mainMsgId };
}

async function registerOtherPlatforms(scenario, campaignDir) {
  // Instagram package
  registerPublicationEntry({
    id: `pub-ig-${scenario.id}`,
    date: new Date().toISOString().split('T')[0],
    channel: 'instagram',
    channelAccount: 'Instagram @ulpana_alef',
    format: 'carousel',
    title: `${scenario.badge}: 4 фразы на иврите`,
    targetDeepLink: `/lesson/${scenario.lessonRef}`,
    promoCode: 'INSTA',
    fullUrlWithPromo: `https://ulpana-hebrew.vercel.app/#lesson-${scenario.lessonRef}?promo=INSTA&utm_source=instagram&utm_medium=carousel&utm_campaign=${scenario.id}`,
    livePostUrl: '',
    status: 'ready',
    notes: `Карусель 5 слайдов 1:1 + Reel 9:16 + текст в growth/output/campaigns/${scenario.id}/`
  });

  // YouTube Shorts package
  registerPublicationEntry({
    id: `pub-yt-${scenario.id}`,
    date: new Date().toISOString().split('T')[0],
    channel: 'youtube',
    channelAccount: 'Ульпан Алеф',
    format: 'short_video',
    title: `${scenario.titleLine1} ${scenario.titleLine2} | Иврит без паники`,
    targetDeepLink: `/lesson/${scenario.lessonRef}`,
    promoCode: 'YOUTUBE',
    fullUrlWithPromo: `https://ulpana-hebrew.vercel.app/#lesson-${scenario.lessonRef}?promo=YOUTUBE&utm_source=youtube&utm_medium=shorts&utm_campaign=${scenario.id}`,
    livePostUrl: '',
    status: 'ready',
    notes: `Вертикальное видео 9:16 + текст с таймкодами в growth/output/campaigns/${scenario.id}/`
  });

  // TikTok package
  registerPublicationEntry({
    id: `pub-tt-${scenario.id}`,
    date: new Date().toISOString().split('T')[0],
    channel: 'tiktok',
    channelAccount: 'TikTok @ulpana_alef',
    format: 'short_video',
    title: `${scenario.titleLine1} ${scenario.titleLine2} 🇮🇱`,
    targetDeepLink: `/lesson/${scenario.lessonRef}`,
    promoCode: 'TIKTOK',
    fullUrlWithPromo: `https://ulpana-hebrew.vercel.app/#lesson-${scenario.lessonRef}?promo=TIKTOK&utm_source=tiktok&utm_medium=short&utm_campaign=${scenario.id}`,
    livePostUrl: '',
    status: 'ready',
    notes: `Вертикальное видео 9:16 в growth/output/campaigns/${scenario.id}/`
  });
}

async function main() {
  const args = process.argv.slice(2);
  const targetId = args.find(a => a.startsWith('--id='))?.split('=')[1] || 'sc-01-kindergarten';
  const network = args.find(a => a.startsWith('--network='))?.split('=')[1] || 'both';
  const isSend = args.includes('--send');

  const scenarios = JSON.parse(fs.readFileSync(SCENARIOS_PATH, 'utf8'));
  const sc = scenarios.find(s => s.id === targetId);
  if (!sc) throw new Error(`Сценарий ${targetId} не найден в каталоге!`);

  const campaignDir = path.resolve(CAMPAIGNS_DIR, sc.id);
  if (!fs.existsSync(campaignDir)) {
    throw new Error(`Директория кампании ${campaignDir} не найдена! Сначала запустите фабрику: node growth/scripts/factory_engine.mjs --id=${sc.id}`);
  }

  console.log(`\n=============================================================`);
  console.log(`📡 ДИСПЕТЧЕР ПУБЛИКАЦИИ: ${sc.id} («${sc.topic}»)`);
  console.log(`   Режим: ${isSend ? '🚀 БОЕВАЯ ОТПРАВКА' : '👀 DRY RUN (ПРЕДПРОСМОТР)'}`);
  console.log(`   Сети: ${network}`);
  console.log(`=============================================================`);

  if (network === 'facebook' || network === 'both') {
    await publishToFacebook(sc, campaignDir, isSend);
  }

  if (network === 'telegram' || network === 'both') {
    await publishToTelegram(sc, campaignDir, isSend);
  }

  // Также регистрируем статус готовности для других платформ (Instagram, YouTube, TikTok)
  registerOtherPlatforms(sc, campaignDir);

  console.log(`\n🎉 ДИСПЕТЧЕР ЗАВЕРШИЛ РАБОТУ ДЛЯ ${sc.id}\n`);
}

main().catch(err => {
  console.error('\n❌ Ошибка диспетчера публикации:', err.message);
  process.exit(1);
});
