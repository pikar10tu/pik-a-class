// Animal Cafe Dash — GameHouse-style 3-Table Diner Dash Engine + 12-Day Story Campaign
// Pure logic (no DOM / Firebase deps) — 100% unit-testable

import { shuffleArray } from './vocab-data.js';
import { sanitizeChoiceText } from './cafe-engine.js';
import { REGULAR_CUSTOMERS, VIP_CUSTOMERS } from './cafe-meta.js';

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: '🌱 ง่าย',
    desc: 'ลูกค้ารอนานขึ้น จังหวะสบายๆ เหมาะสำหรับเริ่มต้น',
    patienceBonusSec: 4,
    spawnIntervalMultiplier: 1.25,
    tipMultiplier: 1.0,
    goalMultiplier: 0.85,
  },
  medium: {
    id: 'medium',
    label: '⚡ กลาง',
    desc: 'จังหวะ Diner Dash มาตรฐาน กำลังสนุกตื่นเต้น',
    patienceBonusSec: 0,
    spawnIntervalMultiplier: 1.0,
    tipMultiplier: 1.0,
    goalMultiplier: 1.0,
  },
  hard: {
    id: 'hard',
    label: '🔥 ยาก',
    desc: 'ลูกค้าใจร้อนและเข้ารัว แต่รับโบนัสทิป ×1.5!',
    patienceBonusSec: -2,
    spawnIntervalMultiplier: 0.8,
    tipMultiplier: 1.5,
    goalMultiplier: 1.15,
  },
};

export const CAFE_UPGRADES = [
  {
    id: 'coffee',
    name: 'เครื่องชงกาแฟพรีเมียม',
    icon: '☕',
    maxLevel: 3,
    costs: [60, 120, 200],
    descPerLevel: ['ทิป +2 🪙 ทุกจาน', 'ทิป +4 🪙 ทุกจาน', 'ทิป +6 🪙 ทุกจาน'],
  },
  {
    id: 'chair',
    name: 'เก้าอี้นุ่มสบาย',
    icon: '🛋️',
    maxLevel: 3,
    costs: [50, 110, 180],
    descPerLevel: ['ลูกค้ารอนานขึ้น +2 วิ', 'ลูกค้ารอนานขึ้น +4 วิ', 'ลูกค้ารอนานขึ้น +6 วิ'],
  },
  {
    id: 'bell',
    name: 'กระดิ่งเรียก VIP',
    icon: '🛎️',
    maxLevel: 3,
    costs: [70, 140, 220],
    descPerLevel: ['โอกาสเจอ VIP +10%', 'โอกาสเจอ VIP +20%', 'โอกาสเจอ VIP +30%'],
  },
];

export const CAMPAIGN_CHAPTERS = [
  { id: 1, title: 'บทที่ 1: คาเฟ่เปิดใหม่ในสวน', icon: '🌱', days: [1, 2, 3, 4] },
  { id: 2, title: 'บทที่ 2: คาเฟ่ยอดฮิตประจำเมือง', icon: '☕', days: [5, 6, 7, 8] },
  { id: 3, title: 'บทที่ 3: ตำนานบาริสต้าแห่งอาณาจักรสัตว์', icon: '👑', days: [9, 10, 11, 12] },
];

