import { doc, setDoc, getDocs, query, collection, where } from 'firebase/firestore';
import { requireLogin, isAdmin } from './lib/auth-guard.js';
import { db } from './lib/firebase.js';
import {
  AVATAR_LIST,
  DEFAULT_AVATAR,
  getAvatarSrc,
  isAvatarUnlocked,
  validateProfileData,
} from './lib/user-profile.js';
import {
  AVATAR_FRAMES,
  CAFE_TITLES,
  getFrameKey,
  getThemeKey,
  getTitleLabel,
  isItemOwned,
  normalizeCafeState,
} from './lib/cafe-meta.js';
import { getDisplayStreak } from './lib/streak.js';
import { calculateStudentOverview } from './lib/student-analytics.js';
import { evaluateBadges } from './lib/badges.js';
import {
  getDailyGoalTarget,
  setDailyGoalTarget,
  getDailyGoalProgress,
} from './lib/daily-goal.js';
import { readCache, writeCache, isSameData } from './lib/local-cache.js';
import { patchSessionUserDoc } from './lib/cache-writes.js';
import { attachUiSounds } from './lib/ui-sound.js';
import { loadTextSize, saveTextSize, applyTextSize, getTextSizeLabel } from './lib/text-size.js';
import { showPageError } from './lib/page-error.js';
import {
  getFavoriteIds,
  getFavoriteVocabItems,
  filterFavorites,
  toggleFavorite,
} from './lib/vocab-favorites.js';

const base = import.meta.env.BASE_URL;

const backLink = document.getElementById('back-link');
if (backLink) backLink.href = `${base}dashboard.html`;

attachUiSounds();

const textSizeButtons = document.querySelectorAll('[data-text-size-opt]');
const textSizeStatusEl = document.getElementById('text-size-status');
function renderTextSizeOptions(activeSize) {
  textSizeButtons.forEach((btn) => {
    const isActive = btn.dataset.textSizeOpt === activeSize;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}
if (textSizeButtons.length > 0) {
  let storage = null;
  try {
    storage = window.localStorage;
  } catch {}
  renderTextSizeOptions(loadTextSize(storage));
  textSizeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.textSizeOpt || 'normal';
      saveTextSize(storage, next);
      applyTextSize(next);
      renderTextSizeOptions(next);
      if (textSizeStatusEl) {
        textSizeStatusEl.textContent = `✓ เปลี่ยนเป็น "${getTextSizeLabel(next).full}" แล้ว มีผลทุกหน้าทันที`;
        textSizeStatusEl.hidden = false;
      }
    });
  });
}

let currentUid = null;
let currentUserDoc = null;
let latestSubmissions = [];
let selectedAvatarId = DEFAULT_AVATAR;
let currentCafeOwned = [];
let currentCafeEquipped = { theme: 'cozy', frame: 'none', title: 'none' };

// Elements
const heroAvatarImg = document.getElementById('hero-avatar-img');
const heroDisplayName = document.getElementById('hero-display-name');
const heroEmail = document.getElementById('hero-email');
const heroTierBadge = document.getElementById('hero-tier-badge');
const openAvatarPickerBtn = document.getElementById('open-avatar-picker-btn');
const btnChangeAvatarText = document.getElementById('btn-change-avatar-text');

// Daily Goal Elements
const goalOptionBtns = document.querySelectorAll('.goal-option-btn');
const profileGoalStatus = document.getElementById('profile-goal-status');
const profileGoalBar = document.getElementById('profile-goal-bar');
const profileGoalDesc = document.getElementById('profile-goal-desc');

// Avatar Modal Elements
const avatarDialog = document.getElementById('avatar-dialog');
const avatarDialogCloseX = document.getElementById('avatar-dialog-close-x');
const avatarDialogCancel = document.getElementById('avatar-dialog-cancel');
const avatarDialogConfirm = document.getElementById('avatar-dialog-confirm');
const avatarPickerModal = document.getElementById('avatar-picker-modal');
const dressupTabs = document.querySelectorAll('[data-dressup-tab]');
const dressupPreviewFrame = document.getElementById('dressup-preview-frame');
const dressupPreviewImg = document.getElementById('dressup-preview-img');
const dressupPreviewTitle = document.getElementById('dressup-preview-title');
const dressupPreviewName = document.getElementById('dressup-preview-name');
const dressupShopLink = document.getElementById('dressup-shop-link');

