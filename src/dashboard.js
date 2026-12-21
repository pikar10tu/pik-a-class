import { signOut } from 'firebase/auth';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { requireLogin, isAdmin } from './lib/auth-guard.js';
import { auth, db } from './lib/firebase.js';
import {
  getAvatarSrc,
  isLevelAllowed,
  clearedLevelsFromClears,
  LEVEL_SEQUENCE,
} from './lib/user-profile.js';
import { getFrameKey, getTitleLabel, normalizeCafeState, getDailyOrdersStatus } from './lib/cafe-meta.js';
import { getDisplayStreak } from './lib/streak.js';
import { attachUiSounds, triggerMascotReaction } from './lib/ui-sound.js';
import { bindTextSizeToggleBtn } from './lib/text-size.js';
import { calculateStudentOverview } from './lib/student-analytics.js';
import { getDailyGoalProgress } from './lib/daily-goal.js';
import { fetchStages } from './lib/stage-io.js';
import { readTier } from './lib/queries.js';
import { buildStagePath, clearsByStageId } from './lib/stage-progress.js';
import { readCache, writeCache, isSameData, clearAll } from './lib/local-cache.js';

const base = import.meta.env.BASE_URL;
const RING_CIRCUMFERENCE = 2 * Math.PI * 26;

const learnLink = document.getElementById('learn-link');
if (learnLink) learnLink.href = `${base}learn/index.html`;

const cafeLink = document.getElementById('cafe-link');
if (cafeLink) cafeLink.href = `${base}vocab/cafe.html`;

const handbookLink = document.getElementById('handbook-link');
if (handbookLink) handbookLink.href = `${base}handbook.html`;

const vocabLink = document.getElementById('vocab-link');
if (vocabLink) vocabLink.href = `${base}vocab/index.html`;

const userPillLink = document.getElementById('user-pill-link');
if (userPillLink) userPillLink.href = `${base}profile.html`;

attachUiSounds();
bindTextSizeToggleBtn(document.getElementById('btn-text-size'));

const MASCOT_TIPS = [
  'วันนี้ลองเก็บดาวเพิ่มอีกสักด่านไหม? 🌟',
  'อ่านสูตรในคู่มือไวยากรณ์ก่อนลุยด่านได้นะ 📖',
  'แวะเปิดร้าน Animal Cafe เก็บเหรียญแต่งตัวกัน! ☕',
  'ท่องศัพท์วันละ 10 คำ จำแม่นขึ้นชัวร์ 🗂️',
  'ผิดไม่เป็นไร ลองซ้ำได้เสมอ พี่หยกเชียร์อยู่! 🌱',
];
let mascotTipIdx = -1;
const mascotBtn = document.getElementById('dashboard-mascot-btn');
const mascotBubble = document.getElementById('dashboard-mascot-bubble');
if (mascotBtn && mascotBubble) {
  mascotBtn.addEventListener('click', () => {
    mascotTipIdx = (mascotTipIdx + 1) % MASCOT_TIPS.length;
    mascotBubble.textContent = MASCOT_TIPS[mascotTipIdx];
    const mascotImg = document.getElementById('dashboard-mascot');
    if (mascotImg) triggerMascotReaction(mascotImg);
  });
}

function stagesCacheName(tier, isUserAdmin) {
  return `stages:index:${isUserAdmin ? 'admin' : tier}`;
}

async function loadAccessibleStages(userDoc) {
  const isUserAdmin = isAdmin(userDoc);
  const tier = readTier(userDoc);
  if (tier === 'full' || isUserAdmin) {
    return fetchStages(db, { tier, allowedLevels: userDoc?.allowedLevels });
  }
  const perLevel = await Promise.all(
    LEVEL_SEQUENCE.map((level) =>
      fetchStages(db, { skill: 'grammar', level, tier: 'free', allowedLevels: userDoc?.allowedLevels })),
  );
  return perLevel.flat();
}

function findNextUnclearStage(userDoc, stages, stageClears) {
  if (!Array.isArray(stages) || stages.length === 0) return null;
  const clears = Array.isArray(stageClears) ? stageClears : [];
  const clearedLevels = clearedLevelsFromClears(clears);
  const clearsMap = clearsByStageId(clears);

  for (const level of LEVEL_SEQUENCE) {
    if (!isLevelAllowed(userDoc, level, clearedLevels)) continue;
    const levelStages = stages.filter((s) => s.skill === 'grammar' && s.level === level);
    if (levelStages.length === 0) continue;
    const path = buildStagePath(levelStages, clearsMap);
    const next = path.find((entry) => entry.unlocked && !entry.cleared);
    if (next) {
      return { ...next, level, skill: 'grammar' };
    }
  }
  return null;
}

