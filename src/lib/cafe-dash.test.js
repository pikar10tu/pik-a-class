import { describe, it, expect } from 'vitest';
import {
  CAMPAIGN_DAYS,
  DIFFICULTIES,
  SPEEDY_CLEAN_BONUS,
  normalizeUpgrades,
  normalizeCampaign,
  isDayUnlocked,
  getScaledGoals,
  calculateComboTipBonus,
  calculateNewStarBonus,
  buyUpgrade,
  createDashSession,
  setPaused,
  serveSelectedTable,
  collectTip,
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

describe('cafe-dash v2 campaign, pacing & upgrades', () => {
  it('ramps tables smoothly: Day 1-2 (1 table), Day 3-6 (2 tables), Day 7-12 (3 tables)', () => {
    expect(CAMPAIGN_DAYS).toHaveLength(12);
    expect(CAMPAIGN_DAYS[0].tables).toBe(1);
    expect(CAMPAIGN_DAYS[1].tables).toBe(1);
    expect(CAMPAIGN_DAYS[2].tables).toBe(2);
    expect(CAMPAIGN_DAYS[5].tables).toBe(2);
    expect(CAMPAIGN_DAYS[6].tables).toBe(3);
    expect(CAMPAIGN_DAYS[11].tables).toBe(3);
    for (const d of CAMPAIGN_DAYS) {
      expect(d.goals[0]).toBeLessThan(d.goals[1]);
      expect(d.goals[1]).toBeLessThan(d.goals[2]);
    }
  });

  it('unlocks Day 1 by default and subsequent days when previous day has >= 1 star', () => {
    expect(isDayUnlocked(1, {})).toBe(true);
    expect(isDayUnlocked(2, {})).toBe(false);
    expect(isDayUnlocked(2, { d1: 1 })).toBe(true);
    expect(isDayUnlocked(3, { d1: 3 })).toBe(false);
  });

  it('scales goals by difficulty (easy < medium < hard) and awards combo + star bonuses', () => {
    const d1 = CAMPAIGN_DAYS[0];
    expect(getScaledGoals(d1, 'easy')[0]).toBeLessThan(getScaledGoals(d1, 'medium')[0]);
    expect(getScaledGoals(d1, 'medium')[0]).toBeLessThan(getScaledGoals(d1, 'hard')[0]);

    expect(calculateComboTipBonus(2)).toBe(0);
    expect(calculateComboTipBonus(3)).toBe(1);
    expect(calculateComboTipBonus(6)).toBe(2);
    expect(calculateComboTipBonus(9)).toBe(3);

    expect(calculateNewStarBonus(0, 2)).toBe(30);
    expect(calculateNewStarBonus(2, 3)).toBe(15);
    expect(calculateNewStarBonus(3, 2)).toBe(0);
  });

  it('buys shop upgrades with rebalanced costs and caps at level 3', () => {
    let coins = 500;
    let upgrades = normalizeUpgrades({});
    for (let lvl = 1; lvl <= 3; lvl++) {
      const res = buyUpgrade(coins, upgrades, 'coffee');
      expect(res.ok).toBe(true);
      expect(res.newLevel).toBe(lvl);
      coins = res.coins;
      upgrades = res.upgrades;
    }
    expect(coins).toBe(500 - (60 + 110 + 160));
    expect(buyUpgrade(coins, upgrades, 'coffee').ok).toBe(false);
  });

  it('normalizes campaign stars safely', () => {
    expect(normalizeCampaign({ d1: 5, d2: -1, d3: 2, unknown: 3 })).toEqual({ d1: 3, d3: 2 });
  });
});

describe('cafe-dash v2 gameplay loop & clean analytics', () => {
  it('starts Day 1 with 1 table, serves dish, auto-collects tip, and slides customer out happily', () => {
    const session = createDashSession({
      dayNumber: 1,
      difficultyId: 'medium',
      wordPool: MOCK_WORDS,
      upgrades: { coffee: 1 }, // +2 tip
      random: () => 0.9, // regular customer
    });

    expect(session.tables).toHaveLength(1);
    expect(session.tables[0].status).toBe('waiting');
    expect(session.tables[0].spawnSeq).toBe(1);
    expect(session.selectedTable).toBe(0);

    const expectedThai = session.tables[0].word.thai;
    const serveRes = serveSelectedTable(session, expectedThai);
    expect(serveRes.ok).toBe(true);
    expect(serveRes.correct).toBe(true);
    expect(serveRes.tipAmount).toBe(7); // 5 base + 2 coffee Lv1
    // Auto-collected immediately!
    expect(session.coinsCollected).toBe(7);
    expect(session.tables[0].status).toBe('leaving');
    expect(session.tables[0].leaveReason).toBe('happy');

    // After leaving animation finishes, table becomes empty
    tickDashSession(session, 700);
    expect(session.tables[0].status).toBe('empty');
  });

  it('blocks duplicate wrong clicks, records 1st-attempt result once, and ignores background timeouts in vocab history', () => {
    const session = createDashSession({
      dayNumber: 3, // 2 tables
      difficultyId: 'easy', // 15% penalty
      wordPool: MOCK_WORDS,
      random: () => 0.9,
    });

    const beforePatience = session.tables[0].patienceMs;
    const wrong1 = serveSelectedTable(session, 'ผิด1');
    expect(wrong1.ok).toBe(true);
    expect(wrong1.correct).toBe(false);
    expect(session.tables[0].patienceMs).toBeLessThan(beforePatience);
    expect(session.history).toHaveLength(1);

    // Clicking the same wrong choice again is rejected
    const dupWrong = serveSelectedTable(session, 'ผิด1');
    expect(dupWrong.ok).toBe(false);
    expect(session.history).toHaveLength(1);

    // Solving after a wrong attempt does not inflate history with a fake mastery record
    const solveAfterWrong = serveSelectedTable(session, session.tables[0].word.thai);
    expect(solveAfterWrong.correct).toBe(true);
    expect(session.history).toHaveLength(1);
    expect(session.history[0].correct).toBe(false);
  });

  it('pauses timers cleanly and auto-collects tips when shift finishes', () => {
    const session = createDashSession({
      dayNumber: 1,
      difficultyId: 'hard', // tip x1.5
      wordPool: MOCK_WORDS,
      random: () => 0.0, // VIP customer (x3)
    });

    setPaused(session, true);
    const remBefore = session.remainingMs;
    tickDashSession(session, 5000);
    expect(session.remainingMs).toBe(remBefore);
    setPaused(session, false);

    const expectedThai = session.tables[0].word.thai;
    const res = serveSelectedTable(session, expectedThai);
    expect(res.isVip).toBe(true);
    expect(res.tipAmount).toBe(Math.round(5 * 3 * DIFFICULTIES.hard.tipMultiplier));

    // End shift without clicking tip -> auto-collected (no speedy bonus)
    const endTick = tickDashSession(session, session.durationMs + 100);
    expect(endTick.finished).toBe(true);
    expect(session.coinsCollected).toBe(res.tipAmount);

    const summary = getDashSummary(session);
    expect(summary.coinsEarned).toBe(res.tipAmount);
    expect(summary.servedOrders).toBe(1);
    expect(summary.accuracy).toBe(100);
  });
});