const profileForm = document.getElementById('profile-form');
const inputNickname = document.getElementById('input-nickname');
const inputFullName = document.getElementById('input-fullname');
const inputGrade = document.getElementById('input-grade');
const inputSchool = document.getElementById('input-school');
const inputPhone = document.getElementById('input-phone');
const inputLineId = document.getElementById('input-lineid');
const errNickname = document.getElementById('err-nickname');
const saveBtn = document.getElementById('save-profile-btn');
const toastEl = document.getElementById('profile-toast');

// Badge Dialog Elements
const badgeDialog = document.getElementById('badge-dialog');
const badgeDialogRarity = document.getElementById('badge-dialog-rarity');
const badgeDialogIcon = document.getElementById('badge-dialog-icon');
const badgeDialogTitle = document.getElementById('badge-dialog-title');
const badgeDialogDesc = document.getElementById('badge-dialog-desc');
const badgeDialogStatusText = document.getElementById('badge-dialog-status-text');
const badgeDialogProgressVal = document.getElementById('badge-dialog-progress-val');
const badgeDialogProgressBar = document.getElementById('badge-dialog-progress-bar');
const badgeDialogClose = document.getElementById('badge-dialog-close');
const badgeDialogCloseX = document.getElementById('badge-dialog-close-x');

if (badgeDialogClose) badgeDialogClose.addEventListener('click', () => badgeDialog?.close());
if (badgeDialogCloseX) badgeDialogCloseX.addEventListener('click', () => badgeDialog?.close());

function attachLightDismissFallback(dialog) {
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const card =
      dialog.querySelector('.avatar-dialog-card, .badge-dialog-card') ||
      dialog.firstElementChild ||
      dialog;
    const rect = card.getBoundingClientRect();
    const isInsideCard =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!isInsideCard) dialog.close();
  });
}

attachLightDismissFallback(avatarDialog);
attachLightDismissFallback(badgeDialog);

let modalSelectedAvatarId = DEFAULT_AVATAR;
let modalSelectedFrameKey = 'none';
let modalSelectedTitleKey = 'none';
let activeDressupTab = 'avatar';

let toastTimer = null;

function showToast(message) {
  if (!toastEl) return;
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.classList.add('show');
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 2600);
}

function renderDailyGoal() {
  const target = getDailyGoalTarget(currentUid);
  const cafeDaily = currentUserDoc ? normalizeCafeState(currentUserDoc).daily : null;
  const progress = getDailyGoalProgress(currentUid, {
    cafeDaily,
    submissions: latestSubmissions,
  });

  goalOptionBtns.forEach((btn) => {
    const btnTarget = Number(btn.dataset.goalTarget);
    btn.setAttribute('aria-pressed', String(btnTarget === target));
  });

  if (profileGoalStatus) {
    profileGoalStatus.textContent = progress.completed
      ? `สำเร็จแล้ว ${progress.current} / ${progress.target} ข้อ 🎉`
      : `วันนี้ ${progress.current} / ${progress.target} ข้อ`;
  }
  if (profileGoalBar) {
    profileGoalBar.style.width = `${progress.percent}%`;
  }
  if (profileGoalDesc) {
    profileGoalDesc.textContent = progress.completed
      ? 'สุดยอด! คุณฝึกครบเป้าหมายวันนี้เรียบร้อยแล้ว'
      : `เหลืออีก ${progress.remaining} ข้อก็จะครบเป้าหมายวันนี้แล้วนะ`;
  }
}

goalOptionBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!currentUid) return;
    const chosen = Number(btn.dataset.goalTarget);
    const savedTarget = setDailyGoalTarget(currentUid, chosen);
    renderDailyGoal();
    showToast(`ตั้งเป้าหมายใหม่เป็น ${savedTarget} ข้อ/วันแล้ว 🎯`);
  });
});

function updateHeroAvatar(avatarId) {
  if (heroAvatarImg) {
    heroAvatarImg.onerror = () => {
      heroAvatarImg.onerror = null;
      heroAvatarImg.src = getAvatarSrc(avatarId, base, 'png');
    };
    heroAvatarImg.src = getAvatarSrc(avatarId, base, 'webp');
  }
}

