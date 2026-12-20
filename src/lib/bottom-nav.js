// Mobile Bottom Navigation Bar — ให้ทั้งเว็บสลับโหมดด้วยนิ้วโป้งได้เหมือนแอปมือถือแท้ๆ

const NAV_ITEMS = [
  { key: 'home', icon: '🏠', label: 'หน้าหลัก', path: 'dashboard.html' },
  { key: 'learn', icon: '🚀', label: 'ตะลุยด่าน', path: 'learn/index.html' },
  { key: 'cafe', icon: '☕', label: 'คาเฟ่', path: 'vocab/cafe.html' },
  { key: 'vocab', icon: '🗂️', label: 'คำศัพท์', path: 'vocab/index.html' },
  { key: 'profile', icon: '🐰', label: 'โปรไฟล์', path: 'profile.html' },
];

function detectActiveKey(pathname) {
  if (/\/vocab\/cafe\.html/.test(pathname)) return 'cafe';
  if (/\/vocab\//.test(pathname)) return 'vocab';
  if (/\/learn\//.test(pathname)) return 'learn';
  if (/\/profile\.html/.test(pathname)) return 'profile';
  if (/\/dashboard\.html/.test(pathname)) return 'home';
  return '';
}

export function initBottomNav() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('mobile-bottom-nav')) return;

  const pathname = window.location.pathname || '';
  // ไม่แสดงบนหน้า login / onboarding / admin / หน้าเล่นด่าน
  if (/\/(login|onboarding|admin\/|learn\/play)/.test(pathname)) return;

  const base = import.meta.env?.BASE_URL || '/pik-a-class/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const activeKey = detectActiveKey(pathname);

  const nav = document.createElement('nav');
  nav.id = 'mobile-bottom-nav';
  nav.className = 'mobile-bottom-nav';
  nav.setAttribute('aria-label', 'เมนูหลัก');

  for (const item of NAV_ITEMS) {
    const a = document.createElement('a');
    a.href = `${cleanBase}${item.path}`;
    a.className = `bottom-nav-item${item.key === activeKey ? ' active' : ''}`;
    if (item.key === activeKey) a.setAttribute('aria-current', 'page');

    const icon = document.createElement('span');
    icon.className = 'bottom-nav-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = item.icon;

    const lbl = document.createElement('span');
    lbl.className = 'bottom-nav-label';
    lbl.textContent = item.label;

    a.append(icon, lbl);
    nav.appendChild(a);
  }

  document.body.appendChild(nav);
  document.body.classList.add('has-bottom-nav');
}
