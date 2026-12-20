import { requireLogin, isAdmin } from '../lib/auth-guard.js';
import { db } from '../lib/firebase.js';
import { fetchStages, fetchMyClears } from '../lib/stage-io.js';
import { readTier } from '../lib/queries.js';
import { isLevelAllowed } from '../lib/user-profile.js';
import { mascotSrc } from '../lib/mascot.js';
import { showPageError } from '../lib/page-error.js';
import { attachUiSounds } from '../lib/ui-sound.js';
import { readCache, writeCache, isSameData } from '../lib/local-cache.js';

const base = import.meta.env.BASE_URL;

export const ISLAND_METADATA = {
  A1: {
    level: 'A1',
    name: 'พื้นฐานภาษาอังกฤษเริ่มต้น',
    englishName: 'Starter Meadow',
    badge: 'A1 · Beginner',
    target: 'นักเรียน ป.5 – ม.1 หรือผู้เริ่มต้นปูพื้นฐานใหม่',
    themeColor: '#10b981',
    borderColor: '#a7f3d0',
    btnColor: '#10b981',
    btnShadow: '#059669',
    image: 'islands/island-a1.jpg',
    imageWebp: 'islands/island-a1.webp',
    topics: "Present Simple, Articles, Pronouns, Nouns, can/can't",
    description: 'ปูพื้นฐานไวยากรณ์ คำนาม คำสรรพนาม และประโยคถาม-ตอบพื้นฐาน เข้าใจโครงสร้างภาษาอังกฤษอย่างมั่นใจ',
  },
  A2: {
    level: 'A2',
    name: 'สื่อสารในชีวิตประจำวัน',
    englishName: 'Explorer Coast',
    badge: 'A2 · Elementary',
    target: 'นักเรียน ม.1 – ม.3 หรือผู้ที่ต้องการสื่อสารคล่องขึ้น',
    themeColor: '#0284c7',
    borderColor: '#bae6fd',
    btnColor: '#0284c7',
    btnShadow: '#0369a1',
    image: 'islands/island-a2.jpg',
    imageWebp: 'islands/island-a2.webp',
    topics: 'Past Simple, Future Forms, Quantifiers, Comparatives',
    description: 'ฝึกเล่าเรื่องราวในอดีต วางแผนอนาคต และเปรียบเทียบสิ่งต่างๆ เพื่อการสื่อสารในชีวิตประจำวัน',
  },
  B1: {
    level: 'B1',
    name: 'ไวยากรณ์ระดับกลาง & ม.ปลาย',
    englishName: 'Mystic Citadel',
    badge: 'B1 · Intermediate',
    target: 'นักเรียน ม.4 – ม.5 หรือเตรียมสอบวัดระดับสากล',
    themeColor: '#7c3aed',
    borderColor: '#ddd6fe',
    btnColor: '#7c3aed',
    btnShadow: '#6d28d9',
    image: 'islands/island-b1.jpg',
    imageWebp: 'islands/island-b1.webp',
    topics: 'Present Perfect, Passive Voice, Conditionals, Relative Clauses',
    description: 'พัฒนาการเชื่อมโยงประโยคซับซ้อน โครงสร้าง Passive Voice และประโยคเงื่อนไขเพื่อการสื่อสารเชิงวิชาการ',
  },
  B2: {
    level: 'B2',
    name: 'ไวยากรณ์ขั้นสูง & เตรียมสอบมหาวิทยาลัย',
    englishName: 'Sky Palace',
    badge: 'B2 · Upper-Inter',
    target: 'นักเรียน ม.5 – ม.6 เตรียมสอบ TCAS, TGAT 1, A-Level',
    themeColor: '#d97706',
    borderColor: '#fde68a',
    btnColor: '#d97706',
    btnShadow: '#b45309',
    image: 'islands/island-b2.jpg',
    imageWebp: 'islands/island-b2.webp',
    topics: 'Participle Clauses, Inversion, Unreal Past, Cleft Sentences',
    description: 'โครงสร้างไวยากรณ์ชั้นสูง สำนวนภาษาทางการ และเทคนิคการวิเคราะห์ประโยคเพื่อการสอบแข่งขันระดับสูง',
  },
};

