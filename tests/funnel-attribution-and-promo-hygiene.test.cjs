/* eslint-disable @typescript-eslint/no-require-imports */
require('./register.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { NextRequest } = require('next/server');

const {
  resolvePromoBundle,
  resolveStandardTrialPromoSeed,
} = require('../src/lib/promoBundles.ts');
const {
  extractAttributionFromUrl,
  hasGuestDemoPassCookie,
  applyAuthAttributionFromCookies,
} = require('../src/lib/attribution.ts');
const { isLessonAuthRequired } = require('../src/lib/config.ts');
const {
  isActiveProSession,
  hasProStageServerAccess,
} = require('../src/lib/serverAccess.ts');
const sitemap = require('../src/app/sitemap.ts').default;
const robots = require('../src/app/robots.ts').default;

test('Promo Hygiene: public social channel codes grant 30-day trial seed and NEVER unlock eternal bundle_all_free', () => {
  for (const code of ['YT', 'YOUTUBE', 'TG', 'INSTA', 'TIKTOK', 'FB', 'FB_POST', 'ALEF69', 'ULPANA69']) {
    assert.equal(
      resolvePromoBundle(code),
      null,
      `Traffic promo code ${code} must NOT grant lifetime bundle_all_free`
    );
    const seed = resolveStandardTrialPromoSeed(code);
    assert.ok(seed, `Traffic promo code ${code} must have a standard trial seed`);
    assert.equal(seed.daysValid, 30);
  }

  // Thematic Mom campaigns still unlock the 7 Mom decks permanently
  for (const momCode of ['MOMS', 'LATTE_MAMA', 'TG_MAMA']) {
    const bundle = resolvePromoBundle(momCode);
    assert.ok(bundle);
    assert.equal(bundle.id, 'bundle_moms');
  }
});

test('Attribution: extractAttributionFromUrl parses promo and UTM both before and after #hash', () => {
  const fromHash = extractAttributionFromUrl(
    'https://ulpana-hebrew.vercel.app/#lesson-8?promo=YOUTUBE&utm_source=youtube&utm_medium=shorts&utm_campaign=sc-20-security'
  );
  assert.deepEqual(fromHash, {
    promo: 'YOUTUBE',
    utmSource: 'youtube',
    utmMedium: 'shorts',
    utmCampaign: 'sc-20-security',
  });

  const fromQuery = extractAttributionFromUrl(
    'https://ulpana-hebrew.vercel.app/lessons/10/call?ref=tiktok&utm_source=TikTok&utm_medium=video&utm_campaign=courier'
  );
  assert.deepEqual(fromQuery, {
    promo: 'TIKTOK',
    utmSource: 'tiktok',
    utmMedium: 'video',
    utmCampaign: 'courier',
  });
});

test('Guest Deep-Link Demo Pass: allows only the exact deep-linked lesson without relaxing general guest wall', () => {
  assert.equal(isLessonAuthRequired(1, false, null), false);
  assert.equal(isLessonAuthRequired(2, false, null), false);
  assert.equal(isLessonAuthRequired(8, false, null), true);
  assert.equal(isLessonAuthRequired(8, false, 8), false, 'Exact deep-linked demo lesson is unlocked for guest');
  assert.equal(isLessonAuthRequired(9, false, 8), true, 'Other lessons 3+ still require login');

  const reqWithPass = new NextRequest('http://localhost/api/ai/phone', {
    headers: { cookie: 'ulpana_demo_lesson=8' },
  });
  assert.equal(hasGuestDemoPassCookie(reqWithPass, 8), true);
  assert.equal(hasGuestDemoPassCookie(reqWithPass, 9), false);
});

test('applyAuthAttributionFromCookies persists promo_pending and first-touch UTM on login (including Telegram bot login)', async () => {
  const queries = [];
  const mockDb = {
    query: async (sql, params) => {
      queries.push({ sql, params });
      return { rowCount: 1, rows: [] };
    },
  };
  const utmPayload = encodeURIComponent(
    JSON.stringify({ s: 'youtube', m: 'shorts', c: 'lesson_08', r: 'YT' })
  );
  const req = new NextRequest('http://localhost/api/auth/telegram/token?token=ulp_poll_00', {
    headers: { cookie: `ulpana_promo_ref=YT; ulpana_utm=${utmPayload}` },
  });

  const res = await applyAuthAttributionFromCookies(mockDb, req, 'tg_12345');
  assert.equal(res.promoPending, 'YT');
  assert.equal(queries.length, 2);
  assert.deepEqual(queries[0].params, ['YT', 'tg_12345']);
  assert.deepEqual(queries[1].params, ['youtube', 'shorts', 'lesson_08', 'YT', 'tg_12345']);
});

test('Server Access Guard: rejects expired PRO JWT cookies and respects admin / beta / promo bundle access', () => {
  const expiredPro = {
    id: 'u1',
    name: 'Test',
    subscriptionTier: 'pro',
    subscriptionExpiresAt: Date.now() - 60_000,
  };
  const activePro = {
    id: 'u2',
    name: 'Test',
    subscriptionTier: 'pro',
    subscriptionExpiresAt: Date.now() + 3_600_000,
  };
  const adminSession = {
    id: 'u3',
    name: 'Admin',
    subscriptionTier: 'admin',
    subscriptionExpiresAt: null,
  };

  assert.equal(isActiveProSession(expiredPro), false);
  assert.equal(isActiveProSession(activePro), true);
  assert.equal(isActiveProSession(adminSession), true);

  // Beta open -> all stages free
  assert.equal(hasProStageServerAccess(15, expiredPro, true), true);
  // Beta closed -> lessons 3+ require active PRO (expired JWT rejected!), lessons 1-2 remain free
  assert.equal(hasProStageServerAccess(2, expiredPro, false), true);
  assert.equal(hasProStageServerAccess(15, expiredPro, false), false);
  assert.equal(hasProStageServerAccess(15, activePro, false), true);
  assert.equal(hasProStageServerAccess(15, adminSession, false), true);
});

test('SEO: sitemap covers 200+ lessons, dialogues, and decks; robots protects /admin and /api/', () => {
  const entries = sitemap();
  assert.ok(Array.isArray(entries) && entries.length >= 215, `Expected >=215 sitemap URLs, got ${entries.length}`);
  assert.ok(entries.some((e) => e.url.endsWith('/lesson/1')));
  assert.ok(entries.some((e) => e.url.endsWith('/lesson/100')));
  assert.ok(entries.some((e) => e.url.endsWith('/dialogues/1')));
  assert.ok(entries.some((e) => e.url.includes('/decks/')));

  const r = robots();
  const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
  assert.ok(rule.disallow.includes('/admin'));
  assert.ok(rule.disallow.includes('/api/'));
});
