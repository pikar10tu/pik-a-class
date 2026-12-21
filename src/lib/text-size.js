// Safe, layout-preserving text-size preference for kids and adults
// Scales reading/learning typography via [data-text-size] on <html> without breaking fixed navbars.

export const TEXT_SIZE_STORAGE_KEY = 'pik_text_size';
export const TEXT_SIZES = ['normal', 'large', 'xlarge'];

export const TEXT_SIZE_LABELS = {
  normal: { short: 'ก ปกติ', full: 'ขนาดปกติ' },
  large: { short: 'ก+ ใหญ่', full: 'ตัวอักษรใหญ่' },
  xlarge: { short: 'ก++ ใหญ่มาก', full: 'ตัวอักษรใหญ่มาก' },
};

export function normalizeTextSize(value) {
  return TEXT_SIZES.includes(value) ? value : 'normal';
}

export function loadTextSize(storage) {
  try {
    return normalizeTextSize(storage?.getItem(TEXT_SIZE_STORAGE_KEY));
  } catch {
    return 'normal';
  }
}

export function saveTextSize(storage, size) {
  const safe = normalizeTextSize(size);
  try {
    storage?.setItem(TEXT_SIZE_STORAGE_KEY, safe);
  } catch {}
  return safe;
}

export function getNextTextSize(current) {
  const idx = TEXT_SIZES.indexOf(normalizeTextSize(current));
  return TEXT_SIZES[(idx + 1) % TEXT_SIZES.length];
}

export function getTextSizeLabel(size) {
  return TEXT_SIZE_LABELS[normalizeTextSize(size)] ?? TEXT_SIZE_LABELS.normal;
}

export function applyTextSize(size, root = typeof document !== 'undefined' ? document.documentElement : null) {
  const safe = normalizeTextSize(size);
  if (root) {
    if (safe === 'normal') {
      root.removeAttribute('data-text-size');
    } else {
      root.setAttribute('data-text-size', safe);
    }
  }
  return safe;
}

export function initTextSize() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'normal';
  let storage = null;
  try {
    storage = window.localStorage;
  } catch {}
  const current = loadTextSize(storage);
  applyTextSize(current, document.documentElement);
  return current;
}

export function bindTextSizeToggleBtn(btn) {
  if (!btn || typeof window === 'undefined' || typeof document === 'undefined') return;
  const getStorage = () => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  };
  const render = (size) => {
    const lbl = getTextSizeLabel(size);
    btn.textContent = lbl.short;
    btn.setAttribute('aria-label', `ขนาดตัวอักษร: ${lbl.full} (แตะเพื่อเปลี่ยน)`);
    btn.title = `ขนาดตัวอักษร: ${lbl.full} (แตะเพื่อเปลี่ยน)`;
    btn.dataset.size = size;
  };

  render(initTextSize());
  btn.addEventListener('click', () => {
    const storage = getStorage();
    const next = getNextTextSize(loadTextSize(storage));
    saveTextSize(storage, next);
    applyTextSize(next, document.documentElement);
    render(next);
  });
}
