export interface SentenceToken {
  text: string;
  isWord: boolean;
  wordIndex: number; // -1 for punctuation / whitespace
  normalized: string;
}

export interface ChineseHighlightSegment {
  text: string;
  kind: 'plain' | 'target' | 'collected';
}

const IRREGULAR_GROUPS: string[][] = [
  ['be', 'am', 'is', 'are', 'was', 'were', 'been', 'being'],
  ['have', 'has', 'had', 'having'],
  ['do', 'does', 'did', 'done', 'doing'],
  ['go', 'goes', 'went', 'gone', 'going'],
  ['take', 'takes', 'took', 'taken', 'taking'],
  ['make', 'makes', 'made', 'making'],
  ['get', 'gets', 'got', 'gotten', 'getting'],
  ['give', 'gives', 'gave', 'given', 'giving'],
  ['sleep', 'sleeps', 'slept', 'sleeping'],
  ['break', 'breaks', 'broke', 'broken', 'breaking'],
  ['hit', 'hits', 'hitting'],
  ['ring', 'rings', 'rang', 'rung', 'ringing'],
  ['keep', 'keeps', 'kept', 'keeping'],
  ['run', 'runs', 'ran', 'running'],
  ['say', 'says', 'said', 'saying'],
  ['see', 'sees', 'saw', 'seen', 'seeing'],
  ['come', 'comes', 'came', 'coming'],
  ['put', 'puts', 'putting'],
  ['let', 'lets', 'letting'],
  ['wear', 'wears', 'wore', 'worn', 'wearing'],
  ['hold', 'holds', 'held', 'holding'],
  ['find', 'finds', 'found', 'finding'],
  ['feel', 'feels', 'felt', 'feeling'],
  ['catch', 'catches', 'caught', 'catching'],
  ['bring', 'brings', 'brought', 'bringing'],
  ['think', 'thinks', 'thought', 'thinking'],
  ['tell', 'tells', 'told', 'telling'],
  ['pay', 'pays', 'paid', 'paying'],
  ['set', 'sets', 'setting'],
  ['lose', 'loses', 'lost', 'losing'],
  ['buy', 'buys', 'bought', 'buying'],
  ['leave', 'leaves', 'left', 'leaving'],
  ['stand', 'stands', 'stood', 'standing'],
  ['cut', 'cuts', 'cutting'],
  ['fall', 'falls', 'fell', 'fallen', 'falling'],
  ['throw', 'throws', 'threw', 'thrown', 'throwing'],
  ['bite', 'bites', 'bit', 'bitten', 'biting'],
  ['blow', 'blows', 'blew', 'blown', 'blowing'],
  ['draw', 'draws', 'drew', 'drawn', 'drawing'],
  ['drive', 'drives', 'drove', 'driven', 'driving'],
  ['eat', 'eats', 'ate', 'eaten', 'eating'],
  ['fly', 'flies', 'flew', 'flown', 'flying'],
  ['grow', 'grows', 'grew', 'grown', 'growing'],
  ['know', 'knows', 'knew', 'known', 'knowing'],
  ['meet', 'meets', 'met', 'meeting'],
  ['send', 'sends', 'sent', 'sending'],
  ['sit', 'sits', 'sat', 'sitting'],
  ['speak', 'speaks', 'spoke', 'spoken', 'speaking'],
  ['spend', 'spends', 'spent', 'spending'],
  ['stick', 'sticks', 'stuck', 'sticking'],
  ['win', 'wins', 'won', 'winning'],
  ['write', 'writes', 'wrote', 'written', 'writing'],
  ['bear', 'bears', 'bore', 'borne', 'born', 'bearing'],
  ['beat', 'beats', 'beaten', 'beating'],
  ['bend', 'bends', 'bent', 'bending'],
  ['bet', 'bets', 'betting'],
  ['build', 'builds', 'built', 'building'],
  ['burn', 'burns', 'burnt', 'burned', 'burning'],
  ['burst', 'bursts', 'bursting'],
  ['choose', 'chooses', 'chose', 'chosen', 'choosing'],
  ['cost', 'costs', 'costing'],
  ['deal', 'deals', 'dealt', 'dealing'],
  ['dig', 'digs', 'dug', 'digging'],
  ['drink', 'drinks', 'drank', 'drunk', 'drinking'],
  ['feed', 'feeds', 'fed', 'feeding'],
  ['fight', 'fights', 'fought', 'fighting'],
  ['forget', 'forgets', 'forgot', 'forgotten', 'forgetting'],
  ['forgive', 'forgives', 'forgave', 'forgiven', 'forgiving'],
  ['freeze', 'freezes', 'froze', 'frozen', 'freezing'],
  ['hang', 'hangs', 'hung', 'hanged', 'hanging'],
  ['hear', 'hears', 'heard', 'hearing'],
  ['hide', 'hides', 'hid', 'hidden', 'hiding'],
  ['hurt', 'hurts', 'hurting'],
  ['lay', 'lays', 'laid', 'laying'],
  ['lead', 'leads', 'led', 'leading'],
  ['lend', 'lends', 'lent', 'lending'],
  ['lie', 'lies', 'lay', 'lain', 'lied', 'lying'],
  ['light', 'lights', 'lit', 'lighted', 'lighting'],
  ['mean', 'means', 'meant', 'meaning'],
  ['quit', 'quits', 'quitting'],
  ['read', 'reads', 'reading'],
  ['ride', 'rides', 'rode', 'ridden', 'riding'],
  ['rise', 'rises', 'rose', 'risen', 'rising'],
  ['sell', 'sells', 'sold', 'selling'],
  ['shake', 'shakes', 'shook', 'shaken', 'shaking'],
  ['shine', 'shines', 'shone', 'shined', 'shining'],
  ['shoot', 'shoots', 'shot', 'shooting'],
  ['show', 'shows', 'showed', 'shown', 'showing'],
  ['shut', 'shuts', 'shutting'],
  ['sing', 'sings', 'sang', 'sung', 'singing'],
  ['sink', 'sinks', 'sank', 'sunk', 'sinking'],
  ['slide', 'slides', 'slid', 'sliding'],
  ['split', 'splits', 'splitting'],
  ['spread', 'spreads', 'spreading'],
  ['steal', 'steals', 'stole', 'stolen', 'stealing'],
  ['strike', 'strikes', 'struck', 'striking'],
  ['swear', 'swears', 'swore', 'sworn', 'swearing'],
  ['sweep', 'sweeps', 'swept', 'sweeping'],
  ['swim', 'swims', 'swam', 'swum', 'swimming'],
  ['swing', 'swings', 'swung', 'swinging'],
  ['teach', 'teaches', 'taught', 'teaching'],
  ['tear', 'tears', 'tore', 'torn', 'tearing'],
  ['understand', 'understands', 'understood', 'understanding'],
  ['upset', 'upsets', 'upsetting'],
  ['wake', 'wakes', 'woke', 'woken', 'waking'],
  ['can', 'could'],
  ['will', 'would'],
  ['may', 'might'],
  ["don't", "doesn't", "didn't"],
  ["can't", "couldn't"],
  ["won't", "wouldn't"],
  ["isn't", "aren't", "wasn't", "weren't"],
  ["haven't", "hasn't", "hadn't"],
];

