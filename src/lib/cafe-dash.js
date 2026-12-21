// Animal Cafe Dash v3 — 4 CEFR Seasons (A1 -> A2 -> B1 -> B2) x 20 Days = 80 GameHouse Stages
// Pure logic (no DOM / Firebase deps) — 100% unit-testable

import { shuffleArray } from './vocab-data.js';
import { sanitizeChoiceText } from './cafe-engine.js';
import { REGULAR_CUSTOMERS, VIP_CUSTOMERS } from './cafe-meta.js';

export const MENU_ICONS = ['☕', '🥐', '🧁', '🍓', '🍵', '🍰', '🧋', '🥞'];
export const SPEEDY_CLEAN_MS = 2500;
export const SPEEDY_CLEAN_BONUS = 1;
export const NEW_STAR_BONUS_COINS = 15;
export const DAYS_PER_SEASON = 50;
export const MAX_STARS_PER_SEASON = DAYS_PER_SEASON * 3; // 150 stars per season, 600 total!
export const QUEUE_PREVIEW_SIZE = 3;
export const ENDLESS_WAVE_SIZE = 10;
export const ENDLESS_MAX_LIVES = 3;
export const VIP_WRONG_PENALTY_RATIO = 0.08;

export const CAFE_SEASONS = [
  {
    id: 'A1',
    order: 1,
    icon: '🌱',
    title: 'รอบที่ 1: คาเฟ่เริ่มต้น',
    badge: 'คำศัพท์ A1',
    desc: 'เปิดร้านรับลูกค้าชุดแรกด้วยคำศัพท์พื้นฐาน A1 (20 ด่าน)',
    tipMultiplier: 1.0,
    goalMultiplier: 1.0,
    patienceOffsetSec: 0,
    themeClass: 'season-a1',
  },
  {
    id: 'A2',
    order: 2,
    icon: '☕',
    title: 'รอบที่ 2: คาเฟ่ยอดนิยม',
    badge: 'คำศัพท์ A2',
    desc: 'ปลดล็อกเมื่อผ่านเกาะ A1 ในโหมดตะลุยด่านไวยากรณ์ · ทิป ×1.2!',
    tipMultiplier: 1.2,
    goalMultiplier: 1.15,
    patienceOffsetSec: -0.5,
    themeClass: 'season-a2',
  },
  {
    id: 'B1',
    order: 3,
    icon: '🌸',
    title: 'รอบที่ 3: คาเฟ่มาสเตอร์',
    badge: 'คำศัพท์ B1',
    desc: 'ปลดล็อกเมื่อเปิดระดับ B1 ในโหมดตะลุยด่านไวยากรณ์ · ทิป ×1.4!',
    tipMultiplier: 1.4,
    goalMultiplier: 1.3,
    patienceOffsetSec: -1.0,
    themeClass: 'season-b1',
  },
  {
    id: 'B2',
    order: 4,
    icon: '👑',
    title: 'รอบที่ 4: ตำนานจักรพรรดิ',
    badge: 'คำศัพท์ B2',
    desc: 'ปลดล็อกเมื่อเปิดระดับ B2 ในโหมดตะลุยด่านไวยากรณ์ · ทิป ×1.6!',
    tipMultiplier: 1.6,
    goalMultiplier: 1.45,
    patienceOffsetSec: -1.5,
    themeClass: 'season-b2',
  },
];

export const SEASON_IDS = CAFE_SEASONS.map((s) => s.id);

export const DIFFICULTIES = {
  easy: { id: 'easy', label: '🌱 ง่าย', patienceBonusSec: 6, spawnIntervalMultiplier: 1.4, wrongPenaltyRatio: 0.15, tipMultiplier: 1.0, goalMultiplier: 0.75 },
  medium: { id: 'medium', label: '⚡ มาตรฐาน', patienceBonusSec: 0, spawnIntervalMultiplier: 1.0, wrongPenaltyRatio: 0.22, tipMultiplier: 1.0, goalMultiplier: 1.0 },
  hard: { id: 'hard', label: '🔥 ยาก', patienceBonusSec: -2.5, spawnIntervalMultiplier: 0.8, wrongPenaltyRatio: 0.3, tipMultiplier: 1.5, goalMultiplier: 1.25 },
};

export const CAFE_UPGRADES = [
  {
    id: 'coffee',
    name: 'เครื่องชงกาแฟพรีเมียม',
    icon: '☕',
    maxLevel: 5,
    costs: [60, 110, 180, 380, 750],
    descPerLevel: [
      'ทิป +2 🪙 ทุกจาน',
      'ทิป +4 🪙 ทุกจาน',
      'ทิป +6 🪙 ทุกจาน',
      'ทิป +9 🪙 ทุกจาน (ระดับมาสเตอร์)',
      'ทิป +12 🪙 ทุกจาน (ระดับตำนาน!)',
    ],
  },
  {
    id: 'chair',
    name: 'เก้าอี้นุ่มสบาย',
    icon: '🛋️',
    maxLevel: 5,
    costs: [50, 100, 160, 340, 680],
    descPerLevel: [
      'ลูกค้ารอนานขึ้น +2 วิ',
      'ลูกค้ารอนานขึ้น +4 วิ',
      'ลูกค้ารอนานขึ้น +6 วิ',
      'ลูกค้ารอนานขึ้น +8 วิ (โซฟาหรู)',
      'ลูกค้ารอนานขึ้น +10 วิ (เก้าอี้จักรพรรดิ!)',
    ],
  },
  {
    id: 'bell',
    name: 'กระดิ่งเรียก VIP',
    icon: '🛎️',
    maxLevel: 5,
    costs: [70, 130, 220, 420, 850],
    descPerLevel: [
      'โอกาสเจอ VIP +10%',
      'โอกาสเจอ VIP +20%',
      'โอกาสเจอ VIP +30%',
      'โอกาสเจอ VIP +38% (กระดิ่งทอง)',
      'โอกาสเจอ VIP +45% (กระดิ่งเพชร!)',
    ],
  },
];

