/**
 * Прямой серверный клиент Microsoft Edge Neural TTS (протокол Sec-MS-GEC v2, Chromium 143)
 * с переиспользованием тёплого IPv4 WebSocket-соединения (как в нативном браузере Edge ReadAloud).
 *
 * Обеспечивает 100% бесплатную, безлимитную и однородную по тембру (R-28) живую мужскую озвучку учителя Аври:
 *   - Основной единый голос для русского И иврита:
 *     Microsoft Server Speech Text to Speech Voice (en-US, BrianMultilingualNeural) (♂)
 *   - Резервные нейросетевые мужские голоса при повторе:
 *     he -> Microsoft Server Speech Text to Speech Voice (he-IL, AvriNeural)
 *     ru -> Microsoft Server Speech Text to Speech Voice (en-US, AndrewMultilingualNeural)
 */

import crypto from 'crypto';
interface WsLike {
  readonly readyState: number;
  send(data: string | Buffer): void;
  close(): void;
  removeAllListeners(): void;
  on(event: 'open' | 'close', listener: () => void): this;
  on(event: 'error', listener: (err: Error) => void): this;
  on(event: 'message', listener: (data: Buffer | ArrayBuffer | Buffer[], isBinary: boolean) => void): this;
}
interface WsConstructor {
  readonly OPEN: number;
  new (
    address: string,
    options?: {
      family?: number;
      handshakeTimeout?: number;
      headers?: Record<string, string>;
    }
  ): WsLike;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const WebSocket = require('ws') as WsConstructor;

const BASE_URL = 'speech.platform.bing.com/consumer/speech/synthesize/readaloud';
const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_FULL_VERSION = '143.0.3650.75';
const CHROMIUM_MAJOR = '143';
const SEC_MS_GEC_VERSION = `2-${CHROMIUM_FULL_VERSION}`;
const WIN_EPOCH = BigInt(11644473600);
const MASK32 = BigInt(0xffffffff);

export const PRIMARY_HE_TUTOR_VOICE =
  'Microsoft Server Speech Text to Speech Voice (he-IL, AvriNeural)';
export const UNIFIED_TUTOR_VOICE =
  'Microsoft Server Speech Text to Speech Voice (en-US, BrianMultilingualNeural)';
const FALLBACK_RU_VOICE =
  'Microsoft Server Speech Text to Speech Voice (en-US, AndrewMultilingualNeural)';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const SHA256_INITIAL: bigint[] = [
  BigInt(0x6a09e667), BigInt(0xbb67ae85), BigInt(0x3c6ef372), BigInt(0xa54ff53a),
  BigInt(0x510e527f), BigInt(0x9b05688c), BigInt(0x1f83d9ab), BigInt(0x5be0cd19),
];
const SHA256_STATE: bigint[] = [
  BigInt(0xfd9fbea2), BigInt(0x91243ce7), BigInt(0xbe499094), BigInt(0xcd2e1e0a),
  BigInt(0x6c006f49), BigInt(0x04bd35ab), BigInt(0xfeb0a7e4), BigInt(0x03effbd2),
];
const SHA256_SCHEDULE: bigint[] = [
  BigInt(0xeb24bf9e), BigInt(0x1558691f), BigInt(0xa0c09ee2), BigInt(0x0cfa32ba),
  BigInt(0xa622ee8c), BigInt(0xd1dd9491), BigInt(0xc0dd25a0), BigInt(0xf9e70ab6),
  BigInt(0xf0c31573), BigInt(0x7058ce4e), BigInt(0x7188e606), BigInt(0x00e5ab33),
  BigInt(0xd258b060), BigInt(0x72766564),
];
const SHA256_ROUND_CONSTANTS: bigint[] = [
  BigInt(0x428a2f98), BigInt(0x71374491), BigInt(0xb5c0fbcf), BigInt(0xe9b5dba5), BigInt(0x3956c25b), BigInt(0x59f111f1), BigInt(0x923f82a4), BigInt(0xab1c5ed5),
  BigInt(0xd807aa98), BigInt(0x12835b01), BigInt(0x243185be), BigInt(0x550c7dc3), BigInt(0x72be5d74), BigInt(0x80deb1fe), BigInt(0x9bdc06a7), BigInt(0xc19bf174),
  BigInt(0xe49b69c1), BigInt(0xefbe4786), BigInt(0x0fc19dc6), BigInt(0x240ca1cc), BigInt(0x2de92c6f), BigInt(0x4a7484aa), BigInt(0x5cb0a9dc), BigInt(0x76f988da),
  BigInt(0x983e5152), BigInt(0xa831c66d), BigInt(0xb00327c8), BigInt(0xbf597fc7), BigInt(0xc6e00bf3), BigInt(0xd5a79147), BigInt(0x06ca6351), BigInt(0x14292967),
  BigInt(0x27b70a85), BigInt(0x2e1b2138), BigInt(0x4d2c6dfc), BigInt(0x53380d13), BigInt(0x650a7354), BigInt(0x766a0abb), BigInt(0x81c2c92e), BigInt(0x92722c85),
  BigInt(0xa2bfe8a1), BigInt(0xa81a664b), BigInt(0xc24b8b70), BigInt(0xc76c51a3), BigInt(0xd192e819), BigInt(0xd6990624), BigInt(0xf40e3585), BigInt(0x106aa070),
  BigInt(0x19a4c116), BigInt(0x1e376c08), BigInt(0x2748774c), BigInt(0x34b0bcb5), BigInt(0x391c0cb3), BigInt(0x4ed8aa4a), BigInt(0x5b9cca4f), BigInt(0x682e6ff3),
  BigInt(0x748f82ee), BigInt(0x78a5636f), BigInt(0x84c87814), BigInt(0x8cc70208), BigInt(0x90befffa), BigInt(0xa4506ceb), BigInt(0xbef9a3f7), BigInt(0xc67178f2),
];
const SHA256_ADJUSTMENT = BigInt(0xc9dc06a7);
const SHA256_BLOCK_CONSTANTS: bigint[] = [
  ...SHA256_ROUND_CONSTANTS.slice(0, 14),
  SHA256_ADJUSTMENT,
  ...SHA256_ROUND_CONSTANTS.slice(15),
];
const SHA256_SIGMA0_ADJ = BigInt(0x059c0b80);
const SHA256_SIGMA1_ADJ = BigInt(0x000b92c0);

const CS64_COEFFICIENTS: Array<[bigint, bigint]> = [
  [BigInt(0xe82e91b1), BigInt(0xb32700d0)],
  [BigInt(0x44de24c6), BigInt(0x88dff51d)],
  [BigInt(0x3beb65bc), BigInt(0x29514038)],
  [BigInt(0xc89c5933), BigInt(0xb328cbdf)],
  [BigInt(0x8d1ec211), BigInt(0xd405b4d5)],
  [BigInt(0x314ef5d5), BigInt(0x26e55f3c)],
  [BigInt(0xe92491b1), BigInt(0x607801c6)],
  [BigInt(0xf0a5b9d5), BigInt(0x82b2c1fb)],
  [BigInt(0x06064cf3), BigInt(0xfa51a3da)],
  [BigInt(0xda79fa60), BigInt(0x207cc464)],
  [BigInt(0xbed20560), BigInt(0x3c3c74f3)],
  [BigInt(0x89f9c9f8), BigInt(0xd2d14b61)],
  [BigInt(0x35fa38c6), BigInt(0xbb04a2c1)],
  [BigInt(0xcb49e3c6), BigInt(0xc5626167)],
];
const CS64_FACTOR = BigInt(0x82893933);
const CS64_ADJ0 = BigInt(0xf2f90b1a);
const CS64_ADJ1 = BigInt(0x0b1a0000);

function rol16(v: bigint): bigint {
  const x = v & MASK32;
  return ((x << BigInt(16)) | (x >> BigInt(16))) & MASK32;
}

function sigma0(v: bigint): bigint {
  const x = v & MASK32;
  return ((x >> BigInt(7)) ^ (x << BigInt(25)) ^ (x >> BigInt(18)) ^ (x << BigInt(14)) ^ (x >> BigInt(3))) & MASK32;
}

function sigma1(v: bigint): bigint {
  const x = v & MASK32;
  return ((x >> BigInt(17)) ^ (x << BigInt(15)) ^ (x >> BigInt(19)) ^ (x << BigInt(13)) ^ (x >> BigInt(10))) & MASK32;
}

function rotr(x: bigint, n: bigint): bigint {
  const v = x & MASK32;
  return ((v >> n) | (v << (BigInt(32) - n))) & MASK32;
}

function sha256Rounds(state: bigint[], words: bigint[], firstRound: number = 0): bigint[] {
  let [a, b, c, d, e, f, g, h] = state;
  const constants = firstRound === 14 ? SHA256_BLOCK_CONSTANTS : SHA256_ROUND_CONSTANTS;
  for (let i = firstRound; i < 64; i++) {
    const s1 = rotr(e, BigInt(6)) ^ rotr(e, BigInt(11)) ^ rotr(e, BigInt(25));
    const ch = (e & f) ^ ((~e & MASK32) & g);
    const t1 = (h + s1 + ch + constants[i] + words[i]) & MASK32;
    const s0 = rotr(a, BigInt(2)) ^ rotr(a, BigInt(13)) ^ rotr(a, BigInt(22));
    const maj = (a & b) ^ (a & c) ^ (b & c);
    const t2 = (s0 + maj) & MASK32;
    h = g;
    g = f;
    f = e;
    e = (d + t1) & MASK32;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) & MASK32;
  }
  return [a, b, c, d, e, f, g, h];
}

