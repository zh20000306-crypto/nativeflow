import React, { useState, useRef, useEffect } from 'react';
import {
  LogOut,
  BookOpen,
  PenTool,
  Flame,
  Sparkles,
  ChevronDown,
  Edit2,
  Check,
  Cloud,
  Zap,
  LogIn,
} from 'lucide-react';
import { QuotaStatus, UserAccount } from '../types/user';
import { ExpressionCard } from '../types/card';
import { updateServerProfile, AVATAR_OPTIONS } from '../utils/auth';
import { formatDate } from '../utils/srs';

interface UserProfileMenuProps {
  user: UserAccount | null;
  quota: QuotaStatus | null;
  cards: ExpressionCard[];
  streak: number;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onUserUpdated: (user: UserAccount) => void;
  onLogout: () => void;
}

export const UserProfileMenu: React.FC<UserProfileMenuProps> = ({
  user,
  quota,
  cards,
  streak,
  onOpenAuth,
  onUserUpdated,
  onLogout,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [editName, setEditName] = useState(user?.name || '');
  const [editAvatar, setEditAvatar] = useState(user?.avatar || '🦊');
  const [editGoal, setEditGoal] = useState(user?.dailyGoal || 5);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setIsEditing(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const totalSentences = cards.reduce(
    (sum, c) => sum + (c.userSentences ? c.userSentences.length : 0),
    0
  );

  const todayStr = formatDate();
  const todaySentencesCount = cards.reduce((sum, c) => {
    const todayList = (c.userSentences || []).filter(
      (s) => s.createdAt && s.createdAt.slice(0, 10) === todayStr
    );
    return sum + todayList.length;
  }, 0);
  const todayReviewedCount = cards.filter((c) => c.lastReviewedAt === todayStr).length;
  const todayStudyTotal = Math.max(todaySentencesCount, todayReviewedCount);

  const goal = user?.dailyGoal || 5;
  const progressPercent = Math.min(100, Math.round((todayStudyTotal / goal) * 100));

  const handleSaveProfile = async () => {
    if (!user) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const updated = await updateServerProfile({
        name: editName.trim() || user.name,
        avatar: editAvatar,
        dailyGoal: Number(editGoal) || 5,
      });
      onUserUpdated(updated);
      setIsEditing(false);
    } catch (err: any) {
      setSaveError(err?.message || '保存失败，请重试');
    } finally {
      setIsSaving(false);
    }
  };

  if (!user) {
    const guestRemaining = quota?.mode === 'guest' ? quota.remaining : 2;
    const guestLimit = quota?.mode === 'guest' ? quota.limit : 2;

    return (
      <div className="flex items-center space-x-2 shrink-0">
        <span
          title="游客免费完整 AI 体验剩余次数，注册登录可享每日 5 次额度"
          className="hidden md:inline-flex items-center space-x-1 text-[11px] font-mono tabular-nums text-stone-500 dark:text-stone-400 whitespace-nowrap shrink-0"
        >
          <Zap className="w-3 h-3 text-amber-600 dark:text-amber-400" />
          <span>体验 {guestRemaining}/{guestLimit}</span>
        </span>
        <button
          type="button"
          onClick={() => onOpenAuth('register')}
          className="px-3 sm:px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs flex items-center space-x-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">登录</span>
          <span className="hidden sm:inline">登录 / 内测注册</span>
        </button>
      </div>
    );
  }

  const aiRemaining = quota?.mode === 'user' ? quota.remaining : 5;
  const aiLimit = quota?.mode === 'user' ? quota.limit : 5;
  const aiUsed = quota?.mode === 'user' ? quota.used : 0;
  const aiRemainingPct = Math.min(100, Math.max(0, Math.round((aiRemaining / Math.max(1, aiLimit)) * 100)));

  return (
    <div className="relative" ref={menuRef}>
      {/* Trigger Button in Navbar */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center space-x-2 p-1.5 rounded-2xl hover:bg-[#F3ECE1] dark:hover:bg-stone-800 transition-colors border border-transparent hover:border-[#EAE2D6] dark:hover:border-stone-700 cursor-pointer group shrink-0"
      >
        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-700 to-orange-500 flex items-center justify-center text-base shadow-xs shrink-0">
          {user.avatar || '🦊'}
        </div>
        <div className="text-left hidden sm:block">
          <div className="text-xs font-bold text-stone-800 dark:text-stone-200 leading-tight max-w-[96px] truncate">
            {user.name}
          </div>
          <div className="text-[10px] text-stone-400 font-mono tabular-nums flex items-center space-x-1 whitespace-nowrap">
            <span>AI {aiRemaining}/{aiLimit}</span>
            <span>·</span>
            <span>{cards.length}词</span>
          </div>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-stone-400 group-hover:text-stone-600 transition-transform" />
      </button>

      {/* Profile Dropdown Card */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 bg-[#FFFEFA] dark:bg-stone-900 rounded-2xl shadow-2xl border border-[#EAE2D6] dark:border-stone-700 p-4 z-50 animate-in fade-in zoom-in-95 duration-150">
          {!isEditing ? (
            <>
              {/* User Header */}
              <div className="flex items-start justify-between pb-3 border-b border-[#EAE2D6] dark:border-stone-800">
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#F6EBDA] dark:bg-amber-950/60 flex items-center justify-center text-2xl shrink-0">
                    {user.avatar || '🦊'}
                  </div>
                  <div className="overflow-hidden">
                    <div className="font-bold text-stone-900 dark:text-stone-100 text-sm truncate">
                      {user.name}
                    </div>
                    <div className="text-xs text-stone-400 truncate">{user.email}</div>
                    <div className="flex items-center space-x-2 text-[10px] mt-0.5">
                      <span className="inline-flex items-center space-x-0.5 text-amber-700 dark:text-amber-400 font-medium">
                        <Flame className="w-3 h-3 fill-current" />
                        <span>打卡 {streak} 天</span>
                      </span>
                      <span className="text-stone-300 dark:text-stone-700">·</span>
                      <span className="inline-flex items-center space-x-0.5 text-emerald-700 dark:text-emerald-400 font-medium">
                        <Cloud className="w-3 h-3" />
                        <span>云端已同步</span>
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditName(user.name);
                    setEditAvatar(user.avatar);
                    setEditGoal(user.dailyGoal || 5);
                    setSaveError(null);
                    setIsEditing(true);
                  }}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-[#F3ECE1] dark:hover:bg-stone-800 transition-colors cursor-pointer"
                  title="编辑资料"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Daily AI Quota Meter */}
              <div className="my-3 p-3 rounded-xl bg-[#FAF6F0] dark:bg-stone-800/60 border border-[#EAE2D6] dark:border-stone-700 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-stone-200">
                  <span className="flex items-center space-x-1">
                    <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>今日实时 AI 额度</span>
                  </span>
                  <span className="font-mono tabular-nums text-amber-800 dark:text-amber-300">
                    剩余 {aiRemaining} / {aiLimit} 次
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-sm bg-[#EFE8DC] dark:bg-stone-700 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      aiRemaining === 0
                        ? 'bg-rose-500'
                        : aiRemaining <= 1
                        ? 'bg-amber-500'
                        : 'bg-emerald-600'
                    }`}
                    style={{ width: `${aiRemainingPct}%` }}
                  />
                </div>
                <div className="text-[10px] text-stone-400 flex items-center justify-between">
                  <span>已用 {aiUsed} 次 · 命中共享词典缓存不扣额度</span>
                </div>
              </div>

              {/* Today's Goal Progress */}
              <div className="my-3 p-3 rounded-xl bg-[#FAF6F0] dark:bg-amber-950/20 border border-[#EAE2D6] dark:border-amber-900/40 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-stone-300">
                  <span>今日学习目标</span>
                  <span className="font-mono tabular-nums text-[#8A4B0F] dark:text-amber-300">
                    {todayStudyTotal} / {goal} ({progressPercent}%)
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-sm bg-[#EFE8DC] dark:bg-stone-700 overflow-hidden">
                  <div
                    className="h-full bg-amber-600 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="text-[10px] text-stone-400 font-mono tabular-nums">
                  今日复习 {todayReviewedCount} 词 · 造句 {todaySentencesCount} 句
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 gap-2 my-3 text-center">
                <div className="p-2.5 rounded-xl bg-[#FAF6F0] dark:bg-stone-900/50 border border-[#EAE2D6] dark:border-stone-800">
                  <div className="text-base font-extrabold text-stone-900 dark:text-stone-100 font-mono tabular-nums">
                    {cards.length}
                  </div>
                  <div className="text-[11px] text-stone-400 flex items-center justify-center space-x-1 mt-0.5">
                    <BookOpen className="w-3 h-3 text-amber-600" />
                    <span>云端词库</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-[#FAF6F0] dark:bg-stone-900/50 border border-[#EAE2D6] dark:border-stone-800">
                  <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                    {totalSentences}
                  </div>
                  <div className="text-[11px] text-stone-400 flex items-center justify-center space-x-1 mt-0.5">
                    <PenTool className="w-3 h-3 text-emerald-500" />
                    <span>历史造句</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-[#EAE2D6] dark:border-stone-800 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenAuth('login');
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs text-stone-700 dark:text-stone-200 hover:bg-[#F3ECE1] dark:hover:bg-stone-800 flex items-center space-x-2 transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4 text-stone-400" />
                  <span>登录 / 切换其他账号</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onLogout();
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center space-x-2 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>退出当前账号</span>
                </button>
              </div>
            </>
          ) : (
            /* Editing Profile View */
            <div className="space-y-3">
              <div className="text-xs font-bold text-stone-900 dark:text-stone-100 pb-1 border-b border-[#EAE2D6] dark:border-stone-800">
                修改个人资料与每日目标
              </div>

              {saveError && (
                <div className="text-[11px] text-rose-600 dark:text-rose-400">
                  {saveError}
                </div>
              )}

              <div>
                <label className="block text-[11px] text-stone-500 mb-1">更换头像</label>
                <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
                  {AVATAR_OPTIONS.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => setEditAvatar(av)}
                      className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center shrink-0 cursor-pointer ${
                        editAvatar === av
                          ? 'bg-[#F6EBDA] dark:bg-amber-950 ring-2 ring-amber-600'
                          : 'bg-[#F3ECE1] dark:bg-stone-800'
                      }`}
                    >
                      {av}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-stone-500 mb-1">昵称</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#EAE2D6] dark:border-stone-700 bg-[#FAF6F0] dark:bg-stone-900 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-stone-500 mb-1">
                  每日造句目标 (句/天)
                </label>
                <div className="flex items-center space-x-2">
                  {[3, 5, 8, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setEditGoal(num)}
                      className={`flex-1 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                        editGoal === num
                          ? 'border-amber-600 bg-[#F6EBDA] dark:bg-amber-950/40 text-[#8A4B0F] dark:text-amber-300'
                          : 'border-[#EAE2D6] dark:border-stone-700 text-stone-600'
                      }`}
                    >
                      {num}句
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="flex-1 py-1.5 text-xs rounded-lg border border-[#EAE2D6] dark:border-stone-700 text-stone-600 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveProfile}
                  className="flex-1 py-1.5 text-xs rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSaving ? '保存中...' : '保存修改'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