export const CAMPAIGN_CHAPTERS = [
  { id: 1, title: 'บทที่ 1: คาเฟ่เปิดใหม่ในสวน', icon: '🌱', color: 'emerald', days: [1, 2, 3, 4, 5] },
  { id: 2, title: 'บทที่ 2: คาเฟ่ยอดฮิตประจำเมือง', icon: '☕', color: 'amber', days: [6, 7, 8, 9, 10] },
  { id: 3, title: 'บทที่ 3: เทศกาลซากุระ & ขนมหวาน', icon: '🌸', color: 'pink', days: [11, 12, 13, 14, 15] },
  { id: 4, title: 'บทที่ 4: คาเฟ่ริมทะเลฤดูร้อน', icon: '🏖️', color: 'sky', days: [16, 17, 18, 19, 20] },
  { id: 5, title: 'บทที่ 5: ฤดูใบไม้ร่วง & โกโก้อุ่น', icon: '🍂', color: 'amber', days: [21, 22, 23, 24, 25] },
  { id: 6, title: 'บทที่ 6: ปาร์ตี้หิมะขั้วโลก', icon: '❄️', color: 'sky', days: [26, 27, 28, 29, 30] },
  { id: 7, title: 'บทที่ 7: งานวัดแสงไฟคาร์นิวัล', icon: '🎪', color: 'pink', days: [31, 32, 33, 34, 35] },
  { id: 8, title: 'บทที่ 8: คาเฟ่ลอยฟ้าใต้แสงดาว', icon: '🌌', color: 'violet', days: [36, 37, 38, 39, 40] },
  { id: 9, title: 'บทที่ 9: ปราสาทขนมหวานในฝัน', icon: '🏰', color: 'emerald', days: [41, 42, 43, 44, 45] },
  { id: 10, title: 'บทที่ 10: ตำนานจักรพรรดิคาเฟ่', icon: '👑', color: 'violet', days: [46, 47, 48, 49, 50] },
];

