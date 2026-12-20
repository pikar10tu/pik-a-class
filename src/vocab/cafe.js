import { doc, setDoc } from 'firebase/firestore';
import { requireLogin } from '../lib/auth-guard.js';
import { db } from '../lib/firebase.js';
import { getRandomWords } from '../lib/vocab-data.js';
import {
  createCafeSession,
  getCurrentOrder,
  submitAnswer,
  timeoutOrder,
  getCafeSummary,
} from '../lib/cafe-engine.js';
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
const userPill = document.getElementById('user-pill');
const headerCoins = document.getElementById('header-coins');
const lobbyCoins = document.getElementById('lobby-coins');
const lobbyAlbumCount = document.getElementById('lobby-album-count');
const lobbyAvatarFrame = document.getElementById('lobby-avatar-frame');
const lobbyAvatarImg = document.getElementById('lobby-avatar-img');
const lobbyTitleBadge = document.getElementById('lobby-title-badge');
const lobbyThemeLabel = document.getElementById('lobby-theme-label');
const dailyOrdersList = document.getElementById('daily-orders-list');
const dailyClaimableBadge = document.getElementById('daily-claimable-badge');

const lobbyScreen = document.getElementById('cafe-lobby');
const gameStageScreen = document.getElementById('cafe-game-stage');
const summaryScreen = document.getElementById('cafe-summary');

const selectMode = document.getElementById('select-mode');
const orderCountWrapper = document.getElementById('order-count-wrapper');
const selectLevel = document.getElementById('select-level');
const selectCount = document.getElementById('select-count');
const btnStartGame = document.getElementById('btn-start-game');
const btnOpenShop = document.getElementById('btn-open-shop');
const btnOpenAlbum = document.getElementById('btn-open-album');
const btnSummaryShop = document.getElementById('btn-summary-shop');

const hudRushHour = document.getElementById('hud-rush-hour');
const hudVipBanner = document.getElementById('hud-vip-banner');
const hudLives = document.getElementById('hud-lives');
const hudStreak = document.getElementById('hud-streak');
const hudCoins = document.getElementById('hud-coins');
const hudScore = document.getElementById('hud-score');
const cafeStageBox = document.getElementById('cafe-stage-box');
const coinPop = document.getElementById('coin-pop');
const orderNumberText = document.getElementById('order-number-text');
const customerNameTag = document.getElementById('customer-name-tag');
const orderLevelTag = document.getElementById('order-level-tag');

const customerAvatar = document.getElementById('customer-avatar');
const customerGreeting = document.getElementById('customer-greeting');
const orderWord = document.getElementById('order-word');
const btnOrderAudio = document.getElementById('btn-order-audio');
const patienceBar = document.getElementById('patience-bar');
const dishesContainer = document.getElementById('dishes-container');

const summaryIcon = document.getElementById('summary-icon');
const newHighScoreBadge = document.getElementById('new-high-score-badge');
const summaryTitle = document.getElementById('summary-title');
const summaryStars = document.getElementById('summary-stars');
const sumCoinsGained = document.getElementById('sum-coins-gained');
const sumCoinsTotal = document.getElementById('sum-coins-total');
const summaryUnlockBox = document.getElementById('summary-unlock-box');
const sumScore = document.getElementById('sum-score');
const sumAccuracy = document.getElementById('sum-accuracy');
const sumCombo = document.getElementById('sum-combo');
const missedWordsBox = document.getElementById('missed-words-box');
const missedWordsList = document.getElementById('missed-words-list');
const btnReplay = document.getElementById('btn-replay');
const btnReviewMissed = document.getElementById('btn-review-missed');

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

let currentStudent = null;
let cafeState = normalizeCafeState({});
let activeShopTab = 'theme';
let session = null;
let timerInterval = null;
let coinPopTimer = null;
let remainingMs = 0;
let totalTimeMs = 8000;
let isSubmitting = false;
let missedWordsInLastGame = [];

let favoriteIds = [];
let unlockedLevels = ['A1'];
let clearedLevels = [];
let eventsBound = false;
let deepLinkHandled = false;

function speak(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}

