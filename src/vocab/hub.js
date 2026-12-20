import { doc, setDoc } from 'firebase/firestore';
import { requireLogin } from '../lib/auth-guard.js';
import { db } from '../lib/firebase.js';
import { CATEGORIES, getVocabList } from '../lib/vocab-data.js';
import { attachUiSounds } from '../lib/ui-sound.js';
import { getBangkokDateKey } from '../lib/cafe-meta.js';
import { recordStreakActivity, addCoinsCapped } from '../lib/streak.js';
import { recordDailyGoalActivity } from '../lib/daily-goal.js';
import { patchSessionUserDoc } from '../lib/cache-writes.js';
import {
  getFavoriteIds,
  isFavorite,
  toggleFavorite,
  sortVocabWithFavoritesFirst,
  filterFavorites,
} from '../lib/vocab-favorites.js';
import { fetchMyClears } from '../lib/stage-io.js';
import { clearedLevelsFromClears, getUnlockedLevels } from '../lib/user-profile.js';
import { readCache, writeCache, isSameData } from '../lib/local-cache.js';

const GRID_PAGE_SIZE = 48;

let currentUid = null;
let currentUserDoc = null;
let favoriteIds = [];
let masteryMap = {};
let currentLevel = 'all';
let currentCategory = 'all';
let currentMastery = 'all';
let currentSearch = '';
let currentDeck = [];
let deckIndex = 0;
let isFlipped = false;
let visibleGridLimit = GRID_PAGE_SIZE;
let unlockedLevels = ['A1'];
let clearedLevels = [];

// DOM Elements
const userPill = document.getElementById('user-pill');
const categoryFilterRow = document.getElementById('category-filter-row');
const masteryFilterRow = document.getElementById('mastery-filter-row');
const favFilterCount = document.getElementById('fav-filter-count');
const searchInput = document.getElementById('vocab-search');
const btnToggleFilters = document.getElementById('btn-toggle-filters');
const collapsibleFilters = document.getElementById('vocab-collapsible-filters');

const flashcardScene = document.getElementById('flashcard-scene');
const flashcardInner = document.getElementById('flashcard-inner');

const cardWord = document.getElementById('card-word');
const cardPos = document.getElementById('card-pos');
const cardCatBadge = document.getElementById('card-cat-badge');
const cardCatBadgeBack = document.getElementById('card-cat-badge-back');
const cardLvlBadge = document.getElementById('card-lvl-badge');
const cardMasteryBadge = document.getElementById('card-mastery-badge');
const cardThai = document.getElementById('card-thai');
const cardExampleEn = document.getElementById('card-example-en');
const cardExampleTh = document.getElementById('card-example-th');
const cardCounter = document.getElementById('card-counter');
const btnFavFront = document.getElementById('btn-fav-card-front');
const btnFavBack = document.getElementById('btn-fav-card-back');

const btnPrevCard = document.getElementById('btn-prev-card');
const btnNextCard = document.getElementById('btn-next-card');
const btnShuffleDeck = document.getElementById('btn-shuffle-deck');
const btnAudioFront = document.getElementById('btn-audio-front');
const btnAudioExample = document.getElementById('btn-audio-example');
const btnMarkReview = document.getElementById('btn-mark-review');
const btnMarkKnown = document.getElementById('btn-mark-known');

const vocabMasterySummary = document.getElementById('vocab-mastery-summary');
const deckMasteryRatio = document.getElementById('deck-mastery-ratio');
const vocabMasteryProgressbar = document.getElementById('vocab-mastery-progressbar');
const vocabMasteryFill = document.getElementById('vocab-mastery-fill');

const totalWordsCount = document.getElementById('total-words-count');
const gridShowingCount = document.getElementById('grid-showing-count');
const vocabGrid = document.getElementById('vocab-grid');
const vocabGridPagination = document.getElementById('vocab-grid-pagination');
const btnLoadMoreGrid = document.getElementById('btn-load-more-grid');
const cafeHeroLink = document.querySelector('.btn-cafe-hero');
const liveRegion = document.getElementById('vocab-live');

attachUiSounds();

const flippedWordIds = new Set();
let flashcardRewardClaimed = false;

