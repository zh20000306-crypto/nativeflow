import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import express, { NextFunction, Request, Response } from "express";
import path from "path";
import dotenv from "dotenv";
import {
  ALLOWED_EVENT_TYPES,
  ALLOWED_MODES,
  AnalyticsRange,
  TelemetryEventType,
  TelemetryMode,
  checkLoginRateLimit,
  claimInitialAdminPasscode,
  clearFailedLoginAttempts,
  createAdminSession,
  getAdminAuthStatus,
  getAiRequestLogs,
  getAnalyticsOverview,
  recordAiRequestLog,
  recordFailedLoginAttempt,
  recordLearningEvent,
  revokeAdminSessionToken,
  verifyAdminPasscode,
  verifyAdminSessionToken,
} from "./src/server/telemetryDb.ts";
import {
  checkAuthRateLimit,
  checkCanConsumeAiQuota,
  clearAuthFailures,
  consumeAiQuota,
  createInviteCode,
  deleteUserCard,
  ensureMvpTables,
  getAdminBetaOverview,
  getGlobalCachedExpression,
  getQuotaStatus,
  getUserById,
  getUserCardsWithSentences,
  loginBetaUser,
  recordAuthFailure,
  recordUserStudyCheckIn,
  registerBetaUser,
  revokeUserSessionToken,
  saveGlobalCachedExpression,
  syncLocalCardsToUser,
  updateBetaUserProfile,
  updateInviteCode,
  upsertSentenceAttempt,
  upsertUserCard,
  verifyUserSessionToken,
} from "./src/server/mvpDb.ts";

dotenv.config();

ensureMvpTables();

const app = express();
app.use(express.json({ limit: "2mb" }));

const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY || "";
if (!apiKey) {
  console.warn("⚠️ Warning: GEMINI_API_KEY is not set in environment variables! AI features will fail until GEMINI_API_KEY is configured.");
}

const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// In-memory caches for ultra-fast repeated responses
const analysisCache = new Map<string, any>();
const evaluationCache = new Map<string, any>();
const sentenceWordsCache = new Map<string, any>();
const wordLookupCache = new Map<string, any>();
const ttsCache = new Map<string, string>();

// Candidate models prioritizing currently available & low-latency models
const CANDIDATE_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
];

// Helper with 12s timeout per model so total worst-case stays under gateway timeout
function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMsg: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(timeoutMsg)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function extractJsonText(raw?: string): string {
  if (!raw) return "{}";
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  return trimmed;
}

function getVisitorId(req: Request): string | null {
  const headerVal = req.headers["x-visitor-id"];
  if (typeof headerVal === "string" && headerVal.trim()) {
    return headerVal.trim().slice(0, 80);
  }
  return null;
}

const SESSION_COOKIE_NAME = "nf_session";
const SESSION_COOKIE_MAX_AGE = 7 * 24 * 60 * 60; // 7 days
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

function parseCookieValue(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header || typeof header !== "string") return null;
  const pairs = header.split(";");
  for (const pair of pairs) {
    const eqIdx = pair.indexOf("=");
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    if (key === name) {
      const rawVal = pair.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawVal) || null;
      } catch {
        return rawVal || null;
      }
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers["x-forwarded-proto"];
  if (typeof proto === "string") {
    return proto.split(",")[0].trim().toLowerCase() === "https";
  }
  return Boolean(req.secure);
}

function setUserSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${SESSION_COOKIE_MAX_AGE}`,
  ];
  if (secure) {
    parts.push("SameSite=None", "Secure", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.append("Set-Cookie", parts.join("; "));
}

function clearUserSessionCookie(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "Max-Age=0",
  ];
  if (secure) {
    parts.push("SameSite=None", "Secure", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.append("Set-Cookie", parts.join("; "));
}

function isCsrfSafeForCookieAuth(req: Request): boolean {
  if (req.headers["x-requested-with"] === "NativeFlow-Client") {
    return true;
  }
  const origin = req.headers.origin;
  const hostHeader = req.headers["x-forwarded-host"] || req.headers.host;
  if (typeof origin === "string" && typeof hostHeader === "string") {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const expectedHost = hostHeader.split(",")[0].trim().toLowerCase();
      if (originHost && expectedHost && originHost === expectedHost) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

function resolveUserAuth(req: Request): { userId: string | null; viaCookie: boolean } {
  const bearer = getBearerToken(req);
  if (bearer) {
    const uid = verifyUserSessionToken(bearer);
    if (uid) return { userId: uid, viaCookie: false };
  }
  const cookieToken = parseCookieValue(req, SESSION_COOKIE_NAME);
  if (cookieToken) {
    const uid = verifyUserSessionToken(cookieToken);
    if (uid) return { userId: uid, viaCookie: true };
  }
  return { userId: null, viaCookie: false };
}

function getOptionalUserId(req: Request): string | null {
  return resolveUserAuth(req).userId;
}

function enforceAiQuotaOrRespond(req: Request, res: Response): {
  allowed: boolean;
  userId: string | null;
  visitorId: string | null;
  ip: string;
} {
  const userId = getOptionalUserId(req);
  const visitorId = getVisitorId(req);
  const ip = req.ip || "unknown";
  const check = checkCanConsumeAiQuota({ userId, visitorId, ip });
  if (!check.allowed) {
    res.status(429).json({
      error: check.error,
      code: check.code,
      quota: check.quota,
    });
    return { allowed: false, userId, visitorId, ip };
  }
  return { allowed: true, userId, visitorId, ip };
}

const requireUser = (req: Request, res: Response, next: NextFunction) => {
  const { userId, viaCookie } = resolveUserAuth(req);
  if (!userId) {
    return res.status(401).json({ error: "请先登录内测账号后再进行云端同步操作" });
  }
  if (
    viaCookie &&
    MUTATING_METHODS.has(req.method.toUpperCase()) &&
    !isCsrfSafeForCookieAuth(req)
  ) {
    return res.status(403).json({ error: "请求来源校验失败，请刷新页面后重试" });
  }
  (req as any).userId = userId;
  return next();
};

function extractTokenUsage(response: any) {
  const usage = response?.usageMetadata;
  const promptTokens = Number(usage?.promptTokenCount || 0);
  const outputTokens = Number(usage?.candidatesTokenCount || 0);
  const totalTokens = Number(usage?.totalTokenCount || promptTokens + outputTokens);
  return { promptTokens, outputTokens, totalTokens };
}

async function generateContentWithRetryAndFallback(params: {
  contents: any;
  config?: any;
}) {
  let lastError: any = null;
  let lastModel = CANDIDATE_MODELS[0];

  for (const model of CANDIDATE_MODELS) {
    lastModel = model;
    try {
      const modelConfig = { ...(params.config || {}) };
      if (model === "gemini-4-hydrogen" && !modelConfig.thinkingConfig) {
        modelConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: params.contents,
          config: modelConfig,
        }),
        12000,
        `Model ${model} timed out after 12s`
      );
      return { response, modelUsed: model };
    } catch (err: any) {
      lastError = err;
      const errMsg = err?.message || String(err);
      console.warn(`Model ${model} failed: ${errMsg}. Trying next candidate model...`);
    }
  }

  if (lastError && typeof lastError === "object") {
    lastError._lastModel = lastModel;
  }
  throw lastError;
}

function parseErrorMessage(error: any): string {
  if (!error) return "AI 批改服务暂时繁忙，请稍后重试";
  let msg = error.message || String(error);
  if (
    msg.includes("unregistered callers") ||
    msg.includes("API Key or other form of API consumer identity") ||
    msg.includes("without established identity") ||
    !apiKey
  ) {
    return "部署环境缺少 GEMINI_API_KEY。请在 Render 的 Environment 环境变量中添加 GEMINI_API_KEY（值填入你的 Gemini Key）后重新部署。";
  }
  if (msg.includes("Quota exceeded") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429")) {
    return "AI 请求频次稍快，请稍等数秒后点击立即重试";
  }
  if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("high demand") || msg.includes("overloaded")) {
    return "AI 节点当前访问量较大，请点击立即重试";
  }
  try {
    const parsed = JSON.parse(msg);
    if (parsed?.error?.message) {
      const pMsg = parsed.error.message;
      if (pMsg.includes("Quota exceeded") || pMsg.includes("RESOURCE_EXHAUSTED") || pMsg.includes("429")) {
        return "AI 请求频次稍快，请稍等数秒后点击立即重试";
      }
      return pMsg;
    }
  } catch {
    // not JSON
  }
  return msg;
}

// Endpoint: Analyze an English expression or word
app.post("/api/analyze-expression", async (req: Request, res: Response) => {
  const startTime = Date.now();
  const visitorId = getVisitorId(req);
  try {
    const { expression, contextHint } = req.body;
    if (!expression || typeof expression !== "string") {
      return res.status(400).json({ error: "Missing or invalid expression" });
    }

    const userId = getOptionalUserId(req);
    const ip = req.ip || "unknown";
    const promptVersion = "v9_2examples";
    const globalKey = `${expression.toLowerCase().trim()}:::${(contextHint || "").toLowerCase().trim()}`;
    const cacheKey = `${promptVersion}_${expression.toLowerCase().trim()}_${(contextHint || "").toLowerCase().trim()}`;

    if (analysisCache.has(cacheKey)) {
      const cached = analysisCache.get(cacheKey);
      if (
        cached &&
        Array.isArray(cached.examples) &&
        cached.examples.length >= 2 &&
        cached.examples[0]?.en &&
        Array.isArray(cached.collocations) &&
        cached.collocations.length > 0 &&
        cached.collocations[0]?.phrase
      ) {
        recordAiRequestLog({
          endpoint: "analyze-expression",
          modelUsed: "memory-cache",
          cacheHit: true,
          status: "success",
          httpStatus: 200,
          latencyMs: Date.now() - startTime,
          visitorId,
        });
        return res.json({ ...cached, _quota: getQuotaStatus({ userId, visitorId, ip }) });
      }
    }

    // Persistent cross-user SQLite dictionary cache (0 tokens & 0 quota deducted)
    const globalCached = getGlobalCachedExpression(globalKey, promptVersion);
    if (
      globalCached &&
      Array.isArray(globalCached.examples) &&
      globalCached.examples.length >= 1 &&
      globalCached.examples[0]?.en
    ) {
      analysisCache.set(cacheKey, globalCached);
      recordAiRequestLog({
        endpoint: "analyze-expression",
        modelUsed: "sqlite-global-cache",
        cacheHit: true,
        status: "success",
        httpStatus: 200,
        latencyMs: Date.now() - startTime,
        visitorId,
      });
      return res.json({ ...globalCached, _quota: getQuotaStatus({ userId, visitorId, ip }) });
    }

    const quotaGate = enforceAiQuotaOrRespond(req, res);
    if (!quotaGate.allowed) return;

    const prompt = `Analyze this English expression: "${expression}".
${contextHint ? `Context hint: ${contextHint}` : ""}

Act as an expert bilingual lexicographer (like the '不背单词' & Oxford/Collins editorial team).
Return comprehensive, high-impact native analysis in strictly structured JSON:
- expression: cleaned, canonical form
- phoneticUs: US IPA (e.g. /ˌkɔːl ɪt ə ˈdeɪ/)
- phoneticUk: UK IPA
- partOfSpeech: concise category (e.g. "口语习语", "短语动词", "形容词短语")
- chineseMeaning: accurate, concise Chinese translation (under 15 Chinese characters)
- englishDefinition: 1 clear, simple Oxford/Collins learner's English definition
- register: category tag, strictly either "日常生活" or "职场" (default to "日常生活" unless the expression is strictly corporate jargon)
- tags: array with either ["日常生活"] or ["职场"]
- level: CEFR (e.g. "A2", "B1", "B2", "C1", "C2")
- nuance: 2-3 sentence Chinese explanation of WHEN and WHY native speakers use this expression in everyday life, tone, emotion, and subtle differences
- collocations: 2-3 high-frequency everyday collocations, each MUST be an object with keys "phrase" and "translation", e.g. [{"phrase": "...", "translation": "..."}]
- examples: Provide 2 vivid, most high-frequency EVERYDAY LIFE scenarios where native speakers actually say "${expression}" in daily life (e.g. hanging out with friends, weekend trips, dining/coffee, shopping, family/home life, pets, weather, or fitness). STRICT RULE: DO NOT generate corporate, coding, meeting, finance, or office examples unless the user's Context hint explicitly requests workplace. Each scenario MUST be an object with:
  * "scene": specific daily-life scene tag in format "[生活场景 / 具体情境]" (e.g. "[朋友聚会 / 周末约饭]", "[居家生活 / 晚间放松]", "[出门旅行 / 突发状况]")
  * "scenarioDescription": 1 concise sentence in Chinese explaining when/why native speakers use it in this everyday life situation (e.g. "周末在家大扫除或逛街走累了，轻松提议今天就先到这儿去休息时")
  * "en": an authentic, natural, spoken/conversational English sentence demonstrating natural usage in that exact everyday life scenario
  * "zh": accurate, natural Chinese translation