const EXTRA_CHAPTER_STORIES = [
  // Ch 5 (Days 21-25)
  ['ใบไม้เปลี่ยนสีหน้าร้าน', '🐨 น้องโคอาล่า มัทฉะ', 'ลมหนาวมาแล้ว ขอชาเขียวอุ่นๆ กับคำศัพท์สนุกๆ หน่อยนะ!'],
  ['โกโก้มาร์ชเมลโลว์ร้อน', '🐹 น้องแฮมสเตอร์ โมจิ', 'จี๊ดๆ! คุกกี้อุ่นๆ กับโกโก้เข้ากันสุดๆ เลยครับ!'],
  ['ฝนตกพรำกับเพลงเบาๆ', '🐸 น้องกบ เคโระ', 'อ๊บๆ! วันฝนตกแบบนี้ลูกค้าเข้ามาหลบฝนเต็มร้านเลย!'],
  ['เทศกาลฟักทองและพาย', '🦝 น้องแรคคูน ร็อกกี้', 'กลิ่นพายฟักทองหอมมาก รีบเสิร์ฟก่อนลูกค้าหิวนะ!'],
  ['บอส: ชิมขนมเชฟนากน้อย 🦦', '🦦 เชฟนากน้อย โคโค่', 'บอสบทที่ 5! ผมมาท้าชิมฝีมือบาริสต้า ทายศัพท์ VIP ถูกทิป ×3!'],
  // Ch 6 (Days 26-30)
  ['หิมะแรกที่หน้าต่างร้าน', '🐧 กัปตันเพนกวิน โมจิ', 'เย็นฉ่ำ! ฤดูหนาวมาถึงแล้ว มาเสิร์ฟกาแฟร้อนให้ลูกค้ากัน!'],
  ['ตุ๊กตาหิมะหน้าร้าน', '🐻 คุณหมี โบโบ้', 'ลูกค้ามาถ่ายรูปกับตุ๊กตาหิมะแล้วแวะเข้ามาสั่งเพียบเลย!'],
  ['ช็อกโกแลตร้อนสูตรลับ', '🐰 น้องกระต่าย ปุ๊กปิ๊ก', 'สูตรลับช็อกโกแลตเข้มข้น เสิร์ฟติดกันรับโบนัสคอมโบ!'],
  ['คืนคริสต์มาสแสนอบอุ่น', '🐶 น้องหมา ช็อกโก้', 'โฮ่งๆ! คืนนี้แขก VIP แวะมาแจกของขวัญและทิปเพียบ!'],
  ['บอส: พายุหิมะกัปตันโมจิ ❄️', '🐧 กัปตันเพนกวิน โมจิ', 'บอสบทที่ 6! ขบวนเพื่อนจากขั้วโลกมาเยี่ยมร้านแล้ว ลุยเลย!'],
  // Ch 7 (Days 31-35)
  ['เปิดไฟคาร์นิวัลสุดคึกคัก', '🦆 คุณเป็ด ปุยฝ้าย', 'ก้าบๆ! งานวัดเริ่มแล้ว ลูกค้ามาต่อคิวหน้าร้านยาวเหยียดเลย!'],
  ['ป๊อปคอร์นคาราเมลหอมกรุ่น', '🐱 น้องแมว ส้มจี๊ด', 'เมี๊ยว~ กลิ่นคาราเมลลอยไปทั่วงานเลย เสิร์ฟให้ไวเลยนะ!'],
  ['ขบวนพาเหรดดนตรีสด', '🦥 คุณสลอธ ชิลชิล', 'แม้ผมจะเดินช้า แต่ลูกค้าคนอื่นหิวไวมากนะ สู้ๆ!'],
  ['พลุไฟยามค่ำคืน', '🦉 ดร.ฮูก', 'ช่วง 15 วินาทีสุดท้ายคือ Rush Hour ทิปคูณสอง อย่าพลาดนะ!'],
  ['บอส: แฟชั่นโชว์ฟลามิงโก้ 🦩', '🦩 คุณนายฟลามิงโก้ โรส', 'บอสบทที่ 7! เสิร์ฟให้เป๊ะสมระดับรันเวย์ รับทิป ×3 ไปเลยค่ะ!'],
  // Ch 8 (Days 36-40)
  ['บอลลูนคาเฟ่ขึ้นสู่ท้องฟ้า', '🐰 น้องหยก', 'ว้าว! ร้านเราลอยขึ้นฟ้ามาเปิดสาขากลางหมู่ดาวแล้ว!'],
  ['กาแฟละอองดาว', '🦄 ยูนิคอร์น ลูน่า', 'วิ้งๆ! เมนูละอองดาวขายดีมาก แขก VIP แวะมาเพียบเลย!'],
  ['ฝนดาวตกคืนนี้', '🐼 น้องแพนด้า เปาเปา', 'อธิษฐานขอให้ได้ 3 ดาวเต็มกันเถอะ~'],
  ['นักบินอวกาศแวะพัก', '🦊 คุณชายจิ้งจอก อาร์เธอร์', 'คืนนี้ลูกค้าคึกคักเป็นพิเศษ รักษาคอมโบไว้ให้ดีนะครับ!'],
  ['บอส: ราชาสิงโตแห่งหมู่ดาว 🦁', '🦁 ราชาสิงโต ลีโอ', 'บอสบทที่ 8! โฮก! เจ้าป่ามาทดสอบความไวของบาริสต้ามือหนึ่ง!'],
  // Ch 9 (Days 41-45)
  ['ประตูสู่ปราสาทขนมหวาน', '🐰 น้องหยก', 'เข้าสู่บทที่ 9 แล้ว! ปราสาทขนมหวานรอต้อนรับลูกค้าทั่วอาณาจักร!'],
  ['น้ำพุช็อกโกแลตยักษ์', '🐹 น้องแฮมสเตอร์ โมจิ', 'ลูกค้าหลั่งไหลมาไม่หยุด เก็บเหรียญไปซื้อของแรร์ในร้านค้ากัน!'],
  ['งานเต้นรำมาการอง', '🦩 คุณนายฟลามิงโก้ โรส', 'จังหวะเร็วขึ้นอีกนิดนะ เสิร์ฟให้คล่องมือเลยค่ะ!'],
  ['เชฟใหญ่จากทั่วโลก', '🦉 ดร.ฮูก', 'วันนี้แขกนักชิมระดับปรมาจารย์มารวมตัวกันเต็มร้านเลย!'],
  ['บอส: คู่หูยูนิคอร์น & มังกร 🐉', '🐉 มังกรน้อย พัพฟ์', 'บอสบทที่ 9! ฟู่~ ผมมากับลูน่า แจกทิป ×3 ไม่อั้น ลุยเลย!'],
  // Ch 10 (Days 46-50)
  ['อุ่นเครื่องสู่ตำนาน', '🐰 น้องหยก', 'บทสุดท้ายแล้ว! อีกแค่ 5 ด่านจะพิชิตตำนานจักรพรรดิคาเฟ่!'],
  ['ขบวนราชรถขนมหวาน', '🦁 ราชาสิงโต ลีโอ', 'แขกพิเศษมากันแน่นร้าน อย่าลืมอัปเกรดอุปกรณ์ให้เต็มนะ!'],
  ['มหกรรมกาแฟระดับโลก', '🦊 คุณชายจิ้งจอก อาร์เธอร์', 'ความไวระดับมาสเตอร์! โชว์ฝีมือคำศัพท์ให้ทุกคนทึ่งไปเลย!'],
  ['คืนก่อนวันงานเลี้ยงใหญ่', '🐳 วาฬน้อย บลูเบล', 'พรุ่งนี้คือด่านสุดท้ายแล้ว ซ้อมใหญ่ให้เต็มที่เลยนะ!'],
  ['บอสใหญ่: ตำนานจักรพรรดิคาเฟ่! 👑', '🐰 น้องหยก', 'ด่านที่ 50 สุดท้ายแล้ว! พิชิตด่านนี้เพื่อคว้าตำแหน่งจักรพรรดิคาเฟ่ตัวจริง!'],
];