function updateHeroCosmetics() {
  if (openAvatarPickerBtn) {
    openAvatarPickerBtn.className = `profile-avatar-trigger avatar-frame-wrap avatar-frame-${currentCafeEquipped.frame}`;
  }
  const heroTitleBadge = document.getElementById('hero-title-badge');
  if (heroTitleBadge) {
    const titleLabel = getTitleLabel(currentCafeEquipped.title);
    if (titleLabel) {
      heroTitleBadge.textContent = titleLabel;
      heroTitleBadge.hidden = false;
    } else {
      heroTitleBadge.hidden = true;
    }
  }
}

function updateDressupPreview() {
  if (dressupPreviewFrame) {
    dressupPreviewFrame.className = `avatar-frame-wrap avatar-frame-${modalSelectedFrameKey}`;
  }
  if (dressupPreviewImg) {
    dressupPreviewImg.onerror = () => {
      dressupPreviewImg.onerror = null;
      dressupPreviewImg.src = getAvatarSrc(modalSelectedAvatarId, base, 'png');
    };
    dressupPreviewImg.src = getAvatarSrc(modalSelectedAvatarId, base, 'webp');
  }
  if (dressupPreviewTitle) {
    const label = getTitleLabel(modalSelectedTitleKey);
    if (label) {
      dressupPreviewTitle.textContent = label;
      dressupPreviewTitle.hidden = false;
    } else {
      dressupPreviewTitle.hidden = true;
    }
  }
  if (dressupPreviewName) {
    const av = AVATAR_LIST.find((a) => a.id === modalSelectedAvatarId);
    dressupPreviewName.textContent = av?.title || 'น้องหยกสดใส';
  }
  if (dressupShopLink) {
    dressupShopLink.href = `${base}vocab/cafe.html?open=shop&tab=${activeDressupTab}`;
  }
}

function renderDressupModal() {
  if (!avatarPickerModal) return;
  updateDressupPreview();
  avatarPickerModal.replaceChildren();

  if (activeDressupTab === 'avatar') {
    for (const av of AVATAR_LIST) {
      const unlocked = isAvatarUnlocked(av.id, currentCafeOwned);
      const isSelected = av.id === modalSelectedAvatarId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `avatar-option-btn${unlocked ? '' : ' is-locked'}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
      btn.setAttribute('data-id', av.id);
      btn.disabled = !unlocked;
      btn.title = unlocked
        ? `${av.title} (${av.en})`
        : `${av.title} — ปลดล็อกที่ร้าน Animal Cafe (${av.unlockCost} 🪙)`;

      const img = document.createElement('img');
      img.className = 'avatar-thumb';
      img.src = `${base}avatars/${av.id}.webp`;
      img.alt = av.title;
      img.width = 56;
      img.height = 56;
      img.loading = 'lazy';
      img.onerror = () => {
        img.onerror = null;
        img.src = `${base}avatars/${av.id}.png`;
      };

      const nameSpan = document.createElement('span');
      nameSpan.className = 'avatar-name';
      nameSpan.textContent = unlocked ? av.title : `🔒 ${av.title} (${av.unlockCost} 🪙)`;

      btn.append(img, nameSpan);

      if (unlocked) {
        btn.addEventListener('click', () => {
          modalSelectedAvatarId = av.id;
          avatarPickerModal.querySelectorAll('.avatar-option-btn').forEach((b) => {
            b.setAttribute('aria-checked', b === btn ? 'true' : 'false');
          });
          updateDressupPreview();
        });
      }
      avatarPickerModal.appendChild(btn);
    }
    return;
  }

  if (activeDressupTab === 'frame') {
    for (const frame of AVATAR_FRAMES) {
      const unlocked = isItemOwned(currentCafeOwned, frame.id);
      const isSelected = frame.key === modalSelectedFrameKey;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `avatar-option-btn${unlocked ? '' : ' is-locked'}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
      btn.disabled = !unlocked;
      btn.title = unlocked ? frame.desc : `ปลดล็อกที่ร้าน Animal Cafe (${frame.cost} 🪙)`;

      const wrap = document.createElement('span');
      wrap.className = `avatar-frame-wrap avatar-frame-${frame.key}`;
      const img = document.createElement('img');
      img.className = 'avatar-thumb avatar-frame-thumb';
      img.width = 48;
      img.height = 48;
      img.src = `${base}avatars/${modalSelectedAvatarId}.webp`;
      img.alt = frame.name;
      img.onerror = () => {
        img.onerror = null;
        img.src = `${base}avatars/${modalSelectedAvatarId}.png`;
      };
      wrap.appendChild(img);

      const nameSpan = document.createElement('span');
      nameSpan.className = 'avatar-name';
      nameSpan.textContent = unlocked ? frame.name : `🔒 ${frame.name} (${frame.cost} 🪙)`;

      btn.append(wrap, nameSpan);

      if (unlocked) {
        btn.addEventListener('click', () => {
          modalSelectedFrameKey = frame.key;
          avatarPickerModal.querySelectorAll('.avatar-option-btn').forEach((b) => {
            b.setAttribute('aria-checked', b === btn ? 'true' : 'false');
          });
          updateDressupPreview();
        });
      }
      avatarPickerModal.appendChild(btn);
    }
    return;
  }

  // Title tab
  for (const title of CAFE_TITLES) {
    const unlocked = isItemOwned(currentCafeOwned, title.id);
    const isSelected = title.key === modalSelectedTitleKey;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `avatar-option-btn${unlocked ? '' : ' is-locked'}`;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
    btn.disabled = !unlocked;
    btn.title = unlocked ? title.name : `ปลดล็อกที่ร้าน Animal Cafe (${title.cost} 🪙)`;

    const icon = document.createElement('span');
    icon.className = 'title-option-icon';
    icon.textContent = title.icon;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'avatar-name';
    nameSpan.textContent = unlocked ? title.name : `🔒 ${title.name} (${title.cost} 🪙)`;

    btn.append(icon, nameSpan);

    if (unlocked) {
      btn.addEventListener('click', () => {
        modalSelectedTitleKey = title.key;
        avatarPickerModal.querySelectorAll('.avatar-option-btn').forEach((b) => {
          b.setAttribute('aria-checked', b === btn ? 'true' : 'false');
        });
        updateDressupPreview();
      });
    }
    avatarPickerModal.appendChild(btn);
  }
}

