// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  MOBILE_NAV_ITEMS,
  DESKTOP_NAV_ITEMS,
  detectActiveKey,
  isNavHiddenPath,
  initBottomNav,
} from './bottom-nav.js';

function setPath(path) {
  window.history.replaceState(null, '', path);
}

describe('bottom-nav', () => {
  beforeEach(() => {
    document.body.className = '';
    document.body.innerHTML = `
      <header class="app-header">
        <div class="app-header-inner">
          <a class="app-brand" href="/pik-a-class/dashboard.html">Pik a Class</a>
          <div class="app-user-actions">
            <span id="user-pill">Student</span>
          </div>
        </div>
      </header>
    `;
  });

  it('detects active keys across all supported learner routes', () => {
    expect(detectActiveKey('/pik-a-class/dashboard.html')).toBe('home');
    expect(detectActiveKey('/pik-a-class/learn/index.html')).toBe('learn');
    expect(detectActiveKey('/pik-a-class/learn/path.html')).toBe('learn');
    expect(detectActiveKey('/pik-a-class/vocab/cafe.html')).toBe('cafe');
    expect(detectActiveKey('/pik-a-class/vocab/index.html')).toBe('vocab');
    expect(detectActiveKey('/pik-a-class/handbook.html')).toBe('handbook');
    expect(detectActiveKey('/pik-a-class/profile.html')).toBe('profile');
    expect(detectActiveKey('/pik-a-class/unknown.html')).toBe('');
  });

  it('handles trailing slashes and query strings consistently', () => {
    expect(detectActiveKey('/pik-a-class/vocab/')).toBe('vocab');
    expect(detectActiveKey('/pik-a-class/vocab/cafe/')).toBe('cafe');
    expect(detectActiveKey('/pik-a-class/learn/')).toBe('learn');
    expect(detectActiveKey('/pik-a-class/dashboard/')).toBe('home');
    expect(detectActiveKey('/pik-a-class/handbook/')).toBe('handbook');
    expect(detectActiveKey('/pik-a-class/profile/')).toBe('profile');

    expect(detectActiveKey('/pik-a-class/vocab/cafe.html?open=shop')).toBe('cafe');
    expect(detectActiveKey('/pik-a-class/vocab/index.html?level=A1')).toBe('vocab');
    expect(detectActiveKey('/pik-a-class/dashboard.html?from=login')).toBe('home');
    expect(detectActiveKey('/pik-a-class/handbook.html?level=A2')).toBe('handbook');
  });

  it('identifies hidden routes accurately', () => {
    expect(isNavHiddenPath('/pik-a-class/login.html')).toBe(true);
    expect(isNavHiddenPath('/pik-a-class/onboarding.html')).toBe(true);
    expect(isNavHiddenPath('/pik-a-class/admin/index.html')).toBe(true);
    expect(isNavHiddenPath('/pik-a-class/admin')).toBe(true);
    expect(isNavHiddenPath('/pik-a-class/learn/play.html')).toBe(true);
    expect(isNavHiddenPath('/pik-a-class/404.html')).toBe(true);
    expect(isNavHiddenPath('/pik-a-class/dashboard.html')).toBe(false);
    expect(isNavHiddenPath('/pik-a-class/handbook.html')).toBe(false);
  });

  it('mounts mobile bottom nav safely even when .app-header-inner is missing', () => {
    document.body.innerHTML = '<main>No header</main>';
    setPath('/pik-a-class/dashboard.html');
    expect(() => initBottomNav()).not.toThrow();
    expect(document.querySelector('.app-nav-links')).toBeNull();
    expect(document.getElementById('mobile-bottom-nav')).not.toBeNull();
    expect(document.body.classList.contains('has-bottom-nav')).toBe(true);
  });

  it('populates both desktop .app-nav-links and mobile #mobile-bottom-nav with aria-current', () => {
    setPath('/pik-a-class/vocab/cafe.html');
    initBottomNav();

    const desktopLinks = [...document.querySelectorAll('.app-header-inner .app-nav-links .app-nav-link')];
    expect(desktopLinks).toHaveLength(DESKTOP_NAV_ITEMS.length);

    const desktopCurrent = document.querySelector('.app-nav-links a[aria-current="page"]');
    expect(desktopCurrent?.dataset.navKey).toBe('cafe');

    const mobileNav = document.getElementById('mobile-bottom-nav');
    expect(mobileNav).not.toBeNull();
    expect(document.body.classList.contains('has-bottom-nav')).toBe(true);

    const mobileLinks = [...mobileNav.querySelectorAll('.bottom-nav-item')];
    expect(mobileLinks).toHaveLength(MOBILE_NAV_ITEMS.length);
    const mobileCurrent = mobileNav.querySelector('a[aria-current="page"]');
    expect(mobileCurrent?.dataset.navKey).toBe('cafe');
  });

  it('highlights handbook in desktop nav while still mounting mobile bottom nav', () => {
    setPath('/pik-a-class/handbook.html');
    initBottomNav();

    const desktopCurrent = document.querySelector('.app-nav-links a[aria-current="page"]');
    expect(desktopCurrent?.dataset.navKey).toBe('handbook');
    expect(document.getElementById('mobile-bottom-nav')).not.toBeNull();
    expect(document.querySelector('#mobile-bottom-nav a[aria-current="page"]')).toBeNull();
  });

  it('does not render navigation bars on hidden pages and is idempotent', () => {
    setPath('/pik-a-class/learn/play.html');
    initBottomNav();
    expect(document.getElementById('mobile-bottom-nav')).toBeNull();
    expect(document.querySelector('.app-nav-links')).toBeNull();
    expect(document.body.classList.contains('has-bottom-nav')).toBe(false);

    setPath('/pik-a-class/profile.html');
    initBottomNav();
    initBottomNav();
    expect(document.querySelectorAll('#mobile-bottom-nav')).toHaveLength(1);
    expect(document.querySelectorAll('.app-nav-links')).toHaveLength(1);
    expect(document.querySelector('.app-nav-links a[aria-current="page"]')?.dataset.navKey).toBe('profile');
    expect(document.querySelector('#mobile-bottom-nav a[aria-current="page"]')?.dataset.navKey).toBe('profile');
  });
});