export const CAMPAIGN_DAYS = [
  // บทที่ 1: คาเฟ่เปิดใหม่ในสวน (Day 1-5)
  { day: 1, id: 'd1', chapter: 1, title: 'วันแรกเปิดร้าน!', storySpeaker: '🐰 น้องหยก', storyText: 'เย้! Animal Cafe เปิดวันแรกแล้ว เริ่มจาก 1 โต๊ะสบายๆ อ่านศัพท์แล้วเสิร์ฟจานอร่อยให้เพื่อนสัตว์กันเถอะ!', tables: 1, durationSec: 50, basePatienceSec: 18.0, spawnIntervalSec: 2.0, vipChance: 0.08, goals: [25, 45, 65] },
  { day: 2, id: 'd2', chapter: 1, title: 'กลิ่นกาแฟเรียกเพื่อน', storySpeaker: '🐱 น้องแมว ส้มจี๊ด', storyText: 'เมี๊ยว~ กลิ่นกาแฟหอมมาก! วันนี้เริ่มมีแขก VIP แวะมาแจกทิป ×3 ด้วยนะ!', tables: 1, durationSec: 55, basePatienceSec: 17.0, spawnIntervalSec: 1.8, vipChance: 0.14, goals: [35, 55, 80] },
  { day: 3, id: 'd3', chapter: 1, title: 'ขยายร้าน 2 โต๊ะ!', storySpeaker: '🐻 คุณหมี โบโบ้', storyText: 'ว้าว ร้านมี 2 โต๊ะแล้วครับ! แตะสลับโต๊ะที่หลอดใกล้ส้มก่อนได้เลย ค่อยๆ อ่านนะ!', tables: 2, durationSec: 60, basePatienceSec: 16.5, spawnIntervalSec: 5.0, vipChance: 0.15, goals: [45, 70, 95] },
  { day: 4, id: 'd4', chapter: 1, title: 'เมนูเช้าแสนอร่อย', storySpeaker: '🐰 น้องกระต่าย ปุ๊กปิ๊ก', storyText: 'ช่วงเช้าลูกค้ามาเรื่อยๆ เลย เสิร์ฟถูกติดกัน 3x ขึ้นไปจะได้โบนัสเหรียญทิปเพิ่มด้วยนะ!', tables: 2, durationSec: 60, basePatienceSec: 15.5, spawnIntervalSec: 4.5, vipChance: 0.18, goals: [50, 80, 110] },
  { day: 5, id: 'd5', chapter: 1, isBoss: true, title: 'บอส: นัดชิมคุณชายจิ้งจอก', storySpeaker: '🦊 คุณชายจิ้งจอก อาร์เธอร์', storyText: 'บอสบทที่ 1! วันนี้ผมพาเพื่อน VIP มาชิมด้วยตัวเอง เสิร์ฟถูกใจรับทิป ×3 ไปเลย!', tables: 2, durationSec: 65, basePatienceSec: 15.0, spawnIntervalSec: 4.2, vipChance: 0.28, goals: [60, 95, 130] },

  // บทที่ 2: คาเฟ่ยอดฮิตประจำเมือง (Day 6-10)
  { day: 6, id: 'd6', chapter: 2, title: 'เช้าวันจันทร์สุดคึกคัก', storySpeaker: '🐰 น้องหยก', storyText: 'ลูกค้าติดใจร้านเรามาก! ลองเอาเหรียญไปอัปเกรดเครื่องชงกาแฟหรือเก้าอี้นุ่มๆ ในร้านค้าดูนะ!', tables: 2, durationSec: 65, basePatienceSec: 14.5, spawnIntervalSec: 3.9, vipChance: 0.2, goals: [65, 100, 135] },
  { day: 7, id: 'd7', chapter: 2, title: 'บ่ายวันหยุดสายคอมโบ', storySpeaker: '🐶 น้องหมา ช็อกโก้', storyText: 'โฮ่งๆ! วันนี้ลูกค้าอารมณ์ดีมาก ทำคอมโบ 6x / 9x จะได้โบนัสทิปพุ่งกระฉูด!', tables: 2, durationSec: 70, basePatienceSec: 14.0, spawnIntervalSec: 3.6, vipChance: 0.22, goals: [75, 115, 155] },
  { day: 8, id: 'd8', chapter: 2, title: 'คิวแน่นหน้าร้าน', storySpeaker: '🦉 ดร.ฮูก', storyText: '15 วินาทีสุดท้ายคือ Rush Hour! เสียงเพลงจะเร่งจังหวะและทิปคูณสอง เตรียมตัวให้พร้อม!', tables: 2, durationSec: 70, basePatienceSec: 13.5, spawnIntervalSec: 3.4, vipChance: 0.24, goals: [85, 125, 170] },
  { day: 9, id: 'd9', chapter: 2, title: 'ขยายร้าน 3 โต๊ะเต็มตัว!', storySpeaker: '🐰 น้องหยก', storyText: 'ยินดีด้วย! ร้านเราเปิดครบ 3 โต๊ะแล้ว สังเกตสีหน้าลูกค้า (😊→😓→💢) แล้วเสิร์ฟโต๊ะด่วนก่อนนะ!', tables: 3, durationSec: 75, basePatienceSec: 14.5, spawnIntervalSec: 4.1, vipChance: 0.25, goals: [90, 135, 185] },
  { day: 10, id: 'd10', chapter: 2, isBoss: true, title: 'บอส: ค่ำคืนแห่งยูนิคอร์น', storySpeaker: '🦄 ยูนิคอร์น ลูน่า', storyText: 'บอสบทที่ 2! คืนนี้ลูน่าชวนเพื่อน VIP มาเที่ยวร้านเต็มไปหมด เสิร์ฟให้ทันรับทรัพย์ก้อนโต!', tables: 3, durationSec: 75, basePatienceSec: 13.5, spawnIntervalSec: 3.7, vipChance: 0.32, goals: [105, 155, 210] },

  // บทที่ 3: เทศกาลขนมหวาน & VIP (Day 11-15)
  { day: 11, id: 'd11', chapter: 3, title: 'เทศกาลซากุระบาน', storySpeaker: '🐼 น้องแพนด้า เปาเปา', storyText: 'ฤดูซากุระมาแล้ว~ ลูกค้าจากทั่วเมืองมาต่อคิวชิมขนมหวานหน้าร้านเต็มเลย!', tables: 3, durationSec: 75, basePatienceSec: 13.0, spawnIntervalSec: 3.5, vipChance: 0.28, goals: [110, 165, 220] },
  { day: 12, id: 'd12', chapter: 3, title: 'ปาร์ตี้ครัวซองต์อบใหม่', storySpeaker: '🐱 น้องแมว ส้มจี๊ด', storyText: 'เมี๊ยว~ กลิ่นครัวซองต์หอมไปทั้งซอย! 3 โต๊ะเต็มไวหน่อยนะ แต่ทิปก็เยอะตาม!', tables: 3, durationSec: 80, basePatienceSec: 12.8, spawnIntervalSec: 3.3, vipChance: 0.3, goals: [120, 180, 240] },
  { day: 13, id: 'd13', chapter: 3, title: 'วันแห่งชาเขียวมัทฉะ', storySpeaker: '🦉 ดร.ฮูก', storyText: 'วันนี้แขกนักชิมเยอะเป็นพิเศษ ตั้งใจอ่านศัพท์แล้วตอบแม่นๆ รักษาคอมโบไว้นะ!', tables: 3, durationSec: 80, basePatienceSec: 12.5, spawnIntervalSec: 3.1, vipChance: 0.32, goals: [130, 190, 255] },
  { day: 14, id: 'd14', chapter: 3, title: 'ค่ำคืนฝนพรำกับโกโก้อุ่น', storySpeaker: '🐻 คุณหมี โบโบ้', storyText: 'ฝนตกข้างนอก ทุกคนเลยเข้ามาหลบฝนในร้านเราเต็มเลย เสิร์ฟรัวๆ กันเถอะ!', tables: 3, durationSec: 80, basePatienceSec: 12.2, spawnIntervalSec: 3.0, vipChance: 0.34, goals: [135, 200, 270] },
  { day: 15, id: 'd15', chapter: 3, isBoss: true, title: 'บอส: มังกรน้อยบุกคาเฟ่!', storySpeaker: '🐉 มังกรน้อย พัพฟ์', storyText: 'บอสบทที่ 3! ฟู่~ ได้ยินว่าร้านนี้เก่งภาษาอังกฤษที่สุด ขอทดสอบความไวหน่อยนะ!', tables: 3, durationSec: 85, basePatienceSec: 12.0, spawnIntervalSec: 2.9, vipChance: 0.38, goals: [145, 215, 290] },

  // บทที่ 4: ตำนานอาณาจักรสัตว์ (Day 16-20)
  { day: 16, id: 'd16', chapter: 4, title: 'เปิดสาขากลางแสงดาว', storySpeaker: '🐰 น้องหยก', storyText: 'เข้าสู่บทสุดท้ายของรอบนี้แล้ว! อัปเกรดร้านให้พร้อมแล้วลุยกันเลย!', tables: 3, durationSec: 85, basePatienceSec: 11.8, spawnIntervalSec: 2.8, vipChance: 0.35, goals: [150, 225, 300] },
  { day: 17, id: 'd17', chapter: 4, title: 'ขบวนพาเหรดนักท่องเที่ยว', storySpeaker: '🐶 น้องหมา ช็อกโก้', storyText: 'นักท่องเที่ยวสัตว์แวะมาร้านเราไม่ขาดสาย อย่าลืมเก็บคอมโบช่วง Rush Hour นะ!', tables: 3, durationSec: 85, basePatienceSec: 11.5, spawnIntervalSec: 2.7, vipChance: 0.36, goals: [155, 230, 310] },
  { day: 18, id: 'd18', chapter: 4, title: 'พายุหิมะกัปตันเพนกวิน', storySpeaker: '🐧 กัปตันเพนกวิน โมจิ', storyText: 'เย็นฉ่ำ! กัปตันโมจิพาเพื่อนจากขั้วโลกมาชิมกาแฟร้อน เสิร์ฟให้ไวเลยบาริสต้า!', tables: 3, durationSec: 85, basePatienceSec: 11.2, spawnIntervalSec: 2.6, vipChance: 0.38, goals: [160, 240, 320] },
  { day: 19, id: 'd19', chapter: 4, title: 'ซ้อมใหญ่ริมชายหาด', storySpeaker: '🦊 คุณชายจิ้งจอก อาร์เธอร์', storyText: 'พรุ่งนี้จะมีแขกพิเศษจากท้องทะเลแวะมา มาอุ่นเครื่องกันให้เต็มที่เลยครับ!', tables: 3, durationSec: 85, basePatienceSec: 11.4, spawnIntervalSec: 2.6, vipChance: 0.36, goals: [160, 240, 320] },
  { day: 20, id: 'd20', chapter: 4, isBoss: true, title: 'บอส: วาฬน้อยบุกชายหาด! 🐳', storySpeaker: '🐳 วาฬน้อย บลูเบล', storyText: 'บอสบทที่ 4! ซ่า~ ว่ายน้ำมาไกลเพื่อชิมเมนูเด็ดร้านนี้เลย เสิร์ฟให้ทันรับทิป ×3!', tables: 3, durationSec: 85, basePatienceSec: 11.2, spawnIntervalSec: 2.5, vipChance: 0.4, goals: [170, 250, 335] },
  ...EXTRA_CHAPTER_STORIES.map(([title, storySpeaker, storyText], idx) => {
    const day = 21 + idx;
    const chapter = Math.ceil(day / 5);
    const isBoss = day % 5 === 0;
    const tier = day - 20; // 1..30
    const g1 = Math.round((175 + tier * 5 + (isBoss ? 15 : 0)) / 5) * 5;
    const g2 = Math.round((g1 * 1.48) / 5) * 5;
    const g3 = Math.round((g1 * 1.95) / 5) * 5;
    return {
      day,
      id: `d${day}`,
      chapter,
      ...(isBoss ? { isBoss: true } : {}),
      title,
      storySpeaker,
      storyText,
      tables: 3,
      durationSec: Math.min(95, 85 + Math.floor(tier / 10) * 5),
      basePatienceSec: Number(Math.max(9.2, 11.2 - tier * 0.06).toFixed(1)),
      spawnIntervalSec: Number(Math.max(1.9, 2.5 - tier * 0.02).toFixed(2)),
      vipChance: Number(Math.min(0.55, 0.34 + tier * 0.006 + (isBoss ? 0.08 : 0)).toFixed(2)),
      goals: [g1, g2, g3],
    };
  }),
];

