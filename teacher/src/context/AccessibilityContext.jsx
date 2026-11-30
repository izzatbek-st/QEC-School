import React, { useState, useEffect, useContext, useCallback } from 'react';
import { ThemeContext } from './ThemeContext';
import {
  ACCESSIBILITY_STORAGE_KEY,
  AccessibilityContext,
  DEFAULT_ACCESSIBILITY,
  applyAccessibilityToDom,
  loadAccessibilitySettings,
  sanitizeAccessibilitySettings,
} from './accessibilityStore';

export const AccessibilityProvider = ({ children }) => {
  const { themeMode, setThemeMode } = useContext(ThemeContext);
  const [settings, setSettings] = useState(loadAccessibilitySettings);
  const [isOpen, setIsOpen] = useState(false);
  const [zoomWithoutShift, setZoomWithoutShift] = useState(false);

  useEffect(() => {
    applyAccessibilityToDom(settings);
    try {
      localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage access errors
    }
  }, [settings]);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === ACCESSIBILITY_STORAGE_KEY && event.newValue) {
        try {
          setSettings(sanitizeAccessibilitySettings(JSON.parse(event.newValue)));
        } catch {
          // Ignore malformed storage payload
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTextSize = useCallback((value) => {
    const next = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    setSettings((prev) => ({ ...prev, textSize: next }));
  }, []);

  const increaseTextSize = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      textSize: Math.min(100, prev.textSize + 10),
    }));
  }, []);

  const decreaseTextSize = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      textSize: Math.max(0, prev.textSize - 10),
    }));
  }, []);

  const toggleWordLength = useCallback(() => {
    setSettings((prev) => ({ ...prev, wordLength: !prev.wordLength }));
  }, []);

  const toggleWordSpacing = useCallback(() => {
    setSettings((prev) => ({ ...prev, wordSpacing: !prev.wordSpacing }));
  }, []);

  const toggleHoverZoom = useCallback(() => {
    setSettings((prev) => {
      const next = !prev.hoverZoom;
      if (!next) {
        setZoomWithoutShift(false);
      }
      return { ...prev, hoverZoom: next };
    });
  }, []);

  const disableHoverZoom = useCallback(() => {
    setSettings((prev) => ({ ...prev, hoverZoom: false }));
    setZoomWithoutShift(false);
  }, []);

  const resetAll = useCallback(() => {
    setSettings({ ...DEFAULT_ACCESSIBILITY });
    setZoomWithoutShift(false);
    setThemeMode('system');
  }, [setThemeMode]);

  const hasActiveCustomizations =
    settings.textSize > 0 ||
    settings.wordLength ||
    settings.wordSpacing ||
    settings.hoverZoom ||
    themeMode !== 'system';

  const openPanel = useCallback(() => setIsOpen(true), []);
  const closePanel = useCallback(() => setIsOpen(false), []);
  const togglePanel = useCallback(() => setIsOpen((prev) => !prev), []);

  return (
    <AccessibilityContext.Provider
      value={{
        settings,
        isOpen,
        openPanel,
        closePanel,
        togglePanel,
        setTextSize,
        increaseTextSize,
        decreaseTextSize,
        toggleWordLength,
        toggleWordSpacing,
        toggleHoverZoom,
        disableHoverZoom,
        zoomWithoutShift,
        setZoomWithoutShift,
        resetAll,
        hasActiveCustomizations,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
};
