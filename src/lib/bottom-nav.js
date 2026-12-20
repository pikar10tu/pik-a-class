// Unified Navigation Shell — แถบนำทางบนเดสก์ท็อป (.app-nav-links) และแถบเมนูด้านล่างบนมือถือ (#mobile-bottom-nav)

export const MOBILE_NAV_ITEMS = [
  { key: 'home', icon: '🏠', label: 'หน้าหลัก', path: 'dashboard.html' },
  { key: 'learn', icon: '🚀', label: 'ตะลุยด่าน', path: 'learn/index.html' },
  { key: 'cafe', icon: '☕', label: 'คาเฟ่', path: 'vocab/cafe.html' },
  { key: 'vocab', icon: '🗂️', label: 'คำศัพท์', path: 'vocab/index.html' },
  { key: 'profile', icon: '🐰', label: 'โปรไฟล์', path: 'profile.html' },
];

export const DESKTOP_NAV_ITEMS = [
  { key: 'home', icon: '🏠', label: 'หน้าหลัก', path: 'dashboard.html' },
  { key: 'learn', icon: '🚀', label: 'ตะลุยด่าน', path: 'learn/index.html' },
  { key: 'cafe', icon: '☕', label: 'คาเฟ่', path: 'vocab/cafe.html' },
  { key: 'handbook', icon: '📖', label: 'ไวยากรณ์', path: 'handbook.html' },
  { key: 'vocab', icon: '🗂️', label: 'คำศัพท์', path: 'vocab/index.html' },
  { key: 'profile', icon: '🐰', label: 'โปรไฟล์', path: 'profile.html' },
];

export function detectActiveKey(pathname = '') {
  const cleanPath = String(pathname || '').split(/[?#]/)[0];
  if (/\/vocab\/cafe(\.html)?(\/|$)/.test(cleanPath)) return 'cafe';
  if (/\/vocab\//.test(cleanPath)) return 'vocab';
  if (/\/learn\//.test(cleanPath)) return 'learn';
  if (/\/handbook(\.html)?(\/|$)/.test(cleanPath)) return 'handbook';
  if (/\/profile(\.html)?(\/|$)/.test(cleanPath)) return 'profile';
  if (/\/dashboard(\.html)?(\/|$)/.test(cleanPath)) return 'home';
  return '';
}

export function isNavHiddenPath(pathname = '') {
  const cleanPath = String(pathname || '').split(/[?#]/)[0];
  return /\/(login|onboarding|admin|learn\/play|404)(?:\.html|\/|$)/.test(cleanPath);
}

function buildDesktopNav(cleanBase, activeKey) {
  const nav = document.createElement('nav');
  nav.className = 'app-nav-links';
  nav.setAttribute('aria-label', 'เมนูนำทางหลัก');

  for (const item of DESKTOP_NAV_ITEMS) {
    const a = document.createElement('a');
    a.href = `${cleanBase}${item.path}`;
    a.className = `app-nav-link${item.key === activeKey ? ' active' : ''}`;
    a.dataset.navKey = item.key;
    if (item.key === activeKey) a.setAttribute('aria-current', 'page');

    const icon = document.createElement('span');
    icon.className = 'app-nav-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = item.icon;

    const lbl = document.createElement('span');
    lbl.textContent = item.label;

    a.append(icon, lbl);
    nav.appendChild(a);
  }

  return nav;
}

function buildMobileBottomNav(cleanBase, activeKey) {
  const nav = document.createElement('nav');
  nav.id = 'mobile-bottom-nav';
  nav.className = 'mobile-bottom-nav';
  nav.setAttribute('aria-label', 'เมนูหลัก');

  for (const item of MOBILE_NAV_ITEMS) {
    const a = document.createElement('a');
    a.href = `${cleanBase}${item.path}`;
    a.className = `bottom-nav-item${item.key === activeKey ? ' active' : ''}`;
    a.dataset.navKey = item.key;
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

  return nav;
}

export function initBottomNav() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const pathname = window.location.pathname || '';
  if (isNavHiddenPath(pathname)) return;

  const base = import.meta.env?.BASE_URL || '/pik-a-class/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const activeKey = detectActiveKey(pathname);

  const headerInner = document.querySelector('.app-header-inner');
  if (headerInner && !headerInner.querySelector('.app-nav-links')) {
    const desktopNav = buildDesktopNav(cleanBase, activeKey);
    const userActions = headerInner.querySelector('.app-user-actions');
    if (userActions) {
      headerInner.insertBefore(desktopNav, userActions);
    } else {
      headerInner.appendChild(desktopNav);
    }
  }

  if (!document.getElementById('mobile-bottom-nav')) {
    const mobileNav = buildMobileBottomNav(cleanBase, activeKey);
    document.body.appendChild(mobileNav);
    document.body.classList.add('has-bottom-nav');
  }
}