document.getElementById('back-link').href = `${base}dashboard.html`;
const mascotEl = document.getElementById('mascot');
if (mascotEl) {
  mascotEl.onerror = () => {
    mascotEl.src = mascotSrc('normal', base, 'png');
  };
  mascotEl.src = mascotSrc('normal', base, 'webp');
}
attachUiSounds();

const lockDialog = document.getElementById('lock-dialog');
const lockTitle = document.getElementById('lock-dialog-title');
const lockBody = document.getElementById('lock-dialog-body');
const lockClose = document.getElementById('lock-dialog-close');
const lockCloseX = document.getElementById('lock-dialog-close-x');

if (lockClose) lockClose.addEventListener('click', () => lockDialog?.close());
if (lockCloseX) lockCloseX.addEventListener('click', () => lockDialog?.close());

function attachLightDismissFallback(dialog, cardSelector) {
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
  let pressedOutside = false;
  const isOutsideCard = (e) => {
    const card = dialog.querySelector(cardSelector) || dialog;
    const rect = card.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };
  dialog.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutsideCard(e);
  });
  dialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutsideCard(e)) dialog.close();
  });
}

attachLightDismissFallback(lockDialog, '.lock-dialog-card');

function el(tag, className, textContent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (textContent !== undefined) node.textContent = textContent;
  return node;
}

function appendStrongParagraph(parent, parts) {
  const p = document.createElement('p');
  for (const part of parts) {
    if (typeof part === 'string') {
      p.appendChild(document.createTextNode(part));
    } else if (part && part.strong) {
      const strong = document.createElement('strong');
      strong.textContent = part.strong;
      p.appendChild(strong);
    } else if (part && part.br) {
      p.appendChild(document.createElement('br'));
    }
  }
  parent.appendChild(p);
  return p;
}

