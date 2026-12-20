import { doc, setDoc } from 'firebase/firestore';
import { requireLogin } from '../lib/auth-guard.js';
import { db } from '../lib/firebase.js';
import { getRandomWords, CATEGORIES as VOCAB_CATEGORIES, VOCAB_ITEMS } from '../lib/vocab-data.js';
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
  calculateNewStarBonus,
  buyUpgrade,
  createDashSession,
  setPaused,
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
import { playAnswerSound, playStarSound, playStageClearSound, playStageFailedSound } from '../lib/answer-audio.js';
import {
  createCafeBgmPlayer,
  playDoorBellSound,
  playCashRegisterSound,
  playVipArrivalSound,
} from '../lib/cafe-audio.js';
import { loadMuted, saveMuted } from '../lib/sound-prefs.js';
import { attachUiSounds } from '../lib/ui-sound.js';
import { recordStreakActivity, addCoinsCapped } from '../lib/streak.js';
import { saveVocabSessionResults } from '../lib/vocab-session-io.js';
import {
  getFavoriteIds,
  getFavoriteVocabItems,
  isFavorite,
  toggleFavorite,
  getVocabIdByWord,
} from '../lib/vocab-favorites.js';
import { fetchMyClears } from '../lib/stage-io.js';
import { clearedLevelsFromClears, getUnlockedLevels, getAvatarSrc, DEFAULT_AVATAR } from '../lib/user-profile.js';
import { readCache, writeCache, isSameData } from '../lib/local-cache.js';
import { patchSessionUserDoc, invalidateOverview } from '../lib/cache-writes.js';
import { recordDailyGoalActivity } from '../lib/daily-goal.js';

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
const btnQuickPlayDay = document.getElementById('btn-quick-play-day');

// Lobby Tabs
const tabBtnMap = document.getElementById('tab-btn-map');
const tabBtnMissions = document.getElementById('tab-btn-missions');
const panelLobbyMap = document.getElementById('panel-lobby-map');
const panelLobbyMissions = document.getElementById('panel-lobby-missions');

const lobbyScreen = document.getElementById('cafe-lobby');
const gameStageScreen = document.getElementById('cafe-game-stage');
const summaryScreen = document.getElementById('cafe-summary');

const diffButtons = document.querySelectorAll('[data-difficulty]');
const selectLevel = document.getElementById('select-level');
const cafeCategoryBanner = document.getElementById('cafe-category-banner');
const cafeCategoryLabel = document.getElementById('cafe-category-label');
const btnClearCategory = document.getElementById('btn-clear-category');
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
const storyLevelButtons = document.querySelectorAll('[data-story-level]');
const btnStartDay = document.getElementById('btn-start-day');

// Dash Game HUD & Floor
const btnQuitShift = document.getElementById('btn-quit-shift');
const btnPauseShift = document.getElementById('btn-pause-shift');
const btnShiftMute = document.getElementById('btn-shift-mute');
const btnResumeShift = document.getElementById('btn-resume-shift');
const btnPauseQuit = document.getElementById('btn-pause-quit');
const dashPauseOverlay = document.getElementById('dash-pause-overlay');
const pauseOverlayIcon = document.getElementById('pause-overlay-icon');
const pauseOverlayTitle = document.getElementById('pause-overlay-title');
const pauseOverlayDesc = document.getElementById('pause-overlay-desc');
const hudDayPill = document.getElementById('hud-day-pill');
const hudClock = document.getElementById('hud-clock');
const hudStreak = document.getElementById('hud-streak');
const dashGoalCard = document.getElementById('dash-goal-card');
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
const sumStarBonus = document.getElementById('sum-star-bonus');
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
let selectedLevel = loadLevel();
let pendingDayNumber = 1;
let nextPlayableDayNumber = 1;
let lastPlayedDay = 1;
let activeShopTab = 'upgrade';
let hasLocalMetaMutation = false;
let metaActionBusy = false;

let session = null;
const bgmPlayer = createCafeBgmPlayer();
let tableViews = [];
let dishButtons = [];
let tickInterval = null;
let coinPopTimer = null;
let wrongHintTimer = null;
let baristaTimer = null;
let speakTimer = null;
let lastSpokenKey = '';

let favoriteIds = [];
let unlockedLevels = ['A1'];
let clearedLevels = [];
let activeCategoryFilter = 'all';
let eventsBound = false;
let deepLinkHandled = false;

function safeLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

let soundMuted = loadMuted(safeLocalStorage());

function renderShiftMuteButton() {
  if (!btnShiftMute) return;
  btnShiftMute.textContent = soundMuted ? '🔇' : '🔊';
  btnShiftMute.setAttribute('aria-pressed', String(soundMuted));
  btnShiftMute.setAttribute('aria-label', soundMuted ? 'เปิดเสียงเกม' : 'ปิดเสียงเกม');
  btnShiftMute.classList.toggle('is-muted', soundMuted);
}

renderShiftMuteButton();

function playSoundIfUnmuted(fn, ...args) {
  if (!soundMuted) fn(...args);
}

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

function loadLevel() {
  try {
    const saved = localStorage.getItem('pik_cafe_level');
    if (saved && ['A1', 'A2', 'B1', 'B2', 'all'].includes(saved)) return saved;
  } catch {}
  return 'A1';
}

function saveLevel(lvl) {
  selectedLevel = ['A1', 'A2', 'B1', 'B2', 'all'].includes(lvl) ? lvl : 'A1';
  if (selectLevel) selectLevel.value = selectedLevel;
  try {
    localStorage.setItem('pik_cafe_level', selectedLevel);
  } catch {}
}