function openAvatarPicker() {
  if (!avatarDialog) return;
  modalSelectedAvatarId = selectedAvatarId;
  modalSelectedFrameKey = currentCafeEquipped.frame;
  modalSelectedTitleKey = currentCafeEquipped.title;
  renderDressupModal();
  avatarDialog.showModal();
}

dressupTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    activeDressupTab = tab.dataset.dressupTab || 'avatar';
    dressupTabs.forEach((t) => {
      const isActive = t === tab;
      t.classList.toggle('active', isActive);
      t.setAttribute('aria-selected', String(isActive));
    });
    renderDressupModal();
  });
});

if (openAvatarPickerBtn) openAvatarPickerBtn.addEventListener('click', openAvatarPicker);
if (btnChangeAvatarText) btnChangeAvatarText.addEventListener('click', openAvatarPicker);
if (avatarDialogCloseX) avatarDialogCloseX.addEventListener('click', () => avatarDialog?.close());
if (avatarDialogCancel) avatarDialogCancel.addEventListener('click', () => avatarDialog?.close());

if (avatarDialogConfirm) {
  avatarDialogConfirm.addEventListener('click', async () => {
    selectedAvatarId = modalSelectedAvatarId;
    currentCafeEquipped = {
      ...currentCafeEquipped,
      frame: modalSelectedFrameKey,
      title: modalSelectedTitleKey,
    };
    updateHeroAvatar(selectedAvatarId);
    updateHeroCosmetics();
    avatarDialog?.close();

    // Auto-save avatar + frame + title choice if user is logged in
    if (currentUid) {
      try {
        const patch = {
          avatarId: selectedAvatarId,
          cafeEquipped: currentCafeEquipped,
          updatedAt: new Date().toISOString(),
        };
        await setDoc(doc(db, 'users', currentUid), patch, { merge: true });
        patchSessionUserDoc(currentUid, {
          avatarId: selectedAvatarId,
          cafeEquipped: currentCafeEquipped,
        });
        showToast('บันทึกการแต่งตัวเรียบร้อยแล้ว ✨');
      } catch (err) {
        // ยังไม่ได้บันทึก — กันข้อมูลจาก server มาทับอวตารที่เพิ่งเลือก
        formDirty = true;
        console.error('Failed to auto-save avatar:', err);
        showToast('เลือกการแต่งตัวแล้ว (อย่าลืมกดบันทึกข้อมูล)');
      }
    }
  });
}

