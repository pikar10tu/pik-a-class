import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { requireLogin, isAdmin } from '../lib/auth-guard.js';
import { db } from '../lib/firebase.js';
import { fetchStage, fetchStagePool, fetchMyClears } from '../lib/stage-io.js';
import { saveStageResult } from '../lib/stage-result-io.js';
import { createSession, currentExercise, answerCurrent, advance, summarize } from '../lib/stage-session.js';
import { buildWordBank } from '../lib/word-bank.js';
import { mascotSrc } from '../lib/mascot.js';
import { playAnswerSound, playButtonSound, playStageClearSound, playStageFailedSound } from '../lib/answer-audio.js';
import { loadMuted, saveMuted } from '../lib/sound-prefs.js';
import { pickRound } from '../lib/stage-pool.js';
import { readTier } from '../lib/queries.js';
import { isLevelAllowed, getClearedLevels } from '../lib/user-profile.js';
import { STAGE_ITEM_TYPES } from '../lib/stage-form.js';
import { attachUiSounds } from '../lib/ui-sound.js';
import { bindTextSizeToggleBtn } from '../lib/text-size.js';
import { getGrammarNote } from '../lib/grammar-notes.js';
import { calculateStageClearCoins } from '../lib/cafe-meta.js';
import { recordStreakActivity, addCoinsCapped } from '../lib/streak.js';
import { patchSessionUserDoc } from '../lib/cache-writes.js';
import { recordDailyGoalActivity } from '../lib/daily-goal.js';

const base = import.meta.env.BASE_URL;
attachUiSounds();
bindTextSizeToggleBtn(document.getElementById('btn-text-size'));
const searchParams = new URLSearchParams(window.location.search);
const stageId = searchParams.get('stage');
const fromAdmin = searchParams.get('from') === 'admin';

let stage = null;
let exercises = [];
let session = null;
let uid = null;
let currentUserDoc = null;
let answered = false;
let midStage = false;
let saveInFlight = false;
let correctStreak = 0;

const TYPE_LABELS = {
  mcq: 'เลือกคำตอบที่ถูก',
  fill_blank: 'เติมคำให้ถูก',
  sentence_builder: 'เรียงประโยคภาษาอังกฤษ',
};

function safeLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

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

let soundMuted = loadMuted(safeLocalStorage());
const muteButton = document.getElementById('mute-toggle');

function renderMuteButton() {
  muteButton.textContent = soundMuted ? '🔇 เปิดเสียง' : '🔊 ปิดเสียง';
  muteButton.setAttribute('aria-pressed', String(soundMuted));
  muteButton.setAttribute('aria-label', soundMuted ? 'เปิดเสียงตอบคำถาม' : 'ปิดเสียงตอบคำถาม');
  muteButton.classList.toggle('is-muted', soundMuted);
}

muteButton.addEventListener('click', () => {
  soundMuted = !soundMuted;
  saveMuted(safeLocalStorage(), soundMuted);
  renderMuteButton();
});

renderMuteButton();

// Grammar Note Sheet (#note-backdrop) — XSS-safe DOM builders + Escape + focus restoration
const playMainEl = document.getElementById('play-main');
const noteButton = document.getElementById('btn-grammar-note');
const noteBackdrop = document.getElementById('note-backdrop');
const noteCloseIcon = document.getElementById('note-close-icon');
const noteCloseBtn = document.getElementById('note-close-btn');
let lastNoteInvoker = null;

function createNoteSection(titleText) {
  const section = document.createElement('div');
  section.className = 'note-section';
  const heading = document.createElement('h3');
  heading.className = 'note-section-title';
  heading.textContent = titleText;
  section.appendChild(heading);
  return section;
}

