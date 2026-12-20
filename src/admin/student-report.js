import html2canvas from 'html2canvas';
import { requireAdmin } from '../lib/auth-guard.js';
import { renderAdminNav } from '../lib/admin-nav.js';
import { db } from '../lib/firebase.js';
import { fetchStudentReportData } from '../lib/student-report-io.js';
import {
  calculateStudentOverview,
  calculateSkillBreakdown,
  calculateVocabByLevel,
  calculateStageRepetitions,
  calculateTopicStrengthsAndWeaknesses,
  formatLineSummary,
} from '../lib/student-analytics.js';
import { getFavoriteVocabItems } from '../lib/vocab-favorites.js';
import { getAvatarSrc } from '../lib/user-profile.js';
import { getFrameKey, getTitleLabel } from '../lib/cafe-meta.js';
import { mascotSrc } from '../lib/mascot.js';

renderAdminNav(document.getElementById('admin-nav'), 'admin/users.html', import.meta.env.BASE_URL);

const loadingEl = document.getElementById('loading-state');
const errorEl = document.getElementById('error-state');
const errorMessageEl = document.getElementById('error-message');
const contentEl = document.getElementById('report-content');
const toolbarFeedbackEl = document.getElementById('report-toolbar-feedback');

const brandMascotImg = document.getElementById('report-brand-mascot');
const studentAvatarFrame = document.getElementById('student-avatar-frame');
const studentAvatarImg = document.getElementById('student-avatar-img');
const studentTitleChip = document.getElementById('student-title-chip');
const studentNameText = document.getElementById('student-name-text');
const studentGradeBadge = document.getElementById('student-grade-badge');
const reportDateText = document.getElementById('report-date-text');
const studentUidText = document.getElementById('student-uid-text');

const kpiTotalQuestions = document.getElementById('kpi-total-questions');
const kpiRepIndex = document.getElementById('kpi-rep-index');
const kpiStars = document.getElementById('kpi-stars');
const kpiStarsSub = document.getElementById('kpi-stars-sub');
const kpiAccuracy = document.getElementById('kpi-accuracy');

const skillRowsContainer = document.getElementById('skill-rows-container');
const vocabLevelsContainer = document.getElementById('vocab-levels-container');
const reportFavCount = document.getElementById('report-fav-count');
const reportFavContainer = document.getElementById('report-fav-container');
const strengthTagsContainer = document.getElementById('strength-tags');
const weaknessTagsContainer = document.getElementById('weakness-tags');
const stageRowsTbody = document.getElementById('stage-rows-tbody');
const stagesFilterBar = document.getElementById('stages-filter-bar');

const teacherNoteInput = document.getElementById('teacher-note-input');
const btnSaveImage = document.getElementById('btn-save-image');
const btnCopyLine = document.getElementById('btn-copy-line');
const btnPrint = document.getElementById('btn-print');

let currentStudent = null;
let currentOverview = null;
let currentVocabStats = null;
let currentStrengthsAndWeaknesses = null;
let allStageRepetitions = [];
let activeFilter = 'all';
let feedbackTimer = null;

function formatThaiDate(date) {
  const months = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
  ];
  const d = date.getDate();
  const m = months[date.getMonth()];
  const y = date.getFullYear() + 543;
  return `${d} ${m} ${y}`;
}

function showToolbarFeedback(message) {
  if (!toolbarFeedbackEl) return;
  toolbarFeedbackEl.textContent = message;
  toolbarFeedbackEl.hidden = false;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {
    toolbarFeedbackEl.hidden = true;
  }, 3500);
}

requireAdmin(async () => {
  const params = new URLSearchParams(window.location.search);
  const uid = params.get('uid');

  if (!uid) {
    showError('ไม่ได้ระบุรหัสผู้เรียน (Missing uid parameter)');
    return;
  }

  try {
    const data = await fetchStudentReportData(db, uid);
    renderReport(data);
  } catch (err) {
    console.error(err);
    showError(err.message || 'เกิดข้อผิดพลาดในการโหลดข้อมูล');
  }
});

function showError(msg) {
  loadingEl.hidden = true;
  contentEl.hidden = true;
  errorEl.hidden = false;
  errorMessageEl.textContent = msg;
}