function announce(text) {
  if (!liveRegion) return;
  liveRegion.textContent = '';
  requestAnimationFrame(() => {
    liveRegion.textContent = text;
  });
}

function masteryStorageKey(uid) {
  const safeUid = typeof uid === 'string' && uid.trim() ? uid.trim() : 'guest';
  return `pik_vocab_mastery_${safeUid}`;
}

function loadMasteryMap(uid) {
  try {
    const raw = localStorage.getItem(masteryStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === 'known' || v === 'review') clean[k] = v;
    }
    return clean;
  } catch {
    return {};
  }
}

function saveMasteryMap(uid, map) {
  try {
    localStorage.setItem(masteryStorageKey(uid), JSON.stringify(map));
  } catch {}
}

async function checkFlashcardDailyReward() {
  if (flashcardRewardClaimed || !currentUid || flippedWordIds.size < 10) return;
  const today = getBangkokDateKey();
  const key = `pik_vocab_daily_coin_${currentUid}`;
  try {
    if (localStorage.getItem(key) === today) {
      flashcardRewardClaimed = true;
      return;
    }
  } catch {}
  flashcardRewardClaimed = true;

  const streakRes = recordStreakActivity(currentUserDoc?.streak);
  const reward = 10 + streakRes.bonusCoins;
  const nextCoins = addCoinsCapped(currentUserDoc?.cafeCoins, reward);
  const patch = {
    cafeCoins: nextCoins,
    ...(streakRes.changed ? { streak: streakRes.streak } : {}),
  };
  try {
    await setDoc(doc(db, 'users', currentUid), patch, { merge: true });
    patchSessionUserDoc(currentUid, patch);
    if (currentUserDoc) Object.assign(currentUserDoc, patch);
    try {
      localStorage.setItem(key, today);
    } catch {}
    if (cardCounter) {
      cardCounter.textContent = `🎉 ท่องครบ 10 คำ! รับ +${reward} 🪙 เหรียญคาเฟ่!`;
    }
  } catch (err) {
    console.warn('Could not award flashcard coins:', err);
  }
}

// Web Speech API for Pronunciation (Preserved Public Export)
export function speakWord(text) {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}

let eventsBound = false;

function applyUser(user, userDoc, clears) {
  currentUid = user.uid;
  currentUserDoc = userDoc;
  favoriteIds = getFavoriteIds(userDoc, currentUid);
  masteryMap = loadMasteryMap(currentUid);

  if (userPill) {
    userPill.textContent = userDoc?.callName || userDoc?.nickname || user.email;
  }
  if (favFilterCount) favFilterCount.textContent = `(${favoriteIds.length})`;

  clearedLevels = clears ? clearedLevelsFromClears(clears) : [];
  unlockedLevels = getUnlockedLevels(userDoc, clearedLevels);

  renderLevelFilterButtons();
  if (!eventsBound) {
    // ผูกครั้งเดียว — applyUser ถูกเรียกสองรอบ (cache แล้ว server)
    setupCategoryFilters();
    setupLockDialog();
    setupEventListeners();
    eventsBound = true;
  }
  updateDeck();
}

let shownState = null;

requireLogin(async (firebaseUser, userDoc) => {
  let clears = null;
  try {
    clears = await fetchMyClears(db, firebaseUser.uid);
    writeCache(firebaseUser.uid, 'clears', clears);
  } catch (err) {
    console.warn('Could not fetch clears for vocab unlock:', err);
    clears = readCache(firebaseUser.uid, 'clears');
  }
  const state = { userDoc, levels: getUnlockedLevels(userDoc, clearedLevelsFromClears(clears ?? [])) };
  if (!isSameData(state, shownState)) applyUser(firebaseUser, userDoc, clears);
  shownState = state;
}, {
  onCached(user, userDoc) {
    const clears = readCache(user.uid, 'clears');
    applyUser(user, userDoc, clears);
    shownState = { userDoc, levels: getUnlockedLevels(userDoc, clearedLevelsFromClears(clears ?? [])) };
  },
});