const IRREGULAR_LOOKUP = new Map<string, Set<string>>();
for (const group of IRREGULAR_GROUPS) {
  const set = new Set(group);
  for (const form of group) {
    IRREGULAR_LOOKUP.set(form, set);
  }
}

const ENTITY_PLACEHOLDER_WORDS = new Set([
  'someone',
  'somebody',
  'sb',
  's.b',
  's.o',
  'something',
  'sth',
  's.th',
  'somewhere',
  'anyone',
  'anybody',
  'anything',
  'one',
]);

const POSSESSIVE_PLACEHOLDER_WORDS = new Set([
  "one's",
  "someone's",
  "somebody's",
  "sb's",
  "s.b's",
  "anyone's",
  "anybody's",
]);

const POSSESSIVE_DETERMINERS = new Set([
  'my',
  'your',
  'his',
  'her',
  'its',
  'our',
  'their',
  "one's",
]);

const REFLEXIVE_PRONOUNS = new Set([
  'oneself',
  'myself',
  'yourself',
  'himself',
  'herself',
  'itself',
  'ourselves',
  'yourselves',
  'themselves',
]);

const SUBJECT_PRONOUNS = new Set(['i', 'you', 'he', 'she', 'we', 'they', 'one']);

const BE_CONTRACTIONS = new Set([
  "i'm",
  "you're",
  "he's",
  "she's",
  "it's",
  "we're",
  "they're",
  "that's",
  "there's",
  "who's",
  "what's",
  "isn't",
  "aren't",
  "wasn't",
  "weren't",
]);

