import { collection, getDocs, getCountFromServer } from 'firebase/firestore';
import { requireAdmin } from '../lib/auth-guard.js';
import { renderAdminNav } from '../lib/admin-nav.js';
import { buildQuery, contentLibraryConstraints } from '../lib/queries.js';
import { db } from '../lib/firebase.js';
import { showPageError } from '../lib/page-error.js';
import { fetchPlatformStats } from '../lib/student-report-io.js';
import { fetchStudents } from '../lib/admin-users-io.js';
import {
  calculateTierStats,
  getTopCafeLearners,
  getRecentStudents,
  getAtRiskStudents,
  filterStudentsForDashboard,
  buildStudentsCsv,
} from '../lib/macro-dashboard.js';

renderAdminNav(document.getElementById('admin-nav'), 'admin/index.html', import.meta.env.BASE_URL);

let allStudents = [];

const filterQueryEl = document.getElementById('student-filter-query');
const filterTierEl = document.getElementById('student-filter-tier');
const filterGradeEl = document.getElementById('student-filter-grade');
const exportCsvBtn = document.getElementById('btn-export-csv');

async function fetchReviews(firestore) {
  try {
    const snap = await getDocs(collection(firestore, 'reviews'));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('Could not fetch reviews:', err);
    return [];
  }
}

function createEmptyRow(colspan, message) {
  const tr = document.createElement('tr');
  const td = document.createElement('td');
  td.colSpan = colspan;
  td.className = 'admin-cell-empty';
  td.textContent = message;
  tr.appendChild(td);
  return tr;
}

function createTierBadge(tier) {
  const badge = document.createElement('span');
  const isFull = tier === 'full';
  badge.className = isFull ? 'badge-tier-full' : 'badge-tier-free';
  badge.textContent = isFull ? 'Full' : 'Free';
  return badge;
}

function createReportLink(uid) {
  const link = document.createElement('a');
  link.href = `./student-report.html?uid=${encodeURIComponent(uid || '')}`;
  link.className = 'admin-table-action-link';
  link.textContent = 'ดูรายงาน ➔';
  return link;
}