function renderNoteBody(noteBodyEl, note) {
  noteBodyEl.replaceChildren();

  const conceptSec = createNoteSection('📌 วิธีใช้ & คอนเซปต์');
  const conceptP = document.createElement('p');
  conceptP.className = 'note-text';
  conceptP.textContent = note.concept || '';
  conceptSec.appendChild(conceptP);
  noteBodyEl.appendChild(conceptSec);

  const formulaSec = createNoteSection('✨ โครงสร้างประโยค');
  const formulaBox = document.createElement('div');
  formulaBox.className = 'note-formula-box';
  const formulaCode = document.createElement('code');
  formulaCode.textContent = note.formula || '';
  formulaBox.appendChild(formulaCode);
  formulaSec.appendChild(formulaBox);

  if (note.negQuestion) {
    const subP = document.createElement('p');
    subP.className = 'note-subtext';
    subP.textContent = note.negQuestion;
    formulaSec.appendChild(subP);
  }
  noteBodyEl.appendChild(formulaSec);

  if (Array.isArray(note.examples) && note.examples.length > 0) {
    const exSec = createNoteSection('💬 ตัวอย่างประโยค');
    const ul = document.createElement('ul');
    ul.className = 'note-examples';
    for (const ex of note.examples) {
      const li = document.createElement('li');
      li.textContent = ex;
      ul.appendChild(li);
    }
    exSec.appendChild(ul);
    noteBodyEl.appendChild(exSec);
  }

  if (note.tips) {
    const tipSec = document.createElement('div');
    tipSec.className = 'note-section note-tip-box';
    const strong = document.createElement('strong');
    strong.textContent = '💡 ทริกสำคัญ: ';
    tipSec.append(strong, document.createTextNode(note.tips));
    noteBodyEl.appendChild(tipSec);
  }
}

function openNote(note) {
  const noteTitleEl = document.getElementById('note-title');
  const noteBodyEl = document.getElementById('note-body');
  if (!noteBackdrop || !noteTitleEl || !noteBodyEl) return;
  lastNoteInvoker = document.activeElement;
  noteTitleEl.textContent = note.title || '';
  renderNoteBody(noteBodyEl, note);
  noteBackdrop.hidden = false;
  if (playMainEl) playMainEl.inert = true;
  requestAnimationFrame(() => {
    noteCloseBtn?.focus();
  });
}

function closeNote() {
  if (!noteBackdrop || noteBackdrop.hidden) return;
  noteBackdrop.hidden = true;
  if (playMainEl) playMainEl.inert = false;
  if (lastNoteInvoker && typeof lastNoteInvoker.focus === 'function' && lastNoteInvoker.isConnected) {
    lastNoteInvoker.focus();
  }
  lastNoteInvoker = null;
}

function setupGrammarNote(tags) {
  const note = getGrammarNote(tags);
  if (!note || !noteButton) {
    if (noteButton) noteButton.hidden = true;
    return;
  }
  noteButton.hidden = false;
  noteButton.onclick = () => openNote(note);
}

if (noteCloseIcon) noteCloseIcon.addEventListener('click', closeNote);
if (noteCloseBtn) noteCloseBtn.addEventListener('click', closeNote);
if (noteBackdrop) {
  let pressedBackdrop = false;
  noteBackdrop.addEventListener('pointerdown', (e) => {
    pressedBackdrop = e.target === noteBackdrop;
  });
  noteBackdrop.addEventListener('pointerup', (e) => {
    if (pressedBackdrop && e.target === noteBackdrop) closeNote();
    pressedBackdrop = false;
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && noteBackdrop && !noteBackdrop.hidden) {
    e.preventDefault();
    closeNote();
  }
});

if (fromAdmin) {
  document.getElementById('back-to-path').textContent = 'กลับไปหน้าแก้ด่าน';
  document.getElementById('empty-back').textContent = 'กลับไปหน้าแก้ด่าน';
}

function pathHref() {
  return `${base}learn/path.html?skill=${stage.skill}&level=${stage.level}`;
}

function studentBackHref() {
  return stage ? pathHref() : `${base}learn/index.html`;
}

const STAR_DESCRIPTIONS = {
  1: 'ยังไม่ค่อยโอเคเท่าไหร่ (1 ดาว)',
  2: 'ต้องปรับปรุงบางส่วน (2 ดาว)',
  3: 'ปานกลาง พอใช้ได้ (3 ดาว)',
  4: 'ดีมาก สนุกและเข้าใจง่าย (4 ดาว)',
  5: 'ยอดเยี่ยมมาก ชอบมากเลย! (5 ดาว)',
};