- memoryHook: 1 memorable mnemonic hook or visual origin`;

    const { response, modelUsed } = await generateContentWithRetryAndFallback({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const parsed = JSON.parse(extractJsonText(response.text));
    const usage = extractTokenUsage(response);

    // Normalize collocations
    parsed.collocations = (Array.isArray(parsed.collocations) ? parsed.collocations : []).map((item: any) => {
      if (typeof item === 'string') {
        const parenMatch = item.match(/^(.*?)\s*[\(（](.*?)[\)）]\s*$/);
        if (parenMatch) {
          return { phrase: parenMatch[1].trim(), translation: parenMatch[2].trim() };
        }
        const dashMatch = item.split(/\s*[-–—:]\s*/);
        if (dashMatch.length > 1) {
          return { phrase: dashMatch[0].trim(), translation: dashMatch.slice(1).join(' ').trim() };
        }
        return { phrase: item.trim(), translation: '' };
      }
      return {
        phrase: item?.phrase || item?.collocation || item?.en || '',
        translation: item?.translation || item?.chinese || item?.zh || item?.meaning || '',
        note: item?.note || '',
      };
    }).filter((c: any) => c.phrase);

    if (parsed.collocations.length === 0) {
      parsed.collocations = [
        { phrase: `use "${expression}" naturally`, translation: '自然地运用该表达' },
        { phrase: `master "${expression}"`, translation: '熟练掌握该用法' },
      ];
    }

    // Normalize examples with 2 highest-frequency typical application scenarios
    parsed.examples = (Array.isArray(parsed.examples) ? parsed.examples : []).map((eg: any) => {
      if (typeof eg === 'string') {
        const parenMatch = eg.match(/^(.*?)\s*[\(（](.*?)[\)）]\s*$/);
        if (parenMatch) {
          return { en: parenMatch[1].trim(), zh: parenMatch[2].trim(), scene: '真实语境', scenarioDescription: '' };
        }
        return { en: eg.trim(), zh: '', scene: '真实语境', scenarioDescription: '' };
      }
      return {
        en: eg?.en || eg?.sentence || eg?.english || eg?.example || '',
        zh: eg?.zh || eg?.chinese || eg?.translation || eg?.meaning || '',
        scene: eg?.scene || eg?.category || eg?.tag || '真实语境',
        scenarioDescription: eg?.scenarioDescription || eg?.description || eg?.context || '',
      };
    }).filter((e: any) => e.en).slice(0, 2);

    if (parsed.examples.length === 0) {
      parsed.examples = [
        {
          scene: '[日常社交 / 随性闲聊]',
          scenarioDescription: '在非正式随性交流中自然运用',
          en: `Native speakers often say "${expression}" in casual conversations.`,
          zh: `母语者常在日常随性对话中使用 "${expression}"。`,
        },
      ];
    }

    // Ensure register is strictly '职场' or '日常生活'
    const regStr = String(parsed.register || '').toLowerCase();
    if (regStr.includes('职场') || regStr.includes('工作') || regStr.includes('商务') || regStr.includes('办公') || regStr.includes('面试')) {
      parsed.register = '职场';
      parsed.tags = ['职场'];
    } else {
      parsed.register = '日常生活';
      parsed.tags = ['日常生活'];
    }

    // Ensure nuance exists
    if (!parsed.nuance || typeof parsed.nuance !== 'string') {
      parsed.nuance = `该表达常用于母语者日常高频对话中，相比字面直译更加生动纯正，能够准确传递特定的语气与情感色彩。`;
    }

    analysisCache.set(cacheKey, parsed);
    saveGlobalCachedExpression(globalKey, promptVersion, parsed);
    const updatedQuota = consumeAiQuota({
      userId: quotaGate.userId,
      visitorId: quotaGate.visitorId,
      ip: quotaGate.ip,
    });
    recordAiRequestLog({
      endpoint: "analyze-expression",
      modelUsed,
      cacheHit: false,
      status: "success",
      httpStatus: 200,
      latencyMs: Date.now() - startTime,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      visitorId,
    });
    return res.json({ ...parsed, _quota: updatedQuota });
  } catch (error: any) {
    console.error("Error analyzing expression:", error);
    const friendlyError = parseErrorMessage(error);
    recordAiRequestLog({
      endpoint: "analyze-expression",
      modelUsed: error?._lastModel || CANDIDATE_MODELS[0],
      cacheHit: false,
      status: "error",
      httpStatus: 503,
      latencyMs: Date.now() - startTime,
      errorMessage: error?.message || friendlyError,
      visitorId,
    });
    return res.status(503).json({ error: friendlyError });
  }
});

// Endpoint: Generate dynamic extra scenarios for an expression
app.post("/api/generate-scenarios", async (req: Request, res: Response) => {
  const startTime = Date.now();
  const visitorId = getVisitorId(req);
  try {
    const { expression } = req.body;
    if (!expression) {
      return res.status(400).json({ error: "Missing expression" });
    }

    const quotaGate = enforceAiQuotaOrRespond(req, res);
    if (!quotaGate.allowed) return;

    const prompt = `Generate 3 fresh, diverse, realistic EVERYDAY LIFE situational practice prompts in Chinese for practicing the English expression "${expression}".
Each scenario should be 1-2 sentences with an everyday-life category prefix like [朋友聚会], [周末出游], [居家生活], [咖啡闲聊], [美食探店], [购物砍价].
Return ONLY a valid JSON object:
{
  "scenarios": [
    "[场景名称]：描述具体生活情境与想表达的意图...",
    "[场景名称]：描述具体生活情境与想表达的意图...",
    "[场景名称]：描述具体生活情境与想表达的意图..."
  ]
}`;

    const { response, modelUsed } = await generateContentWithRetryAndFallback({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const parsed = JSON.parse(extractJsonText(response.text));
    const usage = extractTokenUsage(response);
    const updatedQuota = consumeAiQuota({
      userId: quotaGate.userId,
      visitorId: quotaGate.visitorId,
      ip: quotaGate.ip,
    });
    recordAiRequestLog({
      endpoint: "generate-scenarios",
      modelUsed,
      cacheHit: false,
      status: "success",
      httpStatus: 200,
      latencyMs: Date.now() - startTime,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      visitorId,
    });
    return res.json({ ...parsed, _quota: updatedQuota });
  } catch (error: any) {
    console.error("Error generating scenarios:", error);
    recordAiRequestLog({
      endpoint: "generate-scenarios",
      modelUsed: error?._lastModel || CANDIDATE_MODELS[0],
      cacheHit: false,
      status: "error",
      httpStatus: 500,
      latencyMs: Date.now() - startTime,
      errorMessage: error?.message || "Failed to generate scenarios",
      visitorId,
    });
    return res.status(500).json({ error: "Failed to generate scenarios" });
  }
});

// Endpoint: Deep sentence word-by-word breakdown, phonetics, and contextual definitions
app.post("/api/analyze-sentence-words", async (req: Request, res: Response) => {
  const startTime = Date.now();
  const visitorId = getVisitorId(req);
  try {
    const { sentence, expression, translationHint } = req.body;
    if (!sentence || typeof sentence !== "string") {
      return res.status(400).json({ error: "Missing or invalid sentence" });
    }

    const cacheKey = `v1_sent_${sentence.toLowerCase().trim()}:::${(expression || "").toLowerCase().trim()}`;
    if (sentenceWordsCache.has(cacheKey)) {
      recordAiRequestLog({
        endpoint: "analyze-sentence-words",
        modelUsed: "memory-cache",
        cacheHit: true,
        status: "success",
        httpStatus: 200,
        latencyMs: Date.now() - startTime,
        visitorId,
      });
      return res.json(sentenceWordsCache.get(cacheKey));
    }

    // Lightweight in-card reading aid: cached and exempt from main 2-trial / 5-daily AI quota

    const safeSentence = sentence.replace(/"/g, '\\"');
    const prompt = `Analyze this English sentence for an English language learner:
