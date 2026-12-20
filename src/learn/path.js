import { requireLogin, isAdmin } from '../lib/auth-guard.js';
import { db } from '../lib/firebase.js';
import { fetchStages, fetchMyClears } from '../lib/stage-io.js';
import { buildStagePath, totalStars, clearsByStageId } from '../lib/stage-progress.js';
import { readTier } from '../lib/queries.js';
import { isLevelAllowed, clearedLevelsFromClears } from '../lib/user-profile.js';
import { readCache, writeCache, isSameData } from '../lib/local-cache.js';
import { showPageError } from '../lib/page-error.js';
import { mascotSrc } from '../lib/mascot.js';
import { LEVELS } from '../lib/schema/taxonomy.js';
import { attachUiSounds } from '../lib/ui-sound.js';
import { getGrammarNote } from '../lib/grammar-notes.js';

const base = import.meta.env.BASE_URL;
const params = new URLSearchParams(window.location.search);
const skill = params.get('skill');
const level = params.get('level');
const SKILL_LABELS = { grammar: 'ไวยากรณ์', vocab: 'คำศัพท์', dialogue: 'บทสนทนา' };
const isValidQuery = Object.hasOwn(SKILL_LABELS, skill ?? '') && LEVELS.includes(level ?? '');

const NODE = 64;
const STEP = 120;
const LEFT = 76;
const RIGHT = 216;
const CANVAS_WIDTH = 292;
const TOP_PAD = 96;
const BOTTOM_PAD = 90;

document.getElementById('back-link').href = `${base}learn/index.html`;
document.getElementById('empty-back').href = `${base}learn/index.html`;
const bottomBack = document.getElementById('bottom-back-link');
if (bottomBack) bottomBack.href = `${base}learn/index.html`;
const handbookPill = document.getElementById('handbook-pill-link');
if (handbookPill && skill === 'grammar') {
  handbookPill.href = `${base}handbook.html?level=${level || 'A1'}`;
  handbookPill.textContent = `📖 สรุปไวยากรณ์ ${level || ''}`.trim();
  handbookPill.hidden = false;
}
const emptyMascot = document.getElementById('empty-mascot');
if (emptyMascot) {
  emptyMascot.onerror = () => {
    emptyMascot.src = mascotSrc('normal', base, 'png');
  };
  emptyMascot.src = mascotSrc('normal', base, 'webp');
}

attachUiSounds();

function buildStarSpan(stars) {
  const wrap = document.createElement('span');
  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  visual.appendChild(document.createTextNode('★'.repeat(stars)));
  const off = document.createElement('span');
  off.className = 'off';
  off.textContent = '☆'.repeat(3 - stars);
  visual.appendChild(off);

  const sr = document.createElement('span');
  sr.className = 'sr-only';
  sr.textContent = `ได้ ${stars} จาก 3 ดาว`;

  wrap.append(visual, sr);
  return wrap;
}

function centerOf(index, total) {
  const y = TOP_PAD + (total - 1 - index) * STEP;
  const x = index % 2 === 0 ? LEFT : RIGHT;
  return { x, y };
}

function curveThrough(points, upTo = points.length) {
  if (points.length === 0) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < Math.min(upTo, points.length); i += 1) {
    const from = points[i - 1];
    const to = points[i];
    const mid = (from.y + to.y) / 2;
    d += ` C ${from.x} ${mid}, ${to.x} ${mid}, ${to.x} ${to.y}`;
  }
  return d;
}

function nodeState(stage) {
  if (!stage.unlocked) return 'locked';
  if (stage.cleared) return 'cleared';
  if (stage.stars > 0) return 'attempted';
  if (stage.attempted) return 'tried';
  return 'open';
}

function nodeLabel(stage, state) {
  if (state === 'locked') return '🔒';
  return String(stage.order);
}

function nodeAriaLabel(stage, state) {
  const prefix = `ด่าน ${stage.order} ${stage.title}`;
  if (state === 'locked') return `${prefix} — ยังล็อกอยู่`;
  if (state === 'cleared') return `${prefix} — ผ่านแล้ว ได้ ${stage.stars} จาก 3 ดาว`;
  if (state === 'attempted') return `${prefix} — เล่นได้ เคยได้ ${stage.stars} จาก 3 ดาว ยังไม่ผ่าน`;
  if (state === 'tried') return `${prefix} — เล่นได้ เล่นด่านนี้แล้วแต่ยังไม่ได้ดาวเลย ลองอีกครั้งได้เลย`;
  return `${prefix} — เล่นได้ ยังไม่เคยเล่น`;
}

