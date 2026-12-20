import { describe, it, expect } from 'vitest';
import {
  CAMPAIGN_DAYS,
  DIFFICULTIES,
  normalizeUpgrades,
  normalizeCampaign,
  isDayUnlocked,
  getScaledGoals,
  buyUpgrade,
  createDashSession,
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

describe('cafe-dash campaign & upgrades', () => {
  it('defines 12 sequential campaign days with increasing 3-star goals', () => {
    expect(CAMPAIGN_DAYS).toHaveLength(12);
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

  it('scales goals by difficulty (easy < medium < hard)', () => {
    const d1 = CAMPAIGN_DAYS[0];
    const easy = getScaledGoals(d1, 'easy');
    const med = getScaledGoals(d1, 'medium');
    const hard = getScaledGoals(d1, 'hard');
    expect(easy[0]).toBeLessThanOrEqual(med[0]);
    expect(med[0]).toBeLessThanOrEqual(hard[0]);
  });

  it('buys shop upgrades and caps at level 3', () => {
    let coins = 500;
    let upgrades = normalizeUpgrades({});
    for (let lvl = 1; lvl <= 3; lvl++) {
      const res = buyUpgrade(coins, upgrades, 'coffee');
      expect(res.ok).toBe(true);
      expect(res.newLevel).toBe(lvl);
      coins = res.coins;
      upgrades = res.upgrades;
    }
    const maxRes = buyUpgrade(coins, upgrades, 'coffee');
    expect(maxRes.ok).toBe(false);
  });

  it('normalizes campaign stars safely', () => {
    expect(normalizeCampaign({ d1: 5, d2: -1, d3: 2, unknown: 3 })).toEqual({ d1: 3, d3: 2 });
  });
});

describe('cafe-dash gameplay loop', () => {
  it('spawns initial customer at table 0, serves dish, leaves tip, and collects coins', () => {
    const session = createDashSession({
      dayNumber: 1,
      difficultyId: 'medium',
      wordPool: MOCK_WORDS,
      upgrades: { coffee: 1 }, // +2 tip
      random: () => 0.9, // regular customer
    });

    expect(session.tables).toHaveLength(2);
    expect(session.tables[0].status).toBe('waiting');
    expect(session.selectedTable).toBe(0);

    const expectedThai = session.tables[0].word.thai;
    const serveRes = serveSelectedTable(session, expectedThai);
    expect(serveRes.ok).toBe(true);
    expect(serveRes.correct).toBe(true);
    expect(serveRes.tipAmount).toBe(7); // 5 base + 2 coffee Lv1
    expect(session.tables[0].status).toBe('tip');

    const tipRes = collectTip(session, 0);
    expect(tipRes.ok).toBe(true);
    expect(tipRes.amount).toBe(7);
    expect(session.coinsCollected).toBe(7);
    expect(session.tables[0].status).toBe('empty');
  });

  it('penalizes patience on wrong answer and lets customer leave on timeout', () => {
    const session = createDashSession({
      dayNumber: 1,
      difficultyId: 'medium',
      wordPool: MOCK_WORDS,
      random: () => 0.9,
    });

    const beforePatience = session.tables[0].patienceMs;
    const wrongRes = serveSelectedTable(session, 'ผิด1');
    expect(wrongRes.ok).toBe(true);
    expect(wrongRes.correct).toBe(false);
    expect(session.tables[0].patienceMs).toBeLessThan(beforePatience);
    expect(session.tables[0].status).toBe('waiting');

    // Tick past patience limit -> customer leaves
    const tickRes = tickDashSession(session, session.maxPatienceMs + 500);
    expect(tickRes.leftTables).toContain(0);
    expect(session.missedCustomers).toBe(1);
  });

  it('auto-collects remaining table tips when shift finishes and computes stars', () => {
    const session = createDashSession({
      dayNumber: 1,
      difficultyId: 'hard', // tip x1.5
      wordPool: MOCK_WORDS,
      random: () => 0.0, // VIP customer (x3)
    });

    const expectedThai = session.tables[0].word.thai;
    const res = serveSelectedTable(session, expectedThai);
    expect(res.isVip).toBe(true);
    // 5 * 3 (VIP) * 1.5 (hard) = 23 coins
    expect(res.tipAmount).toBe(Math.round(5 * 3 * DIFFICULTIES.hard.tipMultiplier));

    // End shift without clicking tip -> auto-collected!
    const endTick = tickDashSession(session, session.durationMs + 100);
    expect(endTick.finished).toBe(true);
    expect(session.coinsCollected).toBe(res.tipAmount);

    const summary = getDashSummary(session);
    expect(summary.coinsEarned).toBe(res.tipAmount);
    expect(summary.servedOrders).toBe(1);
    expect(summary.accuracy).toBe(100);
  });
});