function renderLevelFilterButtons() {
  const levelBtns = document.querySelectorAll('[data-level]');
  levelBtns.forEach((btn) => {
    const lvl = btn.getAttribute('data-level');
    if (lvl === 'all') return;
    const isUnlocked = unlockedLevels.includes(lvl);
    if (!isUnlocked) {
      btn.textContent = `${lvl} 🔒`;
      btn.classList.add('chip-btn--locked');
      btn.title = `ระดับ ${lvl} ยังไม่ปลดล็อก (คลิกเพื่อดูวิธีปลดล็อก)`;
    } else {
      btn.textContent = lvl;
      btn.classList.remove('chip-btn--locked');
      btn.title = `ระดับ ${lvl}`;
    }
  });
}

function buildTextWithStrong(parent, segments) {
  parent.replaceChildren();
  for (const seg of segments) {
    if (typeof seg === 'string') {
      parent.appendChild(document.createTextNode(seg));
    } else if (seg.br) {
      parent.appendChild(document.createElement('br'));
    } else if (seg.strong) {
      const strong = document.createElement('strong');
      strong.textContent = seg.strong;
      parent.appendChild(strong);
    }
  }
}

function openVocabLockDialog(targetLevel) {
  const dialog = document.getElementById('lock-dialog');
  const badge = document.getElementById('lock-dialog-badge');
  const title = document.getElementById('lock-dialog-title');
  const text = document.getElementById('lock-dialog-text');
  const icon = document.getElementById('lock-dialog-icon');
  if (!dialog) return;

  if (targetLevel === 'A2') {
    if (clearedLevels.includes('A1')) {
      if (badge) badge.textContent = '🎁 ปลดล็อกฟรี!';
      if (icon) icon.textContent = '🎉✨';
      if (title) title.textContent = 'พิชิตด่าน A1 ครบแล้ว! ขอปลดศัพท์ A2 ฟรี';
      if (text) {
        buildTextWithStrong(text, [
          'เก่งมากเลยครับ! คุณเล่นผ่านด่าน A1 ครบ 20 ด่านแล้ว',
          { br: true },
          'แคปภาพหน้าจอสรุปหรือด่านที่ผ่านส่งมาทาง LINE หาพี่ปิ๊ก แล้วพี่ปิ๊กจะเปิดทั้ง',
          { strong: 'เกาะ A2 และคลังคำศัพท์ระดับ A2 ให้เรียนฟรี' },
          ' ทันทีเลยครับ! 🚀',
        ]);
      }
    } else {
      if (badge) badge.textContent = '🔒 ระดับ A2';
      if (icon) icon.textContent = '🔒📖';
      if (title) title.textContent = 'คำศัพท์ระดับ A2 ยังล็อกอยู่ครับ';
      if (text) {
        buildTextWithStrong(text, [
          'คลังคำศัพท์และด่านระดับ A2 จะปลดล็อกหลังจากคุณเล่นผ่าน',
          { strong: 'ด่านระดับ A1 ครบ 20 ด่าน' },
          { br: true },
          'ตอนนี้ลุยด่าน A1 ให้ชำนาญก่อนนะค้าบ เก่งขึ้นแน่นอน! 💪',
        ]);
      }
    }
  } else {
    // B1 or B2 — Kid-friendly Thai copy (no raw "Full Tier" / "Free Tier")
    if (badge) badge.textContent = `⭐ ระดับ ${targetLevel} (เนื้อหาพิเศษ)`;
    if (icon) icon.textContent = '👑💎';
    if (title) title.textContent = `ปลดล็อกคลังคำศัพท์เต็มรูปแบบ (${targetLevel})`;
    if (text) {
      buildTextWithStrong(text, [
        `สิทธิ์ทดลองเรียนเปิดให้ฝึกคำศัพท์ระดับเริ่มต้น ส่วนคำศัพท์และบทเรียนระดับ ${targetLevel} อยู่ในแพ็กเกจ `,
        { strong: 'ปลดล็อกคลังคำศัพท์เต็มรูปแบบ' },
        ' หรือคอร์สเรียนกับพี่ปิ๊ก',
        { br: true },
        'หากสนใจสมัครเรียนหรือสอบถามรายละเอียด ทัก LINE สอบถามพี่ปิ๊กได้เลยครับ ยินดีดูแลเสมอ! 😊',
      ]);
    }
  }

  dialog.showModal();
}