function openLockDialog(
  level,
  { userDoc, clearedLevels = [], prevLevel = '', prevCleared = 0, prevTotal = 20 } = {},
) {
  if (!lockDialog || !lockTitle || !lockBody) return;

  const isFull = userDoc?.tier === 'full';
  const isA1Cleared = clearedLevels.includes('A1');
  const isA2Cleared = clearedLevels.includes('A2');

  lockBody.replaceChildren();

  if (level === 'A2' && isA1Cleared && !isFull) {
    lockTitle.textContent = '🎉 ยินดีด้วยที่พิชิตเกาะ A1 ครบ 20 ด่าน!';

    const iconWrap = el('div', 'lock-dialog-emoji-center');
    const iconSpan = el('span', 'lock-dialog-emoji-big', '🏆📸');
    iconSpan.setAttribute('aria-hidden', 'true');
    iconWrap.appendChild(iconSpan);
    lockBody.appendChild(iconWrap);

    appendStrongParagraph(lockBody, [
      'คุณเก่งมากที่ผ่านด่านปูพื้นฐาน A1 ครบทั้ง ',
      { strong: '20 ด่าน' },
      ' แล้วครับ! 👏',
    ]);

    const box = el('div', 'lock-highlight-box lock-highlight-box--emerald');
    const heading = el(
      'p',
      'lock-highlight-title',
      '🎁 สิทธิ์พิเศษ: ปลดล็อกระดับ A2 ให้เรียนฟรีต่อทันที!',
    );
    const steps = el('p', 'lock-highlight-steps');
    steps.append(
      document.createTextNode('1. แคปภาพหน้าจอนี้ (ที่มีสถิติผ่าน A1 ครบ 20 ด่าน)'),
      document.createElement('br'),
      document.createTextNode('2. ส่งรูปให้พี่ปิ๊กทาง LINE หรือช่องทางที่ติดต่อเรียน'),
      document.createElement('br'),
      document.createTextNode('3. พี่ปิ๊กจะตรวจสอบและกดเปิดระดับ A2 ในระบบให้ฟรีทันทีครับ!'),
    );
    box.append(heading, steps);
    lockBody.appendChild(box);
  } else if ((level === 'B1' || level === 'B2') && isA2Cleared && !isFull) {
    lockTitle.textContent = '🎓 ก้าวสู่ระดับ B1 & B2 กับสมาชิกเต็มรูปแบบ';

    const iconWrap = el('div', 'lock-dialog-emoji-center');
    const iconSpan = el('span', 'lock-dialog-emoji-big', '🌟💎');
    iconSpan.setAttribute('aria-hidden', 'true');
    iconWrap.appendChild(iconSpan);
    lockBody.appendChild(iconWrap);

    appendStrongParagraph(lockBody, [
      'คุณพิชิตหลักสูตรพื้นฐาน (A1 + A2) ครบถ้วน ',
      { strong: '40 ด่าน' },
      ' แล้ว พื้นฐานภาษาอังกฤษของคุณแน่นระดับสื่อสารคล่องแล้วครับ! 👏',
    ]);

    const box = el('div', 'lock-highlight-box lock-highlight-box--violet');
    const heading = el(
      'p',
      'lock-highlight-title',
      '⭐ สมัครเรียนต่อระดับ B1 & B2 (สมาชิกเต็มรูปแบบ)',
    );
    const bullets = el('p', 'lock-highlight-steps');
    bullets.append(
      document.createTextNode('• ตะลุยโจทย์เตรียมสอบแข่งขัน ม.ปลาย, TCAS, TGAT 1, A-Level'),
      document.createElement('br'),
      document.createTextNode('• สรุปเทคนิคไวยากรณ์เชิงลึกและข้อสอบวิเคราะห์ 40 ด่านจัดเต็ม'),
      document.createElement('br'),
      document.createTextNode('• ปลดล็อกคำศัพท์ระดับสูงสำหรับเตรียมสอบเข้ามหาวิทยาลัย'),
    );
    box.append(heading, bullets);
    lockBody.appendChild(box);

    const note = el(
      'p',
      'lock-note-muted',
      '👉 สนใจสมัครเรียนติวเข้มต่อกับพี่ปิ๊ก ทัก LINE เพื่อสอบถามคอร์สเรียนหรือปลดล็อกครบทุกระดับได้เลยครับ!',
    );
    lockBody.appendChild(note);
  } else if (isFull && prevLevel) {
    lockTitle.textContent = `ระดับ ${level} แนะนำให้พิชิตระดับ ${prevLevel} ก่อนครับ`;
    appendStrongParagraph(lockBody, [
      'คุณเป็น ',
      { strong: 'สมาชิกเต็มรูปแบบ (ครบทุกระดับ)' },
      ' แล้วครับ เพื่อให้การเรียนรู้ไวยากรณ์ต่อเนื่องและเห็นผลสูงสุด แนะนำลุยด่านในระดับ ',
      { strong: prevLevel },
      ` ให้ครบก่อนนะ (ตอนนี้ผ่านแล้ว ${prevCleared}/${prevTotal} ด่าน)`,
    ]);
    const tip = el(
      'p',
      'lock-note-muted',
      '💡 หากต้องการข้ามระดับเพื่อติวสอบทันที สามารถแจ้งพี่ปิ๊กให้เปิดล่วงหน้าได้ตลอดเวลาครับ',
    );
    lockBody.appendChild(tip);
  } else {
    lockTitle.textContent = `ระดับ ${level} ยังล็อกอยู่ครับ`;
    appendStrongParagraph(lockBody, [
      'ต้องพิชิตระดับ ',
      { strong: prevLevel || 'ก่อนหน้า' },
      ` ให้ครบทุกด่านก่อนนะครับ ถึงจะสามารถปลดล็อกเข้าสู่ระดับนี้ได้ (ตอนนี้ระดับ ${prevLevel || 'ก่อนหน้า'} ผ่านแล้ว ${prevCleared}/${prevTotal} ด่าน) สู้ๆ นะครับ! ✨`,
    ]);
    const tip = el(
      'p',
      'lock-note-muted',
      '(หรือสามารถทักหาพี่ปิ๊กเพื่อสอบถามข้อมูลเพิ่มเติมได้ตลอดเวลาครับ)',
    );
    lockBody.appendChild(tip);
  }

  lockDialog.showModal();
}

