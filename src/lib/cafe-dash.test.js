import { describe, it, expect } from 'vitest';
import {
  CAFE_SEASONS,
  CAMPAIGN_DAYS,
  normalizeUpgrades,
  normalizeCampaign,
  isSeasonUnlocked,
  getUnlockedSeasons,
  getVipChallengeLevel,
  isDayUnlocked,
  getSeasonStars,
  getTotalCampaignStars,
  getScaledGoals,
  calculateComboTipBonus,
  calculateNewStarBonus,
  buyUpgrade,
  createDashSession,
  setPaused,
  finishEndlessShift,
  serveSelectedTable,
  tickDashSession,
  getDashSummary,
} from './cafe-dash.js';

const MOCK_WORDS = Array.from({ length: 12 }, (_, i) => ({
  id: `v_a1_food_${i}`,
  word: `word${i}`,
  thai: `คำ${i}`,
  alternatives: ['ผิด1', 'ผิด2', 'ผิด3'],
  level: 'A1',
  category: 'food-drink',
}));

describe('cafe-dash v3 4-season (80 stages) campaign', () => {
  it('defines 4 CEFR seasons x 50 days = 200 total stages', () => {
    expect(CAFE_SEASONS).toHaveLength(4);
    expect(CAMPAIGN_DAYS).toHaveLength(50);
    expect(CAMPAIGN_DAYS[0].tables).toBe(1);
    expect(CAMPAIGN_DAYS[2].tables).toBe(2);
    expect(CAMPAIGN_DAYS[8].tables).toBe(3);
    for (const d of CAMPAIGN_DAYS) {
      expect(d.goals[0]).toBeLessThan(d.goals[1]);
      expect(d.goals[1]).toBeLessThan(d.goals[2]);
    }
  });

  it('locks A2/B1/B2 until the previous season Day 20 is cleared', () => {
    expect(isSeasonUnlocked('A1', {})).toBe(true);
    expect(isSeasonUnlocked('A2', {})).toBe(false);
    expect(isDayUnlocked(1, {}, 'A2')).toBe(false);
    expect(getUnlockedSeasons({})).toEqual(['A1']);

    const clearedA1 = { A1: { d20: 1 } };
    expect(isSeasonUnlocked('A2', clearedA1)).toBe(true);
    expect(isDayUnlocked(1, clearedA1, 'A2')).toBe(true);
    expect(isDayUnlocked(2, clearedA1, 'A2')).toBe(false);
    expect(isSeasonUnlocked('B1', clearedA1)).toBe(false);

    // Grammar-linked unlockedLevels overrides d20 gating
    expect(isSeasonUnlocked('A2', {}, ['A1', 'A2'])).toBe(true);
    expect(isSeasonUnlocked('B1', {}, ['A1', 'A2'])).toBe(false);
    expect(isDayUnlocked(1, {}, 'A2', ['A1', 'A2'])).toBe(true);
  });

  it('migrates legacy flat campaign stars into Season A1 automatically', () => {
    const migrated = normalizeCampaign({ d1: 3, d2: 2, d3: 5, bad: 1 });
    expect(migrated).toEqual({
      A1: { d1: 3, d2: 2, d3: 3 },
      A2: {},
      B1: {},
      B2: {},
    });
    expect(getSeasonStars(migrated, 'A1')).toBe(8);
    expect(getTotalCampaignStars(migrated)).toBe(8);
  });

  it('scales goals and tips across seasons A1 -> B2 and calculates bonuses', () => {
    const d1 = CAMPAIGN_DAYS[0];
    expect(getScaledGoals(d1, 'A1')[0]).toBeLessThan(getScaledGoals(d1, 'A2')[0]);
    expect(getScaledGoals(d1, 'A2')[0]).toBeLessThan(getScaledGoals(d1, 'B2')[0]);

    expect(calculateComboTipBonus(2)).toBe(0);
    expect(calculateComboTipBonus(3)).toBe(1);
    expect(calculateComboTipBonus(6)).toBe(2);
    expect(calculateComboTipBonus(9)).toBe(3);

    expect(calculateNewStarBonus(0, 2)).toBe(30);
    expect(calculateNewStarBonus(2, 3)).toBe(15);
    expect(calculateNewStarBonus(3, 2)).toBe(0);
  });

  it('buys shop upgrades and caps at level 5', () => {
    let coins = 2000;
    let upgrades = normalizeUpgrades({});
    for (let lvl = 1; lvl <= 5; lvl++) {
      const res = buyUpgrade(coins, upgrades, 'coffee');
      expect(res.ok).toBe(true);
      expect(res.newLevel).toBe(lvl);
      coins = res.coins;
      upgrades = res.upgrades;
    }
    expect(coins).toBe(2000 - (60 + 110 + 180 + 380 + 750));
    expect(buyUpgrade(coins, upgrades, 'coffee').ok).toBe(false);
  });
});

