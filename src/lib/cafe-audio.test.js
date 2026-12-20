import { describe, it, expect } from 'vitest';
import {
  CAFE_CHORD_PROGRESSION,
  getBgmStepNotes,
  createCafeBgmPlayer,
  playDoorBellSound,
  playCashRegisterSound,
  playVipArrivalSound,
} from './cafe-audio.js';

describe('cafe-audio synthesizer', () => {
  it('defines a 4-chord cozy progression and produces notes on downbeats and offbeats', () => {
    expect(CAFE_CHORD_PROGRESSION).toHaveLength(4);
    expect(getBgmStepNotes(0, false).length).toBeGreaterThan(1);
    expect(getBgmStepNotes(1, false)).toHaveLength(0);
    expect(getBgmStepNotes(2, false).length).toBeGreaterThan(0);
    expect(getBgmStepNotes(3, false)).toHaveLength(0);
    // Rush hour adds extra rhythmic bounce on beat 3
    expect(getBgmStepNotes(3, true).length).toBeGreaterThan(0);
  });

  it('starts, updates rush mode, and stops cleanly without throwing in jsdom', () => {
    const bgm = createCafeBgmPlayer();
    expect(bgm.isRunning()).toBe(false);
    bgm.start(false);
    expect(bgm.isRunning()).toBe(true);
    bgm.setRush(true);
    bgm.stop();
    expect(bgm.isRunning()).toBe(false);

    expect(() => playDoorBellSound()).not.toThrow();
    expect(() => playCashRegisterSound()).not.toThrow();
    expect(() => playVipArrivalSound()).not.toThrow();
  });
});