function setupLockDialog() {
  const dialog = document.getElementById('lock-dialog');
  const closeX = document.getElementById('lock-dialog-close-x');
  const closeBtn = document.getElementById('lock-dialog-close');
  closeX?.addEventListener('click', () => dialog?.close());
  closeBtn?.addEventListener('click', () => dialog?.close());

  if (dialog && !('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (e) => {
      if (e.target !== dialog) return;
      const card = dialog.querySelector('.lock-dialog-card');
      const rect = (card || dialog).getBoundingClientRect();
      const inside =
        rect.top <= e.clientY &&
        e.clientY <= rect.top + rect.height &&
        rect.left <= e.clientX &&
        e.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    });
  }
}

function setupCategoryFilters() {
  for (const cat of CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-btn';
    btn.setAttribute('data-category', cat.id);
    btn.textContent = `${cat.icon} ${cat.label}`;
    categoryFilterRow.appendChild(btn);
  }
}

function getBaseFilteredDeck({ shuffle = false } = {}) {
  let list;
  if (currentCategory === 'favorites') {
    const baseList = getVocabList({
      level: currentLevel,
      allowedLevels: unlockedLevels,
      search: currentSearch,
    });
    list = filterFavorites(baseList, favoriteIds);
  } else {
    list = getVocabList({
      level: currentLevel,
      allowedLevels: unlockedLevels,
      category: currentCategory,
      search: currentSearch,
      shuffle,
    });
    if (!shuffle) {
      list = sortVocabWithFavoritesFirst(list, favoriteIds);
    }
  }
  return list;
}

function updateMasteryProgress(baseDeck) {
  const allUnlockedPool = getVocabList({ allowedLevels: unlockedLevels });
  const totalKnownAll = allUnlockedPool.filter((item) => masteryMap[item.id] === 'known').length;
  if (vocabMasterySummary) {
    vocabMasterySummary.textContent = `จำได้แล้ว ${totalKnownAll} / ${allUnlockedPool.length} คำ`;
  }

  const deckPool = baseDeck || getBaseFilteredDeck();
  const knownInDeck = deckPool.filter((item) => masteryMap[item.id] === 'known').length;
  const totalInDeck = deckPool.length;
  const pct = totalInDeck > 0 ? Math.min(100, Math.round((knownInDeck / totalInDeck) * 100)) : 0;

  if (deckMasteryRatio) {
    deckMasteryRatio.textContent = `${knownInDeck} / ${totalInDeck} คำ (${pct}%)`;
  }
  if (vocabMasteryProgressbar) {
    vocabMasteryProgressbar.setAttribute('aria-valuenow', String(pct));
  }
  if (vocabMasteryFill) {
    vocabMasteryFill.style.width = `${pct}%`;
  }
}

function updateDeck({ shuffle = false, resetLimit = true, keepIndex = false } = {}) {
  const baseDeck = getBaseFilteredDeck({ shuffle });

  if (currentMastery === 'known') {
    currentDeck = baseDeck.filter((item) => masteryMap[item.id] === 'known');
  } else if (currentMastery === 'unmastered') {
    currentDeck = baseDeck.filter((item) => masteryMap[item.id] !== 'known');
  } else {
    currentDeck = baseDeck;
  }

  if (!keepIndex) {
    deckIndex = 0;
  } else if (currentDeck.length === 0) {
    deckIndex = 0;
  } else if (deckIndex >= currentDeck.length) {
    deckIndex = 0;
  }

  if (resetLimit) {
    visibleGridLimit = GRID_PAGE_SIZE;
  }

  resetFlipInstantly();

  if (totalWordsCount) totalWordsCount.textContent = String(currentDeck.length);
  if (cafeHeroLink) {
    if (currentCategory && currentCategory !== 'all') {
      cafeHeroLink.href = `./cafe.html?category=${encodeURIComponent(currentCategory)}`;
      cafeHeroLink.textContent =
        currentCategory === 'favorites'
          ? '☕ เอาคำโปรดไปเปิดร้าน Cafe!'
          : '☕ เอาหมวดนี้ไปเปิดร้าน Cafe!';
    } else {
      cafeHeroLink.href = './cafe.html';
      cafeHeroLink.textContent = '☕ เล่นเกม Animal Cafe';
    }
  }

  updateMasteryProgress(baseDeck);
  renderCurrentCard();
  renderGrid();
}