export function getSeasonConfig(seasonId) {
  return CAFE_SEASONS.find((s) => s.id === seasonId) ?? CAFE_SEASONS[0];
}

export function normalizeUpgrades(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    coffee: Math.min(5, Math.max(0, Math.floor(Number(src.coffee) || 0))),
    chair: Math.min(5, Math.max(0, Math.floor(Number(src.chair) || 0))),
    bell: Math.min(5, Math.max(0, Math.floor(Number(src.bell) || 0))),
  };
}

// รองรับทั้งรูปแบบเก่า ({ d1: 3, d2: 2 } -> ย้ายเข้า A1 อัตโนมัติ) และรูปแบบใหม่ 4 ซีซั่น ({ A1: {...}, A2: {...}, B1: {...}, B2: {...} })
export function normalizeCampaign(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = { A1: {}, A2: {}, B1: {}, B2: {} };

  const hasSeasonKeys = SEASON_IDS.some((id) => src[id] && typeof src[id] === 'object');
  if (hasSeasonKeys) {
    for (const sId of SEASON_IDS) {
      const bucket = src[sId];
      if (!bucket || typeof bucket !== 'object') continue;
      for (const d of CAMPAIGN_DAYS) {
        const val = Math.floor(Number(bucket[d.id]) || 0);
        if (val > 0) out[sId][d.id] = Math.min(3, val);
      }
    }
  } else {
    // Legacy flat map -> map into Season A1
    for (const d of CAMPAIGN_DAYS) {
      const val = Math.floor(Number(src[d.id]) || 0);
      if (val > 0) out.A1[d.id] = Math.min(3, val);
    }
  }
  return out;
}