function buildLandmark(className, iconText, labelText) {
  const wrapper = document.createElement('div');
  wrapper.className = `path-landmark ${className}`;
  const pill = document.createElement('div');
  pill.className = 'landmark-pill';
  const icon = document.createElement('span');
  icon.className = 'landmark-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = iconText;
  const text = document.createElement('span');
  text.className = 'landmark-text';
  text.textContent = labelText;
  pill.append(icon, text);
  wrapper.appendChild(pill);
  return wrapper;
}

function renderPath(path) {
  const canvas = document.getElementById('path-canvas');
  canvas.replaceChildren();
  canvas.hidden = false;

  const total = path.length;
  const points = path.map((_, index) => centerOf(index, total));
  const height = TOP_PAD + Math.max(0, total - 1) * STEP + BOTTOM_PAD;

  canvas.appendChild(buildLandmark('path-landmark--summit', '🏰', 'ยอดปราสาทไวยากรณ์'));
  canvas.appendChild(buildLandmark('path-landmark--start', '🏕️', 'จุดเริ่มต้นผจญภัย'));

  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('viewBox', `0 0 ${CANVAS_WIDTH} ${height}`);
  svg.setAttribute('width', '100%');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.display = 'block';

  const clearedCount = path.filter((stage) => stage.cleared).length;
  for (const [d, className] of [
    [curveThrough(points), 'path-track'],
    [curveThrough(points, clearedCount + 1), 'path-track-done'],
  ]) {
    if (!d) continue;
    const line = document.createElementNS(svgNs, 'path');
    line.setAttribute('d', d);
    line.setAttribute('class', className);
    svg.appendChild(line);
  }
  canvas.appendChild(svg);

  const activeStage = path.find((s) => s.unlocked && !s.cleared) || path[path.length - 1];

  path.forEach((stage, index) => {
    const point = points[index];
    const state = nodeState(stage);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `path-node path-node-${state}`;

    const isFinalBoss =
      stage.order === path.length && (stage.title?.includes('บอส') || stage.title?.includes('Master'));
    if (isFinalBoss) {
      button.classList.add('path-node--boss', 'path-node--final-boss');
    } else if (stage.order === 9 || stage.order === 10 || (stage.title && stage.title.includes('บอส'))) {
      button.classList.add('path-node--boss');
    }

    if (stage.id === activeStage?.id) {
      button.classList.add('path-node--active');

      const callout = document.createElement('div');
      callout.className = 'path-callout';
      callout.textContent = 'ลุยเลย! ✨';
      callout.style.left = `${(point.x / CANVAS_WIDTH) * 100}%`;
      callout.style.top = `calc(${(point.y / height) * 100}% - ${NODE / 2 + 28}px)`;
      canvas.appendChild(callout);
    }

    button.textContent = nodeLabel(stage, state);
    button.setAttribute('aria-label', nodeAriaLabel(stage, state));
    button.style.left = `calc(${(point.x / CANVAS_WIDTH) * 100}% - ${NODE / 2}px)`;
    button.style.top = `calc(${(point.y / height) * 100}% - ${NODE / 2}px)`;
    button.addEventListener('click', () => openSheet(stage, state, button));
    canvas.appendChild(button);

    if (stage.stars > 0 || state === 'tried') {
      const badge = document.createElement('span');
      badge.className = 'stars path-star-badge';
      badge.appendChild(buildStarSpan(stage.stars));
      badge.style.left = `${(point.x / CANVAS_WIDTH) * 100}%`;
      badge.style.top = `calc(${(point.y / height) * 100}% + ${NODE / 2 - 2}px)`;
      canvas.appendChild(badge);
    }
  });

  const snapBtn = document.getElementById('snap-active-btn');
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  const scrollToActive = (smooth = true) => {
    const activeEl = canvas.querySelector('.path-node--active') || canvas.querySelector('.path-node');
    if (activeEl) {
      activeEl.scrollIntoView({
        behavior: smooth && !reducedMotion ? 'smooth' : 'auto',
        block: 'center',
      });
    }
  };

  if (snapBtn) {
    snapBtn.hidden = false;
    snapBtn.onclick = () => scrollToActive(true);
  }

  requestAnimationFrame(() => {
    scrollToActive(false);
    setTimeout(() => scrollToActive(false), 80);
    setTimeout(() => scrollToActive(false), 250);
  });

  const bottomExit = document.getElementById('path-bottom-exit');
  if (bottomExit) bottomExit.hidden = false;
}

