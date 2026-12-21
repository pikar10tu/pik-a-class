/**
 * PWA Update & Instant Navigation Manager
 * - ตรวจจับ Service Worker อัปเดตและแจ้งเตือนผู้ใช้ทันที
 * - ตรวจสอบการอัปเดตเมื่อสลับกลับเข้าแอพ (visibilitychange)
 * - เร่งความเร็วการเปิดหน้าถัดไป (Instant Navigation / Prefetching)
 */

let refreshing = false;
let initialized = false;

// หน้าที่ห้ามรีโหลดเอง: กำลังเล่นด่าน/เกมคาเฟ่ (ความคืบหน้าจะหาย) และหน้า admin/onboarding (ฟอร์มที่กรอกค้างจะหาย)
export function isBusy() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const visible = (id) => {
    const el = document.getElementById(id);
    return Boolean(el && !el.hidden);
  };
  if (visible('play-view') || visible('cafe-game-stage')) return true;
  return /\/(admin\/|onboarding)/.test(window.location.pathname || '');
}

// หลัง deploy ไฟล์ chunk เก่าจะหายจากเซิร์ฟเวอร์ หน้าที่เปิดค้างไว้จะโหลด dynamic import ไม่ขึ้น
// ให้รีโหลดหนึ่งครั้งเพื่อรับไฟล์ชุดใหม่ (กันวนลูปด้วย sessionStorage)
function handleStaleChunks() {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const key = 'pik_chunk_reload_at';
      const last = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - last < 30_000) return;
      sessionStorage.setItem(key, String(Date.now()));
    } catch {
      // sessionStorage ใช้ไม่ได้ (เช่น private mode บางแบบ) ก็ยังรีโหลดได้
    }
    event.preventDefault();
    window.location.reload();
  });
}

export function initPwaUpdate() {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;
  handleStaleChunks();
  if (!('serviceWorker' in navigator)) return;

  // ตอนติดตั้ง Service Worker ครั้งแรก clientsClaim จะทำให้ controllerchange ยิงด้วย
  // ทั้งที่ไม่ใช่เวอร์ชันใหม่ — รีโหลดเฉพาะกรณีที่มี SW ตัวเก่าคุมหน้าอยู่ก่อนแล้วเท่านั้น
  const hadController = Boolean(navigator.serviceWorker.controller);

  // 1. ตรวจสอบการอัปเดตทันทีเมื่อผู้ใช้สลับกลับเข้าแอพ (Resume from background)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      navigator.serviceWorker.ready.then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    }
  });

  // 2. ดักจับเมื่อมี Service Worker ตัวใหม่เข้าควบคุม (controllerchange)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing || !hadController) return;
    refreshing = true;

    // ถ้าไม่ได้ทำอะไรค้างอยู่ (เช่น อยู่หน้า Dashboard, Profile) ให้ reload ทันที
    if (!isBusy()) {
      window.location.reload();
    } else {
      showUpdateToast();
    }
  });

  // 3. ตรวจจับ Service Worker เมื่อโหลดเสร็จ + บังคับเช็กเวอร์ชันใหม่ทันทีเมื่อเปิดเว็บ
  navigator.serviceWorker.ready.then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      showUpdateToast();
    }
    if (typeof reg.update === 'function') {
      reg.update().catch(() => {});
    }
    reg.addEventListener('updatefound', () => {
      const newWorker = reg.installing;
      if (!newWorker) return;
      newWorker.addEventListener('statechange', () => {
        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
          showUpdateToast();
        }
      });
    });
  }).catch(() => {});
}

/**
 * แสดง Toast แจ้งเตือนเมื่อมีเวอร์ชันใหม่พร้อมใช้งาน
 */
function showUpdateToast() {
  if (typeof document === 'undefined' || !document.body) return;
  if (document.getElementById('pwa-update-toast')) return;

  const toast = document.createElement('div');
  toast.id = 'pwa-update-toast';
  toast.setAttribute('role', 'alert');

  const content = document.createElement('div');
  content.className = 'pwa-toast-content';

  const icon = document.createElement('span');
  icon.className = 'pwa-toast-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = '⚡';

  const text = document.createElement('span');
  text.className = 'pwa-toast-text';
  text.textContent = 'มีเวอร์ชันใหม่พร้อมใช้งาน!';

  content.append(icon, text);

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'pwa-toast-btn';
  refreshBtn.id = 'pwa-refresh-btn';
  refreshBtn.textContent = 'อัปเดตเลย';
  refreshBtn.addEventListener('click', () => {
    window.location.reload();
  });

  toast.append(content, refreshBtn);
  document.body.appendChild(toast);
}

/**
 * เพิ่มความลื่นไหลในการเปลี่ยนหน้า (Instant Navigation)
 * - ใส่ Speculation Rules API ให้เบราว์เซอร์ Prerender หน้าสำคัญล่วงหน้า
 * - Prefetch เมื่อผู้ใช้นิ้วแตะโดนปุ่มลิงก์ (Touchstart / Pointerdown)
 */
export function initInstantNavigation() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // 1. ใส่ Speculation Rules หากเบราว์เซอร์รองรับ
  if (
    typeof HTMLScriptElement !== 'undefined' &&
    HTMLScriptElement.supports &&
    HTMLScriptElement.supports('speculationrules')
  ) {
    const existing = document.getElementById('app-speculation-rules');
    if (!existing && document.head) {
      const base = import.meta.env?.BASE_URL || '/pik-a-class/';
      const cleanBase = base.endsWith('/') ? base : `${base}/`;
      const script = document.createElement('script');
      script.id = 'app-speculation-rules';
      script.type = 'speculationrules';
      script.textContent = JSON.stringify({
        prerender: [
          {
            source: 'list',
            urls: [
              `${cleanBase}dashboard.html`,
              `${cleanBase}learn/index.html`,
              `${cleanBase}vocab/index.html`,
              `${cleanBase}vocab/cafe.html`,
              `${cleanBase}handbook.html`,
            ],
            eagerness: 'moderate',
          },
        ],
      });
      document.head.appendChild(script);
    }
  }

  // 2. Prefetch on pointerdown สำหรับทุกลิงก์ภายในเว็บ
  const prefetchedUrls = new Set();

  function prefetchUrl(url) {
    if (!url || prefetchedUrls.has(url) || !document.head) return;
    try {
      const targetUrl = new URL(url, window.location.href);
      if (targetUrl.origin !== window.location.origin) return;
      if (!targetUrl.pathname.endsWith('.html') && !targetUrl.pathname.endsWith('/')) return;

      prefetchedUrls.add(url);
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = targetUrl.href;
      document.head.appendChild(link);
    } catch {
      // ignore
    }
  }

  document.addEventListener('pointerdown', (e) => {
    if (!(e.target instanceof Element)) return;
    const a = e.target.closest('a');
    if (a && a.href) {
      prefetchUrl(a.href);
    }
  }, { passive: true });
}