export function isSeasonUnlocked(seasonId, campaign = {}, unlockedLevels = null) {
  if (seasonId === 'A1') return true;
  if (Array.isArray(unlockedLevels)) {
    return unlockedLevels.includes(seasonId);
  }
  const norm = normalizeCampaign(campaign);
  if (seasonId === 'A2') return (norm.A1.d20 || 0) >= 1;
  if (seasonId === 'B1') return (norm.A2.d20 || 0) >= 1;
  if (seasonId === 'B2') return (norm.B1.d20 || 0) >= 1;
  return false;
}

export function getUnlockedSeasons(campaign = {}, unlockedLevels = null) {
  return SEASON_IDS.filter((id) => isSeasonUnlocked(id, campaign, unlockedLevels));
}

export function getNextSeasonId(seasonId) {
  const idx = SEASON_IDS.indexOf(seasonId);
  if (idx < 0 || idx >= SEASON_IDS.length - 1) return null;
  return SEASON_IDS[idx + 1];
}

export function getVipChallengeLevel(seasonId) {
  return getNextSeasonId(seasonId) ?? seasonId;
}

export function isDayUnlocked(dayNumber, campaign = {}, seasonId = 'A1', unlockedLevels = null) {
  if (!isSeasonUnlocked(seasonId, campaign, unlockedLevels)) return false;
  if (dayNumber <= 1) return true;
  const norm = normalizeCampaign(campaign);
  const prevId = `d${dayNumber - 1}`;
  return (norm[seasonId]?.[prevId] || 0) >= 1;
}

export function getSeasonStars(campaign = {}, seasonId = 'A1') {
  const norm = normalizeCampaign(campaign);
  return Object.values(norm[seasonId] || {}).reduce((acc, s) => acc + s, 0);
}

export function getTotalCampaignStars(campaign = {}) {
  return SEASON_IDS.reduce((acc, sId) => acc + getSeasonStars(campaign, sId), 0);
}

export function getDayConfig(dayNumber) {
  return CAMPAIGN_DAYS.find((d) => d.day === dayNumber) ?? CAMPAIGN_DAYS[0];
}

export function getScaledGoals(dayConfig, seasonOrDiffId = 'A1') {
  const season = CAFE_SEASONS.find((s) => s.id === seasonOrDiffId);
  const mult = season ? season.goalMultiplier : (DIFFICULTIES[seasonOrDiffId]?.goalMultiplier ?? 1.0);
  return dayConfig.goals.map((g) => Math.max(15, Math.round((g * mult) / 5) * 5));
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
  const coffeeTable = [0, 2, 4, 6, 9, 12];
  const bellTable = [0, 0.1, 0.2, 0.3, 0.38, 0.45];
  return {
    extraTipPerDish: coffeeTable[u.coffee] ?? u.coffee * 2,
    extraPatienceSec: u.chair * 2,
    extraVipChance: bellTable[u.bell] ?? u.bell * 0.1,
  };
}

function buildChoices(word) {
  const cleanCorrect = sanitizeChoiceText(word.thai);
  const cleanAlts = (word.alternatives || []).slice(0, 3).map(sanitizeChoiceText);
  return shuffleArray([cleanCorrect, ...cleanAlts]);
}

function deduplicateWordPool(pool) {
  if (!Array.isArray(pool)) return [];
  const seenWords = new Set();
  const out = [];
  for (const w of pool) {
    const key = String(w?.word || '').trim().toLowerCase();
    if (!key || seenWords.has(key)) continue;
    seenWords.add(key);
    out.push(w);
  }
  return out;
}

function nextWordFromPool(session) {
  const activeWords = new Set(
    session.tables
      .filter((t) => t.status === 'waiting' && t.word)
      .map((t) => String(t.word.word || '').toLowerCase()),
  );

  for (let tries = 0; tries < 6; tries++) {
    if (session.wordCursor >= session.wordQueue.length) {
      session.wordQueue = shuffleArray([...session.wordPool]);
      session.wordCursor = 0;
    }
    const candidate = session.wordQueue[session.wordCursor++];
    const key = String(candidate?.word || '').toLowerCase();
    if (!activeWords.has(key) || session.wordPool.length <= activeWords.size) {
      return candidate;
    }
  }
  return session.wordPool[0];
}