function renderProfile(user, userDoc) {
  const callName = userDoc?.callName?.trim();
  const nickname = userDoc?.nickname?.trim();
  const displayName = nickname || user.displayName || 'เพื่อนๆ';

  const avatarId = userDoc?.avatarId || 'avatar-1';
  const avatarSrc = getAvatarSrc(avatarId, base, 'webp');

  const mascotEl = document.getElementById('dashboard-mascot');
  if (mascotEl) {
    mascotEl.onerror = () => {
      mascotEl.onerror = null;
      mascotEl.src = getAvatarSrc(avatarId, base, 'png');
    };
    if (mascotEl.getAttribute('src') !== avatarSrc) mascotEl.src = avatarSrc;
    mascotEl.alt = 'น้องหยกอวตาร';
  }

  const mascotFrame = document.getElementById('dashboard-mascot-frame');
  if (mascotFrame) {
    mascotFrame.className = `avatar-frame-wrap avatar-frame-${getFrameKey(userDoc?.cafeEquipped)}`;
  }

  const titleChip = document.getElementById('dashboard-title-chip');
  if (titleChip) {
    const titleLabel = getTitleLabel(userDoc?.cafeEquipped?.title);
    if (titleLabel) {
      titleChip.textContent = titleLabel;
      titleChip.hidden = false;
    } else {
      titleChip.hidden = true;
    }
  }

  const statCoins = document.getElementById('stat-coins');
  if (statCoins) {
    statCoins.textContent = (Number(userDoc?.cafeCoins) || 0).toLocaleString();
  }

  const streakInfo = getDisplayStreak(userDoc?.streak);
  const statStreak = document.getElementById('stat-streak');
  if (statStreak) statStreak.textContent = String(streakInfo.effectiveCurrent);

  const greetingTarget = callName ? callName : `คุณ ${displayName}`;
  const welcomeEl = document.getElementById('welcome-message');
  if (welcomeEl) welcomeEl.textContent = `สวัสดี${greetingTarget}!`;

  const userPill = document.getElementById('user-pill');
  if (userPill) {
    let pillImg = userPill.querySelector('.user-pill-avatar');
    let pillName = userPill.querySelector('.user-pill-name');
    if (!pillImg || !pillName) {
      userPill.replaceChildren();
      const wrap = document.createElement('span');
      wrap.className = 'user-pill-avatar-wrap';
      pillImg = document.createElement('img');
      pillImg.className = 'user-pill-avatar';
      pillImg.alt = 'Avatar';
      pillImg.width = 22;
      pillImg.height = 22;
      wrap.appendChild(pillImg);

      pillName = document.createElement('span');
      pillName.className = 'user-pill-name';
      userPill.append(wrap, pillName);
    }
    pillImg.onerror = () => {
      pillImg.onerror = null;
      pillImg.src = getAvatarSrc(avatarId, base, 'png');
    };
    if (pillImg.getAttribute('src') !== avatarSrc) pillImg.src = avatarSrc;
    // ชื่อมาจากผู้ใช้กรอกเอง — ใส่ผ่าน textContent เสมอ ห้ามแทรกลง innerHTML
    pillName.textContent = callName || displayName;
    userPill.removeAttribute('aria-busy');
  }

  // ตั้งทั้งสองทาง: cache อาจบอกว่าเป็นแอดมิน แต่ server บอกว่าไม่ใช่แล้ว
  const admin = isAdmin(userDoc);
  const adminLink = document.getElementById('admin-link');
  if (adminLink) adminLink.href = `${base}admin/index.html`;
  const adminEntry = document.getElementById('admin-entry');
  if (adminEntry) adminEntry.hidden = !admin;
  const navAdminLink = document.getElementById('nav-admin-link');
  if (navAdminLink) {
    navAdminLink.href = `${base}admin/index.html`;
    navAdminLink.hidden = !admin;
  }
}