function updateJourneySummary({
  totalAllStages,
  totalAllCleared,
  totalAllStars,
  totalMaxStars,
  resumeLevel,
  userDoc,
}) {
  const card = document.getElementById('journey-summary');
  const clearedEl = document.getElementById('journey-cleared-count');
  const starsEl = document.getElementById('journey-stars-count');
  const fillEl = document.getElementById('journey-progress-fill');
  const tierPill = document.getElementById('journey-tier-pill');
  const resumeBtn = document.getElementById('journey-resume-btn');
  if (!card) return;

  const isFull = userDoc?.tier === 'full' || userDoc?.role === 'admin';
  if (tierPill) {
    tierPill.textContent = isFull ? '💎 สมาชิกเต็มรูปแบบ (ครบทุกระดับ)' : '🌱 สมาชิกเริ่มต้น (เรียนฟรี)';
    tierPill.classList.toggle('journey-tier-pill--full', isFull);
  }
  if (clearedEl) clearedEl.textContent = `${totalAllCleared}/${totalAllStages}`;
  if (starsEl) starsEl.textContent = `${totalAllStars}/${totalMaxStars}`;
  if (fillEl) {
    const pct = totalAllStages > 0 ? Math.min(100, Math.round((totalAllCleared / totalAllStages) * 100)) : 0;
    fillEl.style.width = `${pct}%`;
  }
  if (resumeBtn && resumeLevel) {
    resumeBtn.href = `${base}learn/path.html?skill=grammar&level=${resumeLevel}`;
    resumeBtn.textContent = `🚀 ลุยด่านถัดไป (ระดับ ${resumeLevel})`;
    resumeBtn.hidden = false;
  } else if (resumeBtn) {
    resumeBtn.hidden = true;
  }
  card.hidden = false;
}

function buildIslandCard({
  level,
  meta,
  allowed,
  isFree,
  clearedLevels,
  totalStages,
  clearedStages,
  stars,
  maxStars,
  progressPct,
  onEnter,
  onLocked,
}) {
  const card = document.createElement('article');
  card.className = `island-card${allowed ? '' : ' island-card--locked'}`;
  card.style.setProperty('--island-border', meta.borderColor);

  // Banner
  const bannerWrap = el('div', 'island-banner-wrap');
  const picture = document.createElement('picture');
  const sourceWebp = document.createElement('source');
  sourceWebp.srcset = `${base}${meta.imageWebp}`;
  sourceWebp.type = 'image/webp';
  const img = el('img', 'island-banner-img');
  img.src = `${base}${meta.image}`;
  img.alt = meta.name;
  img.loading = 'lazy';
  picture.append(sourceWebp, img);
  bannerWrap.appendChild(picture);

  const overlayBadge = el('span', 'island-overlay-badge', `🏝️ ${meta.badge}`);
  overlayBadge.style.color = meta.themeColor;
  bannerWrap.appendChild(overlayBadge);

  if (allowed && level === 'A1' && isFree) {
    bannerWrap.appendChild(el('span', 'island-free-pill', 'ทดลองเล่นฟรี ✨'));
  } else if (!allowed && level === 'A2' && clearedLevels.includes('A1') && isFree) {
    bannerWrap.appendChild(el('span', 'island-free-pill island-free-pill--gift', '🎁 แคปส่งครูปลดฟรี!'));
  } else if (!allowed && (level === 'B1' || level === 'B2') && clearedLevels.includes('A2') && isFree) {
    bannerWrap.appendChild(el('span', 'island-free-pill island-free-pill--full', '⭐ สมาชิกเต็มรูปแบบ'));
  }

  if (!allowed) {
    const lockOverlay = el('div', 'island-lock-overlay');
    lockOverlay.appendChild(el('span', 'island-lock-icon', '🔒 ล็อกไว้'));
    bannerWrap.appendChild(lockOverlay);
  }

  // Body
  const body = el('div', 'island-body');

  const header = el('div', 'island-header');
  const title = el('h2', 'island-title', meta.name);
  const subname = el('span', 'island-subname', meta.englishName);
  header.append(title, subname);

  const targetBox = el('div', 'island-target-box');
  targetBox.append(
    el('span', 'island-target-badge', '🎯 เหมาะสำหรับ'),
    el('span', 'island-target-text', meta.target),
  );

  const desc = el('p', 'island-desc', meta.description);

  const topicsBox = el('div', 'island-topics-box');
  const topicsIcon = el('span', 'island-topics-icon', '📖');
  topicsIcon.setAttribute('aria-hidden', 'true');
  const topicsText = el('span', 'island-topics-text');
  const topicsStrong = document.createElement('strong');
  topicsStrong.textContent = 'ไวยากรณ์หลัก: ';
  topicsText.append(topicsStrong, document.createTextNode(meta.topics));
  topicsBox.append(topicsIcon, topicsText);

  // Progress & CTA
  const progressSection = el('div', 'island-progress-section');
  const statsRow = el('div', 'island-stats-row');
  statsRow.append(
    el('span', '', `⛳ ผ่านแล้ว ${clearedStages}/${totalStages} ด่าน`),
    el('span', 'island-stars-val', `⭐ ${stars}/${maxStars}`),
  );

  const track = el('div', 'island-progress-track');
  const bar = el('div', 'island-progress-bar');
  bar.style.width = `${progressPct}%`;
  bar.style.background = meta.themeColor;
  track.appendChild(bar);

  const btn = document.createElement('button');
  btn.type = 'button';
  if (allowed) {
    btn.className = 'btn-chunky island-btn';
    btn.style.background = meta.btnColor;
    btn.style.borderBottomColor = meta.btnShadow;
    btn.textContent =
      clearedStages > 0 && clearedStages < totalStages
        ? `ลุยต่อบทเรียน ${level} (${clearedStages}/${totalStages}) 🚀`
        : `เข้าสู่บทเรียน ${level} ✨`;
    btn.addEventListener('click', onEnter);
  } else if (level === 'A2' && clearedLevels.includes('A1') && isFree) {
    btn.className = 'btn-chunky island-btn island-btn--gift';
    btn.textContent = '🎁 แคปหน้าจอปลดล็อก A2 ฟรี';
    btn.addEventListener('click', onLocked);
  } else if ((level === 'B1' || level === 'B2') && clearedLevels.includes('A2') && isFree) {
    btn.className = 'btn-chunky island-btn island-btn--upgrade';
    btn.textContent = `⭐ สมัครเรียนต่อระดับ ${level}`;
    btn.addEventListener('click', onLocked);
  } else {
    btn.className = 'btn-ghost island-btn island-btn--locked';
    btn.textContent = '🔒 ติดต่อผู้สอนเพื่อปลดล็อก';
    btn.addEventListener('click', onLocked);
  }

  progressSection.append(statsRow, track, btn);
  body.append(header, targetBox, desc, topicsBox, progressSection);
  card.append(bannerWrap, body);
  return card;
}