function syncFaceTabOrder() {
  if (flashcardScene) {
    flashcardScene.setAttribute('aria-pressed', isFlipped ? 'true' : 'false');
  }
  if (btnFavFront) btnFavFront.tabIndex = isFlipped ? -1 : 0;
  if (btnAudioFront) btnAudioFront.tabIndex = isFlipped ? -1 : 0;
  if (btnFavBack) btnFavBack.tabIndex = isFlipped ? 0 : -1;
  if (btnAudioExample) btnAudioExample.tabIndex = isFlipped ? 0 : -1;
}

// เปลี่ยนการ์ดขณะเปิดคำแปลค้างไว้: พลิกกลับหน้าหน้าแบบทันที (ไม่มีแอนิเมชัน) ก่อนเปลี่ยนคำ
function resetFlipInstantly() {
  isFlipped = false;
  syncFaceTabOrder();
  if (!flashcardInner.classList.contains('flipped')) return;
  flashcardInner.style.transition = 'none';
  flashcardInner.classList.remove('flipped');
  void flashcardInner.offsetWidth;
  flashcardInner.style.transition = '';
}

function setFlippedState(nextFlipped) {
  if (currentDeck.length === 0) return;
  isFlipped = Boolean(nextFlipped);
  flashcardInner.classList.toggle('flipped', isFlipped);
  syncFaceTabOrder();

  if (isFlipped && currentDeck[deckIndex]?.id) {
    const wordId = currentDeck[deckIndex].id;
    if (!flippedWordIds.has(wordId)) {
      flippedWordIds.add(wordId);
      recordDailyGoalActivity(currentUid, 1);
      checkFlashcardDailyReward();
    }
  }
}

function renderCurrentCard() {
  if (currentDeck.length === 0) {
    cardWord.textContent = 'ไม่พบคำศัพท์';
    cardPos.textContent = '';
    cardCatBadge.textContent = '—';
    cardCatBadgeBack.textContent = '—';
    cardLvlBadge.textContent = '—';
    if (cardMasteryBadge) cardMasteryBadge.hidden = true;
    cardThai.textContent =
      currentCategory === 'favorites'
        ? 'ยังไม่มีคำศัพท์ที่บันทึกไว้ในหมวดนี้'
        : currentMastery === 'known'
          ? 'ยังไม่มีคำศัพท์ที่ทำเครื่องหมายว่าจำได้แล้ว'
          : 'ลองเปลี่ยนตัวกรองหรือคำค้นหา';
    cardExampleEn.textContent = '';
    cardExampleTh.textContent = '';
    cardCounter.textContent = '0 / 0';
    updateFlashcardFavButton(false);
    if (btnMarkReview) {
      btnMarkReview.disabled = true;
      btnMarkReview.setAttribute('aria-pressed', 'false');
    }
    if (btnMarkKnown) {
      btnMarkKnown.disabled = true;
      btnMarkKnown.setAttribute('aria-pressed', 'false');
    }
    if (btnAudioFront) btnAudioFront.disabled = true;
    if (btnAudioExample) btnAudioExample.disabled = true;
    syncFaceTabOrder();
    return;
  }

  const item = currentDeck[deckIndex];
  cardWord.textContent = item.word;
  cardPos.textContent = item.pos;
  cardCatBadge.textContent = item.categoryLabel;
  cardCatBadgeBack.textContent = item.categoryLabel;
  cardLvlBadge.textContent = item.level;
  cardThai.textContent = item.thai;
  cardExampleEn.textContent = item.example;
  cardExampleTh.textContent = item.exampleThai;

  cardCounter.textContent = `${deckIndex + 1} / ${currentDeck.length} คำ`;

  const fav = isFavorite(favoriteIds, item.id);
  updateFlashcardFavButton(fav);

  const status = masteryMap[item.id] || null;
  if (cardMasteryBadge) {
    if (status === 'known') {
      cardMasteryBadge.hidden = false;
      cardMasteryBadge.className = 'card-mastery-badge';
      cardMasteryBadge.textContent = '✓ จำได้แล้ว';
    } else if (status === 'review') {
      cardMasteryBadge.hidden = false;
      cardMasteryBadge.className = 'card-mastery-badge is-review';
      cardMasteryBadge.textContent = '↻ ทบทวนอีก';
    } else {
      cardMasteryBadge.hidden = true;
    }
  }

  if (btnMarkReview) {
    btnMarkReview.disabled = false;
    btnMarkReview.setAttribute('aria-pressed', status === 'review' ? 'true' : 'false');
  }
  if (btnMarkKnown) {
    btnMarkKnown.disabled = false;
    btnMarkKnown.setAttribute('aria-pressed', status === 'known' ? 'true' : 'false');
  }
  if (btnAudioFront) btnAudioFront.disabled = false;
  if (btnAudioExample) btnAudioExample.disabled = !item.example;

  syncFaceTabOrder();
}