function renderStoryLevelButtons() {
  if (selectedLevel !== 'all' && !unlockedLevels.includes(selectedLevel)) {
    saveLevel('A1');
  }
  storyLevelButtons.forEach((btn) => {
    const lvl = btn.dataset.storyLevel;
    const unlocked = lvl === 'all' || unlockedLevels.includes(lvl);
    const active = lvl === selectedLevel;
    btn.disabled = !unlocked;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', String(active));
    if (lvl !== 'all') {
      btn.textContent = unlocked ? lvl : `🔒 ${lvl}`;
    }
  });
}

function cancelSpeech() {
  clearTimeout(speakTimer);
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
}

function speak(text, { immediate = false, force = false } = {}) {
  if (soundMuted && !force) return;
  if (!('speechSynthesis' in window) || !text) return;
  clearTimeout(speakTimer);
  const run = () => {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 0.92;
      window.speechSynthesis.speak(utterance);
    } catch {}
  };
  if (immediate) run();
  else speakTimer = setTimeout(run, 140);
}

function attachLightDismissFallback(dialog, cardSelector = '.cafe-sheet-card') {
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
  let pressedOutside = false;
  const isOutsideCard = (event) => {
    const card = dialog.querySelector(cardSelector) || dialog;
    const rect = card.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };
  dialog.addEventListener('pointerdown', (event) => {
    pressedOutside = isOutsideCard(event);
  });
  dialog.addEventListener('pointerup', (event) => {
    if (pressedOutside && isOutsideCard(event)) dialog.close();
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

function selectLobbyTab(tabName) {
  const isMap = tabName !== 'missions';
  tabBtnMap?.classList.toggle('active', isMap);
  tabBtnMap?.setAttribute('aria-selected', String(isMap));
  tabBtnMissions?.classList.toggle('active', !isMap);
  tabBtnMissions?.setAttribute('aria-selected', String(!isMap));
  if (panelLobbyMap) panelLobbyMap.hidden = !isMap;
  if (panelLobbyMissions) panelLobbyMissions.hidden = isMap;
}

async function persistCafePatch(extraFields = {}) {
  if (!currentStudent?.uid) return true;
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
    hasLocalMetaMutation = true;
    return true;
  } catch (err) {
    console.warn('Could not persist Animal Cafe progression:', err);
    return false;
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

  let nextPlayableDay = 1;
  for (const d of CAMPAIGN_DAYS) {
    if (isDayUnlocked(d.day, cafeCampaign)) {
      nextPlayableDay = d.day;
      if ((cafeCampaign[d.id] || 0) === 0) break;
    }
  }
  nextPlayableDayNumber = nextPlayableDay;

  if (btnQuickPlayDay) {
    const nextCfg = getDayConfig(nextPlayableDay);
    const hasPlayedAny = Object.values(cafeCampaign).some((s) => s > 0);
    btnQuickPlayDay.textContent = hasPlayedAny
      ? `🚀 เปิดร้านต่อ Day ${nextCfg.day}: ${nextCfg.title}`
      : `🚀 เปิดร้าน Day 1: ${nextCfg.title}`;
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
  renderStoryLevelButtons();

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
        if (metaActionBusy) return;
        const prevState = cafeState;
        const res = claimDailyOrder(cafeState, q.id);
        if (!res.ok) return;
        metaActionBusy = true;
        btn.disabled = true;
        cafeState = res.state;
        const ok = await persistCafePatch();
        if (ok) {
          playSoundIfUnmuted(playStageClearSound);
        } else {
          cafeState = prevState;
        }
        metaActionBusy = false;
        renderCafeMetaUI();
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
        btn.disabled = cafeState.coins < nextCost || metaActionBusy;
        btn.addEventListener('click', async () => {
          if (metaActionBusy) return;
          const prevState = cafeState;
          const prevUpgrades = cafeUpgrades;
          const res = buyUpgrade(cafeState.coins, cafeUpgrades, upg.id);
          if (!res.ok) {
            showShopFeedback(res.reason, true);
            return;
          }
          metaActionBusy = true;
          btn.disabled = true;
          cafeState = { ...cafeState, coins: res.coins };
          cafeUpgrades = res.upgrades;
          const ok = await persistCafePatch();
          if (ok) {
            playSoundIfUnmuted(playStageClearSound);
            showShopFeedback(`🎉 อัปเกรด ${upg.name} เป็น Lv.${res.newLevel} แล้ว!`);
          } else {
            cafeState = prevState;
            cafeUpgrades = prevUpgrades;
            showShopFeedback('บันทึกไม่สำเร็จ กรุณาลองใหม่ครับ', true);
          }
          metaActionBusy = false;
          renderCafeMetaUI();
          renderShopItems();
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
      btn.disabled = metaActionBusy;
      btn.addEventListener('click', async () => {
        if (metaActionBusy) return;
        const prevState = cafeState;
        const prevAvatar = currentStudent?.avatarId;
        const res = equipShopItem(cafeState, item.id);
        if (!res.ok) {
          showShopFeedback(res.reason, true);
          return;
        }
        metaActionBusy = true;
        btn.disabled = true;
        cafeState = res.state;
        const extra = res.avatarId ? { avatarId: res.avatarId } : {};
        if (res.avatarId && currentStudent) currentStudent.avatarId = res.avatarId;
        const ok = await persistCafePatch(extra);
        if (ok) {
          playSoundIfUnmuted(playAnswerSound, 'correct');
          showShopFeedback(`ใช้งาน "${item.name}" แล้ว!`);
        } else {
          cafeState = prevState;
          if (currentStudent) currentStudent.avatarId = prevAvatar;
          showShopFeedback('บันทึกไม่สำเร็จ กรุณาลองใหม่ครับ', true);
        }
        metaActionBusy = false;
        renderCafeMetaUI();
        renderShopItems();
      });
    } else {
      const canAfford = cafeState.coins >= item.cost;
      btn.className = 'shop-item-btn buy';
      btn.textContent = `🪙 ปลดล็อก (${item.cost})`;
      btn.disabled = !canAfford || metaActionBusy;
      btn.addEventListener('click', async () => {
        if (metaActionBusy) return;
        const prevState = cafeState;
        const prevAvatar = currentStudent?.avatarId;
        const bought = buyShopItem(cafeState, item.id);
        if (!bought.ok) {
          showShopFeedback(bought.reason, true);
          return;
        }
        metaActionBusy = true;
        btn.disabled = true;
        const eq = equipShopItem(bought.state, item.id);
        cafeState = eq.ok ? eq.state : bought.state;
        const extra = eq.avatarId ? { avatarId: eq.avatarId } : {};
        if (eq.avatarId && currentStudent) currentStudent.avatarId = eq.avatarId;
        const ok = await persistCafePatch(extra);
        if (ok) {
          playSoundIfUnmuted(playStageClearSound);
          showShopFeedback(`🎉 ปลดล็อกและใช้งาน "${item.name}" เรียบร้อย!`);
        } else {
          cafeState = prevState;
          if (currentStudent) currentStudent.avatarId = prevAvatar;
          showShopFeedback('บันทึกไม่สำเร็จ กรุณาลองใหม่ครับ', true);
        }
        metaActionBusy = false;
        renderCafeMetaUI();
        renderShopItems();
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
  if (!hasLocalMetaMutation) {
    cafeState = normalizeCafeState(userDoc);
    cafeCampaign = normalizeCampaign(userDoc?.cafeCampaign);
    cafeUpgrades = normalizeUpgrades(userDoc?.cafeUpgrades);
  }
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
    const cat = params.get('category');
    if (cat && (cat === 'favorites' || VOCAB_CATEGORIES.some((c) => c.id === cat))) {
      activeCategoryFilter = cat;
      renderCategoryBanner();
    }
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
    const state = {
      userDoc,
      levels: getUnlockedLevels(userDoc, clearedLevelsFromClears(clears ?? [])),
    };
    if (!isSameData(state, shownState) && !isGameRunning()) applyUser(firebaseUser, userDoc, clears);
    shownState = state;
  },
  {
    onCached(user, userDoc) {
      const clears = readCache(user.uid, 'clears');
      applyUser(user, userDoc, clears);
      shownState = {
        userDoc,
        levels: getUnlockedLevels(userDoc, clearedLevelsFromClears(clears ?? [])),
      };
    },
  },
);

function isGameRunning() {
  return (
    Boolean(gameStageScreen && !gameStageScreen.hidden) ||
    Boolean(summaryScreen && !summaryScreen.hidden)
  );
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
  if (selectedLevel !== 'all' && !unlockedLevels.includes(selectedLevel)) {
    saveLevel('A1');
  } else {
    selectLevel.value = selectedLevel;
  }
  renderStoryLevelButtons();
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

// =========================================================================
// Persistent Table & Dish DOM
// =========================================================================

function initDashTables(count) {
  if (!dashTablesGrid) return;
  dashTablesGrid.dataset.tables = String(count);
  dashTablesGrid.replaceChildren();

  tableViews = Array.from({ length: count }, (_, i) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'dash-table-card empty';
    card.dataset.tableIndex = String(i);
    card.disabled = true;

    const emptyView = document.createElement('div');
    emptyView.className = 'table-view-empty';
    const emptyIcon = document.createElement('div');
    emptyIcon.className = 'table-empty-icon';
    emptyIcon.textContent = '🪑';
    const emptyLbl = document.createElement('span');
    emptyLbl.className = 'table-empty-label';
    emptyLbl.textContent = `โต๊ะ ${i + 1} (ว่าง)`;
    emptyView.append(emptyIcon, emptyLbl);

    const tipView = document.createElement('div');
    tipView.className = 'table-view-tip';
    tipView.hidden = true;
    const tipAmt = document.createElement('div');
    tipAmt.className = 'table-tip-amount';
    const tipCta = document.createElement('span');
    tipCta.className = 'table-tip-cta';
    tipCta.textContent = 'แตะเก็บตัง!';
    tipView.append(tipAmt, tipCta);

    const waitingView = document.createElement('div');
    waitingView.className = 'table-view-waiting';
    waitingView.hidden = true;

    const topRow = document.createElement('div');
    topRow.className = 'table-label-row';
    const numSpan = document.createElement('span');
    numSpan.textContent = `โต๊ะ ${i + 1}`;
    const vipPill = document.createElement('span');
    vipPill.className = 'table-vip-pill';
    vipPill.textContent = '🌟 VIP ×3';
    vipPill.hidden = true;
    const moodBadge = document.createElement('span');
    moodBadge.className = 'table-mood-badge';
    moodBadge.textContent = '😊';
    topRow.append(numSpan, vipPill, moodBadge);

    const custRow = document.createElement('div');
    custRow.className = 'table-customer-row';
    const emoji = document.createElement('div');
    emoji.className = 'table-customer-emoji';
    const menuIcon = document.createElement('span');
    menuIcon.className = 'table-menu-icon';
    custRow.append(emoji, menuIcon);

    const wordEl = document.createElement('div');
    wordEl.className = 'table-order-word';

    const pWrap = document.createElement('div');
    pWrap.className = 'patience-bar-wrapper';
    const pFill = document.createElement('div');
    pFill.className = 'patience-bar-fill';
    pWrap.appendChild(pFill);

    const leavingView = document.createElement('div');
    leavingView.className = 'table-view-leaving';
    leavingView.hidden = true;
    const leavingEmoji = document.createElement('div');
    leavingEmoji.className = 'table-leaving-emoji';
    const leavingBadge = document.createElement('span');
    leavingBadge.className = 'table-leaving-badge';
    leavingView.append(leavingEmoji, leavingBadge);

    waitingView.append(topRow, custRow, wordEl, pWrap);
    card.append(emptyView, tipView, leavingView, waitingView);
    dashTablesGrid.appendChild(card);

    return {
      card,
      emptyView,
      tipView,
      leavingView,
      leavingEmoji,
      leavingBadge,
      waitingView,
      tipAmt,
      vipPill,
      moodBadge,
      emoji,
      menuIcon,
      wordEl,
      pFill,
      prevStatus: 'empty',
      prevWordId: '',
      prevCustomerId: '',
      prevTip: -1,
      prevSpawnSeq: 0,
    };
  });
}

function patchDashTables() {
  if (!session) return;
  for (let i = 0; i < session.tables.length; i++) {
    const t = session.tables[i];
    const v = tableViews[i];
    if (!v) continue;

    if (t.status !== v.prevStatus) {
      v.emptyView.hidden = t.status !== 'empty';
      v.tipView.hidden = t.status !== 'tip';
      v.leavingView.hidden = t.status !== 'leaving';
      v.waitingView.hidden = t.status !== 'waiting';
      v.card.disabled = t.status !== 'waiting' && t.status !== 'tip';
      v.card.classList.toggle('empty', t.status === 'empty');
      v.card.classList.toggle('tip', t.status === 'tip');
      v.card.classList.toggle('leaving-happy', t.status === 'leaving' && t.leaveReason === 'happy');
      v.card.classList.toggle('leaving-angry', t.status === 'leaving' && t.leaveReason === 'angry');
      if (t.status === 'leaving') {
        v.leavingEmoji.textContent = t.customer?.emoji || '🐱';
        v.leavingBadge.textContent =
          t.leaveReason === 'happy' ? `💖 +${t.tipAmount} 🪙` : '💢 รอนานเกินไป!';
      }
      v.prevStatus = t.status;
    }

    if (t.status === 'leaving') {
      v.card.classList.remove('selected', 'vip', 'urgent', 'angry');
      continue;
    }

    if (t.status === 'tip') {
      if (t.tipAmount !== v.prevTip) {
        v.tipAmt.textContent = `🪙 +${t.tipAmount}`;
        v.prevTip = t.tipAmount;
      }
      v.card.setAttribute('aria-label', `โต๊ะ ${i + 1} มีทิป +${t.tipAmount} เหรียญ แตะเพื่อเก็บ`);
      v.card.classList.remove('selected', 'vip', 'urgent', 'angry');
      continue;
    }

    if (t.status === 'empty') {
      v.card.setAttribute('aria-label', `โต๊ะ ${i + 1} ว่าง`);
      v.card.classList.remove('selected', 'vip', 'urgent', 'angry');
      continue;
    }

    const ratio = Math.max(0, Math.min(1, t.patienceMs / t.maxPatienceMs));
    const isSelected = session.selectedTable === i;
    const isUrgent = ratio <= 0.25;
    const isVip = Boolean(t.customer?.isVip);

    if (t.spawnSeq && t.spawnSeq !== v.prevSpawnSeq) {
      v.prevSpawnSeq = t.spawnSeq;
      v.waitingView.classList.remove('anim-slide-in');
      void v.waitingView.offsetWidth;
      v.waitingView.classList.add('anim-slide-in');
    }

    if (t.customer?.id !== v.prevCustomerId) {
      v.emoji.textContent = t.customer?.emoji || '🐱';
      v.vipPill.hidden = !isVip;
      v.prevCustomerId = t.customer?.id || '';
    }
    if (t.word?.id !== v.prevWordId) {
      v.wordEl.textContent = t.word?.word || '';
      v.menuIcon.textContent = t.menuIcon || '☕';
      v.prevWordId = t.word?.id || '';
    }

    v.moodBadge.textContent = ratio > 0.5 ? '😊' : ratio > 0.25 ? '😓' : '💢';
    v.pFill.style.transform = `scaleX(${ratio})`;
    v.pFill.style.backgroundColor = ratio > 0.5 ? '#10b981' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
    v.card.setAttribute(
      'aria-label',
      `โต๊ะ ${i + 1} สั่งคำว่า ${t.word?.word || ''} ${isUrgent ? 'ลูกค้าใกล้หมดความอดทน' : ''}`.trim(),
    );

    v.card.classList.toggle('selected', isSelected);
    v.card.classList.toggle('vip', isVip);
    v.card.classList.toggle('urgent', isUrgent);
    v.card.classList.toggle('angry', t.angryFlashMs > 0);
  }
}

function initDishButtons() {
  if (!dishesContainer) return;
  dishesContainer.replaceChildren();
  dishButtons = Array.from({ length: 4 }, (_, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dish-btn';
    btn.dataset.dishIndex = String(i);
    btn.hidden = true;
    dishesContainer.appendChild(btn);
    return btn;
  });
}

function handleTableInteract(tableIndex) {
  if (!session || session.state !== 'playing' || session.paused) return;
  const t = session.tables[tableIndex];
  if (!t || t.status === 'empty') return;

  if (t.status === 'tip') {
    const res = collectTip(session, tableIndex);
    if (res.ok) {
      playSoundIfUnmuted(playAnswerSound, 'correct');
      triggerCoinPop(res.speedy ? `✨ เก็บไว! +${res.amount} 🪙` : `+${res.amount} 🪙 เก็บแล้ว!`);
      renderDashHUD();
      patchDashTables();
    }
    return;
  }

  if (t.status === 'waiting' && selectTable(session, tableIndex)) {
    patchDashTables();
    renderServingDock(true);
  }
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function spawnFlyingDish(menuIcon, fromEl, toEl) {
  if (prefersReducedMotion() || !fromEl || !toEl || typeof fromEl.getBoundingClientRect !== 'function') return;
  const from = fromEl.getBoundingClientRect();
  const to = toEl.getBoundingClientRect();
  if (!from.width || !to.width) return;

  const startX = from.left + from.width / 2;
  const startY = from.top + from.height / 2;
  const endX = to.left + to.width / 2;
  const endY = to.top + to.height / 2;
  const midX = (startX + endX) / 2;
  const midY = Math.min(startY, endY) - 65;

  const el = document.createElement('span');
  el.className = 'flying-dish-particle';
  el.textContent = menuIcon || '☕';
  document.body.appendChild(el);

  if (typeof el.animate === 'function') {
    const anim = el.animate(
      [
        { transform: `translate(${startX - 16}px, ${startY - 16}px) scale(0.75) rotate(-12deg)`, opacity: 0.95 },
        { transform: `translate(${midX - 16}px, ${midY - 16}px) scale(1.22) rotate(8deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${endX - 16}px, ${endY - 16}px) scale(0.95) rotate(0deg)`, opacity: 0 },
      ],
      { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
    );
    anim.onfinish = () => el.remove();
  } else {
    el.remove();
  }
}

function bumpHudCoins() {
  if (!hudCoinsCollected) return;
  hudCoinsCollected.classList.remove('hud-coin-bump');
  void hudCoinsCollected.offsetWidth;
  hudCoinsCollected.classList.add('hud-coin-bump');
}

function spawnFlyingCoins(count, fromEl, toEl) {
  if (prefersReducedMotion() || !fromEl || !toEl || typeof fromEl.getBoundingClientRect !== 'function') return;
  const from = fromEl.getBoundingClientRect();
  const to = toEl.getBoundingClientRect();
  if (!from.width || !to.width) return;

  const startX = from.left + from.width / 2;
  const startY = from.top + from.height / 2;
  const endX = to.left + to.width / 2;
  const endY = to.top + to.height / 2;

  for (let i = 0; i < count; i++) {
    const coin = document.createElement('span');
    coin.className = 'flying-coin-particle';
    coin.textContent = '🪙';
    document.body.appendChild(coin);

    const spreadX = (i - (count - 1) / 2) * 18;
    const delay = 90 + i * 55;
    if (typeof coin.animate === 'function') {
      const anim = coin.animate(
        [
          { transform: `translate(${startX + spreadX - 10}px, ${startY - 10}px) scale(0.7)`, opacity: 0 },
          { transform: `translate(${startX + spreadX - 10}px, ${startY - 34}px) scale(1.15)`, opacity: 1, offset: 0.25 },
          { transform: `translate(${endX - 10}px, ${endY - 10}px) scale(0.85)`, opacity: 0.2 },
        ],
        { duration: 480, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
      );
      anim.onfinish = () => {
        coin.remove();
        if (i === count - 1) bumpHudCoins();
      };
    } else {
      coin.remove();
    }
  }
}

function handleDishInteract(btn) {
  if (!session || session.state !== 'playing' || session.paused) return;
  if (!btn || btn.disabled || btn.hidden) return;
  const choice = btn.dataset.choice;
  if (!choice) return;

  const activeTable = session.tables[session.selectedTable];
  const servedMenuIcon = activeTable?.menuIcon || '☕';
  const servedTableCard = tableViews[session.selectedTable]?.card;

  const res = serveSelectedTable(session, choice);
  if (!res.ok) return;

  if (res.correct) {
    if (currentStudent?.uid) {
      recordDailyGoalActivity(currentStudent.uid, 1);
    }
    playSoundIfUnmuted(playCashRegisterSound);
    bounceBarista();
    spawnFlyingDish(servedMenuIcon, dashBaristaImg, servedTableCard);
    spawnFlyingCoins(res.isVip ? 5 : 3, servedTableCard, hudCoinsCollected);
    const comboText = res.comboBonus > 0 ? ` (+${res.comboBonus} คอมโบ)` : '';
    triggerCoinPop(
      res.isVip
        ? `🌟 เสิร์ฟ VIP! รับทิป +${res.tipAmount} 🪙`
        : `รับทิป +${res.tipAmount} 🪙${comboText}`,
    );
    if (dashWrongHint) dashWrongHint.hidden = true;
    renderDashHUD();
    patchDashTables();
    renderServingDock(true);
  } else {
    playSoundIfUnmuted(playAnswerSound, 'wrong');
    btn.classList.add('wrong');
    btn.disabled = true;
    showWrongHint();
    renderDashHUD();
    patchDashTables();
  }
}

function cleanupShift() {
  clearInterval(tickInterval);
  tickInterval = null;
  bgmPlayer.stop();
  clearTimeout(coinPopTimer);
  clearTimeout(wrongHintTimer);
  clearTimeout(baristaTimer);
  cancelSpeech();
  document.body.classList.remove('dash-playing');
  if (dashPauseOverlay) dashPauseOverlay.hidden = true;
  if (dashWrongHint) dashWrongHint.hidden = true;
  if (coinPop) coinPop.hidden = true;
  if (hudRushHour) hudRushHour.hidden = true;
}

function pauseShift(mode = 'pause') {
  if (!session || session.state !== 'playing') return;
  if (!session.paused) {
    setPaused(session, true);
    bgmPlayer.stop();
    cancelSpeech();
  }

  const isQuitMode = mode === 'quit';
  if (pauseOverlayIcon) pauseOverlayIcon.textContent = isQuitMode ? '🚪' : '⏸️';
  if (pauseOverlayTitle) {
    pauseOverlayTitle.textContent = isQuitMode ? 'ยืนยันออกจากรอบนี้?' : 'พักร้านชั่วคราว';
  }
  if (pauseOverlayDesc) {
    pauseOverlayDesc.textContent = isQuitMode
      ? 'หากออกตอนนี้ ยอดขายและดาวในรอบนี้จะยังไม่ถูกบันทึกนะ'
      : 'เวลานับถอยหลังและอารมณ์ลูกค้าหยุดไว้ให้แล้วครับ';
  }
  if (btnResumeShift) {
    btnResumeShift.textContent = isQuitMode ? '▶️ เล่นต่อ' : '▶️ เปิดร้านเล่นต่อ';
  }
  if (btnPauseQuit) {
    btnPauseQuit.textContent = isQuitMode ? '✕ ยืนยันออกจากรอบนี้' : '✕ ออกจากรอบนี้';
    btnPauseQuit.classList.toggle('is-danger', isQuitMode);
  }

  if (dashPauseOverlay) {
    dashPauseOverlay.hidden = false;
    requestAnimationFrame(() => btnResumeShift?.focus());
  }
}

function resumeShift() {
  if (!session || session.state !== 'playing' || !session.paused) return;
  setPaused(session, false);
  if (dashPauseOverlay) dashPauseOverlay.hidden = true;
  if (!soundMuted) bgmPlayer.start(isRushHour(session));
}

function quitShiftToLobby() {
  cleanupShift();
  session = null;
  gameStageScreen.hidden = true;
  summaryScreen.hidden = true;
  lobbyScreen.hidden = false;
  renderCafeMetaUI();
}

function setupEvents() {
  attachLightDismissFallback(shopDialog, '.cafe-sheet-card');
  attachLightDismissFallback(albumDialog, '.cafe-sheet-card');
  attachLightDismissFallback(storyDialog, '.cafe-sheet-card');

  tabBtnMap?.addEventListener('click', () => selectLobbyTab('map'));
  tabBtnMissions?.addEventListener('click', () => selectLobbyTab('missions'));

  btnQuickPlayDay?.addEventListener('click', () => {
    openDayStory(nextPlayableDayNumber);
  });

  btnOpenShop?.addEventListener('click', openShopModal);
  btnSummaryShop?.addEventListener('click', openShopModal);
  btnCloseShop?.addEventListener('click', () => shopDialog?.close());

  btnOpenAlbum?.addEventListener('click', openAlbumModal);
  btnCloseAlbum?.addEventListener('click', () => albumDialog?.close());
  btnCloseStory?.addEventListener('click', () => storyDialog?.close());
  btnClearCategory?.addEventListener('click', () => {
    activeCategoryFilter = 'all';
    renderCategoryBanner();
  });

  dashTablesGrid?.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const card = e.target.closest('.dash-table-card');
    if (!card || card.disabled) return;
    e.preventDefault();
    handleTableInteract(Number(card.dataset.tableIndex));
  });

  dashTablesGrid?.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    const card = e.target.closest('.dash-table-card');
    if (!card || card.disabled) return;
    handleTableInteract(Number(card.dataset.tableIndex));
  });

  dishesContainer?.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const btn = e.target.closest('.dish-btn');
    if (!btn || btn.disabled) return;
    e.preventDefault();
    handleDishInteract(btn);
  });

  dishesContainer?.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    const btn = e.target.closest('.dish-btn');
    if (!btn || btn.disabled) return;
    handleDishInteract(btn);
  });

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

  storyLevelButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const lvl = btn.dataset.storyLevel;
      if (!lvl || btn.disabled) return;
      saveLevel(lvl);
      renderStoryLevelButtons();
    });
  });

  selectLevel?.addEventListener('change', () => {
    saveLevel(selectLevel.value);
    renderStoryLevelButtons();
  });

  btnStartDay?.addEventListener('click', () => {
    storyDialog?.close();
    startDayShift(pendingDayNumber);
  });

  btnPauseShift?.addEventListener('click', () => pauseShift('pause'));
  btnQuitShift?.addEventListener('click', () => pauseShift('quit'));
  btnResumeShift?.addEventListener('click', resumeShift);
  btnPauseQuit?.addEventListener('click', quitShiftToLobby);

  btnShiftMute?.addEventListener('click', () => {
    soundMuted = !soundMuted;
    saveMuted(safeLocalStorage(), soundMuted);
    if (soundMuted) {
      bgmPlayer.stop();
      cancelSpeech();
    } else if (session?.state === 'playing' && !session.paused) {
      bgmPlayer.start(isRushHour(session));
    }
    renderShiftMuteButton();
  });

  btnOrderAudio?.addEventListener('click', () => {
    const active = session?.tables?.[session.selectedTable];
    if (active?.word?.word) speak(active.word.word, { immediate: true, force: true });
  });

  btnNextDay?.addEventListener('click', () => {
    const nextDay = Math.min(12, lastPlayedDay + 1);
    summaryScreen.hidden = true;
    lobbyScreen.hidden = false;
    selectLobbyTab('map');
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
    selectLobbyTab('map');
    renderCafeMetaUI();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && session?.state === 'playing') {
      e.preventDefault();
      if (session.paused) resumeShift();
      else pauseShift('pause');
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && session?.state === 'playing') {
      pauseShift('pause');
    }
  });
  window.addEventListener('pagehide', cleanupShift);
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