function nextVipWordFromPool(session) {
  if (!Array.isArray(session.vipWordPool) || session.vipWordPool.length === 0) {
    return nextWordFromPool(session);
  }
  const activeWords = new Set(
    session.tables
      .filter((t) => t.status === 'waiting' && t.word)
      .map((t) => String(t.word.word || '').toLowerCase()),
  );
  for (let tries = 0; tries < session.vipWordPool.length + 2; tries++) {
    if (session.vipWordCursor >= session.vipWordQueue.length) {
      session.vipWordQueue = shuffleArray([...session.vipWordPool]);
      session.vipWordCursor = 0;
    }
    const candidate = session.vipWordQueue[session.vipWordCursor++];
    const key = String(candidate?.word || '').toLowerCase();
    if (!activeWords.has(key) || session.vipWordPool.length <= activeWords.size) {
      return candidate;
    }
  }
  return session.vipWordPool[0];
}

function requeueMissedWord(session, word) {
  if (!word) return;
  const insertAt = Math.min(session.wordQueue.length, session.wordCursor + 3 + Math.floor(session.random() * 3));
  session.wordQueue.splice(insertAt, 0, word);
}

function pickCustomer(session) {
  const activeCustomerIds = new Set([
    ...session.tables.filter((t) => t.customer).map((t) => t.customer.id),
    ...(session.queue || []).filter((q) => q.customer).map((q) => q.customer.id),
  ]);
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

function fillDoorwayQueue(session) {
  if (!Array.isArray(session.queue)) session.queue = [];
  while (session.queue.length < QUEUE_PREVIEW_SIZE) {
    session.queueSeq = (session.queueSeq || 0) + 1;
    session.queue.push({
      uid: session.queueSeq,
      customer: pickCustomer(session),
      menuIcon: pickMenuIcon(session),
    });
  }
}

export function createDashSession({
  mode = 'campaign',
  dayNumber = 1,
  seasonId = 'A1',
  difficultyId = 'medium',
  wordPool = [],
  vipWordPool = [],
  upgrades = {},
  random = Math.random,
} = {}) {
  if (!Array.isArray(wordPool) || wordPool.length === 0) {
    throw new Error('ต้องมีคำศัพท์อย่างน้อย 1 คำเพื่อเปิดร้าน');
  }

  const isEndless = mode === 'endless';
  const dayConfig = isEndless
    ? {
        day: 0,
        id: 'endless',
        chapter: 0,
        title: 'โหมดเปิดร้านต่อเนื่อง',
        storySpeaker: '🐰 น้องหยก',
        storyText: 'เสิร์ฟต่อเนื่องไม่จำกัดเวลา เก็บเหรียญและทำสถิติสูงสุด!',
        tables: 3,
        durationSec: 0,
        basePatienceSec: 17.5,
        spawnIntervalSec: 4.6,
        vipChance: 0.22,
        goals: [50, 120, 220],
      }
    : getDayConfig(dayNumber);
  const season = getSeasonConfig(seasonId);
  const diff = DIFFICULTIES[difficultyId] ?? DIFFICULTIES.medium;
  const bonuses = computeUpgradeBonuses(upgrades);
  const goals = getScaledGoals(dayConfig, season.id);
  const baseMaxPatienceMs = Math.max(
    7000,
    Math.round((dayConfig.basePatienceSec + season.patienceOffsetSec + diff.patienceBonusSec + bonuses.extraPatienceSec) * 1000),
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
    maxPatienceMs: baseMaxPatienceMs,
    tipAmount: 0,
    tipAgeMs: 0,
    leaveReason: null, // 'happy' | 'angry'
    leaveTimerMs: 0,
    spawnSeq: 0,
    angryFlashMs: 0,
  }));

  const cleanWordPool = deduplicateWordPool(wordPool);
  const cleanVipWordPool = deduplicateWordPool(vipWordPool);
  if (cleanWordPool.length === 0) {
    throw new Error('ต้องมีคำศัพท์อย่างน้อย 1 คำเพื่อเปิดร้าน');
  }

  const session = {
    mode: isEndless ? 'endless' : 'campaign',
    dayConfig,
    season,
    difficulty: diff,
    bonuses,
    goals,
    wordPool: cleanWordPool,
    wordQueue: shuffleArray([...cleanWordPool]),
    wordCursor: 0,
    vipWordPool: cleanVipWordPool,
    vipWordQueue: cleanVipWordPool.length > 0 ? shuffleArray([...cleanVipWordPool]) : [],
    vipWordCursor: 0,
    random,
    tables,
    queue: [],
    queueSeq: 0,
    selectedTable: -1,
    durationMs: isEndless ? 0 : dayConfig.durationSec * 1000,
    remainingMs: isEndless ? Number.POSITIVE_INFINITY : dayConfig.durationSec * 1000,
    lives: ENDLESS_MAX_LIVES,
    maxLives: ENDLESS_MAX_LIVES,
    wave: 1,
    baseMaxPatienceMs,
    maxPatienceMs: baseMaxPatienceMs,
    spawnIntervalMs,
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

  fillDoorwayQueue(session);
  spawnCustomerAtTable(session, 0);
  session.selectedTable = 0;

  return session;
}

export function setPaused(session, paused) {
  if (!session || session.state !== 'playing') return;
  session.paused = Boolean(paused);
}

export function finishEndlessShift(session) {
  if (!session || session.mode !== 'endless') return false;
  session.paused = false;
  session.state = 'finished';
  return true;
}

export function isRushHour(session) {
  if (session.mode === 'endless') return false;
  return session.remainingMs <= 15000 && session.remainingMs > 0;
}

