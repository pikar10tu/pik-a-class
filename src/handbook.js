import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './lib/firebase.js';
import { readSession } from './lib/local-cache.js';
import { mascotSrc } from './lib/mascot.js';
import { attachUiSounds } from './lib/ui-sound.js';
import { GRAMMAR_NOTES_A1 } from './lib/grammar-notes/notes-a1.js';
import { GRAMMAR_NOTES_A2 } from './lib/grammar-notes/notes-a2.js';
import { GRAMMAR_NOTES_B1 } from './lib/grammar-notes/notes-b1.js';
import { GRAMMAR_NOTES_B2 } from './lib/grammar-notes/notes-b2.js';

const base = import.meta.env.BASE_URL;

const LEVEL_DATA = {
  A1: {
    title: 'ระดับ A1 — Beginner (ประถมปลาย ป.4–ป.6 & ติวสอบเข้า ม.1)',
    desc: 'ไวยากรณ์แกนกลาง 10 หัวข้อรากฐานสำคัญ เน้นเรื่องรูปกาลพื้นฐาน (Present Simple / Continuous), การใช้ Articles (a/an/the), การตั้งคำถาม Wh- และกริยาช่วย can',
    notes: GRAMMAR_NOTES_A1,
    stagesUrl: 'learn/path.html?level=A1&skill=grammar',
  },
  A2: {
    title: 'ระดับ A2 — Elementary (มัธยมต้น ม.1–ม.3 & ติวสอบเข้า ม.4 ทั่วไป)',
    desc: 'ไวยากรณ์ 10 หัวข้อเพื่อการสื่อสารเชื่อมโยง เน้น 4 Tenses สำคัญ (Past Simple, Past Continuous, Present Perfect, Future), Modals, การเปรียบเทียบ และเงื่อนไข Zero/First Conditionals',
    notes: GRAMMAR_NOTES_A2,
    stagesUrl: 'learn/path.html?level=A2&skill=grammar',
  },
  B1: {
    title: 'ระดับ B1 — Intermediate (ม.3 สอบเข้าเตรียมอุดม/กำเนิดวิทย์ & ม.ปลาย ม.4–ม.5)',
    desc: 'ไวยากรณ์ 10 หัวข้อระดับกลาง จุดตัดคะแนนสอบแข่งขัน: Present Perfect Continuous, Past Perfect, Passive Voice, Second & Third Conditionals, Reported Speech และคำเชื่อมข้อความ',
    notes: GRAMMAR_NOTES_B1,
    stagesUrl: 'learn/path.html?level=B1&skill=grammar',
  },
  B2: {
    title: 'ระดับ B2 — Upper-Intermediate (ม.5–ม.6 เตรียมสอบ TCAS, TGAT 1, A-Level & มหาวิทยาลัย)',
    desc: 'ไวยากรณ์ 10 หัวข้อระดับสูงเพื่อพิชิตข้อสอบเข้ามหาวิทยาลัยและระดับสากล: Participle Clauses, Inversion, Unreal Past/Subjunctive, Cleft Sentences, Passive ขั้นสูง และ Academic Hedging',
    notes: GRAMMAR_NOTES_B2,
    stagesUrl: 'learn/path.html?level=B2&skill=grammar',
  },
};

const TOTAL_CORE_TOPICS = Object.values(LEVEL_DATA).reduce(
  (sum, lvl) => sum + Object.keys(lvl.notes).filter((k) => !k.startsWith('review:')).length,
  0,
);

// Elements
const mascotEl = document.getElementById('handbook-mascot');
let mascotTimer = null;

function setMascotMood(mood = 'normal') {
  if (!mascotEl) return;
  mascotEl.onerror = () => {
    mascotEl.onerror = null;
    mascotEl.src = mascotSrc(mood, base, 'png');
  };
  mascotEl.src = mascotSrc(mood, base, 'webp');
}

function pulseMascotMood(mood) {
  setMascotMood(mood);
  clearTimeout(mascotTimer);
  mascotTimer = setTimeout(() => {
    setMascotMood('normal');
  }, 1800);
}

setMascotMood('normal');

const backLink = document.getElementById('back-link');
if (backLink) backLink.href = `${base}dashboard.html`;

attachUiSounds();
try {
  localStorage.setItem('pik_handbook_visited', 'true');
} catch {}