function renderDailyGoalAndCta({ uid, userDoc, submissions = [], stages = [], stageClears = [] }) {
  const cafeState = normalizeCafeState(userDoc);
  const dailyStatuses = getDailyOrdersStatus(cafeState.daily);
  const claimableCount = dailyStatuses.filter((q) => q.canClaim).length;
  const streakInfo = getDisplayStreak(userDoc?.streak);
  const goal = getDailyGoalProgress(uid, {
    cafeDaily: cafeState.daily,
    submissions,
  });

  const goalCard = document.getElementById('today-goal-card');
  const ringCircle = document.getElementById('daily-goal-ring-circle');
  const ringFraction = document.getElementById('daily-goal-fraction');
  const goalBadge = document.getElementById('daily-goal-badge');
  const goalIcon = document.getElementById('today-goal-icon');
  const goalTitle = document.getElementById('today-goal-title');
  const goalSub = document.getElementById('today-goal-sub');
  const goalCta = document.getElementById('today-goal-cta');
  const cafeBonusLink = document.getElementById('today-goal-cafe-bonus');

  if (goalCard) goalCard.classList.toggle('is-complete', goal.completed);
  if (ringCircle) {
    const offset = RING_CIRCUMFERENCE * (1 - goal.percent / 100);
    ringCircle.setAttribute('stroke-dasharray', RING_CIRCUMFERENCE.toFixed(2));
    ringCircle.setAttribute('stroke-dashoffset', offset.toFixed(2));
  }
  if (ringFraction) ringFraction.textContent = `${goal.current}/${goal.target}`;
  if (goalBadge) {
    goalBadge.textContent = goal.completed ? 'สำเร็จ 100% 🎉' : `${goal.percent}% วันนี้`;
  }

  const nextStage = findNextUnclearStage(userDoc, stages, stageClears);

  if (goalIcon && goalTitle && goalSub) {
    if (goal.completed) {
      goalIcon.textContent = '🎉';
      goalTitle.textContent = `เป้าหมายวันนี้สำเร็จแล้ว! (${goal.current}/${goal.target} ข้อ)`;
      goalSub.textContent =
        streakInfo.activeToday
          ? `ต่อไฟ Streak ${streakInfo.effectiveCurrent} วันติดเรียบร้อย ลุยต่อหรือลองโหมดอื่นได้เลย!`
          : 'เก่งมาก! ฝึกครบเป้าหมายรายวันแล้ว จะลุยด่านต่อหรือพักเล่นคาเฟ่ก็ได้นะ';
    } else if (streakInfo.activeToday) {
      goalIcon.textContent = '🔥';
      goalTitle.textContent = `ต่อไฟแล้ว ${streakInfo.effectiveCurrent} วันติด · เหลืออีก ${goal.remaining} ข้อ`;
      goalSub.textContent = `วันนี้ฝึกไปแล้ว ${goal.current}/${goal.target} ข้อ — ลุยต่อให้ครบวงแหวนเป้าหมายเลย!`;
    } else {
      goalIcon.textContent = '🎯';
      goalTitle.textContent =
        streakInfo.effectiveCurrent > 0
          ? `เป้าหมายวันนี้: ฝึกอีก ${goal.remaining} ข้อ (รักษาไฟ ${streakInfo.effectiveCurrent} วัน)`
          : `เป้าหมายวันนี้: ฝึกให้ครบ ${goal.target} ข้อ`;
      goalSub.textContent =
        'ทำแบบฝึกหัดตะลุยด่าน ท่องศัพท์ หรือเสิร์ฟเมนูคาเฟ่ เพื่อต่อไฟ Streak และรับเหรียญ 🪙';
    }
  }

  if (goalCta) {
    if (nextStage) {
      goalCta.href = `${base}learn/play.html?stage=${encodeURIComponent(nextStage.id)}`;
      goalCta.className = 'btn-chunky today-goal-cta';
      goalCta.textContent = `🚀 เรียนต่อ: ${nextStage.level} ด่าน ${nextStage.order}`;
    } else if (claimableCount > 0 || (Array.isArray(stages) && stages.length > 0)) {
      goalCta.href = `${base}vocab/cafe.html`;
      goalCta.className = 'btn-chunky btn-cafe today-goal-cta';
      goalCta.textContent =
        claimableCount > 0
          ? `🎁 รับรางวัลคาเฟ่ (${claimableCount})`
          : '☕ เปิดร้านคาเฟ่ฝึกศัพท์';
    } else {
      goalCta.href = `${base}learn/index.html`;
      goalCta.className = 'btn-chunky today-goal-cta';
      goalCta.textContent = '🚀 เลือกเกาะตะลุยด่าน';
    }
  }

  if (cafeBonusLink) {
    if (nextStage && claimableCount > 0) {
      cafeBonusLink.href = `${base}vocab/cafe.html`;
      cafeBonusLink.textContent = `🎁 รับเหรียญคาเฟ่ (${claimableCount})`;
      cafeBonusLink.hidden = false;
    } else {
      cafeBonusLink.hidden = true;
    }
  }

  const guidedStep1Link = document.getElementById('guided-step-1-link');
  const guidedStep1Desc = document.getElementById('guided-step-1-desc');
  const guidedStep2Link = document.getElementById('guided-step-2-link');
  const guidedStep3Link = document.getElementById('guided-step-3-link');
  if (guidedStep2Link) guidedStep2Link.href = `${base}vocab/cafe.html`;
  if (guidedStep3Link) guidedStep3Link.href = `${base}vocab/index.html`;
  if (guidedStep1Link) {
    if (nextStage) {
      guidedStep1Link.href = `${base}learn/play.html?stage=${encodeURIComponent(nextStage.stage.id)}`;
      if (guidedStep1Desc) {
        guidedStep1Desc.textContent = `ต่อด่าน ${nextStage.stage.title || nextStage.level} (${nextStage.level}) ได้เลย`;
      }
    } else {
      guidedStep1Link.href = `${base}learn/index.html`;
      if (guidedStep1Desc) {
        guidedStep1Desc.textContent = 'ฝึกทำโจทย์สั้นๆ สะสมดาวปลดล็อกด่าน';
      }
    }
  }
}