export const CAMPAIGN_DAYS = [
  {
    day: 1,
    id: 'd1',
    chapter: 1,
    title: 'วันแรกเปิดร้าน!',
    storySpeaker: '🐰 น้องหยก',
    storyText: 'เย้! ในที่สุด Animal Cafe ก็เปิดวันแรกแล้ว มาช่วยกันรับออเดอร์และเก็บทิปจากโต๊ะกันเถอะ!',
    tables: 2,
    durationSec: 55,
    basePatienceSec: 13,
    spawnIntervalSec: 3.5,
    vipChance: 0.08,
    goals: [35, 55, 80],
  },
  {
    day: 2,
    id: 'd2',
    chapter: 1,
    title: 'กลิ่นกาแฟเรียกเพื่อน',
    storySpeaker: '🐱 น้องแมว ส้มจี๊ด',
    storyText: 'เมี๊ยว~ ข่าวลือว่าร้านนี้เสิร์ฟไวมาก เพื่อนๆ กำลังเดินมากันเต็มเลยนะ!',
    tables: 2,
    durationSec: 60,
    basePatienceSec: 12,
    spawnIntervalSec: 3.2,
    vipChance: 0.12,
    goals: [45, 70, 100],
  },
  {
    day: 3,
    id: 'd3',
    chapter: 1,
    title: 'แขกหมีจอมหิว',
    storySpeaker: '🐻 คุณหมี โบโบ้',
    storyText: 'หิวมากเลยครับ! อย่าลืมแตะเก็บเหรียญบนโต๊ะด้วยนะ เพื่อนคนต่อไปจะได้นั่งได้!',
    tables: 2,
    durationSec: 65,
    basePatienceSec: 11.5,
    spawnIntervalSec: 2.9,
    vipChance: 0.15,
    goals: [55, 85, 120],
  },
  {
    day: 4,
    id: 'd4',
    chapter: 1,
    title: 'นัดชิมของคุณชายจิ้งจอก',
    storySpeaker: '🦊 คุณชายจิ้งจอก อาร์เธอร์',
    storyText: 'วันนี้ผมจะแวะมาชิมด้วยตัวเอง ถ้าเสิร์ฟถูกใจ รับทิปพิเศษ ×3 ไปเลยครับ!',
    tables: 2,
    durationSec: 65,
    basePatienceSec: 11,
    spawnIntervalSec: 2.7,
    vipChance: 0.25,
    goals: [65, 100, 140],
  },
  {
    day: 5,
    id: 'd5',
    chapter: 2,
    title: 'ขยายร้าน 3 โต๊ะแล้ว!',
    storySpeaker: '🐰 น้องหยก',
    storyText: 'ว้าว! ร้านเราขยายเป็น 3 โต๊ะแล้ว! คอยดูโต๊ะที่หลอดใกล้แดงแล้วแตะเสิร์ฟก่อนนะ!',
    tables: 3,
    durationSec: 70,
    basePatienceSec: 11.5,
    spawnIntervalSec: 2.8,
    vipChance: 0.18,
    goals: [80, 120, 165],
  },
  {
    day: 6,
    id: 'd6',
    chapter: 2,
    title: 'บ่ายวันหยุดสุดคึกคัก',
    storySpeaker: '🐶 น้องหมา ช็อกโก้',
    storyText: 'โฮ่งๆ! วันหยุดคนเยอะมาก ทำคอมโบต่อเนื่องจะได้คะแนนกับทิปพุ่งกระฉูดเลย!',
    tables: 3,
    durationSec: 75,
    basePatienceSec: 11,
    spawnIntervalSec: 2.5,
    vipChance: 0.2,
    goals: [95, 140, 190],
  },
  {
    day: 7,
    id: 'd7',
    chapter: 2,
    title: 'ชั่วโมงเร่งด่วน!',
    storySpeaker: '🦉 ดร.ฮูก',
    storyText: 'ช่วง 15 วินาทีสุดท้ายคือ Rush Hour! ลูกค้าจะมารัวๆ และแจกทิปคูณสอง เตรียมตัวให้พร้อม!',
    tables: 3,
    durationSec: 75,
    basePatienceSec: 10.5,
    spawnIntervalSec: 2.3,
    vipChance: 0.22,
    goals: [110, 160, 215],
  },
  {
    day: 8,
    id: 'd8',
    chapter: 2,
    title: 'ค่ำคืนแห่งยูนิคอร์น',
    storySpeaker: '🦄 ยูนิคอร์น ลูน่า',
    storyText: 'วิ้งๆ~ คืนนี้ลูน่าชวนเพื่อน VIP มาเที่ยวร้านด้วยนะ อย่าลืมอัปเกรดเครื่องชงกาแฟล่ะ!',
    tables: 3,
    durationSec: 80,
    basePatienceSec: 10.5,
    spawnIntervalSec: 2.2,
    vipChance: 0.3,
    goals: [125, 180, 245],
  },
  {
    day: 9,
    id: 'd9',
    chapter: 3,
    title: 'เทศกาลขนมหวาน',
    storySpeaker: '🐼 น้องแพนด้า เปาเปา',
    storyText: 'เทศกาลขนมหวานเริ่มแล้ว~ ลูกค้าจากทั่วเมืองมาต่อคิวหน้าร้านเต็มเลย!',
    tables: 3,
    durationSec: 80,
    basePatienceSec: 10,
    spawnIntervalSec: 2.0,
    vipChance: 0.28,
    goals: [140, 200, 270],
  },
  {
    day: 10,
    id: 'd10',
    chapter: 3,
    title: 'มังกรน้อยบุกคาเฟ่!',
    storySpeaker: '🐉 มังกรน้อย พัพฟ์',
    storyText: 'ฟู่~ ได้ยินว่าร้านนี้เก่งภาษาอังกฤษที่สุดในอาณาจักร ขอทดสอบหน่อยนะ!',
    tables: 3,
    durationSec: 85,
    basePatienceSec: 9.5,
    spawnIntervalSec: 1.9,
    vipChance: 0.32,
    goals: [155, 225, 300],
  },
  {
    day: 11,
    id: 'd11',
    chapter: 3,
    title: 'พายุหิมะกับกัปตันเพนกวิน',
    storySpeaker: '🐧 กัปตันเพนกวิน โมจิ',
    storyText: 'หนาวแบบนี้ทุกคนอยากดื่มโกโก้ร้อนๆ เสิร์ฟให้ไวอย่าให้ลูกค้าหนีนะบาริสต้า!',
    tables: 3,
    durationSec: 85,
    basePatienceSec: 9.2,
    spawnIntervalSec: 1.8,
    vipChance: 0.35,
    goals: [170, 245, 330],
  },
  {
    day: 12,
    id: 'd12',
    chapter: 3,
    title: 'งานเลี้ยงจักรพรรดิสัตว์! 👑',
    storySpeaker: '🐰 น้องหยก',
    storyText: 'ด่านสุดท้ายแล้ว! ลูกค้า VIP ทุกตัวมารวมกันวันนี้ มาคว้า 3 ดาวเป็นตำนาน Animal Cafe กันเถอะ!',
    tables: 3,
    durationSec: 90,
    basePatienceSec: 9.0,
    spawnIntervalSec: 1.7,
    vipChance: 0.4,
    goals: [190, 275, 370],
  },
];