const searchInput = document.getElementById('handbook-search');
const topicsContainer = document.getElementById('topics-container');
const quickJumpBar = document.getElementById('quick-jump-bar');
const handbookCount = document.getElementById('handbook-count');
const btnToggleAll = document.getElementById('btn-toggle-all');
const toggleAllText = document.getElementById('toggle-all-text');
const toggleAllIcon = document.getElementById('toggle-all-icon');
const btnBackToTop = document.getElementById('btn-back-to-top');
const emptyState = document.getElementById('handbook-empty');
const emptyMsg = document.getElementById('handbook-empty-msg');
const metaTitle = document.getElementById('level-meta-title');
const metaDesc = document.getElementById('level-meta-desc');
const playBtn = document.getElementById('btn-play-level');
const tabButtons = document.querySelectorAll('.level-tab-btn');
const masteryOverallText = document.getElementById('mastery-overall-text');
const masteryLevelText = document.getElementById('mastery-level-text');
const masteryProgressbar = document.getElementById('mastery-progressbar');
const masteryProgressFill = document.getElementById('mastery-progress-fill');
const liveRegion = document.getElementById('handbook-live');

let allExpanded = false;
let currentUid = readSession()?.uid || 'guest';
let studiedSet = loadStudiedSet(currentUid);

// Initial level from URL query or fallback to A1
const urlParams = new URLSearchParams(window.location.search);
let currentLevel = urlParams.get('level')?.toUpperCase() || 'A1';
if (!LEVEL_DATA[currentLevel]) currentLevel = 'A1';

function announce(text) {
  if (!liveRegion) return;
  liveRegion.textContent = '';
  requestAnimationFrame(() => {
    liveRegion.textContent = text;
  });
}

function studiedStorageKey(uid) {
  const safeUid = typeof uid === 'string' && uid.trim() ? uid.trim() : 'guest';
  return `pik_handbook_studied_${safeUid}`;
}

function loadStudiedSet(uid) {
  try {
    const raw = localStorage.getItem(studiedStorageKey(uid));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((item) => typeof item === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveStudiedSet(uid, set) {
  try {
    localStorage.setItem(studiedStorageKey(uid), JSON.stringify([...set]));
  } catch {}
}

function getCoreKeysForLevel(level) {
  const notes = LEVEL_DATA[level]?.notes || {};
  return Object.keys(notes).filter((k) => !k.startsWith('review:'));
}

function updateMasteryUI() {
  const allCoreKeys = Object.keys(LEVEL_DATA).flatMap((lvl) => getCoreKeysForLevel(lvl));
  const totalStudied = allCoreKeys.filter((k) => studiedSet.has(k)).length;
  const currentKeys = getCoreKeysForLevel(currentLevel);
  const currentStudied = currentKeys.filter((k) => studiedSet.has(k)).length;

  if (masteryOverallText) {
    masteryOverallText.textContent = `${totalStudied} / ${TOTAL_CORE_TOPICS} บทเรียน`;
  }
  if (masteryLevelText) {
    masteryLevelText.textContent = `ระดับ ${currentLevel}: ${currentStudied} / ${currentKeys.length}`;
  }
  if (masteryProgressbar) {
    masteryProgressbar.setAttribute('aria-valuemax', String(TOTAL_CORE_TOPICS));
    masteryProgressbar.setAttribute('aria-valuenow', String(totalStudied));
  }
  if (masteryProgressFill) {
    const pct = TOTAL_CORE_TOPICS > 0 ? Math.min(100, Math.round((totalStudied / TOTAL_CORE_TOPICS) * 100)) : 0;
    masteryProgressFill.style.width = `${pct}%`;
  }

  for (const lvl of Object.keys(LEVEL_DATA)) {
    const pill = document.querySelector(`[data-level-pill="${lvl}"]`);
    if (!pill) continue;
    const keys = getCoreKeysForLevel(lvl);
    const done = keys.filter((k) => studiedSet.has(k)).length;
    pill.textContent = done === keys.length ? `${done}/${keys.length} ✓` : `${done}/${keys.length}`;
  }
}

function speakExample(text) {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
}

async function copyFormulaText(formula, btn) {
  if (!formula) return;
  let copied = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(formula);
      copied = true;
    }
  } catch {}

  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = formula;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      ta.remove();
    } catch {}
  }

  if (copied && btn) {
    btn.classList.add('is-copied');
    btn.textContent = '✓ คัดลอกแล้ว!';
    announce('คัดลอกสูตรไวยากรณ์เรียบร้อยแล้ว');
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => {
      btn.classList.remove('is-copied');
      btn.textContent = '📋 คัดลอกสูตร';
    }, 1800);
  }
}

