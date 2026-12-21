// ข้อมูลร้านค้า, ลูกค้า VIP, สมุดสะสม, ภารกิจรายวัน และระบบเหรียญทิปของ Animal Cafe
// Pure logic ไม่มี dependency กับ DOM หรือ Firebase — ทดสอบด้วย Vitest ได้ครบ 100%

export const REGULAR_CUSTOMERS = [
  { id: 'cat', emoji: '🐱', name: 'น้องแมว ส้มจี๊ด', greeting: 'ขอสั่งเมนูนี้หน่อยเมี๊ยว~', bio: 'ลูกค้าประจำอารมณ์ดี ชอบมานั่งอาบแดดริมหน้าต่างร้าน', isVip: false },
  { id: 'bear', emoji: '🐻', name: 'คุณหมี โบโบ้', greeting: 'สวัสดีครับ ขอจานนี้ด่วนเลยนะ!', bio: 'หมีใจดีจอมหิว ชอบสั่งทีละหลายจานหลังเลิกงาน', isVip: false },
  { id: 'rabbit', emoji: '🐰', name: 'น้องกระต่าย ปุ๊กปิ๊ก', greeting: 'หิวจังเลย ขอเสิร์ฟไวนะคะ~', bio: 'เพื่อนสนิทของน้องหยก ชอบขนมหวานและคำศัพท์น่ารักๆ', isVip: false },
  { id: 'owl', emoji: '🦉', name: 'คุณนกฮูก ดร.ฮูก', greeting: 'ทดสอบความจำหน่อย เมนูนี้คืออะไร?', bio: 'ศาสตราจารย์ผู้รอบรู้ ชอบแวะมาจิบกาแฟและทายศัพท์', isVip: false },
  { id: 'dog', emoji: '🐶', name: 'น้องหมา ช็อกโก้', greeting: 'โฮ่ง! อยากกินเมนูนี้มากๆ เลย', bio: 'พลังงานล้นเหลือ กระดิกหางรอทุกครั้งที่เสิร์ฟถูก', isVip: false },
  { id: 'panda', emoji: '🐼', name: 'น้องแพนด้า เปาเปา', greeting: 'กำลังง่วงเลย ขอเติมพลังหน่อยนะ', bio: 'สายชิลประจำร้าน ชอบชาเขียวอุ่นๆ กับขนมปังนุ่มๆ', isVip: false },
  { id: 'koala', emoji: '🐨', name: 'น้องโคอาล่า มัทฉะ', greeting: 'ขอชาเขียวอุ่นๆ แก้วนึงนะ~', bio: 'ชอบงีบใต้ต้นไม้ แวะมาดื่มชาเขียวอุ่นๆ ทุกบ่าย', isVip: false },
  { id: 'hamster', emoji: '🐹', name: 'น้องแฮมสเตอร์ โมจิ', greeting: 'จี๊ดๆ! ขอคุกกี้กรอบๆ จานนึงครับ', bio: 'แก้มป่องน่ารัก เก็บคุกกี้กับเมล็ดทานตะวันเต็มกระเป๋า', isVip: false },
  { id: 'frog', emoji: '🐸', name: 'น้องกบ เคโระ', greeting: 'อ๊บๆ! วันนี้ขอเมนูสดชื่นๆ นะ', bio: 'ชอบวันฝนตกที่สุด มักแวะมานั่งฟังเพลงในร้าน', isVip: false },
  { id: 'duck', emoji: '🦆', name: 'คุณเป็ด ปุยฝ้าย', greeting: 'ก้าบๆ ขอขนมปังอบใหม่หน่อยจ้า', bio: 'เดินเตาะแตะจากสวนสาธารณะมาสั่งขนมปังทุกเช้า', isVip: false },
  { id: 'raccoon', emoji: '🦝', name: 'น้องแรคคูน ร็อกกี้', greeting: 'ว้าว กลิ่นหอมจัง ขอจานนี้เลย!', bio: 'ซุกซนขี้สงสัย ชอบแอบดูบาริสต้าชงกาแฟหน้าเคาน์เตอร์', isVip: false },
  { id: 'sloth', emoji: '🦥', name: 'คุณสลอธ ชิลชิล', greeting: 'ไม่รีบนะ... ขอเมนูนี้สบายๆ ครับ', bio: 'ทำทุกอย่างช้าๆ สบายๆ ไม่เคยรีบเลยสักวัน', isVip: false },
];

