import { doc, setDoc } from 'firebase/firestore';
import { requireLogin } from '../lib/auth-guard.js';
import { db } from '../lib/firebase.js';
import { getRandomWords, CATEGORIES as VOCAB_CATEGORIES, VOCAB_ITEMS } from '../lib/vocab-data.js';
import {
  CAFE_SEASONS,
  SEASON_IDS,
  DAYS_PER_SEASON,
  MAX_STARS_PER_SEASON,
  ENDLESS_WAVE_SIZE,
  CAFE_UPGRADES,
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_DAYS,
  getSeasonConfig,
  normalizeUpgrades,
  normalizeCampaign,
  isSeasonUnlocked,
  getUnlockedSeasons,
  getNextSeasonId,
  getVipChallengeLevel,
  isDayUnlocked,
  getSeasonStars,
  getTotalCampaignStars,
  getDayConfig,
  getScaledGoals,
  calculateNewStarBonus,
  buyUpgrade,
  createDashSession,
  setPaused,
  finishEndlessShift,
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
  getAlbumMilestonesStatus,
  claimAlbumMilestone,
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
const seasonSelectorBar = document.getElementById('season-selector-bar');
const chapterSelectorBar = document.getElementById('chapter-selector-bar');
const seasonBannerTitle = document.getElementById('season-banner-title');
const seasonBannerSub = document.getElementById('season-banner-sub');
const campaignMapContainer = document.getElementById('campaign-map-container');
const btnQuickPlayDay = document.getElementById('btn-quick-play-day');
const btnEndlessShift = document.getElementById('btn-endless-shift');
const endlessBestPill = document.getElementById('endless-best-pill');

// Lobby Tabs
const tabBtnMap = document.getElementById('tab-btn-map');
const tabBtnMissions = document.getElementById('tab-btn-missions');
const panelLobbyMap = document.getElementById('panel-lobby-map');
const panelLobbyMissions = document.getElementById('panel-lobby-missions');

const lobbyScreen = document.getElementById('cafe-lobby');
const gameStageScreen = document.getElementById('cafe-game-stage');
const summaryScreen = document.getElementById('cafe-summary');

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
const btnStartDay = document.getElementById('btn-start-day');

// Dash Game HUD & Floor
const btnQuitShift = document.getElementById('btn-quit-shift');
const btnPauseShift = document.getElementById('btn-pause-shift');
const btnShiftMute = document.getElementById('btn-shift-mute');
const btnResumeShift = document.getElementById('btn-resume-shift');
const btnReplayCoach = document.getElementById('btn-replay-coach');
const btnPauseQuit = document.getElementById('btn-pause-quit');
const dashCoachBar = document.getElementById('dash-coach-bar');
const dashCoachStep = document.getElementById('dash-coach-step');
const dashCoachText = document.getElementById('dash-coach-text');
const btnCoachNext = document.getElementById('btn-coach-next');
const dashBaristaRow = document.getElementById('dash-barista-row');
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
const cafeStageBox = document.getElementById('cafe-stage-box');
const dashQueueSlots = document.getElementById('dash-queue-slots');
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
const summaryLevelAdvice = document.getElementById('summary-level-advice');
const summaryLevelAdviceText = document.getElementById('summary-level-advice-text');
const btnStepDownSeason = document.getElementById('btn-step-down-season');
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
const albumMilestonesBar = document.getElementById('album-milestones-bar');
const albumClaimableBadge = document.getElementById('album-claimable-badge');
const albumGrid = document.getElementById('album-grid');

// State
let currentStudent = null;
let cafeState = normalizeCafeState({});
let cafeCampaign = normalizeCampaign({});
let cafeUpgrades = normalizeUpgrades({});
let selectedSeasonId = loadSelectedSeason();
let selectedChapterId = null;
let grammarUnlockedLevels = ['A1'];
let pendingSeasonId = 'A1';
let pendingDayNumber = 1;
let nextPlayableSeasonId = 'A1';
let nextPlayableDayNumber = 1;
let lastPlayedSeasonId = 'A1';
let lastPlayedDay = 1;
let lastPlayedMode = 'campaign';
let nextSummaryTarget = null;
let recommendedLowerSeason = null;
let seasonNoticeText = '';
let lastQueueKey = '';
let coachStep = 0;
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

function loadSelectedSeason() {
  try {
    const saved = localStorage.getItem('pik_cafe_season');
    if (saved && SEASON_IDS.includes(saved)) return saved;
  } catch {}
  return 'A1';
}

function saveSelectedSeason(seasonId) {
  selectedSeasonId = SEASON_IDS.includes(seasonId) ? seasonId : 'A1';
  try {
    localStorage.setItem('pik_cafe_season', selectedSeasonId);
  } catch {}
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

function getEndlessBestDishes() {
  let localBest = 0;
  try {
    localBest = parseInt(localStorage.getItem('pik_cafe_endless_best') || '0', 10) || 0;
  } catch {}
  const cloudBest = Number(currentStudent?.speedCafeStats?.endlessBestDishes) || 0;
  return Math.max(localBest, cloudBest);
}

function renderEndlessPill() {
  if (!endlessBestPill) return;
  const bestDishes = getEndlessBestDishes();
  endlessBestPill.textContent =
    bestDishes > 0
      ? `🏆 สถิติสูงสุด ${bestDishes} จาน · ❤️❤️❤️ ใช้ศัพท์รอบ ${selectedSeasonId}`
      : `❤️❤️❤️ เสิร์ฟเพลินๆ เก็บเหรียญได้ตลอด (รอบ ${selectedSeasonId})`;
}

function renderSeasonSelector() {
  if (!seasonSelectorBar) return;
  if (!isSeasonUnlocked(selectedSeasonId, cafeCampaign, grammarUnlockedLevels)) {
    saveSelectedSeason('A1');
  }

  seasonSelectorBar.replaceChildren();
  for (const s of CAFE_SEASONS) {
    const unlocked = isSeasonUnlocked(s.id, cafeCampaign, grammarUnlockedLevels);
    const active = s.id === selectedSeasonId;
    const stars = getSeasonStars(cafeCampaign, s.id);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `season-tab-btn${active ? ' active' : ''}${unlocked ? '' : ' locked'}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(active));
    btn.setAttribute(
      'aria-label',
      unlocked
        ? `${s.title} ${s.badge} ${stars} จาก ${MAX_STARS_PER_SEASON} ดาว`
        : `${s.title} ${s.badge} ยังไม่ปลดล็อก`,
    );

    const lbl = document.createElement('span');
    lbl.className = 'season-tab-label';
    lbl.textContent = unlocked ? `${s.icon} ${s.id}` : `🔒 ${s.id}`;

    const starEl = document.createElement('span');
    starEl.className = 'season-tab-stars';
    starEl.textContent = unlocked ? `⭐ ${stars}/${MAX_STARS_PER_SEASON}` : 'ล็อก';

    btn.append(lbl, starEl);
    btn.addEventListener('click', () => {
      if (unlocked) {
        seasonNoticeText = '';
        saveSelectedSeason(s.id);
        selectedChapterId = null;
        renderSeasonSelector();
        renderEndlessPill();
        renderCampaignMap();
      } else {
        seasonNoticeText = `🔒 ${s.desc}`;
        if (seasonBannerSub) seasonBannerSub.textContent = seasonNoticeText;
      }
    });

    seasonSelectorBar.appendChild(btn);
  }

  const activeSeason = getSeasonConfig(selectedSeasonId);
  if (seasonBannerTitle) {
    seasonBannerTitle.textContent = `${activeSeason.icon} ${activeSeason.title} · ${activeSeason.badge}`;
  }
  if (seasonBannerSub) {
    seasonBannerSub.textContent =
      seasonNoticeText ||
      `${activeSeason.desc} · ทิป ×${activeSeason.tipMultiplier}`;
  }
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

  const totalStars = getTotalCampaignStars(cafeCampaign);
  if (lobbyStarsTotal) lobbyStarsTotal.textContent = String(totalStars);

  const unlockedCount = ALL_CUSTOMERS.filter((c) => (cafeState.album[c.id] || 0) > 0).length;
  if (lobbyAlbumCount) lobbyAlbumCount.textContent = `${unlockedCount}/${ALL_CUSTOMERS.length}`;
  if (albumClaimableBadge) {
    const hasAlbumClaim = getAlbumMilestonesStatus(cafeState).some((m) => m.canClaim);
    albumClaimableBadge.hidden = !hasAlbumClaim;
  }

  renderSeasonSelector();
  renderEndlessPill();
  renderDailyOrders();
  renderCampaignMap();
}

function getNextPlayableDayInSeason(seasonId) {
  let nextDay = 1;
  for (const d of CAMPAIGN_DAYS) {
    if (isDayUnlocked(d.day, cafeCampaign, seasonId, grammarUnlockedLevels)) {
      nextDay = d.day;
      if ((cafeCampaign[seasonId]?.[d.id] || 0) === 0) break;
    }
  }
  return nextDay;
}

function renderChapterSelector(activeChapterId) {
  if (!chapterSelectorBar) return;
  chapterSelectorBar.replaceChildren();
  chapterSelectorBar.className = 'chapter-carousel-wrap';

  const currentIdx = Math.max(
    0,
    CAMPAIGN_CHAPTERS.findIndex((c) => c.id === activeChapterId),
  );
  const currentCh = CAMPAIGN_CHAPTERS[currentIdx] ?? CAMPAIGN_CHAPTERS[0];
  const currentStars = currentCh.days.reduce(
    (sum, dNum) => sum + (cafeCampaign[selectedSeasonId]?.[`d${dNum}`] || 0),
    0,
  );

  const navRow = document.createElement('div');
  navRow.className = 'chapter-carousel-nav';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'chapter-arrow-btn';
  prevBtn.textContent = '◀ บทก่อน';
  prevBtn.disabled = currentIdx <= 0;
  prevBtn.addEventListener('click', () => {
    if (currentIdx > 0) {
      selectedChapterId = CAMPAIGN_CHAPTERS[currentIdx - 1].id;
      renderCampaignMap();
    }
  });

  const centerBox = document.createElement('div');
  centerBox.className = 'chapter-carousel-center';
  const lbl = document.createElement('div');
  lbl.className = 'chapter-carousel-label';
  lbl.textContent = `${currentCh.icon} บทที่ ${currentCh.id} / ${CAMPAIGN_CHAPTERS.length}`;
  const starEl = document.createElement('div');
  starEl.className = 'chapter-carousel-stars';
  starEl.textContent = `⭐ ${currentStars}/15 ดาว · Day ${currentCh.days[0]}–${currentCh.days[currentCh.days.length - 1]}`;
  centerBox.append(lbl, starEl);

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'chapter-arrow-btn';
  nextBtn.textContent = 'บทถัดไป ▶';
  nextBtn.disabled = currentIdx >= CAMPAIGN_CHAPTERS.length - 1;
  nextBtn.addEventListener('click', () => {
    if (currentIdx < CAMPAIGN_CHAPTERS.length - 1) {
      selectedChapterId = CAMPAIGN_CHAPTERS[currentIdx + 1].id;
      renderCampaignMap();
    }
  });

  navRow.append(prevBtn, centerBox, nextBtn);

  const dotsRow = document.createElement('div');
  dotsRow.className = 'chapter-dots-row';
  dotsRow.setAttribute('role', 'tablist');
  for (const ch of CAMPAIGN_CHAPTERS) {
    const unlocked = isDayUnlocked(ch.days[0], cafeCampaign, selectedSeasonId, grammarUnlockedLevels);
    const active = ch.id === currentCh.id;
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `chapter-dot-btn${active ? ' active' : ''}${unlocked ? '' : ' locked'}`;
    dot.setAttribute('role', 'tab');
    dot.setAttribute('aria-selected', String(active));
    dot.setAttribute('aria-label', `บทที่ ${ch.id}: ${ch.title}`);
    dot.textContent = unlocked ? String(ch.id) : '🔒';
    dot.addEventListener('click', () => {
      selectedChapterId = ch.id;
      renderCampaignMap();
    });
    dotsRow.appendChild(dot);
  }

  chapterSelectorBar.append(navRow, dotsRow);
}

function renderCampaignMap() {
  if (!campaignMapContainer) return;
  campaignMapContainer.replaceChildren();

  const seasonNextDay = getNextPlayableDayInSeason(selectedSeasonId);
  nextPlayableSeasonId = selectedSeasonId;
  nextPlayableDayNumber = seasonNextDay;

  if (btnQuickPlayDay) {
    const nextCfg = getDayConfig(nextPlayableDayNumber);
    const hasPlayedInSeason = getSeasonStars(cafeCampaign, selectedSeasonId) > 0;
    btnQuickPlayDay.textContent = hasPlayedInSeason
      ? `🚀 เปิดร้านต่อ ${selectedSeasonId} · Day ${nextCfg.day}: ${nextCfg.title}`
      : `🚀 เปิดร้าน ${selectedSeasonId} · Day 1: ${nextCfg.title}`;
  }

  const defaultChapter = getDayConfig(seasonNextDay).chapter || 1;
  if (!selectedChapterId || !CAMPAIGN_CHAPTERS.some((c) => c.id === selectedChapterId)) {
    selectedChapterId = defaultChapter;
  }
  renderChapterSelector(selectedChapterId);

  const chapter = CAMPAIGN_CHAPTERS.find((c) => c.id === selectedChapterId) ?? CAMPAIGN_CHAPTERS[0];
  const ZIGZAG = ['center', 'left', 'center', 'right', 'center'];

  {
    const zone = document.createElement('section');
    zone.className = 'map-chapter-zone';
    zone.dataset.color = chapter.color;

    const headerWrap = document.createElement('div');
    headerWrap.className = 'map-chapter-header-wrap';
    const ribbon = document.createElement('h3');
    ribbon.className = 'map-chapter-ribbon';
    ribbon.textContent = `${chapter.icon} ${chapter.title}`;
    headerWrap.appendChild(ribbon);
    zone.appendChild(headerWrap);

    const pathNodes = document.createElement('div');
    pathNodes.className = 'map-path-nodes';

    chapter.days.forEach((dayNum, idx) => {
      const cfg = getDayConfig(dayNum);
      const unlocked = isDayUnlocked(dayNum, cafeCampaign, selectedSeasonId, grammarUnlockedLevels);
      const stars = cafeCampaign[selectedSeasonId]?.[cfg.id] || 0;
      const isCurrent = unlocked && dayNum === seasonNextDay;

      const row = document.createElement('div');
      row.className = 'map-node-row';
      row.dataset.pos = ZIGZAG[idx % ZIGZAG.length];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `game-map-node${cfg.isBoss ? ' boss' : ''}${!unlocked ? ' locked' : isCurrent ? ' current' : ''}`;
      btn.disabled = !unlocked;
      btn.setAttribute(
        'aria-label',
        unlocked
          ? `รอบ ${selectedSeasonId} Day ${cfg.day}: ${cfg.title} (${stars} ดาว แตะเพื่อเล่นหรือเล่นซ้ำ)`
          : `รอบ ${selectedSeasonId} Day ${cfg.day}: ${cfg.title} (ยังไม่ปลดล็อก)`,
      );

      const dayLbl = document.createElement('span');
      dayLbl.className = 'map-node-day-lbl';
      dayLbl.textContent = cfg.isBoss ? 'BOSS' : 'DAY';

      const numSpan = document.createElement('span');
      numSpan.className = 'map-node-num';
      numSpan.textContent = unlocked ? (cfg.isBoss ? `👑${cfg.day}` : String(cfg.day)) : '🔒';

      btn.append(dayLbl, numSpan);

      if (isCurrent) {
        const mascot = document.createElement('img');
        mascot.className = 'map-mascot-marker';
        mascot.alt = '';
        mascot.setAttribute('aria-hidden', 'true');
        setAvatarImage(mascot, currentStudent?.avatarId || 'avatar-8');
        btn.appendChild(mascot);
      }

      if (unlocked) {
        btn.addEventListener('click', () => openDayStory(cfg.day, selectedSeasonId));
      }

      const starBadge = document.createElement('span');
      starBadge.className = 'map-node-stars';
      starBadge.textContent = unlocked ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '🔒 ล็อก';

      const titleBadge = document.createElement('span');
      titleBadge.className = 'map-node-title';
      titleBadge.textContent = cfg.title;

      row.append(btn, starBadge, titleBadge);
      pathNodes.appendChild(row);
    });

    zone.appendChild(pathNodes);
    campaignMapContainer.appendChild(zone);
  }
}

function openDayStory(dayNumber, seasonId = selectedSeasonId) {
  pendingDayNumber = dayNumber;
  pendingSeasonId = seasonId;
  const season = getSeasonConfig(seasonId);
  const cfg = getDayConfig(dayNumber);
  const goals = getScaledGoals(cfg, season.id);
  const prevStars = cafeCampaign[season.id]?.[cfg.id] || 0;

  if (storyDayPill) {
    storyDayPill.textContent = `${season.icon} รอบ ${season.id} · Day ${cfg.day} / ${DAYS_PER_SEASON}`;
  }
  if (storyDialogTitle) storyDialogTitle.textContent = cfg.title;
  if (storySpeaker) storySpeaker.textContent = cfg.storySpeaker;
  if (storyText) storyText.textContent = cfg.storyText;
  if (storyGoal1) storyGoal1.textContent = `${goals[0]} 🪙`;
  if (storyGoal2) storyGoal2.textContent = `${goals[1]} 🪙`;
  if (storyGoal3) storyGoal3.textContent = `${goals[2]} 🪙`;
  if (storyMetaLine) {
    const replayNote = prevStars > 0 ? ` · สถิติเดิม ${'⭐'.repeat(prevStars)}` : '';
    storyMetaLine.textContent = `🪑 ${cfg.tables} โต๊ะ · ⏱️ ${cfg.durationSec} วินาที · คำศัพท์ ${season.id} · ทิป ×${season.tipMultiplier}${replayNote}`;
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

function renderAlbumMilestones() {
  if (!albumMilestonesBar) return;
  albumMilestonesBar.replaceChildren();
  const statuses = getAlbumMilestonesStatus(cafeState);

  for (const m of statuses) {
    const card = document.createElement('div');
    card.className = `album-milestone-card${m.claimed ? ' claimed' : m.canClaim ? ' ready' : ''}`;

    const title = document.createElement('div');
    title.className = 'album-milestone-title';
    title.textContent = `${m.icon} ${m.title}`;
    card.appendChild(title);

    if (m.claimed) {
      const pill = document.createElement('span');
      pill.className = 'album-milestone-pill';
      pill.textContent = '✓ รับแล้ว';
      card.appendChild(pill);
    } else if (m.canClaim) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'album-milestone-btn';
      btn.textContent = `รับ +${m.reward} 🪙`;
      btn.addEventListener('click', async () => {
        if (metaActionBusy) return;
        const prevState = cafeState;
        const res = claimAlbumMilestone(cafeState, m.id);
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
        renderAlbum();
      });
      card.appendChild(btn);
    } else {
      const pill = document.createElement('span');
      pill.className = 'album-milestone-pill';
      pill.textContent = `+${m.reward} 🪙`;
      card.appendChild(pill);
    }

    albumMilestonesBar.appendChild(card);
  }
}

function renderAlbum() {
  renderAlbumMilestones();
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

function applyUser(user, userDoc, clears = []) {
  currentStudent = { uid: user.uid, ...userDoc };
  if (!hasLocalMetaMutation) {
    cafeState = normalizeCafeState(userDoc);
    cafeCampaign = normalizeCampaign(userDoc?.cafeCampaign);
    cafeUpgrades = normalizeUpgrades(userDoc?.cafeUpgrades);
  }
  const clearedLevels = clears ? clearedLevelsFromClears(clears) : [];
  grammarUnlockedLevels = getUnlockedLevels(userDoc, clearedLevels);
  if (!isSeasonUnlocked(selectedSeasonId, cafeCampaign, grammarUnlockedLevels)) {
    saveSelectedSeason('A1');
  }
  favoriteIds = getFavoriteIds(userDoc, user.uid);
  userPill.textContent = userDoc?.callName || userDoc?.nickname || user.email;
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
    const levels = getUnlockedLevels(userDoc, clearedLevelsFromClears(clears ?? []));
    const state = { userDoc, levels };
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

function spawnServeHeartBurst(targetEl, isVip = false) {
  if (prefersReducedMotion() || !targetEl || typeof targetEl.getBoundingClientRect !== 'function') return;
  const rect = targetEl.getBoundingClientRect();
  if (!rect.width) return;

  const symbols = isVip ? ['🌟', '💖', '✨'] : ['💖', '✨'];
  symbols.forEach((sym, i) => {
    const el = document.createElement('span');
    el.className = 'serve-heart-burst';
    el.textContent = sym;
    document.body.appendChild(el);
    const startX = rect.left + rect.width / 2 + (i - (symbols.length - 1) / 2) * 20;
    const startY = rect.top + rect.height * 0.35;
    if (typeof el.animate === 'function') {
      const anim = el.animate(
        [
          { transform: `translate(${startX - 10}px, ${startY}px) scale(0.6)`, opacity: 0.95 },
          { transform: `translate(${startX - 10}px, ${startY - 42}px) scale(1.15)`, opacity: 0 },
        ],
        { duration: 520, delay: i * 65, easing: 'ease-out', fill: 'forwards' },
      );
      anim.onfinish = () => el.remove();
    } else {
      el.remove();
    }
  });
}

function renderDoorwayQueue(force = false) {
  if (!dashQueueSlots || !session?.queue) return;
  const key = session.queue.map((q) => q.uid).join(',');
  if (!force && key === lastQueueKey) return;
  lastQueueKey = key;

  dashQueueSlots.replaceChildren();
  session.queue.forEach((entry, idx) => {
    const slot = document.createElement('span');
    const isVip = Boolean(entry.customer?.isVip);
    slot.className = `queue-slot${isVip ? ' vip' : ''}${idx === session.queue.length - 1 ? ' queue-pop' : ''}`;
    slot.title = isVip ? `VIP ${entry.customer.name} รอคิวอยู่!` : `${entry.customer?.name || 'ลูกค้า'} รอคิว`;

    const emoji = document.createElement('span');
    emoji.textContent = entry.customer?.emoji || '🐱';
    slot.appendChild(emoji);

    if (isVip) {
      const tag = document.createElement('span');
      tag.className = 'queue-slot-tag';
      tag.textContent = 'VIP';
      slot.appendChild(tag);
    }

    dashQueueSlots.appendChild(slot);
  });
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
  btn.blur();

  if (res.correct) {
    if (currentStudent?.uid) {
      recordDailyGoalActivity(currentStudent.uid, 1);
    }
    playSoundIfUnmuted(playCashRegisterSound);
    bounceBarista();
    spawnFlyingDish(servedMenuIcon, dashBaristaImg, servedTableCard);
    spawnServeHeartBurst(servedTableCard, res.isVip);
    spawnFlyingCoins(res.isVip ? 5 : 3, servedTableCard, hudCoinsCollected);
    const comboText = res.comboBonus > 0 ? ` (+${res.comboBonus} คอมโบ)` : '';
    const waveText = res.waveUp ? ` 🎉 WAVE ${res.wave}!` : '';
    triggerCoinPop(
      res.isVip
        ? `🌟 เสิร์ฟ VIP! รับทิป +${res.tipAmount} 🪙${waveText}`
        : `รับทิป +${res.tipAmount} 🪙${comboText}${waveText}`,
    );
    if (dashWrongHint) dashWrongHint.hidden = true;
    renderDashHUD();
    patchDashTables();
    renderServingDock(true);
  } else {
    playSoundIfUnmuted(playAnswerSound, 'wrong');
    btn.classList.add('wrong');
    btn.disabled = true;
    showWrongHint(res.vipForgiven);
    renderDashHUD();
    patchDashTables();
  }
}

function hideCoachMark(resume = false) {
  coachStep = 0;
  if (dashCoachBar) dashCoachBar.hidden = true;
  dashBaristaRow?.classList.remove('coach-highlight');
  dishesContainer?.classList.remove('coach-highlight');
  if (resume && session?.state === 'playing' && session.paused) {
    setPaused(session, false);
    if (!soundMuted) bgmPlayer.start(isRushHour(session));
  }
}

function showCoachStep(step) {
  if (!dashCoachBar || !session || session.state !== 'playing') return;
  coachStep = step;
  setPaused(session, true);
  bgmPlayer.stop();
  if (dashPauseOverlay) dashPauseOverlay.hidden = true;

  dashBaristaRow?.classList.toggle('coach-highlight', step === 1);
  dishesContainer?.classList.toggle('coach-highlight', step === 2);

  if (step === 1) {
    if (dashCoachStep) dashCoachStep.textContent = 'วิธีเล่น 1/2';
    if (dashCoachText) {
      dashCoachText.textContent = '👀 อ่านคำศัพท์ภาษาอังกฤษที่ลูกค้าสั่งตรงนี้ (กด 🔊 ฟังเสียงได้ด้วยนะ)';
    }
    if (btnCoachNext) btnCoachNext.textContent = 'ถัดไป →';
  } else {
    if (dashCoachStep) dashCoachStep.textContent = 'วิธีเล่น 2/2';
    if (dashCoachText) {
      dashCoachText.textContent = '🍽️ แตะคำแปลภาษาไทยที่ถูกต้องเพื่อเสิร์ฟและรับเหรียญทิปทันที!';
    }
    if (btnCoachNext) btnCoachNext.textContent = 'เข้าใจแล้ว เริ่มเลย! 🚀';
  }

  dashCoachBar.hidden = false;
  requestAnimationFrame(() => btnCoachNext?.focus());
}

function maybeStartFirstTimeCoach() {
  try {
    if (localStorage.getItem('pik_cafe_coach_seen') === '1') return false;
  } catch {
    return false;
  }
  showCoachStep(1);
  return true;
}

function cleanupShift() {
  hideCoachMark(false);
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
  const isEndless = session.mode === 'endless';
  if (pauseOverlayIcon) pauseOverlayIcon.textContent = isQuitMode ? (isEndless ? '💰' : '🚪') : '⏸️';
  if (pauseOverlayTitle) {
    pauseOverlayTitle.textContent = isQuitMode
      ? isEndless
        ? 'ปิดร้านและรับเหรียญเลยไหม?'
        : 'ยืนยันออกจากรอบนี้?'
      : 'พักร้านชั่วคราว';
  }
  if (pauseOverlayDesc) {
    pauseOverlayDesc.textContent = isQuitMode
      ? isEndless
        ? `ตอนนี้เก็บได้ ${session.coinsCollected} 🪙 (${session.servedOrders} จาน) กดปิดร้านเพื่อรับเหรียญทั้งหมดได้ทันที!`
        : 'หากออกตอนนี้ ยอดขายและดาวในรอบนี้จะยังไม่ถูกบันทึกนะ'
      : isEndless
        ? 'อารมณ์ลูกค้าและหัวใจร้านหยุดไว้ให้แล้วครับ'
        : 'เวลานับถอยหลังและอารมณ์ลูกค้าหยุดไว้ให้แล้วครับ';
  }
  if (btnResumeShift) {
    btnResumeShift.textContent = isQuitMode ? '▶️ เล่นต่อ' : '▶️ เปิดร้านเล่นต่อ';
  }
  if (btnPauseQuit) {
    btnPauseQuit.textContent = isEndless
      ? '💰 ปิดร้านรับเหรียญเลย'
      : isQuitMode
        ? '✕ ยืนยันออกจากรอบนี้'
        : '✕ ออกจากรอบนี้';
    btnPauseQuit.classList.toggle('is-danger', isQuitMode && !isEndless);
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
    saveSelectedSeason(nextPlayableSeasonId);
    renderSeasonSelector();
    renderCampaignMap();
    openDayStory(nextPlayableDayNumber, nextPlayableSeasonId);
  });

  btnEndlessShift?.addEventListener('click', () => {
    startEndlessShift(selectedSeasonId);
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

  shopTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      selectShopTab(tab.dataset.tab || 'upgrade');
      if (shopFeedback) shopFeedback.hidden = true;
      renderShopItems();
    });
  });

  btnStartDay?.addEventListener('click', () => {
    storyDialog?.close();
    startDayShift(pendingDayNumber, pendingSeasonId);
  });

  btnPauseShift?.addEventListener('click', () => pauseShift('pause'));
  btnQuitShift?.addEventListener('click', () => pauseShift('quit'));
  btnResumeShift?.addEventListener('click', resumeShift);
  btnReplayCoach?.addEventListener('click', () => {
    showCoachStep(1);
  });
  btnCoachNext?.addEventListener('click', () => {
    if (coachStep === 1) {
      showCoachStep(2);
    } else {
      try {
        localStorage.setItem('pik_cafe_coach_seen', '1');
      } catch {}
      hideCoachMark(true);
    }
  });
  btnPauseQuit?.addEventListener('click', () => {
    if (session?.mode === 'endless' && session.servedOrders > 0) {
      finishEndlessShift(session);
      finishDayShift();
      return;
    }
    quitShiftToLobby();
  });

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
    if (!nextSummaryTarget) return;
    const { seasonId, day } = nextSummaryTarget;
    saveSelectedSeason(seasonId);
    summaryScreen.hidden = true;
    lobbyScreen.hidden = false;
    selectLobbyTab('map');
    renderCafeMetaUI();
    openDayStory(day, seasonId);
  });

  btnReplay?.addEventListener('click', () => {
    if (lastPlayedMode === 'endless') {
      startEndlessShift(lastPlayedSeasonId);
    } else {
      startDayShift(lastPlayedDay, lastPlayedSeasonId);
    }
  });

  btnBackMap?.addEventListener('click', () => {
    summaryScreen.hidden = true;
    gameStageScreen.hidden = true;
    lobbyScreen.hidden = false;
    selectLobbyTab('map');
    renderCafeMetaUI();
  });

  btnStepDownSeason?.addEventListener('click', () => {
    if (!recommendedLowerSeason) return;
    saveSelectedSeason(recommendedLowerSeason);
    selectedChapterId = null;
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

function showWrongHint(isVipForgiven = false) {
  if (!dashWrongHint) return;
  clearTimeout(wrongHintTimer);
  dashWrongHint.textContent = isVipForgiven
    ? '🌟 ศัพท์ท้าทายจาก VIP! ลองทายใหม่ได้นะ ไม่เสียคอมโบและหักเวลาแค่นิดเดียว 💪'
    : 'เกือบถูกแล้ว! ลองดูตัวเลือกอื่นอีกทีนะ 💪';
  dashWrongHint.hidden = false;
  wrongHintTimer = setTimeout(() => {
    dashWrongHint.hidden = true;
  }, isVipForgiven ? 1600 : 1100);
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

function buildSmartWordPool(seasonId) {
  if (activeCategoryFilter === 'favorites') {
    const favItems = getFavoriteVocabItems(favoriteIds).filter((w) => w.level === seasonId);
    if (favItems.length >= 4) return favItems;
  } else if (activeCategoryFilter !== 'all') {
    const catItems = VOCAB_ITEMS.filter(
      (w) => w.category === activeCategoryFilter && w.level === seasonId,
    );
    if (catItems.length >= 4) return catItems;
  }

  const baseWords = getRandomWords(100, { level: seasonId, allowedLevels: [seasonId] });
  if (favoriteIds.length === 0) return baseWords;

  const favItems = getFavoriteVocabItems(favoriteIds).filter((w) => w.level === seasonId);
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

function startShiftWithSession(newSession) {
  session = newSession;
  lastSpokenKey = '';
  lastQueueKey = '';

  document.body.classList.add('dash-playing');
  lobbyScreen.hidden = true;
  summaryScreen.hidden = true;
  gameStageScreen.hidden = false;

  const isEndless = session.mode === 'endless';
  if (goalMark1) goalMark1.hidden = isEndless;
  if (goalMark2) goalMark2.hidden = isEndless;
  if (goalMark3) goalMark3.hidden = isEndless;
  if (!isEndless) {
    const [g1, g2, g3] = session.goals;
    if (goalMark1) goalMark1.style.left = `${Math.min(95, Math.round((g1 / g3) * 100))}%`;
    if (goalMark2) goalMark2.style.left = `${Math.min(96, Math.round((g2 / g3) * 100))}%`;
    if (goalMark3) goalMark3.style.left = '98%';
  }

  initDashTables(session.tables.length);
  initDishButtons();
  renderShiftMuteButton();
  renderDashHUD();
  renderDoorwayQueue(true);
  patchDashTables();
  renderServingDock(true);
  const showingCoach = maybeStartFirstTimeCoach();
  if (!soundMuted && !showingCoach) {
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
    renderDoorwayQueue();
    patchDashTables();

    const nextWord = session.tables[session.selectedTable]?.word?.id || '';
    if (session.selectedTable !== prevSelected || nextWord !== prevWord) {
      renderServingDock(true);
    }
  }, STEP_MS);
}

function startDayShift(dayNumber, seasonId = selectedSeasonId) {
  if (!isDayUnlocked(dayNumber, cafeCampaign, seasonId, grammarUnlockedLevels)) {
    return;
  }

  const wordPool = buildSmartWordPool(seasonId);
  if (wordPool.length === 0) return;
  const vipWordPool = buildSmartWordPool(getVipChallengeLevel(seasonId));

  cleanupShift();
  saveSelectedSeason(seasonId);
  lastPlayedMode = 'campaign';
  lastPlayedDay = dayNumber;
  lastPlayedSeasonId = seasonId;
  startShiftWithSession(
    createDashSession({
      mode: 'campaign',
      dayNumber,
      seasonId,
      wordPool,
      vipWordPool,
      upgrades: cafeUpgrades,
    }),
  );
}

function startEndlessShift(seasonId = selectedSeasonId) {
  const safeSeason = isSeasonUnlocked(seasonId, cafeCampaign, grammarUnlockedLevels) ? seasonId : 'A1';
  const wordPool = buildSmartWordPool(safeSeason);
  if (wordPool.length === 0) return;
  const vipWordPool = buildSmartWordPool(getVipChallengeLevel(safeSeason));

  cleanupShift();
  saveSelectedSeason(safeSeason);
  lastPlayedMode = 'endless';
  lastPlayedSeasonId = safeSeason;
  startShiftWithSession(
    createDashSession({
      mode: 'endless',
      seasonId: safeSeason,
      wordPool,
      vipWordPool,
      upgrades: cafeUpgrades,
    }),
  );
}

function renderDashHUD() {
  if (!session) return;
  const isEndless = session.mode === 'endless';
  const rush = isRushHour(session);

  if (hudDayPill) {
    hudDayPill.textContent = isEndless
      ? `♾️ ${session.season.id} · Wave ${session.wave}`
      : `${session.season.icon} ${session.season.id} · Day ${session.dayConfig.day}`;
  }
  if (hudClock) {
    if (isEndless) {
      hudClock.textContent = '❤️'.repeat(session.lives) + '🤍'.repeat(Math.max(0, session.maxLives - session.lives));
      hudClock.classList.toggle('urgent', session.lives <= 1);
    } else {
      hudClock.textContent = formatClock(session.remainingMs);
      hudClock.classList.toggle('urgent', rush);
    }
  }
  if (hudRushHour) hudRushHour.hidden = !rush;
  if (dashGoalCard) dashGoalCard.classList.toggle('rush', rush);
  if (cafeStageBox) cafeStageBox.classList.toggle('rush', rush);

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

  const coins = session.coinsCollected;
  if (isEndless) {
    const inWave = session.servedOrders % ENDLESS_WAVE_SIZE;
    if (hudCoinsCollected) hudCoinsCollected.textContent = `${coins} (เสิร์ฟ ${session.servedOrders} จาน)`;
    if (hudGoalStars) hudGoalStars.textContent = `Wave ${session.wave} (${inWave}/${ENDLESS_WAVE_SIZE})`;
    if (hudGoalFill) hudGoalFill.style.width = `${Math.round((inWave / ENDLESS_WAVE_SIZE) * 100)}%`;
  } else {
    const [g1, g2, g3] = session.goals;
    if (hudCoinsCollected) hudCoinsCollected.textContent = `${coins} / ${g3}`;
    const starsNow = coins >= g3 ? 3 : coins >= g2 ? 2 : coins >= g1 ? 1 : 0;
    if (hudGoalStars) hudGoalStars.textContent = '⭐'.repeat(starsNow) + '☆'.repeat(3 - starsNow);
    if (hudGoalFill) hudGoalFill.style.width = `${Math.min(100, Math.round((coins / g3) * 100))}%`;
    if (goalMark1) goalMark1.classList.toggle('reached', coins >= g1);
    if (goalMark2) goalMark2.classList.toggle('reached', coins >= g2);
    if (goalMark3) goalMark3.classList.toggle('reached', coins >= g3);
  }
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
  if (orderLevelTag) {
    orderLevelTag.textContent =
      table.customer?.isVip && table.isVipChallenge
        ? `🌟 VIP · ${table.word.level || 'A2'}`
        : table.word.level || 'A1';
  }
  if (orderWord) orderWord.textContent = table.word.word;

  const speakKey = `${table.index}:${table.word.id}`;
  if (shouldSpeak && speakKey !== lastSpokenKey) {
    lastSpokenKey = speakKey;
    if (document.activeElement?.classList?.contains('dish-btn')) {
      document.activeElement.blur();
    }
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
  const isEndless = summary.mode === 'endless';
  const sId = summary.seasonId;
  const prevBestStars = isEndless ? 0 : cafeCampaign[sId]?.[summary.dayId] || 0;
  const nextSeasonId = isEndless ? null : getNextSeasonId(sId);
  const wasNextSeasonUnlocked = nextSeasonId
    ? isSeasonUnlocked(nextSeasonId, cafeCampaign, grammarUnlockedLevels)
    : true;
  const starBonus = isEndless ? 0 : calculateNewStarBonus(prevBestStars, summary.stars);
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

  if (!isEndless && summary.stars > prevBestStars) {
    cafeCampaign = {
      ...cafeCampaign,
      [sId]: { ...(cafeCampaign[sId] || {}), [summary.dayId]: summary.stars },
    };
  }

  let isNewEndlessRecord = false;
  const prevBestDishes = getEndlessBestDishes();
  const nextEndlessBestDishes = isEndless
    ? Math.max(prevBestDishes, summary.servedOrders)
    : prevBestDishes;
  if (isEndless) {
    if (summary.servedOrders > prevBestDishes) {
      isNewEndlessRecord = summary.servedOrders > 0;
    }
    try {
      localStorage.setItem('pik_cafe_endless_best', String(nextEndlessBestDishes));
    } catch {}
  }

  const justUnlockedNextSeason = Boolean(
    nextSeasonId &&
      !wasNextSeasonUnlocked &&
      isSeasonUnlocked(nextSeasonId, cafeCampaign, grammarUnlockedLevels),
  );
  if (justUnlockedNextSeason) {
    saveSelectedSeason(nextSeasonId);
  }

  gameStageScreen.hidden = true;
  summaryScreen.hidden = false;

  if (receiptDayBadge) {
    receiptDayBadge.textContent = isEndless
      ? `♾️ ใบเสร็จโหมดต่อเนื่อง · ${sId} (ถึง Wave ${summary.wave})`
      : `🧾 ใบเสร็จปิดร้าน · ${sId} Day ${summary.day} (${summary.dayTitle})`;
  }

  if (summary.passed) {
    playSoundIfUnmuted(playStageClearSound);
    if (summary.stars >= 2 || justUnlockedNextSeason || isNewEndlessRecord) launchCafeConfetti();
    summaryIcon.textContent = justUnlockedNextSeason || summary.stars === 3 || isNewEndlessRecord ? '👑' : '🎉';
    if (isEndless) {
      summaryTitle.textContent = isNewEndlessRecord
        ? `🏆 สถิติใหม่โหมดต่อเนื่อง! เสิร์ฟไป ${summary.servedOrders} จาน!`
        : `ปิดร้านรับทรัพย์! เสิร์ฟไปทั้งหมด ${summary.servedOrders} จาน!`;
    } else if (justUnlockedNextSeason) {
      summaryTitle.textContent = `🎊 ผ่านด่านสุดท้าย ${sId}! ปลดล็อกรอบคำศัพท์ ${nextSeasonId} แล้ว!`;
    } else if (summary.stars === 3) {
      summaryTitle.textContent = 'สุดยอดเซียนคาเฟ่! คว้า 3 ดาวเต็ม!';
    } else if (summary.day < DAYS_PER_SEASON) {
      summaryTitle.textContent = `ผ่าน ${sId} Day ${summary.day} แล้ว! ปลดล็อกวันถัดไป!`;
    } else {
      summaryTitle.textContent = `ผ่านด่านสุดท้ายของรอบ ${sId} แล้ว! สุดยอดมาก!`;
    }
  } else {
    playSoundIfUnmuted(playStageFailedSound);
    summaryIcon.textContent = '🥺';
    summaryTitle.textContent = isEndless
      ? 'ลองเปิดร้านต่อเนื่องใหม่อีกครั้งนะ สู้ๆ!'
      : `ยอดขายยังไม่ถึงเป้า ${summary.goals[0]} 🪙 — ลองเปิดร้านใหม่นะ!`;
  }

  summaryStars.textContent = isEndless
    ? `🌊 Wave ${summary.wave} · 🍽️ ${summary.servedOrders} จาน`
    : '⭐'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars);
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

  nextSummaryTarget = null;
  if (btnNextDay) {
    if (
      !isEndless &&
      summary.day < DAYS_PER_SEASON &&
      isDayUnlocked(summary.day + 1, cafeCampaign, sId, grammarUnlockedLevels)
    ) {
      nextSummaryTarget = { seasonId: sId, day: summary.day + 1 };
      btnNextDay.hidden = false;
      btnNextDay.textContent = `➡️ เปิดร้าน ${sId} · Day ${summary.day + 1}`;
    } else if (
      !isEndless &&
      nextSeasonId &&
      isSeasonUnlocked(nextSeasonId, cafeCampaign, grammarUnlockedLevels)
    ) {
      nextSummaryTarget = { seasonId: nextSeasonId, day: 1 };
      btnNextDay.hidden = false;
      btnNextDay.textContent = `🌟 ลุยรอบใหม่ ${nextSeasonId} · Day 1!`;
    } else {
      btnNextDay.hidden = true;
    }
  }
  if (btnReplay) {
    btnReplay.textContent = isEndless ? '♾️ เล่นต่อเนื่องอีกครั้ง' : '🔁 เล่นวันนี้ซ้ำ';
  }

  if (summaryUnlockBox) {
    const unlockNotes = [];
    if (justUnlockedNextSeason) {
      const nextSeasonCfg = getSeasonConfig(nextSeasonId);
      unlockNotes.push(`🔓 ปลดล็อก ${nextSeasonCfg.icon} ${nextSeasonCfg.title} (${nextSeasonCfg.badge} · ทิป ×${nextSeasonCfg.tipMultiplier})!`);
    }
    if (newlyUnlockedCustomers.length > 0) {
      const names = newlyUnlockedCustomers.map((c) => `${c.emoji} ${c.name}`).join(', ');
      unlockNotes.push(`✨ ปลดล็อกลูกค้าใหม่ในสมุดสะสม: ${names}!`);
    }
    if (unlockNotes.length > 0) {
      summaryUnlockBox.textContent = unlockNotes.join(' ');
      summaryUnlockBox.hidden = false;
    } else {
      summaryUnlockBox.hidden = true;
    }
  }

  // Adaptive level-down suggestion when accuracy is low on A2/B1/B2
  recommendedLowerSeason = null;
  if (summaryLevelAdvice) {
    const seasonIdx = SEASON_IDS.indexOf(sId);
    const totalAttempts = summary.history.length;
    const struggled =
      seasonIdx > 0 &&
      ((totalAttempts >= 4 && summary.accuracy < 60) ||
        (!summary.passed && summary.missedWords.length >= 3));
    if (struggled) {
      const lowerId = SEASON_IDS[seasonIdx - 1];
      recommendedLowerSeason = lowerId;
      if (summaryLevelAdviceText) {
        summaryLevelAdviceText.textContent = `💡 คำศัพท์ระดับ ${sId} รอบนี้อาจจะยากไปนิดนึงนะ (แม่นยำ ${summary.accuracy}%) ลองสลับไปทบทวนรอบ ${lowerId} ก่อนเพื่อปูพื้นฐานให้แม่นขึ้น แล้วค่อยกลับมาลุย ${sId} ใหม่จะสนุกขึ้นเยอะเลยครับ!`;
      }
      if (btnStepDownSeason) {
        btnStepDownSeason.textContent = `⬇️ สลับไปทบทวนรอบ ${lowerId} กันเลย`;
      }
      summaryLevelAdvice.hidden = false;
    } else {
      summaryLevelAdvice.hidden = true;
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
      endlessBestDishes: nextEndlessBestDishes,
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
