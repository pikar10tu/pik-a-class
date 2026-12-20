// เป้าหมายการเรียนรู้รายวันตามเวลาประเทศไทย (Asia/Bangkok)
// ใช้ localStorage แบบผูก uid + วันที่ (fallback seed จาก cafeDaily และ submissions วันนี้)

export const DEFAULT_DAILY_GOAL = 20;
export const DAILY_GOAL_OPTIONS = [10, 20, 30];

function getSafeStorage() {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) return null;
    const storage = globalThis.localStorage;
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      return null;
    }
    return storage;
  } catch {
    return null;
  }
}

function isValidUid(uid) {
  return typeof uid === 'string' && uid.trim().length > 0;
}

function toValidDate(value) {
  if (value == null) return new Date();
  if (typeof value === 'object' && typeof value.toDate === 'function') {
    const converted = value.toDate();
    if (converted instanceof Date && !Number.isNaN(converted.getTime())) return converted;
  }
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getBangkokDateKey(now = new Date()) {
  const d = toValidDate(now) ?? new Date();
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function goalKey(uid) {
  return `pik_daily_goal_${uid.trim()}`;
}

function progressKey(uid, dateKey) {
  return `pik_daily_progress_${uid.trim()}_${dateKey}`;
}

export function getDailyGoalTarget(uid) {
  if (!isValidUid(uid)) return DEFAULT_DAILY_GOAL;
  const storage = getSafeStorage();
  if (!storage) return DEFAULT_DAILY_GOAL;
  try {
    const raw = storage.getItem(goalKey(uid));
    if (raw == null) return DEFAULT_DAILY_GOAL;
    const parsed = Number(raw);
    return DAILY_GOAL_OPTIONS.includes(parsed) ? parsed : DEFAULT_DAILY_GOAL;
  } catch {
    return DEFAULT_DAILY_GOAL;
  }
}

export function setDailyGoalTarget(uid, target) {
  const currentTarget = getDailyGoalTarget(uid);
  if (!isValidUid(uid)) return DEFAULT_DAILY_GOAL;
  const parsed = Number(target);
  if (!Number.isFinite(parsed) || !DAILY_GOAL_OPTIONS.includes(parsed)) {
    return currentTarget;
  }
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(goalKey(uid), String(parsed));
    } catch {
      return currentTarget;
    }
  }
  return parsed;
}

function readStoredProgressCount(uid, dateKey) {
  if (!isValidUid(uid)) return 0;
  const storage = getSafeStorage();
  if (!storage) return 0;
  try {
    const raw = storage.getItem(progressKey(uid, dateKey));
    if (raw == null) return 0;
    const n = Math.floor(Number(raw));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function countTodaySubmissions(submissions, dateKey) {
  if (!Array.isArray(submissions) || submissions.length === 0) return 0;
  let count = 0;
  for (const sub of submissions) {
    if (!sub || typeof sub !== 'object' || sub.lastAnsweredAt == null || sub.lastAnsweredAt === '') continue;
    const d = toValidDate(sub.lastAnsweredAt);
    if (!d) continue;
    if (getBangkokDateKey(d) === dateKey) {
      count += 1;
    }
  }
  return count;
}

function countTodayCafeServed(cafeDaily, dateKey) {
  if (!cafeDaily || typeof cafeDaily !== 'object') return 0;
  if (cafeDaily.date !== dateKey) return 0;
  const n = Math.floor(Number(cafeDaily.served) || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function buildProgressResult(dateKey, target, current) {
  const safeCurrent = Math.max(0, Math.floor(Number(current) || 0));
  const safeTarget = DAILY_GOAL_OPTIONS.includes(target) ? target : DEFAULT_DAILY_GOAL;
  const remaining = Math.max(0, safeTarget - safeCurrent);
  const percent = Math.min(100, Math.round((safeCurrent / safeTarget) * 100));
  return {
    dateKey,
    target: safeTarget,
    current: safeCurrent,
    remaining,
    percent,
    completed: safeCurrent >= safeTarget,
  };
}

export function getDailyGoalProgress(uid, { cafeDaily = null, submissions = [], now = new Date() } = {}) {
  const dateKey = getBangkokDateKey(now);
  const target = getDailyGoalTarget(uid);
  if (!isValidUid(uid)) {
    return buildProgressResult(dateKey, target, 0);
  }
  const localCount = readStoredProgressCount(uid, dateKey);
  const seededCount = countTodayCafeServed(cafeDaily, dateKey) + countTodaySubmissions(submissions, dateKey);
  return buildProgressResult(dateKey, target, Math.max(localCount, seededCount));
}

export function recordDailyGoalActivity(uid, delta = 1, now = new Date()) {
  const dateKey = getBangkokDateKey(now);
  const target = getDailyGoalTarget(uid);
  if (!isValidUid(uid)) {
    return buildProgressResult(dateKey, target, 0);
  }
  const current = readStoredProgressCount(uid, dateKey);
  const add = Math.floor(Number(delta));
  if (!Number.isFinite(add) || add <= 0) {
    return buildProgressResult(dateKey, target, current);
  }
  const next = current + add;
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(progressKey(uid, dateKey), String(next));
    } catch {
      return buildProgressResult(dateKey, target, current);
    }
  }
  return buildProgressResult(dateKey, target, next);
}