function openBadgeModal(badge) {
  if (!badgeDialog) return;
  badgeDialogRarity.textContent = badge.rarity.toUpperCase();
  badgeDialogRarity.style.color = badge.unlocked ? '#b45309' : '#475569';
  badgeDialogRarity.style.background = badge.unlocked ? '#fef3c7' : '#f1f5f9';

  badgeDialogIcon.textContent = badge.icon;
  badgeDialogTitle.textContent = badge.title;
  badgeDialogDesc.textContent = badge.description;

  badgeDialogStatusText.textContent = badge.unlocked ? '✅ ปลดล็อกสำเร็จแล้ว!' : '⏳ กำลังสะสมความคืบหน้า';
  badgeDialogStatusText.style.color = badge.unlocked ? '#047857' : '#475569';

  badgeDialogProgressVal.textContent = badge.progressText;
  badgeDialogProgressBar.style.width = `${badge.percent}%`;
  badgeDialogProgressBar.style.background = badge.unlocked ? '#10b981' : '#f59e0b';

  badgeDialog.showModal();
}

function renderBadges(badges) {
  const trophyGrid = document.getElementById('trophy-grid');
  const unlockedCountEl = document.getElementById('unlocked-count');
  if (!trophyGrid) return;

  trophyGrid.replaceChildren();

  const unlockedCount = badges.filter((b) => b.unlocked).length;
  if (unlockedCountEl) {
    unlockedCountEl.textContent = String(unlockedCount);
  }

  for (const badge of badges) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `trophy-item ${badge.unlocked ? 'trophy-item--unlocked' : 'trophy-item--locked'}`;
    item.title = `${badge.title}: ${badge.description}`;

    const iconEl = document.createElement('span');
    iconEl.className = 'trophy-icon';
    iconEl.setAttribute('aria-hidden', 'true');
    iconEl.textContent = badge.icon;

    const nameEl = document.createElement('span');
    nameEl.className = 'trophy-name';
    nameEl.textContent = badge.title;

    const progressEl = document.createElement('span');
    progressEl.className = 'trophy-progress-mini';
    progressEl.textContent = badge.unlocked ? 'สำเร็จ ✨' : `${badge.current}/${badge.target}`;

    item.append(iconEl, nameEl, progressEl);

    if (!badge.unlocked) {
      const lockEl = document.createElement('span');
      lockEl.className = 'trophy-lock-badge';
      lockEl.setAttribute('aria-hidden', 'true');
      lockEl.textContent = '🔒';
      item.appendChild(lockEl);
    }

    item.addEventListener('click', () => openBadgeModal(badge));
    trophyGrid.appendChild(item);
  }
}

const favWordsCounter = document.getElementById('fav-words-counter');
const favVocabEmpty = document.getElementById('fav-vocab-empty');
const favFilterEmpty = document.getElementById('fav-filter-empty');
const favVocabGrid = document.getElementById('fav-vocab-grid');
const favSearchInput = document.getElementById('fav-search-input');
const favLevelPills = document.querySelectorAll('[data-fav-level]');

let profileFavoriteIds = [];
let favSearchQuery = '';
let favLevelFilter = 'all';

function speakWord(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}