function expandSchedule(words: bigint[], firstWord: number = 16): void {
  for (let i = firstWord; i < 64; i++) {
    words.push((sigma1(words[i - 2]) + words[i - 7] + sigma0(words[i - 15]) + words[i - 16]) & MASK32);
  }
}

function sha256Init(data7: Buffer): bigint[] {
  const words: bigint[] = new Array(14).fill(BigInt(0));
  words.push(BigInt(((data7[0] << 16) | (data7[1] << 8) | data7[2]) >>> 0));
  words.push(BigInt(data7.readUInt32BE(3)));
  for (let i = 16; i < 30; i++) {
    let val = SHA256_SCHEDULE[i - 16];
    if (i - 2 >= 14) {
      val += i === 16 ? (sigma1(words[i - 2]) ^ SHA256_SIGMA1_ADJ) : sigma1(words[i - 2]);
    }
    if (i - 7 >= 14) val += words[i - 7];
    if (i - 15 >= 14) {
      val += i === 29 ? (sigma0(words[i - 15]) ^ SHA256_SIGMA0_ADJ) : sigma0(words[i - 15]);
    }
    words.push(val & MASK32);
  }
  words.push(
    (sigma1(words[28]) + words[23] + sigma0(words[15]) + words[14] + SHA256_ADJUSTMENT - SHA256_ROUND_CONSTANTS[14]) &
      MASK32
  );
  expandSchedule(words, 31);
  const working = sha256Rounds(SHA256_STATE, words, 14);
  return SHA256_INITIAL.map((x, idx) => (x + working[idx]) & MASK32);
}