export function normalizeUpgrades(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    coffee: Math.min(3, Math.max(0, Math.floor(Number(src.coffee) || 0))),
    chair: Math.min(3, Math.max(0, Math.floor(Number(src.chair) || 0))),
    bell: Math.min(3, Math.max(0, Math.floor(Number(src.bell) || 0))),
  };
}

export function normalizeCampaign(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const d of CAMPAIGN_DAYS) {
    const val = Math.floor(Number(src[d.id]) || 0);
    if (val > 0) out[d.id] = Math.min(3, val);
  }
  return out;
}

export function isDayUnlocked(dayNumber, campaign = {}) {
  if (dayNumber <= 1) return true;
  const prevId = `d${dayNumber - 1}`;
  return (campaign[prevId] || 0) >= 1;
}

export function getDayConfig(dayNumber) {
  return CAMPAIGN_DAYS.find((d) => d.day === dayNumber) ?? CAMPAIGN_DAYS[0];
}

export function getScaledGoals(dayConfig, difficultyId = 'medium') {
  const diff = DIFFICULTIES[difficultyId] ?? DIFFICULTIES.medium;
  return dayConfig.goals.map((g) => Math.max(15, Math.round((g * diff.goalMultiplier) / 5) * 5));
}

export function buyUpgrade(coins, upgrades, upgradeId) {
  const def = CAFE_UPGRADES.find((u) => u.id === upgradeId);
  if (!def) return { ok: false, reason: 'ไม่พบอุปกรณ์อัปเกรดนี้' };
  const norm = normalizeUpgrades(upgrades);
  const currentLvl = norm[upgradeId];
  if (currentLvl >= def.maxLevel) return { ok: false, reason: 'อัปเกรดถึงเลเวลสูงสุดแล้ว!' };
  const cost = def.costs[currentLvl];
  if (coins < cost) return { ok: false, reason: `เหรียญไม่พอ (ต้องการ ${cost} 🪙)` };
  return {
    ok: true,
    cost,
    newLevel: currentLvl + 1,
    coins: coins - cost,
    upgrades: { ...norm, [upgradeId]: currentLvl + 1 },
  };
}

