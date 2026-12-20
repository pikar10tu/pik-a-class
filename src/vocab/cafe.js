import { doc, setDoc } from 'firebase/firestore';
import { requireLogin } from '../lib/auth-guard.js';
import { db } from '../lib/firebase.js';
import { getRandomWords } from '../lib/vocab-data.js';
import {
  DIFFICULTIES,
  CAFE_UPGRADES,
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_DAYS,
  normalizeUpgrades,
  normalizeCampaign,
  isDayUnlocked,
  getDayConfig,
  getScaledGoals,
  buyUpgrade,
  createDashSession,
  isRushHour,
  selectTable,
  serveSelectedTable,
  collectTip,
  tickDashSession,
  getDashSummary,
} from '../lib/cafe-dash.js';
import {
  ALL_CUSTOMERS,
  ALL_SHOP_ITEMS,
  CAFE_THEMES,
  normalizeCafeState,
  isItemOwned,
  getTitleLabel,
  applyGameToCafeState,
  buyShopItem,
  equipShopItem,
  getDailyOrdersStatus,
  claimDailyOrder,
  toFirestoreCafePatch,
} from '../lib/cafe-meta.js';
import { playAnswerSound, playStageClearSound, playStageFailedSound } from '../lib/answer-audio.js';
import { attachUiSounds } from '../lib/ui-sound.js';
import { saveVocabSessionResults } from '../lib/vocab-session-io.js';
import {
  getFavoriteIds,
  isFavorite,
  toggleFavorite,
  getVocabIdByWord,
} from '../lib/vocab-favorites.js';
import { fetchMyClears } from '../lib/stage-io.js';
import { clearedLevelsFromClears, getUnlockedLevels, getAvatarSrc, DEFAULT_AVATAR } from '../lib/user-profile.js';
import { readCache, writeCache, isSameData } from '../lib/local-cache.js';
import { patchSessionUserDoc, invalidateOverview } from '../lib/cache-writes.js';

// DOM Elements
const cafePage = document.getElementById('cafe-page');
attachUiSounds();
const userPill = document.getElementById('user-pill');
const headerCoins = document.getElementById('header-coins');
const lobbyCoins = document.getElementById('lobby-coins');
const lobbyAlbumCount = document.getElementById('lobby-album-count');
const lobbyStarsTotal = document.getElementById('lobby-stars-total');
const lobbyAvatarFrame = document.getElementById('lobby-avatar-frame');
const lobbyAvatarImg = document.getElementById('lobby-avatar-img');
const lobbyTitleBadge = document.getElementById('lobby-title-badge');
const lobbyThemeLabel = document.getElementById('lobby-theme-label');
const dailyOrdersList = document.getElementById('daily-orders-list');
const dailyClaimableBadge = document.getElementById('daily-claimable-badge');
const campaignMapContainer = document.getElementById('campaign-map-container');

const lobbyScreen = document.getElementById('cafe-lobby');
const gameStageScreen = document.getElementById('cafe-game-stage');
const summaryScreen = document.getElementById('cafe-summary');

const diffButtons = document.querySelectorAll('[data-difficulty]');
const selectLevel = document.getElementById('select-level');
const btnOpenShop = document.getElementById('btn-open-shop');
const btnOpenAlbum = document.getElementById('btn-open-album');
const btnSummaryShop = document.getElementById('btn-summary-shop');

// Story Dialog
const storyDialog = document.getElementById('day-story-dialog');
const btnCloseStory = document.getElementById('btn-close-story');
const storyDayPill = document.getElementById('story-day-pill');
const storyDialogTitle = document.getElementById('story-dialog-title');
const storySpeaker = document.getElementById('story-speaker');
const storyText = document.getElementById('story-text');
const storyGoal1 = document.getElementById('story-goal-1');
const storyGoal2 = document.getElementById('story-goal-2');
const storyGoal3 = document.getElementById('story-goal-3');
const storyMetaLine = document.getElementById('story-meta-line');
const btnStartDay = document.getElementById('btn-start-day');

// Dash Game HUD & Floor
const btnQuitShift = document.getElementById('btn-quit-shift');
const hudDayPill = document.getElementById('hud-day-pill');
const hudClock = document.getElementById('hud-clock');
const hudStreak = document.getElementById('hud-streak');
const hudCoinsCollected = document.getElementById('hud-coins-collected');
const hudGoalStars = document.getElementById('hud-goal-stars');
const hudGoalFill = document.getElementById('hud-goal-fill');
const goalMark1 = document.getElementById('goal-mark-1');
const goalMark2 = document.getElementById('goal-mark-2');
const goalMark3 = document.getElementById('goal-mark-3');
const hudRushHour = document.getElementById('hud-rush-hour');
const dashTablesGrid = document.getElementById('dash-tables-grid');
const dashBaristaImg = document.getElementById('dash-barista-img');
const dashActiveTableLabel = document.getElementById('dash-active-table-label');
const orderLevelTag = document.getElementById('order-level-tag');
const orderWord = document.getElementById('order-word');
const btnOrderAudio = document.getElementById('btn-order-audio');
const dashWrongHint = document.getElementById('dash-wrong-hint');
const dishesContainer = document.getElementById('dishes-container');
const coinPop = document.getElementById('coin-pop');

// Summary Receipt
const receiptDayBadge = document.getElementById('receipt-day-badge');
const summaryIcon = document.getElementById('summary-icon');
const newHighScoreBadge = document.getElementById('new-high-score-badge');
const summaryTitle = document.getElementById('summary-title');
const summaryStars = document.getElementById('summary-stars');
const sumCoinsGained = document.getElementById('sum-coins-gained');
const sumCoinsTotal = document.getElementById('sum-coins-total');
const summaryUnlockBox = document.getElementById('summary-unlock-box');
const sumServed = document.getElementById('sum-served');
const sumAccuracy = document.getElementById('sum-accuracy');
const sumCombo = document.getElementById('sum-combo');
const missedWordsBox = document.getElementById('missed-words-box');
const missedWordsList = document.getElementById('missed-words-list');
const btnNextDay = document.getElementById('btn-next-day');
const btnReplay = document.getElementById('btn-replay');
const btnBackMap = document.getElementById('btn-back-map');

