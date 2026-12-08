import { ExpressionCard } from './card';

export interface QuotaStatus {
  mode: 'guest' | 'user';
  used: number;
  limit: number;
  remaining: number;
  resetLabel: string;
}

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  avatar: string;
  dailyGoal: number;
  streak: number;
  lastActiveDate?: string | null;
  inviteCodeUsed?: string | null;
  createdAt: string;
  cards?: ExpressionCard[];
}

export interface AuthState {
  currentUser: UserAccount | null;
  isAuthenticated: boolean;
}
