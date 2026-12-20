// ระบบ Streak รายวันตามเวลาประเทศไทย (Asia/Bangkok) + โบนัสเหรียญเมื่อถึงเป้าหมายต่อเนื่อง
// Pure logic — ทดสอบด้วย Vitest ได้ 100%

import { getBangkokDateKey, MAX_CAFE_COINS } from './cafe-meta.js';

export const STREAK_MILESTONES = {
  3: 20,
  7: 50,
  14: 100,
};

function previousBangkokDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d - 1, 12, 0, 0));
  return getBangkokDateKey(utc);
}

export function normalizeStreak(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const current = Math.max(0, Math.floor(Number(src.current) || 0));
  const longest = Math.max(current, Math.floor(Number(src.longest) || 0));
  const lastActiveDate = typeof src.lastActiveDate === 'string' ? src.lastActiveDate : '';
  return { current, longest, lastActiveDate };
}

export function getDisplayStreak(raw = {}, now = new Date()) {
  const s = normalizeStreak(raw);
  if (!s.lastActiveDate || s.current === 0) return { ...s, activeToday: false, effectiveCurrent: 0 };
  const today = getBangkokDateKey(now);
  const yesterday = previousBangkokDateKey(today);
  if (s.lastActiveDate === today) {
    return { ...s, activeToday: true, effectiveCurrent: s.current };
  }
  if (s.lastActiveDate === yesterday) {
    return { ...s, activeToday: false, effectiveCurrent: s.current };
  }
  return { ...s, activeToday: false, effectiveCurrent: 0 };
}

export function getStreakMilestoneBonus(streakDays) {
  if (STREAK_MILESTONES[streakDays]) return STREAK_MILESTONES[streakDays];
  if (streakDays > 14 && streakDays % 7 === 0) return 50;
  return 0;
}

export function recordStreakActivity(prevStreak = {}, now = new Date()) {
  const s = normalizeStreak(prevStreak);
  const today = getBangkokDateKey(now);
  const yesterday = previousBangkokDateKey(today);

  if (s.lastActiveDate === today) {
    return { streak: s, changed: false, bonusCoins: 0 };
  }

  const nextCurrent = s.lastActiveDate === yesterday ? s.current + 1 : 1;
  const nextLongest = Math.max(s.longest, nextCurrent);
  const bonusCoins = getStreakMilestoneBonus(nextCurrent);

  return {
    streak: {
      current: nextCurrent,
      longest: nextLongest,
      lastActiveDate: today,
    },
    changed: true,
    bonusCoins,
  };
}

export function addCoinsCapped(currentCoins, delta) {
  const base = Math.max(0, Math.floor(Number(currentCoins) || 0));
  const add = Math.max(0, Math.floor(Number(delta) || 0));
  return Math.min(base + add, MAX_CAFE_COINS);
}