// Shop & Album Dialogs
const shopDialog = document.getElementById('cafe-shop-dialog');
const btnCloseShop = document.getElementById('btn-close-shop');
const shopCoinsEl = document.getElementById('shop-coins');
const shopTabs = document.querySelectorAll('.shop-tab');
const shopItemsGrid = document.getElementById('shop-items-grid');
const shopFeedback = document.getElementById('shop-feedback');

const albumDialog = document.getElementById('cafe-album-dialog');
const btnCloseAlbum = document.getElementById('btn-close-album');
const albumGrid = document.getElementById('album-grid');

// State
let currentStudent = null;
let cafeState = normalizeCafeState({});
let cafeCampaign = normalizeCampaign({});
let cafeUpgrades = normalizeUpgrades({});
let selectedDifficulty = loadDifficulty();
let pendingDayNumber = 1;
let lastPlayedDay = 1;
let activeShopTab = 'upgrade';

let session = null;
let tickInterval = null;
let coinPopTimer = null;
let wrongHintTimer = null;
let lastSpokenKey = '';

let favoriteIds = [];
let unlockedLevels = ['A1'];
let clearedLevels = [];
let eventsBound = false;
let deepLinkHandled = false;

function loadDifficulty() {
  try {
    const saved = localStorage.getItem('pik_cafe_difficulty');
    if (saved && DIFFICULTIES[saved]) return saved;
  } catch {}
  return 'medium';
}

function saveDifficulty(diffId) {
  selectedDifficulty = DIFFICULTIES[diffId] ? diffId : 'medium';
  try {
    localStorage.setItem('pik_cafe_difficulty', selectedDifficulty);
  } catch {}
}

function speak(text) {
  if (!('speechSynthesis' in window) || !text) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
}

function attachLightDismissFallback(dialog) {
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const isContent =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!isContent) dialog.close();
  });
}

function setAvatarImage(imgEl, avatarId) {
  if (!imgEl) return;
  const id = avatarId || DEFAULT_AVATAR;
  imgEl.onerror = () => {
    imgEl.onerror = null;
    imgEl.src = getAvatarSrc(id, '../', 'png');
  };
  imgEl.src = getAvatarSrc(id, '../', 'webp');
}

async function persistCafePatch(extraFields = {}) {
  if (!currentStudent?.uid) return;
  const patch = {
    ...toFirestoreCafePatch(cafeState),
    cafeCampaign,
    cafeUpgrades,
    ...extraFields,
  };
  try {
    await setDoc(doc(db, 'users', currentStudent.uid), patch, { merge: true });
    patchSessionUserDoc(currentStudent.uid, patch);
    Object.assign(currentStudent, patch);
  } catch (err) {
    console.warn('Could not persist Animal Cafe progression:', err);
  }
}

function renderDifficultyButtons() {
  diffButtons.forEach((btn) => {
    const active = btn.dataset.difficulty === selectedDifficulty;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', String(active));
  });
}

function renderCafeMetaUI() {
  const themeKey = cafeState.equipped.theme;
  const frameKey = cafeState.equipped.frame;
  const titleText = getTitleLabel(cafeState.equipped.title);
  const themeObj = CAFE_THEMES.find((t) => t.key === themeKey) ?? CAFE_THEMES[0];

  if (cafePage) cafePage.dataset.cafeTheme = themeKey;
  if (headerCoins) headerCoins.textContent = cafeState.coins.toLocaleString();
  if (lobbyCoins) lobbyCoins.textContent = cafeState.coins.toLocaleString();
  if (shopCoinsEl) shopCoinsEl.textContent = cafeState.coins.toLocaleString();

  if (lobbyThemeLabel) lobbyThemeLabel.textContent = `${themeObj.icon} ${themeObj.name}`;
  if (lobbyAvatarFrame) lobbyAvatarFrame.className = `avatar-frame-wrap avatar-frame-${frameKey}`;
  setAvatarImage(lobbyAvatarImg, currentStudent?.avatarId || 'avatar-8');
  setAvatarImage(dashBaristaImg, currentStudent?.avatarId || 'avatar-8');

  if (lobbyTitleBadge) {
    if (titleText) {
      lobbyTitleBadge.textContent = titleText;
      lobbyTitleBadge.hidden = false;
    } else {
      lobbyTitleBadge.hidden = true;
    }
  }

  const totalStars = Object.values(cafeCampaign).reduce((acc, s) => acc + s, 0);
  if (lobbyStarsTotal) lobbyStarsTotal.textContent = String(totalStars);

  const unlockedCount = ALL_CUSTOMERS.filter((c) => (cafeState.album[c.id] || 0) > 0).length;
  if (lobbyAlbumCount) lobbyAlbumCount.textContent = `${unlockedCount}/${ALL_CUSTOMERS.length}`;

  renderDifficultyButtons();
  renderDailyOrders();
  renderCampaignMap();
}