function sha256Digest(data: Buffer): Buffer {
  const length = 57 + data.length;
  const padZeroCount = (((55 - length) % 64) + 64) % 64;
  const tail = data.subarray(7);
  const lenBuf = Buffer.alloc(8);
  lenBuf.writeBigUInt64BE(BigInt(length * 8), 0);
  const padded = Buffer.concat([tail, Buffer.from([0x80]), Buffer.alloc(padZeroCount), lenBuf]);

  let state = sha256Init(data.subarray(0, 7));
  for (let off = 0; off < padded.length; off += 64) {
    const words: bigint[] = [];
    for (let j = 0; j < 16; j++) {
      words.push(BigInt(padded.readUInt32BE(off + j * 4)));
    }
    expandSchedule(words, 16);
    const working = sha256Rounds(state, words, 0);
    state = state.map((x, idx) => (x + working[idx]) & MASK32);
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 8; i++) {
    out.writeUInt32BE(Number(state[i]), i * 4);
  }
  return out;
}

function wordsLe4Even(data: Buffer): bigint[] {
  const rem = (4 - (data.length % 4)) % 4;
  const padded = rem ? Buffer.concat([data, Buffer.alloc(rem)]) : data;
  const words: bigint[] = [];
  for (let off = 0; off < padded.length; off += 4) {
    words.push(BigInt(padded.readUInt32LE(off)));
  }
  if (words.length % 2 === 1) words.push(BigInt(0));
  return words;
}