const PHRASAL_PARTICLES = new Set([
  'around',
  'about',
  'away',
  'back',
  'by',
  'down',
  'for',
  'in',
  'into',
  'off',
  'on',
  'out',
  'over',
  'through',
  'to',
  'up',
  'with',
]);

export interface PhraseMatchSpan {
  startWordIndex: number;
  endWordIndex: number; // inclusive
}

export function normalizeEnglishPhrase(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/^[^a-z]+|[^a-z]+$/g, '')
    .replace(/\s+/g, ' ');
}

export function tokenizeEnglishSentence(sentence: string): {
  tokens: SentenceToken[];
  wordTokens: SentenceToken[];
} {
  const parts = sentence.split(/([A-Za-z][A-Za-z'’-]*)/g).filter((p) => p.length > 0);
  const tokens: SentenceToken[] = [];
  const wordTokens: SentenceToken[] = [];
  let wordCounter = 0;

  for (const part of parts) {
    const isWord = /^[A-Za-z][A-Za-z'’-]*$/.test(part);
    const token: SentenceToken = {
      text: part,
      isWord,
      wordIndex: isWord ? wordCounter++ : -1,
      normalized: isWord ? part.toLowerCase().replace(/’/g, "'") : '',
    };
    tokens.push(token);
    if (isWord) wordTokens.push(token);
  }

  return { tokens, wordTokens };
}

function regularInflectionMatch(formA: string, formB: string): boolean {
  if (formA.length < 2 || formB.length < 2) return false;
  // Check whether formA is a regular inflected form of base formB
  const base = formB;
  if (
    formA === `${base}s` ||
    formA === `${base}es` ||
    formA === `${base}ed` ||
    formA === `${base}d` ||
    formA === `${base}ing`
  ) {
    return true;
  }

  if (base.endsWith('e') && base.length > 2) {
    const stem = base.slice(0, -1);
    if (formA === `${stem}ing` || formA === `${stem}ed`) return true;
  }

  if (base.endsWith('ie') && base.length > 2) {
    const stem = base.slice(0, -2);
    if (formA === `${stem}ying`) return true;
  }

  if (base.endsWith('y') && base.length > 2) {
    const stem = base.slice(0, -1);
    if (formA === `${stem}ies` || formA === `${stem}ied`) return true;
  }

  if (base.endsWith('c') && base.length > 2) {
    if (formA === `${base}king` || formA === `${base}ked`) return true;
  }

  // Doubled consonant (e.g. stop -> stopped / stopping, plan -> planning)
  const lastChar = base[base.length - 1];
  if (/[bcdfghjklmnpqrstvwxz]/.test(lastChar) && base.length >= 3) {
    if (formA === `${base}${lastChar}ed` || formA === `${base}${lastChar}ing`) {
      return true;
    }
  }

  return false;
}

function wordsMatch(sentenceWord: string, targetWord: string, allowInflection: boolean): boolean {
  if (sentenceWord === targetWord) return true;
  if (!allowInflection) return false;
  if (targetWord.length < 2 || sentenceWord.length < 2) return false;

  const irregularSet = IRREGULAR_LOOKUP.get(targetWord);
  if (irregularSet && irregularSet.has(sentenceWord)) return true;

  // Match both directions so inflected card expressions (e.g. "ordering around") match base forms too
  if (regularInflectionMatch(sentenceWord, targetWord)) return true;
  if (regularInflectionMatch(targetWord, sentenceWord)) return true;

  return false;
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > 1) return false;
  if (lenA < 4 || lenB < 4) return false;

  if (lenA === lenB) {
    let diffs = 0;
    for (let i = 0; i < lenA; i += 1) {
      if (a[i] !== b[i]) {
        diffs += 1;
        if (diffs > 1) return false;
      }
    }
    return diffs === 1;
  }

  const shorter = lenA < lenB ? a : b;
  const longer = lenA < lenB ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] === longer[j]) {
      i += 1;
      j += 1;
    } else if (!skipped) {
      skipped = true;
      j += 1;
    } else {
      return false;
    }
  }
  return true;
}

type PatternSlot =
  | { kind: 'word'; alternatives: string[]; optional: boolean }
  | { kind: 'entity'; optional: boolean } // someone / something / sb / sth -> 1..3 words
  | { kind: 'possessive'; optional: boolean } // one's / someone's / your -> my/his/Sarah's (1..2 words)
  | { kind: 'reflexive'; optional: boolean }; // oneself / yourself -> myself/himself