export const VIP_CUSTOMERS = [
  {
    id: 'fox_vip',
    emoji: '🦊',
    name: 'คุณชายจิ้งจอก อาร์เธอร์',
    greeting: 'กลิ่นกาแฟหอมมาก! ขอเมนูพิเศษนี้เลยครับ ✨',
    bio: 'นักชิมระดับโลก มาพร้อมศัพท์ท้าทายระดับสูงขึ้น +1 ขั้น!',
    minCombo: 5,
    isVip: true,
  },
  {
    id: 'unicorn_vip',
    emoji: '🦄',
    name: 'ยูนิคอร์น ลูน่า',
    greeting: 'วิ้งๆ! เสิร์ฟทันรับทิปพิเศษ x3 ไปเลย~ 🌈',
    bio: 'ลูกค้าในตำนาน แจกทิป ×3 เมื่อทายศัพท์ท้าทายถูก!',
    minCombo: 10,
    isVip: true,
  },
  {
    id: 'dragon_vip',
    emoji: '🐉',
    name: 'มังกรน้อย พัพฟ์',
    greeting: 'ฟู่~ หิวมาก ขอจานนี้ด่วนๆ เลย! 🔥',
    bio: 'มังกรน้อยใจดี ชอบแจกเหรียญทิปแบบไม่อั้น',
    minCombo: 12,
    isVip: true,
  },
  {
    id: 'penguin_vip',
    emoji: '🐧',
    name: 'กัปตันเพนกวิน โมจิ',
    greeting: 'เย็นฉ่ำ! มาทดสอบฝีมือบาริสต้ามือโปรหน่อย ❄️',
    bio: 'บาริสต้าจากขั้วโลกเหนือ พกศัพท์ท้าทายมาทดสอบฝีมือ',
    minCombo: 15,
    isVip: true,
  },
  {
    id: 'lion_vip',
    emoji: '🦁',
    name: 'ราชาสิงโต ลีโอ',
    greeting: 'โฮก! ร้านนี้ดังไกลถึงป่าใหญ่เลยนะ 👑',
    bio: 'เจ้าป่าใจดี มาพร้อมคำศัพท์ท้าทายและทิปทองคำ ×3',
    minCombo: 11,
    isVip: true,
  },
  {
    id: 'whale_vip',
    emoji: '🐳',
    name: 'วาฬน้อย บลูเบล',
    greeting: 'ซ่า~ ว่ายน้ำมาไกลเพื่อชิมเมนูร้านนี้เลย!',
    bio: 'นักเดินทางจากท้องทะเลลึก นำคำศัพท์ระดับสูงมาฝาก',
    minCombo: 13,
    isVip: true,
  },
  {
    id: 'flamingo_vip',
    emoji: '🦩',
    name: 'คุณนายฟลามิงโก้ โรส',
    greeting: 'เก๋มากค่ะ! ขอเมนูพิเศษสุดหรูหนึ่งที่นะคะ 💖',
    bio: 'แฟชั่นนิสต้าสีชมพู ชอบเมนูสุดหรูและแจกทิปไม่อั้น',
    minCombo: 14,
    isVip: true,
  },
  {
    id: 'otter_vip',
    emoji: '🦦',
    name: 'เชฟนากน้อย โคโค่',
    greeting: 'ขอชิมเมนูเด็ดของบาริสต้าหน่อยนะครับ! 🧁',
    bio: 'นักชิมขนมหวานมือโปร ชอบลองศัพท์ยากแลกทิป ×3',
    minCombo: 16,
    isVip: true,
  },
];

export const ALL_CUSTOMERS = [...REGULAR_CUSTOMERS, ...VIP_CUSTOMERS];

