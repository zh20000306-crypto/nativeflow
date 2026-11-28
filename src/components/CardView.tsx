import React, { useState } from 'react';
import {
  Volume2,
  Star,
  Sparkles,
  History,
  Clock,
  Layers,
  Lightbulb,
  CheckCircle2,
  AlertCircle,
  Quote,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  BookOpen,
  Calendar,
} from 'lucide-react';
import { ExpressionCard } from '../types/card';
import { speakEnglish } from '../utils/audio';
import { InteractiveExampleSentence } from './InteractiveExampleSentence';
import { SentenceAnalysisModal } from './SentenceAnalysisModal';

interface CardViewProps {
  card: ExpressionCard;
  initialTab?: 'details' | 'sentences';
  onToggleStar: (id: string) => void;
  onNavigateToReview?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  currentIndex?: number;
  totalCards?: number;
  compact?: boolean;
}

export const CardView: React.FC<CardViewProps> = ({
  card,
  initialTab = 'details',
  onToggleStar,
  onNavigateToReview,
  onNext,
  onPrev,
  currentIndex,
  totalCards,
}) => {
  const [activeTab, setActiveTab] = useState<'details' | 'sentences'>(initialTab);
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const [copiedExampleIdx, setCopiedExampleIdx] = useState<number | null>(null);
  const [analysisTarget, setAnalysisTarget] = useState<{
    sentence: string;
    translation?: string;
    expression?: string;
  } | null>(null);

  React.useEffect(() => {
    setActiveTab(initialTab);
    setSentenceIdx(0);
  }, [card.id, initialTab]);

  const handleOpenAnalysis = (sentence: string, translation?: string, expr?: string) => {
    setAnalysisTarget({
      sentence,
      translation,
      expression: expr || card.expression,
    });
  };

  const handleCopyExample = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    setCopiedExampleIdx(idx);
    setTimeout(() => setCopiedExampleIdx(null), 1800);
  };

  return (
    <div className="bg-[#FFFEFA] dark:bg-stone-900 rounded-3xl border border-[#EAE2D6] dark:border-stone-800 shadow-sm overflow-hidden transition-all duration-300">
      {/* Top Bar */}
      <div className="px-6 py-4 bg-[#FAF6F0] dark:bg-stone-800/40 border-b border-[#EFE8DC] dark:border-stone-800 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <span className="px-2.5 py-1 rounded-md bg-[#F6EBDA] dark:bg-amber-950/70 text-[#8A4B0F] dark:text-amber-300 text-xs font-semibold border border-amber-200/70 dark:border-amber-800/60">
            {card.register || '日常生活'}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[#EFE8DC] dark:bg-stone-700/60 text-stone-700 dark:text-stone-300 text-[11px] font-mono font-medium">
            {card.level || 'B2'}
          </span>
          <span className="text-xs text-stone-400 dark:text-stone-500">
            {card.partOfSpeech}
          </span>
        </div>

        <div className="flex items-center space-x-2">
          {currentIndex !== undefined && totalCards !== undefined && (
            <span className="text-xs text-stone-400 dark:text-stone-500 font-mono font-medium mr-2">
              {currentIndex + 1} / {totalCards}
            </span>
          )}

          <button
            onClick={() => onToggleStar(card.id)}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              card.starred
                ? 'text-amber-500 bg-amber-50/80 dark:bg-amber-950/50'
                : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 hover:bg-[#F3ECE1] dark:hover:bg-stone-800'
            }`}
            title="收藏此卡片"
          >
            <Star className={`w-4 h-4 ${card.starred ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Hero Expression Header */}
      <div className="px-6 sm:px-8 pt-7 pb-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-3">
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-serif text-stone-900 dark:text-stone-100">
              {card.expression}
            </h1>

            {/* Pronunciations */}
            <div className="flex flex-wrap items-center gap-2.5 mt-2.5">
              {card.phoneticUs && (
                <button
                  type="button"
                  onClick={() => speakEnglish(card.expression, 'us')}
                  className="group flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-[#F3ECE1] dark:bg-stone-800 hover:bg-[#F6EBDA] dark:hover:bg-amber-950/40 text-stone-700 dark:text-stone-300 hover:text-amber-800 dark:hover:text-amber-300 transition-all text-xs font-mono cursor-pointer border border-transparent hover:border-amber-300 dark:hover:border-amber-800"
                >
                  <span className="font-sans font-bold text-amber-700 dark:text-amber-400 text-[10px]">
                    US
                  </span>
                  <span>{card.phoneticUs}</span>
                  <Volume2 className="w-3.5 h-3.5 group-hover:scale-110 transition-transform text-stone-400 group-hover:text-amber-600" />
                </button>
              )}

              {card.phoneticUk && (
                <button
                  type="button"
                  onClick={() => speakEnglish(card.expression, 'uk')}
                  className="group flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-[#F3ECE1] dark:bg-stone-800 hover:bg-[#F6EBDA] dark:hover:bg-amber-950/40 text-stone-700 dark:text-stone-300 hover:text-amber-800 dark:hover:text-amber-300 transition-all text-xs font-mono cursor-pointer border border-transparent hover:border-amber-300 dark:hover:border-amber-800"
                >
                  <span className="font-sans font-bold text-amber-700 dark:text-amber-400 text-[10px]">
                    UK
                  </span>
                  <span>{card.phoneticUk}</span>
                  <Volume2 className="w-3.5 h-3.5 group-hover:scale-110 transition-transform text-stone-400 group-hover:text-amber-600" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Bilingual Definition Box */}
        <div className="mt-5 p-4 sm:p-5 rounded-2xl bg-[#FAF6F0] dark:bg-amber-950/25 border border-[#EAE2D6] dark:border-amber-900/50 space-y-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-amber-800 dark:text-amber-400 font-semibold mb-1 flex items-center space-x-1.5">
              <span>🇨🇳 核心中文释义</span>
            </div>
            <p className="text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
              {card.chineseMeaning}
            </p>
          </div>

          {card.englishDefinition && (
            <div className="pt-2.5 border-t border-[#EAE2D6] dark:border-amber-900/40">
              <div className="text-[11px] uppercase tracking-wider text-stone-500 dark:text-stone-400 font-semibold mb-1 flex items-center justify-between">
                <span className="flex items-center space-x-1.5">
                  <span>🇬🇧 英文释义 · English Definition</span>
                </span>
                <button
                  type="button"
                  onClick={() => speakEnglish(card.englishDefinition!)}
                  className="text-stone-400 hover:text-amber-700 transition-colors p-0.5 cursor-pointer"
                  title="朗读英文释义"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-sm sm:text-base font-serif italic text-stone-700 dark:text-stone-300 leading-relaxed">
                "{card.englishDefinition}"
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="px-6 border-b border-[#EFE8DC] dark:border-stone-800 flex items-center space-x-6 text-sm">
        <button
          onClick={() => setActiveTab('details')}
          className={`pb-3 font-semibold relative transition-colors cursor-pointer ${
            activeTab === 'details'
              ? 'text-amber-800 dark:text-amber-400'
              : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
          }`}
        >
          语境例句与拆解
          {activeTab === 'details' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-600 rounded-full" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('sentences')}
          className={`pb-3 font-semibold relative transition-colors flex items-center space-x-1.5 cursor-pointer ${
            activeTab === 'sentences'
              ? 'text-amber-800 dark:text-amber-400'
              : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
          }`}
        >
          <span>我的造句集</span>
          <span className="px-1.5 py-0.2 rounded-full text-xs bg-[#F3ECE1] dark:bg-stone-800 font-normal">
            {card.userSentences?.length || 0}
          </span>
          {activeTab === 'sentences' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-600 rounded-full" />
          )}
        </button>
      </div>

      {/* Tab 1: Details */}
      {activeTab === 'details' && (
        <div className="p-6 sm:p-8 space-y-6">
          {/* Nuance & Cultural Context */}
          {card.nuance && (
            <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF6F0] dark:bg-stone-800/40 border border-[#EAE2D6] dark:border-stone-800 space-y-2">
              <div className="flex items-center space-x-2 text-xs font-bold text-amber-800 dark:text-amber-400 uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>为什么老外这么说？(Nuance & 深度语境)</span>
              </div>
              <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-line">
                {card.nuance}
              </p>
            </div>
          )}

          {/* Collocations */}
          {card.collocations && card.collocations.length > 0 && (
            <div>
              <div className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase tracking-wider mb-2.5 flex items-center space-x-1.5">
                <Layers className="w-3.5 h-3.5 text-amber-600" />
                <span>高频地道搭配 (Collocations)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {card.collocations.map((rawItem: any, i: number) => {
                  const phrase = typeof rawItem === 'string'
                    ? rawItem.replace(/[\(（].*?[\)）]/, '').trim()
                    : (rawItem.phrase || rawItem.collocation || rawItem.en || '');
                  const translation = typeof rawItem === 'string'
                    ? (rawItem.match(/[\(（](.*?)[\)）]/)?.[1] || '')
                    : (rawItem.translation || rawItem.meaning || rawItem.zh || rawItem.chinese || '');

                  return (
                    <div
                      key={i}
                      onClick={() => speakEnglish(phrase)}
                      className="p-3 rounded-xl bg-[#FAF6F0] dark:bg-stone-800/50 border border-[#EAE2D6] dark:border-stone-800 hover:border-amber-400 dark:hover:border-amber-700 cursor-pointer transition-all group flex items-start justify-between"
                    >
                      <div>
                        <div className="font-semibold text-xs sm:text-sm text-stone-900 dark:text-stone-100 group-hover:text-amber-800 dark:group-hover:text-amber-300 transition-colors">
                          {phrase}
                        </div>
                        {translation && (
                          <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                            {translation}
                          </div>
                        )}
                      </div>
                      <Volume2 className="w-3.5 h-3.5 text-stone-400 group-hover:text-amber-600 shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Core Typical Application Scenarios & Examples */}
          {card.examples && card.examples.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider flex items-center space-x-1.5">
                  <Quote className="w-3.5 h-3.5 text-amber-600" />
                  <span>核心典型应用场景与例句 (Core Scenarios)</span>
                </div>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F6EBDA] dark:bg-amber-950/40 text-[#8A4B0F] dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60 font-mono">
                  精选 {Math.min(card.examples.length, 2)} 个高频典型语境
                </span>
              </div>
              <div className="space-y-3">
                {card.examples.slice(0, 2).map((rawEg: any, i: number) => {
                  const enText = typeof rawEg === 'string'
                    ? rawEg
                    : (rawEg.en || rawEg.sentence || rawEg.english || rawEg.example || '');
                  const zhText = typeof rawEg === 'string'
                    ? ''
                    : (rawEg.zh || rawEg.chinese || rawEg.translation || rawEg.meaning || '');
                  const sceneTag = typeof rawEg === 'string'
                    ? '真实场景'
                    : (rawEg.scene || rawEg.category || rawEg.tag || '真实场景');
                  const scenarioDesc = typeof rawEg === 'object'
                    ? (rawEg.scenarioDescription || rawEg.context || rawEg.description || '')
                    : '';

                  if (!enText) return null;

                  return (
                    <InteractiveExampleSentence
                      key={i}
                      sentence={enText}
                      translation={zhText}
                      expression={card.expression}
                      sceneTag={sceneTag}
                      scenarioDescription={scenarioDesc}
                      onOpenAnalysis={handleOpenAnalysis}
                      onCopy={() => handleCopyExample(enText, i)}
                      isCopied={copiedExampleIdx === i}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Memory Hook */}
          {card.memoryHook && (
            <div className="p-4 rounded-2xl bg-[#F6EBDA]/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/30 flex items-start space-x-3">
              <Lightbulb className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-amber-900 dark:text-amber-300 uppercase tracking-wider mb-1">
                  助记小妙招 / 词源故事 (Memory Hook)
                </div>
                <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                  {card.memoryHook}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: User Sentences */}
      {activeTab === 'sentences' && (
        <div className="p-6 sm:p-8 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              你在复习中产出的历史造句记录
            </h3>
            <span className="text-xs text-stone-400 tabular-nums">
              共 {card.userSentences?.length || 0} 条记录
            </span>
          </div>

          {!card.userSentences || card.userSentences.length === 0 ? (
            <div className="py-12 text-center border-2 border-dashed border-[#EAE2D6] dark:border-stone-800 rounded-2xl p-6 space-y-3">
              <History className="w-8 h-8 text-stone-300 dark:text-stone-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm text-stone-600 dark:text-stone-300 font-semibold">
                  还没有该表达的复习造句记录
                </p>
                <p className="text-xs text-stone-400 max-w-md mx-auto leading-relaxed">
                  在「智能复习」中使用该表达造句并提交 AI 检验后，你的原句与母语润色会自动同步到这里。
                </p>
              </div>
              {onNavigateToReview && (
                <button
                  type="button"
                  onClick={onNavigateToReview}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>前往智能复习练习</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {card.userSentences.length > 1 && (
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setSentenceIdx((prev) => Math.max(0, prev - 1))}
                    disabled={sentenceIdx === 0}
                    className="px-2.5 py-1 rounded bg-white dark:bg-stone-700 text-stone-700 dark:text-stone-300 font-semibold disabled:opacity-40 disabled:cursor-not-allowed flex items-center space-x-1 shadow-xs"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>上一句</span>
                  </button>

                  <span className="font-mono font-bold text-stone-600 dark:text-stone-300">
                    造句 {sentenceIdx + 1} / {card.userSentences.length}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      setSentenceIdx((prev) =>
                        Math.min(card.userSentences.length - 1, prev + 1)
                      )
                    }
                    disabled={sentenceIdx >= card.userSentences.length - 1}
                    className="px-2.5 py-1 rounded bg-white dark:bg-stone-700 text-stone-700 dark:text-stone-300 font-semibold disabled:opacity-40 disabled:cursor-not-allowed flex items-center space-x-1 shadow-xs"
                  >
                    <span>下一句</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {card.userSentences.map((sent, idx) => (
                <div
                  key={sent.id}
                  className={`p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/40 border transition-all space-y-3 ${
                    card.userSentences.length > 1 && idx === sentenceIdx
                      ? 'border-amber-400 dark:border-amber-600 ring-2 ring-amber-400/20 shadow-md'
                      : 'border-stone-200 dark:border-stone-800'
                  }`}
                >
                  {/* Custom scenario tag if present */}
                  {sent.promptScenario &&
                    sent.promptScenario !== '自主实战造句' &&
                    sent.promptScenario !== '自由造句实战' && (
                      <div className="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/50 dark:border-amber-900/30 text-xs text-amber-900 dark:text-amber-200">
                        <span className="font-bold">造句背景：</span>
                        {sent.promptScenario}
                      </div>
                    )}

                  <div className="flex items-center justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-amber-600 text-white font-mono tabular-nums">
                        {sent.score}分
                      </span>
                      {sent.isSentenceComplete === false && (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                          <AlertCircle className="w-3 h-3" />
                          <span>语义未完整</span>
                        </span>
                      )}
                      {sent.isSentenceComplete === true && (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>语义完整</span>
                        </span>
                      )}
                      <span className="text-xs text-stone-400 tabular-nums">
                        {sent.createdAt}
                      </span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <button
                        type="button"
                        onClick={() => handleOpenAnalysis(sent.sentence, '', card.expression)}
                        className="p-1 px-2 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-stone-700 dark:hover:bg-stone-600 text-stone-600 dark:text-stone-300 text-xs flex items-center space-x-1 cursor-pointer"
                        title="长按或点击查看词义解析与发音"
                      >
                        <BookOpen className="w-3 h-3 text-amber-500" />
                        <span className="text-[11px]">解析</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => speakEnglish(sent.sentence)}
                        className="p-1 rounded text-stone-400 hover:text-amber-600"
                        title="朗读"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-sm font-serif font-medium text-stone-900 dark:text-stone-100">
                    "{sent.sentence}"
                  </p>

                  {sent.missingParts && sent.missingParts.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-200 space-y-1">
                      <div className="font-semibold text-rose-800 dark:text-rose-300">
                        对照情境遗漏提醒：
                      </div>
                      <ul className="list-disc list-inside space-y-0.5">
                        {sent.missingParts.map((part, pIdx) => (
                          <li key={pIdx}>{part}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="text-xs text-stone-600 dark:text-stone-300 bg-white dark:bg-stone-900/60 p-3 rounded-xl border border-stone-200/50 dark:border-stone-800">
                    <div className="font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      导师解析：
                    </div>
                    <p className="leading-relaxed">{sent.feedback}</p>
                  </div>

                  {sent.nativeAlternative && (
                    <div className="text-xs text-[#8A4B0F] dark:text-amber-300 bg-[#F6EBDA]/65 dark:bg-amber-950/40 p-3 rounded-xl border border-amber-200/70 dark:border-amber-900/40 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-[#8A4B0F] dark:text-amber-300">
                          母语者润色版本：
                        </div>
                        <div className="flex items-center space-x-1">
                          <button
                            type="button"
                            onClick={() => handleOpenAnalysis(sent.nativeAlternative!, '', card.expression)}
                            className="p-1 px-1.5 rounded bg-[#FFFEFA] dark:bg-amber-900/60 hover:bg-white text-amber-800 dark:text-amber-300 text-[11px] flex items-center space-x-1 cursor-pointer"
                            title="逐词解析与发音"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>解析</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => speakEnglish(sent.nativeAlternative!)}
                            className="p-1 rounded text-amber-700 dark:text-amber-400 hover:text-amber-900"
                            title="朗读母语版本"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="font-serif italic font-medium">
                        "{sent.nativeAlternative}"
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Footer Navigation */}
      {(onNext || onPrev) && (
        <div className="px-6 py-4 bg-[#FAF6F0] dark:bg-stone-800/40 border-t border-[#EFE8DC] dark:border-stone-800 flex items-center justify-between">
          <button
            onClick={onPrev}
            disabled={!onPrev}
            className="text-xs text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 disabled:opacity-30 disabled:cursor-not-allowed font-medium cursor-pointer"
          >
            ← 上一个表达
          </button>
          <div className="flex items-center space-x-1.5 text-xs text-stone-400">
            <Clock className="w-3.5 h-3.5" />
            <span className="font-mono">复习周期：{card.intervalDays}天后</span>
          </div>
          <button
            onClick={onNext}
            disabled={!onNext}
            className="text-xs text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 disabled:opacity-30 disabled:cursor-not-allowed font-medium cursor-pointer"
          >
            下一个表达 →
          </button>
        </div>
      )}

      {/* Sentence Deep Breakdown Modal (Triggered on long-press or click) */}
      <SentenceAnalysisModal
        isOpen={Boolean(analysisTarget)}
        onClose={() => setAnalysisTarget(null)}
        sentence={analysisTarget?.sentence || ''}
        translation={analysisTarget?.translation}
        expression={analysisTarget?.expression || card.expression}
      />
    </div>
  );
};