function classifySingleToken(raw: string, optional: boolean): PatternSlot | null {
  const cleaned = raw
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/^[^a-z']+|[^a-z']+$/g, '');
  if (!cleaned) return null;

  if (cleaned.includes('/')) {
    const alts = cleaned
      .split('/')
      .map((s) => s.replace(/^[^a-z']+|[^a-z']+$/g, ''))
      .filter(Boolean);
    if (alts.length === 0) return null;
    if (alts.every((a) => ENTITY_PLACEHOLDER_WORDS.has(a))) {
      return { kind: 'entity', optional };
    }
    if (alts.every((a) => POSSESSIVE_PLACEHOLDER_WORDS.has(a))) {
      return { kind: 'possessive', optional };
    }
    if (alts.every((a) => REFLEXIVE_PRONOUNS.has(a))) {
      return { kind: 'reflexive', optional };
    }
    return { kind: 'word', alternatives: alts, optional };
  }

  if (ENTITY_PLACEHOLDER_WORDS.has(cleaned)) {
    return { kind: 'entity', optional };
  }
  if (POSSESSIVE_PLACEHOLDER_WORDS.has(cleaned)) {
    return { kind: 'possessive', optional };
  }
  if (REFLEXIVE_PRONOUNS.has(cleaned)) {
    return { kind: 'reflexive', optional };
  }
  return { kind: 'word', alternatives: [cleaned], optional };
}

function parsePhraseToSlots(phrase: string): PatternSlot[] {
  const trimmed = phrase.trim().replace(/’/g, "'");
  if (!trimmed) return [];

  // Mark parenthetical groups as optional, e.g. "turn (something) down"
  const slots: PatternSlot[] = [];
  const segmentRegex = /(\([^)]*\)|\[[^\]]*\]|[^\s()[\]]+)/g;
  let match: RegExpExecArray | null;

  while ((match = segmentRegex.exec(trimmed)) !== null) {
    const chunk = match[0];
    const isOptionalGroup =
      (chunk.startsWith('(') && chunk.endsWith(')')) ||
      (chunk.startsWith('[') && chunk.endsWith(']'));
    const inner = isOptionalGroup ? chunk.slice(1, -1).trim() : chunk;
    const subParts = inner.split(/\s+/).filter(Boolean);
    for (const part of subParts) {
      const slot = classifySingleToken(part, isOptionalGroup);
      if (slot) slots.push(slot);
    }
  }

  // Strip trailing entity placeholders (e.g. "put up with something" -> "put up with")
  // so we never greedily blank out random trailing nouns after the core idiom.
  while (
    slots.length > 1 &&
    slots[slots.length - 1].kind === 'entity'
  ) {
    slots.pop();
  }

  // Strip leading "to " when used as infinitive marker (e.g. "to get the hang of")
  if (
    slots.length > 1 &&
    slots[0].kind === 'word' &&
    slots[0].alternatives.length === 1 &&
    slots[0].alternatives[0] === 'to'
  ) {
    slots[0] = { ...slots[0], optional: true };
  }

  // Make leading "be" optional so "be fed up with" cleanly matches "I'm fed up with" -> "fed up with"
  if (
    slots.length > 1 &&
    slots[0].kind === 'word' &&
    slots[0].alternatives.includes('be')
  ) {
    slots[0] = { ...slots[0], optional: true };
  }

  return slots;
}

function matchWordSlot(
  sentenceWord: string,
  alternatives: string[],
  allowInflection: boolean,
  allowPronounFlexibility: boolean
): boolean {
  for (const alt of alternatives) {
    if (wordsMatch(sentenceWord, alt, allowInflection)) return true;
    if (alt === 'be' && BE_CONTRACTIONS.has(sentenceWord)) return true;
    if (allowPronounFlexibility) {
      // Allow dictionary idioms written with "your" / "you" to match "my/his/her/their/I/he/she"
      if (POSSESSIVE_DETERMINERS.has(alt) && POSSESSIVE_DETERMINERS.has(sentenceWord)) {
        return true;
      }
      if (SUBJECT_PRONOUNS.has(alt) && SUBJECT_PRONOUNS.has(sentenceWord)) {
        return true;
      }
    }
  }
  return false;
}

