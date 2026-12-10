// High-Fidelity Audio Utility: Human US/UK Dictionary Audio + Microsoft Neural TTS + Silent Pre-warming
// Uses Blob URLs + Web Audio API unlocked fallback to eliminate autoplay blocks and abort race conditions.

interface CachedAudioEntry {
  blobUrl: string;
  arrayBuffer: ArrayBuffer;
}

let currentUtterance: SpeechSynthesisUtterance | null = null;
let currentAudioElement: HTMLAudioElement | null = null;
let currentBufferSource: AudioBufferSourceNode | null = null;
let speechAudioCtx: AudioContext | null = null;
let activeSpeakSeq = 0;

// In-memory cache for decoded Blob URL + ArrayBuffer (0ms instant repeated playback, separated by US/UK accent)
const clientAudioCache = new Map<string, CachedAudioEntry>();
// Deduplicated in-flight TTS requests (never aborted by stopSpeaking so subsequent clicks reuse the warm fetch)
const inFlightAudioRequests = new Map<string, Promise<CachedAudioEntry | null>>();

// Gentle background prefetch queue (max 2 concurrent requests to keep network snappy)
const MAX_CONCURRENT_PREFETCH = 2;
const prefetchQueue: Array<{ text: string; accent: 'us' | 'uk'; cacheKey: string }> = [];
const queuedKeys = new Set<string>();
let activePrefetchCount = 0;

// Pre-warm voices on browsers that load them asynchronously
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    try {
      window.speechSynthesis.getVoices();
    } catch {
      // ignore
    }
  };
}

function getSpeechAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  if (!speechAudioCtx) {
    try {
      speechAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return speechAudioCtx;
}

/**
 * Call synchronously inside a click/tap handler before async or delayed speech
 * so Web Audio playback stays unlocked even after a short timeout or network fetch.
 */
export function unlockAudioForSpeech(): void {
  const ctx = getSpeechAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {
      // ignore
    });
  }
}

function makeCacheKey(text: string, accent: 'us' | 'uk'): string {
  return `${accent}_${text.trim().toLowerCase()}`;
}

function base64ToAudioEntry(base64: string, mime: string): CachedAudioEntry | null {
  try {
    const binary = window.atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime || 'audio/mpeg' });
    const blobUrl = URL.createObjectURL(blob);
    return {
      blobUrl,
      arrayBuffer: bytes.buffer,
    };
  } catch {
    return null;
  }
}

function saveToClientCache(cacheKey: string, entry: CachedAudioEntry): void {
  const existing = clientAudioCache.get(cacheKey);
  if (existing) {
    try {
      URL.revokeObjectURL(existing.blobUrl);
    } catch {
      // ignore
    }
  }
  if (clientAudioCache.size >= 240) {
    const oldestKey = clientAudioCache.keys().next().value;
    if (oldestKey) {
      const oldest = clientAudioCache.get(oldestKey);
      if (oldest) {
        try {
          URL.revokeObjectURL(oldest.blobUrl);
        } catch {
          // ignore
        }
      }
      clientAudioCache.delete(oldestKey);
    }
  }
  clientAudioCache.set(cacheKey, entry);
}

/**
 * Shared fetcher for /api/tts with deduplication across prefetch and live clicks.
 * Intentionally does NOT attach a cancellable AbortSignal so rapid clicks never poison in-flight promises.
 */
function fetchTtsAudioEntry(
  cleanText: string,
  accent: 'us' | 'uk'
): Promise<CachedAudioEntry | null> {
  const cacheKey = makeCacheKey(cleanText, accent);
  const cached = clientAudioCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const existing = inFlightAudioRequests.get(cacheKey);
  if (existing) return existing;

  const promise = fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: cleanText, accent }),
  })
    .then((res) => {
      if (!res.ok) return null;
      return res.json();
    })
    .then((data) => {
      if (data?.audio && typeof data.audio === 'string') {
        const mime = typeof data.format === 'string' ? data.format : 'audio/mpeg';
        const entry = base64ToAudioEntry(data.audio, mime);
        if (entry) {
          saveToClientCache(cacheKey, entry);
          return entry;
        }
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inFlightAudioRequests.delete(cacheKey);
    });

  inFlightAudioRequests.set(cacheKey, promise);
  return promise;
}