function setupReviewDialog() {
  const dialog = document.getElementById('review-dialog');
  const closeBtn = document.getElementById('review-dialog-close-x');
  const skipBtn = document.getElementById('review-skip-btn');
  const starGroup = document.getElementById('review-star-group');
  const ratingVal = document.getElementById('review-rating-val');
  const starDesc = document.getElementById('star-desc-text');
  const form = document.getElementById('review-form');
  const commentInput = document.getElementById('review-comment');
  const errorText = document.getElementById('review-error');
  const submitBtn = document.getElementById('submit-review-btn');
  const feedbackBanner = document.getElementById('review-feedback-banner');

  if (!dialog || !form) return;
  attachLightDismissFallback(dialog, '.lock-dialog-card');

  function showReviewFeedback(msg, isError = false) {
    if (!feedbackBanner) return;
    feedbackBanner.textContent = msg;
    feedbackBanner.classList.toggle('is-error', isError);
    feedbackBanner.classList.toggle('is-success', !isError);
    feedbackBanner.hidden = false;
  }

  function setStars(starCount) {
    if (!starGroup) return;
    const buttons = starGroup.querySelectorAll('.btn-star-select');
    buttons.forEach((btn) => {
      const s = Number(btn.dataset.star);
      btn.classList.toggle('active', s <= starCount);
    });
    if (ratingVal) ratingVal.value = String(starCount);
    if (starDesc) starDesc.textContent = STAR_DESCRIPTIONS[starCount] || `${starCount} ดาว`;
  }

  starGroup?.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-star-select');
    if (!btn) return;
    setStars(Number(btn.dataset.star));
  });

  closeBtn?.addEventListener('click', () => dialog.close());
  skipBtn?.addEventListener('click', () => dialog.close());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const comment = commentInput?.value?.trim() || '';
    if (comment.length < 3) {
      if (errorText) errorText.hidden = false;
      commentInput?.focus();
      return;
    }
    if (errorText) errorText.hidden = true;
    if (feedbackBanner) feedbackBanner.hidden = true;

    const rating = Number(ratingVal?.value || 5);
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'กำลังส่งความรู้สึก...';
    }

    try {
      const now = new Date().toISOString();
      let clearedCount = 0;
      try {
        const clears = await fetchMyClears(db, uid);
        clearedCount = clears.length;
      } catch {
        // fallback
      }

      const authorName = currentUserDoc?.displayName || currentUserDoc?.nickname || 'ผู้เรียน';

      await setDoc(doc(db, 'reviews', uid), {
        uid,
        authorName,
        rating,
        comment,
        clearedCount,
        createdAt: currentUserDoc?.reviewSubmittedAt || now,
        updatedAt: now,
      });

      await updateDoc(doc(db, 'users', uid), {
        hasReviewed: true,
        reviewSubmittedAt: now,
      });

      safeLocalStorage()?.setItem(`pik_has_reviewed_${uid}`, 'true');
      if (currentUserDoc) {
        currentUserDoc.hasReviewed = true;
        currentUserDoc.reviewSubmittedAt = now;
      }

      form.hidden = true;
      showReviewFeedback('ขอบคุณสำหรับข้อเสนอแนะมากครับ! พี่ปิ๊กอ่านทุกข้อความเพื่อพัฒนาบทเรียนให้ดียิ่งขึ้น ❤️', false);
      setTimeout(() => {
        if (dialog.open) dialog.close();
      }, 1800);
    } catch (err) {
      console.error('Failed to submit review:', err);
      showReviewFeedback('บันทึกความเห็นไม่สำเร็จ กรุณาลองใหม่อีกครั้งนะครับ', true);
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'ส่งความรู้สึกให้พี่ปิ๊ก 💌';
      }
    }
  });
}

setupReviewDialog();

// Native Quit Confirmation Dialog (#quit-dialog)
const quitDialog = document.getElementById('quit-dialog');
const quitCancelBtn = document.getElementById('quit-cancel-btn');
const quitConfirmBtn = document.getElementById('quit-confirm-btn');
const quitCloseXBtn = document.getElementById('quit-dialog-close-x');

attachLightDismissFallback(quitDialog, '.lock-dialog-card');

quitCancelBtn?.addEventListener('click', () => quitDialog?.close());
quitCloseXBtn?.addEventListener('click', () => quitDialog?.close());
quitConfirmBtn?.addEventListener('click', () => {
  midStage = false;
  quitDialog?.close();
  window.location.href = backHref();
});

