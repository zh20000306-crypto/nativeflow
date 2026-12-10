export type FlashDailyLimit = number | 'all';

export interface ReviewGoals {
  /** Number of expressions per daily flashcard quick-study session, or 'all' */
  flashDailyLimit: FlashDailyLimit;
  /** Number of expressions per daily lite sentence-practice batch */
  liteDailyLimit: number;
}

const STORAGE_KEY = 'nativeflow_review_goals_v1';

export const DEFAULT_REVIEW_GOALS: ReviewGoals = {
  flashDailyLimit: 10,
  liteDailyLimit: 3,
};

export const FLASH_LIMIT_PRESETS: FlashDailyLimit[] = [5, 10, 15, 20, 30, 'all'];
export const LITE_LIMIT_PRESETS: number[] = [3, 5, 8, 10];

export function clampFlashLimit(val: number): number {
  if (!Number.isFinite(val)) return 10;
  return Math.max(1, Math.min(200, Math.round(val)));
}

export function clampLiteLimit(val: number): number {
  if (!Number.isFinite(val)) return 3;
  return Math.max(1, Math.min(50, Math.round(val)));
}

export function loadReviewGoals(): ReviewGoals {
  if (typeof window === 'undefined') return DEFAULT_REVIEW_GOALS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_REVIEW_GOALS;
    const parsed = JSON.parse(raw);
    const flashDailyLimit: FlashDailyLimit =
      parsed?.flashDailyLimit === 'all'
        ? 'all'
        : typeof parsed?.flashDailyLimit === 'number'
        ? clampFlashLimit(parsed.flashDailyLimit)
        : DEFAULT_REVIEW_GOALS.flashDailyLimit;
    const liteDailyLimit: number =
      typeof parsed?.liteDailyLimit === 'number'
        ? clampLiteLimit(parsed.liteDailyLimit)
        : DEFAULT_REVIEW_GOALS.liteDailyLimit;
    return { flashDailyLimit, liteDailyLimit };
  } catch {
    return DEFAULT_REVIEW_GOALS;
  }
}

export function saveReviewGoals(goals: ReviewGoals): ReviewGoals {
  const normalized: ReviewGoals = {
    flashDailyLimit:
      goals.flashDailyLimit === 'all' ? 'all' : clampFlashLimit(goals.flashDailyLimit),
    liteDailyLimit: clampLiteLimit(goals.liteDailyLimit),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage quota / private-mode errors
    }
  }
  return normalized;
}

export function sliceByFlashLimit<T>(items: T[], limit: FlashDailyLimit): T[] {
  if (limit === 'all') return items;
  return items.slice(0, clampFlashLimit(limit));
}