function drainPrefetchQueue(): void {
  while (activePrefetchCount < MAX_CONCURRENT_PREFETCH && prefetchQueue.length > 0) {
    const job = prefetchQueue.shift()!;
    queuedKeys.delete(job.cacheKey);

    if (clientAudioCache.has(job.cacheKey) || inFlightAudioRequests.has(job.cacheKey)) {
      continue;
    }

    activePrefetchCount += 1;
    fetchTtsAudioEntry(job.text, job.accent).finally(() => {
      activePrefetchCount = Math.max(0, activePrefetchCount - 1);
      drainPrefetchQueue();
    });
  }
}

/**
 * Silently pre-warms audio in the background so clicking play feels instant (0ms).
 * High-priority jobs (e.g., active detail card, hovered card, selected word) jump to the front.
 */
export function prefetchEnglishAudio(
  text?: string | null,
  accent: 'us' | 'uk' = 'us',
  priority: 'high' | 'normal' = 'normal'
): void {
  if (typeof window === 'undefined') return;
  const cleanText = (text || '').trim();
  if (!cleanText || cleanText.length > 500) return;

  const cacheKey = makeCacheKey(cleanText, accent);
  if (clientAudioCache.has(cacheKey) || inFlightAudioRequests.has(cacheKey)) {
    return;
  }

  if (queuedKeys.has(cacheKey)) {
    if (priority === 'high') {
      const idx = prefetchQueue.findIndex((item) => item.cacheKey === cacheKey);
      if (idx > 0) {
        const [item] = prefetchQueue.splice(idx, 1);
        prefetchQueue.unshift(item);
      }
    }
    return;
  }

  const MAX_QUEUE_SIZE = 24;
  if (prefetchQueue.length >= MAX_QUEUE_SIZE) {
    const dropped = priority === 'high' ? prefetchQueue.pop() : prefetchQueue.shift();
    if (dropped) queuedKeys.delete(dropped.cacheKey);
  }

  queuedKeys.add(cacheKey);
  if (priority === 'high') {
    prefetchQueue.unshift({ text: cleanText, accent, cacheKey });
  } else {
    prefetchQueue.push({ text: cleanText, accent, cacheKey });
  }
  drainPrefetchQueue();
}

/**
 * Silently pre-warms a card's core expression (US + UK), up to 2 example sentences,
 * and optionally its English definition and top collocations.
 */
export function prefetchCardAudio(
  card?: {
    expression?: string;
    phoneticUk?: string;
    englishDefinition?: string;
    collocations?: Array<string | { phrase?: string; collocation?: string; en?: string }>;
    examples?: Array<string | { en?: string; sentence?: string; english?: string; example?: string }>;
  } | null,
  options?: {
    priority?: 'high' | 'normal';
    includeExtras?: boolean;
  }
): void {
  if (!card) return;
  const priority = options?.priority ?? 'normal';
  const includeExtras = options?.includeExtras ?? false;

  const tasks: Array<{ text: string; accent: 'us' | 'uk'; priority: 'high' | 'normal' }> = [];

  if (card.expression) {
    tasks.push({ text: card.expression, accent: 'us', priority });
  }
  if (Array.isArray(card.examples)) {
    for (const rawEg of card.examples.slice(0, 2)) {
      const enText =
        typeof rawEg === 'string'
          ? rawEg
          : rawEg?.en || rawEg?.sentence || rawEg?.english || rawEg?.example || '';
      if (enText) {
        tasks.push({ text: enText, accent: 'us', priority });
      }
    }
  }
  if (card.expression && card.phoneticUk) {
    tasks.push({ text: card.expression, accent: 'uk', priority: 'normal' });
  }
  if (includeExtras) {
    if (card.englishDefinition) {
      tasks.push({ text: card.englishDefinition, accent: 'us', priority: 'normal' });
    }
    if (Array.isArray(card.collocations)) {
      for (const rawCol of card.collocations.slice(0, 4)) {
        const phrase =
          typeof rawCol === 'string'
            ? rawCol.replace(/[\(（].*?[\)）]/, '').trim()
            : rawCol?.phrase || rawCol?.collocation || rawCol?.en || '';
        if (phrase) {
          tasks.push({ text: phrase, accent: 'us', priority: 'normal' });
        }
      }
    }
  }

  const highTasks = tasks.filter((t) => t.priority === 'high');
  const normalTasks = tasks.filter((t) => t.priority === 'normal');
  for (let i = highTasks.length - 1; i >= 0; i -= 1) {
    prefetchEnglishAudio(highTasks[i].text, highTasks[i].accent, 'high');
  }
  for (const t of normalTasks) {
    prefetchEnglishAudio(t.text, t.accent, 'normal');
  }
}