function cs64Digest(data: Buffer, digest: Buffer): [bigint, bigint] {
  const keyA = BigInt(digest.readUInt32LE(0)) | BigInt(1);
  const keyB = BigInt(digest.readUInt32LE(4)) | BigInt(1);
  const factors: [bigint, bigint] = [(keyA * CS64_FACTOR) & MASK32, (keyB * CS64_FACTOR) & MASK32];
  const terms: bigint[] = CS64_COEFFICIENTS.map(([coeff], idx) => (coeff * factors[idx % 2]) & MASK32);
  const offsets: bigint[] = CS64_COEFFICIENTS.map(([, off]) => off);

  const inputWords = wordsLe4Even(Buffer.concat([Buffer.from([0x00]), data]));
  for (let idx = 0; idx < inputWords.length; idx++) {
    const word = inputWords[idx];
    let term = word * (idx % 2 === 0 ? keyA : keyB);
    let offset = rol16(word) * (idx % 2 === 0 ? BigInt(0xef0569fb) : BigInt(0xc31713db));
    if (idx === 0) {
      term += CS64_ADJ0 * factors[0];
      offset += CS64_ADJ1;
    }
    terms.push(term & MASK32);
    offsets.push(offset & MASK32);
  }

  let swapAcc = BigInt(0);
  let swapLast = BigInt(0);
  let state = BigInt(0);
  let acc = BigInt(0);

  for (let idx = 0; idx < terms.length; idx += 2) {
    const x = terms[idx];
    const y = terms[idx + 1];
    let t = rol16((offsets[idx] + x) & MASK32);
    let q = (t * BigInt(0x76f50f34)) & MASK32;
    swapAcc += (rol16(q) * BigInt(0xc3efea97) + q) & MASK32;

    t = rol16((offsets[idx + 1] + y) & MASK32);
    q = (t * BigInt(0x1881ce3c)) & MASK32;
    swapLast = (rol16(q) * BigInt(0x35bd1ec9) + q) & MASK32;
    swapAcc = (swapAcc + swapLast) & MASK32;

    state = (state * keyA + x) & MASK32;
    state = (rol16(state) * BigInt(0xcf98b111)) & MASK32;
    state = (rol16(state) * BigInt(0x87085b9f)) & MASK32;
    state = (rol16(state) * BigInt(0x12ceb96d)) & MASK32;
    state = (rol16(state) * BigInt(0x257e1d83)) & MASK32;
    acc += state;

    t = (state * keyB + y) & MASK32;
    t = (rol16(t) * BigInt(0xa27416f5)) & MASK32;
    t = (rol16(t) * BigInt(0xd38396ff)) & MASK32;
    state = (rol16((rol16(t) * BigInt(0x7c932b89)) & MASK32) * BigInt(0xbfa49f69)) & MASK32;
    acc = (acc + state) & MASK32;
  }

  return [(swapLast ^ state) & MASK32, (swapAcc ^ acc) & MASK32];
}

export function generateSecMsGecV2(unixSeconds?: number): string {
  const nowSec = BigInt(Math.floor(unixSeconds ?? Date.now() / 1000));
  let ticks = nowSec + WIN_EPOCH;
  ticks -= ticks % BigInt(300);
  ticks *= BigInt(10000000);
  const data = Buffer.from(`${ticks.toString()}${TRUSTED_CLIENT_TOKEN}`, 'ascii');
  const digest = sha256Digest(data);
  const [cs0, cs1] = cs64Digest(data, digest);
  const csBuf = Buffer.alloc(8);
  csBuf.writeUInt32LE(Number(cs0), 0);
  csBuf.writeUInt32LE(Number(cs1), 4);
  return `${csBuf.toString('hex').toUpperCase()}-${digest.toString('hex').toUpperCase()}`;
}

function edgeDateToString(): string {
  const d = new Date();
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return (
    `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ` +
    `${pad2(d.getUTCDate())} ${d.getUTCFullYear()} ` +
    `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())} ` +
    'GMT+0000 (Coordinated Universal Time)'
  );
}

const NON_PHONEMIC_DAGESH = new Set(['ג', 'ד', 'ת', 'ק', 'ט', 'צ', 'ס', 'ז', 'ר', 'ל', 'מ', 'נ', 'ש', 'י']);