describe('cafe-dash v3 gameplay loop', () => {
  it('auto-collects tips and slides customer out happily', () => {
    const session = createDashSession({
      dayNumber: 1,
      seasonId: 'A1',
      wordPool: MOCK_WORDS,
      upgrades: { coffee: 1 },
      random: () => 0.9,
    });

    expect(session.tables).toHaveLength(1);
    const expectedThai = session.tables[0].word.thai;
    const serveRes = serveSelectedTable(session, expectedThai);
    expect(serveRes.ok).toBe(true);
    expect(serveRes.correct).toBe(true);
    expect(serveRes.tipAmount).toBe(7);
    expect(session.coinsCollected).toBe(7);
    expect(session.tables[0].status).toBe('leaving');

    tickDashSession(session, 700);
    expect(session.tables[0].status).toBe('empty');
  });

  it('applies higher season tip multiplier in A2 and pauses cleanly', () => {
    const session = createDashSession({
      dayNumber: 1,
      seasonId: 'A2', // tip x1.2
      wordPool: MOCK_WORDS,
      random: () => 0.0, // VIP x3
    });

    setPaused(session, true);
    const remBefore = session.remainingMs;
    tickDashSession(session, 5000);
    expect(session.remainingMs).toBe(remBefore);
    setPaused(session, false);

    const res = serveSelectedTable(session, session.tables[0].word.thai);
    expect(res.isVip).toBe(true);
    expect(res.tipAmount).toBe(Math.round(5 * 3 * 1.2)); // 18

    tickDashSession(session, session.durationMs + 100);
    const summary = getDashSummary(session);
    expect(summary.seasonId).toBe('A2');
    expect(summary.coinsEarned).toBe(18);
  });

  it('maintains doorway queue of 3 customers and shifts them onto tables', () => {
    const session = createDashSession({
      dayNumber: 3, // 2 tables
      seasonId: 'A1',
      wordPool: MOCK_WORDS,
      random: () => 0.9,
    });
    expect(session.queue).toHaveLength(3);
    const nextInLine = session.queue[0].customer.id;
    tickDashSession(session, session.spawnCooldownMs + 50);
    expect(session.tables[1].status).toBe('waiting');
    expect(session.tables[1].customer.id).toBe(nextInLine);
    expect(session.queue).toHaveLength(3);
  });

  it('supports endless mode with 3 lives, wave scaling, and cash-out anytime', () => {
    const session = createDashSession({
      mode: 'endless',
      seasonId: 'A1',
      wordPool: MOCK_WORDS,
      random: () => 0.9,
    });
    expect(session.mode).toBe('endless');
    expect(session.lives).toBe(3);
    expect(session.wave).toBe(1);
    expect(session.tables).toHaveLength(3);

    const res = serveSelectedTable(session, session.tables[0].word.thai);
    expect(res.ok).toBe(true);
    expect(session.coinsCollected).toBeGreaterThan(0);

    // Cash out anytime
    expect(finishEndlessShift(session)).toBe(true);
    const summary = getDashSummary(session);
    expect(summary.mode).toBe('endless');
    expect(summary.passed).toBe(true);
    expect(summary.servedOrders).toBe(1);
  });

  it('gives VIP customers +1 CEFR challenge words with lighter wrong penalty & preserved streak', () => {
    expect(getVipChallengeLevel('A1')).toBe('A2');
    expect(getVipChallengeLevel('A2')).toBe('B1');
    expect(getVipChallengeLevel('B1')).toBe('B2');
    expect(getVipChallengeLevel('B2')).toBe('B2');

    const VIP_A2_WORDS = [
      { id: 'v_a2_1', word: 'airport', level: 'A2', thai: 'สนามบิน', alternatives: ['โรงเรียน', 'ตลาด', 'โรงแรม'] },
    ];
    const session = createDashSession({
      dayNumber: 1,
      seasonId: 'A1',
      wordPool: MOCK_WORDS,
      vipWordPool: VIP_A2_WORDS,
      random: () => 0.0, // forces VIP customer
    });

    expect(session.tables[0].customer.isVip).toBe(true);
    expect(session.tables[0].isVipChallenge).toBe(true);
    expect(session.tables[0].word.level).toBe('A2');

    session.streak = 4;
    const beforePatience = session.tables[0].patienceMs;
    const wrongRes = serveSelectedTable(session, 'โรงเรียน');
    expect(wrongRes.correct).toBe(false);
    expect(wrongRes.vipForgiven).toBe(true);
    expect(session.streak).toBe(4);
    const lostRatio = (beforePatience - session.tables[0].patienceMs) / session.tables[0].maxPatienceMs;
    expect(lostRatio).toBeLessThanOrEqual(0.09);
  });

  it('deduplicates repeated English words across categories when creating a shift', () => {
    const dupPool = [
      { id: 'v1', word: 'room', level: 'A1', thai: 'ห้องพัก', alternatives: ['บ้าน', 'ถนน', 'สวน'] },
      { id: 'v2', word: 'Room', level: 'A1', thai: 'ห้องเรียน', alternatives: ['บ้าน', 'ถนน', 'สวน'] },
      { id: 'v3', word: 'bag', level: 'A1', thai: 'กระเป๋า', alternatives: ['รองเท้า', 'หมวก', 'เสื้อ'] },
    ];
    const session = createDashSession({ dayNumber: 1, seasonId: 'A1', wordPool: dupPool });
    expect(session.wordPool).toHaveLength(2);
  });
});