Sentence: "${safeSentence}"
${expression ? `Target Expression: "${expression}"` : ""}
${translationHint ? `Reference Translation: "${translationHint}"` : ""}

Act as an expert bilingual lexicographer (Oxford/Collins & 不背单词).
Provide a structured linguistic and phonetic breakdown in strict JSON:
{
  "sentence": "${safeSentence}",
  "translation": "Accurate, natural Chinese translation of this sentence",
  "tokens": [
    {
      "word": "word as appears in sentence",
      "lemma": "dictionary base form (e.g. troubleshoot)",
      "phonetic": "US IPA phonetic (e.g. /ˈtrʌbəlˌʃuːtɪŋ/)",
      "partOfSpeech": "e.g. v. / n. / adj. / phr. / adv.",
      "meaning": "accurate concise Chinese meaning in THIS specific context",
      "isTarget": true
    }
  ],
  "keyPhrases": [
    {
      "phrase": "e.g. six hours straight",
      "meaning": "e.g. 连续6个小时整"
    }
  ],
  "grammarBreakdown": "1-2 sentences in Chinese explaining key grammar/sentence structure",
  "nuanceNote": "1-2 sentences in Chinese explaining why native speakers choose this wording, tone, and practical communicative effect"
}`;

    const { response, modelUsed } = await generateContentWithRetryAndFallback({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const parsed = JSON.parse(extractJsonText(response.text));
    const usage = extractTokenUsage(response);

    // Defensive formatting
    if (!Array.isArray(parsed.tokens)) {
      parsed.tokens = [];
    }
    if (!Array.isArray(parsed.keyPhrases)) {
      parsed.keyPhrases = [];
    }
    if (!parsed.translation) {
      parsed.translation = translationHint || "";
    }

    sentenceWordsCache.set(cacheKey, parsed);
    recordAiRequestLog({
      endpoint: "analyze-sentence-words",
      modelUsed,
      cacheHit: false,
      status: "success",
      httpStatus: 200,
      latencyMs: Date.now() - startTime,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      visitorId,
    });
    return res.json(parsed);
  } catch (error: any) {
    console.error("Error analyzing sentence words:", error);
    const friendlyError = parseErrorMessage(error);
    recordAiRequestLog({
      endpoint: "analyze-sentence-words",
      modelUsed: error?._lastModel || CANDIDATE_MODELS[0],
      cacheHit: false,
      status: "error",
      httpStatus: 503,
      latencyMs: Date.now() - startTime,
      errorMessage: error?.message || friendlyError,
      visitorId,
    });
    return res.status(503).json({ error: friendlyError });
  }
});

// Endpoint: Fast dictionary lookup for word selection (Daily English Listening style popover)
app.post("/api/lookup-word", async (req: Request, res: Response) => {
  const startTime = Date.now();
  const visitorId = getVisitorId(req);
  try {
    const { word, sentenceContext } = req.body;
    if (!word || typeof word !== "string") {
      return res.status(400).json({ error: "Missing or invalid word" });
    }

    const cleanWord = word.trim().replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '');
    if (!cleanWord) {
      return res.status(400).json({ error: "Invalid word" });
    }

    const cacheKey = `${cleanWord.toLowerCase()}:::${(sentenceContext || '').toLowerCase().slice(0, 80)}`;
    if (wordLookupCache.has(cacheKey)) {
      recordAiRequestLog({
        endpoint: "lookup-word",
        modelUsed: "memory-cache",
        cacheHit: true,
        status: "success",
        httpStatus: 200,
        latencyMs: Date.now() - startTime,
        visitorId,
      });
      return res.json(wordLookupCache.get(cacheKey));
    }

    // Lightweight tap-to-lookup dictionary aid: cached and exempt from main 2-trial / 5-daily AI quota

    const prompt = `Act as an authoritative English-Chinese dictionary (like Collins COBUILD, Oxford Advanced, 欧路/每日英语听力词典).
Look up the word "${cleanWord}"${sentenceContext ? ` within this sentence context: "${sentenceContext}"` : ""}.

