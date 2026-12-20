// Animal Cafe Dash v2 — GameHouse-style 1->2->3 Table Diner Dash Engine + 12-Day Story Campaign
// Pure logic (no DOM / Firebase deps) — 100% unit-testable

import { shuffleArray } from './vocab-data.js';
import { sanitizeChoiceText } from './cafe-engine.js';
import { REGULAR_CUSTOMERS, VIP_CUSTOMERS } from './cafe-meta.js';

export const MENU_ICONS = ['☕', '🥐', '🧁', '🍓', '🍵', '🍰', '🧋', '🥞'];
export const SPEEDY_CLEAN_MS = 2500;
export const SPEEDY_CLEAN_BONUS = 1;
export const NEW_STAR_BONUS_COINS = 15;

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: '🌱 ง่าย',
    desc: 'ลูกค้ารอนานขึ้น (+6 วิ) เดินเข้าช้า เหมาะสำหรับเริ่มต้น',
    patienceBonusSec: 6,
    spawnIntervalMultiplier: 1.4,
    wrongPenaltyRatio: 0.15,
    tipMultiplier: 1.0,
    goalMultiplier: 0.75,
  },
  medium: {
    id: 'medium',
    label: '⚡ กลาง',
    desc: 'จังหวะ Diner Dash มาตรฐาน กำลังสนุกตื่นเต้น',
    patienceBonusSec: 0,
    spawnIntervalMultiplier: 1.0,
    wrongPenaltyRatio: 0.25,
    tipMultiplier: 1.0,
    goalMultiplier: 1.0,
  },
  hard: {
    id: 'hard',
    label: '🔥 ยาก',
    desc: 'ลูกค้าใจร้อนและเข้ารัว แต่รับโบนัสทิป ×1.5!',
    patienceBonusSec: -2.5,
    spawnIntervalMultiplier: 0.8,
    wrongPenaltyRatio: 0.3,
    tipMultiplier: 1.5,
    goalMultiplier: 1.25,
  },
};