const sheetBackdrop = document.getElementById('sheet-backdrop');
const sheetStartBtn = document.getElementById('sheet-start');
const sheetCloseBtn = document.getElementById('sheet-close');
const sheetCloseXBtn = document.getElementById('sheet-close-x');
const pathMainEl = document.getElementById('path-main');
const snapActiveBtn = document.getElementById('snap-active-btn');

let lastSheetInvoker = null;

function setBackgroundInert(isInert) {
  if (pathMainEl) pathMainEl.inert = isInert;
  if (snapActiveBtn) snapActiveBtn.inert = isInert;
  const mobileNav = document.getElementById('mobile-bottom-nav');
  if (mobileNav) mobileNav.inert = isInert;
}

function closeSheet() {
  if (!sheetBackdrop || sheetBackdrop.hidden) return;
  sheetBackdrop.hidden = true;
  setBackgroundInert(false);
  if (lastSheetInvoker && typeof lastSheetInvoker.focus === 'function' && lastSheetInvoker.isConnected) {
    lastSheetInvoker.focus();
  }
  lastSheetInvoker = null;
}

function renderConceptCard(conceptEl, note) {
  conceptEl.replaceChildren();
  if (!note) {
    conceptEl.hidden = true;
    return;
  }

  conceptEl.hidden = false;

  const top = document.createElement('div');
  top.className = 'concept-card-top';
  const badge = document.createElement('span');
  badge.className = 'concept-card-badge';
  badge.textContent = '💡 สรุปก่อนเริ่ม';
  top.appendChild(badge);

  if (note.badge) {
    const tag = document.createElement('span');
    tag.className = 'concept-card-tag';
    tag.textContent = note.badge;
    top.appendChild(tag);
  }
  conceptEl.appendChild(top);

  const text = document.createElement('p');
  text.className = 'concept-card-text';
  text.textContent = note.concept || '';
  conceptEl.appendChild(text);

  if (note.formula) {
    const formulaRow = document.createElement('div');
    formulaRow.className = 'concept-card-formula';
    const fLabel = document.createElement('span');
    fLabel.className = 'concept-formula-label';
    fLabel.textContent = 'โครงสร้าง:';
    const fCode = document.createElement('code');
    fCode.className = 'concept-formula-code';
    fCode.textContent = note.formula;
    formulaRow.append(fLabel, fCode);
    conceptEl.appendChild(formulaRow);
  }

  if (note.tips) {
    const tipBox = document.createElement('div');
    tipBox.className = 'concept-card-tip';
    const tipStrong = document.createElement('strong');
    tipStrong.textContent = 'ทริก: ';
    tipBox.append(document.createTextNode('💡 '), tipStrong, document.createTextNode(note.tips));
    conceptEl.appendChild(tipBox);
  }

  if (Array.isArray(note.examples) && note.examples.length > 0) {
    const exBox = document.createElement('div');
    exBox.className = 'concept-card-examples';
    const exStrong = document.createElement('strong');
    exStrong.textContent = 'ตัวอย่าง:';
    const ul = document.createElement('ul');
    ul.className = 'concept-examples-list';
    for (const ex of note.examples.slice(0, 2)) {
      const li = document.createElement('li');
      li.textContent = ex;
      ul.appendChild(li);
    }
    exBox.append(exStrong, ul);
    conceptEl.appendChild(exBox);
  }
}