function updateFlashcardFavButton(fav) {
  const updateBtn = (btn) => {
    if (!btn) return;
    btn.classList.toggle('active', fav);
    btn.setAttribute('aria-pressed', fav ? 'true' : 'false');
    btn.title = fav ? 'ถอนออกจากคำที่บันทึกไว้' : 'บันทึกคำที่ชอบ / ทบทวน';
    const icon = btn.querySelector('.fav-star-icon');
    if (icon) icon.textContent = fav ? '⭐' : '☆';
  };
  updateBtn(btnFavFront);
  updateBtn(btnFavBack);
}

async function handleToggleFavorite(vocabId) {
  if (!vocabId) return;
  favoriteIds = await toggleFavorite(db, currentUid, vocabId, favoriteIds);
  if (favFilterCount) {
    favFilterCount.textContent = `(${favoriteIds.length})`;
  }
  if (currentCategory === 'favorites') {
    updateDeck({ keepIndex: true });
  } else {
    renderCurrentCard();
    renderGrid();
  }
}

function markCurrentCardMastery(status) {
  if (currentDeck.length === 0) return;
  const item = currentDeck[deckIndex];
  if (!item) return;

  masteryMap[item.id] = status;
  saveMasteryMap(currentUid, masteryMap);
  recordDailyGoalActivity(currentUid, 1);

  announce(
    status === 'known'
      ? `บันทึกว่าจำคำศัพท์ ${item.word} ได้แล้ว`
      : `เพิ่มคำศัพท์ ${item.word} เข้าคิวทบทวนอีก`,
  );

  if (currentMastery !== 'all') {
    updateDeck({ resetLimit: false, keepIndex: true });
  } else {
    if (currentDeck.length > 1) {
      deckIndex = (deckIndex + 1) % currentDeck.length;
    }
    resetFlipInstantly();
    updateMasteryProgress();
    renderCurrentCard();
    renderGrid();
  }
}