export function normalizeHebrewForEdgeNeural(text: string): string {
  if (!text) return '';
  let res = text
    .replace(/וְעַכְשָׁו/g, 'וְעַכְשָׁיו')
    .replace(/ועכשו/g, 'ועכשיו')
    .replace(/בַּלִּמּוּדִים/g, 'בַּלִּימוּדִים')
    .replace(/בְּתֵאָבוֹן/g, 'בְּתֵיאָבוֹן')
    .replace(/בתאבון/g, 'בתיאבון');

  let stripped = '';
  for (let i = 0; i < res.length; i++) {
    const ch = res[i];
    if (NON_PHONEMIC_DAGESH.has(ch)) {
      stripped += ch;
      while (i + 1 < res.length && res.charCodeAt(i + 1) >= 0x0591 && res.charCodeAt(i + 1) <= 0x05c7) {
        i++;
        if (res.charCodeAt(i) !== 0x05bc) stripped += res[i];
      }
    } else {
      stripped += ch;
    }
  }
  res = stripped
    .replace(/כָּל(?=[\s\-.,!?:;]|$)/g, 'כּוֹל')
    .replace(/תּ?[וֹֹ\u05b9]*דָ?ה?\s*רַ?בָּ?ה?/g, 'תודה רַבָּה')
    .replace(/תודה\s+רבה/g, 'תודה רַבָּה')
    .replace(/תּוֹדָה/g, 'תודה')
    .replace(/([לבמה]?ָ?)אוּלְפָן/g, '$1אוּלְפָּן')
    .replace(/([לבמה]?)אולפן/g, '$1אוּלְפָּן')
    .replace(/לִשְׁנַיִם/g, 'לשניים');

  // В Edge Neural (AvriNeural) двойной йод מַיִּים смещает ударение на конец ("маи́м/мейм"),
  // тогда как канонический одинарный йод מַיִם звучит эталонно ("ма́йим")
  res = res.replace(
    /(^|[\s.,!?:;«»"״׳()[\]{}—])([בלהומכ]?[\u0591-\u05C7]*)מ[\u0591-\u05C7]*י[\u0591-\u05C7]*י?[\u0591-\u05C7]*ם(?=[\s.,!?:;«»"״׳()[\]{}—]|$)/g,
    (_m, p1, prefix) => {
      const p = prefix || '';
      if (!p) return `${p1}מַיִם`;
      if (p.includes('בַּ') || p.includes('בַּ') || p.includes('בַ') || p === 'ב') return `${p1}בַּמַּיִם`;
      if (p.includes('בְּ') || p.includes('בְּ') || p.includes('בְ')) return `${p1}בְּמַיִם`;
      if (p.includes('הַ') || p === 'ה') return `${p1}הַמַּיִם`;
      if (p.includes('וּ') || p.includes('וְ') || p === 'ו') return `${p1}וּמַיִם`;
      if (p.includes('לַ') || p.includes('לְ') || p === 'ל') return `${p1}לַמַּיִם`;
      if (p.includes('מִ') || p.includes('מֵ') || p === 'מ') return `${p1}מִמַּיִם`;
      return `${p1}${p}מַיִם`;
    }
  );

  // Выделяем контрастные списки одиночных слов/форм (например "רוֹצֶה, שׁוֹתֶה." или "רוֹצֶה / רוֹצָה")
  // чёткими точками-паузами, чтобы конечные гласные (-ֶה / -ָה / -ִים / -וֹת) не сливались!
  const cleanedForList = res.replace(/[♂♀⚥✔️❌①②③④⑤👉📦🌸🎙️👥↗️➡️⬅️⬆️⬇️✨💫\u200D\uFE0F\uFE0E]/g, '').trim();
  if (/^[\u0590-\u05FF\u0591-\u05C7]+(?:\s*[,/·]\s*[\u0590-\u05FF\u0591-\u05C7]+)+[.!?]?$/.test(cleanedForList)) {
    res = cleanedForList.replace(/\s*[,/·]\s*/g, '. ');
    if (!/[.!?]$/.test(res)) res += '.';
  }

  return res
    .replace(/[♂♀⚥✔️❌①②③④⑤👉📦🌸🎙️👥↗️➡️⬅️⬆️⬇️✨💫\u200D\uFE0F\uFE0E]/g, '')
    .replace(/["״׳«»()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanRussianForEdgeNeural(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\u0590-\u05FF\u0591-\u05C7]+/g, ' ')
    .replace(/[♂♀⚥✔️❌①②③④⑤👉📦🌸🎙️👥↗️➡️⬅️⬆️⬇️✨💫\u200D\uFE0F\uFE0E]/g, '')
    .replace(/[«»"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ActiveTurnListener {
  reqId: string;
  chunks: Buffer[];
  resolve: (buf: Buffer) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

class WarmEdgeTtsChannel {
  private ws: WsLike | null = null;
  private openPromise: Promise<WsLike> | null = null;
  private activeTurn: ActiveTurnListener | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  private resetSocket(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    const prev = this.ws;
    this.ws = null;
    this.openPromise = null;
    if (prev) {
      try {
        prev.removeAllListeners();
        prev.close();
      } catch {}
    }
  }

  private bumpIdleTimer(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (!this.activeTurn) {
        this.resetSocket();
      }
    }, 22000);
    if (typeof (this.idleTimer as any)?.unref === 'function') {
      (this.idleTimer as any).unref();
    }
  }

  private ensureSocket(connectTimeoutMs: number): Promise<WsLike> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(this.ws);
    }
    if (this.openPromise) return this.openPromise;

    this.openPromise = new Promise<WsLike>((resolve, reject) => {
      const connId = crypto.randomUUID().replace(/-/g, '');
      const secGec = generateSecMsGecV2();
      const muid = crypto.randomBytes(16).toString('hex').toUpperCase();
      const url =
        `wss://${BASE_URL}/edge/v1` +
        `?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}` +
        `&Sec-MS-GEC=${secGec}` +
        `&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}` +
        `&ConnectionId=${connId}`;

      const sock = new WebSocket(url, {
        family: 4,
        handshakeTimeout: connectTimeoutMs,
        headers: {
          Pragma: 'no-cache',
          'Cache-Control': 'no-cache',
          Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
          'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM_MAJOR}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR}.0.0.0`,
          'Accept-Encoding': 'gzip, deflate, br, zstd',
          'Accept-Language': 'en-US,en;q=0.9',
          Cookie: `muid=${muid};`,
        },
      });

      let opened = false;
      const openTimer = setTimeout(() => {
        if (!opened) {
          this.openPromise = null;
          try {
            sock.close();
          } catch {}
          reject(new Error('Edge Neural WebSocket connect timeout'));
        }
      }, connectTimeoutMs);

      sock.on('open', () => {
        opened = true;
        clearTimeout(openTimer);
        const ts = edgeDateToString();
        const cfg =
          `X-Timestamp:${ts}\r\n` +
          'Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n' +
          '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"true","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n';
        sock.send(cfg);
        this.ws = sock;
        this.openPromise = null;
        this.bumpIdleTimer();
        resolve(sock);
      });

      sock.on('message', (data, isBinary) => {
        const turn = this.activeTurn;
        if (!turn) return;

        if (isBinary) {
          const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
          if (buf.length > 2) {
            const headerLen = buf.readUInt16BE(0);
            const header = buf.subarray(2, 2 + headerLen).toString('utf8');
            if (header.includes('Path:audio')) {
              const payload = buf.subarray(2 + headerLen);
              if (payload.length > 0) turn.chunks.push(payload);
            }
          }
        } else {
          const txt = data.toString('utf8');
          if (txt.includes('Path:turn.end')) {
            this.activeTurn = null;
            clearTimeout(turn.timer);
            this.bumpIdleTimer();
            turn.resolve(Buffer.concat(turn.chunks));
          }
        }
      });

      sock.on('error', (err) => {
        clearTimeout(openTimer);
        const turn = this.activeTurn;
        this.activeTurn = null;
        this.resetSocket();
        if (!opened) {
          reject(err instanceof Error ? err : new Error(String(err)));
        } else if (turn) {
          clearTimeout(turn.timer);
          turn.reject(err instanceof Error ? err : new Error(String(err)));
        }
      });

      sock.on('close', () => {
        clearTimeout(openTimer);
        const turn = this.activeTurn;
        this.activeTurn = null;
        this.resetSocket();
        if (!opened) {
          reject(new Error('Edge Neural WebSocket closed during handshake'));
        } else if (turn) {
          clearTimeout(turn.timer);
          if (turn.chunks.length > 0) {
            turn.resolve(Buffer.concat(turn.chunks));
          } else {
            turn.reject(new Error('Edge Neural WebSocket closed before audio'));
          }
        }
      });
    });

    return this.openPromise;
  }

  private runTurn(
    cleanText: string,
    fullVoiceName: string,
    prosodyRate: string,
    timeoutMs: number
  ): Promise<Buffer> {
    return new Promise<Buffer>(async (resolve, reject) => {
      let sock: WsLike;
      try {
        sock = await this.ensureSocket(Math.min(5000, timeoutMs));
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
        return;
      }

      const reqId = crypto.randomUUID().replace(/-/g, '');
      const timer = setTimeout(() => {
        if (this.activeTurn?.reqId === reqId) {
          this.activeTurn = null;
          this.resetSocket();
          reject(new Error('Edge Neural turn timeout'));
        }
      }, timeoutMs);

      this.activeTurn = {
        reqId,
        chunks: [],
        resolve,
        reject,
        timer,
      };

      const escaped = cleanText
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ' ')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

      const ts = edgeDateToString();
      const ssml =
        `X-RequestId:${reqId}\r\n` +
        'Content-Type:application/ssml+xml\r\n' +
        `X-Timestamp:${ts}Z\r\n` +
        'Path:ssml\r\n\r\n' +
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>` +
        `<voice name='${fullVoiceName}'><prosody pitch='+0Hz' rate='${prosodyRate}' volume='+0%'>${escaped}</prosody></voice></speak>`;

      try {
        sock.send(ssml);
      } catch (err) {
        if (this.activeTurn?.reqId === reqId) {
          clearTimeout(timer);
          this.activeTurn = null;
        }
        this.resetSocket();
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  public prewarm(connectTimeoutMs: number = 4500): Promise<boolean> {
    return this.ensureSocket(connectTimeoutMs)
      .then(() => true)
      .catch(() => false);
  }

  public enqueue(
    cleanText: string,
    fullVoiceName: string,
    prosodyRate: string,
    timeoutMs: number
  ): Promise<Buffer> {
    const next = this.queue.then(
      () => this.runTurn(cleanText, fullVoiceName, prosodyRate, timeoutMs),
      () => this.runTurn(cleanText, fullVoiceName, prosodyRate, timeoutMs)
    );
    this.queue = next.catch(() => undefined);
    return next;
  }
}

const warmChannel = new WarmEdgeTtsChannel();

export async function prewarmEdgeNeuralChannel(): Promise<boolean> {
  return warmChannel.prewarm(4500);
}

export async function synthesizeEdgeNeuralMp3(params: {
  text: string;
  lang: 'ru' | 'he';
  timeoutMs?: number;
  maxRetries?: number;
}): Promise<{ buffer: Buffer; voiceUsed: string }> {
  const { lang, timeoutMs = 8500, maxRetries = 2 } = params;
  const clean =
    lang === 'he' ? normalizeHebrewForEdgeNeural(params.text) : cleanRussianForEdgeNeural(params.text);

  if (!clean) {
    return { buffer: Buffer.alloc(0), voiceUsed: 'empty' };
  }

  // Размеренный учебный темп: -12% для иврита (чтобы чётко слышались окончания -ֶה / -ָה / -ִים / -וֹת)
  const prosodyRate = lang === 'ru' ? '-10%' : '-12%';
  const voiceCandidates =
    lang === 'he'
      ? [PRIMARY_HE_TUTOR_VOICE, PRIMARY_HE_TUTOR_VOICE, UNIFIED_TUTOR_VOICE]
      : [UNIFIED_TUTOR_VOICE, UNIFIED_TUTOR_VOICE, FALLBACK_RU_VOICE];

  let lastErr: unknown = null;
  const attempts = Math.min(maxRetries + 1, voiceCandidates.length);
  for (let attempt = 0; attempt < attempts; attempt++) {
    const voice = voiceCandidates[attempt];
    try {
      const buf = await warmChannel.enqueue(clean, voice, prosodyRate, timeoutMs);
      if (buf.length > 200) {
        const shortVoice = voice.includes('AvriNeural')
          ? 'AvriNeural'
          : voice.includes('Brian')
            ? 'BrianMultilingualNeural'
            : voice;
        return { buffer: buf, voiceUsed: shortVoice };
      }
    } catch (err) {
      lastErr = err;
      if (attempt + 1 < attempts) {
        await new Promise((r) => setTimeout(r, 300));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Edge Neural synthesis failed');
}