// Fallback สำหรับบราวเซอร์ที่ยังไม่รองรับ <dialog closedby="any"> (เช่น Safari)
function attachLightDismissFallback(dialog) {
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const isDialogContent =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!isDialogContent) dialog.close();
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
  const patch = { ...toFirestoreCafePatch(cafeState), ...extraFields };
  try {
    await setDoc(doc(db, 'users', currentStudent.uid), patch, { merge: true });
    patchSessionUserDoc(currentStudent.uid, patch);
    Object.assign(currentStudent, patch);
  } catch (err) {
    console.warn('Could not persist Animal Cafe progression:', err);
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

  if (lobbyTitleBadge) {
    if (titleText) {
      lobbyTitleBadge.textContent = titleText;
      lobbyTitleBadge.hidden = false;
    } else {
      lobbyTitleBadge.hidden = true;
    }
  }

  const unlockedCount = ALL_CUSTOMERS.filter((c) => (cafeState.album[c.id] || 0) > 0).length;
  if (lobbyAlbumCount) lobbyAlbumCount.textContent = `${unlockedCount}/${ALL_CUSTOMERS.length}`;

  renderDailyOrders();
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

  const items = ALL_SHOP_ITEMS.filter((item) => item.category === activeShopTab);
  shopItemsGrid.replaceChildren();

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
      vipBadge.textContent = unlocked ? '🌟 VIP ปลดล็อกแล้ว' : `🔒 VIP ลับ (คอมโบ ${cust.minCombo}+)`;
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
        ? `ทำคอมโบถึง ${cust.minCombo}x เพื่อชวนลูกค้าคนนี้มาที่ร้าน!`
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
      if (tab && ['theme', 'avatar', 'frame', 'title'].includes(tab)) {
        activeShopTab = tab;
        shopTabs.forEach((t) => {
          const isActive = t.dataset.tab === activeShopTab;
          t.classList.toggle('active', isActive);
          t.setAttribute('aria-selected', String(isActive));
        });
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
    // ระหว่างเล่นเกมอยู่ ห้ามแตะ currentStudent — เกมอ้างอิงสถิติเดิมอยู่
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

// อยู่ในเกมหรือหน้าสรุปผล = ห้ามเปลี่ยน currentStudent กลางคัน (เกมอ้างอิงสถิติเดิมอยู่)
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

  btnOpenShop?.addEventListener('click', openShopModal);
  btnSummaryShop?.addEventListener('click', openShopModal);
  btnCloseShop?.addEventListener('click', () => shopDialog?.close());

  btnOpenAlbum?.addEventListener('click', openAlbumModal);
  btnCloseAlbum?.addEventListener('click', () => albumDialog?.close());

  shopTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      activeShopTab = tab.dataset.tab || 'theme';
      shopTabs.forEach((t) => {
        const isActive = t === tab;
        t.classList.toggle('active', isActive);
        t.setAttribute('aria-selected', String(isActive));
      });
      if (shopFeedback) shopFeedback.hidden = true;
      renderShopItems();
    });
  });

  if (selectMode && orderCountWrapper) {
    selectMode.addEventListener('change', () => {
      orderCountWrapper.hidden = selectMode.value === 'endless';
    });
  }

  btnStartGame.addEventListener('click', () => {
    const level = selectLevel.value;
    const mode = selectMode ? selectMode.value : 'standard';

    if (level !== 'all' && !unlockedLevels.includes(level)) {
      alert(`ระดับ ${level} ยังไม่ปลดล็อกสำหรับบัญชีของคุณครับ เล่นผ่านด่านเพื่อปลดล็อกก่อนนะค้าบ`);
      return;
    }

    if (mode === 'endless') {
      const allWords = getRandomWords(100, { level, allowedLevels: unlockedLevels });
      if (allWords.length === 0) {
        alert('ไม่พบคำศัพท์ในระดับที่เลือก กรุณาเลือกใหม่');
        return;
      }
      startNewGame(allWords.slice(0, 10), mode, allWords);
    } else {
      const count = parseInt(selectCount.value, 10) || 10;
      const words = getRandomWords(count, { level, allowedLevels: unlockedLevels });
      if (words.length === 0) {
        alert('ไม่พบคำศัพท์ในระดับที่เลือก กรุณาเลือกใหม่');
        return;
      }
      startNewGame(words, mode);
    }
  });

  btnOrderAudio.addEventListener('click', () => {
    const order = getCurrentOrder(session);
    if (order) {
      speak(order.word.word);
    }
  });

  btnReplay.addEventListener('click', () => {
    lobbyScreen.hidden = false;
    gameStageScreen.hidden = true;
    summaryScreen.hidden = true;
    renderCafeMetaUI();
  });

  btnReviewMissed.addEventListener('click', () => {
    if (missedWordsInLastGame.length > 0) {
      startNewGame(missedWordsInLastGame, 'standard');
    }
  });
}