export function computeUpgradeBonuses(upgrades) {
  const u = normalizeUpgrades(upgrades);
  return {
    extraTipPerDish: u.coffee * 2,
    extraPatienceSec: u.chair * 2,
    extraVipChance: u.bell * 0.1,
  };
}

function buildChoices(word) {
  const cleanCorrect = sanitizeChoiceText(word.thai);
  const cleanAlts = (word.alternatives || []).slice(0, 3).map(sanitizeChoiceText);
  return shuffleArray([cleanCorrect, ...cleanAlts]);
}

function nextWordFromPool(session) {
  if (session.wordCursor >= session.wordQueue.length) {
    session.wordQueue = shuffleArray([...session.wordPool]);
    session.wordCursor = 0;
  }
  return session.wordQueue[session.wordCursor++];
}

function pickCustomer(session) {
  const vipProb = Math.min(0.75, session.vipChance + session.bonuses.extraVipChance);
  if (session.random() < vipProb) {
    const idx = Math.floor(session.random() * VIP_CUSTOMERS.length) % VIP_CUSTOMERS.length;
    return VIP_CUSTOMERS[idx];
  }
  const idx = Math.floor(session.random() * REGULAR_CUSTOMERS.length) % REGULAR_CUSTOMERS.length;
  return REGULAR_CUSTOMERS[idx];
}

export function createDashSession({
  dayNumber = 1,
  difficultyId = 'medium',
  wordPool = [],
  upgrades = {},
  random = Math.random,
} = {}) {
  if (!Array.isArray(wordPool) || wordPool.length === 0) {
    throw new Error('ต้องมีคำศัพท์อย่างน้อย 1 คำเพื่อเปิดร้าน');
  }

  const dayConfig = getDayConfig(dayNumber);
  const diff = DIFFICULTIES[difficultyId] ?? DIFFICULTIES.medium;
  const bonuses = computeUpgradeBonuses(upgrades);
  const goals = getScaledGoals(dayConfig, diff.id);
  const maxPatienceMs = Math.max(
    5500,
    Math.round((dayConfig.basePatienceSec + diff.patienceBonusSec + bonuses.extraPatienceSec) * 1000),
  );
  const spawnIntervalMs = Math.max(
    1200,
    Math.round(dayConfig.spawnIntervalSec * diff.spawnIntervalMultiplier * 1000),
  );

  const tables = Array.from({ length: dayConfig.tables }, (_, i) => ({
    index: i,
    status: 'empty', // 'empty' | 'waiting' | 'tip'
    customer: null,
    word: null,
    choices: [],
    patienceMs: 0,
    maxPatienceMs,
    tipAmount: 0,
    angryFlashMs: 0,
  }));

  const session = {
    dayConfig,
    difficulty: diff,
    bonuses,
    goals,
    wordPool: [...wordPool],
    wordQueue: shuffleArray([...wordPool]),
    wordCursor: 0,
    random,
    tables,
    selectedTable: -1,
    durationMs: dayConfig.durationSec * 1000,
    remainingMs: dayConfig.durationSec * 1000,
    maxPatienceMs,
    spawnIntervalMs,
    spawnCooldownMs: 300, // ลูกค้าคนแรกเดินเข้าเกือบทันที
    vipChance: dayConfig.vipChance,
    score: 0,
    coinsCollected: 0,
    coinsOnTables: 0,
    streak: 0,
    maxStreak: 0,
    servedOrders: 0,
    missedCustomers: 0,
    servedCustomers: {},
    history: [],
    state: 'playing', // 'playing' | 'finished'
  };

  // เริ่มต้นให้ลูกค้าคนแรกนั่งรอที่โต๊ะ 0 ทันที จะได้เริ่มเสิร์ฟได้เลยไม่ต้องรอว่าง
  spawnCustomerAtTable(session, 0);
  session.selectedTable = 0;

  return session;
}

export function isRushHour(session) {
  return session.remainingMs <= 15000 && session.remainingMs > 0;
}

