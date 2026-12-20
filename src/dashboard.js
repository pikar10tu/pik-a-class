import { signOut } from 'firebase/auth';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { requireLogin, isAdmin } from './lib/auth-guard.js';
import { auth, db } from './lib/firebase.js';
import { getAvatarSrc } from './lib/user-profile.js';
import { getFrameKey, getTitleLabel, normalizeCafeState, getDailyOrdersStatus } from './lib/cafe-meta.js';
import { getDisplayStreak } from './lib/streak.js';
import { attachUiSounds } from './lib/ui-sound.js';
import { calculateStudentOverview } from './lib/student-analytics.js';
import { readCache, writeCache, isSameData, clearAll } from './lib/local-cache.js';

const base = import.meta.env.BASE_URL;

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

  const cafeState = normalizeCafeState(userDoc);
  const dailyStatuses = getDailyOrdersStatus(cafeState.daily);
  const claimableCount = dailyStatuses.filter((q) => q.canClaim).length;
  const completedCount = dailyStatuses.filter((q) => q.completed).length;

  const goalIcon = document.getElementById('today-goal-icon');
  const goalTitle = document.getElementById('today-goal-title');
  const goalSub = document.getElementById('today-goal-sub');
  const goalCta = document.getElementById('today-goal-cta');
  if (goalCta) goalCta.href = `${base}vocab/cafe.html`;

  if (goalTitle && goalSub && goalIcon) {
    if (claimableCount > 0) {
      goalIcon.textContent = '🎁';
      goalTitle.textContent = `มีรางวัลภารกิจคาเฟ่รอรับ ${claimableCount} รายการ!`;
      goalSub.textContent = 'แวะไปกดรับเหรียญทิปฟรีที่หน้า Animal Cafe ได้เลยครับ';
      if (goalCta) goalCta.textContent = '🎁 ไปรับเหรียญเลย';
    } else if (streakInfo.activeToday) {
      goalIcon.textContent = '🔥';
      goalTitle.textContent = `เยี่ยมมาก! ต่อไฟ Streak วันนี้แล้ว (${streakInfo.effectiveCurrent} วันติด)`;
      goalSub.textContent = `ภารกิจคาเฟ่วันนี้เสร็จแล้ว ${completedCount}/3 ข้อ · ลุยด่านหรืออัปเกรดร้านต่อได้เลย!`;
      if (goalCta) goalCta.textContent = '☕ เปิดร้านคาเฟ่ต่อ';
    } else {
      goalIcon.textContent = '🎯';
      goalTitle.textContent =
        streakInfo.effectiveCurrent > 0
          ? `วันนี้ยังไม่ได้ต่อไฟ! (กำลังติด ${streakInfo.effectiveCurrent} วัน)`
          : 'เป้าหมายวันนี้: เริ่มจุดไฟ Streak วันแรก!';
      goalSub.textContent = 'ผ่าน 1 ด่าน, เปิดร้านคาเฟ่ 1 วัน หรือท่องศัพท์ 10 คำ เพื่อรับเหรียญ 🪙 และต่อไฟต่อเนื่อง';
      if (goalCta) goalCta.textContent = '☕ เปิดร้านคาเฟ่เลย';
    }
  }

  const greetingTarget = callName ? callName : `คุณ ${displayName}`;
  const welcomeEl = document.getElementById('welcome-message');
  if (welcomeEl) welcomeEl.textContent = `สวัสดี${greetingTarget}!`;

  const userPill = document.getElementById('user-pill');
  if (userPill) {
    let pillImg = userPill.querySelector('.user-pill-avatar');
    let pillName = userPill.querySelector('.user-pill-name');
    if (!pillImg || !pillName) {
      userPill.innerHTML = `
        <span class="user-pill-avatar-wrap">
          <img class="user-pill-avatar" alt="Avatar" width="22" height="22" />
        </span>
        <span class="user-pill-name"></span>
      `;
      pillImg = userPill.querySelector('.user-pill-avatar');
      pillName = userPill.querySelector('.user-pill-name');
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

function renderStats(overview) {
  const statStars = document.getElementById('stat-stars');
  const statStages = document.getElementById('stat-stages');
  const statQuestions = document.getElementById('stat-questions');
  if (statStars) statStars.textContent = overview.totalStars;
  if (statStages) statStages.textContent = overview.totalStagesCleared;
  if (statQuestions) statQuestions.textContent = overview.totalQuestionsAnswered;
  const heroStats = document.getElementById('hero-stats');
  if (heroStats) heroStats.hidden = false;
  const skeleton = document.getElementById('hero-stats-skeleton');
  if (skeleton) skeleton.hidden = true;
}

let shownOverview = null;

requireLogin(async (firebaseUser, userDoc) => {
  renderProfile(firebaseUser, userDoc);

  try {
    const [clearsSnap, subsSnap] = await Promise.all([
      getDocs(query(collection(db, 'stageClears'), where('uid', '==', firebaseUser.uid))),
      getDocs(query(collection(db, 'submissions'), where('uid', '==', firebaseUser.uid))),
    ]);
    const stageClears = clearsSnap.docs.map((d) => d.data());
    const submissions = subsSnap.docs.map((d) => d.data());
    // เก็บเฉพาะตัวเลขที่คำนวณแล้ว submissions ดิบโตเรื่อยๆ ไม่เก็บลงเครื่อง
    const overview = calculateStudentOverview({ submissions, stageClears });

    if (!isSameData(overview, shownOverview)) renderStats(overview);
    shownOverview = overview;
    writeCache(firebaseUser.uid, 'overview', overview);
    writeCache(firebaseUser.uid, 'clears', stageClears);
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
  },
});

document.getElementById('sign-out-btn').addEventListener('click', () => {
  // ล้างก่อน signOut — เครื่องใช้ร่วม (แท็บเล็ตโรงเรียน) ต้องไม่เหลือข้อมูลคนเก่า
  clearAll();
  signOut(auth);
});