function renderCampaignMap() {
  if (!campaignMapContainer) return;
  campaignMapContainer.replaceChildren();

  // หาด่านล่าสุดที่ปลดล็อกแต่ยังไม่ได้ดาว เพื่อไฮไลต์เป็นด่านปัจจุบัน
  let nextPlayableDay = 1;
  for (const d of CAMPAIGN_DAYS) {
    if (isDayUnlocked(d.day, cafeCampaign)) {
      nextPlayableDay = d.day;
      if ((cafeCampaign[d.id] || 0) === 0) break;
    }
  }

  for (const chapter of CAMPAIGN_CHAPTERS) {
    const chBox = document.createElement('div');
    chBox.className = 'campaign-chapter';

    const chTitle = document.createElement('h3');
    chTitle.className = 'campaign-chapter-title';
    chTitle.textContent = `${chapter.icon} ${chapter.title}`;
    chBox.appendChild(chTitle);

    const grid = document.createElement('div');
    grid.className = 'campaign-days-grid';

    for (const dayNum of chapter.days) {
      const cfg = getDayConfig(dayNum);
      const unlocked = isDayUnlocked(dayNum, cafeCampaign);
      const stars = cafeCampaign[cfg.id] || 0;
      const isCurrent = unlocked && dayNum === nextPlayableDay && stars === 0;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `day-card-btn${!unlocked ? ' locked' : stars > 0 ? ' cleared' : isCurrent ? ' current' : ''}`;
      btn.disabled = !unlocked;

      const top = document.createElement('div');
      top.className = 'day-card-top';
      const dayLbl = document.createElement('span');
      dayLbl.textContent = unlocked ? `Day ${cfg.day}` : `🔒 Day ${cfg.day}`;
      const starSpan = document.createElement('span');
      starSpan.className = 'day-card-stars';
      starSpan.textContent = unlocked ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '🔒';
      top.append(dayLbl, starSpan);

      const name = document.createElement('span');
      name.className = 'day-card-name';
      name.textContent = cfg.title;

      const goals = getScaledGoals(cfg, selectedDifficulty);
      const meta = document.createElement('span');
      meta.className = 'day-card-meta';
      meta.textContent = `🪑 ${cfg.tables} โต๊ะ · ⏱️ ${cfg.durationSec} วิ · เป้า ${goals[0]} 🪙`;

      btn.append(top, name, meta);

      if (unlocked) {
        btn.addEventListener('click', () => openDayStory(cfg.day));
      }

      grid.appendChild(btn);
    }

    chBox.appendChild(grid);
    campaignMapContainer.appendChild(chBox);
  }
}

function openDayStory(dayNumber) {
  pendingDayNumber = dayNumber;
  const cfg = getDayConfig(dayNumber);
  const diff = DIFFICULTIES[selectedDifficulty] ?? DIFFICULTIES.medium;
  const goals = getScaledGoals(cfg, diff.id);

  if (storyDayPill) storyDayPill.textContent = `Day ${cfg.day} / 12`;
  if (storyDialogTitle) storyDialogTitle.textContent = cfg.title;
  if (storySpeaker) storySpeaker.textContent = cfg.storySpeaker;
  if (storyText) storyText.textContent = cfg.storyText;
  if (storyGoal1) storyGoal1.textContent = `${goals[0]} 🪙`;
  if (storyGoal2) storyGoal2.textContent = `${goals[1]} 🪙`;
  if (storyGoal3) storyGoal3.textContent = `${goals[2]} 🪙`;
  if (storyMetaLine) {
    storyMetaLine.textContent = `🪑 ${cfg.tables} โต๊ะ · ⏱️ ${cfg.durationSec} วินาที · ความยาก: ${diff.label}`;
  }

  storyDialog?.showModal();
}

function renderDailyOrders() {
  if (!dailyOrdersList) return;
  const statuses = getDailyOrdersStatus(cafeState.daily);
  const hasClaimable = statuses.some((q) => q.canClaim);
  if (dailyClaimableBadge) dailyClaimableBadge.hidden = !hasClaimable;

  dailyOrdersList.replaceChildren();
  for (const q of statuses) {
    const row = document.createElement('div');
    row.className = 'daily-order-row';

    const info = document.createElement('div');
    info.className = 'daily-order-info';

    const name = document.createElement('p');
    name.className = 'daily-order-name';
    name.textContent = `${q.icon} ${q.title}`;

    const bar = document.createElement('div');
    bar.className = 'daily-progress-bar';
    const fill = document.createElement('div');
    fill.className = 'daily-progress-fill';
    fill.style.width = `${Math.round((q.progress / q.target) * 100)}%`;
    bar.appendChild(fill);

    const txt = document.createElement('div');
    txt.className = 'daily-progress-text';
    txt.textContent = `${q.progress} / ${q.target} · รางวัล +${q.reward} 🪙`;

    info.append(name, bar, txt);
    row.appendChild(info);

    if (q.claimed) {
      const pill = document.createElement('span');
      pill.className = 'daily-status-pill claimed';
      pill.textContent = '✓ รับแล้ว';
      row.appendChild(pill);
    } else if (q.canClaim) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-claim-daily';
      btn.textContent = `รับ +${q.reward} 🪙`;
      btn.addEventListener('click', async () => {
        const res = claimDailyOrder(cafeState, q.id);
        if (!res.ok) return;
        playStageClearSound();
        cafeState = res.state;
        renderCafeMetaUI();
        await persistCafePatch();
      });
      row.appendChild(btn);
    } else {
      const pill = document.createElement('span');
      pill.className = 'daily-status-pill pending';
      pill.textContent = `+${q.reward} 🪙`;
      row.appendChild(pill);
    }

    dailyOrdersList.appendChild(row);
  }
}

function showShopFeedback(msg, isError = false) {
  if (!shopFeedback) return;
  shopFeedback.textContent = msg;
  shopFeedback.classList.toggle('error', isError);
  shopFeedback.hidden = false;
}