function backHref() {
  if (!fromAdmin) return studentBackHref();
  return stageId ? `${base}admin/stage.html?id=${stageId}` : `${base}admin/stages.html`;
}

function showEmpty(message, href) {
  midStage = false;
  document.getElementById('play-view').hidden = true;
  document.getElementById('result-view').hidden = true;
  const emptyMascot = document.getElementById('empty-mascot');
  if (emptyMascot) {
    emptyMascot.onerror = () => {
      emptyMascot.src = mascotSrc('normal', base, 'png');
    };
    emptyMascot.src = mascotSrc('normal', base, 'webp');
  }
  document.getElementById('empty-message').textContent = message;
  document.getElementById('empty-back').href = href;
  document.getElementById('empty-state').hidden = false;
}

function optionsFor(exercise) {
  return exercise.type === 'mcq' ? exercise.choices ?? [] : buildWordBank(exercise, exercises);
}

function shuffleWords(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function setPlayMascot(mood, speechText) {
  const bar = document.getElementById('play-mascot-bar');
  const img = document.getElementById('play-mascot-img');
  const speech = document.getElementById('play-mascot-speech');
  const streakPill = document.getElementById('play-streak-pill');
  if (!bar || !img || !speech) return;

  bar.classList.toggle('is-correct', mood === 'correct');
  bar.classList.toggle('is-wrong', mood === 'wrong');
  img.onerror = () => {
    img.onerror = null;
    img.src = mascotSrc(mood, base, 'png');
  };
  img.src = mascotSrc(mood, base, 'webp');
  speech.textContent = speechText;

  if (streakPill) {
    if (correctStreak >= 2) {
      streakPill.textContent = `🔥 ${correctStreak} ข้อติด!`;
      streakPill.hidden = false;
    } else {
      streakPill.hidden = true;
    }
  }
}

function updateVerdictDisplay(correct, acceptedAnswer) {
  const verdictEl = document.getElementById('verdict');
  const verdictTextEl = document.getElementById('verdict-text');
  if (!verdictEl || !verdictTextEl) return;

  verdictEl.dataset.correct = String(correct);
  if (correct) {
    correctStreak += 1;
    verdictTextEl.textContent =
      correctStreak >= 3
        ? `🔥 เก่งมาก! ถูกต้องต่อเนื่อง ${correctStreak} ข้อติด!`
        : '✨ เก่งมาก! ถูกต้องเลย';
    setPlayMascot(
      'correct',
      correctStreak >= 3
        ? `สุดยอดเลย! ตอบถูก ${correctStreak} ข้อติดแล้ว!`
        : 'เย้! ตอบถูกเป๊ะเลย เก่งมากครับ!',
    );
  } else {
    correctStreak = 0;
    verdictTextEl.textContent = `💡 ยังไม่ถูก — คำตอบที่ถูกคือ "${acceptedAnswer}"`;
    setPlayMascot('wrong', 'ไม่เป็นไรนะ ดูเฉลยด้านล่างแล้วลองข้อต่อไปกัน 💪');
  }
  verdictEl.hidden = false;
}

function renderSentenceBuilder(exercise, answers) {
  const tokens = shuffleWords((exercise.choices ?? []).map((text, i) => ({ id: `w_${i}`, text })));
  let selectedTokens = [];

  const wrapper = document.createElement('div');
  wrapper.className = 'sentence-builder';

  const targetArea = document.createElement('div');
  targetArea.className = 'sentence-target-wrapper';

  const bankArea = document.createElement('div');
  bankArea.className = 'sentence-bank';

  const checkButton = document.createElement('button');
  checkButton.type = 'button';
  checkButton.className = 'btn-chunky sentence-check-btn';
  checkButton.textContent = 'ตรวจคำตอบ';
  checkButton.disabled = true;

  function update() {
    targetArea.classList.toggle('has-words', selectedTokens.length > 0);
    targetArea.replaceChildren();

    if (selectedTokens.length === 0) {
      const placeholder = document.createElement('span');
      placeholder.className = 'sentence-target-placeholder';
      placeholder.textContent = 'แตะคำด้านล่างเพื่อเรียงประโยค';
      targetArea.appendChild(placeholder);
    } else {
      for (let idx = 0; idx < selectedTokens.length; idx++) {
        const token = selectedTokens[idx];
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'word-chip word-chip--target';
        chip.textContent = token.text;
        if (!answered) {
          chip.addEventListener('click', () => {
            if (!soundMuted) playButtonSound();
            selectedTokens.splice(idx, 1);
            update();
          });
        }
        targetArea.appendChild(chip);
      }
    }

    bankArea.replaceChildren();
    for (const token of tokens) {
      const isPlaced = selectedTokens.some((t) => t.id === token.id);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `word-chip ${isPlaced ? 'is-placed' : ''}`;
      chip.textContent = token.text;
      chip.disabled = isPlaced || answered;
      if (!isPlaced && !answered) {
        chip.addEventListener('click', () => {
          if (!soundMuted) playButtonSound();
          selectedTokens.push(token);
          update();
        });
      }
      bankArea.appendChild(chip);
    }

    checkButton.disabled = selectedTokens.length === 0 || answered;
  }

  let isChecked = false;
  checkButton.addEventListener('click', () => {
    if (isChecked) {
      checkButton.disabled = true;
      document.getElementById('next').click();
      return;
    }

    if (answered || selectedTokens.length === 0) return;
    answered = true;
    isChecked = true;

    const answerString = selectedTokens.map((t) => t.text).join(' ');
    session = answerCurrent(session, answerString);
    const result = session.results[session.results.length - 1];
    const accepted = (exercise.answerKey ?? []).map((value) => String(value));

    if (uid) recordDailyGoalActivity(uid, 1);

    for (const chip of targetArea.querySelectorAll('.word-chip')) {
      chip.disabled = true;
      chip.dataset.state = result.correct ? 'correct' : 'wrong';
    }
    for (const chip of bankArea.querySelectorAll('.word-chip')) {
      chip.disabled = true;
    }

    const nextBtn = document.getElementById('next');
    updateVerdictDisplay(result.correct, accepted[0] ?? '');
    if (nextBtn) nextBtn.style.display = 'none';

    checkButton.textContent = 'ต่อไป ✨';
    checkButton.disabled = false;
    checkButton.focus();

    if (!soundMuted) playAnswerSound(result.correct ? 'correct' : 'wrong');
  });

  wrapper.appendChild(targetArea);
  wrapper.appendChild(bankArea);
  wrapper.appendChild(checkButton);
  answers.appendChild(wrapper);

  update();
}

function renderQuestion() {
  const exercise = currentExercise(session);
  if (!exercise) {
    finish();
    return;
  }
  answered = false;

  document.getElementById('progress-text').textContent = `${session.index + 1}/${exercises.length}`;
  document.getElementById('progress-fill').style.width = `${(session.index / exercises.length) * 100}%`;
  document.getElementById('question-label').textContent = TYPE_LABELS[exercise.type] ?? '';
  document.getElementById('question-prompt').textContent = exercise.prompt;
  setPlayMascot(
    'normal',
    session.index === 0
      ? 'ค่อยๆ อ่านโจทย์แล้วเลือกคำตอบได้เลยนะ!'
      : correctStreak >= 2
        ? 'กำลังมาแรงเลย! ลุยข้อนี้ต่อกันเถอะ!'
        : `ข้อที่ ${session.index + 1} แล้ว สู้ๆ นะครับ!`,
  );

  const verdictEl = document.getElementById('verdict');
  verdictEl.hidden = true;
  delete verdictEl.dataset.correct;

  const nextButton = document.getElementById('next');
  nextButton.disabled = false;
  nextButton.style.display = '';

  const answers = document.getElementById('answers');
  answers.replaceChildren();

  if (exercise.type === 'sentence_builder') {
    renderSentenceBuilder(exercise, answers);
    return;
  }

  for (const option of optionsFor(exercise)) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'answer-card';
    card.textContent = option;
    card.addEventListener('click', () => pick(card, option));
    answers.appendChild(card);
  }
}