function showWrongHint() {
  if (!dashWrongHint) return;
  clearTimeout(wrongHintTimer);
  dashWrongHint.textContent = 'เกือบถูกแล้ว! ลองดูตัวเลือกอื่นอีกทีนะ 💪';
  dashWrongHint.hidden = false;
  wrongHintTimer = setTimeout(() => {
    dashWrongHint.hidden = true;
  }, 1100);
}

function bounceBarista() {
  if (!dashBaristaImg) return;
  clearTimeout(baristaTimer);
  dashBaristaImg.classList.add('serving');
  baristaTimer = setTimeout(() => dashBaristaImg.classList.remove('serving'), 220);
}

function formatClock(ms) {
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `⏱️ ${mins}:${String(secs).padStart(2, '0')}`;
}

function renderCategoryBanner() {
  if (!cafeCategoryBanner || !cafeCategoryLabel) return;
  if (activeCategoryFilter === 'all') {
    cafeCategoryBanner.hidden = true;
    return;
  }
  if (activeCategoryFilter === 'favorites') {
    cafeCategoryLabel.textContent = '📚 เสิร์ฟเฉพาะหมวด: ⭐ คำศัพท์ที่บันทึกไว้';
  } else {
    const found = VOCAB_CATEGORIES.find((c) => c.id === activeCategoryFilter);
    cafeCategoryLabel.textContent = `📚 เสิร์ฟเฉพาะหมวด: ${found ? `${found.icon} ${found.name}` : activeCategoryFilter}`;
  }
  cafeCategoryBanner.hidden = false;
}