Return strictly structured JSON:
{
  "word": "${cleanWord}",
  "lemma": "base/dictionary form (e.g. run for running, child for children)",
  "phoneticUs": "US IPA phonetic (e.g. /ˈtrʌbəlˌʃuːt/)",
  "phoneticUk": "UK IPA phonetic (e.g. /ˈtrʌbəlˌʃuːt/)",
  "partOfSpeech": "e.g. vt. / vi. / n. / adj. / adv. / phr.",
  "contextualMeaning": "Accurate, concise Chinese translation in the current context",
  "definitions": [
    {
      "pos": "e.g. vt.",
      "meaning": "common Chinese definition 1",
      "enDef": "concise English definition if helpful"
    },
    {
      "pos": "e.g. n.",
      "meaning": "common Chinese definition 2"
    }
  ],
  "commonPhrases": [
    { "phrase": "high-frequency collocation 1", "meaning": "Chinese translation" },
    { "phrase": "high-frequency collocation 2", "meaning": "Chinese translation" }
  ],
  "inflections": "e.g. 复数: -s | 过去式: -ed | 现在分词: -ing"
}`;

    const { response, modelUsed } = await generateContentWithRetryAndFallback({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const parsed = JSON.parse(extractJsonText(response.text));
    const usage = extractTokenUsage(response);
    if (!parsed.word) parsed.word = cleanWord;
    if (!parsed.lemma) parsed.lemma = cleanWord;
    if (!Array.isArray(parsed.definitions)) parsed.definitions = [];
    if (!Array.isArray(parsed.commonPhrases)) parsed.commonPhrases = [];

    wordLookupCache.set(cacheKey, parsed);
    recordAiRequestLog({
      endpoint: "lookup-word",
      modelUsed,
      cacheHit: false,
      status: "success",
      httpStatus: 200,
      latencyMs: Date.now() - startTime,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      visitorId,
    });
    return res.json(parsed);
  } catch (error: any) {
    console.error("Error looking up word:", error);
    const friendlyError = parseErrorMessage(error);
    recordAiRequestLog({
      endpoint: "lookup-word",
      modelUsed: error?._lastModel || CANDIDATE_MODELS[0],
      cacheHit: false,
      status: "error",
      httpStatus: 503,
      latencyMs: Date.now() - startTime,
      errorMessage: error?.message || friendlyError,
      visitorId,
    });
    return res.status(503).json({ error: friendlyError });
  }
});

// Endpoint: High-fidelity natural AI voice generation (gemini-3.8-flash-lite-tts)
app.post("/api/tts", async (req: Request, res: Response) => {
  const startTime = Date.now();
  const visitorId = getVisitorId(req);
  try {
    const { text, voice = "Kore" } = req.body;
    if (!text || typeof text !== "string") {
      return res.status(400).json({ error: "Missing or invalid text" });
    }

    const cleanText = text.trim();
    if (!cleanText) {
      return res.status(400).json({ error: "Empty text" });
    }

    const cacheKey = `${voice}_${cleanText.toLowerCase()}`;
    if (ttsCache.has(cacheKey)) {
      recordAiRequestLog({
        endpoint: "tts",
        modelUsed: "memory-cache",
        cacheHit: true,
        status: "success",
        httpStatus: 200,
        latencyMs: Date.now() - startTime,
        visitorId,
      });
      return res.json({ audio: ttsCache.get(cacheKey), format: "audio/wav" });
    }

    // Call gemini-3.8-flash-lite-tts with 8s timeout to avoid blocking
    const response = await withTimeout(
      ai.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: "Natural, native American English speaker with authentic conversational intonation, proper pauses, and clear pronunciation",
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice || "Kore" },
            },
          },
        },
      }),
      8000,
      "TTS request timed out"
    );

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error("No audio returned from Gemini TTS");
    }

    const usage = extractTokenUsage(response);
    ttsCache.set(cacheKey, base64Audio);
    recordAiRequestLog({
      endpoint: "tts",
      modelUsed: "gemini-3.8-flash-lite-tts",
      cacheHit: false,
      status: "success",
      httpStatus: 200,
      latencyMs: Date.now() - startTime,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      visitorId,
    });
    return res.json({ audio: base64Audio, format: "audio/wav" });
  } catch (error: any) {
    console.warn("TTS generation warning (client will use enhanced local voice):", error?.message || error);
    recordAiRequestLog({
      endpoint: "tts",
      modelUsed: "gemini-3.8-flash-lite-tts",
      cacheHit: false,
      status: "error",
      httpStatus: 503,
      latencyMs: Date.now() - startTime,
      errorMessage: error?.message || "TTS service unavailable",
      visitorId,
    });
    return res.status(503).json({ error: "TTS service unavailable, use local fallback" });
  }
});

// Endpoint: Evaluate user sentence (with scenario & reference example completeness check)
app.post("/api/evaluate-sentence", async (req: Request, res: Response) => {
  const startTime = Date.now();
  const visitorId = getVisitorId(req);
  try {
    const {
      expression,
      userSentence,
      scenarioChinese,
      scenarioDescription,
      referenceEnglish,
    } = req.body;
    if (!expression || !userSentence) {
      return res.status(400).json({ error: "Missing expression or userSentence" });
    }

    const cacheKey = `v7_complete_${expression.toLowerCase().trim()}:::${userSentence.toLowerCase().trim()}:::${(scenarioChinese || "").slice(0, 40)}:::${(referenceEnglish || "").slice(0, 40)}`;
    if (evaluationCache.has(cacheKey)) {
      recordAiRequestLog({
        endpoint: "evaluate-sentence",
        modelUsed: "memory-cache",
        cacheHit: true,
        status: "success",
        httpStatus: 200,
        latencyMs: Date.now() - startTime,
        visitorId,
      });
      return res.json(evaluationCache.get(cacheKey));
    }

    const quotaGate = enforceAiQuotaOrRespond(req, res);
    if (!quotaGate.allowed) return;

    const hasScenarioTarget = Boolean(
      (scenarioChinese && String(scenarioChinese).trim()) ||
        (referenceEnglish && String(referenceEnglish).trim())
    );

    const prompt = `You are a world-class bilingual native English speaking and writing coach.
Target English expression to practice: "${expression}"
User's submitted input: "${userSentence}"
${scenarioChinese ? `Target Real-Life Chinese Meaning/Prompt (用户本应表达的完整意思): "${scenarioChinese}"` : ""}
${referenceEnglish ? `Reference Native Example Sentence (标准参考例句): "${referenceEnglish}"` : ""}
${scenarioDescription ? `Situational Background: "${scenarioDescription}"` : ""}

TASK & GOAL:
The user is practicing whether they can naturally recall and evoke "${expression}" in a real-life scenario: "我会不会在这个场景想到并用它？"

${
  hasScenarioTarget
    ? `1. STRICT COMPLETENESS CHECK AGAINST EXAMPLE & SCENARIO:
Compare the user's input semantically against BOTH the Target Chinese Meaning ("${scenarioChinese || ""}") and the Reference Native Example ("${referenceEnglish || ""}").
- Check if the user expressed the COMPLETE core meaning (all key clauses, cause/effect, conditions, subject/action, or details from the scenario) OR if they only typed a short fragment / isolated phrase (e.g. just "${expression}") or left out part of the scenario's meaning.
- If the user omitted part of the meaning or only wrote a fragment:
  * Set "isSentenceComplete": false.
  * List each omitted part specifically in Chinese in "missingParts" (e.g. ["缺少前提情境或动作背景", "漏掉了后半句的原因/结果"]).
  * Deduct points from "score":
    - Fragment / only typed the target phrase without a full sentence: score <= 55, status = "needs_work".
    - Missing a major clause or half the meaning: score between 55 and 74, status = "needs_work" or "minor_slip".
    - Missing a minor detail/modifier: score between 75 and 86, status = "minor_slip" or "natural".
  * Clearly point out the exact omissions in Chinese in "feedback".
- If the user conveyed the full meaning accurately (even using different valid wording or structure than the reference example):
  * Set "isSentenceComplete": true and "missingParts": [].`
    : `1. SENTENCE COMPLETENESS CHECK:
Check whether the user wrote a complete, meaningful sentence (not just an isolated fragment/word). If it is only an isolated fragment, set "isSentenceComplete": false, add a Chinese note in "missingParts", and deduct points (score <= 60).`
}