requireAdmin(async (firebaseUser) => {
  const welcomeEl = document.getElementById('admin-welcome');
  if (welcomeEl) {
    welcomeEl.textContent = `เข้าสู่ระบบในฐานะผู้ดูแล: ${firebaseUser.email || ''}`;
  }

  try {
    const [pendingSnap, platformStats, students, reviews] = await Promise.all([
      getCountFromServer(buildQuery(db, 'exercises', contentLibraryConstraints({ reviewStatus: 'draft' }))),
      fetchPlatformStats(db),
      fetchStudents(db),
      fetchReviews(db),
    ]);

    allStudents = Array.isArray(students) ? students : [];

    // 1. User & Tier Health
    const { total, full, free, fullPercent } = calculateTierStats(allStudents);
    const summaryStudentsEl = document.getElementById('summary-students');
    const summaryTierFullEl = document.getElementById('summary-tier-full');
    const summaryTierFreeEl = document.getElementById('summary-tier-free');
    const tierRatioPercentEl = document.getElementById('tier-ratio-percent');
    const tierBarFullEl = document.getElementById('tier-bar-full');
    const tierBarFreeEl = document.getElementById('tier-bar-free');

    if (summaryStudentsEl) summaryStudentsEl.textContent = `${total.toLocaleString()} คน`;
    if (summaryTierFullEl) summaryTierFullEl.textContent = `${full.toLocaleString()} คน`;
    if (summaryTierFreeEl) summaryTierFreeEl.textContent = `${free.toLocaleString()} คน`;
    if (tierRatioPercentEl) tierRatioPercentEl.textContent = `${fullPercent}% (${full}/${total})`;
    if (tierBarFullEl) tierBarFullEl.style.width = `${fullPercent}%`;
    if (tierBarFreeEl) tierBarFreeEl.style.width = `${100 - fullPercent}%`;

    // 2. Global Learning Stats
    const totalQuestionsEl = document.getElementById('summary-total-questions');
    const totalSessionsEl = document.getElementById('summary-total-sessions');
    const totalStarsEl = document.getElementById('summary-total-stars');
    const totalClearsEl = document.getElementById('summary-total-clears');

    if (totalQuestionsEl) totalQuestionsEl.textContent = `${platformStats.totalQuestionsAnsweredPlatform.toLocaleString()} ข้อ`;
    if (totalSessionsEl) totalSessionsEl.textContent = `${platformStats.totalStagePlaysPlatform.toLocaleString()} ครั้ง`;
    if (totalStarsEl) totalStarsEl.textContent = `${platformStats.totalStarsPlatform.toLocaleString()} ดวง`;
    if (totalClearsEl) totalClearsEl.textContent = `${platformStats.stageClearCount.toLocaleString()} ครั้ง`;

    // 3. CEFR Breakdown & Proportional Visual Bars
    const pendingEl = document.getElementById('summary-pending-content');
    const contentReadyEl = document.getElementById('summary-content-ready');
    if (pendingEl) pendingEl.textContent = `${pendingSnap.data().count.toLocaleString()} ข้อ`;
    if (contentReadyEl) {
      contentReadyEl.textContent = `${platformStats.publishedStagesCount} ด่าน (${platformStats.publishedExercisesCount} ข้อ)`;
    }

    const clearsByLevel = platformStats.clearsByLevel || { A1: 0, A2: 0, B1: 0, B2: 0 };
    const cefrCounts = {
      A1: clearsByLevel.A1 || 0,
      A2: clearsByLevel.A2 || 0,
      B1: clearsByLevel.B1 || 0,
      B2: clearsByLevel.B2 || 0,
    };
    const maxCefrClears = Math.max(1, cefrCounts.A1, cefrCounts.A2, cefrCounts.B1, cefrCounts.B2);

    for (const lvl of ['A1', 'A2', 'B1', 'B2']) {
      const lower = lvl.toLowerCase();
      const countEl = document.getElementById(`cefr-${lower}-clears`);
      const barEl = document.getElementById(`cefr-${lower}-bar`);
      if (countEl) countEl.textContent = cefrCounts[lvl].toLocaleString();
      if (barEl) {
        const pct = cefrCounts[lvl] > 0 ? Math.max(8, Math.round((cefrCounts[lvl] / maxCefrClears) * 100)) : 0;
        barEl.style.width = `${pct}%`;
      }
    }

    // 4. At-Risk / Needs Follow-up Student Spotlight
    renderAtRiskSpotlight(allStudents);

    // 5. Animal Cafe Leaderboard (Top 5)
    renderCafeLeaderboard(allStudents);

    // 6. Populate Grade Filter & Render Filterable Students
    populateGradeFilter(allStudents);
    applyStudentFilters();

    // 7. Student Reviews & Feedback
    renderReviews(reviews);
  } catch (error) {
    console.error(error);
    showPageError('โหลดข้อมูลภาพรวมไม่สำเร็จ กรุณาลองรีเฟรชหน้าอีกครั้ง');
  }
});

