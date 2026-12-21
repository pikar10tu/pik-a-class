import { describe, it, expect } from 'vitest';
import {
  ALL_CUSTOMERS,
  ALL_SHOP_ITEMS,
  DAILY_ORDERS,
  getBangkokDateKey,
  normalizeCafeState,
  isItemOwned,
  calculateOrderCoins,
  calculateStageClearCoins,
  pickVipForCombo,
  applyGameToCafeState,
  buyShopItem,
  equipShopItem,
  getDailyOrdersStatus,
  claimDailyOrder,
  getAlbumMilestonesStatus,
  claimAlbumMilestone,
} from './cafe-meta.js';
import { createCafeSession, getCurrentOrder, submitAnswer, getCafeSummary } from './cafe-engine.js';

describe('cafe-meta', () => {
  it('computes Bangkok date key accurately across UTC midnight', () => {
    // 2026-10-01T18:00:00Z = 2026-10-02 01:00 Asia/Bangkok
    expect(getBangkokDateKey('2026-10-01T18:00:00Z')).toBe('2026-10-02');
    expect(getBangkokDateKey('2026-10-01T16:59:59Z')).toBe('2026-10-01');
  });

  it('normalizes empty or legacy user docs safely', () => {
    const state = normalizeCafeState({}, new Date('2026-10-02T05:00:00Z'));
    expect(state.coins).toBe(0);
    expect(state.owned).toEqual([]);
    expect(state.equipped).toEqual({ theme: 'cozy', frame: 'none', title: 'none' });
    expect(state.album).toEqual({});
    expect(state.daily).toEqual({
      date: '2026-10-02',
      served: 0,
      maxCombo: 0,
      games: 0,
      claimed: [],
    });
  });

  it('resets daily orders when Bangkok date changes', () => {
    const state = normalizeCafeState(
      {
        cafeCoins: 100,
        cafeDaily: { date: '2026-10-01', served: 12, maxCombo: 8, games: 3, claimed: ['serve_10'] },
      },
      new Date('2026-10-02T01:00:00Z'),
    );
    expect(state.daily.date).toBe('2026-10-02');
    expect(state.daily.served).toBe(0);
    expect(state.daily.claimed).toEqual([]);
  });

  it('calculates order coins for normal, Rush Hour, and VIP orders', () => {
    expect(calculateOrderCoins({ isCorrect: false })).toBe(0);
    expect(calculateOrderCoins({ isCorrect: true })).toBe(5);
    expect(calculateOrderCoins({ isCorrect: true, isRushHour: true })).toBe(10);
    expect(calculateOrderCoins({ isCorrect: true, isVip: true })).toBe(15);
    expect(calculateOrderCoins({ isCorrect: true, isRushHour: true, isVip: true })).toBe(20);
  });

  it('calculates stage clear coins by stars', () => {
    expect(calculateStageClearCoins(0)).toBe(0);
    expect(calculateStageClearCoins(1)).toBe(15);
    expect(calculateStageClearCoins(2)).toBe(20);
    expect(calculateStageClearCoins(3)).toBe(30);
  });

  it('spawns VIP customers at combo milestones (5, 10, 15...)', () => {
    expect(pickVipForCombo(0)).toBeNull();
    expect(pickVipForCombo(4)).toBeNull();
    const vip5 = pickVipForCombo(5, () => 0);
    expect(vip5?.id).toBe('fox_vip');
    const vip10 = pickVipForCombo(10, () => 0.9);
    expect(vip10?.id).toBe('unicorn_vip');
  });

  it('applies game results to coins, album unlocks, and daily progress', () => {
    const initial = normalizeCafeState({ cafeCoins: 10 }, new Date('2026-10-02T05:00:00Z'));
    const { state, coinsGained, newlyUnlockedCustomers } = applyGameToCafeState(
      initial,
      {
        coinsEarned: 45,
        servedOrders: 7,
        maxStreak: 6,
        servedCustomers: { cat: 3, fox_vip: 1 },
      },
      new Date('2026-10-02T05:00:00Z'),
    );

    expect(coinsGained).toBe(45);
    expect(state.coins).toBe(55);
    expect(state.album).toEqual({ cat: 3, fox_vip: 1 });
    expect(newlyUnlockedCustomers.map((c) => c.id)).toEqual(['cat', 'fox_vip']);
    expect(state.daily.served).toBe(7);
    expect(state.daily.maxCombo).toBe(6);
    expect(state.daily.games).toBe(1);
  });

  it('buys and equips shop items with coin validation', () => {
    const state = normalizeCafeState({ cafeCoins: 100 });
    expect(isItemOwned(state.owned, 'theme:cozy')).toBe(true);
    expect(isItemOwned(state.owned, 'theme:sakura')).toBe(false);

    const failBuy = buyShopItem(state, 'theme:starry'); // costs 120
    expect(failBuy.ok).toBe(false);

    const bought = buyShopItem(state, 'theme:sakura'); // costs 60
    expect(bought.ok).toBe(true);
    expect(bought.state.coins).toBe(40);
    expect(isItemOwned(bought.state.owned, 'theme:sakura')).toBe(true);

    const equipped = equipShopItem(bought.state, 'theme:sakura');
    expect(equipped.ok).toBe(true);
    expect(equipped.state.equipped.theme).toBe('sakura');
  });

  it('claims completed daily orders once and awards coins', () => {
    const now = new Date('2026-10-02T05:00:00Z');
    const state = normalizeCafeState(
      {
        cafeCoins: 20,
        cafeDaily: { date: '2026-10-02', served: 10, maxCombo: 6, games: 1, claimed: [] },
      },
      now,
    );

    const statuses = getDailyOrdersStatus(state.daily);
    expect(statuses.find((q) => q.id === 'serve_10')?.canClaim).toBe(true);
    expect(statuses.find((q) => q.id === 'play_2')?.canClaim).toBe(false);

    const claimed = claimDailyOrder(state, 'serve_10', now);
    expect(claimed.ok).toBe(true);
    expect(claimed.reward).toBe(30);
    expect(claimed.state.coins).toBe(50);

    const duplicate = claimDailyOrder(claimed.state, 'serve_10', now);
    expect(duplicate.ok).toBe(false);
  });

  it('awards customer album milestone coins once at 5/10/15/20 animals', () => {
    const state = normalizeCafeState({
      cafeCoins: 10,
      cafeAlbum: { cat: 1, bear: 2, rabbit: 1, owl: 1, dog: 3 },
    });
    const list = getAlbumMilestonesStatus(state);
    expect(list.find((m) => m.target === 5)?.canClaim).toBe(true);
    expect(list.find((m) => m.target === 10)?.canClaim).toBe(false);

    const claimed = claimAlbumMilestone(state, 'milestone:album_5');
    expect(claimed.ok).toBe(true);
    expect(claimed.reward).toBe(50);
    expect(claimed.state.coins).toBe(60);
    expect(claimAlbumMilestone(claimed.state, 'milestone:album_5').ok).toBe(false);
  });

  it('tracks VIP appearances and coins inside cafe-engine session', () => {
    const words = Array.from({ length: 6 }, (_, i) => ({
      id: `w_${i}`,
      word: `word${i}`,
      thai: `คำ${i}`,
      alternatives: ['ผิด1', 'ผิด2', 'ผิด3'],
      level: 'A1',
      category: 'food-drink',
    }));
    const session = createCafeSession({ words, random: () => 0 });
    for (let i = 0; i < 6; i++) {
      const order = getCurrentOrder(session);
      if (i === 5) {
        expect(order.isVip).toBe(true);
        expect(order.customer.id).toBe('fox_vip');
      }
      submitAnswer(session, `คำ${i}`);
    }
    const summary = getCafeSummary(session);
    // 5 normal orders (5*5=25) + 1 VIP order (15) = 40 coins
    expect(summary.coinsEarned).toBe(40);
    expect(summary.servedCustomers.fox_vip).toBe(1);
  });

  it('has valid unique IDs across customers, shop items, and daily orders', () => {
    expect(new Set(ALL_CUSTOMERS.map((c) => c.id)).size).toBe(ALL_CUSTOMERS.length);
    expect(new Set(ALL_SHOP_ITEMS.map((i) => i.id)).size).toBe(ALL_SHOP_ITEMS.length);
    expect(new Set(DAILY_ORDERS.map((d) => d.id)).size).toBe(DAILY_ORDERS.length);
  });
});