function renderReport({ student, stageClears, submissions, stages }) {
  currentStudent = student;
  loadingEl.hidden = true;
  contentEl.hidden = false;

  const base = import.meta.env.BASE_URL;
  if (brandMascotImg) {
    brandMascotImg.src = mascotSrc('normal', base, 'png');
  }

  const displayName = student.callName || student.nickname || student.fullName || 'ผู้เรียน';
  studentNameText.textContent = displayName;
  if (student.grade) {
    studentGradeBadge.hidden = false;
    studentGradeBadge.textContent = student.grade;
  } else {
    studentGradeBadge.hidden = true;
  }

  const frameKey = getFrameKey(student.cafeEquipped);
  if (studentAvatarFrame) {
    studentAvatarFrame.className = `avatar-frame-wrap avatar-frame-${frameKey} report-avatar-wrap`;
  }
  if (studentAvatarImg) {
    studentAvatarImg.src = getAvatarSrc(student.avatarId, base, 'png');
    studentAvatarImg.alt = `อวาตาร์ของ ${displayName}`;
    studentAvatarImg.onerror = () => {
      studentAvatarImg.onerror = null;
      studentAvatarImg.src = mascotSrc('normal', base, 'png');
    };
  }

  const titleLabel = getTitleLabel(student.cafeEquipped?.title);
  if (studentTitleChip) {
    if (titleLabel) {
      studentTitleChip.textContent = titleLabel;
      studentTitleChip.hidden = false;
    } else {
      studentTitleChip.hidden = true;
    }
  }

  reportDateText.textContent = `วันที่ออกรายงาน: ${formatThaiDate(new Date())}`;
  studentUidText.textContent = String(student.uid || '').slice(0, 8);

  // 1. Calculate Analytics
  currentOverview = calculateStudentOverview({ submissions, stageClears, stages });
  const skills = calculateSkillBreakdown(submissions);
  currentVocabStats = calculateVocabByLevel(submissions);
  currentStrengthsAndWeaknesses = calculateTopicStrengthsAndWeaknesses(submissions);
  allStageRepetitions = calculateStageRepetitions({ stageClears, stages });

  // 2. Render KPIs
  kpiTotalQuestions.textContent = currentOverview.totalQuestionsAnswered.toLocaleString();
  kpiRepIndex.textContent = String(currentOverview.averageRepetitionsPerStage);
  kpiStars.textContent = String(currentOverview.totalStars);
  kpiStarsSub.textContent = `จาก ${currentOverview.maxPossibleStars} ดาว (สะสมจริง)`;
  kpiAccuracy.textContent = `${currentOverview.overallAccuracy}%`;

  // 3. Render Skill Breakdown with Visual Accuracy Progress Bars (XSS-safe DOM)
  skillRowsContainer.replaceChildren();
  for (const key of ['vocab', 'grammar', 'dialogue']) {
    const s = skills[key];
    const row = document.createElement('div');
    row.className = 'skill-row';

    const topRow = document.createElement('div');
    topRow.className = 'skill-row-top';

    const info = document.createElement('div');
    info.className = 'skill-info';

    const nameEl = document.createElement('span');
    nameEl.className = 'skill-name';
    nameEl.textContent = s.label;

    const statsEl = document.createElement('span');
    statsEl.className = 'skill-stats';
    statsEl.textContent = `ฝึก ${s.practicedCount} ครั้ง (จากคลัง ${s.uniqueCount} ข้อ)`;

    info.append(nameEl, statsEl);

    const pill = document.createElement('span');
    pill.className = `skill-pill ${s.accuracy >= 75 ? 'good' : ''}`;
    pill.textContent = `${s.accuracy}% ความแม่นยำ`;

    topRow.append(info, pill);

    const track = document.createElement('div');
    track.className = 'skill-bar-track';
    track.setAttribute('aria-hidden', 'true');

    const fill = document.createElement('div');
    fill.className = `skill-bar-fill skill-bar-fill--${key}`;
    fill.style.width = `${Math.max(0, Math.min(100, s.accuracy))}%`;
    track.appendChild(fill);

    row.append(topRow, track);
    skillRowsContainer.appendChild(row);
  }

  // 4. Render Vocab by Level (XSS-safe DOM)
  vocabLevelsContainer.replaceChildren();
  const maxVocabAttempts = Math.max(
    1,
    ...Object.values(currentVocabStats.levels).map((l) => l.practicedCount),
  );

  for (const lvlKey of ['A1', 'A2', 'B1', 'B2']) {
    const lvl = currentVocabStats.levels[lvlKey];
    const item = document.createElement('div');
    item.className = 'vocab-level-item';

    const percentOfMax = Math.round((lvl.practicedCount / maxVocabAttempts) * 100);

    const header = document.createElement('div');
    header.className = 'vocab-level-header';

    const labelGroup = document.createElement('span');
    labelGroup.className = 'vocab-level-label-group';

    const lvlTag = document.createElement('span');
    lvlTag.className = 'vocab-level-tag';
    lvlTag.setAttribute('data-lvl', lvlKey);
    lvlTag.textContent = lvlKey;

    const lvlText = document.createElement('span');
    lvlText.textContent = lvl.label;

    labelGroup.append(lvlTag, lvlText);

    const statsText = document.createElement('span');
    statsText.className = 'vocab-level-stats';
    statsText.textContent = `${lvl.practicedCount} ข้อ (แม่นยำ ${lvl.accuracy}%)`;

    header.append(labelGroup, statsText);

    const track = document.createElement('div');
    track.className = 'vocab-bar-track';
    track.setAttribute('aria-hidden', 'true');

    const fill = document.createElement('div');
    fill.className = `vocab-bar-fill vocab-bar-fill--${lvlKey.toLowerCase()}`;
    fill.style.width = `${percentOfMax}%`;
    track.appendChild(fill);

    item.append(header, track);
    vocabLevelsContainer.appendChild(item);
  }

  // 4.1 Render Favorited Words (XSS-safe DOM)
  if (reportFavContainer && reportFavCount) {
    const favIds = student.favoriteVocab || [];
    const favItems = getFavoriteVocabItems(favIds);
    reportFavCount.textContent = `${favItems.length} คำ`;
    reportFavContainer.replaceChildren();

    if (favItems.length === 0) {
      const emptyEl = document.createElement('span');
      emptyEl.className = 'insight-empty';
      emptyEl.textContent = 'ผู้เรียนยังไม่ได้กดบันทึกคำศัพท์ใดเป็นพิเศษ';
      reportFavContainer.appendChild(emptyEl);
    } else {
      for (const item of favItems) {
        const chip = document.createElement('span');
        chip.className = 'admin-fav-word-chip';

        const wordStrong = document.createElement('strong');
        wordStrong.textContent = item.word || '';

        const thaiSpan = document.createElement('span');
        thaiSpan.className = 'admin-fav-thai';
        thaiSpan.textContent = `(${item.thai || ''})`;

        const lvlSpan = document.createElement('span');
        lvlSpan.className = 'admin-fav-lvl';
        lvlSpan.setAttribute('data-lvl', item.level || '');
        lvlSpan.textContent = item.level || '';

        chip.append(wordStrong, thaiSpan, lvlSpan);
        reportFavContainer.appendChild(chip);
      }
    }
  }

  // 5. Render Strengths & Weaknesses (XSS-safe DOM)
  strengthTagsContainer.replaceChildren();
  if (currentStrengthsAndWeaknesses.strengths.length === 0) {
    const emptyStrength = document.createElement('span');
    emptyStrength.className = 'insight-empty';
    emptyStrength.style.color = '#166534';
    emptyStrength.textContent = 'ยังไม่มีข้อมูลจุดเด่น (ฝึกฝนเพิ่มขึ้นเพื่อปลดล็อก)';
    strengthTagsContainer.appendChild(emptyStrength);
  } else {
    for (const item of currentStrengthsAndWeaknesses.strengths) {
      const tag = document.createElement('span');
      tag.className = 'insight-tag';
      tag.textContent = `✓ ${item.label} (${item.accuracy}%)`;
      strengthTagsContainer.appendChild(tag);
    }
  }

  weaknessTagsContainer.replaceChildren();
  if (currentStrengthsAndWeaknesses.weaknesses.length === 0) {
    const emptyWeakness = document.createElement('span');
    emptyWeakness.className = 'insight-empty';
    emptyWeakness.style.color = '#92400e';
    emptyWeakness.textContent = 'ยอดเยี่ยมมาก! ไม่มีหัวข้อที่ทำผิดซ้ำ';
    weaknessTagsContainer.appendChild(emptyWeakness);
  } else {
    for (const item of currentStrengthsAndWeaknesses.weaknesses) {
      const tag = document.createElement('span');
      tag.className = 'insight-tag';
      tag.textContent = `! ${item.label} (ผิด ${item.wrongs} ครั้ง)`;
      weaknessTagsContainer.appendChild(tag);
    }
  }

  // 6. Render Stage Repetitions Table
  renderStageTable();

  // 7. Setup Teacher Presets
  const chips = document.querySelectorAll('.preset-chip');
  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const text = chip.getAttribute('data-preset') || '';
      teacherNoteInput.value = text;
      teacherNoteInput.focus();
    });
  });
}