function render(stages, tier, isUserAdmin, userDoc, myClears = []) {
  const groups = new Map();
  for (const stage of stages) {
    const key = `${stage.skill}|${stage.level}`;
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }

  const clearsByLevel = new Map();
  const starsByLevel = new Map();
  for (const clear of myClears) {
    const lvl = clear.level;
    if (!lvl) continue;
    const isCleared = (clear.clearCount ?? 0) > 0 || (clear.score ?? 0) >= 0.7;
    if (isCleared) {
      clearsByLevel.set(lvl, (clearsByLevel.get(lvl) ?? 0) + 1);
    }
    starsByLevel.set(lvl, (starsByLevel.get(lvl) ?? 0) + (clear.bestStars ?? 0));
  }

  const container = document.getElementById('choices');
  const emptyBox = document.getElementById('empty-box');
  const adminDraftHint = document.getElementById('admin-draft-hint');
  const goAdminStages = document.getElementById('go-admin-stages');

  container.replaceChildren();

  if (stages.length === 0) {
    if (emptyBox) emptyBox.hidden = false;
    if (adminDraftHint) adminDraftHint.hidden = !isUserAdmin;
    if (goAdminStages) goAdminStages.href = `${base}admin/stages.html`;
    return;
  }
  if (emptyBox) emptyBox.hidden = true;

  const LEVEL_ORDER = ['A1', 'A2', 'B1', 'B2'];
  const skill = 'grammar';

  const clearedLevels = [];
  for (const lvl of LEVEL_ORDER) {
    const key = `${skill}|${lvl}`;
    const total = groups.get(key) || 20;
    const cleared = clearsByLevel.get(lvl) ?? 0;
    if (cleared >= total && total > 0) {
      clearedLevels.push(lvl);
    }
  }

  let totalAllStages = 0;
  let totalAllCleared = 0;
  let totalAllStars = 0;
  let totalMaxStars = 0;
  let resumeLevel = '';
  let firstAllowedLevel = '';

  for (let i = 0; i < LEVEL_ORDER.length; i += 1) {
    const level = LEVEL_ORDER[i];
    const prevLevel = i > 0 ? LEVEL_ORDER[i - 1] : null;
    const meta = ISLAND_METADATA[level];
    const key = `${skill}|${level}`;
    const totalStages = groups.get(key) || 20;
    const clearedStages = Math.min(totalStages, clearsByLevel.get(level) ?? 0);
    const stars = starsByLevel.get(level) ?? 0;
    const maxStars = totalStages * 3;
    const progressPct = Math.min(100, Math.round((clearedStages / totalStages) * 100));

    totalAllStages += totalStages;
    totalAllCleared += clearedStages;
    totalAllStars += stars;
    totalMaxStars += maxStars;

    const prevKey = prevLevel ? `${skill}|${prevLevel}` : '';
    const prevTotal = prevLevel ? groups.get(prevKey) || 20 : 0;
    const prevCleared = prevLevel ? clearsByLevel.get(prevLevel) ?? 0 : 0;

    const allowed = isLevelAllowed(userDoc, level, clearedLevels);
    const isFree = userDoc?.tier !== 'full' && userDoc?.role !== 'admin';

    if (allowed) {
      if (!firstAllowedLevel) firstAllowedLevel = level;
      if (!resumeLevel && clearedStages < totalStages) resumeLevel = level;
    }

    const card = buildIslandCard({
      level,
      meta,
      allowed,
      isFree,
      clearedLevels,
      totalStages,
      clearedStages,
      stars,
      maxStars,
      progressPct,
      onEnter: () => {
        window.location.href = `${base}learn/path.html?skill=${skill}&level=${level}`;
      },
      onLocked: () => {
        openLockDialog(level, {
          userDoc,
          clearedLevels,
          clearedStages,
          totalStages,
          prevLevel,
          prevCleared,
          prevTotal,
        });
      },
    });

    container.appendChild(card);
  }

  updateJourneySummary({
    totalAllStages,
    totalAllCleared,
    totalAllStars,
    totalMaxStars,
    resumeLevel: resumeLevel || firstAllowedLevel || 'A1',
    userDoc,
  });
}

