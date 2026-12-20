/**
 * Helper functions for Admin Macro Dashboard aggregations, filtering, risk spotlight, and CSV export
 */

const DAY_MS = 86_400_000;

/**
 * Calculate user tier distribution
 * @param {Array<Object>} students
 * @returns {{ total: number, full: number, free: number, fullPercent: number }}
 */
export function calculateTierStats(students = []) {
  const total = students.length;
  const full = students.filter((s) => s.tier === 'full').length;
  const free = total - full;
  const fullPercent = total > 0 ? Math.round((full / total) * 100) : 0;

  return {
    total,
    full,
    free,
    fullPercent,
  };
}

/**
 * Get top learners in Animal Cafe sorted by high score then max combo
 * @param {Array<Object>} students
 * @param {number} limit
 * @returns {Array<Object>}
 */
export function getTopCafeLearners(students = [], limit = 5) {
  return [...students]
    .filter((s) => (s.speedCafeStats?.highScore || 0) > 0)
    .sort((a, b) => {
      const scoreDiff = (b.speedCafeStats?.highScore || 0) - (a.speedCafeStats?.highScore || 0);
      if (scoreDiff !== 0) return scoreDiff;
      return (b.speedCafeStats?.maxCombo || 0) - (a.speedCafeStats?.maxCombo || 0);
    })
    .slice(0, limit);
}

/**
 * Get most recently registered students
 * @param {Array<Object>} students
 * @param {number} limit
 * @returns {Array<Object>}
 */
export function getRecentStudents(students = [], limit = 5) {
  return [...students].slice(0, limit);
}

function parseTimestampMs(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const ms = Date.parse(`${trimmed}T12:00:00+07:00`);
      return Number.isFinite(ms) ? ms : null;
    }
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

/**
 * Identify learners needing follow-up (inactive > 7 days, low accuracy, or zero clears)
 * Sorted by descending risk priority.
 * @param {Array<Object>} students
 * @param {number|Date} nowMs
 * @returns {Array<Object>}
 */
export function getAtRiskStudents(students = [], nowMs = Date.now()) {
  const now = nowMs instanceof Date
    ? nowMs.getTime()
    : (typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now());

  const results = [];

  for (const student of students) {
    if (!student || student.role === 'admin') continue;

    const activityCandidates = [
      parseTimestampMs(student.lastActiveAt),
      parseTimestampMs(student.lastPlayedAt),
      parseTimestampMs(student.streak?.lastActiveDate),
      (student.cafeDaily?.served > 0 || student.cafeDaily?.games > 0)
        ? parseTimestampMs(student.cafeDaily?.date)
        : null,
    ].filter((ms) => ms !== null);

    const fallbackCandidates = [
      parseTimestampMs(student.updatedAt),
      parseTimestampMs(student.createdAt),
    ].filter((ms) => ms !== null);

    const lastActivityMs = activityCandidates.length > 0
      ? Math.max(...activityCandidates)
      : (fallbackCandidates.length > 0 ? Math.max(...fallbackCandidates) : null);

    const createdMs = parseTimestampMs(student.createdAt);
    const inactiveDays = lastActivityMs !== null
      ? Math.max(0, Math.floor((now - lastActivityMs) / DAY_MS))
      : null;
    const accountAgeDays = createdMs !== null
      ? Math.max(0, Math.floor((now - createdMs) / DAY_MS))
      : null;

    const riskReasons = [];
    let riskScore = 0;

    if (inactiveDays !== null && inactiveDays > 7) {
      riskReasons.push(`ห่างหาย ${inactiveDays} วัน`);
      riskScore += inactiveDays >= 14 ? 45 : 30;
      if (student.tier === 'full') riskScore += 15;
    }

    const hasAccuracy = typeof student.accuracy === 'number' && Number.isFinite(student.accuracy);
    if (hasAccuracy && student.accuracy < 60 && (student.totalQuestionsAnswered ?? 1) > 0) {
      riskReasons.push(`ความแม่นยำต่ำ (${Math.round(student.accuracy)}%)`);
      riskScore += student.accuracy < 40 ? 40 : 25;
    }

    const hasExplicitZeroClears = typeof student.clearsCount === 'number'
      && student.clearsCount === 0
      && ((student.totalQuestionsAnswered ?? 0) > 0 || (accountAgeDays !== null && accountAgeDays >= 3));

    const hasNoEngagement = !student.streak?.lastActiveDate
      && (student.speedCafeStats?.highScore || 0) === 0
      && (student.clearsCount ?? 0) === 0
      && ((accountAgeDays !== null && accountAgeDays >= 3) || (inactiveDays !== null && inactiveDays >= 3));

    if (hasExplicitZeroClears || hasNoEngagement) {
      riskReasons.push('ยังไม่ผ่านด่าน');
      riskScore += 18;
      if (student.tier === 'full') riskScore += 10;
    }

    if (riskReasons.length > 0) {
      results.push({
        ...student,
        inactiveDays,
        riskScore,
        riskLevel: riskScore >= 45 ? 'high' : 'medium',
        riskReasons,
      });
    }
  }

  return results.sort((a, b) => {
    if (b.riskScore !== a.riskScore) return b.riskScore - a.riskScore;
    const daysDiff = (b.inactiveDays ?? 0) - (a.inactiveDays ?? 0);
    if (daysDiff !== 0) return daysDiff;
    return (b.tier === 'full' ? 1 : 0) - (a.tier === 'full' ? 1 : 0);
  });
}