function renderShopItems() {
  if (!shopItemsGrid) return;
  if (shopCoinsEl) shopCoinsEl.textContent = cafeState.coins.toLocaleString();
  shopItemsGrid.replaceChildren();

  if (activeShopTab === 'upgrade') {
    for (const upg of CAFE_UPGRADES) {
      const lvl = cafeUpgrades[upg.id] || 0;
      const isMax = lvl >= upg.maxLevel;
      const nextCost = isMax ? 0 : upg.costs[lvl];

      const card = document.createElement('div');
      card.className = `shop-item-card${isMax ? ' equipped' : ''}`;

      const preview = document.createElement('div');
      preview.className = 'shop-item-preview';
      preview.textContent = upg.icon;

      const name = document.createElement('h3');
      name.className = 'shop-item-name';
      name.textContent = `${upg.name} (Lv.${lvl}/${upg.maxLevel})`;

      const desc = document.createElement('p');
      desc.className = 'shop-item-desc';
      desc.textContent = isMax
        ? `อัปเกรดเต็มแล้ว! (${upg.descPerLevel[upg.maxLevel - 1]})`
        : `เลเวลถัดไป: ${upg.descPerLevel[lvl]}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      if (isMax) {
        btn.className = 'shop-item-btn equipped';
        btn.textContent = '✓ เลเวลสูงสุด';
        btn.disabled = true;
      } else {
        btn.className = 'shop-item-btn buy';
        btn.textContent = `⬆️ อัปเกรด (${nextCost} 🪙)`;
        btn.disabled = cafeState.coins < nextCost;
        btn.addEventListener('click', async () => {
          const res = buyUpgrade(cafeState.coins, cafeUpgrades, upg.id);
          if (!res.ok) {
            showShopFeedback(res.reason, true);
            return;
          }
          playStageClearSound();
          cafeState = { ...cafeState, coins: res.coins };
          cafeUpgrades = res.upgrades;
          renderCafeMetaUI();
          renderShopItems();
          showShopFeedback(`🎉 อัปเกรด ${upg.name} เป็น Lv.${res.newLevel} แล้ว!`);
          await persistCafePatch();
        });
      }

      card.append(preview, name, desc, btn);
      shopItemsGrid.appendChild(card);
    }
    return;
  }

  const items = ALL_SHOP_ITEMS.filter((item) => item.category === activeShopTab);
  for (const item of items) {
    const owned = isItemOwned(cafeState.owned, item.id);
    const equipped =
      (item.category === 'theme' && cafeState.equipped.theme === item.key) ||
      (item.category === 'frame' && cafeState.equipped.frame === item.key) ||
      (item.category === 'title' && cafeState.equipped.title === item.key) ||
      (item.category === 'avatar' && currentStudent?.avatarId === item.avatarId);

    const card = document.createElement('div');
    card.className = `shop-item-card${equipped ? ' equipped' : ''}`;

    const preview = document.createElement('div');
    preview.className = 'shop-item-preview';
    if (item.category === 'avatar') {
      const img = document.createElement('img');
      img.className = 'shop-item-avatar';
      img.alt = item.name;
      img.width = 64;
      img.height = 64;
      setAvatarImage(img, item.avatarId);
      preview.appendChild(img);
    } else if (item.category === 'frame') {
      const wrap = document.createElement('div');
      wrap.className = `avatar-frame-wrap avatar-frame-${item.key}`;
      const img = document.createElement('img');
      img.className = 'shop-item-avatar';
      img.style.width = '52px';
      img.style.height = '52px';
      img.style.borderRadius = '50%';
      img.style.background = '#fff';
      img.alt = item.name;
      setAvatarImage(img, currentStudent?.avatarId || 'avatar-8');
      wrap.appendChild(img);
      preview.appendChild(wrap);
    } else {
      preview.textContent = item.icon;
    }

    const name = document.createElement('h3');
    name.className = 'shop-item-name';
    name.textContent = item.name;

    const desc = document.createElement('p');
    desc.className = 'shop-item-desc';
    desc.textContent = item.desc || item.label || 'ปรับแต่งโปรไฟล์ให้โดดเด่น';

    const btn = document.createElement('button');
    btn.type = 'button';

    if (equipped) {
      btn.className = 'shop-item-btn equipped';
      btn.textContent = '✓ ใช้งานอยู่';
      btn.disabled = true;
    } else if (owned) {
      btn.className = 'shop-item-btn equip';
      btn.textContent = '✨ สวมใส่ / ใช้งาน';
      btn.addEventListener('click', async () => {
        const res = equipShopItem(cafeState, item.id);
        if (!res.ok) {
          showShopFeedback(res.reason, true);
          return;
        }
        playAnswerSound('correct');
        cafeState = res.state;
        const extra = res.avatarId ? { avatarId: res.avatarId } : {};
        if (res.avatarId && currentStudent) currentStudent.avatarId = res.avatarId;
        renderCafeMetaUI();
        renderShopItems();
        showShopFeedback(`ใช้งาน "${item.name}" แล้ว!`);
        await persistCafePatch(extra);
      });
    } else {
      const canAfford = cafeState.coins >= item.cost;
      btn.className = 'shop-item-btn buy';
      btn.textContent = `🪙 ปลดล็อก (${item.cost})`;
      btn.disabled = !canAfford;
      btn.addEventListener('click', async () => {
        const bought = buyShopItem(cafeState, item.id);
        if (!bought.ok) {
          showShopFeedback(bought.reason, true);
          return;
        }
        playStageClearSound();
        const eq = equipShopItem(bought.state, item.id);
        cafeState = eq.ok ? eq.state : bought.state;
        const extra = eq.avatarId ? { avatarId: eq.avatarId } : {};
        if (eq.avatarId && currentStudent) currentStudent.avatarId = eq.avatarId;
        renderCafeMetaUI();
        renderShopItems();
        showShopFeedback(`🎉 ปลดล็อกและใช้งาน "${item.name}" เรียบร้อย!`);
        await persistCafePatch(extra);
      });
    }

    card.append(preview, name, desc, btn);
    shopItemsGrid.appendChild(card);
  }
}

function renderAlbum() {
  if (!albumGrid) return;
  albumGrid.replaceChildren();

  for (const cust of ALL_CUSTOMERS) {
    const visits = cafeState.album[cust.id] || 0;
    const unlocked = visits > 0;

    const card = document.createElement('div');
    card.className = `album-card${cust.isVip ? ' vip' : ''}${unlocked ? '' : ' locked'}`;

    if (cust.isVip) {
      const vipBadge = document.createElement('span');
      vipBadge.className = 'album-badge-vip';
      vipBadge.textContent = unlocked ? '🌟 VIP ปลดล็อกแล้ว' : '🔒 VIP ลับ (ทิป ×3)';
      card.appendChild(vipBadge);
    }

    const emoji = document.createElement('div');
    emoji.className = 'album-emoji';
    emoji.textContent = cust.emoji;

    const name = document.createElement('h3');
    name.className = 'album-name';
    name.textContent = unlocked ? cust.name : '??? (ยังไม่เคยพบ)';

    const bio = document.createElement('p');
    bio.className = 'album-bio';
    bio.textContent = unlocked
      ? cust.bio
      : cust.isVip
        ? 'เปิดร้านในด่านสูงๆ หรืออัปเกรดกระดิ่งเรียก VIP เพื่อชวนลูกค้านี้มาที่ร้าน!'
        : 'เปิดร้านเสิร์ฟออเดอร์เพื่อพบลูกค้าคนนี้';

    const visitEl = document.createElement('div');
    visitEl.className = 'album-visits';
    visitEl.textContent = unlocked ? `เสิร์ฟไปแล้ว ${visits} ครั้ง` : 'ยังไม่ปลดล็อก';

    card.append(emoji, name, bio, visitEl);
    albumGrid.appendChild(card);
  }
}

function applyUser(user, userDoc, clears) {
  currentStudent = { uid: user.uid, ...userDoc };
  cafeState = normalizeCafeState(userDoc);
  cafeCampaign = normalizeCampaign(userDoc?.cafeCampaign);
  cafeUpgrades = normalizeUpgrades(userDoc?.cafeUpgrades);
  favoriteIds = getFavoriteIds(userDoc, user.uid);
  userPill.textContent = userDoc?.callName || userDoc?.nickname || user.email;
  clearedLevels = clears ? clearedLevelsFromClears(clears) : [];
  unlockedLevels = getUnlockedLevels(userDoc, clearedLevels);
  updateLevelSelectOptions();
  renderCafeMetaUI();

  if (!eventsBound) {
    setupEvents();
    eventsBound = true;
  }

  if (!deepLinkHandled) {
    deepLinkHandled = true;
    const params = new URLSearchParams(window.location.search);
    const open = params.get('open');
    const tab = params.get('tab');
    if (open === 'shop') {
      if (tab && ['upgrade', 'theme', 'avatar', 'frame', 'title'].includes(tab)) {
        selectShopTab(tab);
      }
      openShopModal();
    } else if (open === 'album') {
      openAlbumModal();
    }
  }
}

let shownState = null;

requireLogin(
  async (firebaseUser, userDoc) => {
    let clears = null;
    try {
      clears = await fetchMyClears(db, firebaseUser.uid);
      writeCache(firebaseUser.uid, 'clears', clears);
    } catch (err) {
      console.warn('Could not fetch clears for cafe level unlock:', err);
      clears = readCache(firebaseUser.uid, 'clears');
    }
    const state = { userDoc, levels: getUnlockedLevels(userDoc, clearedLevelsFromClears(clears ?? [])) };
    if (!isSameData(state, shownState) && !isGameRunning()) applyUser(firebaseUser, userDoc, clears);
    shownState = state;
  },
  {
    onCached(user, userDoc) {
      const clears = readCache(user.uid, 'clears');
      applyUser(user, userDoc, clears);
      shownState = { userDoc, levels: getUnlockedLevels(userDoc, clearedLevelsFromClears(clears ?? [])) };
    },
  },
);

function isGameRunning() {
  return Boolean(gameStageScreen && !gameStageScreen.hidden) || Boolean(summaryScreen && !summaryScreen.hidden);
}

function updateLevelSelectOptions() {
  if (!selectLevel) return;
  const options = selectLevel.querySelectorAll('option');
  options.forEach((opt) => {
    const val = opt.value;
    if (val === 'all') return;
    if (!unlockedLevels.includes(val)) {
      opt.disabled = true;
      if (!opt.textContent.includes('🔒')) {
        opt.textContent += ' 🔒 (ยังไม่ปลดล็อก)';
      }
    } else {
      opt.disabled = false;
      opt.textContent = opt.textContent.replace(' 🔒 (ยังไม่ปลดล็อก)', '');
    }
  });
}

function selectShopTab(tabName) {
  activeShopTab = tabName;
  shopTabs.forEach((t) => {
    const isActive = t.dataset.tab === activeShopTab;
    t.classList.toggle('active', isActive);
    t.setAttribute('aria-selected', String(isActive));
  });
}

function openShopModal() {
  if (!shopDialog) return;
  if (shopFeedback) shopFeedback.hidden = true;
  renderShopItems();
  shopDialog.showModal();
}

function openAlbumModal() {
  if (!albumDialog) return;
  renderAlbum();
  albumDialog.showModal();
}

function setupEvents() {
  attachLightDismissFallback(shopDialog);
  attachLightDismissFallback(albumDialog);
  attachLightDismissFallback(storyDialog);

  btnOpenShop?.addEventListener('click', openShopModal);
  btnSummaryShop?.addEventListener('click', openShopModal);
  btnCloseShop?.addEventListener('click', () => shopDialog?.close());

  btnOpenAlbum?.addEventListener('click', openAlbumModal);
  btnCloseAlbum?.addEventListener('click', () => albumDialog?.close());

  btnCloseStory?.addEventListener('click', () => storyDialog?.close());

  diffButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      saveDifficulty(btn.dataset.difficulty);
      renderDifficultyButtons();
      renderCampaignMap();
    });
  });

  shopTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      selectShopTab(tab.dataset.tab || 'upgrade');
      if (shopFeedback) shopFeedback.hidden = true;
      renderShopItems();
    });
  });

  btnStartDay?.addEventListener('click', () => {
    storyDialog?.close();
    startDayShift(pendingDayNumber);
  });

  btnQuitShift?.addEventListener('click', () => {
    if (window.confirm('ปิดร้านกลางคันตอนนี้ ยอดขายรอบนี้จะไม่ถูกบันทึก ออกเลยไหม?')) {
      clearInterval(tickInterval);
      session = null;
      gameStageScreen.hidden = true;
      summaryScreen.hidden = true;
      lobbyScreen.hidden = false;
      renderCafeMetaUI();
    }
  });

  btnOrderAudio?.addEventListener('click', () => {
    const active = session?.tables?.[session.selectedTable];
    if (active?.word?.word) speak(active.word.word);
  });

  btnNextDay?.addEventListener('click', () => {
    const nextDay = Math.min(12, lastPlayedDay + 1);
    summaryScreen.hidden = true;
    lobbyScreen.hidden = false;
    renderCafeMetaUI();
    openDayStory(nextDay);
  });

  btnReplay?.addEventListener('click', () => {
    startDayShift(lastPlayedDay);
  });

  btnBackMap?.addEventListener('click', () => {
    summaryScreen.hidden = true;
    gameStageScreen.hidden = true;
    lobbyScreen.hidden = false;
    renderCafeMetaUI();
  });
}

function triggerCoinPop(text) {
  if (!coinPop) return;
  clearTimeout(coinPopTimer);
  coinPop.textContent = text;
  coinPop.hidden = true;
  void coinPop.offsetWidth;
  coinPop.hidden = false;
  coinPopTimer = setTimeout(() => {
    coinPop.hidden = true;
  }, 750);
}

function showWrongHint(correctThai) {
  if (!dashWrongHint) return;
  clearTimeout(wrongHintTimer);
  dashWrongHint.textContent = `เกือบถูก! คำแปลคือ "${correctThai}" — ลองเสิร์ฟใหม่นะ!`;
  dashWrongHint.hidden = false;
  wrongHintTimer = setTimeout(() => {
    dashWrongHint.hidden = true;
  }, 1400);
}

function bounceBarista() {
  if (!dashBaristaImg) return;
  dashBaristaImg.classList.add('serving');
  setTimeout(() => dashBaristaImg.classList.remove('serving'), 220);
}

function formatClock(ms) {
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `⏱️ ${mins}:${String(secs).padStart(2, '0')}`;
}

function startDayShift(dayNumber) {
  const level = selectLevel?.value || 'all';
  if (level !== 'all' && !unlockedLevels.includes(level)) {
    alert(`ระดับ ${level} ยังไม่ปลดล็อกสำหรับบัญชีของคุณครับ`);
    return;
  }

  const wordPool = getRandomWords(120, { level, allowedLevels: unlockedLevels });
  if (wordPool.length === 0) {
    alert('ไม่พบคำศัพท์ในระดับที่เลือก กรุณาเลือกใหม่');
    return;
  }

  lastPlayedDay = dayNumber;
  session = createDashSession({
    dayNumber,
    difficultyId: selectedDifficulty,
    wordPool,
    upgrades: cafeUpgrades,
  });
  lastSpokenKey = '';

  lobbyScreen.hidden = true;
  summaryScreen.hidden = true;
  gameStageScreen.hidden = false;
  if (dashWrongHint) dashWrongHint.hidden = true;

  // วางตำแหน่งดาว 3 ดวงบนแถบเป้าหมายยอดขาย
  const [g1, g2, g3] = session.goals;
  if (goalMark1) goalMark1.style.left = `${Math.min(95, Math.round((g1 / g3) * 100))}%`;
  if (goalMark2) goalMark2.style.left = `${Math.min(96, Math.round((g2 / g3) * 100))}%`;
  if (goalMark3) goalMark3.style.left = '98%';

  renderDashHUD();
  renderDashTables();
  renderServingDock(true);

  clearInterval(tickInterval);
  const STEP_MS = 100;
  tickInterval = setInterval(() => {
    if (!session || session.state !== 'playing') {
      clearInterval(tickInterval);
      return;
    }
    const prevSelected = session.selectedTable;
    const prevWord = session.tables[prevSelected]?.word?.id || '';

    const tick = tickDashSession(session, STEP_MS);
    if (tick.leftTables.length > 0) {
      playAnswerSound('wrong');
    }

    if (tick.finished) {
      clearInterval(tickInterval);
      finishDayShift();
      return;
    }

    renderDashHUD();
    renderDashTables();

    const nextWord = session.tables[session.selectedTable]?.word?.id || '';
    if (session.selectedTable !== prevSelected || nextWord !== prevWord) {
      renderServingDock(true);
    }
  }, STEP_MS);
}

function renderDashHUD() {
  if (!session) return;
  const rush = isRushHour(session);

  if (hudDayPill) hudDayPill.textContent = `Day ${session.dayConfig.day} · ${session.difficulty.label}`;
  if (hudClock) {
    hudClock.textContent = formatClock(session.remainingMs);
    hudClock.classList.toggle('urgent', rush);
  }
  if (hudRushHour) hudRushHour.hidden = !rush;

  if (hudStreak) {
    if (session.streak >= 5) {
      hudStreak.className = 'cafe-streak-badge fire';
      hudStreak.textContent = `🔥 ${session.streak}x`;
    } else {
      hudStreak.className = 'cafe-streak-badge';
      hudStreak.textContent = `⚡ ${session.streak}x`;
    }
  }

  const [g1, g2, g3] = session.goals;
  const coins = session.coinsCollected;
  if (hudCoinsCollected) hudCoinsCollected.textContent = `${coins} / ${g3}`;

  const starsNow = coins >= g3 ? 3 : coins >= g2 ? 2 : coins >= g1 ? 1 : 0;
  if (hudGoalStars) hudGoalStars.textContent = '⭐'.repeat(starsNow) + '☆'.repeat(3 - starsNow);
  if (hudGoalFill) hudGoalFill.style.width = `${Math.min(100, Math.round((coins / g3) * 100))}%`;
  if (goalMark1) goalMark1.classList.toggle('reached', coins >= g1);
  if (goalMark2) goalMark2.classList.toggle('reached', coins >= g2);
  if (goalMark3) goalMark3.classList.toggle('reached', coins >= g3);
}

function renderDashTables() {
  if (!session || !dashTablesGrid) return;
  dashTablesGrid.replaceChildren();

  for (const t of session.tables) {
    const card = document.createElement('button');
    card.type = 'button';

    if (t.status === 'empty') {
      card.className = 'dash-table-card empty';
      card.disabled = true;
      const icon = document.createElement('div');
      icon.style.fontSize = '1.75rem';
      icon.textContent = '🪑';
      const lbl = document.createElement('span');
      lbl.style.fontSize = '0.8125rem';
      lbl.textContent = `โต๊ะ ${t.index + 1} (ว่าง)`;
      card.append(icon, lbl);
    } else if (t.status === 'tip') {
      card.className = 'dash-table-card tip';
      const amt = document.createElement('div');
      amt.className = 'table-tip-amount';
      amt.textContent = `🪙 +${t.tipAmount}`;
      const cta = document.createElement('span');
      cta.className = 'table-tip-cta';
      cta.textContent = 'แตะเก็บตัง!';
      card.append(amt, cta);
      card.addEventListener('click', () => {
        const res = collectTip(session, t.index);
        if (res.ok) {
          playAnswerSound('correct');
          triggerCoinPop(`+${res.amount} 🪙 เก็บแล้ว!`);
          renderDashHUD();
          renderDashTables();
        }
      });
    } else {
      const ratio = Math.max(0, Math.min(1, t.patienceMs / t.maxPatienceMs));
      const isSelected = session.selectedTable === t.index;
      const isUrgent = ratio <= 0.25;
      const isVip = Boolean(t.customer?.isVip);

      card.className = `dash-table-card${isSelected ? ' selected' : ''}${isVip ? ' vip' : ''}${isUrgent ? ' urgent' : ''}${t.angryFlashMs > 0 ? ' angry' : ''}`;

      const topRow = document.createElement('div');
      topRow.className = 'table-label-row';
      const numSpan = document.createElement('span');
      numSpan.textContent = `โต๊ะ ${t.index + 1}`;
      topRow.appendChild(numSpan);
      if (isVip) {
        const vipPill = document.createElement('span');
        vipPill.className = 'table-vip-pill';
        vipPill.textContent = '🌟 VIP ×3';
        topRow.appendChild(vipPill);
      }

      const emoji = document.createElement('div');
      emoji.className = 'table-customer-emoji';
      emoji.textContent = t.customer?.emoji || '🐱';

      const wordBox = document.createElement('div');
      wordBox.className = 'table-order-word';
      wordBox.textContent = t.word?.word || '';

      const pWrap = document.createElement('div');
      pWrap.className = 'patience-bar-wrapper';
      pWrap.style.height = '7px';
      const pFill = document.createElement('div');
      pFill.className = 'patience-bar-fill';
      pFill.style.width = `${Math.round(ratio * 100)}%`;
      pFill.style.backgroundColor = ratio > 0.5 ? '#10b981' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
      pWrap.appendChild(pFill);

      card.append(topRow, emoji, wordBox, pWrap);
      card.addEventListener('click', () => {
        if (selectTable(session, t.index)) {
          renderDashTables();
          renderServingDock(true);
        }
      });
    }

    dashTablesGrid.appendChild(card);
  }
}

function renderServingDock(shouldSpeak = false) {
  if (!session) return;
  const table = session.tables[session.selectedTable];

  if (!table || table.status !== 'waiting' || !table.word) {
    if (dashActiveTableLabel) dashActiveTableLabel.textContent = 'รอลูกค้า';
    if (orderLevelTag) orderLevelTag.textContent = '—';
    if (orderWord) orderWord.textContent = 'แตะเก็บตังหรือรอลูกค้านั่งโต๊ะ…';
    if (dishesContainer) dishesContainer.replaceChildren();
    return;
  }

  if (dashActiveTableLabel) {
    dashActiveTableLabel.textContent = table.customer?.isVip
      ? `โต๊ะ ${table.index + 1} · 🌟 ${table.customer.name}`
      : `โต๊ะ ${table.index + 1} · ${table.customer?.name || ''}`;
  }
  if (orderLevelTag) orderLevelTag.textContent = table.word.level || 'A1';
  if (orderWord) orderWord.textContent = table.word.word;

  const speakKey = `${table.index}:${table.word.id}`;
  if (shouldSpeak && speakKey !== lastSpokenKey) {
    lastSpokenKey = speakKey;
    speak(table.word.word);
  }

  dishesContainer.replaceChildren();
  for (const choice of table.choices) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dish-btn';
    btn.textContent = choice;
    btn.addEventListener('click', () => handleServeChoice(choice, btn));
    dishesContainer.appendChild(btn);
  }
}

function handleServeChoice(choice, btn) {
  if (!session || session.state !== 'playing') return;
  const res = serveSelectedTable(session, choice);
  if (!res.ok) return;

  if (res.correct) {
    playAnswerSound('correct');
    bounceBarista();
    triggerCoinPop(res.isVip ? `🌟 เสิร์ฟ VIP! วางทิป +${res.tipAmount} 🪙` : `วางทิป +${res.tipAmount} 🪙 ที่โต๊ะ!`);
    if (dashWrongHint) dashWrongHint.hidden = true;
    renderDashHUD();
    renderDashTables();
    renderServingDock(true);
  } else {
    playAnswerSound('wrong');
    btn.classList.add('wrong');
    showWrongHint(res.correctAnswer);
    renderDashHUD();
    renderDashTables();
  }
}

async function finishDayShift() {
  clearInterval(tickInterval);
  if (hudRushHour) hudRushHour.hidden = true;

  const summary = getDashSummary(session);
  const { state: nextCafeState, coinsGained, newlyUnlockedCustomers } = applyGameToCafeState(cafeState, summary);
  cafeState = nextCafeState;

  // บันทึกดาวสูงสุดของด่านนี้ในแคมเปญ
  const prevBestStars = cafeCampaign[summary.dayId] || 0;
  if (summary.stars > prevBestStars) {
    cafeCampaign = { ...cafeCampaign, [summary.dayId]: summary.stars };
  }

  gameStageScreen.hidden = true;
  summaryScreen.hidden = false;

  if (receiptDayBadge) {
    receiptDayBadge.textContent = `🧾 ใบเสร็จปิดร้าน · Day ${summary.day} (${summary.dayTitle})`;
  }

  if (summary.passed) {
    playStageClearSound();
    summaryIcon.textContent = summary.stars === 3 ? '👑' : '🎉';
    summaryTitle.textContent =
      summary.stars === 3
        ? 'สุดยอดเซียนคาเฟ่! คว้า 3 ดาวเต็ม!'
        : `ผ่าน Day ${summary.day} แล้ว! ปลดล็อกวันถัดไป!`;
  } else {
    playStageFailedSound();
    summaryIcon.textContent = '🥺';
    summaryTitle.textContent = `ยอดขายยังไม่ถึงเป้า ${summary.goals[0]} 🪙 — ลองเปิดร้านใหม่นะ!`;
  }

  summaryStars.textContent = '⭐'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars);
  if (sumCoinsGained) sumCoinsGained.textContent = `+${coinsGained}`;
  if (sumCoinsTotal) sumCoinsTotal.textContent = cafeState.coins.toLocaleString();
  if (sumServed) sumServed.textContent = String(summary.servedOrders);
  if (sumAccuracy) sumAccuracy.textContent = `${summary.accuracy}%`;
  if (sumCombo) sumCombo.textContent = `${summary.maxStreak}x`;

  if (btnNextDay) {
    const hasNext = summary.day < 12 && isDayUnlocked(summary.day + 1, cafeCampaign);
    btnNextDay.hidden = !hasNext;
    if (hasNext) btnNextDay.textContent = `➡️ เปิดร้าน Day ${summary.day + 1}`;
  }

  if (summaryUnlockBox) {
    if (newlyUnlockedCustomers.length > 0) {
      const names = newlyUnlockedCustomers.map((c) => `${c.emoji} ${c.name}`).join(', ');
      summaryUnlockBox.textContent = `✨ ปลดล็อกลูกค้าใหม่ในสมุดสะสม: ${names}!`;
      summaryUnlockBox.hidden = false;
    } else {
      summaryUnlockBox.hidden = true;
    }
  }

  // Local storage cache for badges
  try {
    const prevMax = parseInt(localStorage.getItem('pik_cafe_max_combo') || '0', 10);
    if ((summary.maxStreak || 0) > prevMax) {
      localStorage.setItem('pik_cafe_max_combo', String(summary.maxStreak || 0));
    }
  } catch {}

  const prevHighScore = currentStudent?.speedCafeStats?.highScore || 0;
  const prevMaxCombo = currentStudent?.speedCafeStats?.maxCombo || 0;
  const isNewHighScore = summary.score > prevHighScore && summary.score > 0;
  if (newHighScoreBadge) newHighScoreBadge.hidden = !isNewHighScore;

  const extraFields = {};
  if (isNewHighScore || summary.maxStreak > prevMaxCombo) {
    extraFields.speedCafeStats = {
      highScore: Math.max(summary.score, prevHighScore),
      maxCombo: Math.max(summary.maxStreak, prevMaxCombo),
      lastPlayedAt: new Date().toISOString(),
    };
  }
  await persistCafePatch(extraFields);
  renderCafeMetaUI();

  // Missed words review (deduplicated)
  const uniqueMissed = [...new Map(summary.missedWords.filter(Boolean).map((w) => [w.id || w.word, w])).values()];
  if (uniqueMissed.length > 0) {
    missedWordsBox.hidden = false;
    missedWordsList.replaceChildren();

    for (const w of uniqueMissed) {
      const vocabId = w.id || getVocabIdByWord(w.word);
      const isFav = isFavorite(favoriteIds, vocabId);

      const tag = document.createElement('span');
      tag.className = 'missed-word-tag';

      const textEl = document.createElement('span');
      textEl.className = 'missed-word-text';
      textEl.title = 'คลิกเพื่อฟังเสียงอ่าน';
      textEl.textContent = `🔊 ${w.word} (${w.thai})`;
      textEl.addEventListener('click', () => speak(w.word));

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `btn-missed-fav${isFav ? ' active' : ''}`;
      favBtn.title = isFav ? 'ถอนคำโปรด' : 'บันทึกคำที่จำไม่ได้';
      favBtn.setAttribute('aria-label', `Favorite ${w.word}`);
      favBtn.textContent = isFav ? '⭐' : '☆';
      favBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (vocabId && currentStudent?.uid) {
          favoriteIds = await toggleFavorite(db, currentStudent.uid, vocabId, favoriteIds);
          const nextFav = isFavorite(favoriteIds, vocabId);
          favBtn.classList.toggle('active', nextFav);
          favBtn.textContent = nextFav ? '⭐' : '☆';
          favBtn.title = nextFav ? 'ถอนคำโปรด' : 'บันทึกคำที่จำไม่ได้';
        }
      });

      tag.append(textEl, favBtn);
      missedWordsList.appendChild(tag);
    }
  } else {
    missedWordsBox.hidden = true;
  }

  // Save vocab submissions for Parent Report Card
  if (currentStudent?.uid && summary.history.length > 0) {
    try {
      await saveVocabSessionResults(db, {
        uid: currentStudent.uid,
        history: summary.history,
      });
      invalidateOverview(currentStudent.uid);
    } catch (err) {
      console.error('Failed to save vocab session progress:', err);
    }
  }
}