/**
 * Emergency offline fallback to browser's SpeechSynthesis with curated voice preference
 */
function speakWithBrowserSynth(
  text: string,
  accent: 'us' | 'uk' = 'us',
  onEnd?: () => void,
  rate: number = 0.94
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onEnd) onEnd();
    return;
  }

  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }

  const utterance = new SpeechSynthesisUtterance(text);
  currentUtterance = utterance;

  const targetLang = accent === 'uk' ? 'en-GB' : 'en-US';
  utterance.lang = targetLang;
  utterance.rate = rate;
  utterance.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const premiumVoice =
    voices.find(
      (v) =>
        (v.lang === targetLang || v.lang.startsWith(targetLang.slice(0, 2))) &&
        (v.name.includes('Natural') ||
          v.name.includes('Online') ||
          v.name.includes('Google') ||
          v.name.includes('Samantha') ||
          v.name.includes('Siri') ||
          v.name.includes('Daniel') ||
          v.name.includes('Karen') ||
          v.name.includes('Alex'))
    ) ||
    voices.find((v) => v.lang === targetLang) ||
    voices.find((v) => v.lang.startsWith('en'));

  if (premiumVoice) {
    utterance.voice = premiumVoice;
  }

  utterance.onend = () => {
    currentUtterance = null;
    if (onEnd) onEnd();
  };

  utterance.onerror = () => {
    currentUtterance = null;
    if (onEnd) onEnd();
  };

  window.speechSynthesis.speak(utterance);
}

/**
 * Secondary playback engine using Web Audio API: succeeds even when HTMLAudioElement.play()
 * is blocked by strict iframe/Safari autoplay policies after an async fetch or setTimeout.
 */
async function playViaWebAudio(
  entry: CachedAudioEntry,
  reqSeq: number,
  rate: number,
  onEnd?: () => void
): Promise<boolean> {
  const ctx = getSpeechAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (reqSeq !== activeSpeakSeq) return true;

    const copy = entry.arrayBuffer.slice(0);
    const audioBuffer = await ctx.decodeAudioData(copy);
    if (reqSeq !== activeSpeakSeq) return true;

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    if (rate && rate !== 0.92 && rate !== 1) {
      source.playbackRate.value = Math.min(Math.max(rate / 0.92, 0.75), 1.35);
    }
    source.connect(ctx.destination);
    currentBufferSource = source;
    source.onended = () => {
      if (currentBufferSource === source) currentBufferSource = null;
      if (onEnd) onEnd();
    };
    source.start(0);
    return true;
  } catch {
    return false;
  }
}