function matchSlotsFrom(
  wordTokens: SentenceToken[],
  slots: PatternSlot[],
  startIdx: number,
  allowInflection: boolean,
  allowPronounFlexibility: boolean,
  allowImplicitSplitGap: boolean
): number | null {
  const nWords = wordTokens.length;
  const nSlots = slots.length;

  // Track if a sentence-level non-optional leading word was actually matched
  function dfs(
    slotIdx: number,
    wordIdx: number,
    usedImplicitGap: boolean,
    matchedWordCount: number
  ): number | null {
    if (slotIdx === nSlots) {
      return matchedWordCount > 0 ? wordIdx - 1 : null;
    }

    const slot = slots[slotIdx];

    // If this slot is optional and we haven't matched anything yet (e.g. leading "be"/"to"),
    // prefer skipping it ONLY if skipping avoids swallowing a contraction like "I'm"
    if (slot.kind === 'word') {
      if (wordIdx < nWords) {
        const w = wordTokens[wordIdx].normalized;
        // Skip matching a contraction like "I'm" as leading "be" when slot is optional
        const isLeadingBeContraction =
          slotIdx === 0 &&
          slot.optional &&
          slot.alternatives.includes('be') &&
          BE_CONTRACTIONS.has(w);

        if (
          !isLeadingBeContraction &&
          matchWordSlot(w, slot.alternatives, allowInflection, allowPronounFlexibility)
        ) {
          const res = dfs(slotIdx + 1, wordIdx + 1, usedImplicitGap, matchedWordCount + 1);
          if (res !== null) return res;
        }
      }

      // Implicit separable phrasal verb gap (1..3 words inserted before a particle or middle word)
      if (
        allowImplicitSplitGap &&
        !usedImplicitGap &&
        matchedWordCount > 0 &&
        slotIdx > 0 &&
        (slotIdx === 1 || slot.alternatives.some((a) => PHRASAL_PARTICLES.has(a)))
      ) {
        for (let gap = 1; gap <= 3; gap++) {
          const targetIdx = wordIdx + gap;
          if (targetIdx >= nWords) break;
          if (
            matchWordSlot(
              wordTokens[targetIdx].normalized,
              slot.alternatives,
              allowInflection,
              allowPronounFlexibility
            )
          ) {
            const res = dfs(slotIdx + 1, targetIdx + 1, true, matchedWordCount + 1);
            if (res !== null) return res;
          }
        }
      }

      if (slot.optional) {
        const res = dfs(slotIdx + 1, wordIdx, usedImplicitGap, matchedWordCount);
        if (res !== null) return res;
      }

      return null;
    }

    if (slot.kind === 'possessive') {
      if (wordIdx < nWords) {
        const w = wordTokens[wordIdx].normalized;
        // 1-word possessive: my / your / his / her / its / our / their / sarah's
        if (POSSESSIVE_DETERMINERS.has(w) || w.endsWith("'s") || w.endsWith("s'")) {
          const res = dfs(slotIdx + 1, wordIdx + 1, usedImplicitGap, matchedWordCount + 1);
          if (res !== null) return res;
        }
        // 2-word possessive: "my mom's", "the boss's"
        if (wordIdx + 1 < nWords) {
          const w2 = wordTokens[wordIdx + 1].normalized;
          if (w2.endsWith("'s") || w2.endsWith("s'")) {
            const res = dfs(slotIdx + 1, wordIdx + 2, usedImplicitGap, matchedWordCount + 1);
            if (res !== null) return res;
          }
        }
      }
      if (slot.optional) {
        return dfs(slotIdx + 1, wordIdx, usedImplicitGap, matchedWordCount);
      }
      return null;
    }

    if (slot.kind === 'reflexive') {
      if (wordIdx < nWords && REFLEXIVE_PRONOUNS.has(wordTokens[wordIdx].normalized)) {
        const res = dfs(slotIdx + 1, wordIdx + 1, usedImplicitGap, matchedWordCount + 1);
        if (res !== null) return res;
      }
      if (slot.optional) {
        return dfs(slotIdx + 1, wordIdx, usedImplicitGap, matchedWordCount);
      }
      return null;
    }

    // slot.kind === 'entity': matches 1 to 3 words (prefer shortest span first)
    if (slot.optional) {
      const skipped = dfs(slotIdx + 1, wordIdx, usedImplicitGap, matchedWordCount);
      if (skipped !== null) return skipped;
    }
    for (let spanLen = 1; spanLen <= 3; spanLen++) {
      if (wordIdx + spanLen > nWords) break;
      const res = dfs(slotIdx + 1, wordIdx + spanLen, usedImplicitGap, matchedWordCount + 1);
      if (res !== null) return res;
    }

    return null;
  }

  return dfs(0, startIdx, false, 0);
}