function createFavCard(item) {
  const card = document.createElement('article');
  card.className = 'fav-card';
  card.id = `fav-card-${item.id}`;

  const header = document.createElement('div');
  header.className = 'fav-card-header';

  const wordWrap = document.createElement('div');
  wordWrap.className = 'fav-card-word-wrap';

  const wordEl = document.createElement('h3');
  wordEl.className = 'fav-card-word';
  wordEl.textContent = item.word;

  const posEl = document.createElement('span');
  posEl.className = 'fav-card-pos';
  posEl.textContent = item.pos;

  wordWrap.append(wordEl, posEl);

  const actions = document.createElement('div');
  actions.className = 'fav-card-actions';

  const audioBtn = document.createElement('button');
  audioBtn.type = 'button';
  audioBtn.className = 'btn-fav-audio';
  audioBtn.title = 'ฟังเสียงอ่าน';
  audioBtn.setAttribute('aria-label', `ฟังเสียงอ่านคำว่า ${item.word}`);
  audioBtn.textContent = '🔊';
  audioBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    speakWord(item.word);
  });

  const unstarBtn = document.createElement('button');
  unstarBtn.type = 'button';
  unstarBtn.className = 'btn-fav-unstar';
  unstarBtn.title = 'ถอนคำศัพท์นี้ออกจากรายการที่บันทึกไว้';
  unstarBtn.setAttribute('aria-label', `ถอนคำว่า ${item.word} ออกจากรายการที่บันทึกไว้`);
  unstarBtn.textContent = '⭐';
  unstarBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    card.classList.add('removing');
    setTimeout(async () => {
      profileFavoriteIds = await toggleFavorite(db, currentUid, item.id, profileFavoriteIds);
      renderFavoriteVocab(profileFavoriteIds);
      showToast(`ถอนคำว่า "${item.word}" เรียบร้อยแล้ว`);
    }, 200);
  });

  actions.append(audioBtn, unstarBtn);
  header.append(wordWrap, actions);

  const thaiEl = document.createElement('p');
  thaiEl.className = 'fav-card-thai';
  thaiEl.textContent = item.thai;

  const exampleEl = document.createElement('p');
  exampleEl.className = 'fav-card-example';
  exampleEl.textContent = item.example;

  const meta = document.createElement('div');
  meta.className = 'fav-card-meta';

  const lvlTag = document.createElement('span');
  lvlTag.className = 'fav-level-tag';
  lvlTag.dataset.lvl = item.level;
  lvlTag.textContent = item.level;

  const catTag = document.createElement('span');
  catTag.className = 'fav-category-tag';
  catTag.textContent = item.categoryLabel || item.category;

  meta.append(lvlTag, catTag);
  card.append(header, thaiEl, exampleEl, meta);
  return card;
}

function renderFavoriteVocab(favIds) {
  if (!favVocabGrid) return;
  profileFavoriteIds = favIds || [];
  const allSavedItems = getFavoriteVocabItems(profileFavoriteIds);

  if (favWordsCounter) {
    favWordsCounter.textContent = `${allSavedItems.length} คำ`;
  }

  if (allSavedItems.length === 0) {
    if (favVocabEmpty) favVocabEmpty.hidden = false;
    if (favFilterEmpty) favFilterEmpty.hidden = true;
    favVocabGrid.replaceChildren();
    return;
  }

  if (favVocabEmpty) favVocabEmpty.hidden = true;

  const filtered = filterFavorites(allSavedItems, profileFavoriteIds, {
    level: favLevelFilter,
    search: favSearchQuery,
  });

  favVocabGrid.replaceChildren();

  if (filtered.length === 0) {
    if (favFilterEmpty) favFilterEmpty.hidden = false;
    return;
  }

  if (favFilterEmpty) favFilterEmpty.hidden = true;
  for (const item of filtered) {
    favVocabGrid.appendChild(createFavCard(item));
  }
}

if (favSearchInput) {
  favSearchInput.addEventListener('input', () => {
    favSearchQuery = favSearchInput.value || '';
    renderFavoriteVocab(profileFavoriteIds);
  });
}

favLevelPills.forEach((pill) => {
  pill.addEventListener('click', () => {
    favLevelFilter = pill.dataset.favLevel || 'all';
    favLevelPills.forEach((p) => {
      p.setAttribute('aria-pressed', String(p === pill));
    });
    renderFavoriteVocab(profileFavoriteIds);
  });
});

let formDirty = false;
let shownStats = null;