function renderStageTable() {
  stageRowsTbody.replaceChildren();

  const filtered = allStageRepetitions.filter((st) => {
    if (activeFilter === 'all') return true;
    if (['grammar', 'vocab', 'dialogue'].includes(activeFilter)) {
      return st.skill === activeFilter;
    }
    if (['A1', 'A2', 'B1', 'B2'].includes(activeFilter)) {
      return st.level === activeFilter;
    }
    return true;
  });

  if (filtered.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.style.textAlign = 'center';
    td.style.color = 'var(--color-muted)';
    td.style.padding = '20px';
    td.textContent = 'ไม่มีข้อมูลด่านในหมวดหมู่นี้';
    tr.appendChild(td);
    stageRowsTbody.appendChild(tr);
    return;
  }

  for (const item of filtered) {
    const tr = document.createElement('tr');

    const badgeClass = {
      mastered: 'stage-badge-mastered',
      passed: 'stage-badge-passed',
      practicing: 'stage-badge-practicing',
      unplayed: 'stage-badge-unplayed',
    }[item.status] || 'stage-badge-unplayed';

    const starsDisplay = '⭐'.repeat(item.bestStars) || '—';
    const scoreDisplay = item.bestScore > 0 ? `${Math.round(item.bestScore * 100)}%` : '0%';

    const tdTitle = document.createElement('td');
    const titleStrong = document.createElement('strong');
    titleStrong.style.color = '#0f172a';
    titleStrong.textContent = item.title || '';
    tdTitle.appendChild(titleStrong);

    const tdSkill = document.createElement('td');
    const skillPill = document.createElement('span');
    skillPill.className = 'stage-skill-pill';
    skillPill.textContent = `${item.skill || ''} • ${item.level || ''}`;
    tdSkill.appendChild(skillPill);

    const tdPlayed = document.createElement('td');
    tdPlayed.style.textAlign = 'center';
    tdPlayed.style.fontWeight = '600';
    tdPlayed.textContent = item.attemptCount > 0 ? `${item.attemptCount} ครั้ง` : '—';

    const tdCleared = document.createElement('td');
    tdCleared.style.textAlign = 'center';
    tdCleared.style.color = '#059669';
    tdCleared.style.fontWeight = '600';
    tdCleared.textContent = item.clearCount > 0 ? `${item.clearCount} ครั้ง` : '—';

    const tdScore = document.createElement('td');
    tdScore.style.textAlign = 'center';
    const scoreSpan = document.createElement('span');
    scoreSpan.textContent = scoreDisplay;
    const starsSpan = document.createElement('span');
    starsSpan.style.marginLeft = '4px';
    starsSpan.style.fontSize = '0.8125rem';
    starsSpan.textContent = starsDisplay;
    tdScore.append(scoreSpan, starsSpan);

    const tdStatus = document.createElement('td');
    const statusBadge = document.createElement('span');
    statusBadge.className = badgeClass;
    statusBadge.textContent = item.statusLabel || '';
    tdStatus.appendChild(statusBadge);

    tr.append(tdTitle, tdSkill, tdPlayed, tdCleared, tdScore, tdStatus);
    stageRowsTbody.appendChild(tr);
  }
}