/**
 * Returns non-overlapping matched word-index spans in wordTokens for the given English phrase.
 * Supports inflections, irregular verbs, dictionary placeholders (someone/sth/one's/oneself),
 * contractions, pronoun/modal flexibility, and separable phrasal verbs.
 */
export function matchEnglishPhraseSpans(
  wordTokens: SentenceToken[],
  phrase: string,
  allowInflection = true
): PhraseMatchSpan[] {
  const slots = parsePhraseToSlots(phrase);
  if (slots.length === 0 || wordTokens.length === 0) return [];

  const runPass = (
    activeSlots: PatternSlot[],
    allowPronounFlex: boolean,
    allowImplicitSplit: boolean
  ): PhraseMatchSpan[] => {
    const spans: PhraseMatchSpan[] = [];
    let i = 0;
    while (i < wordTokens.length) {
      const endIdx = matchSlotsFrom(
        wordTokens,
        activeSlots,
        i,
        allowInflection,
        allowPronounFlex,
        allowImplicitSplit
      );
      if (endIdx !== null && endIdx >= i) {
        spans.push({ startWordIndex: i, endWordIndex: endIdx });
        i = endIdx + 1;
      } else {
        i += 1;
      }
    }
    return spans;
  };

  // Pass 1: Strict pattern match (handles exact words, inflections, explicit placeholders like someone/one's/oneself)
  const strictSpans = runPass(slots, false, false);
  if (strictSpans.length > 0) return strictSpans;

  if (!allowInflection) return [];

  // Pass 2: Pronoun/possessive flexibility (e.g. "bite off more than you can chew" -> "bit off more than I could chew")
  const flexSpans = runPass(slots, true, false);
  if (flexSpans.length > 0) return flexSpans;

  // Pass 3: Separable phrasal verb / inserted object gap (e.g. "let down" -> "let me down", "order around" -> "ordering me around")
  if (slots.length >= 2 && slots.length <= 5) {
    const splitSpans = runPass(slots, true, true);
    if (splitSpans.length > 0) return splitSpans;
  }

  // Pass 4: Idiom with literal middle "it" replaced by an explicit noun phrase (e.g. "take it for granted" -> "took his kindness for granted")
  const hasMiddleIt = slots.some(
    (s, idx) =>
      idx > 0 &&
      idx < slots.length - 1 &&
      s.kind === 'word' &&
      s.alternatives.length === 1 &&
      s.alternatives[0] === 'it'
  );
  if (hasMiddleIt) {
    const itExpandedSlots: PatternSlot[] = slots.map((s, idx) =>
      idx > 0 &&
      idx < slots.length - 1 &&
      s.kind === 'word' &&
      s.alternatives.length === 1 &&
      s.alternatives[0] === 'it'
        ? { kind: 'entity', optional: false }
        : s
    );
    const itSpans = runPass(itExpandedSlots, true, false);
    if (itSpans.length > 0) return itSpans;
  }

  // Pass 5: Single-typo tolerance for multi-word phrases (e.g. "come imto view" -> "came into view")
  // Requires at least one word to match strictly/via inflection and allows at most one 1-char typo on a >=4-letter word.
  if (slots.length >= 2 && slots.every((s) => s.kind === 'word')) {
    const spans: PhraseMatchSpan[] = [];
    const wordSlots = slots as Array<{ kind: 'word'; alternatives: string[]; optional: boolean }>;
    const nSlots = wordSlots.length;
    let i = 0;
    while (i + nSlots <= wordTokens.length) {
      let fuzzyUsed = 0;
      let exactOrInflectCount = 0;
      let ok = true;
      for (let k = 0; k < nSlots; k += 1) {
        const w = wordTokens[i + k].normalized;
        const alts = wordSlots[k].alternatives;
        if (matchWordSlot(w, alts, true, true)) {
          exactOrInflectCount += 1;
        } else if (
          fuzzyUsed === 0 &&
          alts.some((alt) => editDistanceAtMostOne(w, alt))
        ) {
          fuzzyUsed += 1;
        } else {
          ok = false;
          break;
        }
      }
      if (ok && fuzzyUsed === 1 && exactOrInflectCount >= nSlots - 1) {
        spans.push({ startWordIndex: i, endWordIndex: i + nSlots - 1 });
        i += nSlots;
      } else {
        i += 1;
      }
    }
    if (spans.length > 0) return spans;
  }

  return [];
}