2. EXPRESSION & GRAMMAR CHECK:
Evaluate whether "${expression}" is used accurately and naturally, along with grammar, tense, and collocations.

3. COMPLETE NATIVE POLISH ("nativeAlternative"):
CRITICAL INSTRUCTION - TARGET EXPRESSION MUST BE PRESERVED AND MEANING MUST BE COMPLETE:
- In "nativeAlternative" (母语者润色版本), YOU MUST KEEP AND USE THE EXACT TARGET EXPRESSION "${expression}" (natural grammatical conjugations like past tense, gerund, or 3rd-person singular are allowed).
- NEVER REPLACE OR SUBSTITUTE "${expression}" WITH ANY SYNONYM.
- If the user's sentence was incomplete or missed parts of the Chinese prompt/reference example, "nativeAlternative" MUST be a COMPLETE, natural native sentence that covers the FULL intended scenario meaning while preserving "${expression}".

Return ONLY valid JSON matching the schema.`;

    const { response, modelUsed } = await generateContentWithRetryAndFallback({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.INTEGER },
            status: { type: Type.STRING },
            isGrammaticallyCorrect: { type: Type.BOOLEAN },
            isCollocationNatural: { type: Type.BOOLEAN },
            isSentenceComplete: { type: Type.BOOLEAN },
            missingParts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            feedback: { type: Type.STRING },
            nativeAlternative: { type: Type.STRING },
            alternativeAnalysis: { type: Type.STRING },
            praisePoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            "score",
            "status",
            "isGrammaticallyCorrect",
            "isCollocationNatural",
            "isSentenceComplete",
            "missingParts",
            "feedback",
            "nativeAlternative",
            "alternativeAnalysis",
            "praisePoints",
          ],
        },
      },
    });

    const parsed = JSON.parse(extractJsonText(response.text));
    const usage = extractTokenUsage(response);

    const validStatuses = new Set(["perfect", "natural", "minor_slip", "needs_work"]);
    const isComplete = typeof parsed.isSentenceComplete === "boolean" ? parsed.isSentenceComplete : true;
    const missingParts = Array.isArray(parsed.missingParts)
      ? parsed.missingParts.filter((item: any) => typeof item === "string" && item.trim().length > 0)
      : [];

    const rawScore = typeof parsed.score === "number" ? Math.max(0, Math.min(100, Math.round(parsed.score))) : 85;
    const computedStatus = validStatuses.has(parsed.status)
      ? parsed.status
      : rawScore >= 90
      ? "perfect"
      : rawScore >= 78
      ? "natural"
      : rawScore >= 65
      ? "minor_slip"
      : "needs_work";

    // Ensure fallback defaults so frontend never breaks
    const safeResult = {
      score: rawScore,
      status: computedStatus,
      isGrammaticallyCorrect: parsed.isGrammaticallyCorrect ?? true,
      isCollocationNatural: parsed.isCollocationNatural ?? true,
      isSentenceComplete: isComplete,
      missingParts,
      feedback: parsed.feedback || "造句地道自然，用词准确契合语境。",
      nativeAlternative: parsed.nativeAlternative || referenceEnglish || userSentence,
      alternativeAnalysis: parsed.alternativeAnalysis || "母语者常用更加地道轻盈的口语搭配。",
      praisePoints: Array.isArray(parsed.praisePoints) && parsed.praisePoints.length > 0 ? parsed.praisePoints : ["积极产出练习"],
    };

    evaluationCache.set(cacheKey, safeResult);
    const updatedQuota = consumeAiQuota({
      userId: quotaGate.userId,
      visitorId: quotaGate.visitorId,
      ip: quotaGate.ip,
    });
    recordAiRequestLog({
      endpoint: "evaluate-sentence",
      modelUsed,
      cacheHit: false,
      status: "success",
      httpStatus: 200,
      latencyMs: Date.now() - startTime,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      visitorId,
    });
    return res.json({ ...safeResult, _quota: updatedQuota });
  } catch (error: any) {
    console.error("Error evaluating sentence:", error);
    const friendlyError = parseErrorMessage(error);
    recordAiRequestLog({
      endpoint: "evaluate-sentence",
      modelUsed: error?._lastModel || CANDIDATE_MODELS[0],
      cacheHit: false,
      status: "error",
      httpStatus: 503,
      latencyMs: Date.now() - startTime,
      errorMessage: error?.message || friendlyError,
      visitorId,
    });
    return res.status(503).json({ error: friendlyError });
  }
});


// ============================================================================
// Closed-Beta Telemetry & Admin-Only Analytics API
// ============================================================================

app.post("/api/telemetry/event", (req: Request, res: Response) => {
  try {
    const { sessionId, visitorId, eventType, mode, cardId, meta } = req.body || {};
    if (
      typeof eventType !== "string" ||
      !ALLOWED_EVENT_TYPES.has(eventType as TelemetryEventType)
    ) {
      return res.status(400).json({ error: "Invalid eventType" });
    }
    if (typeof mode !== "string" || !ALLOWED_MODES.has(mode as TelemetryMode)) {
      return res.status(400).json({ error: "Invalid mode" });
    }
    if (typeof sessionId !== "string" || !sessionId.trim()) {
      return res.status(400).json({ error: "Missing sessionId" });
    }

    const resolvedVisitorId =
      (typeof visitorId === "string" && visitorId.trim()) ||
      getVisitorId(req) ||
      "anonymous";

    recordLearningEvent({
      sessionId,
      visitorId: resolvedVisitorId,
      eventType: eventType as TelemetryEventType,
      mode: mode as TelemetryMode,
      cardId: typeof cardId === "string" ? cardId : null,
      meta: meta && typeof meta === "object" && !Array.isArray(meta) ? meta : null,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("Error recording telemetry event:", err);
    return res.status(500).json({ error: "Failed to record event" });
  }
});

const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  const token = getBearerToken(req);
  if (!verifyAdminSessionToken(token)) {
    return res.status(401).json({ error: "管理员身份未认证或已过期，请重新验证" });
  }
  return next();
};

app.get("/api/admin/auth/status", (req: Request, res: Response) => {
  const status = getAdminAuthStatus();
  const authenticated = verifyAdminSessionToken(getBearerToken(req));
  return res.json({
    ...status,
    authenticated,
  });
});

app.post("/api/admin/auth/setup", (req: Request, res: Response) => {
  const clientIp = req.ip || "unknown";
  const rateCheck = checkLoginRateLimit(clientIp);
  if (!rateCheck.allowed) {
    return res.status(429).json({
      error: `尝试过于频繁，请在 ${rateCheck.retryAfterSeconds} 秒后重试`,
    });
  }

  const passcode = typeof req.body?.passcode === "string" ? req.body.passcode : "";
  const result = claimInitialAdminPasscode(passcode);
  if (!result.ok) {
    recordFailedLoginAttempt(clientIp);
    return res.status(400).json({ error: result.error || "初始化失败" });
  }

  clearFailedLoginAttempts(clientIp);
  const session = createAdminSession();
  return res.json({ ok: true, token: session.token, expiresAt: session.expiresAt });
});

app.post("/api/admin/auth/login", (req: Request, res: Response) => {
  const clientIp = req.ip || "unknown";
  const rateCheck = checkLoginRateLimit(clientIp);
  if (!rateCheck.allowed) {
    return res.status(429).json({
      error: `尝试过于频繁，请在 ${rateCheck.retryAfterSeconds} 秒后重试`,
    });
  }

  const passcode = typeof req.body?.passcode === "string" ? req.body.passcode : "";
  if (!verifyAdminPasscode(passcode)) {
    recordFailedLoginAttempt(clientIp);
    return res.status(401).json({ error: "管理员口令不正确" });
  }

  clearFailedLoginAttempts(clientIp);
  const session = createAdminSession();
  return res.json({ ok: true, token: session.token, expiresAt: session.expiresAt });
});

app.post("/api/admin/auth/logout", (req: Request, res: Response) => {
  revokeAdminSessionToken(getBearerToken(req));
  return res.json({ ok: true });
});

const VALID_RANGES = new Set<AnalyticsRange>(["today", "7d", "30d", "all"]);

app.get("/api/admin/analytics/overview", requireAdmin, (req: Request, res: Response) => {
  try {
    const rawRange = String(req.query.range || "7d") as AnalyticsRange;
    const range: AnalyticsRange = VALID_RANGES.has(rawRange) ? rawRange : "7d";
    const overview = getAnalyticsOverview(range);
    return res.json(overview);
  } catch (err) {
    console.error("Failed to query analytics overview:", err);
    return res.status(500).json({ error: "统计数据查询失败" });
  }
});

app.get("/api/admin/analytics/logs", requireAdmin, (req: Request, res: Response) => {
  try {
    const rawRange = String(req.query.range || "7d") as AnalyticsRange;
    const range: AnalyticsRange = VALID_RANGES.has(rawRange) ? rawRange : "7d";
    const endpoint = typeof req.query.endpoint === "string" ? req.query.endpoint : "all";
    const rawStatus = String(req.query.status || "all");
    const status =
      rawStatus === "success" || rawStatus === "error" ? rawStatus : "all";
    const rawCache = String(req.query.cache || "all");
    const cacheFilter =
      rawCache === "live" || rawCache === "cache" ? rawCache : "all";
    const limit = Number(req.query.limit) || 100;

    const logs = getAiRequestLogs({
      range,
      endpoint,
      status,
      cacheFilter,
      limit,
    });
    return res.json({ logs });
  } catch (err) {
    console.error("Failed to query AI request logs:", err);
    return res.status(500).json({ error: "请求流水查询失败" });
  }
});

// ============================================================================
// MVP Closed-Beta Auth, Quota, Cloud Cards Sync & Admin Beta Management API
// ============================================================================

app.get("/api/auth/me", (req: Request, res: Response) => {
  try {
    const userId = getOptionalUserId(req);
    const visitorId = getVisitorId(req);
    const ip = req.ip || "unknown";
    const user = userId ? getUserById(userId) : null;
    const quota = getQuotaStatus({ userId: user?.id || null, visitorId, ip });
    return res.json({ user, quota });
  } catch (err) {
    console.error("Error in /api/auth/me:", err);
    return res.status(500).json({ error: "获取账户状态失败" });
  }
});

app.post("/api/auth/register", (req: Request, res: Response) => {
  const clientIp = req.ip || "unknown";
  const rate = checkAuthRateLimit(clientIp);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `尝试过于频繁，请在 ${rate.retryAfterSeconds} 秒后重试`,
    });
  }

  try {
    const { email, name, password, avatar, inviteCode } = req.body || {};
    const result = registerBetaUser({
      email: typeof email === "string" ? email : "",
      name: typeof name === "string" ? name : "",
      password: typeof password === "string" ? password : "",
      avatar: typeof avatar === "string" ? avatar : "🦊",
      inviteCode: typeof inviteCode === "string" ? inviteCode : "",
    });

    if (!result.ok) {
      recordAuthFailure(clientIp);
      return res.status(result.status).json({ error: result.error });
    }

    clearAuthFailures(clientIp);
    setUserSessionCookie(req, res, result.token);
    const quota = getQuotaStatus({ userId: result.user.id });
    return res.status(201).json({
      token: result.token,
      user: result.user,
      quota,
    });
  } catch (err) {
    console.error("Error in /api/auth/register:", err);
    return res.status(500).json({ error: "注册失败，请稍后重试" });
  }
});

app.post("/api/auth/login", (req: Request, res: Response) => {
  const clientIp = req.ip || "unknown";
  const rate = checkAuthRateLimit(clientIp);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `尝试过于频繁，请在 ${rate.retryAfterSeconds} 秒后重试`,
    });
  }

  try {
    const { email, password } = req.body || {};
    const result = loginBetaUser({
      email: typeof email === "string" ? email : "",
      password: typeof password === "string" ? password : "",
    });

    if (!result.ok) {
      recordAuthFailure(clientIp);
      return res.status(401).json({ error: result.error });
    }

    clearAuthFailures(clientIp);
    setUserSessionCookie(req, res, result.token);
    const quota = getQuotaStatus({ userId: result.user.id });
    return res.json({
      token: result.token,
      user: result.user,
      quota,
    });
  } catch (err) {
    console.error("Error in /api/auth/login:", err);
    return res.status(500).json({ error: "登录失败，请稍后重试" });
  }
});

app.post("/api/auth/logout", (req: Request, res: Response) => {
  const { viaCookie } = resolveUserAuth(req);
  if (viaCookie && !isCsrfSafeForCookieAuth(req)) {
    return res.status(403).json({ error: "请求来源校验失败，请刷新页面后重试" });
  }
  revokeUserSessionToken(getBearerToken(req));
  revokeUserSessionToken(parseCookieValue(req, SESSION_COOKIE_NAME));
  clearUserSessionCookie(req, res);
  return res.json({ ok: true });
});

app.post("/api/auth/checkin", requireUser, (req: Request, res: Response) => {
  try {
    const userId = String((req as any).userId);
    const requestedDate = typeof req.body?.date === "string" ? req.body.date : undefined;
    const result = recordUserStudyCheckIn(userId, requestedDate);
    if (!result) {
      return res.status(404).json({ error: "用户不存在" });
    }
    return res.json(result);
  } catch (err) {
    console.error("Error recording study check-in:", err);
    return res.status(500).json({ error: "打卡状态更新失败" });
  }
});

app.patch("/api/auth/profile", requireUser, (req: Request, res: Response) => {
  try {
    const userId = String((req as any).userId);
    const { name, avatar, dailyGoal } = req.body || {};
    const updated = updateBetaUserProfile(userId, {
      name: typeof name === "string" ? name : undefined,
      avatar: typeof avatar === "string" ? avatar : undefined,
      dailyGoal: typeof dailyGoal === "number" ? dailyGoal : undefined,
    });
    if (!updated) {
      return res.status(404).json({ error: "用户不存在" });
    }
    return res.json({ user: updated });
  } catch (err) {
    console.error("Error updating profile:", err);
    return res.status(500).json({ error: "资料更新失败" });
  }
});

app.get("/api/cards", requireUser, (req: Request, res: Response) => {
  try {
    const userId = String((req as any).userId);
    const cards = getUserCardsWithSentences(userId);
    return res.json({ cards });
  } catch (err) {
    console.error("Error fetching cloud cards:", err);
    return res.status(500).json({ error: "读取云端词库失败" });
  }
});

app.post("/api/cards/sync", requireUser, (req: Request, res: Response) => {
  try {
    const userId = String((req as any).userId);
    const { cards: localCards, streak, lastActiveDate } = req.body || {};
    const result = syncLocalCardsToUser(
      userId,
      Array.isArray(localCards) ? localCards : [],
      typeof streak === "number" ? streak : undefined,
      typeof lastActiveDate === "string" ? lastActiveDate : undefined
    );
    return res.json(result);
  } catch (err) {
    console.error("Error syncing local cards:", err);
    return res.status(500).json({ error: "云端词库合并同步失败" });
  }
});

app.post("/api/cards", requireUser, (req: Request, res: Response) => {
  try {
    const userId = String((req as any).userId);
    const card = req.body?.card || req.body;
    if (!card || typeof card.id !== "string" || !card.id.trim()) {
      return res.status(400).json({ error: "Invalid card payload" });
    }
    upsertUserCard(userId, card);
    return res.status(201).json({ ok: true, id: card.id });
  } catch (err) {
    console.error("Error creating cloud card:", err);
    return res.status(500).json({ error: "保存词卡失败" });
  }
});

app.patch("/api/cards/:cardId", requireUser, (req: Request, res: Response) => {
  try {
    const userId = String((req as any).userId);
    const cardId = String(req.params.cardId || "").trim();
    const card = req.body?.card || req.body;
    if (!cardId || !card || typeof card !== "object") {
      return res.status(400).json({ error: "Invalid card update payload" });
    }
    upsertUserCard(userId, { ...card, id: cardId });
    return res.json({ ok: true });
  } catch (err) {
    console.error("Error updating cloud card:", err);
    return res.status(500).json({ error: "更新词卡失败" });
  }
});

app.delete("/api/cards/:cardId", requireUser, (req: Request, res: Response) => {
  try {
    const userId = String((req as any).userId);
    const cardId = String(req.params.cardId || "").trim();
    if (!cardId) {
      return res.status(400).json({ error: "Missing cardId" });
    }
    const deleted = deleteUserCard(userId, cardId);
    return res.json({ ok: true, deleted });
  } catch (err) {
    console.error("Error deleting cloud card:", err);
    return res.status(500).json({ error: "删除词卡失败" });
  }
});

app.put("/api/cards/:cardId/sentences", requireUser, (req: Request, res: Response) => {
  try {
    const userId = String((req as any).userId);
    const cardId = String(req.params.cardId || "").trim();
    const record = req.body?.record || req.body;
    if (!cardId || !record || typeof record.id !== "string" || !record.sentence) {
      return res.status(400).json({ error: "Invalid sentence record payload" });
    }
    const { isNew } = upsertSentenceAttempt(userId, cardId, record);
    return res.json({ ok: true, isNew });
  } catch (err) {
    console.error("Error saving sentence attempt:", err);
    return res.status(500).json({ error: "保存历史造句失败" });
  }
});

app.get("/api/admin/beta/overview", requireAdmin, (_req: Request, res: Response) => {
  try {
    return res.json(getAdminBetaOverview());
  } catch (err) {
    console.error("Error loading admin beta overview:", err);
    return res.status(500).json({ error: "内测管理数据加载失败" });
  }
});

app.post("/api/admin/beta/invites", requireAdmin, (req: Request, res: Response) => {
  try {
    const { code, maxUses, note } = req.body || {};
    const result = createInviteCode({
      code: typeof code === "string" ? code : undefined,
      maxUses: typeof maxUses === "number" ? maxUses : Number(maxUses) || 20,
      note: typeof note === "string" ? note : "",
    });
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    return res.status(201).json({ invite: result.invite });
  } catch (err) {
    console.error("Error creating invite code:", err);
    return res.status(500).json({ error: "创建邀请码失败" });
  }
});

app.patch("/api/admin/beta/invites/:code", requireAdmin, (req: Request, res: Response) => {
  try {
    const code = String(req.params.code || "").trim();
    const { isActive, maxUses } = req.body || {};
    const ok = updateInviteCode(code, {
      isActive: typeof isActive === "boolean" ? isActive : undefined,
      maxUses: typeof maxUses === "number" ? maxUses : undefined,
    });
    if (!ok) {
      return res.status(404).json({ error: "邀请码不存在" });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error("Error updating invite code:", err);
    return res.status(500).json({ error: "更新邀请码状态失败" });
  }
});

// Ensure unmatched /api/* routes and Express errors on /api/* always return JSON (never SPA HTML)
app.use("/api", (_req: Request, res: Response) => {
  return res.status(404).json({ error: "API route not found" });
});

app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith("/api")) {
    console.error("Unhandled API error:", err);
    return res.status(err?.status || 500).json({
      error: parseErrorMessage(err),
    });
  }
  return next(err);
});

const isProd = process.env.NODE_ENV === "production";
const port = process.env.PORT || 3000;

async function startServer() {
  if (!isProd) {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(process.cwd(), "dist")));
    app.get("*", (_req, res) => {
      res.sendFile(path.resolve(process.cwd(), "dist", "index.html"));
    });
  }

  app.listen(Number(port), '0.0.0.0', () => {
    console.log(`NativeFlow server running on port ${port} (0.0.0.0)`);
  });
}

startServer();
