import { describe, it } from 'vitest';
import { assertSucceeds } from '@firebase/rules-unit-testing';
import { withTestEnv, authedDb, seed, studentDoc } from './helpers.js';
import { saveVocabSessionResults } from '../../src/lib/vocab-session-io.js';

describe('saveVocabSessionResults against real rules', () => {
  it('saves first-time and repeated Animal Cafe vocab sessions for a student', async () => {
    await withTestEnv(async (env) => {
      await seed(env, { 'users/student1': studentDoc() });
      const db = authedDb(env, 'student1');
      const history = [
        { word: { id: 'v_a1_food_1', level: 'A1', category: 'food-drink' }, correct: true, selectedAnswer: 'แอปเปิล' },
        { word: { id: 'v_a1_food_2', level: 'A1', category: 'food-drink' }, correct: false, selectedAnswer: 'กล้วย' },
      ];
      // เล่นครั้งแรก: ยังไม่มีเอกสารเดิมใน submissions ต้องไม่โดน rules ปฏิเสธ
      await assertSucceeds(saveVocabSessionResults(db, { uid: 'student1', history }));
      // เล่นซ้ำ: ต้องอ่านของเดิมได้และอัปเดต attemptCount/wrongCount/bestStars โดยไม่ผิด rules
      await assertSucceeds(saveVocabSessionResults(db, { uid: 'student1', history }));
    });
  });
});
