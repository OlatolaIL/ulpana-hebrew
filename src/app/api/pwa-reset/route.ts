import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Сервисная страница гарантированного сброса кэша PWA / Service Worker на мобильных устройствах.
 * Находится под /api/*, поэтому даже старый Service Worker (ulpana-hebrew-v4) пропускает её напрямую в сеть.
 */
export async function GET() {
  const html = `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Обновление Ульпаны</title>
  <style>
    body {
      margin: 0;
      min-height: 100dvh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #09090b;
      color: #fafafa;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 20px;
      box-sizing: border-box;
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: #18181b;
      border: 1px solid #27272a;
      border-radius: 24px;
      padding: 24px;
      box-shadow: 0 20px 40px rgba(0,0,0,0.5);
      text-align: center;
    }
    h1 { font-size: 18px; margin: 0 0 10px; }
    .status {
      font-size: 13px;
      color: #a1a1aa;
      line-height: 1.5;
      margin-bottom: 16px;
      word-break: break-word;
    }
    .acct {
      background: #27272a;
      border-radius: 14px;
      padding: 12px;
      font-size: 13px;
      margin-bottom: 18px;
      line-height: 1.5;
    }
    .ok { color: #34d399; font-weight: 700; }
    .warn { color: #fbbf24; font-weight: 700; }
    .btn {
      display: block;
      width: 100%;
      box-sizing: border-box;
      padding: 14px 16px;
      border-radius: 14px;
      font-size: 14px;
      font-weight: 700;
      text-decoration: none;
      margin-top: 10px;
      border: none;
      cursor: pointer;
    }
    .btn-primary { background: #10b981; color: #052e16; }
    .btn-secondary { background: #27272a; color: #e4e4e7; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Обновление мобильной версии</h1>
    <div id="sw-status" class="status">Очищаю старый кэш приложения...</div>
    <div id="acct-box" class="acct">Проверяю текущий аккаунт...</div>
    <a id="btn-tutor" class="btn btn-primary" href="/?fresh=1#tutor">Открыть ИИ-Учителя Аври</a>
    <a id="btn-map" class="btn btn-secondary" href="/?fresh=1#map">Перейти на главный экран уроков</a>
  </div>
  <script>
    (async function() {
      var ts = Date.now();
      document.getElementById('btn-tutor').href = '/?_fresh=' + ts + '#tutor';
      document.getElementById('btn-map').href = '/?_fresh=' + ts + '#map';
      var swEl = document.getElementById('sw-status');
      var acctEl = document.getElementById('acct-box');
      try {
        var unregCount = 0;
        if ('serviceWorker' in navigator) {
          var regs = await navigator.serviceWorker.getRegistrations();
          for (var i = 0; i < regs.length; i++) {
            await regs[i].unregister();
            unregCount++;
          }
        }
        var cacheCount = 0;
        if ('caches' in window) {
          var keys = await caches.keys();
          for (var j = 0; j < keys.length; j++) {
            await caches.delete(keys[j]);
            cacheCount++;
          }
        }
        swEl.textContent = 'Старый кэш очищен (воркеров: ' + unregCount + ', кэшей: ' + cacheCount + ').';
      } catch (e) {
        swEl.textContent = 'Кэш сброшен.';
      }

      function esc(s) {
        return String(s || '').replace(/[&<>"']/g, function(c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
      }

      try {
        var r = await fetch('/api/auth/me?_t=' + Date.now(), { cache: 'no-store' });
        var d = await r.json();
        if (d && d.authenticated && d.user) {
          var u = d.user;
          var tgId = Number(u.telegramId || (typeof u.id === 'string' && u.id.indexOf('tg_') === 0 ? u.id.slice(3) : 0));
          var adminIds = [8903218603, 5287355805, 8215851];
          var isAdm = adminIds.indexOf(tgId) !== -1 || u.subscriptionTier === 'admin';
          acctEl.innerHTML =
            '<div>Вход: <b>' + esc(u.name) + '</b> ' + (u.username ? '(@' + esc(u.username) + ')' : '') + '</div>' +
            '<div>ID: <code>' + esc(u.telegramId || u.id || 'нет') + '</code></div>' +
            '<div class="' + (isAdm ? 'ok' : 'warn') + '">' +
            (isAdm ? 'Доступ к ИИ-Учителю: АКТИВЕН' : 'Для этого ID доступ учителя не включён (пришлите ID выше)') +
            '</div>';
        } else {
          acctEl.innerHTML = '<div class="warn">В этом браузере вход ещё не выполнен (Гость). Перейдите на главный экран и нажмите «Войти через Telegram».</div>';
        }
      } catch (err) {
        acctEl.textContent = 'Не удалось проверить профиль.';
      }
    })();
  </script>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}
