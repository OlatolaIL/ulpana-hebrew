const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('Admin Voice Tutor: strict admin-only token minting and signature verification (including personal ID 368679851)', async () => {
  const vipSrc = fs.readFileSync(path.join(ROOT, 'src/lib/vipUsers.ts'), 'utf8');
  assert.match(vipSrc, /368679851,\s*\/\/\s*Personal Telegram ID/);
  assert.doesNotMatch(vipSrc, /5287355805/);

  // Dynamically load TS module via tsx or test source invariants + pure crypto equivalence
  const authSrc = fs.readFileSync(path.join(ROOT, 'src/lib/adminTutorAuth.ts'), 'utf8');
  const routeSrc = fs.readFileSync(
    path.join(ROOT, 'src/app/api/admin/tutor/token/route.ts'),
    'utf8'
  );

  // 1. Route must guard via verifyAdminRequest and never cache tokens
  assert.match(routeSrc, /verifyAdminRequest\(req\)/);
  assert.match(routeSrc, /'Cache-Control':\s*'no-store'/);

  // 2. Minting must enforce ADMIN_TELEGRAM_IDS
  assert.match(authSrc, /ADMIN_TELEGRAM_IDS\.includes\(Number\(telegramId\)\)/);
  assert.match(authSrc, /crypto\.timingSafeEqual/);

  // 3. R-16: No hardcoded secrets
  assert.doesNotMatch(authSrc, /\d{8,10}:[A-Za-z0-9_-]{30,}/);
  assert.doesNotMatch(routeSrc, /\d{8,10}:[A-Za-z0-9_-]{30,}/);
});