/**
 * Returns the set of wordIndex positions in wordTokens that match the given English phrase.
 */
export function matchEnglishPhraseIndices(
  wordTokens: SentenceToken[],
  phrase: string,
  allowInflection = true
): Set<number> {
  const matched = new Set<number>();
  const spans = matchEnglishPhraseSpans(wordTokens, phrase, allowInflection);
  for (const span of spans) {
    for (let idx = span.startWordIndex; idx <= span.endWordIndex; idx++) {
      matched.add(idx);
    }
  }
  return matched;
}

const ZH_STOP_SINGLE_CHARS = new Set([
  '的', '了', '着', '过', '是', '在', '有', '去', '来', '一', '个', '这', '那',
  '和', '与', '或', '就', '都', '很', '太', '也', '还', '把', '被', '给', '让',
  '到', '得', '地', '吧', '吗', '呢', '啊', '呀', '哦', '嗯', '不', '没',
]);

function extractChineseCandidates(rawMeaning?: string): string[] {
  if (!rawMeaning) return [];
  // Remove parenthetical annotations like （倒霉事里的） or (informal)
  const cleaned = rawMeaning
    .replace(/（[^）]*）/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/["'“”‘’]/g, ' ');

  const rawParts = cleaned
    .split(/[、，,/；;。！？!?|\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const candidates = new Set<string>();
  for (const part of rawParts) {
    // Only keep parts that contain Chinese characters
    if (!/[\u4e00-\u9fff]/.test(part)) continue;
    // Strip leading polite/aspect filler prefixes if longer than 2 chars
    const stripped = part.replace(/^(有点|非常|特别|用来|表示|指|去|很|太)/, '');
    if (part.length >= 2) {
      candidates.add(part);
    } else if (part.length === 1 && !ZH_STOP_SINGLE_CHARS.has(part)) {
      candidates.add(part);
    }
    if (stripped.length >= 2 && stripped !== part) {
      candidates.add(stripped);
    }
  }

  // Sort longest first so specific multi-character phrases always beat shorter fragments
  return Array.from(candidates).sort((a, b) => b.length - a.length);
}

export function hasLocalChineseMeaningMatch(translation: string, meaning?: string): boolean {
  if (!translation || !meaning) return false;
  const parts = extractChineseCandidates(meaning).filter((c) => c.length >= 2);
  return parts.some((cand) => translation.includes(cand));
}

/**
 * Splits a Chinese translation string into styled segments:
 * - 'target' (Deep Warm Amber bold): synchronized with the current card's core expression
 * - 'collected' (Warm Botanical Teal bold): synchronized with collected vocabulary present in the English sentence
 * - 'plain': standard body text
 */
export function buildChineseHighlightSegments(
  translation: string,
  options: {
    zhHighlight?: string;
    targetChineseMeaning?: string;
    extraTargetHints?: string[];
    explicitCollectedHighlights?: string[];
    matchedCollectedMeanings?: string[];
  }
): { segments: ChineseHighlightSegment[]; hasTargetMatch: boolean } {
  if (!translation) return { segments: [], hasTargetMatch: false };

  const charKind: Array<'plain' | 'target' | 'collected'> = new Array(translation.length).fill(
    'plain'
  );

  const markRange = (start: number, length: number, kind: 'target' | 'collected'): boolean => {
    if (start < 0 || length <= 0) return false;
    // Never overwrite an already-marked region (target runs first, so target always wins)
    for (let i = start; i < start + length; i++) {
      if (charKind[i] !== 'plain') return false;
    }
    for (let i = start; i < start + length; i++) {
      charKind[i] = kind;
    }
    return true;
  };

  // 1. Target core expression Chinese highlight (Priority 1: explicit zhHighlight)
  let targetMatched = false;
  const explicit = options.zhHighlight?.trim();
  if (explicit) {
    const idx = translation.indexOf(explicit);
    if (idx !== -1) {
      targetMatched = markRange(idx, explicit.length, 'target');
    }
  }

  // 1b. Fallback for older cards without explicit zhHighlight: match from chineseMeaning + collocation hints
  if (!targetMatched) {
    const hintPool: string[] = [];
    if (options.targetChineseMeaning) {
      hintPool.push(...extractChineseCandidates(options.targetChineseMeaning));
    }
    for (const h of options.extraTargetHints || []) {
      hintPool.push(...extractChineseCandidates(h));
    }
    const targetCandidates = Array.from(new Set(hintPool))
      .filter((c) => c.length >= 2)
      .sort((a, b) => b.length - a.length);

    for (const cand of targetCandidates) {
      const idx = translation.indexOf(cand);
      if (idx !== -1 && markRange(idx, cand.length, 'target')) {
        targetMatched = true;
        break;
      }
    }
  }

  // 2a. Explicit aligned Chinese highlights for collected vocabulary (allows exact 1+ char verbatim matches)
  const explicitCollected = Array.from(
    new Set(
      (options.explicitCollectedHighlights || [])
        .map((s) => s.trim())
        .filter((s) => s.length >= 1)
    )
  ).sort((a, b) => b.length - a.length);

  for (const cand of explicitCollected) {
    let searchFrom = 0;
    while (searchFrom < translation.length) {
      const idx = translation.indexOf(cand, searchFrom);
      if (idx === -1) break;
      markRange(idx, cand.length, 'collected');
      searchFrom = idx + cand.length;
    }
  }

  // 2b. Fallback dictionary-meaning highlights for collected vocabulary without explicit alignment
  const collectedCandidates: string[] = [];
  for (const meaning of options.matchedCollectedMeanings || []) {
    const parts = extractChineseCandidates(meaning).filter((c) => c.length >= 2);
    collectedCandidates.push(...parts);
  }
  const uniqueCollected = Array.from(new Set(collectedCandidates)).sort(
    (a, b) => b.length - a.length
  );

  for (const cand of uniqueCollected) {
    let searchFrom = 0;
    while (searchFrom < translation.length) {
      const idx = translation.indexOf(cand, searchFrom);
      if (idx === -1) break;
      markRange(idx, cand.length, 'collected');
      searchFrom = idx + cand.length;
    }
  }

  // Merge adjacent characters with the same kind into clean segments
  const segments: ChineseHighlightSegment[] = [];
  for (let i = 0; i < translation.length; i++) {
    const kind = charKind[i];
    if (segments.length > 0 && segments[segments.length - 1].kind === kind) {
      segments[segments.length - 1].text += translation[i];
    } else {
      segments.push({ text: translation[i], kind });
    }
  }

  return { segments, hasTargetMatch: targetMatched };
}

const ZH_ALIGN_STORAGE_KEY = 'nativeflow_zh_highlight_cache_v1';
const memoryZhAlignCache = new Map<string, string>();

export function readZhAlignCache(key: string): string | undefined {
  if (memoryZhAlignCache.has(key)) return memoryZhAlignCache.get(key);
  try {
    const raw = localStorage.getItem(ZH_ALIGN_STORAGE_KEY);
    if (!raw) return undefined;
    const map = JSON.parse(raw) as Record<string, string>;
    if (typeof map[key] === 'string') {
      memoryZhAlignCache.set(key, map[key]);
      return map[key];
    }
  } catch {
    // ignore storage errors
  }
  return undefined;
}

export function writeZhAlignCache(key: string, value: string): void {
  memoryZhAlignCache.set(key, value);
  try {
    const raw = localStorage.getItem(ZH_ALIGN_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[key] = value;
    const keys = Object.keys(map);
    if (keys.length > 300) {
      for (const k of keys.slice(0, keys.length - 300)) {
        delete map[k];
      }
    }
    localStorage.setItem(ZH_ALIGN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

/**
 * Replaces occurrences (including inflected forms) of an English expression in a sentence with "[ ______ ]".
 */
export function maskEnglishExpressionInSentence(sentence: string, expression: string): string {
  if (!sentence || !expression) return sentence;
  const { tokens, wordTokens } = tokenizeEnglishSentence(sentence);
  const matched = matchEnglishPhraseIndices(wordTokens, expression, true);

  if (matched.size === 0) {
    const escaped = expression.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return sentence.replace(new RegExp(escaped, 'gi'), '[ ______ ]');
  }

  let out = '';
  let insideMask = false;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.isWord) {
      if (matched.has(tok.wordIndex)) {
        if (!insideMask) {
          out += '[ ______ ]';
          insideMask = true;
        }
      } else {
        insideMask = false;
        out += tok.text;
      }
    } else {
      // Skip whitespace/punctuation sitting strictly between two consecutive masked words
      const nextWord = tokens.slice(i + 1).find((t) => t.isWord);
      if (insideMask && nextWord && matched.has(nextWord.wordIndex)) {
        continue;
      }
      insideMask = false;
      out += tok.text;
    }
  }

  return out;
}