function triggerCoinPop(amount, isVip) {
  if (!coinPop || amount <= 0) return;
  clearTimeout(coinPopTimer);
  coinPop.textContent = isVip ? `+${amount} 🪙 VIP!` : `+${amount} 🪙`;
  coinPop.hidden = true;
  void coinPop.offsetWidth; // restart keyframe animation
  coinPop.hidden = false;
  coinPopTimer = setTimeout(() => {
    coinPop.hidden = true;
  }, 700);
}

function startNewGame(words, mode = 'standard', wordPool = []) {
  session = createCafeSession({ words, mode, wordPool, maxLives: 3, timeLimitSeconds: 8 });
  totalTimeMs = 8000;
  isSubmitting = false;

  lobbyScreen.hidden = true;
  summaryScreen.hidden = true;
  gameStageScreen.hidden = false;

  renderOrder();
}

function renderOrder() {
  clearInterval(timerInterval);
  isSubmitting = false;

  const order = getCurrentOrder(session);
  if (!order) {
    finishGame();
    return;
  }

  // Update HUD
  hudLives.textContent = '❤️'.repeat(order.lives) + '🖤'.repeat(order.maxLives - order.lives);
  hudScore.textContent = `⭐ ${order.score.toLocaleString()}`;
  if (hudCoins) hudCoins.textContent = `🪙 +${order.coinsEarned}`;

  // Rush Hour & VIP banners
  if (hudRushHour) hudRushHour.hidden = !order.isRushHour;
  if (hudVipBanner) hudVipBanner.hidden = !order.isVip;
  if (cafeStageBox) cafeStageBox.classList.toggle('is-vip', order.isVip);

  if (order.isRushHour) {
    hudStreak.className = 'cafe-streak-badge fire';
    hudStreak.textContent = `🔥 ${order.streak}x RUSH HOUR!`;
  } else if (order.streak >= 3) {
    hudStreak.className = 'cafe-streak-badge fire';
    hudStreak.textContent = `🔥 ${order.streak}x คอมโบ!`;
  } else {
    hudStreak.className = 'cafe-streak-badge';
    hudStreak.textContent = `⚡ ${order.streak}x คอมโบ`;
  }

  orderNumberText.textContent =
    order.mode === 'endless'
      ? `ออเดอร์ที่ ${order.orderNumber} (ไม่รู้จบ)`
      : `ออเดอร์ที่ ${order.orderNumber} / ${order.totalOrders}`;
  if (customerNameTag) {
    customerNameTag.textContent = order.isVip ? `🌟 ${order.customer.name}` : order.customer.name;
  }
  orderLevelTag.textContent = order.word.level;

  customerAvatar.textContent = order.customer.emoji;
  customerGreeting.textContent = order.customer.greeting;
  orderWord.textContent = order.word.word;

  // Render Dishes (4 choices)
  dishesContainer.replaceChildren();
  for (const choice of order.choices) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dish-btn';
    btn.textContent = choice;
    btn.addEventListener('click', () => handleChoice(choice, btn));
    dishesContainer.appendChild(btn);
  }

  // Speak word automatically
  speak(order.word.word);

  // Start Patience Timer (8s countdown)
  startPatienceTimer();
}

function startPatienceTimer() {
  remainingMs = totalTimeMs;
  updatePatienceBar(1);

  const stepMs = 50;
  timerInterval = setInterval(() => {
    remainingMs -= stepMs;
    const progress = Math.max(0, remainingMs / totalTimeMs);
    updatePatienceBar(progress);

    if (remainingMs <= 0) {
      clearInterval(timerInterval);
      handleTimeout();
    }
  }, stepMs);
}

function updatePatienceBar(progress) {
  patienceBar.style.width = `${progress * 100}%`;
  if (progress > 0.5) {
    patienceBar.style.backgroundColor = '#10b981';
  } else if (progress > 0.25) {
    patienceBar.style.backgroundColor = '#f59e0b';
  } else {
    patienceBar.style.backgroundColor = '#ef4444';
  }
}

