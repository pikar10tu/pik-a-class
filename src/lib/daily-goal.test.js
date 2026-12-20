// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  DEFAULT_DAILY_GOAL,
  DAILY_GOAL_OPTIONS,
  getBangkokDateKey,
  getDailyGoalTarget,
  setDailyGoalTarget,
  getDailyGoalProgress,
  recordDailyGoalActivity,
} from './daily-goal.js';

describe('daily-goal', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('exposes expected default goal and preset options', () => {
    expect(DEFAULT_DAILY_GOAL).toBe(20);
    expect(DAILY_GOAL_OPTIONS).toEqual([10, 20, 30]);
  });

  it('computes Bangkok date key across midnight UTC and UTC+7 boundaries', () => {
    // 2026-04-10T18:30:00Z is 2026-04-11 01:30 in Asia/Bangkok (+07:00)
    const utcDate = new Date('2026-04-10T18:30:00Z');
    expect(getBangkokDateKey(utcDate)).toBe('2026-04-11');

    // Exact Bangkok midnight boundary: 23:59:59 vs 00:00:01 UTC+7
    expect(getBangkokDateKey(new Date('2026-04-10T16:59:59Z'))).toBe('2026-04-10');
    expect(getBangkokDateKey(new Date('2026-04-10T17:00:01Z'))).toBe('2026-04-11');
  });

  it('returns default target and ignores invalid targets or missing uid', () => {
    expect(getDailyGoalTarget('')).toBe(DEFAULT_DAILY_GOAL);
    expect(getDailyGoalTarget('   ')).toBe(DEFAULT_DAILY_GOAL);
    expect(getDailyGoalTarget(null)).toBe(DEFAULT_DAILY_GOAL);
    expect(getDailyGoalTarget(undefined)).toBe(DEFAULT_DAILY_GOAL);
    expect(getDailyGoalTarget('u1')).toBe(DEFAULT_DAILY_GOAL);

    expect(setDailyGoalTarget('u1', 30)).toBe(30);
    expect(getDailyGoalTarget('u1')).toBe(30);

    // Invalid inputs keep existing valid target
    expect(setDailyGoalTarget('u1', -5)).toBe(30);
    expect(setDailyGoalTarget('u1', 'abc')).toBe(30);
    expect(setDailyGoalTarget('u1', 999)).toBe(30);
    expect(setDailyGoalTarget(undefined, 10)).toBe(DEFAULT_DAILY_GOAL);
    expect(getDailyGoalTarget('u1')).toBe(30);

    // Corrupted storage falls back to default
    localStorage.setItem('pik_daily_goal_u2', '{bad json');
    expect(getDailyGoalTarget('u2')).toBe(DEFAULT_DAILY_GOAL);
    localStorage.setItem('pik_daily_goal_u3', '');
    expect(getDailyGoalTarget('u3')).toBe(DEFAULT_DAILY_GOAL);
  });

  it('records daily goal activity scoped by uid and Bangkok date and rejects invalid deltas', () => {
    const now = new Date('2026-04-11T05:00:00Z');
    setDailyGoalTarget('u1', 10);

    const p1 = recordDailyGoalActivity('u1', 4, now);
    expect(p1).toEqual({
      dateKey: '2026-04-11',
      target: 10,
      current: 4,
      remaining: 6,
      percent: 40,
      completed: false,
    });

    const p2 = recordDailyGoalActivity('u1', 8, now);
    expect(p2.current).toBe(12);
    expect(p2.remaining).toBe(0);
    expect(p2.percent).toBe(100);
    expect(p2.completed).toBe(true);

    // Other user & other date remain isolated
    expect(getDailyGoalProgress('u2', { now }).current).toBe(0);
    expect(getDailyGoalProgress('u1', { now: new Date('2026-04-12T05:00:00Z') }).current).toBe(0);
    expect(getDailyGoalProgress(null, { now }).current).toBe(0);
    expect(getDailyGoalProgress(undefined, { now }).current).toBe(0);

    // Invalid / negative / NaN / zero / fractional deltas do not increment
    expect(recordDailyGoalActivity('u1', -3, now).current).toBe(12);
    expect(recordDailyGoalActivity('u1', Number.NaN, now).current).toBe(12);
    expect(recordDailyGoalActivity('u1', Number.POSITIVE_INFINITY, now).current).toBe(12);
    expect(recordDailyGoalActivity('u1', 0, now).current).toBe(12);
    expect(recordDailyGoalActivity('u1', 0.5, now).current).toBe(12);
    expect(recordDailyGoalActivity(null, 5, now).current).toBe(0);
    expect(recordDailyGoalActivity(undefined, 5, now).current).toBe(0);
  });

  it('recovers cleanly from corrupted localStorage progress values', () => {
    const now = new Date('2026-04-11T05:00:00Z');
    const dateKey = getBangkokDateKey(now);

    for (const bad of ['{bad json', 'NaN', '-15', 'Infinity', '']) {
      localStorage.setItem(`pik_daily_progress_u1_${dateKey}`, bad);
      expect(getDailyGoalProgress('u1', { now }).current).toBe(0);
    }
  });

  it('does not count submissions missing lastAnsweredAt as today activity', () => {
    const todayNow = new Date();
    const progress = getDailyGoalProgress('u1', {
      now: todayNow,
      submissions: [
        { exerciseId: 'old-missing-ts' },
        { exerciseId: 'old-null-ts', lastAnsweredAt: null },
      ],
    });
    expect(progress.current).toBe(0);
  });

  it('fallback-seeds progress from cafeDaily.served and today submissions', () => {
    const now = new Date('2026-04-11T05:00:00Z'); // 2026-04-11 in Bangkok
    const progress = getDailyGoalProgress('u1', {
      now,
      cafeDaily: { date: '2026-04-11', served: 7 },
      submissions: [
        { lastAnsweredAt: '2026-04-11T02:00:00Z' }, // today
        { lastAnsweredAt: { toDate: () => new Date('2026-04-10T18:00:00Z') } }, // 2026-04-11 01:00 BKK (today)
        { lastAnsweredAt: '2026-04-10T10:00:00Z' }, // 2026-04-10 17:00 BKK (yesterday)
        { lastAnsweredAt: 'invalid-date' },
      ],
    });

    expect(progress.current).toBe(9);
    expect(progress.target).toBe(20);
    expect(progress.percent).toBe(45);
    expect(progress.remaining).toBe(11);
    expect(progress.completed).toBe(false);
  });

  it('ignores cafeDaily from a previous date and prefers higher local activity', () => {
    const now = new Date('2026-04-11T05:00:00Z');
    recordDailyGoalActivity('u1', 15, now);

    const progress = getDailyGoalProgress('u1', {
      now,
      cafeDaily: { date: '2026-04-10', served: 50 },
      submissions: [{ lastAnsweredAt: '2026-04-11T01:00:00Z' }],
    });
    expect(progress.current).toBe(15);
  });

  it('handles localStorage errors gracefully without throwing', () => {
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    expect(getDailyGoalTarget('u1')).toBe(DEFAULT_DAILY_GOAL);
    expect(setDailyGoalTarget('u1', 30)).toBe(DEFAULT_DAILY_GOAL);
    expect(getDailyGoalProgress('u1').current).toBe(0);
    expect(recordDailyGoalActivity('u1', 5).current).toBe(0);

    getSpy.mockRestore();
    setSpy.mockRestore();
  });
});