function noteMatchesQuery(note, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  const searchPool = [
    note.title,
    note.badge,
    note.concept,
    note.formula,
    note.negQuestion,
    note.tips,
    ...(Array.isArray(note.examples) ? note.examples : []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return searchPool.includes(q);
}

function getShortTopicLabel(note, index) {
  const rawTitle = note.title || '';
  const englishPart = rawTitle.split('(')[0].trim();
  const shortTitle = englishPart.length > 18 ? `${englishPart.slice(0, 16)}…` : englishPart;
  return `${index}. ${shortTitle}`;
}

function splitExampleParts(exampleText) {
  const str = String(exampleText || '');
  const match = str.match(/^(.*?)(\s*\([^()]+\)\s*)$/);
  if (!match) {
    return { en: str, cue: '' };
  }
  return {
    en: match[1].trim(),
    cue: match[2].trim(),
  };
}

function setCardExpanded(cardEl, expanded) {
  if (!cardEl) return;
  cardEl.classList.toggle('is-open', expanded);
  const trigger = cardEl.querySelector('.topic-card-header');
  if (trigger) {
    trigger.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  }
  const body = cardEl.querySelector('.topic-card-body');
  if (body) {
    body.hidden = !expanded;
  }
}

function syncToggleAllButton() {
  if (!btnToggleAll) return;
  const cards = [...topicsContainer.querySelectorAll('.topic-card')];
  const everyOpen = cards.length > 0 && cards.every((c) => c.classList.contains('is-open'));
  allExpanded = everyOpen;
  btnToggleAll.setAttribute('aria-expanded', everyOpen ? 'true' : 'false');
  if (toggleAllText) toggleAllText.textContent = everyOpen ? 'ยุบทั้งหมด' : 'ขยายทั้งหมด';
  if (toggleAllIcon) toggleAllIcon.textContent = everyOpen ? '▴' : '▾';
}

function buildTopicCard({ key, note, cardId, numberLabel, isBoss, isOpen }) {
  const isStudied = studiedSet.has(key);
  const bodyId = `${cardId}-body`;

  const article = document.createElement('article');
  article.className = `topic-card${isBoss ? ' card-boss' : ''}${isOpen ? ' is-open' : ''}${isStudied ? ' is-studied' : ''}`;
  article.id = cardId;

  // Heading + Semantic Button Trigger
  const heading = document.createElement('h3');
  heading.className = 'topic-card-heading';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'topic-card-header';
  trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  trigger.setAttribute('aria-controls', bodyId);

  const headerMain = document.createElement('span');
  headerMain.className = 'topic-header-main';

  const numBadge = document.createElement('span');
  numBadge.className = `topic-number-badge${isBoss ? ' is-boss-badge' : ''}`;
  numBadge.textContent = numberLabel;

  const titleSpan = document.createElement('span');
  titleSpan.className = 'topic-title';
  titleSpan.textContent = note.title || '';

  headerMain.append(numBadge, titleSpan);

  const headerActions = document.createElement('span');
  headerActions.className = 'topic-header-actions';

  const studiedPill = document.createElement('span');
  studiedPill.className = 'topic-studied-pill';
  studiedPill.textContent = '✓ เข้าใจแล้ว';
  studiedPill.hidden = !isStudied;
  headerActions.appendChild(studiedPill);

  const badgeSpan = document.createElement('span');
  badgeSpan.className = 'topic-badge';
  badgeSpan.textContent = note.badge || (isBoss ? 'บททดสอบ' : '');
  headerActions.appendChild(badgeSpan);

  const chevron = document.createElement('span');
  chevron.className = 'topic-chevron';
  chevron.setAttribute('aria-hidden', 'true');
  chevron.textContent = '▼';
  headerActions.appendChild(chevron);

  trigger.append(headerMain, headerActions);
  heading.appendChild(trigger);
  article.appendChild(heading);

  trigger.addEventListener('click', () => {
    const nextOpen = !article.classList.contains('is-open');
    setCardExpanded(article, nextOpen);
    syncToggleAllButton();
  });

  // Formula Row (Visible always + 1-Click Copy)
  if (note.formula) {
    const formulaRow = document.createElement('div');
    formulaRow.className = 'topic-formula-row';

    const formulaBox = document.createElement('div');
    formulaBox.className = 'topic-formula-box';

    const formulaIcon = document.createElement('span');
    formulaIcon.className = 'formula-icon';
    formulaIcon.setAttribute('aria-hidden', 'true');
    formulaIcon.textContent = isBoss ? '🎯' : '💡';

    const code = document.createElement('code');
    code.textContent = note.formula;

    formulaBox.append(formulaIcon, code);

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-copy-formula';
    copyBtn.textContent = '📋 คัดลอกสูตร';
    copyBtn.setAttribute('aria-label', `คัดลอกสูตร ${note.title || ''}`);
    copyBtn.addEventListener('click', () => copyFormulaText(note.formula, copyBtn));

    formulaRow.append(formulaBox, copyBtn);
    article.appendChild(formulaRow);
  }

  // Collapsible Body
  const body = document.createElement('div');
  body.id = bodyId;
  body.className = 'topic-card-body';
  body.hidden = !isOpen;

  if (note.concept) {
    const conceptP = document.createElement('p');
    conceptP.className = 'topic-concept';
    conceptP.textContent = note.concept;
    body.appendChild(conceptP);
  }

  if (note.negQuestion) {
    const negDiv = document.createElement('div');
    negDiv.className = 'topic-neg-question';
    const strong = document.createElement('strong');
    strong.textContent = isBoss ? '⚠️ จุดที่ต้องระวัง: ' : '⚠️ ข้อสังเกต / ปฏิเสธ-คำถาม: ';
    negDiv.append(strong, document.createTextNode(note.negQuestion));
    body.appendChild(negDiv);
  }

  const cueButtons = [];
  let tipBoxEl = null;

  if (Array.isArray(note.examples) && note.examples.length > 0) {
    const examplesHeader = document.createElement('div');
    examplesHeader.className = 'topic-examples-header';

    const exTitle = document.createElement('div');
    exTitle.className = 'topic-examples-title';
    exTitle.textContent = isBoss ? 'ตัวอย่างประโยคสำคัญ' : 'ตัวอย่างประโยค';

    const selfCheckBtn = document.createElement('button');
    selfCheckBtn.type = 'button';
    selfCheckBtn.className = 'btn-self-check';
    selfCheckBtn.setAttribute('aria-pressed', 'false');
    selfCheckBtn.textContent = '🎯 ทดสอบตัวเอง (ซ่อนเฉลย)';

    selfCheckBtn.addEventListener('click', () => {
      const active = !article.classList.contains('is-self-check');
      article.classList.toggle('is-self-check', active);
      selfCheckBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      selfCheckBtn.textContent = active ? '👁️ แสดงเฉลยทั้งหมด' : '🎯 ทดสอบตัวเอง (ซ่อนเฉลย)';

      for (const cueBtn of cueButtons) {
        cueBtn.classList.remove('is-revealed');
        cueBtn.disabled = !active;
      }
      if (tipBoxEl) {
        tipBoxEl.classList.remove('is-revealed');
      }
    });

    examplesHeader.append(exTitle, selfCheckBtn);
    body.appendChild(examplesHeader);

    const ul = document.createElement('ul');
    ul.className = 'topic-examples-list';

    for (const ex of note.examples) {
      const li = document.createElement('li');
      const { en, cue } = splitExampleParts(ex);

      const contentSpan = document.createElement('span');
      contentSpan.className = 'example-content';

      const enSpan = document.createElement('span');
      enSpan.className = 'example-en';
      enSpan.textContent = en;
      contentSpan.appendChild(enSpan);

      if (cue) {
        const cueBtn = document.createElement('button');
        cueBtn.type = 'button';
        cueBtn.className = 'example-cue-btn';
        cueBtn.textContent = cue;
        cueBtn.disabled = true;
        cueBtn.addEventListener('click', () => {
          if (!article.classList.contains('is-self-check')) return;
          cueBtn.classList.toggle('is-revealed');
        });
        cueButtons.push(cueBtn);
        contentSpan.appendChild(cueBtn);
      }

      const speakBtn = document.createElement('button');
      speakBtn.type = 'button';
      speakBtn.className = 'btn-example-speak';
      speakBtn.title = 'ฟังเสียงประโยคตัวอย่าง';
      speakBtn.setAttribute('aria-label', `ฟังเสียงประโยค: ${en}`);
      speakBtn.textContent = '🔊';
      speakBtn.addEventListener('click', () => speakExample(en));

      li.append(contentSpan, speakBtn);
      ul.appendChild(li);
    }

    body.appendChild(ul);
  }

  if (note.tips) {
    const tipBox = document.createElement('div');
    tipBox.className = 'topic-tip-box';
    tipBoxEl = tipBox;

    const tipLabel = document.createElement('span');
    tipLabel.className = 'topic-tip-label';
    tipLabel.textContent = isBoss ? '👑 คำแนะนำจากน้องหยก: ' : '🌟 ทริคจากน้องหยก: ';

    const tipAnswer = document.createElement('span');
    tipAnswer.className = 'topic-tip-answer';
    tipAnswer.textContent = note.tips;

    const revealHint = document.createElement('div');
    revealHint.className = 'tip-reveal-hint';
    revealHint.textContent = '👁️ แตะที่กล่องเพื่อเปิดดูทริคเฉลย';

    tipBox.append(tipLabel, tipAnswer, revealHint);
    tipBox.addEventListener('click', () => {
      if (!article.classList.contains('is-self-check')) return;
      tipBox.classList.toggle('is-revealed');
    });

    body.appendChild(tipBox);
  }

  // Footer with "เข้าใจแล้ว ✓" Checklist Toggle
  const footer = document.createElement('div');
  footer.className = 'topic-card-footer';

  const studiedBtn = document.createElement('button');
  studiedBtn.type = 'button';
  studiedBtn.className = 'btn-mark-studied';
  studiedBtn.setAttribute('aria-pressed', isStudied ? 'true' : 'false');
  studiedBtn.textContent = isStudied ? '✓ เข้าใจแล้ว (คลิกเพื่อยกเลิก)' : 'เข้าใจแล้ว ✓';

  studiedBtn.addEventListener('click', () => {
    const nowStudied = !studiedSet.has(key);
    if (nowStudied) {
      studiedSet.add(key);
    } else {
      studiedSet.delete(key);
    }
    saveStudiedSet(currentUid, studiedSet);

    article.classList.toggle('is-studied', nowStudied);
    studiedPill.hidden = !nowStudied;
    studiedBtn.setAttribute('aria-pressed', nowStudied ? 'true' : 'false');
    studiedBtn.textContent = nowStudied ? '✓ เข้าใจแล้ว (คลิกเพื่อยกเลิก)' : 'เข้าใจแล้ว ✓';

    const jumpPill = quickJumpBar?.querySelector(`[data-target="${cardId}"]`);
    if (jumpPill) {
      jumpPill.classList.toggle('is-studied', nowStudied);
    }

    updateMasteryUI();

    if (nowStudied) {
      const levelKeys = getCoreKeysForLevel(currentLevel);
      const levelDone = levelKeys.every((k) => studiedSet.has(k));
      pulseMascotMood(levelDone ? 'clear' : 'correct');
      announce(`บันทึกว่าเข้าใจบทเรียน ${note.title || ''} แล้ว`);
    }
  });

  footer.appendChild(studiedBtn);
  body.appendChild(footer);

  article.appendChild(body);
  return article;
}

function renderQuickJumpPills(coreEntries, bossEntries) {
  if (!quickJumpBar) return;
  quickJumpBar.replaceChildren();

  const makePill = ({ targetId, label, isBoss, isStudied }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `quick-jump-pill${isBoss ? ' is-boss' : ''}${isStudied ? ' is-studied' : ''}`;
    btn.dataset.target = targetId;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      const targetEl = document.getElementById(targetId);
      if (!targetEl) return;

      setCardExpanded(targetEl, true);
      syncToggleAllButton();
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });

      targetEl.classList.remove('is-highlighted');
      void targetEl.offsetWidth;
      targetEl.classList.add('is-highlighted');
      setTimeout(() => {
        targetEl.classList.remove('is-highlighted');
      }, 1500);
    });
    return btn;
  };

  coreEntries.forEach((item, idx) => {
    const num = idx + 1;
    const label = getShortTopicLabel(item.note, num);
    quickJumpBar.appendChild(
      makePill({
        targetId: `topic-${num}`,
        label,
        isBoss: false,
        isStudied: studiedSet.has(item.key),
      }),
    );
  });

  bossEntries.forEach((item, idx) => {
    const label = item.note.title?.includes('มินิ') ? '⚔️ Mini-Boss' : '👑 Final Boss';
    quickJumpBar.appendChild(
      makePill({
        targetId: `boss-${idx}`,
        label,
        isBoss: true,
        isStudied: studiedSet.has(item.key),
      }),
    );
  });
}