export function spawnCustomerAtTable(session, tableIndex) {
  const table = session.tables[tableIndex];
  if (!table || table.status !== 'empty') return false;
  const queued = Array.isArray(session.queue) && session.queue.length > 0 ? session.queue.shift() : null;
  const customer = queued?.customer ?? pickCustomer(session);
  const menuIcon = queued?.menuIcon ?? pickMenuIcon(session);
  const useVipWord = Boolean(customer?.isVip && session.vipWordPool?.length > 0);
  const word = useVipWord ? nextVipWordFromPool(session) : nextWordFromPool(session);
  fillDoorwayQueue(session);
  table.status = 'waiting';
  table.customer = customer;
  table.isVipChallenge = useVipWord;
  table.menuIcon = menuIcon;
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

    const prevWave = session.wave || 1;
    let waveUp = false;
    if (session.mode === 'endless') {
      const nextWave = Math.floor(session.servedOrders / ENDLESS_WAVE_SIZE) + 1;
      if (nextWave > prevWave) {
        session.wave = nextWave;
        waveUp = true;
        session.spawnIntervalMs = Math.max(2100, 4600 - (nextWave - 1) * 320);
        session.maxPatienceMs = Math.max(10500, session.baseMaxPatienceMs - (nextWave - 1) * 650);
        session.vipChance = Math.min(0.48, 0.22 + (nextWave - 1) * 0.04);
      }
    }

    const comboBonus = calculateComboTipBonus(session.streak);
    const waveBonus = session.mode === 'endless' ? Math.min(5, (session.wave || 1) - 1) : 0;
    const baseTip = 5 + session.bonuses.extraTipPerDish + comboBonus + waveBonus;
    const vipMult = customer.isVip ? 3 : 1;
    const rushMult = rush ? 2 : 1;
    const tipAmount = Math.round(baseTip * vipMult * rushMult * session.season.tipMultiplier);

    const pointsEarned = (100 + (session.streak - 1) * 20) * (rush ? 2 : 1) * (customer.isVip ? 2 : 1);
    session.score += pointsEarned;

    if (customer?.id) {
      session.servedCustomers[customer.id] = (session.servedCustomers[customer.id] || 0) + 1;
    }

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

    // เก็บเหรียญทิปอัตโนมัติ + ลูกค้ายิ้มเดินออกจากโต๊ะ
    session.coinsCollected += tipAmount;
    table.status = 'leaving';
    table.leaveReason = 'happy';
    table.leaveTimerMs = 650;
    table.tipAmount = tipAmount;
    table.tipAgeMs = 0;
    table.word = null;
    table.choices = [];
    table.wrongChoices = [];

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
      wave: session.wave || 1,
      waveUp,
      correctAnswer: word.thai,
    };
  }

  const isVip = Boolean(customer?.isVip);
  if (!isVip) {
    session.streak = 0;
  }
  table.wrongChoices.push(selectedAnswer);
  const penaltyRatio = isVip ? VIP_WRONG_PENALTY_RATIO : session.difficulty.wrongPenaltyRatio;
  const penalty = Math.round(table.maxPatienceMs * penaltyRatio);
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
      isVip,
    });
    if (!table.isVipChallenge) {
      requeueMissedWord(session, word);
    }
  }

  return {
    ok: true,
    correct: false,
    tableIndex: table.index,
    tipAmount: 0,
    pointsEarned: 0,
    isVip,
    vipForgiven: isVip,
    isRushHour: rush,
    streak: session.streak,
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
  return { ok: true, amount, speedy, tableIndex };
}

export function tickDashSession(session, deltaMs) {
  if (session.state !== 'playing') return { finished: true, leftTables: [], spawnedTables: [] };
  if (session.paused) return { finished: false, leftTables: [], spawnedTables: [] };

  const leftTables = [];
  const spawnedTables = [];

  if (session.mode !== 'endless') {
    session.remainingMs = Math.max(0, session.remainingMs - deltaMs);
  }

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
    if (t.status !== 'waiting') continue;

    t.patienceMs -= deltaMs;
    if (t.patienceMs <= 0) {
      session.missedCustomers += 1;
      session.streak = 0;
      if (session.mode === 'endless') {
        session.lives = Math.max(0, session.lives - 1);
      }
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

  if (session.mode === 'endless' && session.lives <= 0) {
    session.state = 'finished';
    return { finished: true, leftTables, spawnedTables };
  }

  const rushFactor = isRushHour(session) ? 0.7 : 1;
  session.spawnCooldownMs -= deltaMs;
  if (session.spawnCooldownMs <= 0 && (session.mode === 'endless' || session.remainingMs > 2000)) {
    const emptyTables = session.tables.filter((t) => t.status === 'empty');
    if (emptyTables.length > 0) {
      const target = emptyTables[Math.floor(session.random() * emptyTables.length) % emptyTables.length];
      if (spawnCustomerAtTable(session, target.index)) {
        spawnedTables.push(target.index);
      }
    }
    session.spawnCooldownMs = Math.round(session.spawnIntervalMs * rushFactor);
  }

  if (session.mode !== 'endless' && session.remainingMs <= 0) {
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
  if (session.mode === 'endless') {
    stars = session.servedOrders >= 20 ? 3 : session.servedOrders >= 10 ? 2 : session.servedOrders >= 1 ? 1 : 0;
  } else if (coinsEarned >= g3) {
    stars = 3;
  } else if (coinsEarned >= g2) {
    stars = 2;
  } else if (coinsEarned >= g1) {
    stars = 1;
  }

  return {
    mode: session.mode,
    wave: session.wave || 1,
    lives: session.lives,
    maxLives: session.maxLives,
    seasonId: session.season.id,
    day: session.dayConfig.day,
    dayId: session.dayConfig.id,
    dayTitle: session.dayConfig.title,
    goals: session.goals,
    score: session.score,
    coinsEarned,
    stars,
    passed: session.mode === 'endless' ? session.servedOrders > 0 : stars >= 1,
    servedOrders: session.servedOrders,
    missedCustomers: session.missedCustomers,
    accuracy,
    maxStreak: session.maxStreak,
    servedCustomers: { ...session.servedCustomers },
    missedWords,
    history: session.history,
  };
}