/**
 * Filter students for the Admin Macro Dashboard by tier, grade, and text query
 * @param {Array<Object>} students
 * @param {{ tier?: string, grade?: string, query?: string }} filters
 * @returns {Array<Object>}
 */
export function filterStudentsForDashboard(
  students = [],
  { tier = 'all', grade = 'all', query = '' } = {},
) {
  const tierFilter = String(tier || 'all').trim().toLowerCase();
  const gradeFilter = String(grade || 'all').trim();
  const needle = String(query || '').trim().toLowerCase();

  return students.filter((student) => {
    if (!student) return false;

    if (tierFilter === 'full' && student.tier !== 'full') return false;
    if (tierFilter === 'free' && student.tier === 'full') return false;

    if (gradeFilter && gradeFilter !== 'all') {
      const studentGrade = String(student.grade || '').trim();
      if (studentGrade !== gradeFilter) return false;
    }

    if (needle) {
      const haystack = [
        student.callName,
        student.nickname,
        student.fullName,
        student.email,
        student.grade,
        student.school,
        student.uid,
        student.id,
        ...(Array.isArray(student.groupTags) ? student.groupTags : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(needle)) return false;
    }

    return true;
  });
}

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

function neutralizeCsvCell(value) {
  if (value == null) return '';
  let str = String(value);
  if (CSV_FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Build an RFC-4180 CSV export string with CSV formula-injection neutralization
 * @param {Array<Object>} students
 * @returns {string}
 */
export function buildStudentsCsv(students = []) {
  const headers = [
    'uid',
    'callName',
    'nickname',
    'fullName',
    'email',
    'grade',
    'school',
    'tier',
    'streak',
    'cafeHighScore',
    'createdAt',
  ];

  const rows = [headers.join(',')];

  for (const s of students) {
    if (!s) continue;
    const row = [
      s.uid || s.id || '',
      s.callName || '',
      s.nickname || '',
      s.fullName || '',
      s.email || '',
      s.grade || '',
      s.school || '',
      s.tier === 'full' ? 'full' : 'free',
      s.streak?.current ?? 0,
      s.speedCafeStats?.highScore ?? 0,
      s.createdAt || '',
    ].map(neutralizeCsvCell);
    rows.push(row.join(','));
  }

  return rows.join('\n');
}
