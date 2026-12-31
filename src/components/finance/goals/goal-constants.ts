import { GoalType } from '@/database/types';

export const GOAL_TYPE_OPTIONS: { type: GoalType; labelKey: string; icon: string }[] = [
  { type: 'saving', labelKey: 'goals.saving', icon: 'savings' },
  { type: 'debt_payoff', labelKey: 'goals.debtPayoff', icon: 'credit-card' },
  { type: 'investment', labelKey: 'goals.investment', icon: 'trending-up' },
  { type: 'custom', labelKey: 'goals.custom', icon: 'flag' },
];