function launchCafeConfetti() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;

  const existing = document.getElementById('cafe-confetti-canvas');
  if (existing) existing.remove();
  const canvas = document.createElement('canvas');
  canvas.id = 'cafe-confetti-canvas';
  canvas.className = 'cafe-confetti-canvas';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const colors = ['#f59e0b', '#22c55e', '#ec4899', '#3b82f6', '#a855f7', '#fde047'];
  const particles = Array.from({ length: 65 }, () => ({
    x: Math.random() * canvas.width,
    y: -10 - Math.random() * 120,
    w: 7 + Math.random() * 6,
    h: 5 + Math.random() * 5,
    vx: (Math.random() - 0.5) * 4,
    vy: 2.5 + Math.random() * 4,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.25,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  let frames = 0;
  function step() {
    frames += 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (frames < 110) requestAnimationFrame(step);
    else canvas.remove();
  }
  requestAnimationFrame(step);
}

function buildSmartWordPool(level) {
  if (activeCategoryFilter === 'favorites') {
    const favItems = getFavoriteVocabItems(favoriteIds).filter((w) =>
      level === 'all' ? unlockedLevels.includes(w.level) : w.level === level,
    );
    if (favItems.length >= 4) return favItems;
  } else if (activeCategoryFilter !== 'all') {
    const catItems = VOCAB_ITEMS.filter(
      (w) =>
        w.category === activeCategoryFilter &&
        (level === 'all' ? unlockedLevels.includes(w.level) : w.level === level),
    );
    if (catItems.length >= 4) return catItems;
  }

  const baseWords = getRandomWords(100, { level, allowedLevels: unlockedLevels });
  if (favoriteIds.length === 0) return baseWords;

  const favItems = getFavoriteVocabItems(favoriteIds).filter((w) =>
    level === 'all' ? unlockedLevels.includes(w.level) : w.level === level,
  );
  if (favItems.length === 0) return baseWords;

  const seen = new Set();
  const merged = [];
  for (const w of [...favItems.slice(0, 25), ...baseWords]) {
    if (!seen.has(w.id)) {
      seen.add(w.id);
      merged.push(w);
    }
  }
  return merged;
}

function startDayShift(dayNumber) {
  const level = selectedLevel || selectLevel?.value || 'A1';
  if (level !== 'all' && !unlockedLevels.includes(level)) {
    return;
  }

  const wordPool = buildSmartWordPool(level);
  if (wordPool.length === 0) return;

  cleanupShift();
  lastPlayedDay = dayNumber;
  session = createDashSession({
    dayNumber,
    difficultyId: selectedDifficulty,
    wordPool,
    upgrades: cafeUpgrades,
  });
  lastSpokenKey = '';

  document.body.classList.add('dash-playing');
  lobbyScreen.hidden = true;
  summaryScreen.hidden = true;
  gameStageScreen.hidden = false;

  const [g1, g2, g3] = session.goals;
  if (goalMark1) goalMark1.style.left = `${Math.min(95, Math.round((g1 / g3) * 100))}%`;
  if (goalMark2) goalMark2.style.left = `${Math.min(96, Math.round((g2 / g3) * 100))}%`;
  if (goalMark3) goalMark3.style.left = '98%';

  initDashTables(session.tables.length);
  initDishButtons();
  renderShiftMuteButton();
  renderDashHUD();
  patchDashTables();
  renderServingDock(true);
  if (!soundMuted) {
    playDoorBellSound();
    bgmPlayer.start(false);
  }

  const STEP_MS = 100;
  tickInterval = setInterval(() => {
    if (!session || session.state !== 'playing') {
      clearInterval(tickInterval);
      return;
    }
    if (session.paused) return;

    const prevSelected = session.selectedTable;
    const prevWord = session.tables[prevSelected]?.word?.id || '';

    const tick = tickDashSession(session, STEP_MS);
    bgmPlayer.setRush(isRushHour(session));
    if (tick.leftTables.length > 0) {
      playSoundIfUnmuted(playAnswerSound, 'wrong');
    }
    if (tick.spawnedTables.length > 0) {
      const hasVip = tick.spawnedTables.some((idx) => session.tables[idx]?.customer?.isVip);
      playSoundIfUnmuted(hasVip ? playVipArrivalSound : playDoorBellSound);
    }

    if (tick.finished) {
      clearInterval(tickInterval);
      finishDayShift();
      return;
    }

    renderDashHUD();
    patchDashTables();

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
  if (dashGoalCard) dashGoalCard.classList.toggle('rush', rush);

  if (hudStreak) {
    if (session.streak >= 6) {
      hudStreak.className = 'cafe-streak-badge fire';
      hudStreak.textContent = `🔥🔥 ${session.streak}x`;
    } else if (session.streak >= 3) {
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

function renderServingDock(shouldSpeak = false) {
  if (!session) return;
  const table = session.tables[session.selectedTable];

  if (!table || table.status !== 'waiting' || !table.word) {
    if (dashActiveTableLabel) dashActiveTableLabel.textContent = 'รอลูกค้า';
    if (orderLevelTag) orderLevelTag.textContent = '—';
    if (orderWord) orderWord.textContent = 'แตะเก็บตังหรือรอลูกค้า…';
    for (const btn of dishButtons) {
      btn.hidden = true;
    }
    return;
  }

  if (dashActiveTableLabel) {
    const prefix = `โต๊ะ ${table.index + 1} · ${table.menuIcon || '☕'}`;
    dashActiveTableLabel.textContent = table.customer?.isVip
      ? `${prefix} 🌟 ${table.customer.name}`
      : `${prefix} ${table.customer?.name || ''}`;
  }
  if (orderLevelTag) orderLevelTag.textContent = table.word.level || 'A1';
  if (orderWord) orderWord.textContent = table.word.word;

  const speakKey = `${table.index}:${table.word.id}`;
  if (shouldSpeak && speakKey !== lastSpokenKey) {
    lastSpokenKey = speakKey;
    speak(table.word.word);
  }

  for (let i = 0; i < dishButtons.length; i++) {
    const btn = dishButtons[i];
    const choice = table.choices[i];
    if (!choice) {
      btn.hidden = true;
      continue;
    }
    const alreadyWrong = table.wrongChoices.includes(choice);
    btn.hidden = false;
    btn.textContent = choice;
    btn.dataset.choice = choice;
    btn.disabled = alreadyWrong;
    btn.classList.toggle('wrong', alreadyWrong);
  }
}

async function finishDayShift() {
  cleanupShift();

  const summary = getDashSummary(session);
  const prevBestStars = cafeCampaign[summary.dayId] || 0;
  const starBonus = calculateNewStarBonus(prevBestStars, summary.stars);
  const streakRes = recordStreakActivity(currentStudent?.streak);

  const { state: nextCafeState, coinsGained, newlyUnlockedCustomers } = applyGameToCafeState(
    cafeState,
    summary,
  );
  const totalBonusCoins = starBonus + streakRes.bonusCoins;
  cafeState = {
    ...nextCafeState,
    coins: addCoinsCapped(nextCafeState.coins, totalBonusCoins),
  };

  if (summary.stars > prevBestStars) {
    cafeCampaign = { ...cafeCampaign, [summary.dayId]: summary.stars };
  }

  gameStageScreen.hidden = true;
  summaryScreen.hidden = false;

  if (receiptDayBadge) {
    receiptDayBadge.textContent = `🧾 ใบเสร็จปิดร้าน · Day ${summary.day} (${summary.dayTitle})`;
  }

  if (summary.passed) {
    playSoundIfUnmuted(playStageClearSound);
    if (summary.stars >= 2) launchCafeConfetti();
    summaryIcon.textContent = summary.stars === 3 ? '👑' : '🎉';
    summaryTitle.textContent =
      summary.stars === 3
        ? 'สุดยอดเซียนคาเฟ่! คว้า 3 ดาวเต็ม!'
        : `ผ่าน Day ${summary.day} แล้ว! ปลดล็อกวันถัดไป!`;
  } else {
    playSoundIfUnmuted(playStageFailedSound);
    summaryIcon.textContent = '🥺';
    summaryTitle.textContent = `ยอดขายยังไม่ถึงเป้า ${summary.goals[0]} 🪙 — ลองเปิดร้านใหม่นะ!`;
  }

  summaryStars.textContent = '⭐'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars);
  if (sumCoinsGained) sumCoinsGained.textContent = `+${coinsGained + totalBonusCoins}`;
  if (sumCoinsTotal) sumCoinsTotal.textContent = cafeState.coins.toLocaleString();
  if (sumStarBonus) {
    const notes = [];
    if (starBonus > 0) notes.push(`✨ โบนัสดาวใหม่ +${starBonus} 🪙`);
    if (streakRes.bonusCoins > 0) {
      notes.push(`🔥 โบนัส Streak ${streakRes.streak.current} วัน +${streakRes.bonusCoins} 🪙`);
    }
    if (notes.length > 0) {
      sumStarBonus.textContent = notes.join(' · ');
      sumStarBonus.hidden = false;
    } else {
      sumStarBonus.hidden = true;
    }
  }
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

  const extraFields = {
    speedCafeStats: {
      highScore: Math.max(summary.score, prevHighScore),
      maxCombo: Math.max(summary.maxStreak, prevMaxCombo),
      lastPlayedAt: new Date().toISOString(),
    },
    ...(streakRes.changed ? { streak: streakRes.streak } : {}),
  };
  await persistCafePatch(extraFields);
  renderCafeMetaUI();

  const uniqueMissed = [
    ...new Map(summary.missedWords.filter(Boolean).map((w) => [w.id || w.word, w])).values(),
  ];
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
      textEl.addEventListener('click', () => speak(w.word, { immediate: true, force: true }));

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