function pick(card, option) {
  if (answered) return;
  answered = true;

  const exercise = currentExercise(session);
  session = answerCurrent(session, option);
  const result = session.results[session.results.length - 1];
  const accepted = (exercise.answerKey ?? []).map((value) => String(value));

  if (uid) recordDailyGoalActivity(uid, 1);

  for (const button of document.querySelectorAll('.answer-card')) {
    button.disabled = true;
    if (accepted.includes(button.textContent)) button.dataset.state = 'correct';
  }
  if (!result.correct) card.dataset.state = 'wrong';

  updateVerdictDisplay(result.correct, accepted[0] ?? '');

  if (!soundMuted) playAnswerSound(result.correct ? 'correct' : 'wrong');
}

function launchConfetti() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;

  const canvas = document.createElement('canvas');
  canvas.id = 'confetti-canvas';
  canvas.style.cssText =
    'position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: var(--z-confetti, 1200);';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  const colors = ['#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6', '#06b6d4', '#f97316'];
  const particleCount = 55;
  const particles = Array.from({ length: particleCount }, () => ({
    x: width * (0.2 + Math.random() * 0.6),
    y: height * 0.35,
    vx: (Math.random() - 0.5) * 8,
    vy: -Math.random() * 8 - 4,
    size: Math.random() * 7 + 5,
    color: colors[Math.floor(Math.random() * colors.length)],
    rotation: Math.random() * 360,
    rotSpeed: (Math.random() - 0.5) * 10,
    opacity: 1,
  }));

  const startTime = performance.now();
  const duration = 2600;

  function frame(now) {
    const elapsed = now - startTime;
    if (elapsed > duration) {
      canvas.remove();
      return;
    }

    ctx.clearRect(0, 0, width, height);
    const progress = elapsed / duration;
    const fade = progress > 0.7 ? 1 - (progress - 0.7) / 0.3 : 1;

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.vx *= 0.98;
      p.rotation += p.rotSpeed;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.globalAlpha = Math.max(0, p.opacity * fade);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

function renderResultStars(starsEl, starCount) {
  starsEl.replaceChildren();
  starsEl.appendChild(document.createTextNode('★'.repeat(starCount)));
  if (starCount < 3) {
    const off = document.createElement('span');
    off.className = 'off';
    off.textContent = '★'.repeat(3 - starCount);
    starsEl.appendChild(off);
  }
}

async function finish() {
  midStage = false;
  const summary = summarize(session, stage.passThreshold);
  document.getElementById('play-view').hidden = true;
  document.getElementById('result-view').hidden = false;
  const resultMascot = document.getElementById('result-mascot');
  if (resultMascot) {
    const mood = summary.passed ? 'clear' : 'wrong';
    resultMascot.onerror = () => {
      resultMascot.src = mascotSrc(mood, base, 'png');
    };
    resultMascot.src = mascotSrc(mood, base, 'webp');
  }
  document.getElementById('result-title').textContent = summary.passed
    ? 'ผ่านด่านแล้ว!'
    : 'ยังไม่ผ่าน ลองอีกครั้งนะ';
  renderResultStars(document.getElementById('result-stars'), summary.stars);
  document.getElementById('result-score').textContent =
    `ตอบถูก ${summary.correctCount} จาก ${summary.total} ข้อ (${Math.round(summary.score * 100)}%)`;

  const missedBox = document.getElementById('result-missed-box');
  const missedList = document.getElementById('result-missed-list');
  if (missedBox && missedList) {
    missedList.replaceChildren();
    const missedEntries = (session?.results || [])
      .map((r, i) => ({ result: r, exercise: exercises[i] }))
      .filter((entry) => entry.result && !entry.result.correct && entry.exercise);
    if (missedEntries.length > 0) {
      for (const { result, exercise } of missedEntries) {
        const item = document.createElement('div');
        item.className = 'result-missed-item';

        const promptEl = document.createElement('p');
        promptEl.className = 'result-missed-prompt';
        promptEl.textContent = exercise.prompt || '';

        const ansRow = document.createElement('div');
        ansRow.className = 'result-missed-answers';

        const wrongSpan = document.createElement('span');
        wrongSpan.className = 'result-missed-wrong';
        wrongSpan.textContent = `✕ ตอบ: ${result.answer ?? '-'}`;

        const correctSpan = document.createElement('span');
        correctSpan.className = 'result-missed-correct';
        const expected = Array.isArray(exercise.answerKey) ? exercise.answerKey[0] : '';
        correctSpan.textContent = `✓ เฉลย: ${expected}`;

        ansRow.append(wrongSpan, correctSpan);
        item.append(promptEl, ansRow);
        missedList.appendChild(item);
      }
      missedBox.hidden = false;
    } else {
      missedBox.hidden = true;
    }
  }

  const retryBtn = document.getElementById('retry');
  const backBtn = document.getElementById('back-to-path');

  if (summary.passed) {
    if (!soundMuted) playStageClearSound();
    launchConfetti();

    backBtn.className = 'btn-chunky';
    backBtn.textContent = fromAdmin ? 'กลับไปหน้าแก้ด่าน' : 'ไปต่อ';
    backBtn.style.marginTop = '0';

    retryBtn.className = 'btn-ghost';
    retryBtn.textContent = 'เล่นด่านนี้อีกครั้ง';
    retryBtn.style.marginTop = 'var(--space-2)';

    if (backBtn.parentNode) {
      backBtn.parentNode.insertBefore(backBtn, retryBtn);
    }
  } else {
    if (!soundMuted) playStageFailedSound();

    retryBtn.className = 'btn-chunky';
    retryBtn.textContent = 'ลองอีกครั้ง';
    retryBtn.style.marginTop = '0';

    backBtn.className = 'btn-ghost';
    backBtn.textContent = fromAdmin ? 'กลับไปหน้าแก้ด่าน' : 'กลับเส้นทางด่าน';
    backBtn.style.marginTop = 'var(--space-2)';

    if (retryBtn.parentNode) {
      retryBtn.parentNode.insertBefore(retryBtn, backBtn);
    }
  }

  await save();

  if (summary.passed) {
    const isFreeTier =
      readTier(currentUserDoc) !== 'full' && !currentUserDoc?.allowedLevels?.includes('A2');
    if (stage.level === 'A1' && stage.order === 20 && isFreeTier) {
      document.getElementById('a1-completion-card')?.removeAttribute('hidden');
    }

    const hasReviewed =
      currentUserDoc?.hasReviewed || safeLocalStorage()?.getItem(`pik_has_reviewed_${uid}`) === 'true';
    if (!hasReviewed) {
      try {
        const myClears = await fetchMyClears(db, uid);
        const clearsCount = myClears.length;
        if (clearsCount > 0 && clearsCount % 3 === 0) {
          const dialog = document.getElementById('review-dialog');
          if (dialog && !dialog.open) {
            dialog.showModal();
          }
        }
      } catch (err) {
        console.warn('Could not check stage clears for review prompt:', err);
      }
    }
  }
}

async function save() {
  if (saveInFlight) return;
  saveInFlight = true;
  const note = document.getElementById('save-state');
  note.textContent = 'กำลังบันทึกผล…';
  try {
    await saveStageResult(db, { uid, stage, exercises, results: session.results });
    const summary = summarize(session, stage.passThreshold);
    const coinsAwarded = summary.passed ? calculateStageClearCoins(summary.stars) : 0;
    const streakRes = summary.passed
      ? recordStreakActivity(currentUserDoc?.streak)
      : { changed: false, bonusCoins: 0 };
    const totalCoinsGained = coinsAwarded + (streakRes.bonusCoins || 0);
    if (totalCoinsGained > 0 || streakRes.changed) {
      const nextCoins = addCoinsCapped(currentUserDoc?.cafeCoins, totalCoinsGained);
      const userPatch = {
        cafeCoins: nextCoins,
        ...(streakRes.changed ? { streak: streakRes.streak } : {}),
      };
      try {
        await setDoc(doc(db, 'users', uid), userPatch, { merge: true });
        patchSessionUserDoc(uid, userPatch);
        if (currentUserDoc) Object.assign(currentUserDoc, userPatch);
        const streakMsg = streakRes.changed ? ` · 🔥 Streak ${streakRes.streak.current} วัน!` : '';
        note.textContent = `บันทึกผลแล้ว · รับ +${totalCoinsGained} 🪙${streakMsg}`;
      } catch (coinErr) {
        console.warn('Could not award stage clear coins/streak:', coinErr);
        note.textContent = 'บันทึกผลแล้ว';
      }
    } else {
      note.textContent = 'บันทึกผลแล้ว';
    }
  } catch (error) {
    console.error(error);
    note.replaceChildren();
    note.appendChild(document.createTextNode('ยังบันทึกผลไม่ได้ (เน็ตอาจมีปัญหา) '));
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn-ghost';
    retry.textContent = 'ลองบันทึกอีกครั้ง';
    retry.addEventListener('click', save);
    note.appendChild(retry);
  } finally {
    saveInFlight = false;
  }
}

document.getElementById('next').addEventListener('click', (event) => {
  event.currentTarget.disabled = true;
  session = advance(session);
  if (session.finished) finish();
  else renderQuestion();
});

document.getElementById('quit').addEventListener('click', () => {
  if (quitDialog && typeof quitDialog.showModal === 'function') {
    quitDialog.showModal();
  } else {
    midStage = false;
    window.location.href = backHref();
  }
});

document.getElementById('retry').addEventListener('click', () => {
  document.getElementById('confetti-canvas')?.remove();
  window.location.reload();
});

document.getElementById('back-to-path').addEventListener('click', () => {
  document.getElementById('confetti-canvas')?.remove();
  window.location.href = backHref();
});

window.addEventListener('beforeunload', (event) => {
  if (!midStage) return;
  event.preventDefault();
  event.returnValue = '';
});

requireLogin(async (firebaseUser, userDoc) => {
  uid = firebaseUser.uid;
  currentUserDoc = userDoc;
  try {
    stage = await fetchStage(db, stageId);
    if (!stage) {
      showEmpty('ไม่พบด่านนี้', backHref());
      return;
    }

    const myClears = await fetchMyClears(db, uid);
    const clearsByLevel = new Map();
    for (const clear of myClears) {
      const lvl = clear.level;
      if (!lvl) continue;
      const isCleared = (clear.clearCount ?? 0) > 0 || (clear.score ?? 0) >= 0.7;
      if (isCleared) {
        clearsByLevel.set(lvl, (clearsByLevel.get(lvl) ?? 0) + 1);
      }
    }
    const clearedLevels = getClearedLevels(clearsByLevel, 20);

    if (!isLevelAllowed(userDoc, stage.level, clearedLevels)) {
      showEmpty(
        `ระดับ ${stage.level} ยังไม่เปิดสำหรับบัญชีของคุณ ติดต่อผู้สอนเพื่อขอเปิดด่านได้เลยครับ`,
        backHref(),
      );
      return;
    }
    setupGrammarNote(stage.tags);
    const pool = await fetchStagePool(db, stage, readTier(userDoc), userDoc?.allowedLevels);
    const playable = pool.filter((item) => STAGE_ITEM_TYPES.includes(item.type));
    exercises = pickRound(playable, stage.drawCount ?? 1, Math.random, {
      minSentenceBuilders: stage.minSentenceBuilders,
      stageOrder: stage.order,
    });

    if (exercises.length === 0) {
      if (isAdmin(userDoc)) {
        const hasTags = Array.isArray(stage.tags) && stage.tags.length > 0;
        const msg = hasTags
          ? 'ด่านนี้ยังมีข้อสอบที่ตรงกับแท็กในคลังไม่พอ หรือยังไม่มีข้อสอบที่อนุมัติ (สำหรับผู้ดูแลระบบ: ไปตรวจคลังข้อสอบหรือด่านได้ที่นี่)'
          : 'ด่านนี้ยังไม่ได้ตั้งค่าแท็กโจทย์ (สำหรับผู้ดูแลระบบ: ไปเลือกแท็กของด่านได้ที่นี่)';
        showEmpty(msg, `${base}admin/stage.html?id=${stageId}`);
        const emptyBack = document.getElementById('empty-back');
        if (emptyBack) {
          emptyBack.textContent = 'ไปแก้ไขด่านนี้ในระบบจัดการ (Admin) →';
        }
      } else {
        showEmpty('ด่านนี้ยังไม่มีข้อเลย ลองด่านอื่นก่อนนะครับ', backHref());
      }
      return;
    }

    session = createSession(exercises);
    midStage = true;
    document.getElementById('play-view').hidden = false;
    renderQuestion();
  } catch (error) {
    if (error?.code === 'permission-denied') {
      showEmpty('ด่านนี้ยังไม่เปิดสำหรับบัญชีของคุณ ติดต่อผู้สอนเพื่อขอเปิดด่านได้ครับ', backHref());
    } else {
      showEmpty('โหลดด่านไม่สำเร็จ กรุณาลองใหม่', backHref());
    }
    console.error(error);
  }
});