function handleChoice(selectedAnswer, btn) {
  if (isSubmitting) return;
  isSubmitting = true;
  clearInterval(timerInterval);

  const result = submitAnswer(session, selectedAnswer);

  if (result.correct) {
    playAnswerSound('correct');
    btn.classList.add('correct');
    if (hudCoins) hudCoins.textContent = `🪙 +${result.coinsEarned}`;
    triggerCoinPop(result.coinsGained, result.isVip);
  } else {
    playAnswerSound('wrong');
    btn.classList.add('wrong');
    // Highlight the correct answer
    dishesContainer.querySelectorAll('.dish-btn').forEach((b) => {
      if (b.textContent === result.correctAnswer) {
        b.classList.add('correct');
      }
    });
  }

  setTimeout(() => {
    if (result.state === 'playing') {
      renderOrder();
    } else {
      finishGame();
    }
  }, 750);
}

function handleTimeout() {
  if (isSubmitting) return;
  isSubmitting = true;

  playAnswerSound('wrong');
  const result = timeoutOrder(session);

  // Highlight correct answer
  dishesContainer.querySelectorAll('.dish-btn').forEach((b) => {
    if (b.textContent === result.correctAnswer) {
      b.classList.add('correct');
    }
  });

  setTimeout(() => {
    if (result.state === 'playing') {
      renderOrder();
    } else {
      finishGame();
    }
  }, 850);
}

async function finishGame() {
  clearInterval(timerInterval);
  if (hudRushHour) hudRushHour.hidden = true;
  if (hudVipBanner) hudVipBanner.hidden = true;

  const summary = getCafeSummary(session);
  missedWordsInLastGame = summary.missedWords;

  // Apply coins, album unlocks, and daily quest progress
  const { state: nextCafeState, coinsGained, newlyUnlockedCustomers } = applyGameToCafeState(cafeState, summary);
  cafeState = nextCafeState;
  renderCafeMetaUI();

  gameStageScreen.hidden = true;
  summaryScreen.hidden = false;

  // Sound & Icon
  if (summary.isVictory) {
    playStageClearSound();
    summaryIcon.textContent = '🎉';
    summaryTitle.textContent =
      summary.mode === 'endless'
        ? `สุดยอดนักเสิร์ฟ! ทำได้ถึง ${summary.servedOrders} ออเดอร์`
        : 'ยอดเยี่ยมมาก! เสิร์ฟครบทุกออเดอร์';
  } else {
    playStageFailedSound();
    summaryIcon.textContent = '🥺';
    summaryTitle.textContent =
      summary.mode === 'endless'
        ? `จบเกม! คุณเสิร์ฟไปได้ ${summary.servedOrders} ออเดอร์`
        : 'ลูกค้าหนีหมดร้านแล้ว! ไว้ลองใหม่อีกทีนะ';
  }

  summaryStars.textContent = '⭐'.repeat(summary.stars) || '—';
  if (sumCoinsGained) sumCoinsGained.textContent = `+${coinsGained}`;
  if (sumCoinsTotal) sumCoinsTotal.textContent = cafeState.coins.toLocaleString();
  sumScore.textContent = summary.score.toLocaleString();
  sumAccuracy.textContent = `${summary.accuracy}%`;
  sumCombo.textContent = `${summary.maxStreak}x`;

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

  // High score tracking & saving Cafe state to Firestore
  const prevHighScore = currentStudent?.speedCafeStats?.highScore || 0;
  const prevMaxCombo = currentStudent?.speedCafeStats?.maxCombo || 0;
  const isNewHighScore = summary.score > prevHighScore && summary.score > 0;

  if (newHighScoreBadge) {
    newHighScoreBadge.hidden = !isNewHighScore;
  }

  const extraFields = {};
  if (isNewHighScore || summary.maxStreak > prevMaxCombo) {
    extraFields.speedCafeStats = {
      highScore: Math.max(summary.score, prevHighScore),
      maxCombo: Math.max(summary.maxStreak, prevMaxCombo),
      lastPlayedAt: new Date().toISOString(),
    };
  }
  await persistCafePatch(extraFields);

  // Render missed words review
  if (summary.missedWords.length > 0) {
    missedWordsBox.hidden = false;
    btnReviewMissed.hidden = false;
    missedWordsList.replaceChildren();

    for (const w of summary.missedWords) {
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
    btnReviewMissed.hidden = true;
  }

  // Save session progress to Firestore submissions
  if (currentStudent?.uid && session?.history?.length > 0) {
    try {
      await saveVocabSessionResults(db, {
        uid: currentStudent.uid,
        history: session.history,
      });
      invalidateOverview(currentStudent.uid);
    } catch (err) {
      console.error('Failed to save vocab session progress:', err);
    }
  }
}