function openSheet(stage, state, invokerEl = null) {
  lastSheetInvoker = invokerEl || document.activeElement;

  const badgeEl = document.getElementById('sheet-badge');
  if (badgeEl) {
    badgeEl.textContent = state === 'locked' ? `🔒 ด่าน ${stage.order} · ยังล็อกอยู่` : `🎯 ด่าน ${stage.order} · พร้อมลุย`;
    badgeEl.classList.toggle('is-locked', state === 'locked');
  }
  document.getElementById('sheet-title').textContent = stage.title;
  document.getElementById('sheet-meta').textContent =
    `${stage.itemCount} ข้อ · ผ่านที่ ${Math.round(stage.passThreshold * 100)}%`;

  const conceptEl = document.getElementById('sheet-concept');
  if (conceptEl) {
    renderConceptCard(conceptEl, getGrammarNote(stage.tags));
  }

  const bestEl = document.getElementById('sheet-best');
  bestEl.replaceChildren();
  if (state === 'locked') {
    bestEl.textContent = stage.lockedReason;
  } else if (state === 'cleared') {
    if (stage.stars > 0) {
      bestEl.appendChild(document.createTextNode('ผ่านด่านนี้แล้ว ดาวที่ได้ '));
      const starsSpan = document.createElement('span');
      starsSpan.className = 'stars';
      starsSpan.appendChild(buildStarSpan(stage.stars));
      bestEl.appendChild(starsSpan);
    } else {
      bestEl.textContent = 'ผ่านด่านนี้แล้ว';
    }
  } else if (state === 'attempted') {
    bestEl.appendChild(document.createTextNode('ดาวที่เคยได้ '));
    const starsSpan = document.createElement('span');
    starsSpan.className = 'stars';
    starsSpan.appendChild(buildStarSpan(stage.stars));
    bestEl.append(starsSpan, document.createTextNode(' — ยังไม่ผ่าน ลองอีกครั้งได้เลย'));
  } else if (state === 'tried') {
    bestEl.textContent = 'เล่นด่านนี้แล้วแต่ยังไม่ได้ดาวเลย ลองอีกครั้งได้เลย';
  } else {
    bestEl.textContent = 'ยังไม่เคยเล่นด่านนี้ — ตอบถูกหมดได้ 3 ดาว';
  }

  if (sheetStartBtn) {
    sheetStartBtn.hidden = state === 'locked';
    sheetStartBtn.onclick = () => {
      window.location.href = `${base}learn/play.html?stage=${stage.id}`;
    };
  }

  if (sheetBackdrop) {
    sheetBackdrop.hidden = false;
    setBackgroundInert(true);
    requestAnimationFrame(() => {
      if (sheetStartBtn && !sheetStartBtn.hidden) {
        sheetStartBtn.focus();
      } else {
        sheetCloseBtn?.focus();
      }
    });
  }
}

sheetCloseBtn?.addEventListener('click', closeSheet);
sheetCloseXBtn?.addEventListener('click', closeSheet);

if (sheetBackdrop) {
  let pressedBackdrop = false;
  sheetBackdrop.addEventListener('pointerdown', (e) => {
    pressedBackdrop = e.target === sheetBackdrop;
  });
  sheetBackdrop.addEventListener('pointerup', (e) => {
    if (pressedBackdrop && e.target === sheetBackdrop) {
      closeSheet();
    }
    pressedBackdrop = false;
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetBackdrop && !sheetBackdrop.hidden) {
    e.preventDefault();
    closeSheet();
  }
});

function showEmpty(message) {
  document.getElementById('loading-note').hidden = true;
  document.getElementById('path-canvas').hidden = true;
  const snapBtn = document.getElementById('snap-active-btn');
  if (snapBtn) snapBtn.hidden = true;
  const bottomExit = document.getElementById('path-bottom-exit');
  if (bottomExit) bottomExit.hidden = true;
  document.getElementById('path-summary').textContent = '';
  document.getElementById('total-stars').textContent = '';
  document.getElementById('empty-message').textContent = message;
  document.getElementById('empty-state').hidden = false;
}