function renderStats(overview) {
  const statStars = document.getElementById('stat-stars');
  const statStages = document.getElementById('stat-stages');
  if (statStars) statStars.textContent = (overview.totalStars ?? 0).toLocaleString();
  if (statStages) statStages.textContent = (overview.totalStagesCleared ?? 0).toLocaleString();
  const heroStats = document.getElementById('hero-stats');
  if (heroStats) heroStats.hidden = false;
  const skeleton = document.getElementById('hero-stats-skeleton');
  if (skeleton) skeleton.hidden = true;
}

let shownOverview = null;

requireLogin(async (firebaseUser, userDoc) => {
  renderProfile(firebaseUser, userDoc);

  const cachedStages = readCache(firebaseUser.uid, stagesCacheName(readTier(userDoc), isAdmin(userDoc))) ?? [];
  const cachedClears = readCache(firebaseUser.uid, 'clears') ?? [];
  renderDailyGoalAndCta({
    uid: firebaseUser.uid,
    userDoc,
    submissions: [],
    stages: cachedStages,
    stageClears: cachedClears,
  });

  try {
    const [clearsSnap, subsSnap, stagesResult] = await Promise.all([
      getDocs(query(collection(db, 'stageClears'), where('uid', '==', firebaseUser.uid))),
      getDocs(query(collection(db, 'submissions'), where('uid', '==', firebaseUser.uid))),
      loadAccessibleStages(userDoc).catch(() => null),
    ]);
    const stageClears = clearsSnap.docs.map((d) => d.data());
    const submissions = subsSnap.docs.map((d) => d.data());
    const stages = stagesResult ?? cachedStages;
    // เก็บเฉพาะตัวเลขที่คำนวณแล้ว submissions ดิบโตเรื่อยๆ ไม่เก็บลงเครื่อง
    const overview = calculateStudentOverview({ submissions, stageClears });

    if (!isSameData(overview, shownOverview)) renderStats(overview);
    shownOverview = overview;
    writeCache(firebaseUser.uid, 'overview', overview);
    writeCache(firebaseUser.uid, 'clears', stageClears);
    if (stagesResult) {
      writeCache(firebaseUser.uid, stagesCacheName(readTier(userDoc), isAdmin(userDoc)), stagesResult);
    }

    renderDailyGoalAndCta({
      uid: firebaseUser.uid,
      userDoc,
      submissions,
      stages,
      stageClears,
    });
  } catch (error) {
    console.error('Failed to load student progress:', error);
    // ไม่มีตัวเลขให้แสดง — เอาโครงร่างออก ไม่ให้วิบวับค้าง
    const skeleton = document.getElementById('hero-stats-skeleton');
    if (skeleton && !shownOverview) skeleton.hidden = true;
  }
}, {
  onCached(user, userDoc) {
    renderProfile(user, userDoc);
    const overview = readCache(user.uid, 'overview');
    if (overview) {
      renderStats(overview);
      shownOverview = overview;
    }
    const cachedStages = readCache(user.uid, stagesCacheName(readTier(userDoc), isAdmin(userDoc))) ?? [];
    const cachedClears = readCache(user.uid, 'clears') ?? [];
    renderDailyGoalAndCta({
      uid: user.uid,
      userDoc,
      submissions: [],
      stages: cachedStages,
      stageClears: cachedClears,
    });
  },
});

const signOutBtn = document.getElementById('sign-out-btn');
if (signOutBtn) {
  signOutBtn.addEventListener('click', () => {
    // ล้างก่อน signOut — เครื่องใช้ร่วม (แท็บเล็ตโรงเรียน) ต้องไม่เหลือข้อมูลคนเก่า
    clearAll();
    signOut(auth);
  });
}
