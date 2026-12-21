import { describe, it, expect } from 'vitest';
import {
  TEXT_SIZE_STORAGE_KEY,
  normalizeTextSize,
  loadTextSize,
  saveTextSize,
  getNextTextSize,
  getTextSizeLabel,
  applyTextSize,
} from './text-size.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

describe('text-size preferences', () => {
  it('defaults invalid values to normal', () => {
    expect(normalizeTextSize(undefined)).toBe('normal');
    expect(normalizeTextSize('giant')).toBe('normal');
    expect(normalizeTextSize('large')).toBe('large');
    expect(normalizeTextSize('xlarge')).toBe('xlarge');
  });

  it('cycles normal -> large -> xlarge -> normal', () => {
    expect(getNextTextSize('normal')).toBe('large');
    expect(getNextTextSize('large')).toBe('xlarge');
    expect(getNextTextSize('xlarge')).toBe('normal');
  });

  it('persists and loads preference from storage', () => {
    const storage = createMemoryStorage();
    expect(loadTextSize(storage)).toBe('normal');
    saveTextSize(storage, 'large');
    expect(storage.getItem(TEXT_SIZE_STORAGE_KEY)).toBe('large');
    expect(loadTextSize(storage)).toBe('large');
  });

  it('applies and removes data-text-size attribute cleanly', () => {
    const attrs = new Map();
    const mockRoot = {
      setAttribute: (k, v) => attrs.set(k, v),
      removeAttribute: (k) => attrs.delete(k),
    };
    applyTextSize('xlarge', mockRoot);
    expect(attrs.get('data-text-size')).toBe('xlarge');
    applyTextSize('normal', mockRoot);
    expect(attrs.has('data-text-size')).toBe(false);
    expect(getTextSizeLabel('large').short).toContain('ใหญ่');
  });
});