function stagesCacheName(tier, isUserAdmin) {
  return `stages:index:${isUserAdmin ? 'admin' : tier}`;
}

async function loadStages(tier, isUserAdmin, allowedLevels) {
  if (tier === 'full' || isUserAdmin) {
    return fetchStages(db, { tier, allowedLevels });
  }
  const perLevel = await Promise.all(
    ['A1', 'A2', 'B1', 'B2'].map((level) =>
      fetchStages(db, { skill: 'grammar', level, tier: 'free', allowedLevels }),
    ),
  );
  return perLevel.flat();
}

let shownModel = null;

function show(model, userDoc) {
  const isUserAdmin = isAdmin(userDoc);
  const navAdminLink = document.getElementById('nav-admin-link');
  if (navAdminLink) {
    navAdminLink.href = `${base}admin/index.html`;
    navAdminLink.hidden = !isUserAdmin;
  }
  document.getElementById('loading-note').hidden = true;
  render(model.stages, readTier(userDoc), isUserAdmin, userDoc, model.clears);
  shownModel = model;
}

requireLogin(
  async (firebaseUser, userDoc) => {
    const isUserAdmin = isAdmin(userDoc);
    const tier = readTier(userDoc);
    try {
      const [stages, clears] = await Promise.all([
        loadStages(tier, isUserAdmin, userDoc?.allowedLevels),
        fetchMyClears(db, firebaseUser.uid).catch(() => null),
      ]);
      const safeClears = clears ?? readCache(firebaseUser.uid, 'clears') ?? [];
      const model = { stages, clears: safeClears, userDoc };
      if (!isSameData(model, shownModel)) show(model, userDoc);
      writeCache(firebaseUser.uid, stagesCacheName(tier, isUserAdmin), stages);
      if (clears) writeCache(firebaseUser.uid, 'clears', clears);
    } catch (error) {
      console.error(error);
      if (shownModel) return;
      document.getElementById('loading-note').hidden = true;
      showPageError('โหลดบทเรียนไม่สำเร็จ กรุณาลองใหม่');
    }
  },
  {
    onCached(user, userDoc) {
      const stages = readCache(user.uid, stagesCacheName(readTier(userDoc), isAdmin(userDoc)));
      if (!stages) return;
      const clears = readCache(user.uid, 'clears') ?? [];
      show({ stages, clears, userDoc }, userDoc);
    },
  },
);