export const CAFE_THEMES = [
  { id: 'theme:cozy', key: 'cozy', name: 'คาเฟ่ไม้ญี่ปุ่น', icon: '☕', cost: 0, desc: 'บรรยากาศอบอุ่นสไตล์มินิมอล' },
  { id: 'theme:sakura', key: 'sakura', name: 'คาเฟ่ซากุระ', icon: '🌸', cost: 60, desc: 'ชมพูพาสเทลสดใส กลีบดอกไม้โปรยปราย' },
  { id: 'theme:bakery', key: 'bakery', name: 'คาเฟ่ขนมหวาน', icon: '🧁', cost: 90, desc: 'โทนครีมวานิลลาและสตรอว์เบอร์รีหวานละมุน' },
  { id: 'theme:starry', key: 'starry', name: 'คาเฟ่ใต้แสงดาว', icon: '🌌', cost: 120, desc: 'บรรยากาศค่ำคืนสุดโรแมนติกพร้อมดาวระยิบ' },
  { id: 'theme:galaxy', key: 'galaxy', name: 'คาเฟ่จักรวาลกาแล็กซี', icon: '🪐', cost: 450, desc: 'หรูหราล้ำยุค ธีมอวกาศนีออนม่วงครามสุดเท่!' },
  { id: 'theme:royal', key: 'royal', name: 'คฤหาสน์ทองคำจักรพรรดิ', icon: '🏰', cost: 1200, desc: 'ระดับตำนาน! ทองคำหรูหราสำหรับมหาเศรษฐีคาเฟ่' },
];

export const AVATAR_FRAMES = [
  { id: 'frame:none', key: 'none', name: 'กรอบปกติ', icon: '⚪', cost: 0, desc: 'เรียบง่ายสะอาดตา' },
  { id: 'frame:cat', key: 'cat', name: 'กรอบหูแมว', icon: '🐱', cost: 50, desc: 'ขอบส้มน่ารักสไตล์น้องแมวส้มจี๊ด' },
  { id: 'frame:sakura', key: 'sakura', name: 'กรอบซากุระ', icon: '🌸', cost: 70, desc: 'กรอบชมพูกลีบดอกซากุระหวานๆ' },
  { id: 'frame:gold', key: 'gold', name: 'กรอบมงกุฎทอง', icon: '👑', cost: 100, desc: 'ทองเปล่งประกายระดับแชมเปี้ยน' },
  { id: 'frame:rainbow', key: 'rainbow', name: 'กรอบสายรุ้ง', icon: '🌈', cost: 120, desc: 'สีรุ้งสดใสสะดุดตาทุกหน้าจอ' },
  { id: 'frame:starry', key: 'starry', name: 'กรอบดาวระยิบ', icon: '✨', cost: 140, desc: 'ออร่าม่วง-ทองแห่งค่ำคืนใต้แสงดาว' },
  { id: 'frame:diamond', key: 'diamond', name: 'กรอบเพชรระยิบ', icon: '💎', cost: 500, desc: 'เปล่งประกายคริสตัลฟ้า-เงินระดับวีไอพี!' },
  { id: 'frame:phoenix', key: 'phoenix', name: 'กรอบมังกรเพลิงตำนาน', icon: '🔥', cost: 1500, desc: 'ของแรร์สุดยอด! ออร่าเพลิงทองคำลุกโชนไม่เหมือนใคร' },
];

export const CAFE_TITLES = [
  { id: 'title:none', key: 'none', name: 'ไม่ใส่ฉายา', icon: '—', cost: 0, label: '' },
  { id: 'title:rookie', key: 'rookie', name: 'บาริสต้าฝึกหัด', icon: '🌱', cost: 30, label: '🌱 บาริสต้าฝึกหัด' },
  { id: 'title:sweet', key: 'sweet', name: 'เชฟขนมหวาน', icon: '🧁', cost: 60, label: '🧁 เชฟขนมหวาน' },
  { id: 'title:speed', key: 'speed', name: 'มือเสิร์ฟความเร็วแสง', icon: '⚡', cost: 90, label: '⚡ มือเสิร์ฟความเร็วแสง' },
  { id: 'title:legend', key: 'legend', name: 'ตำนาน Animal Cafe', icon: '👑', cost: 150, label: '👑 ตำนาน Animal Cafe' },
  { id: 'title:tycoon', key: 'tycoon', name: 'มหาเศรษฐีคาเฟ่', icon: '💎', cost: 600, label: '💎 มหาเศรษฐีคาเฟ่' },
  { id: 'title:emperor', key: 'emperor', name: 'จักรพรรดิแห่งภาษา', icon: '🔥', cost: 2000, label: '🔥 จักรพรรดิแห่งภาษา' },
];