// Stage Table Filters
stagesFilterBar?.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  stagesFilterBar.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  activeFilter = btn.getAttribute('data-filter') || btn.getAttribute('data-level') || 'all';
  renderStageTable();
});

// Action: Save as Image (PNG)
btnSaveImage?.addEventListener('click', async () => {
  const reportCard = document.getElementById('report-card');
  if (!reportCard) return;

  const originalText = btnSaveImage.textContent;
  btnSaveImage.disabled = true;
  btnSaveImage.textContent = '⏳ กำลังประมวลผลรูปภาพ...';

  try {
    const canvas = await html2canvas(reportCard, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    });

    const link = document.createElement('a');
    const name = currentStudent?.callName || currentStudent?.nickname || 'student';
    link.download = `pik-a-class-report-${name}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToolbarFeedback('✅ บันทึกรูปภาพรายงานผลเรียบร้อยแล้ว');
  } catch (err) {
    console.error('Error generating image:', err);
    showToolbarFeedback('⚠️ ไม่สามารถสร้างรูปภาพอัตโนมัติได้ กรุณาลองกด พิมพ์ / PDF แทน');
  } finally {
    btnSaveImage.disabled = false;
    btnSaveImage.textContent = originalText;
  }
});

// Action: Copy LINE Text
btnCopyLine?.addEventListener('click', async () => {
  if (!currentStudent || !currentOverview) return;

  const text = formatLineSummary({
    student: currentStudent,
    overview: currentOverview,
    vocabStats: currentVocabStats,
    strengthsAndWeaknesses: currentStrengthsAndWeaknesses,
    teacherNote: teacherNoteInput.value,
  });

  try {
    await navigator.clipboard.writeText(text);
    const originalText = btnCopyLine.textContent;
    btnCopyLine.textContent = '✅ คัดลอกสำเร็จ!';
    showToolbarFeedback('✅ คัดลอกสรุปรายงานสำหรับส่ง LINE เรียบร้อยแล้ว');
    setTimeout(() => {
      btnCopyLine.textContent = originalText;
    }, 2000);
  } catch (err) {
    console.error('Clipboard write failed:', err);
    showToolbarFeedback('⚠️ เบราว์เซอร์ไม่อนุญาตคัดลอกอัตโนมัติ กรุณาตรวจสอบสิทธิ์ Clipboard');
  }
});

// Action: Print
btnPrint?.addEventListener('click', () => {
  window.print();
});
