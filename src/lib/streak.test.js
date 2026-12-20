import { describe, it, expect } from 'vitest';
import {
  normalizeStreak,
  getDisplayStreak,
  recordStreakActivity,
  getStreakMilestoneBonus,
} from './streak.js';

describe('daily streak engine (Asia/Bangkok)', () => {
  it('starts a new streak of 1 on first activity', () => {
    const res = recordStreakActivity({}, new Date('2026-12-20T05:00:00Z'));
    expect(res.changed).toBe(true);
    expect(res.streak).toEqual({ current: 1, longest: 1, lastActiveDate: '2026-12-20' });
    expect(res.bonusCoins).toBe(0);
  });

  it('does not double-increment on the same Bangkok day', () => {
    const prev = { current: 2, longest: 4, lastActiveDate: '2026-12-20' };
    const res = recordStreakActivity(prev, new Date('2026-12-20T14:00:00Z'));
    expect(res.changed).toBe(false);
    expect(res.streak.current).toBe(2);
    expect(res.bonusCoins).toBe(0);
  });

  it('increments on consecutive day and awards milestone bonus at day 3 and day 7', () => {
    const day2 = { current: 2, longest: 2, lastActiveDate: '2026-12-19' };
    const res3 = recordStreakActivity(day2, new Date('2026-12-20T03:00:00Z'));
    expect(res3.changed).toBe(true);
    expect(res3.streak).toEqual({ current: 3, longest: 3, lastActiveDate: '2026-12-20' });
    expect(res3.bonusCoins).toBe(20);

    expect(getStreakMilestoneBonus(7)).toBe(50);
    expect(getStreakMilestoneBonus(14)).toBe(100);
    expect(getStreakMilestoneBonus(21)).toBe(50);
  });

  it('resets streak to 1 after a gap of 2+ days while keeping longest', () => {
    const old = { current: 5, longest: 8, lastActiveDate: '2026-12-17' };
    const res = recordStreakActivity(old, new Date('2026-12-20T05:00:00Z'));
    expect(res.changed).toBe(true);
    expect(res.streak).toEqual({ current: 1, longest: 8, lastActiveDate: '2026-12-20' });
  });

  it('computes display streak accurately for active today, yesterday, and expired', () => {
    const now = new Date('2026-12-20T05:00:00Z');
    expect(getDisplayStreak({ current: 4, longest: 4, lastActiveDate: '2026-12-20' }, now)).toMatchObject({
      activeToday: true,
      effectiveCurrent: 4,
    });
    expect(getDisplayStreak({ current: 4, longest: 4, lastActiveDate: '2026-12-19' }, now)).toMatchObject({
      activeToday: false,
      effectiveCurrent: 4,
    });
    expect(getDisplayStreak({ current: 4, longest: 4, lastActiveDate: '2026-12-17' }, now)).toMatchObject({
      activeToday: false,
      effectiveCurrent: 0,
    });
    expect(normalizeStreak(null)).toEqual({ current: 0, longest: 0, lastActiveDate: '' });
  });
});