export const SHOP_AVATARS = [
  { id: 'avatar:avatar-13', avatarId: 'avatar-13', name: 'เชฟเบเกอรี่', icon: '🥐', cost: 80, desc: 'น้องหยกสวมหมวกเชฟพร้อมครัวซองต์หอมกรุ่น' },
  { id: 'avatar:avatar-14', avatarId: 'avatar-14', name: 'เมดคาเฟ่หวานใส', icon: '🍓', cost: 90, desc: 'โบว์ชมพูน่ารักพร้อมสตรอว์เบอร์รีสด' },
  { id: 'avatar:avatar-15', avatarId: 'avatar-15', name: 'ปรมาจารย์ชาเขียว', icon: '🍵', cost: 100, desc: 'ผ้าคาดหัวญี่ปุ่นพร้อมมัทฉะแท้หอมละมุน' },
  { id: 'avatar:avatar-16', avatarId: 'avatar-16', name: 'ต่ายชุดนอนใต้แสงดาว', icon: '🌙', cost: 120, desc: 'หมวกนอนสีกรมท่ากับดวงจันทร์สีทอง' },
];

export const ALL_SHOP_ITEMS = [
  ...CAFE_THEMES.map((x) => ({ ...x, category: 'theme' })),
  ...AVATAR_FRAMES.map((x) => ({ ...x, category: 'frame' })),
  ...CAFE_TITLES.map((x) => ({ ...x, category: 'title' })),
  ...SHOP_AVATARS.map((x) => ({ ...x, category: 'avatar' })),
];

export const DAILY_ORDERS = [
  { id: 'serve_10', title: 'เสิร์ฟถูก 10 ออเดอร์วันนี้', target: 10, metric: 'served', reward: 30, icon: '🍽️' },
  { id: 'combo_6', title: 'ทำคอมโบต่อเนื่องถึง 6x', target: 6, metric: 'maxCombo', reward: 40, icon: '🔥' },
  { id: 'play_2', title: 'เปิดร้านเล่นครบ 2 รอบ', target: 2, metric: 'games', reward: 50, icon: '☕' },
];

export const MAX_CAFE_COINS = 1_000_000;

export function getBangkokDateKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function getShopItemById(itemId) {
  return ALL_SHOP_ITEMS.find((item) => item.id === itemId) ?? null;
}

export function getTitleLabel(titleKey) {
  const found = CAFE_TITLES.find((t) => t.key === titleKey || t.id === titleKey);
  return found?.label ?? '';
}

export function getFrameKey(equipped) {
  const key = equipped?.frame || 'none';
  return AVATAR_FRAMES.some((f) => f.key === key) ? key : 'none';
}

export function getThemeKey(equipped) {
  const key = equipped?.theme || 'cozy';
  return CAFE_THEMES.some((t) => t.key === key) ? key : 'cozy';
}

export function normalizeCafeState(userDoc = {}, now = new Date()) {
  const today = getBangkokDateKey(now);
  const rawCoins = Number(userDoc?.cafeCoins);
  const coins = Number.isFinite(rawCoins) && rawCoins > 0 ? Math.min(Math.floor(rawCoins), MAX_CAFE_COINS) : 0;

  const owned = Array.isArray(userDoc?.cafeOwned)
    ? [...new Set(userDoc.cafeOwned.filter((x) => typeof x === 'string'))]
    : [];

  const rawEquipped = userDoc?.cafeEquipped && typeof userDoc.cafeEquipped === 'object' ? userDoc.cafeEquipped : {};
  const equipped = {
    theme: getThemeKey(rawEquipped),
    frame: getFrameKey(rawEquipped),
    title: CAFE_TITLES.some((t) => t.key === rawEquipped.title) ? rawEquipped.title : 'none',
  };

  const rawAlbum = userDoc?.cafeAlbum && typeof userDoc.cafeAlbum === 'object' ? userDoc.cafeAlbum : {};
  const album = {};
  for (const [k, v] of Object.entries(rawAlbum)) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) album[k] = Math.floor(n);
  }

  const rawDaily = userDoc?.cafeDaily && typeof userDoc.cafeDaily === 'object' ? userDoc.cafeDaily : null;
  const isToday = rawDaily?.date === today;
  const daily = {
    date: today,
    served: isToday ? Math.max(0, Math.floor(Number(rawDaily.served) || 0)) : 0,
    maxCombo: isToday ? Math.max(0, Math.floor(Number(rawDaily.maxCombo) || 0)) : 0,
    games: isToday ? Math.max(0, Math.floor(Number(rawDaily.games) || 0)) : 0,
    claimed: isToday && Array.isArray(rawDaily.claimed)
      ? [...new Set(rawDaily.claimed.filter((x) => typeof x === 'string'))]
      : [],
  };

  return { coins, owned, equipped, album, daily };
}