function updateView() {
  const levelInfo = LEVEL_DATA[currentLevel];
  if (!levelInfo) return;

  tabButtons.forEach((btn) => {
    const isCurrent = btn.dataset.level === currentLevel;
    btn.classList.toggle('is-active', isCurrent);
    btn.setAttribute('aria-pressed', isCurrent ? 'true' : 'false');
  });

  if (metaTitle) metaTitle.textContent = levelInfo.title;
  if (metaDesc) metaDesc.textContent = levelInfo.desc;
  if (playBtn) playBtn.href = `${base}${levelInfo.stagesUrl}`;

  updateMasteryUI();

  const query = searchInput?.value?.trim() || '';
  const notesObj = levelInfo.notes;

  const coreEntries = [];
  const bossEntries = [];

  for (const [key, note] of Object.entries(notesObj)) {
    if (key.startsWith('review:')) {
      bossEntries.push({ key, note });
    } else {
      coreEntries.push({ key, note });
    }
  }

  renderQuickJumpPills(coreEntries, bossEntries);

  const matchingCore = coreEntries.filter((item) => noteMatchesQuery(item.note, query));
  const matchingBoss = bossEntries.filter((item) => noteMatchesQuery(item.note, query));
  const totalMatches = matchingCore.length + matchingBoss.length;

  topicsContainer.replaceChildren();

  if (totalMatches === 0) {
    if (handbookCount) handbookCount.textContent = 'ไม่พบผลลัพธ์';
    if (emptyState) {
      emptyState.hidden = false;
      if (emptyMsg) {
        emptyMsg.textContent = `ไม่พบหัวข้อไวยากรณ์ที่ตรงกับคำค้นหา "${query}" ในระดับ ${currentLevel}`;
      }
    }
    syncToggleAllButton();
    return;
  }

  if (emptyState) emptyState.hidden = true;

  if (handbookCount) {
    if (query) {
      handbookCount.textContent = `พบ ${totalMatches} รายการที่ตรงกับ "${query}"`;
    } else {
      handbookCount.textContent = `แสดง ${matchingCore.length} หัวข้อ + ${matchingBoss.length} ด่านบอส`;
    }
  }

  const shouldOpen = Boolean(query) || allExpanded;
  const fragment = document.createDocumentFragment();

  matchingCore.forEach((item) => {
    const originalNumber = coreEntries.findIndex((e) => e.key === item.key) + 1;
    fragment.appendChild(
      buildTopicCard({
        key: item.key,
        note: item.note,
        cardId: `topic-${originalNumber}`,
        numberLabel: String(originalNumber),
        isBoss: false,
        isOpen: shouldOpen,
      }),
    );
  });

  if (matchingBoss.length > 0) {
    const bossHeading = document.createElement('h2');
    bossHeading.className = 'reviews-section-title';
    bossHeading.textContent = `⚔️ ด่านประลองบอส & ทบทวนรวบยอด (${currentLevel})`;
    fragment.appendChild(bossHeading);

    matchingBoss.forEach((item, idx) => {
      fragment.appendChild(
        buildTopicCard({
          key: item.key,
          note: item.note,
          cardId: `boss-${idx}`,
          numberLabel: '👑',
          isBoss: true,
          isOpen: shouldOpen,
        }),
      );
    });
  }

  topicsContainer.appendChild(fragment);
  syncToggleAllButton();
}