test('Admin Voice Tutor UI: complies with isMainAdmin gating, R-17 speechRate, R-20 tokenizeText, and R-24 studio audio', () => {
  const modalSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/AdminVoiceTutorModal.tsx'),
    'utf8'
  );
  const pageSrc = fs.readFileSync(path.join(ROOT, 'src/app/page.tsx'), 'utf8');
  const navbarSrc = fs.readFileSync(path.join(ROOT, 'src/components/Navbar.tsx'), 'utf8');

  // 1. Strict admin-only visibility in Navbar, Home page, and Modal itself
  assert.match(modalSrc, /const isAdmin = isMainAdmin\(userProfile\)/);
  assert.match(modalSrc, /if \(!isOpen \|\| !isAdmin\) return null/);
  assert.match(pageSrc, /isMainAdmin\(profile\) && \(\s*<AdminVoiceTutorModal/);
  assert.match(navbarSrc, /const isAdmin = isMainAdmin\(userProfile\)/);
  assert.match(navbarSrc, /\{isAdmin && onOpenAdminTutor && \(/);

  // 2. R-17: Every speakHebrew call passes rate from userProfile, and showNikkud / showTranscription / fontStyle are respected
  const speakCalls = modalSrc.match(/speakHebrew\([\s\S]*?\}\)/g) || [];
  assert.ok(speakCalls.length >= 2, 'Expected speakHebrew fallback and replay calls');
  for (const call of speakCalls) {
    assert.match(call, /rate:\s*(?:profileRef\.current|userProfile)\.speechRate/);
  }
  assert.match(modalSrc, /userProfile\.showNikkud/);
  assert.match(modalSrc, /userProfile\.showTranscription/);
  assert.match(modalSrc, /userProfile\.fontStyle/);

  // 3. R-20: Displayed Hebrew phrases are tokenized and open WordLookupModal
  assert.match(modalSrc, /tokenizeText\(renderedHebrew\)/);
  assert.match(modalSrc, /<WordLookupModal/);

  // 4. R-24: Curated studio audio checked before neural/browser TTS
  assert.match(modalSrc, /getStudioAudioForWord/);
  assert.match(modalSrc, /getCuratedSentenceAudio/);

  // 5. R-12: No inline style={{}} props in AdminVoiceTutorModal
  assert.doesNotMatch(modalSrc, /style=\{\{/);
});

test('WAV Encoder: produces valid 16kHz 16-bit mono RIFF WAVE headers', () => {
  const wavSrc = fs.readFileSync(path.join(ROOT, 'src/lib/wavEncoder.ts'), 'utf8');
  assert.match(wavSrc, /writeAscii\(0,\s*'RIFF'\)/);
  assert.match(wavSrc, /writeAscii\(8,\s*'WAVE'\)/);
  assert.match(wavSrc, /targetSampleRate:\s*number\s*=\s*16000/);
  assert.match(wavSrc, /type:\s*'audio\/wav'/);
});

test('Free Unlimited Neural TTS & Fast Variant 1 Pipeline: AvriNeural Hebrew, Hetzner RUAccent+Silero Russian, 800ms VAD, and synchronous speakRussian', () => {
  const edgeSrc = fs.readFileSync(path.join(ROOT, 'src/lib/edgeNeuralTts.ts'), 'utf8');
  const ttsRouteSrc = fs.readFileSync(
    path.join(ROOT, 'src/app/api/admin/tutor/tts/route.ts'),
    'utf8'
  );
  const modalSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/AdminVoiceTutorModal.tsx'),
    'utf8'
  );
  const speechSrc = fs.readFileSync(path.join(ROOT, 'src/lib/speech.ts'), 'utf8');

  // 1. Sec-MS-GEC v2 Chromium 143 + Azure Speech F0 REST primary + parallel fresh-WS Edge fallback (no serial WarmEdgeTtsChannel queue, no Brian for Hebrew!)
  assert.match(edgeSrc, /const CHROMIUM_FULL_VERSION = '143\.0\.3650\.75'/);
  assert.match(edgeSrc, /const SEC_MS_GEC_VERSION = `2-\$\{CHROMIUM_FULL_VERSION\}`/);
  assert.match(edgeSrc, /PRIMARY_HE_TUTOR_VOICE[\s\S]*?he-IL,\s*AvriNeural/);
  assert.match(edgeSrc, /PRIMARY_RU_TUTOR_VOICE[\s\S]*?ru-RU,\s*DmitryNeural/);
  assert.match(edgeSrc, /export async function synthesizeAzureSpeechMp3/);
  assert.match(edgeSrc, /function runFreshEdgeWsOnce/);
  assert.doesNotMatch(edgeSrc, /class WarmEdgeTtsChannel/);
  assert.match(edgeSrc, /prosodyRate = lang === 'ru' \? '-6%' : '-12%'/);
  assert.match(edgeSrc, /cleanedForList\.replace\(\/\\s\*\[,\/·\]\\s\*\/g,\s*'\. '\)/);

  // 2. /api/admin/tutor/tts uses parallel Promise.all synthesis (audio/mpeg) protected by verifyAdminRequest
  assert.match(ttsRouteSrc, /verifyAdminRequest\(req\)/);
  assert.match(ttsRouteSrc, /synthesizeEdgeNeuralMp3/);
  assert.match(ttsRouteSrc, /Promise\.all\(/);
  assert.match(ttsRouteSrc, /'Content-Type':\s*'audio\/mpeg'/);
  assert.doesNotMatch(ttsRouteSrc, /gemini-2\.5-flash-preview-tts/);

  // 3. Unified Azure F0 MP3 + studio manifests preload (sentences + dialogues) + 5-Stage Pedagogy:
  assert.match(modalSrc, /combinedAudioBase64/);
  assert.match(modalSrc, /loadSentenceManifest\(\)/);
  assert.match(modalSrc, /\/audio\/dialogues\/manifest\.json/);
  assert.match(modalSrc, /silenceStartMsRef\.current >= 1350/);
  assert.match(modalSrc, /0\.90 \* ctx\.sampleRate/);
  assert.match(modalSrc, /speechStartThreshold = Math\.max\(-44,\s*Math\.min\(-34/);
  assert.match(modalSrc, /firstSegmentTts:\s*true/);
  assert.match(modalSrc, /secondaryAudioRef/);
  assert.match(modalSrc, /makeProgressiveChunks/);
  assert.match(modalSrc, /JSON\.stringify\(\{\s*batch:\s*chunk\s*\}\)/);
  assert.match(modalSrc, /HEBREW_LETTER_TO_RU/);
  assert.match(modalSrc, /activePlaybackCancelRef/);
  assert.match(modalSrc, /echoGuardUntilRef/);
  assert.match(modalSrc, /isTaskPhrasePause \? 350 : 0/);
  assert.match(modalSrc, /bargeThresholdDb = Math\.max\(-27,\s*Math\.min\(-21/);
  assert.match(modalSrc, /consecutiveBargeFramesRef\.current >= 6/);
  assert.match(edgeSrc, /timeoutMs = 4000,\s*maxRetries = 1/);
  assert.match(ttsRouteSrc, /timeoutMs:\s*3800,\s*maxRetries:\s*1/);
  assert.match(modalSrc, /'1\. Теория'/);
  assert.match(modalSrc, /'2\. Учить слова'/);
  assert.match(modalSrc, /act\.type === 'mark_card_srs'/);

  // 4. FlashcardTrainer integration: admin-only button in TrainerHeader + preloadAdminRussianSpeech in FlashcardTrainer/ComplexDrillMode
  const trainerHeaderSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/FlashcardTrainer/TrainerHeader.tsx'),
    'utf8'
  );
  const trainerSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/FlashcardTrainer/FlashcardTrainer.tsx'),
    'utf8'
  );
  assert.match(trainerHeaderSrc, /isAdmin && onOpenAdminTutor && \(/);
  assert.match(trainerHeaderSrc, /С учителем Аври/);
  assert.match(trainerSrc, /preloadAdminRussianSpeech/);
  assert.match(speechSrc, /export function preloadAdminRussianSpeech/);

  // 5. speakRussian calls window.speechSynthesis.speak(utterance) synchronously at 10% slower comfortable pace (0.86),
  //    and AdminVoiceTutorModal splits mixed ru+he segments into dedicated he segments instead of stripping Hebrew
  assert.match(modalSrc, /expandedSegments\.push\(\{\s*lang:\s*'he',\s*text:\s*pTrim\s*\}\)/);
  assert.match(speechSrc, /utterance\.rate = options\.rate \?\? 0\.86/);
  const speakRuIdx = speechSrc.indexOf('export function speakRussian');
  assert.ok(speakRuIdx !== -1, 'speakRussian must exist');
  const speakRuBody = speechSrc.slice(speakRuIdx, speakRuIdx + 5500);
  assert.doesNotMatch(speakRuBody, /},\s*15\)/);
});