function renderIdentity(user, userDoc) {
  currentUid = user.uid;
  currentUserDoc = userDoc;
  currentCafeOwned = Array.isArray(userDoc?.cafeOwned) ? userDoc.cafeOwned : [];
  currentCafeEquipped = {
    theme: getThemeKey(userDoc?.cafeEquipped),
    frame: getFrameKey(userDoc?.cafeEquipped),
    title: CAFE_TITLES.some((t) => t.key === userDoc?.cafeEquipped?.title)
      ? userDoc.cafeEquipped.title
      : 'none',
  };
  updateHeroCosmetics();
  renderDailyGoal();

  const heroCoins = document.getElementById('hero-coins');
  if (heroCoins) {
    heroCoins.textContent = (Number(userDoc?.cafeCoins) || 0).toLocaleString();
  }

  const streakInfo = getDisplayStreak(userDoc?.streak);
  const heroStreak = document.getElementById('hero-streak');
  const heroStreakPill = document.getElementById('hero-streak-pill');
  if (heroStreak) heroStreak.textContent = String(streakInfo.effectiveCurrent);
  if (heroStreakPill) heroStreakPill.classList.toggle('active-today', streakInfo.activeToday);

  // Load Favorite Vocabulary
  profileFavoriteIds = getFavoriteIds(userDoc, currentUid);
  renderFavoriteVocab(profileFavoriteIds);

  // ตั้งทั้งสองทาง: cache อาจบอกว่าเป็นแอดมิน แต่ server บอกว่าไม่ใช่แล้ว
  const navAdminLink = document.getElementById('nav-admin-link');
  if (navAdminLink) {
    navAdminLink.href = `${base}admin/index.html`;
    navAdminLink.hidden = !isAdmin(userDoc);
  }

  // ถ้ากำลังแก้ฟอร์มอยู่ ห้ามทับ avatar ที่เพิ่งเลือก
  if (!formDirty) {
    selectedAvatarId = userDoc?.avatarId || DEFAULT_AVATAR;
    updateHeroAvatar(selectedAvatarId);
  }

  const nickname = userDoc?.nickname || '';
  const fullName = userDoc?.fullName || user.displayName || '';
  const displayName = nickname || fullName || 'เพื่อนๆ ผู้เรียน';

  if (heroDisplayName) heroDisplayName.textContent = displayName;
  if (heroEmail) heroEmail.textContent = user.email || '';

  if (heroTierBadge) {
    if (userDoc?.role === 'admin') {
      heroTierBadge.textContent = '⚙️ ผู้ดูแลระบบ';
      heroTierBadge.className = 'profile-tier-badge profile-tier-badge--admin';
    } else if (userDoc?.tier === 'full') {
      heroTierBadge.textContent = '⭐ สมาชิกเต็มรูปแบบ (ครบทุกระดับ)';
      heroTierBadge.className = 'profile-tier-badge profile-tier-badge--full';
    } else {
      heroTierBadge.textContent = '🌱 สมาชิกเริ่มต้น (เรียนฟรี)';
      heroTierBadge.className = 'profile-tier-badge';
    }
  }

  // ห้ามทับสิ่งที่ผู้ใช้กำลังพิมพ์อยู่ตอนข้อมูลจาก server มาถึง
  if (formDirty) return;
  const prefixRadioPee = document.getElementById('profile-prefix-pee');
  const prefixRadioNong = document.getElementById('profile-prefix-nong');
  if (userDoc?.prefix === 'พี่') {
    if (prefixRadioPee) prefixRadioPee.checked = true;
  } else {
    if (prefixRadioNong) prefixRadioNong.checked = true;
  }

  if (inputNickname) inputNickname.value = nickname;
  if (inputFullName) inputFullName.value = userDoc?.fullName || '';
  if (inputGrade) inputGrade.value = userDoc?.grade || '';
  if (inputSchool) inputSchool.value = userDoc?.school || '';
  if (inputPhone) inputPhone.value = userDoc?.phone || '';
  if (inputLineId) inputLineId.value = userDoc?.lineId || '';
}