export function isItemOwned(owned = [], itemId) {
  const item = getShopItemById(itemId);
  if (!item) return false;
  if (item.cost === 0) return true;
  return Array.isArray(owned) && owned.includes(itemId);
}

export function calculateOrderCoins({ isCorrect, isRushHour = false, isVip = false }) {
  if (!isCorrect) return 0;
  let coins = 5;
  if (isVip) coins *= 3; // VIP แจกทิป x3 = 15 เหรียญ
  if (isRushHour) coins += 5; // Rush Hour โบนัสเพิ่ม +5 เหรียญ
  return coins;
}

export function calculateStageClearCoins(stars = 1) {
  if (stars >= 3) return 30;
  if (stars >= 2) return 20;
  if (stars >= 1) return 15;
  return 0;
}

export function pickVipForCombo(streak, random = Math.random) {
  if (streak < 5 || streak % 5 !== 0) return null;
  const eligible = VIP_CUSTOMERS.filter((c) => streak >= c.minCombo);
  if (eligible.length === 0) return null;
  const idx = Math.floor(random() * eligible.length) % eligible.length;
  return eligible[idx];
}

export function applyGameToCafeState(prevState, summary, now = new Date()) {
  const base = normalizeCafeState({
    cafeCoins: prevState.coins,
    cafeOwned: prevState.owned,
    cafeEquipped: prevState.equipped,
    cafeAlbum: prevState.album,
    cafeDaily: prevState.daily,
  }, now);

  const coinsGained = Math.max(0, Math.floor(Number(summary?.coinsEarned) || 0));
  const nextCoins = Math.min(base.coins + coinsGained, MAX_CAFE_COINS);

  const nextAlbum = { ...base.album };
  const newlyUnlockedCustomers = [];
  const servedCustomers = summary?.servedCustomers || {};
  for (const [custId, count] of Object.entries(servedCustomers)) {
    const add = Math.max(0, Math.floor(Number(count) || 0));
    if (add <= 0) continue;
    if (!nextAlbum[custId]) {
      const info = ALL_CUSTOMERS.find((c) => c.id === custId);
      if (info) newlyUnlockedCustomers.push(info);
    }
    nextAlbum[custId] = (nextAlbum[custId] || 0) + add;
  }

  const nextDaily = {
    ...base.daily,
    served: base.daily.served + Math.max(0, Math.floor(Number(summary?.servedOrders) || 0)),
    maxCombo: Math.max(base.daily.maxCombo, Math.max(0, Math.floor(Number(summary?.maxStreak) || 0))),
    games: base.daily.games + 1,
  };

  return {
    state: {
      ...base,
      coins: nextCoins,
      album: nextAlbum,
      daily: nextDaily,
    },
    coinsGained,
    newlyUnlockedCustomers,
  };
}

export function buyShopItem(state, itemId) {
  const item = getShopItemById(itemId);
  if (!item) return { ok: false, reason: 'ไม่พบไอเทมนี้ในร้านค้า' };
  if (isItemOwned(state.owned, itemId)) return { ok: false, reason: 'มีไอเทมนี้แล้ว' };
  if (state.coins < item.cost) return { ok: false, reason: `เหรียญไม่พอ (ต้องการ ${item.cost} 🪙)` };

  const nextOwned = [...state.owned, itemId];
  const nextState = {
    ...state,
    coins: state.coins - item.cost,
    owned: nextOwned,
  };
  return { ok: true, item, state: nextState };
}

