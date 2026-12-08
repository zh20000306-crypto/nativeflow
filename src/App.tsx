import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Cloud, CheckCircle2, X } from 'lucide-react';
import { ExpressionCard, UserSentenceRecord } from './types/card';
import { QuotaStatus, UserAccount } from './types/user';
import { INITIAL_CARDS } from './data/initialCards';
import { Navbar } from './components/Navbar';
import { ReviewSession } from './components/ReviewSession';
import { CardsLibrary } from './components/CardsLibrary';
import { AddExpressionView } from './components/AddExpressionView';
import { CardDetailModal } from './components/CardDetailModal';
import { AuthModal } from './components/AuthModal';
import { AdminAnalyticsDashboard } from './components/AdminAnalyticsDashboard';
import { applyDailyCheckIn, formatDate, getEffectiveStreak } from './utils/srs';
import {
  onGuestTrialExceeded,
  onQuotaUpdated,
  setApiAuthToken,
} from './utils/api';
import {
  deleteCloudCard,
  fetchCloudCards,
  fetchSessionAndQuota,
  loadGuestDraft,
  logoutSession,
  recordServerCheckIn,
  saveCloudCard,
  saveCloudSentence,
  saveGuestDraft,
  syncLocalCardsToCloud,
  updateCloudCard,
} from './utils/auth';

