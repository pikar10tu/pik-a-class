import { describe, it, expect } from 'vitest';
import {
  calculateTierStats,
  getTopCafeLearners,
  getRecentStudents,
  getAtRiskStudents,
  filterStudentsForDashboard,
  buildStudentsCsv,
} from './macro-dashboard.js';

describe('calculateTierStats', () => {
  it('returns zeros for empty student list', () => {
    const res = calculateTierStats([]);
    expect(res).toEqual({
      total: 0,
      full: 0,
      free: 0,
      fullPercent: 0,
    });
  });

  it('calculates full vs free tiers and percentage correctly', () => {
    const students = [
      { id: '1', tier: 'full' },
      { id: '2', tier: 'free' },
      { id: '3', tier: 'full' },
      { id: '4', tier: 'free' },
    ];
    const res = calculateTierStats(students);
    expect(res.total).toBe(4);
    expect(res.full).toBe(2);
    expect(res.free).toBe(2);
    expect(res.fullPercent).toBe(50);
  });

  it('handles 100% full tier students', () => {
    const students = [{ id: '1', tier: 'full' }, { id: '2', tier: 'full' }];
    const res = calculateTierStats(students);
    expect(res.fullPercent).toBe(100);
  });
});

describe('getTopCafeLearners', () => {
  it('filters out students without cafe high scores', () => {
    const students = [
      { id: '1', nickname: 'Noob' },
      { id: '2', nickname: 'Zero', speedCafeStats: { highScore: 0 } },
    ];
    expect(getTopCafeLearners(students)).toEqual([]);
  });

  it('ranks players by high score descending and tie-breaks by maxCombo', () => {
    const students = [
      { id: '1', nickname: 'A', speedCafeStats: { highScore: 1500, maxCombo: 10 } },
      { id: '2', nickname: 'B', speedCafeStats: { highScore: 2200, maxCombo: 15 } },
      { id: '3', nickname: 'C', speedCafeStats: { highScore: 2200, maxCombo: 25 } },
      { id: '4', nickname: 'D', speedCafeStats: { highScore: 800, maxCombo: 5 } },
      { id: '5', nickname: 'E', speedCafeStats: { highScore: 1900, maxCombo: 12 } },
      { id: '6', nickname: 'F', speedCafeStats: { highScore: 500, maxCombo: 3 } },
    ];

    const top5 = getTopCafeLearners(students, 5);
    expect(top5).toHaveLength(5);
    expect(top5[0].nickname).toBe('C');
    expect(top5[1].nickname).toBe('B');
    expect(top5[2].nickname).toBe('E');
    expect(top5[3].nickname).toBe('A');
    expect(top5[4].nickname).toBe('D');
  });
});

describe('getRecentStudents', () => {
  it('returns up to limit students', () => {
    const students = [1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: `s${i}` }));
    expect(getRecentStudents(students, 5)).toHaveLength(5);
    expect(getRecentStudents(students, 5)[0].id).toBe('s1');
  });

  it('returns all students if fewer than limit', () => {
    const students = [{ id: 's1' }, { id: 's2' }];
    expect(getRecentStudents(students, 5)).toHaveLength(2);
  });
});