function setLevel(newLevel) {
  if (!LEVEL_DATA[newLevel]) return;
  currentLevel = newLevel;
  allExpanded = false;
  const newUrl = new URL(window.location);
  newUrl.searchParams.set('level', currentLevel);
  window.history.replaceState(null, '', newUrl);
  updateView();
}

if (btnToggleAll) {
  btnToggleAll.addEventListener('click', () => {
    const nextOpen = !allExpanded;
    topicsContainer.querySelectorAll('.topic-card').forEach((card) => {
      setCardExpanded(card, nextOpen);
    });
    syncToggleAllButton();
  });
}

if (btnBackToTop) {
  window.addEventListener('scroll', () => {
    btnBackToTop.hidden = window.scrollY < 300;
  }, { passive: true });

  btnBackToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    setLevel(btn.dataset.level);
  });
});

if (searchInput) {
  searchInput.addEventListener('input', () => {
    updateView();
  });
}

// Sync per-uid studied checklist if Firebase Auth resolves after load
try {
  onAuthStateChanged(auth, (firebaseUser) => {
    const resolvedUid = firebaseUser?.uid || readSession()?.uid || 'guest';
    if (resolvedUid !== currentUid) {
      currentUid = resolvedUid;
      studiedSet = loadStudiedSet(currentUid);
      updateView();
    }
  });
} catch {}

// Initial render
updateView();