if (!isValidQuery) {
  document.getElementById('path-title').textContent = 'เส้นทางด่าน';
  requireLogin(() => {
    showEmpty('ลิงก์นี้ใช้ไม่ได้ ลองเลือกบทเรียนใหม่อีกครั้งนะครับ');
  });
} else {
  const ISLAND_NAMES = {
    A1: 'พื้นฐานภาษาอังกฤษเริ่มต้น (Starter Meadow)',
    A2: 'สื่อสารในชีวิตประจำวัน (Explorer Coast)',
    B1: 'ไวยากรณ์ระดับกลาง & ม.ปลาย (Mystic Citadel)',
    B2: 'ไวยากรณ์ขั้นสูง & เตรียมสอบมหาวิทยาลัย (Sky Palace)',
  };
  const ISLAND_IMAGES = {
    A1: 'islands/island-a1.webp',
    A2: 'islands/island-a2.webp',
    B1: 'islands/island-b1.webp',
    B2: 'islands/island-b2.webp',
  };

  const islandTitle = ISLAND_NAMES[level]
    ? `${SKILL_LABELS[skill]} · ${ISLAND_NAMES[level]}`
    : `${SKILL_LABELS[skill]} · ระดับ ${level}`;
  document.getElementById('path-title').textContent = islandTitle;

  const bannerWrap = document.getElementById('path-banner-wrap');
  const bannerImg = document.getElementById('path-banner-img');
  if (bannerWrap && bannerImg && ISLAND_IMAGES[level]) {
    bannerImg.src = `${base}${ISLAND_IMAGES[level]}`;
    bannerWrap.hidden = false;
  }

  const stagesName = (userDoc) =>
    `stages:${skill}:${level}:${isAdmin(userDoc) ? 'admin' : readTier(userDoc)}`;
  let shownModel = null;

  function showPath({ stages, clears }, userDoc) {
    const clearedLevels = clearedLevelsFromClears(clears);
    if (!isLevelAllowed(userDoc, level, clearedLevels)) {
      showEmpty(
        `ระดับ ${level} ยังไม่เปิดสำหรับบัญชีของคุณ ติดต่อผู้สอนเพื่อขอเปิดด่านระดับนี้ได้เลยครับ`,
      );
      return false;
    }
    if (stages.length === 0) {
      const msg = isAdmin(userDoc)
        ? `ยังไม่มีด่านที่อนุมัติสำหรับระดับ ${level} (คุณล็อกอินเป็นแอดมิน สามารถไปตรวจสอบและอนุมัติด่านฉบับร่างได้ที่หน้าจัดการด่านครับ)`
        : `ยังไม่มีด่านสำหรับระดับ ${level} ในหมวดนี้ ลองเลือกบทเรียนอื่นดูก่อนนะครับ`;
      showEmpty(msg);
      if (isAdmin(userDoc)) {
        const emptyBack = document.getElementById('empty-back');
        if (emptyBack) {
          emptyBack.textContent = 'ไปหน้าจัดการด่าน (Admin Stages) →';
          emptyBack.href = `${base}admin/stages.html`;
        }
      }
      return false;
    }
    document.getElementById('empty-state').hidden = true;
    const path = buildStagePath(stages, clearsByStageId(clears));
    const cleared = path.filter((stage) => stage.cleared).length;
    document.getElementById('loading-note').hidden = true;
    document.getElementById('path-summary').textContent =
      `ระดับ ${level} · ผ่านแล้ว ${cleared} จาก ${path.length} ด่าน`;
    document.getElementById('total-stars').textContent = `★ ${totalStars(path)} ดาว`;
    renderPath(path);
    return true;
  }

  requireLogin(
    async (firebaseUser, userDoc) => {
      try {
        const fetched = await fetchMyClears(db, firebaseUser.uid).catch(() => null);
        const clears = fetched ?? readCache(firebaseUser.uid, 'clears') ?? [];
        const allowed = isLevelAllowed(userDoc, level, clearedLevelsFromClears(clears));
        const stages = allowed
          ? await fetchStages(db, {
              skill,
              level,
              tier: readTier(userDoc),
              allowedLevels: userDoc?.allowedLevels,
            })
          : [];
        const model = { stages, clears };
        if (!isSameData(model, shownModel)) {
          shownModel = model;
          if (showPath(model, userDoc) && stages.length > 0) {
            writeCache(firebaseUser.uid, stagesName(userDoc), stages);
          }
        } else if (stages.length > 0) {
          writeCache(firebaseUser.uid, stagesName(userDoc), stages);
        }
        if (fetched) writeCache(firebaseUser.uid, 'clears', fetched);
      } catch (error) {
        console.error(error);
        if (shownModel) return;
        document.getElementById('loading-note').hidden = true;
        showPageError('โหลดเส้นทางด่านไม่สำเร็จ กรุณาลองใหม่');
      }
    },
    {
      onCached(user, userDoc) {
        const stages = readCache(user.uid, stagesName(userDoc));
        if (!stages || stages.length === 0) return;
        const model = { stages, clears: readCache(user.uid, 'clears') ?? [] };
        if (showPath(model, userDoc)) shownModel = model;
      },
    },
  );
}
