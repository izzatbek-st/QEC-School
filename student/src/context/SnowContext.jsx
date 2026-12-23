import React, { useState, useEffect, useCallback } from 'react';
import { SnowContext } from './snowStore';

const STORAGE_KEY = 'qec_snow_enabled';

function readInitialSnow() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // Ignore storage access errors
  }
  return true;
}

export const SnowProvider = ({ children }) => {
  const [snowEnabled, setSnowEnabledState] = useState(readInitialSnow);

  useEffect(() => {
    const html = document.documentElement;
    if (snowEnabled) {
      html.classList.add('snow-enabled');
    } else {
      html.classList.remove('snow-enabled');
    }
    try {
      localStorage.setItem(STORAGE_KEY, snowEnabled ? 'true' : 'false');
    } catch {
      // Ignore storage access errors
    }
  }, [snowEnabled]);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === STORAGE_KEY) {
        if (event.newValue === 'true') setSnowEnabledState(true);
        else if (event.newValue === 'false') setSnowEnabledState(false);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setSnowEnabled = useCallback((nextValue) => {
    setSnowEnabledState(Boolean(nextValue));
  }, []);

  const toggleSnow = useCallback(() => {
    setSnowEnabledState((prev) => !prev);
  }, []);

  return (
    <SnowContext.Provider value={{ snowEnabled, setSnowEnabled, toggleSnow }}>
      {children}
    </SnowContext.Provider>
  );
};