function renderStats(overview, stageClears, userDoc) {
  const statStars = document.getElementById('stat-total-stars');
  const statClears = document.getElementById('stat-total-clears');
  const statAttempts = document.getElementById('stat-total-attempts');
  const statCafeScore = document.getElementById('stat-cafe-score');

  if (statStars) statStars.textContent = (overview.totalStars ?? 0).toLocaleString();
  if (statClears) statClears.textContent = (overview.totalStagesCleared ?? 0).toLocaleString();
  if (statAttempts) statAttempts.textContent = (overview.totalQuestionsAnswered ?? 0).toLocaleString();

  const cafeHighScore = userDoc?.speedCafeStats?.highScore || 0;
  if (statCafeScore) statCafeScore.textContent = cafeHighScore.toLocaleString();

  // Read client-side metrics for badges
  let cafeMaxCombo = userDoc?.speedCafeStats?.maxCombo || 0;
  let hasReadHandbook = false;
  try {
    if (!cafeMaxCombo) {
      cafeMaxCombo = parseInt(localStorage.getItem('pik_cafe_max_combo') || '0', 10);
    }
    hasReadHandbook = localStorage.getItem('pik_handbook_visited') === 'true';
  } catch {}

  // Evaluate 12 Badges with flattened metrics
  const badges = evaluateBadges({
    totalStars: overview.totalStars,
    totalStagesCleared: overview.totalStagesCleared,
    masteredStagesCount: overview.masteredStagesCount,
    totalQuestionsAnswered: overview.totalQuestionsAnswered,
    stageClears,
    cafeMaxCombo,
    hasReadHandbook,
  });
  renderBadges(badges);
}

// ผูกครั้งเดียวนอก requireLogin — callback ถูกเรียกสองรอบ (cache แล้ว server)
if (profileForm) {
  profileForm.addEventListener('input', () => {
    formDirty = true;
    if (errNickname && !errNickname.hidden && inputNickname?.value.trim()) {
      errNickname.hidden = true;
      inputNickname.removeAttribute('aria-invalid');
    }
  });
  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentUid) return;
    if (errNickname) errNickname.hidden = true;
    inputNickname?.removeAttribute('aria-invalid');

    const chosenPrefix = document.querySelector('input[name="profile-prefix"]:checked')?.value || 'น้อง';
    const raw = {
      fullName: inputFullName?.value,
      nickname: inputNickname?.value,
      prefix: chosenPrefix,
      grade: inputGrade?.value,
      school: inputSchool?.value,
      phone: inputPhone?.value,
      lineId: inputLineId?.value,
      avatarId: selectedAvatarId,
    };

    const { valid, errors, cleaned } = validateProfileData(raw);

    if (!valid) {
      if (errors.nickname && errNickname) {
        errNickname.textContent = errors.nickname;
        errNickname.hidden = false;
        inputNickname?.setAttribute('aria-invalid', 'true');
        inputNickname?.focus();
      }
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'กำลังบันทึก…';

    try {
      const updatePayload = {
        ...cleaned,
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(db, 'users', currentUid), updatePayload, { merge: true });
      patchSessionUserDoc(currentUid, updatePayload);
      formDirty = false;

      if (heroDisplayName) heroDisplayName.textContent = cleaned.callName || cleaned.nickname || cleaned.fullName;
      showToast('บันทึกข้อมูลเรียบร้อยแล้ว ✨');
    } catch (err) {
      console.error('Profile update failed:', err);
      showPageError('ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'บันทึกข้อมูล ✨';
    }
  });
}

requireLogin(async (firebaseUser, userDoc) => {
  renderIdentity(firebaseUser, userDoc);

  try {
    const [clearsSnap, subsSnap] = await Promise.all([
      getDocs(query(collection(db, 'stageClears'), where('uid', '==', firebaseUser.uid))),
      getDocs(query(collection(db, 'submissions'), where('uid', '==', firebaseUser.uid))),
    ]);

    const stageClears = clearsSnap.docs.map((d) => d.data());
    const submissions = subsSnap.docs.map((d) => d.data());
    latestSubmissions = submissions;
    renderDailyGoal();

    const overview = calculateStudentOverview({ submissions, stageClears });

    const stats = { overview, stageClears, cafe: userDoc?.speedCafeStats ?? null };
    if (!isSameData(stats, shownStats)) renderStats(overview, stageClears, userDoc);
    shownStats = stats;
    writeCache(firebaseUser.uid, 'overview', overview);
    writeCache(firebaseUser.uid, 'clears', stageClears);
  } catch (err) {
    console.error('Failed to load profile stats:', err);
  }
}, {
  onCached(user, userDoc) {
    renderIdentity(user, userDoc);
    const overview = readCache(user.uid, 'overview');
    const stageClears = readCache(user.uid, 'clears');
    if (overview && stageClears) {
      renderStats(overview, stageClears, userDoc);
      shownStats = { overview, stageClears, cafe: userDoc?.speedCafeStats ?? null };
    }
  },
});