function playAudioEntry(
  entry: CachedAudioEntry,
  reqSeq: number,
  cleanText: string,
  accent: 'us' | 'uk',
  rate: number,
  onEnd?: () => void
): void {
  if (reqSeq !== activeSpeakSeq) return;

  const fallbackPlay = () => {
    if (reqSeq !== activeSpeakSeq) return;
    playViaWebAudio(entry, reqSeq, rate, onEnd).then((ok) => {
      if (!ok && reqSeq === activeSpeakSeq) {
        speakWithBrowserSynth(cleanText, accent, onEnd, rate);
      }
    });
  };

  let fallbackTriggered = false;
  const triggerFallbackOnce = () => {
    if (fallbackTriggered) return;
    fallbackTriggered = true;
    fallbackPlay();
  };

  try {
    const audio = new Audio(entry.blobUrl);
    currentAudioElement = audio;
    if (rate && rate !== 0.92 && rate !== 1) {
      audio.playbackRate = Math.min(Math.max(rate / 0.92, 0.75), 1.35);
    }
    audio.onended = () => {
      if (currentAudioElement === audio) currentAudioElement = null;
      if (onEnd) onEnd();
    };
    audio.onerror = () => {
      if (currentAudioElement === audio) currentAudioElement = null;
      triggerFallbackOnce();
    };
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (currentAudioElement === audio) currentAudioElement = null;
        triggerFallbackOnce();
      });
    }
  } catch {
    triggerFallbackOnce();
  }
}

/**
 * Primary English Speech function:
 * Plays pre-warmed audio immediately (0ms), attaches safely to any in-flight prefetch,
 * or fetches natural server audio with Web Audio + browser speech fallbacks.
 */
export function speakEnglish(
  text: string,
  accent: 'us' | 'uk' = 'us',
  onEnd?: () => void,
  rate: number = 0.92
): void {
  const cleanText = text.trim();
  if (!cleanText) {
    if (onEnd) onEnd();
    return;
  }

  // Unlock Web Audio synchronously inside the current user gesture
  unlockAudioForSpeech();

  // Stop any currently playing audio (without aborting shared network prefetches)
  stopSpeaking();
  const reqSeq = ++activeSpeakSeq;

  const cacheKey = makeCacheKey(cleanText, accent);
  const cachedEntry = clientAudioCache.get(cacheKey);

  // Instant 0ms playback when pre-warmed or previously played
  if (cachedEntry) {
    playAudioEntry(cachedEntry, reqSeq, cleanText, accent, rate, onEnd);
    return;
  }

  let hasHandledPlayback = false;
  const fetchTimeout = setTimeout(() => {
    if (!hasHandledPlayback && reqSeq === activeSpeakSeq) {
      hasHandledPlayback = true;
      speakWithBrowserSynth(cleanText, accent, onEnd, rate);
    }
  }, 8000);

  fetchTtsAudioEntry(cleanText, accent)
    .then((entry) => {
      clearTimeout(fetchTimeout);
      if (hasHandledPlayback || reqSeq !== activeSpeakSeq) return;
      hasHandledPlayback = true;

      if (entry) {
        playAudioEntry(entry, reqSeq, cleanText, accent, rate, onEnd);
      } else {
        speakWithBrowserSynth(cleanText, accent, onEnd, rate);
      }
    })
    .catch(() => {
      clearTimeout(fetchTimeout);
      if (!hasHandledPlayback && reqSeq === activeSpeakSeq) {
        hasHandledPlayback = true;
        speakWithBrowserSynth(cleanText, accent, onEnd, rate);
      }
    });
}

export function stopSpeaking(): void {
  activeSpeakSeq += 1;

  if (currentAudioElement) {
    try {
      currentAudioElement.onended = null;
      currentAudioElement.onerror = null;
      currentAudioElement.pause();
      currentAudioElement.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudioElement = null;
  }

  if (currentBufferSource) {
    try {
      currentBufferSource.onended = null;
      currentBufferSource.stop();
      currentBufferSource.disconnect();
    } catch {
      // ignore
    }
    currentBufferSource = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    currentUtterance = null;
  }
}