function renderGrid() {
  vocabGrid.replaceChildren();

  if (currentDeck.length === 0) {
    if (gridShowingCount) gridShowingCount.textContent = '';
    if (vocabGridPagination) vocabGridPagination.hidden = true;
    const p = document.createElement('p');
    p.className = 'vocab-grid-empty';
    p.textContent =
      currentCategory === 'favorites'
        ? 'ยังไม่มีคำศัพท์ที่บันทึกไว้'
        : 'ไม่พบคำศัพท์ที่ตรงกับเงื่อนไข';
    vocabGrid.appendChild(p);
    return;
  }

  const visibleItems = currentDeck.slice(0, visibleGridLimit);
  if (gridShowingCount) {
    gridShowingCount.textContent = `แสดง ${visibleItems.length} จาก ${currentDeck.length} คำ`;
  }

  const fragment = document.createDocumentFragment();

  for (const item of visibleItems) {
    const fav = isFavorite(favoriteIds, item.id);
    const masteryStatus = masteryMap[item.id] || null;

    const card = document.createElement('div');
    card.className = `vocab-grid-card${fav ? ' is-fav' : ''}${masteryStatus === 'known' ? ' is-mastered' : ''}`;

    const header = document.createElement('div');
    header.className = 'vocab-grid-header';

    const wordSpan = document.createElement('span');
    wordSpan.className = 'vocab-grid-word';
    wordSpan.textContent = item.word;

    const metaRight = document.createElement('div');
    metaRight.className = 'grid-card-meta-right';

    const posLevelSpan = document.createElement('span');
    posLevelSpan.className = 'vocab-grid-meta';
    posLevelSpan.textContent = `${item.pos} • ${item.level}`;

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = `grid-card-fav-btn${fav ? ' active' : ''}`;
    favBtn.dataset.id = item.id;
    favBtn.title = fav ? 'ถอนคำที่บันทึก' : 'บันทึกคำโปรด';
    favBtn.setAttribute('aria-label', `${fav ? 'ถอนคำโปรด' : 'บันทึกคำโปรด'} ${item.word}`);
    favBtn.setAttribute('aria-pressed', fav ? 'true' : 'false');
    favBtn.textContent = fav ? '⭐' : '☆';

    favBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await handleToggleFavorite(item.id);
    });

    metaRight.append(posLevelSpan, favBtn);
    header.append(wordSpan, metaRight);

    const thaiDiv = document.createElement('div');
    thaiDiv.className = 'vocab-grid-thai';
    thaiDiv.textContent = item.thai;

    const exDiv = document.createElement('div');
    exDiv.className = 'vocab-grid-example';
    exDiv.textContent = item.example;

    card.append(header, thaiDiv, exDiv);

    if (masteryStatus) {
      const badgesDiv = document.createElement('div');
      badgesDiv.className = 'vocab-grid-badges';
      const tag = document.createElement('span');
      tag.className = `grid-mastery-tag ${masteryStatus === 'known' ? 'is-known' : 'is-review'}`;
      tag.textContent = masteryStatus === 'known' ? '✓ จำได้แล้ว' : '↻ ทบทวนอีก';
      badgesDiv.appendChild(tag);
      card.appendChild(badgesDiv);
    }

    card.addEventListener('click', () => {
      const idx = currentDeck.findIndex((w) => w.id === item.id);
      if (idx !== -1) {
        deckIndex = idx;
        resetFlipInstantly();
        renderCurrentCard();
        flashcardScene.scrollIntoView({ behavior: 'smooth', block: 'center' });
        speakWord(item.word);
      }
    });

    fragment.appendChild(card);
  }

  vocabGrid.appendChild(fragment);

  const remaining = currentDeck.length - visibleItems.length;
  if (vocabGridPagination && btnLoadMoreGrid) {
    vocabGridPagination.hidden = remaining <= 0;
    if (remaining > 0) {
      btnLoadMoreGrid.textContent = `โหลดเพิ่มอีก ${Math.min(GRID_PAGE_SIZE, remaining)} คำ (เหลือ ${remaining} คำ)`;
    }
  }
}