export const CAFE_UPGRADES = [
  {
    id: 'coffee',
    name: 'เครื่องชงกาแฟพรีเมียม',
    icon: '☕',
    maxLevel: 3,
    costs: [60, 110, 160],
    descPerLevel: ['ทิป +2 🪙 ทุกจาน', 'ทิป +4 🪙 ทุกจาน', 'ทิป +6 🪙 ทุกจาน'],
  },
  {
    id: 'chair',
    name: 'เก้าอี้นุ่มสบาย',
    icon: '🛋️',
    maxLevel: 3,
    costs: [50, 100, 150],
    descPerLevel: ['ลูกค้ารอนานขึ้น +2 วิ', 'ลูกค้ารอนานขึ้น +4 วิ', 'ลูกค้ารอนานขึ้น +6 วิ'],
  },
  {
    id: 'bell',
    name: 'กระดิ่งเรียก VIP',
    icon: '🛎️',
    maxLevel: 3,
    costs: [70, 130, 180],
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
    storyText: 'เย้! Animal Cafe เปิดวันแรกแล้ว เริ่มจาก 1 โต๊ะก่อนนะ อ่านศัพท์ เสิร์ฟจาน แล้วแตะเก็บทิปบนโต๊ะได้เลย!',
    tables: 1,
    durationSec: 50,
    basePatienceSec: 18.0,
    spawnIntervalSec: 2.0,
    vipChance: 0.08,
    goals: [25, 45, 65],
  },
  {
    day: 2,
    id: 'd2',
    chapter: 1,
    title: 'กลิ่นกาแฟเรียกเพื่อน',
    storySpeaker: '🐱 น้องแมว ส้มจี๊ด',
    storyText: 'เมี๊ยว~ กลิ่นกาแฟหอมมาก! วันนี้เริ่มมีแขก VIP แวะมาด้วยนะ รีบแตะเก็บทิปไวๆ จะได้โบนัสเพิ่มด้วย!',
    tables: 1,
    durationSec: 55,
    basePatienceSec: 16.0,
    spawnIntervalSec: 1.8,
    vipChance: 0.15,
    goals: [35, 55, 80],
  },
  {
    day: 3,
    id: 'd3',
    chapter: 1,
    title: 'ขยายร้าน 2 โต๊ะแล้ว!',
    storySpeaker: '🐻 คุณหมี โบโบ้',
    storyText: 'ว้าว ร้านมี 2 โต๊ะแล้วครับ! แตะสลับโต๊ะที่หลอดใกล้ส้มก่อนได้เลย ไม่ต้องรีบ ค่อยๆ อ่านนะ!',
    tables: 2,
    durationSec: 60,
    basePatienceSec: 16.0,
    spawnIntervalSec: 5.0,
    vipChance: 0.15,
    goals: [45, 70, 95],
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
    basePatienceSec: 14.5,
    spawnIntervalSec: 4.2,
    vipChance: 0.25,
    goals: [55, 85, 115],
  },
  {
    day: 5,
    id: 'd5',
    chapter: 2,
    title: 'เช้าวันจันทร์สุดคึกคัก',
    storySpeaker: '🐰 น้องหยก',
    storyText: 'ลูกค้าติดใจร้านเรามาก! ลองเอาเหรียญไปอัปเกรดเครื่องชงกาแฟหรือเก้าอี้นุ่มๆ ในร้านค้าดูนะ!',
    tables: 2,
    durationSec: 65,
    basePatienceSec: 14.0,
    spawnIntervalSec: 3.8,
    vipChance: 0.2,
    goals: [65, 100, 135],
  },
  {
    day: 6,
    id: 'd6',
    chapter: 2,
    title: 'บ่ายวันหยุดสายคอมโบ',
    storySpeaker: '🐶 น้องหมา ช็อกโก้',
    storyText: 'โฮ่งๆ! เสิร์ฟถูกต่อเนื่อง 3x / 6x / 9x จะได้โบนัสเหรียญทิปเพิ่มทุกจานเลยนะ!',
    tables: 2,
    durationSec: 70,
    basePatienceSec: 13.0,
    spawnIntervalSec: 3.4,
    vipChance: 0.22,
    goals: [75, 115, 155],
  },
  {
    day: 7,
    id: 'd7',
    chapter: 2,
    title: 'ขยายร้าน 3 โต๊ะเต็มรูปแบบ!',
    storySpeaker: '🦉 ดร.ฮูก',
    storyText: 'ยินดีด้วย! ร้านเราเปิดครบ 3 โต๊ะแล้ว อย่าลืมสังเกตสีหน้าลูกค้า (😊→😓→💢) เพื่อเลือกเสิร์ฟโต๊ะด่วนก่อน!',
    tables: 3,
    durationSec: 75,
    basePatienceSec: 14.0,
    spawnIntervalSec: 4.0,
    vipChance: 0.25,
    goals: [85, 130, 175],
  },
  {
    day: 8,
    id: 'd8',
    chapter: 2,
    title: 'ค่ำคืนแห่งยูนิคอร์น',
    storySpeaker: '🦄 ยูนิคอร์น ลูน่า',
    storyText: 'วิ้งๆ~ คืนนี้ลูน่าชวนเพื่อน VIP มาเที่ยวร้านด้วยนะ 15 วินาทีสุดท้ายคือ Rush Hour ทิปคูณสอง!',
    tables: 3,
    durationSec: 75,
    basePatienceSec: 13.0,
    spawnIntervalSec: 3.5,
    vipChance: 0.3,
    goals: [100, 150, 200],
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
    basePatienceSec: 12.5,
    spawnIntervalSec: 3.2,
    vipChance: 0.3,
    goals: [115, 170, 225],
  },
  {
    day: 10,
    id: 'd10',
    chapter: 3,
    title: 'มังกรน้อยบุกคาเฟ่!',
    storySpeaker: '🐉 มังกรน้อย พัพฟ์',
    storyText: 'ฟู่~ ได้ยินว่าร้านนี้เก่งภาษาอังกฤษที่สุดในอาณาจักร ขอทดสอบหน่อยนะ!',
    tables: 3,
    durationSec: 80,
    basePatienceSec: 12.0,
    spawnIntervalSec: 2.9,
    vipChance: 0.34,
    goals: [130, 190, 255],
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
    basePatienceSec: 11.5,
    spawnIntervalSec: 2.7,
    vipChance: 0.36,
    goals: [145, 210, 285],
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
    basePatienceSec: 11.0,
    spawnIntervalSec: 2.5,
    vipChance: 0.42,
    goals: [160, 235, 320],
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

export function calculateComboTipBonus(streak) {
  if (streak >= 9) return 3;
  if (streak >= 6) return 2;
  if (streak >= 3) return 1;
  return 0;
}

export function calculateNewStarBonus(prevBestStars = 0, newStars = 0) {
  const gained = Math.max(0, Math.min(3, newStars) - Math.max(0, prevBestStars));
  return gained * NEW_STAR_BONUS_COINS;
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
  const activeWordIds = new Set(
    session.tables.filter((t) => t.status === 'waiting' && t.word).map((t) => t.word.id),
  );

  for (let tries = 0; tries < 6; tries++) {
    if (session.wordCursor >= session.wordQueue.length) {
      session.wordQueue = shuffleArray([...session.wordPool]);
      session.wordCursor = 0;
    }
    const candidate = session.wordQueue[session.wordCursor++];
    if (!activeWordIds.has(candidate.id) || session.wordPool.length <= activeWordIds.size) {
      return candidate;
    }
  }
  return session.wordPool[0];
}

function requeueMissedWord(session, word) {
  if (!word) return;
  // แทรกคำที่ตอบผิดกลับเข้าคิวห่างออกไป 3–5 ออเดอร์เพื่อฝึกจำซ้ำในรอบเดียวกัน
  const insertAt = Math.min(session.wordQueue.length, session.wordCursor + 3 + Math.floor(session.random() * 3));
  session.wordQueue.splice(insertAt, 0, word);
}

function pickCustomer(session) {
  const activeCustomerIds = new Set(
    session.tables.filter((t) => t.customer).map((t) => t.customer.id),
  );
  const vipProb = Math.min(0.75, session.vipChance + session.bonuses.extraVipChance);
  const pool = session.random() < vipProb ? VIP_CUSTOMERS : REGULAR_CUSTOMERS;
  const available = pool.filter((c) => !activeCustomerIds.has(c.id));
  const list = available.length > 0 ? available : pool;
  const idx = Math.floor(session.random() * list.length) % list.length;
  return list[idx];
}

function pickMenuIcon(session) {
  const idx = Math.floor(session.random() * MENU_ICONS.length) % MENU_ICONS.length;
  return MENU_ICONS[idx];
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
    6500,
    Math.round((dayConfig.basePatienceSec + diff.patienceBonusSec + bonuses.extraPatienceSec) * 1000),
  );
  const spawnIntervalMs = Math.max(
    1400,
    Math.round(dayConfig.spawnIntervalSec * diff.spawnIntervalMultiplier * 1000),
  );

  const tables = Array.from({ length: dayConfig.tables }, (_, i) => ({
    index: i,
    status: 'empty', // 'empty' | 'waiting' | 'leaving'
    customer: null,
    menuIcon: '☕',
    word: null,
    choices: [],
    wrongChoices: [],
    hadWrongAttempt: false,
    patienceMs: 0,
    maxPatienceMs,
    tipAmount: 0,
    tipAgeMs: 0,
    leaveReason: null, // 'happy' | 'angry'
    leaveTimerMs: 0,
    spawnSeq: 0,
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
    // เว้นระยะให้ลูกค้าคนที่ 2 เข้าอย่างนุ่มนวล ไม่ทะลักพร้อมคนที่ 1 ทันที
    spawnCooldownMs: Math.round(spawnIntervalMs * 0.85),
    vipChance: dayConfig.vipChance,
    score: 0,
    coinsCollected: 0,
    coinsOnTables: 0,
    speedyBonuses: 0,
    streak: 0,
    maxStreak: 0,
    servedOrders: 0,
    missedCustomers: 0,
    servedCustomers: {},
    history: [],
    paused: false,
    state: 'playing', // 'playing' | 'finished'
  };

  // เริ่มต้นให้ลูกค้าคนแรกนั่งรอที่โต๊ะ 0 ทันที
  spawnCustomerAtTable(session, 0);
  session.selectedTable = 0;

  return session;
}

export function setPaused(session, paused) {
  if (!session || session.state !== 'playing') return;
  session.paused = Boolean(paused);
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
  table.menuIcon = pickMenuIcon(session);
  table.word = word;
  table.choices = buildChoices(word);
  table.wrongChoices = [];
  table.hadWrongAttempt = false;
  table.maxPatienceMs = session.maxPatienceMs;
  table.patienceMs = session.maxPatienceMs;
  table.tipAmount = 0;
  table.tipAgeMs = 0;
  table.leaveReason = null;
  table.leaveTimerMs = 0;
  table.spawnSeq += 1;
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
  if (session.state !== 'playing' || session.paused) return { ok: false, reason: 'เกมหยุดอยู่' };
  const table = session.tables[session.selectedTable];
  if (!table || table.status !== 'waiting') return { ok: false, reason: 'กรุณาแตะเลือกโต๊ะลูกค้าก่อน' };
  if (table.wrongChoices.includes(selectedAnswer)) {
    return { ok: false, reason: 'เลือกคำตอบนี้ไปแล้ว' };
  }

  const word = table.word;
  const customer = table.customer;
  const expected = sanitizeChoiceText(word.thai);
  const isCorrect = selectedAnswer === expected || selectedAnswer === word.thai;
  const rush = isRushHour(session);

  if (isCorrect) {
    session.streak += 1;
    session.maxStreak = Math.max(session.maxStreak, session.streak);
    session.servedOrders += 1;

    const comboBonus = calculateComboTipBonus(session.streak);
    const baseTip = 5 + session.bonuses.extraTipPerDish + comboBonus;
    const vipMult = customer.isVip ? 3 : 1;
    const rushMult = rush ? 2 : 1;
    const tipAmount = Math.round(baseTip * vipMult * rushMult * session.difficulty.tipMultiplier);

    const pointsEarned = (100 + (session.streak - 1) * 20) * (rush ? 2 : 1) * (customer.isVip ? 2 : 1);
    session.score += pointsEarned;

    if (customer?.id) {
      session.servedCustomers[customer.id] = (session.servedCustomers[customer.id] || 0) + 1;
    }

    // บันทึกผลสำหรับสถิติการเรียน: ถ้าเคยตอบผิดไปแล้วบนโต๊ะนี้ จะถูกบันทึกว่าพลาดตั้งแต่ตอนตอบผิดแล้ว
    // ถ้าตอบถูกตั้งแต่ครั้งแรกจึงบันทึกเป็นถูก (1 ออเดอร์ = 1 ผลลัพธ์ เที่ยงตรงสำหรับ Parent Report)
    if (!table.hadWrongAttempt) {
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
    }

    // เก็บเหรียญทิปอัตโนมัติทันที + แสดงแอนิเมชันลูกค้ายิ้มเดินออกจากโต๊ะ
    session.coinsCollected += tipAmount;
    table.status = 'leaving';
    table.leaveReason = 'happy';
    table.leaveTimerMs = 650;
    table.tipAmount = tipAmount;
    table.tipAgeMs = 0;
    table.word = null;
    table.choices = [];
    table.wrongChoices = [];

    // โหมด 1 โต๊ะ: ให้ลูกค้าคนถัดไปเดินเข้าต่อทันทีหลังลูกค้าคนเก่าออกโต๊ะ
    if (session.tables.length === 1 && session.spawnCooldownMs > 750) {
      session.spawnCooldownMs = 750;
    }

    autoSelectNextWaiting(session);

    return {
      ok: true,
      correct: true,
      tableIndex: table.index,
      tipAmount,
      comboBonus,
      pointsEarned,
      isVip: Boolean(customer?.isVip),
      isRushHour: rush,
      streak: session.streak,
      correctAnswer: word.thai,
    };
  }

  // ตอบผิด: คอมโบหลุด + ลูกค้าหน้ามุ่ย ลดหลอดตามความยาก + ปิดปุ่มนี้ไม่ให้กดซ้ำ
  session.streak = 0;
  table.wrongChoices.push(selectedAnswer);
  const penalty = Math.round(table.maxPatienceMs * session.difficulty.wrongPenaltyRatio);
  table.patienceMs = Math.max(800, table.patienceMs - penalty);
  table.angryFlashMs = 600;

  if (!table.hadWrongAttempt) {
    table.hadWrongAttempt = true;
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
    requeueMissedWord(session, word);
  }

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

export function collectTip(session, tableIndex, { auto = false } = {}) {
  const table = session.tables[tableIndex];
  if (!table || table.status !== 'tip') return { ok: false, amount: 0, speedy: false };

  const speedy = !auto && table.tipAgeMs <= SPEEDY_CLEAN_MS;
  const amount = table.tipAmount + (speedy ? SPEEDY_CLEAN_BONUS : 0);
  session.coinsCollected += amount;
  session.coinsOnTables = Math.max(0, session.coinsOnTables - table.tipAmount);
  if (speedy) session.speedyBonuses += 1;

  table.status = 'empty';
  table.customer = null;
  table.tipAmount = 0;
  table.tipAgeMs = 0;
  table.patienceMs = 0;

  // ถ้าเป็นโหมด 1 โต๊ะ ให้ลูกค้าคนต่อไปเข้าไวขึ้นหลังเก็บตังเรียบร้อย
  if (session.tables.length === 1 && session.spawnCooldownMs > 600) {
    session.spawnCooldownMs = 600;
  }

  return { ok: true, amount, speedy, tableIndex };
}

export function tickDashSession(session, deltaMs) {
  if (session.state !== 'playing') return { finished: true, leftTables: [], spawnedTables: [] };
  if (session.paused) return { finished: false, leftTables: [], spawnedTables: [] };

  const leftTables = [];
  const spawnedTables = [];

  session.remainingMs = Math.max(0, session.remainingMs - deltaMs);

  for (const t of session.tables) {
    if (t.angryFlashMs > 0) t.angryFlashMs = Math.max(0, t.angryFlashMs - deltaMs);
    if (t.status === 'leaving') {
      t.leaveTimerMs -= deltaMs;
      if (t.leaveTimerMs <= 0) {
        t.status = 'empty';
        t.customer = null;
        t.tipAmount = 0;
        t.leaveReason = null;
        t.leaveTimerMs = 0;
        t.patienceMs = 0;
      }
      continue;
    }
    if (t.status === 'tip') {
      t.tipAgeMs += deltaMs;
      continue;
    }
    if (t.status !== 'waiting') continue;

    t.patienceMs -= deltaMs;
    if (t.patienceMs <= 0) {
      // ลูกค้าหนีออกจากร้าน (ไม่นับเป็น wrongCount ใน submissions เพื่อไม่ให้รายงานผู้ปกครองบิดเบือน)
      session.missedCustomers += 1;
      session.streak = 0;
      t.status = 'leaving';
      t.leaveReason = 'angry';
      t.leaveTimerMs = 550;
      t.word = null;
      t.choices = [];
      t.wrongChoices = [];
      t.patienceMs = 0;
      leftTables.push(t.index);
      if (session.selectedTable === t.index) {
        autoSelectNextWaiting(session);
      }
    }
  }

  // เรียกลูกค้าใหม่เข้านั่งโต๊ะว่าง
  const rushFactor = isRushHour(session) ? 0.7 : 1;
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

  // หมดเวลาเปิดร้าน -> เก็บทิปที่ยังค้างบนโต๊ะให้อัตโนมัติตอนปิดร้าน
  if (session.remainingMs <= 0) {
    for (const t of session.tables) {
      if (t.status === 'tip') {
        collectTip(session, t.index, { auto: true });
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
    speedyBonuses: session.speedyBonuses,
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
