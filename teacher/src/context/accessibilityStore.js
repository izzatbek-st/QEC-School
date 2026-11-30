import { createContext, useContext } from 'react';

export const ACCESSIBILITY_STORAGE_KEY = 'qec_accessibility';

export const DEFAULT_ACCESSIBILITY = {
  textSize: 0,
  wordLength: false,
  wordSpacing: false,
  hoverZoom: false,
};

export const AccessibilityContext = createContext(null);

export const useAccessibility = () => {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used within AccessibilityProvider');
  }
  return ctx;
};

export const sanitizeAccessibilitySettings = (raw) => {
  const textSizeNum = Number(raw?.textSize);
  const clampedTextSize = Number.isFinite(textSizeNum)
    ? Math.max(0, Math.min(100, Math.round(textSizeNum)))
    : 0;

  return {
    textSize: clampedTextSize,
    wordLength: Boolean(raw?.wordLength),
    wordSpacing: Boolean(raw?.wordSpacing),
    hoverZoom: Boolean(raw?.hoverZoom),
  };
};

export const loadAccessibilitySettings = () => {
  try {
    const raw = localStorage.getItem(ACCESSIBILITY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ACCESSIBILITY };
    return sanitizeAccessibilitySettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_ACCESSIBILITY };
  }
};

export const applyAccessibilityToDom = (settings) => {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  const normalized = sanitizeAccessibilitySettings(settings);

  if (normalized.textSize > 0) {
    const scale = 1 + (normalized.textSize / 100) * 0.5;
    html.style.fontSize = `${(16 * scale).toFixed(2)}px`;
    html.style.setProperty('--a11y-font-scale', scale.toFixed(3));
  } else {
    html.style.fontSize = '';
    html.style.removeProperty('--a11y-font-scale');
  }

  html.classList.toggle('a11y-word-length', normalized.wordLength);
  html.classList.toggle('a11y-word-spacing', normalized.wordSpacing);
  html.classList.toggle('a11y-hover-zoom', normalized.hoverZoom);
};