function setupEventListeners() {
  // Flip Card on Click (Ignore if clicked audio or fav buttons)
  flashcardScene.addEventListener('click', (e) => {
    if (
      e.target.closest('#btn-audio-front') ||
      e.target.closest('#btn-audio-example') ||
      e.target.closest('.btn-fav-card')
    ) {
      return;
    }
    setFlippedState(!isFlipped);
  });

  // Accessible Keyboard Flip on #flashcard-scene
  flashcardScene.addEventListener('keydown', (e) => {
    if (e.target !== flashcardScene) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      setFlippedState(!isFlipped);
    } else if (e.key === ' ') {
      e.preventDefault();
    }
  });

  flashcardScene.addEventListener('keyup', (e) => {
    if (e.target !== flashcardScene) return;
    if (e.key === ' ') {
      e.preventDefault();
      setFlippedState(!isFlipped);
    }
  });

  // Favorite button on flashcard front and back
  const onFlashcardFavClick = async (e) => {
    e.stopPropagation();
    if (currentDeck.length === 0) return;
    const currentItem = currentDeck[deckIndex];
    if (currentItem) {
      await handleToggleFavorite(currentItem.id);
    }
  };

  if (btnFavFront) btnFavFront.addEventListener('click', onFlashcardFavClick);
  if (btnFavBack) btnFavBack.addEventListener('click', onFlashcardFavClick);

  // Word Audio Button (Front)
  btnAudioFront?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (currentDeck.length > 0) {
      speakWord(currentDeck[deckIndex].word);
    }
  });

  // Example Sentence Audio Button (Back)
  btnAudioExample?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (currentDeck.length > 0 && currentDeck[deckIndex].example) {
      speakWord(currentDeck[deckIndex].example);
    }
  });

  // Navigation
  btnPrevCard?.addEventListener('click', () => {
    if (currentDeck.length === 0) return;
    deckIndex = (deckIndex - 1 + currentDeck.length) % currentDeck.length;
    resetFlipInstantly();
    renderCurrentCard();
  });

  btnNextCard?.addEventListener('click', () => {
    if (currentDeck.length === 0) return;
    deckIndex = (deckIndex + 1) % currentDeck.length;
    resetFlipInstantly();
    renderCurrentCard();
  });

  btnShuffleDeck?.addEventListener('click', () => {
    updateDeck({ shuffle: true });
  });

  // Mastery Self-Check Buttons
  btnMarkReview?.addEventListener('click', () => markCurrentCardMastery('review'));
  btnMarkKnown?.addEventListener('click', () => markCurrentCardMastery('known'));

  // Toggle Expand/Collapse Category Strip
  btnToggleFilters?.addEventListener('click', () => {
    if (!collapsibleFilters) return;
    const expanded = !collapsibleFilters.classList.contains('is-expanded');
    collapsibleFilters.classList.toggle('is-expanded', expanded);
    btnToggleFilters.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    btnToggleFilters.textContent = expanded ? '🎛️ ย่อหมวดหมู่' : '🎛️ หมวดหมู่';
  });

  // Paginated Grid Load More
  btnLoadMoreGrid?.addEventListener('click', () => {
    visibleGridLimit += GRID_PAGE_SIZE;
    renderGrid();
  });

  // Search input
  let searchTimeout = null;
  searchInput?.addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      currentSearch = e.target.value;
      updateDeck();
    }, 250);
  });

  // Level Filters
  document.querySelectorAll('[data-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lvl = btn.getAttribute('data-level');
      if (lvl !== 'all' && !unlockedLevels.includes(lvl)) {
        openVocabLockDialog(lvl);
        return;
      }
      document.querySelectorAll('[data-level]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentLevel = lvl;
      updateDeck();
    });
  });

  // Mastery Filters
  masteryFilterRow?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mastery]');
    if (!btn) return;
    masteryFilterRow.querySelectorAll('[data-mastery]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentMastery = btn.getAttribute('data-mastery') || 'all';
    updateDeck();
  });

  // Category Filters (including Favorites)
  categoryFilterRow?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]');
    if (!btn) return;
    categoryFilterRow.querySelectorAll('[data-category]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentCategory = btn.getAttribute('data-category');
    updateDeck();
  });

  // Listen for favorite events broadcasted from other tabs or components
  window.addEventListener('vocab-favorites-changed', (e) => {
    if (e.detail?.favoriteIds) {
      favoriteIds = e.detail.favoriteIds;
      if (favFilterCount) {
        favFilterCount.textContent = `(${favoriteIds.length})`;
      }
      renderCurrentCard();
      renderGrid();
    }
  });

  // Global keyboard shortcuts (preserving native button/input interactions)
  window.addEventListener('keydown', (e) => {
    const lockDialog = document.getElementById('lock-dialog');
    if (lockDialog?.open) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, select, dialog')) return;

    if (e.key === 'ArrowRight') {
      btnNextCard?.click();
    } else if (e.key === 'ArrowLeft') {
      btnPrevCard?.click();
    } else if ((e.key === ' ' || e.key === 'Enter') && e.target === document.body) {
      e.preventDefault();
      setFlippedState(!isFlipped);
    }
  });
}