export function spawnCustomerAtTable(session, tableIndex) {
  const table = session.tables[tableIndex];
  if (!table || table.status !== 'empty') return false;
  const word = nextWordFromPool(session);
  const customer = pickCustomer(session);
  table.status = 'waiting';
  table.customer = customer;
  table.word = word;
  table.choices = buildChoices(word);
  table.maxPatienceMs = session.maxPatienceMs;
  table.patienceMs = session.maxPatienceMs;
  table.tipAmount = 0;
  table.angryFlashMs = 0;
  if (session.selectedTable === -1) {
    session.selectedTable = tableIndex;
  }
  return true;
}

export function selectTable(session, tableIndex) {
  const table = session.tables[tableIndex];
  if (!table || table.status !== 'waiting') return false;
  session.selectedTable = tableIndex;
  return true;
}

function autoSelectNextWaiting(session) {
  // เลือกโต๊ะที่รออยู่และหลอดอารมณ์เหลือน้อยสุดอัตโนมัติ (ช่วยให้นิ้วเล่นบนมือถือลื่นมาก!)
  let bestIdx = -1;
  let lowestPatience = Infinity;
  for (const t of session.tables) {
    if (t.status === 'waiting' && t.patienceMs < lowestPatience) {
      lowestPatience = t.patienceMs;
      bestIdx = t.index;
    }
  }
  session.selectedTable = bestIdx;
}

export function serveSelectedTable(session, selectedAnswer) {
  if (session.state !== 'playing') return { ok: false, reason: 'ร้านปิดแล้ว' };
  const table = session.tables[session.selectedTable];
  if (!table || table.status !== 'waiting') return { ok: false, reason: 'กรุณาแตะเลือกโต๊ะลูกค้าก่อน' };

  const word = table.word;
  const customer = table.customer;
  const expected = sanitizeChoiceText(word.thai);
  const isCorrect = selectedAnswer === expected || selectedAnswer === word.thai;
  const rush = isRushHour(session);

  if (isCorrect) {
    session.streak += 1;
    session.maxStreak = Math.max(session.maxStreak, session.streak);
    session.servedOrders += 1;

    const baseTip = 5 + session.bonuses.extraTipPerDish;
    const vipMult = customer.isVip ? 3 : 1;
    const rushMult = rush ? 2 : 1;
    const tipAmount = Math.round(baseTip * vipMult * rushMult * session.difficulty.tipMultiplier);

    const pointsEarned = (100 + (session.streak - 1) * 20) * (rush ? 2 : 1) * (customer.isVip ? 2 : 1);
    session.score += pointsEarned;

    if (customer?.id) {
      session.servedCustomers[customer.id] = (session.servedCustomers[customer.id] || 0) + 1;
    }

    session.history.push({
      word,
      selectedAnswer,
      correct: true,
      timedOut: false,
      pointsEarned,
      coinsGained: tipAmount,
      customerId: customer?.id ?? null,
      isVip: Boolean(customer?.isVip),
    });

    // เปลี่ยนสถานะโต๊ะเป็นวางเหรียญทิปรอแตะเก็บตัง (ฟีล Diner Dash!)
    table.status = 'tip';
    table.tipAmount = tipAmount;
    table.word = null;
    table.choices = [];
    session.coinsOnTables += tipAmount;

    autoSelectNextWaiting(session);

    return {
      ok: true,
      correct: true,
      tableIndex: table.index,
      tipAmount,
      pointsEarned,
      isVip: Boolean(customer?.isVip),
      isRushHour: rush,
      streak: session.streak,
      correctAnswer: word.thai,
    };
  }

  // ตอบผิด: คอมโบหลุด + ลูกค้าหน้ามุ่ย หลอดอารมณ์ลด 25%
  session.streak = 0;
  table.patienceMs = Math.max(500, table.patienceMs - Math.round(table.maxPatienceMs * 0.25));
  table.angryFlashMs = 600;

  session.history.push({
    word,
    selectedAnswer,
    correct: false,
    timedOut: false,
    pointsEarned: 0,
    coinsGained: 0,
    customerId: customer?.id ?? null,
    isVip: Boolean(customer?.isVip),
  });

  return {
    ok: true,
    correct: false,
    tableIndex: table.index,
    tipAmount: 0,
    pointsEarned: 0,
    isVip: Boolean(customer?.isVip),
    isRushHour: rush,
    streak: 0,
    correctAnswer: word.thai,
  };
}

