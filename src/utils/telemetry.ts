export type ClientTelemetryEventType =
  | 'review_session_started'
  | 'review_card_shown'
  | 'review_card_completed'
  | 'review_batch_completed'
  | 'sentence_prompt_shown'
  | 'sentence_submitted'
  | 'combo_prompt_shown'
  | 'combo_submitted'
  | 'card_added';

export type ClientTelemetryMode = 'lite' | 'flashcard' | 'combo' | 'add';

const VISITOR_ID_KEY = 'nativeflow_visitor_id_v1';

export function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && existing.length >= 8) {
      return existing;
    }
    const created = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_ID_KEY, created);
    return created;
  } catch {
    return `v_mem_${Date.now().toString(36)}`;
  }
}

export function createTelemetrySessionId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function trackLearningEvent(params: {
  eventType: ClientTelemetryEventType;
  mode: ClientTelemetryMode;
  sessionId: string;
  cardId?: string;
  meta?: Record<string, unknown>;
}): void {
  try {
    const visitorId = getOrCreateVisitorId();
    fetch('/api/telemetry/event', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Visitor-Id': visitorId,
      },
      body: JSON.stringify({
        sessionId: params.sessionId,
        visitorId,
        eventType: params.eventType,
        mode: params.mode,
        cardId: params.cardId,
        meta: params.meta,
      }),
      keepalive: true,
    }).catch(() => {
      // Silent best-effort telemetry; never disrupt learner UX
    });
  } catch {
    // Ignore telemetry failures
  }
}
