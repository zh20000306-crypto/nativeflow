import { DictionaryLookupResult } from '../types/card';
import { postJson } from './api';
import { normalizeEnglishPhrase, writeZhAlignCache } from './highlightMatcher';

const STORAGE_KEY = 'nativeflow_word_lookup_cache_v2';
const MAX_CACHE_ENTRIES = 120;

const memoryCache = new Map<string, DictionaryLookupResult>();
const inFlightRequests = new Map<string, Promise<DictionaryLookupResult>>();
let hydrated = false;

function cleanLookupWord(word: string): string {
  return word
    .trim()
    .replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 80);
}

function buildLookupKey(
  word: string,
  sentenceContext?: string,
  sentenceTranslation?: string
): string {
  const cleanWord = cleanLookupWord(word).toLowerCase();
  const cleanCtx = (sentenceContext || '').trim().toLowerCase().slice(0, 80);
  const cleanZh = (sentenceTranslation || '').trim().slice(0, 60);
  return `${cleanWord}:::${cleanCtx}:::${cleanZh}`;
}

function hydrateFromSessionStorage(): void {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && entry[1]) {
        memoryCache.set(entry[0], entry[1] as DictionaryLookupResult);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistToSessionStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(memoryCache.entries()).slice(-MAX_CACHE_ENTRIES);
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore quota errors
  }
}

function saveToCache(key: string, result: DictionaryLookupResult): void {
  if (memoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, result);
  persistToSessionStorage();
}

export function getCachedWordLookup(
  word: string,
  sentenceContext?: string,
  sentenceTranslation?: string
): DictionaryLookupResult | null {
  hydrateFromSessionStorage();
  const cleanWord = cleanLookupWord(word);
  if (!cleanWord) return null;

  const exactKey = buildLookupKey(cleanWord, sentenceContext, sentenceTranslation);
  const exact = memoryCache.get(exactKey);
  if (exact) return exact;

  // Also check cache without translation if caller omitted it
  if (sentenceTranslation) {
    const ctxOnlyKey = buildLookupKey(cleanWord, sentenceContext, '');
    const ctxHit = memoryCache.get(ctxOnlyKey);
    if (ctxHit) return ctxHit;
  }

  return null;
}

export function lookupWordWithCache(
  word: string,
  sentenceContext?: string,
  sentenceTranslation?: string
): Promise<DictionaryLookupResult> {
  hydrateFromSessionStorage();
  const cleanWord = cleanLookupWord(word);
  if (!cleanWord) {
    return Promise.reject(new Error('Invalid word'));
  }

  const key = buildLookupKey(cleanWord, sentenceContext, sentenceTranslation);
  const cached = memoryCache.get(key);
  if (cached) {
    return Promise.resolve(cached);
  }

  const existingPromise = inFlightRequests.get(key);
  if (existingPromise) {
    return existingPromise;
  }

  const reqPromise = postJson<DictionaryLookupResult>('/api/lookup-word', {
    word: cleanWord,
    sentenceContext: sentenceContext || undefined,
    sentenceTranslation: sentenceTranslation || undefined,
  })
    .then((resData) => {
      saveToCache(key, resData);
      if (sentenceTranslation) {
        const trimmedZh = sentenceTranslation.trim();
        const norm = normalizeEnglishPhrase(cleanWord);
        if (norm && typeof resData.zhHighlight === 'string') {
          writeZhAlignCache(`${norm}:::${trimmedZh}`, resData.zhHighlight.trim());
        }
      }
      return resData;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, reqPromise);
  return reqPromise;
}

export function prefetchWordLookup(
  word: string,
  sentenceContext?: string,
  sentenceTranslation?: string
): void {
  const cleanWord = cleanLookupWord(word);
  if (!cleanWord) return;
  if (getCachedWordLookup(cleanWord, sentenceContext, sentenceTranslation)) return;
  lookupWordWithCache(cleanWord, sentenceContext, sentenceTranslation).catch(() => {
    // Silent background prefetch
  });
}