export default function App() {
  const [initialDraft] = useState(() => loadGuestDraft());

  // User session token strictly held in React memory (HttpOnly cookie maintains session across refreshes)
  const [userToken, setUserToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [quota, setQuota] = useState<QuotaStatus | null>(null);

  const [cards, setCards] = useState<ExpressionCard[]>(() => initialDraft.cards);
  const [streak, setStreak] = useState<number>(() => initialDraft.streak);
  const [lastActiveDate, setLastActiveDate] = useState<string | null>(
    () => initialDraft.lastActiveDate
  );
  const lastServerCheckInDateRef = useRef<string | null>(null);
  const displayStreak = getEffectiveStreak(streak, lastActiveDate);

  const [currentTab, setCurrentTab] = useState<'review' | 'library' | 'add'>('review');
  const [priorityReviewCardId, setPriorityReviewCardId] = useState<string | null>(null);
  const [activeDetailState, setActiveDetailState] = useState<{
    cardId: string;
    initialTab: 'details' | 'sentences';
  } | null>(null);

  const activeDetailCard = activeDetailState
    ? cards.find((c) => c.id === activeDetailState.cardId) || null
    : null;

  // Auth modal state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [syncToast, setSyncToast] = useState<string | null>(null);

  // Hidden admin-only console state (session token strictly held in React memory)
  const checkAdminUrlTrigger = () => {
    if (typeof window === 'undefined') return false;
    const hash = window.location.hash.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    return hash === '#admin' || params.get('admin') === '1';
  };

  const [isAdminViewOpen, setIsAdminViewOpen] = useState<boolean>(() => checkAdminUrlTrigger());
  const [adminToken, setAdminToken] = useState<string | null>(null);

  useEffect(() => {
    setApiAuthToken(userToken);
  }, [userToken]);

  // Restore HttpOnly cookie session + cloud library and fetch initial quota on mount
  const refreshSession = useCallback(async () => {
    try {
      const res = await fetchSessionAndQuota();
      setQuota(res.quota);
      if (res.user) {
        setCurrentUser(res.user);
        setStreak(res.user.streak || 0);
        setLastActiveDate(res.user.lastActiveDate || null);
        lastServerCheckInDateRef.current = res.user.lastActiveDate || null;
        try {
          const cloudCards = await fetchCloudCards();
          setCards(cloudCards.length > 0 ? cloudCards : INITIAL_CARDS);
        } catch (err) {
          console.warn('Cloud cards restore warning:', err);
        }
      }
    } catch {
      // ignore initial offline errors
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Subscribe to live quota updates and 2-trial guest gate triggers
  useEffect(() => {
    const offQuota = onQuotaUpdated((nextQuota) => {
      setQuota(nextQuota);
    });
    const offGuest = onGuestTrialExceeded((message, nextQuota) => {
      if (nextQuota) setQuota(nextQuota);
      setAuthNotice(message);
      setAuthModalMode('register');
      setIsAuthModalOpen(true);
    });
    return () => {
      offQuota();
      offGuest();
    };
  }, []);

  // Auto-dismiss brief sync toast
  useEffect(() => {
    if (!syncToast) return;
    const timer = setTimeout(() => setSyncToast(null), 4500);
    return () => clearTimeout(timer);
  }, [syncToast]);

  useEffect(() => {
    const handleHashChange = () => {
      if (checkAdminUrlTrigger()) {
        setIsAdminViewOpen(true);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleOpenAdmin = () => {
    setIsAdminViewOpen(true);
  };

  const handleExitAdmin = () => {
    setIsAdminViewOpen(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.hash.toLowerCase() === '#admin') {
        url.hash = '';
        changed = true;
      }
      if (url.searchParams.has('admin')) {
        url.searchParams.delete('admin');
        changed = true;
      }
      if (changed) {
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      }
    }
  };

  // Handle successful login or invite-code registration -> auto merge & sync local cards
  const handleAuthSuccess = async (payload: {
    token: string;
    user: UserAccount;
    quota: QuotaStatus;
  }) => {
    setApiAuthToken(payload.token);
    setUserToken(payload.token);
    setCurrentUser(payload.user);
    setQuota(payload.quota);
    setAuthNotice(null);

    try {
      const syncRes = await syncLocalCardsToCloud(
        cards,
        streak,
        lastActiveDate,
        payload.token
      );
      const mergedCards =
        syncRes.cards && syncRes.cards.length > 0 ? syncRes.cards : INITIAL_CARDS;
      const syncedUser = syncRes.user || payload.user;
      setCards(mergedCards);
      setCurrentUser(syncedUser);
      setStreak(syncedUser.streak || 0);
      setLastActiveDate(syncedUser.lastActiveDate || null);
      lastServerCheckInDateRef.current = syncedUser.lastActiveDate || null;

      if (syncRes.syncedCardsCount > 0 || syncRes.syncedSentencesCount > 0) {
        setSyncToast(
          `已自动同步云端词库（合并 ${syncRes.syncedCardsCount} 张词卡、${syncRes.syncedSentencesCount} 条造句记录）`
        );
      } else {
        setSyncToast(`欢迎回来，${syncedUser.name}！云端词库已就绪`);
      }
    } catch {
      setStreak(payload.user.streak || 0);
      setLastActiveDate(payload.user.lastActiveDate || null);
      lastServerCheckInDateRef.current = payload.user.lastActiveDate || null;
      setSyncToast(`已登录 ${payload.user.name}，后续操作将自动同步至云端`);
    }
  };

  const handleLogout = async () => {
    await logoutSession();
    setUserToken(null);
    setCurrentUser(null);
    lastServerCheckInDateRef.current = null;
    const guestDraft = loadGuestDraft();
    setCards(guestDraft.cards);
    setStreak(guestDraft.streak);
    setLastActiveDate(guestDraft.lastActiveDate);
    setSyncToast('已退出账号，当前切换为游客体验模式');
    try {
      const res = await fetchSessionAndQuota();
      setQuota(res.quota);
    } catch {
      // ignore
    }
  };

  // Persist local draft ONLY while in guest mode (never store auth secrets)
  useEffect(() => {
    if (!currentUser) {
      saveGuestDraft(cards, streak, lastActiveDate);
    }
  }, [cards, streak, lastActiveDate, currentUser]);

  // True calendar-day streak check-in: at most once per day on genuine study completion
  const triggerDailyCheckIn = useCallback(() => {
    const todayStr = formatDate();
    const next = applyDailyCheckIn(streak, lastActiveDate, todayStr);

    if (next.streak !== streak || next.lastActiveDate !== lastActiveDate) {
      setStreak(next.streak);
      setLastActiveDate(next.lastActiveDate);
    }

    if (currentUser && lastServerCheckInDateRef.current !== todayStr) {
      lastServerCheckInDateRef.current = todayStr;
      recordServerCheckIn(todayStr)
        .then((res) => {
          setCurrentUser(res.user);
          setStreak(res.streak);
          setLastActiveDate(res.lastActiveDate);
          lastServerCheckInDateRef.current = res.lastActiveDate;
        })
        .catch((err) => {
          lastServerCheckInDateRef.current = lastActiveDate;
          console.warn('Daily check-in sync warning:', err);
        });
    }
  }, [streak, lastActiveDate, currentUser]);

  const handleAddCard = (newCard: ExpressionCard) => {
    setCards((prev) => [newCard, ...prev]);
    if (currentUser) {
      saveCloudCard(newCard).catch((err) =>
        console.warn('Cloud card save warning:', err)
      );
    }
  };

  const handleUpdateCard = (updatedCard: ExpressionCard) => {
    setCards((prev) =>
      prev.map((c) => (c.id === updatedCard.id ? updatedCard : c))
    );
    if (currentUser) {
      updateCloudCard(updatedCard).catch((err) =>
        console.warn('Cloud card update warning:', err)
      );
    }
    if (updatedCard.lastReviewedAt === formatDate()) {
      triggerDailyCheckIn();
    }
  };

  const handleToggleStar = (cardId: string) => {
    let nextCardForSync: ExpressionCard | null = null;
    setCards((prev) =>
      prev.map((c) => {
        if (c.id !== cardId) return c;
        nextCardForSync = { ...c, starred: !c.starred };
        return nextCardForSync;
      })
    );
    if (currentUser && nextCardForSync) {
      updateCloudCard(nextCardForSync).catch((err) =>
        console.warn('Cloud star sync warning:', err)
      );
    }
  };

  const handleDeleteCard = (cardId: string) => {
    setCards((prev) => prev.filter((c) => c.id !== cardId));
    if (activeDetailState && activeDetailState.cardId === cardId) {
      setActiveDetailState(null);
    }
    if (currentUser) {
      deleteCloudCard(cardId).catch((err) =>
        console.warn('Cloud delete warning:', err)
      );
    }
  };

  const handleSaveSentence = (cardId: string, record: UserSentenceRecord) => {
    setCards((prev) =>
      prev.map((c) => {
        if (c.id !== cardId) return c;
        const existingList = c.userSentences || [];
        const existingIdx = existingList.findIndex((item) => item.id === record.id);
        if (existingIdx >= 0) {
          const nextList = [...existingList];
          nextList[existingIdx] = record;
          return { ...c, userSentences: nextList };
        }
        return {
          ...c,
          userSentences: [record, ...existingList],
        };
      })
    );

    if (currentUser) {
      saveCloudSentence(cardId, record).catch((err) =>
        console.warn('Cloud sentence sync warning:', err)
      );
    }

    triggerDailyCheckIn();
  };

  const handleImportCards = (importedCards: ExpressionCard[]) => {
    setCards(importedCards);
    if (currentUser) {
      syncLocalCardsToCloud(importedCards, streak, lastActiveDate).catch((err) =>
        console.warn('Cloud import sync warning:', err)
      );
    }
  };

  const handlePracticeCardNow = (cardId: string) => {
    setActiveDetailState(null);
    setPriorityReviewCardId(cardId);
    setCurrentTab('review');
  };

  if (isAdminViewOpen) {
    return (
      <AdminAnalyticsDashboard
        token={adminToken}
        onTokenChange={setAdminToken}
        onExit={handleExitAdmin}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex flex-col font-sans transition-colors selection:bg-amber-500/20 selection:text-amber-900 dark:selection:text-amber-200">
      {/* Top Navbar */}
      <Navbar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        cards={cards}
        streak={displayStreak}
        user={currentUser}
        quota={quota}
        onOpenAuth={(mode) => {
          setAuthNotice(null);
          setAuthModalMode(mode || 'login');
          setIsAuthModalOpen(true);
        }}
        onUserUpdated={(updated) => setCurrentUser(updated)}
        onLogout={handleLogout}
        onOpenAdmin={handleOpenAdmin}
      />

      {/* Brief Sync Toast */}
      {syncToast && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-3">
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{syncToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncToast(null)}
              className="p-0.5 text-emerald-600 hover:text-emerald-900 dark:text-emerald-400 cursor-pointer"
              aria-label="关闭提示"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {currentTab === 'review' && (
          <ReviewSession
            cards={cards}
            onUpdateCard={handleUpdateCard}
            onSaveSentence={handleSaveSentence}
            onToggleStar={handleToggleStar}
            onNavigateToAdd={() => setCurrentTab('add')}
            streak={displayStreak}
            quota={quota}
            onOpenAuth={(mode) => {
              setAuthNotice(null);
              setAuthModalMode(mode || 'register');
              setIsAuthModalOpen(true);
            }}
            priorityCardId={priorityReviewCardId}
            onPriorityCardConsumed={() => setPriorityReviewCardId(null)}
          />
        )}

        {currentTab === 'library' && (
          <CardsLibrary
            cards={cards}
            onSelectCard={(c) =>
              setActiveDetailState({ cardId: c.id, initialTab: 'details' })
            }
            onOpenCardHistory={(c) =>
              setActiveDetailState({ cardId: c.id, initialTab: 'sentences' })
            }
            onToggleStar={handleToggleStar}
            onDeleteCard={handleDeleteCard}
            onImportCards={handleImportCards}
            onNavigateToAdd={() => setCurrentTab('add')}
          />
        )}

        {currentTab === 'add' && (
          <AddExpressionView
            existingCards={cards}
            quota={quota}
            onAddCard={handleAddCard}
            onToggleStar={handleToggleStar}
            onOpenExistingCard={(card) =>
              setActiveDetailState({ cardId: card.id, initialTab: 'details' })
            }
            onPracticeCard={handlePracticeCardNow}
            onOpenAuth={(mode) => {
              setAuthNotice(null);
              setAuthModalMode(mode || 'register');
              setIsAuthModalOpen(true);
            }}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#EAE2D6] dark:border-stone-800/80 py-6 px-4 bg-[#FFFEFA]/80 dark:bg-stone-900/70 text-center text-xs text-stone-500 dark:text-stone-400">
        <div className="max-w-6xl mx-auto flex items-center justify-center">
          <div className="flex items-center space-x-2">
            <span className="font-serif font-bold text-stone-800 dark:text-stone-200">
              NativeFlow
            </span>
            <span>· 把表达用出去 · 地道生活语境与艾宾浩斯智能复习</span>
            {currentUser && (
              <span className="hidden sm:inline-flex items-center space-x-1 text-emerald-700 dark:text-emerald-400">
                <Cloud className="w-3 h-3" />
                <span>云端同步</span>
              </span>
            )}
          </div>
        </div>
      </footer>

      {/* Card Detail Modal */}
      {activeDetailCard && activeDetailState && (
        <CardDetailModal
          card={activeDetailCard}
          initialTab={activeDetailState.initialTab}
          onClose={() => setActiveDetailState(null)}
          onToggleStar={handleToggleStar}
          onNavigateToReview={() => handlePracticeCardNow(activeDetailCard.id)}
        />
      )}

      {/* User Login & Closed-Beta Invite Registration Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthNotice(null);
        }}
        onAuthSuccess={handleAuthSuccess}
        initialMode={authModalMode}
        noticeMessage={authNotice}
      />
    </div>
  );
}