export function collectTip(session, tableIndex) {
  const table = session.tables[tableIndex];
  if (!table || table.status !== 'tip') return { ok: false, amount: 0 };

  const amount = table.tipAmount;
  session.coinsCollected += amount;
  session.coinsOnTables = Math.max(0, session.coinsOnTables - amount);

  table.status = 'empty';
  table.customer = null;
  table.tipAmount = 0;
  table.patienceMs = 0;

  return { ok: true, amount, tableIndex };
}

export function tickDashSession(session, deltaMs) {
  if (session.state !== 'playing') return { finished: true, leftTables: [], spawnedTables: [] };

  const leftTables = [];
  const spawnedTables = [];

  session.remainingMs = Math.max(0, session.remainingMs - deltaMs);

  // ลดหลอดอารมณ์ลูกค้าที่รออยู่ทุกโต๊ะ
  for (const t of session.tables) {
    if (t.angryFlashMs > 0) t.angryFlashMs = Math.max(0, t.angryFlashMs - deltaMs);
    if (t.status !== 'waiting') continue;

    t.patienceMs -= deltaMs;
    if (t.patienceMs <= 0) {
      // ลูกค้าหนีออกจากร้าน!
      session.missedCustomers += 1;
      session.streak = 0;
      if (t.word) {
        session.history.push({
          word: t.word,
          selectedAnswer: null,
          correct: false,
          timedOut: true,
          pointsEarned: 0,
          coinsGained: 0,
          customerId: t.customer?.id ?? null,
          isVip: Boolean(t.customer?.isVip),
        });
      }
      t.status = 'empty';
      t.customer = null;
      t.word = null;
      t.choices = [];
      t.patienceMs = 0;
      leftTables.push(t.index);
      if (session.selectedTable === t.index) {
        autoSelectNextWaiting(session);
      }
    }
  }

  // เรียกลูกค้าใหม่เข้านั่งโต๊ะว่าง
  const rushFactor = isRushHour(session) ? 0.65 : 1;
  session.spawnCooldownMs -= deltaMs;
  if (session.spawnCooldownMs <= 0 && session.remainingMs > 2000) {
    const emptyTables = session.tables.filter((t) => t.status === 'empty');
    if (emptyTables.length > 0) {
      const target = emptyTables[Math.floor(session.random() * emptyTables.length) % emptyTables.length];
      if (spawnCustomerAtTable(session, target.index)) {
        spawnedTables.push(target.index);
      }
    }
    session.spawnCooldownMs = Math.round(session.spawnIntervalMs * rushFactor);
  }

  // หมดเวลาเปิดร้าน -> เก็บทิปที่ยังค้างบนโต๊ะให้อัตโนมัติตอนปิดร้าน!
  if (session.remainingMs <= 0) {
    for (const t of session.tables) {
      if (t.status === 'tip') {
        collectTip(session, t.index);
      }
    }
    session.state = 'finished';
    return { finished: true, leftTables, spawnedTables };
  }

  return { finished: false, leftTables, spawnedTables };
}

export function getDashSummary(session) {
  const totalAttempts = session.history.length;
  const correctCount = session.history.filter((h) => h.correct).length;
  const accuracy = totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : 0;
  const missedWords = session.history.filter((h) => !h.correct).map((h) => h.word);

  const [g1, g2, g3] = session.goals;
  const coinsEarned = session.coinsCollected;
  let stars = 0;
  if (coinsEarned >= g3) stars = 3;
  else if (coinsEarned >= g2) stars = 2;
  else if (coinsEarned >= g1) stars = 1;

  return {
    day: session.dayConfig.day,
    dayId: session.dayConfig.id,
    dayTitle: session.dayConfig.title,
    difficultyId: session.difficulty.id,
    goals: session.goals,
    score: session.score,
    coinsEarned,
    stars,
    passed: stars >= 1,
    servedOrders: session.servedOrders,
    missedCustomers: session.missedCustomers,
    accuracy,
    maxStreak: session.maxStreak,
    servedCustomers: { ...session.servedCustomers },
    missedWords,
    history: session.history,
  };
}