function populateGradeFilter(students) {
  if (!filterGradeEl) return;
  const grades = [...new Set(students.map((s) => (s.grade || '').trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'th'),
  );
  const currentVal = filterGradeEl.value;
  filterGradeEl.replaceChildren();

  const allOpt = document.createElement('option');
  allOpt.value = 'all';
  allOpt.textContent = 'ทุกชั้น';
  filterGradeEl.appendChild(allOpt);

  for (const grade of grades) {
    const opt = document.createElement('option');
    opt.value = grade;
    opt.textContent = grade;
    filterGradeEl.appendChild(opt);
  }

  if (grades.includes(currentVal)) {
    filterGradeEl.value = currentVal;
  }
}

function getCurrentFilterState() {
  return {
    tier: filterTierEl?.value || 'all',
    grade: filterGradeEl?.value || 'all',
    query: filterQueryEl?.value || '',
  };
}

function applyStudentFilters() {
  const filters = getCurrentFilterState();
  const filtered = filterStudentsForDashboard(allStudents, filters);
  const isFiltering = filters.tier !== 'all' || filters.grade !== 'all' || filters.query.trim() !== '';
  const displayList = isFiltering ? filtered.slice(0, 20) : getRecentStudents(filtered, 5);

  const metaEl = document.getElementById('filtered-students-meta');
  if (metaEl) {
    if (isFiltering) {
      metaEl.textContent = `พบ ${filtered.length.toLocaleString()} คน (แสดงสูงสุด ${displayList.length} คน)`;
    } else {
      metaEl.textContent = `แสดง 5 คนล่าสุด จากทั้งหมด ${allStudents.length.toLocaleString()} คน`;
    }
  }

  if (exportCsvBtn) {
    exportCsvBtn.disabled = filtered.length === 0;
  }

  renderRecentStudents(displayList, isFiltering);
}

filterQueryEl?.addEventListener('input', applyStudentFilters);
filterTierEl?.addEventListener('change', applyStudentFilters);
filterGradeEl?.addEventListener('change', applyStudentFilters);

exportCsvBtn?.addEventListener('click', () => {
  const filtered = filterStudentsForDashboard(allStudents, getCurrentFilterState());
  if (filtered.length === 0) return;

  const csv = buildStudentsCsv(filtered);
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `pik-a-class-students-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

function renderAtRiskSpotlight(students) {
  const listEl = document.getElementById('at-risk-list');
  const countEl = document.getElementById('at-risk-count');
  if (!listEl) return;

  listEl.replaceChildren();
  const atRisk = getAtRiskStudents(students, Date.now());

  if (countEl) {
    countEl.textContent = atRisk.length > 0 ? `${atRisk.length} คนที่ควรติดตาม` : '0 คน (ดูแลครบทุกคน)';
  }

  if (atRisk.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'spotlight-empty';
    empty.textContent = 'ยอดเยี่ยม! ผู้เรียนทุกคนเข้าฝึกอย่างต่อเนื่องใน 7 วันที่ผ่านมา 🌟';
    listEl.appendChild(empty);
    return;
  }

  for (const s of atRisk.slice(0, 6)) {
    const card = document.createElement('div');
    card.className = `spotlight-item ${s.riskLevel === 'high' ? 'spotlight-item--high' : ''}`;

    const info = document.createElement('div');
    info.className = 'spotlight-item-info';

    const nameRow = document.createElement('div');
    nameRow.className = 'spotlight-item-name';
    const nameText = document.createElement('span');
    nameText.textContent = s.callName || s.nickname || s.fullName || 'ผู้เรียน';
    nameRow.appendChild(nameText);
    nameRow.appendChild(createTierBadge(s.tier));

    const meta = document.createElement('div');
    meta.className = 'spotlight-item-meta';
    meta.textContent = [s.grade, s.school].filter(Boolean).join(' • ') || 'ยังไม่ได้ระบุชั้น/โรงเรียน';

    const reasons = document.createElement('div');
    reasons.className = 'spotlight-reasons';
    for (const reason of s.riskReasons) {
      const pill = document.createElement('span');
      pill.className = 'risk-pill';
      pill.textContent = reason;
      reasons.appendChild(pill);
    }

    info.appendChild(nameRow);
    info.appendChild(meta);
    info.appendChild(reasons);

    const uid = s.id || s.uid || '';
    const actionLink = createReportLink(uid);

    card.appendChild(info);
    card.appendChild(actionLink);
    listEl.appendChild(card);
  }
}

function renderCafeLeaderboard(students) {
  const tbody = document.getElementById('cafe-leaderboard-rows');
  if (!tbody) return;
  tbody.replaceChildren();

  const topLearners = getTopCafeLearners(students, 5);

  if (topLearners.length === 0) {
    tbody.appendChild(createEmptyRow(5, 'ยังไม่มีข้อมูลการเล่น Animal Cafe ในระบบ'));
    return;
  }

  const medals = ['🥇', '🥈', '🥉', '4', '5'];
  topLearners.forEach((player, idx) => {
    const tr = document.createElement('tr');
    const name = player.nickname || player.fullName || 'ผู้เรียน';
    const grade = player.grade || '—';
    const score = (player.speedCafeStats?.highScore || 0).toLocaleString();
    const combo = player.speedCafeStats?.maxCombo ? `${player.speedCafeStats.maxCombo}x` : '—';

    const tdRank = document.createElement('td');
    tdRank.style.textAlign = 'center';
    tdRank.style.fontSize = '1.125rem';
    tdRank.textContent = medals[idx] || String(idx + 1);

    const tdName = document.createElement('td');
    const strong = document.createElement('strong');
    strong.style.color = '#0f172a';
    strong.textContent = name;
    tdName.appendChild(strong);
    if (player.fullName && player.fullName !== player.nickname) {
      const sub = document.createElement('div');
      sub.className = 'admin-cell-sub';
      sub.textContent = player.fullName;
      tdName.appendChild(sub);
    }

    const tdGrade = document.createElement('td');
    tdGrade.style.fontSize = '0.8125rem';
    tdGrade.style.color = '#475569';
    tdGrade.textContent = grade;

    const tdScore = document.createElement('td');
    tdScore.style.textAlign = 'right';
    tdScore.style.fontWeight = '700';
    tdScore.style.color = '#b45309';
    tdScore.textContent = `🪙 ${score}`;

    const tdCombo = document.createElement('td');
    tdCombo.style.textAlign = 'right';
    tdCombo.style.fontWeight = '600';
    tdCombo.style.color = '#059669';
    tdCombo.textContent = `⚡ ${combo}`;

    tr.append(tdRank, tdName, tdGrade, tdScore, tdCombo);
    tbody.appendChild(tr);
  });
}

function renderRecentStudents(studentsList, isFiltering = false) {
  const tbody = document.getElementById('recent-students-rows');
  if (!tbody) return;
  tbody.replaceChildren();

  if (!studentsList || studentsList.length === 0) {
    const emptyMsg = isFiltering
      ? 'ไม่พบผู้เรียนที่ตรงกับตัวกรองที่เลือก'
      : 'ยังไม่มีนักเรียนลงทะเบียนในระบบ';
    tbody.appendChild(createEmptyRow(4, emptyMsg));
    return;
  }

  for (const s of studentsList) {
    const tr = document.createElement('tr');
    const name = s.nickname || s.fullName || 'ผู้เรียน';
    const schoolInfo = [s.grade, s.school].filter(Boolean).join(' • ') || '—';
    const uid = s.id || s.uid || '';

    const tdName = document.createElement('td');
    const strong = document.createElement('strong');
    strong.style.color = '#0f172a';
    strong.textContent = name;
    tdName.appendChild(strong);
    if (s.fullName && s.fullName !== s.nickname) {
      const sub = document.createElement('div');
      sub.className = 'admin-cell-sub';
      sub.textContent = s.fullName;
      tdName.appendChild(sub);
    }

    const tdSchool = document.createElement('td');
    tdSchool.style.fontSize = '0.8125rem';
    tdSchool.style.color = '#475569';
    tdSchool.textContent = schoolInfo;

    const tdTier = document.createElement('td');
    tdTier.appendChild(createTierBadge(s.tier));

    const tdAction = document.createElement('td');
    tdAction.appendChild(createReportLink(uid));

    tr.append(tdName, tdSchool, tdTier, tdAction);
    tbody.appendChild(tr);
  }
}

function renderReviews(reviews) {
  const tbody = document.getElementById('reviews-table-rows');
  const avgRatingEl = document.getElementById('review-avg-rating');
  const totalCountEl = document.getElementById('review-total-count');
  if (!tbody) return;

  tbody.replaceChildren();

  if (!reviews || reviews.length === 0) {
    if (avgRatingEl) avgRatingEl.textContent = '★ —';
    if (totalCountEl) totalCountEl.textContent = '(0 รีวิว)';
    tbody.appendChild(createEmptyRow(5, 'ยังไม่มีข้อเสนอแนะหรือรีวิวจากผู้เรียนในระบบ'));
    return;
  }

  const sorted = [...reviews].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const totalRating = sorted.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
  const avg = (totalRating / sorted.length).toFixed(1);

  if (avgRatingEl) avgRatingEl.textContent = `★ ${avg} / 5.0`;
  if (totalCountEl) totalCountEl.textContent = `(${sorted.length} รีวิว)`;

  for (const r of sorted) {
    const tr = document.createElement('tr');
    const stars = '⭐'.repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)));
    const author = r.authorName || 'ผู้เรียน';
    const comment = r.comment || '';
    const clears = r.clearedCount != null ? `${r.clearedCount} ด่าน` : '—';
    const date = r.createdAt
      ? new Date(r.createdAt).toLocaleDateString('th-TH', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '—';

    const tdAuthor = document.createElement('td');
    const strong = document.createElement('strong');
    strong.style.color = '#0f172a';
    strong.textContent = author;
    tdAuthor.appendChild(strong);

    const tdStars = document.createElement('td');
    tdStars.className = 'admin-review-stars';
    tdStars.textContent = stars;

    const tdComment = document.createElement('td');
    tdComment.className = 'admin-review-comment';
    tdComment.textContent = comment;

    const tdClears = document.createElement('td');
    tdClears.style.textAlign = 'center';
    tdClears.style.fontSize = '0.8125rem';
    tdClears.style.color = '#475569';
    tdClears.textContent = clears;

    const tdDate = document.createElement('td');
    tdDate.className = 'admin-review-date';
    tdDate.textContent = date;

    tr.append(tdAuthor, tdStars, tdComment, tdClears, tdDate);
    tbody.appendChild(tr);
  }
}
