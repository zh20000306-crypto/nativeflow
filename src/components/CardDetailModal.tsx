import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import {
  CollectSentenceContext,
  CollectedVocabItem,
  DictionaryLookupResult,
  ExpressionCard,
} from '../types/card';
import { CardView } from './CardView';

interface CardDetailModalProps {
  card: ExpressionCard | null;
  onClose: () => void;
  onNavigateToReview?: () => void;
  onUpdateCard?: (updatedCard: ExpressionCard) => void;
  collectedVocab?: CollectedVocabItem[];
  onCollectExpression?: (
    expr: string,
    context?: CollectSentenceContext,
    lookupData?: DictionaryLookupResult | null
  ) => Promise<CollectedVocabItem | void> | CollectedVocabItem | void;
  onUncollectExpression?: (expr: string) => Promise<void> | void;
}

export const CardDetailModal: React.FC<CardDetailModalProps> = ({
  card,
  onClose,
  onNavigateToReview,
  onUpdateCard,
  collectedVocab = [],
  onCollectExpression,
  onUncollectExpression,
}) => {
  useEffect(() => {
    if (!card) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [card, onClose]);

  if (!card) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 overflow-y-auto bg-stone-950/75 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
    >
      <div className="max-w-3xl w-full my-auto relative">
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition-colors cursor-pointer"
            aria-label="关闭弹窗"
          >
            <X className="w-4 h-4" />
            <span>关闭</span>
          </button>
        </div>

        <CardView
          card={card}
          onNavigateToReview={onNavigateToReview}
          onUpdateCard={onUpdateCard}
          collectedVocab={collectedVocab}
          onCollectExpression={onCollectExpression}
          onUncollectExpression={onUncollectExpression}
        />
      </div>
    </div>
  );
};