describe('getAtRiskStudents', () => {
  const now = Date.parse('2026-12-20T12:00:00+07:00');

  it('flags students inactive > 7 days, low accuracy, or zero clears and sorts by priority', () => {
    const students = [
      {
        id: 'active-good',
        nickname: 'Mint',
        tier: 'full',
        streak: { current: 5, lastActiveDate: '2026-12-19' },
        speedCafeStats: { highScore: 900 },
        accuracy: 88,
      },
      {
        id: 'free-inactive-10d',
        nickname: 'Beam',
        tier: 'free',
        streak: { current: 1, lastActiveDate: '2026-12-10' },
        speedCafeStats: { highScore: 200 },
      },
      {
        id: 'full-inactive-16d',
        nickname: 'Ploy',
        tier: 'full',
        streak: { current: 2, lastActiveDate: '2026-12-04' },
        speedCafeStats: { highScore: 500 },
      },
      {
        id: 'low-accuracy',
        nickname: 'Ton',
        tier: 'free',
        streak: { current: 2, lastActiveDate: '2026-12-19' },
        accuracy: 35,
        totalQuestionsAnswered: 12,
        clearsCount: 0,
      },
      {
        id: 'admin-user',
        role: 'admin',
        nickname: 'Admin',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];

    const atRisk = getAtRiskStudents(students, now);
    expect(atRisk.map((s) => s.id)).toEqual([
      'full-inactive-16d',
      'low-accuracy',
      'free-inactive-10d',
    ]);
    expect(atRisk[0].riskLevel).toBe('high');
    expect(atRisk[0].inactiveDays).toBe(16);
    expect(atRisk[0].riskReasons[0]).toContain('16');
    expect(atRisk[1].riskReasons).toEqual(
      expect.arrayContaining([expect.stringContaining('35%'), 'ยังไม่ผ่านด่าน']),
    );
  });

  it('ignores newly registered students (< 3 days) who have not cleared a stage yet', () => {
    const students = [
      {
        id: 'brand-new',
        nickname: 'Newbie',
        tier: 'free',
        createdAt: '2026-12-19T12:00:00+07:00',
      },
    ];
    expect(getAtRiskStudents(students, now)).toEqual([]);
  });

  it('handles empty arrays, null timestamps, and exact 7-day inactivity cutoff', () => {
    expect(getAtRiskStudents([], now)).toEqual([]);

    const students = [
      {
        id: 'null-ts',
        nickname: 'NullTs',
        lastActiveAt: null,
        lastPlayedAt: null,
        createdAt: null,
        updatedAt: 'not-a-date',
      },
      {
        id: 'cutoff-7d',
        nickname: 'SevenDays',
        tier: 'free',
        streak: { current: 1, lastActiveDate: '2026-12-13' }, // exactly 7 days before 2026-12-20
        speedCafeStats: { highScore: 100 },
        clearsCount: 1,
      },
      {
        id: 'cutoff-8d',
        nickname: 'EightDays',
        tier: 'free',
        streak: { current: 1, lastActiveDate: '2026-12-12' }, // 8 days -> flagged
        speedCafeStats: { highScore: 100 },
        clearsCount: 1,
      },
    ];

    const atRisk = getAtRiskStudents(students, now);
    expect(atRisk.map((s) => s.id)).toEqual(['cutoff-8d']);
    expect(atRisk[0].inactiveDays).toBe(8);
  });
});

describe('filterStudentsForDashboard', () => {
  const students = [
    { id: '1', nickname: 'น้องมิ้นท์', fullName: 'ด.ญ. มินตรา', grade: 'ป.5', school: 'สาธิต', tier: 'full', email: 'mint@example.com' },
    { id: '2', nickname: 'น้องบีม', fullName: 'ด.ช. ภูมิ', grade: 'ป.6', school: 'บดินทร', tier: 'free', email: 'beam@example.com' },
    { id: '3', nickname: 'พี่เค้ก', fullName: 'นางสาว กชกร', grade: 'ม.2', school: 'เตรียมอุดม', tier: 'full', groupTags: ['vip-cohort'] },
  ];

  it('filters by tier, grade, and case-insensitive text query combinations', () => {
    expect(filterStudentsForDashboard(students, { tier: 'full' })).toHaveLength(2);
    expect(filterStudentsForDashboard(students, { tier: 'free' })).toHaveLength(1);
    expect(filterStudentsForDashboard(students, { grade: 'ป.5' })).toHaveLength(1);
    expect(filterStudentsForDashboard(students, { query: 'เตรียมอุดม' })).toHaveLength(1);
    expect(filterStudentsForDashboard(students, { tier: 'full', query: 'VIP-COHORT' })[0].id).toBe('3');
    expect(filterStudentsForDashboard(students, { tier: 'full', grade: 'ป.5', query: 'MINT@EXAMPLE.COM' })[0].id).toBe('1');
    expect(filterStudentsForDashboard(students, { tier: 'free', grade: 'ป.5' })).toEqual([]);
  });

  it('returns all students for default filter', () => {
    expect(filterStudentsForDashboard(students)).toHaveLength(3);
  });
});

describe('buildStudentsCsv', () => {
  it('neutralizes CSV formula prefixes (=, +, -, @, tab, cr) and escapes RFC-4180 quotes and embedded newlines', () => {
    const students = [
      {
        uid: 'u1',
        callName: '=CMD("calc")',
        nickname: '+1',
        fullName: '-1, "Test"\nLine2',
        email: '@SUM(A1:A2)',
        grade: '\t=1',
        school: '\r=1',
        tier: 'full',
        streak: { current: 7 },
        speedCafeStats: { highScore: 1200 },
        createdAt: '2026-12-01T00:00:00Z',
      },
    ];

    const csv = buildStudentsCsv(students);
    expect(csv).toContain('uid,callName,nickname,fullName,email,grade,school,tier,streak,cafeHighScore,createdAt\n');
    expect(csv).toContain('"\'=CMD(""calc"")"');
    expect(csv).toContain(",'+1,");
    expect(csv).toContain('"\'-1, ""Test""\nLine2"');
    expect(csv).toContain(",'@SUM(A1:A2),");
    expect(csv).toContain(",'\t=1,");
    expect(csv).toContain('"\'\r=1"');
  });

  it('returns header-only CSV for empty student list', () => {
    expect(buildStudentsCsv([])).toBe(
      'uid,callName,nickname,fullName,email,grade,school,tier,streak,cafeHighScore,createdAt',
    );
  });
});