export function equipShopItem(state, itemId) {
  const item = getShopItemById(itemId);
  if (!item) return { ok: false, reason: 'ไม่พบไอเทมนี้' };
  if (!isItemOwned(state.owned, itemId)) return { ok: false, reason: 'ยังไม่ได้ปลดล็อกไอเทมนี้' };

  if (item.category === 'avatar') {
    return { ok: true, item, state, avatarId: item.avatarId };
  }

  const nextEquipped = { ...state.equipped };
  if (item.category === 'theme') nextEquipped.theme = item.key;
  if (item.category === 'frame') nextEquipped.frame = item.key;
  if (item.category === 'title') nextEquipped.title = item.key;

  return { ok: true, item, state: { ...state, equipped: nextEquipped } };
}

export function getDailyOrdersStatus(daily) {
  return DAILY_ORDERS.map((q) => {
    const progress = Math.min(daily?.[q.metric] ?? 0, q.target);
    const completed = progress >= q.target;
    const claimed = Array.isArray(daily?.claimed) && daily.claimed.includes(q.id);
    return {
      ...q,
      progress,
      completed,
      claimed,
      canClaim: completed && !claimed,
    };
  });
}

export function claimDailyOrder(state, questId, now = new Date()) {
  const base = normalizeCafeState({
    cafeCoins: state.coins,
    cafeOwned: state.owned,
    cafeEquipped: state.equipped,
    cafeAlbum: state.album,
    cafeDaily: state.daily,
  }, now);

  const statuses = getDailyOrdersStatus(base.daily);
  const quest = statuses.find((q) => q.id === questId);
  if (!quest) return { ok: false, reason: 'ไม่พบภารกิจนี้' };
  if (quest.claimed) return { ok: false, reason: 'รับรางวัลภารกิจนี้ไปแล้ว' };
  if (!quest.completed) return { ok: false, reason: 'ยังทำภารกิจไม่ครบ' };

  const nextDaily = {
    ...base.daily,
    claimed: [...base.daily.claimed, quest.id],
  };

  return {
    ok: true,
    reward: quest.reward,
    state: {
      ...base,
      coins: Math.min(base.coins + quest.reward, MAX_CAFE_COINS),
      daily: nextDaily,
    },
  };
}

export const ALBUM_MILESTONES = [
  { id: 'milestone:album_5', target: 5, reward: 50, icon: '🥉', title: 'ครบ 5 ตัว' },
  { id: 'milestone:album_10', target: 10, reward: 100, icon: '🥈', title: 'ครบ 10 ตัว' },
  { id: 'milestone:album_15', target: 15, reward: 150, icon: '🥇', title: 'ครบ 15 ตัว' },
  { id: 'milestone:album_20', target: 20, reward: 300, icon: '👑', title: 'ครบ 20 ตัว!' },
];

export function getAlbumMilestonesStatus(state) {
  const album = state?.album || {};
  const owned = Array.isArray(state?.owned) ? state.owned : [];
  const unlockedCount = ALL_CUSTOMERS.filter((c) => (album[c.id] || 0) > 0).length;
  return ALBUM_MILESTONES.map((m) => {
    const claimed = owned.includes(m.id);
    const completed = unlockedCount >= m.target;
    return {
      ...m,
      unlockedCount,
      completed,
      claimed,
      canClaim: completed && !claimed,
    };
  });
}

export function claimAlbumMilestone(state, milestoneId) {
  const statuses = getAlbumMilestonesStatus(state);
  const target = statuses.find((m) => m.id === milestoneId);
  if (!target) return { ok: false, reason: 'ไม่พบรางวัลนี้' };
  if (target.claimed) return { ok: false, reason: 'รับรางวัลนี้ไปแล้ว' };
  if (!target.completed) return { ok: false, reason: `ต้องสะสมลูกค้าให้ครบ ${target.target} ตัวก่อนนะ` };

  const nextOwned = state.owned.includes(target.id) ? [...state.owned] : [...state.owned, target.id];
  return {
    ok: true,
    reward: target.reward,
    state: {
      ...state,
      coins: Math.min((state.coins || 0) + target.reward, MAX_CAFE_COINS),
      owned: nextOwned,
    },
  };
}

export function toFirestoreCafePatch(state) {
  return {
    cafeCoins: state.coins,
    cafeOwned: state.owned,
    cafeEquipped: state.equipped,
    cafeAlbum: state.album,
    cafeDaily: state.daily,
  };
}
