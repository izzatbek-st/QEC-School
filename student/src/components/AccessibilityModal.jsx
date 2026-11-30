import React, { useContext, useEffect } from 'react';
import { ThemeContext } from '../context/ThemeContext';
import { useAccessibility } from '../context/accessibilityStore';
import './Accessibility.css';

const THEME_OPTIONS = [
  { id: 'system', label: 'Moslashuvchan', cardClass: 'a11y-theme-card--system' },
  { id: 'light', label: 'Oddiy', cardClass: 'a11y-theme-card--light' },
  { id: 'dark', label: 'Tungi', cardClass: 'a11y-theme-card--dark' },
];

const AccessibilityModal = () => {
  const { theme, themeMode, setThemeMode } = useContext(ThemeContext);
  const {
    settings,
    isOpen,
    closePanel,
    setTextSize,
    increaseTextSize,
    decreaseTextSize,
    toggleWordLength,
    toggleWordSpacing,
    toggleHoverZoom,
    resetAll,
    hasActiveCustomizations,
  } = useAccessibility();

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closePanel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closePanel]);

  if (!isOpen) return null;

  const trackEndColor = theme === 'dark' ? '#4b5563' : '#d1d5db';
  const sliderTrackStyle = {
    background: `linear-gradient(to right, #3b82f6 0%, #3b82f6 ${settings.textSize}%, ${trackEndColor} ${settings.textSize}%, ${trackEndColor} 100%)`,
  };

  return (
    <div
      className="a11y-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) closePanel();
      }}
      role="presentation"
    >
      <div
        className="a11y-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="a11y-modal-title"
      >
        <div className="a11y-header">
          <button
            type="button"
            onClick={closePanel}
            className="a11y-close-btn"
            aria-label="Yopish"
            title="Yopish"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
          <h2 id="a11y-modal-title" className="a11y-title">
            Maxsus imkoniyatlar
          </h2>
          <div className="a11y-header-spacer" aria-hidden="true" />
        </div>

        {/* 1. Theme selection */}
        <section className="a11y-section" aria-label="Mavzuni tanlash">
          <p className="a11y-section-label">Mavzuni tanlash</p>
          <div className="a11y-themes-row" role="radiogroup" aria-label="Mavzuni tanlash">
            {THEME_OPTIONS.map((option) => {
              const active = themeMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setThemeMode(option.id)}
                  className={`a11y-theme-option ${active ? 'is-active' : ''}`}
                >
                  <div className={`a11y-theme-card ${option.cardClass}`}>
                    <div className="a11y-theme-bars" aria-hidden="true">
                      <div className="a11y-theme-bar a11y-theme-bar--primary" />
                      <div className="a11y-theme-bar a11y-theme-bar--secondary" />
                    </div>
                    <div className="a11y-radio-dot" aria-hidden="true">
                      {active && <div className="a11y-radio-dot-inner" />}
                    </div>
                  </div>
                  <span className="a11y-theme-name">{option.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Text size slider */}
        <section className="a11y-section" aria-label="Matn hajmi">
          <p className="a11y-section-label">Matn hajmi {settings.textSize}%</p>
          <div className="a11y-slider-row">
            <button
              type="button"
              onClick={decreaseTextSize}
              disabled={settings.textSize <= 0}
              className="a11y-step-btn a11y-step-btn--small"
              aria-label="Matn hajmini kamaytirish"
              title="Matn hajmini kamaytirish"
            >
              A
            </button>
            <div className="a11y-range-wrap">
              <input
                type="range"
                min={0}
                max={100}
                step={10}
                value={settings.textSize}
                onChange={(e) => setTextSize(Number(e.target.value))}
                style={sliderTrackStyle}
                className="a11y-range"
                aria-label="Matn hajmi foizi"
              />
            </div>
            <button
              type="button"
              onClick={increaseTextSize}
              disabled={settings.textSize >= 100}
              className="a11y-step-btn a11y-step-btn--large"
              aria-label="Matn hajmini oshirish"
              title="Matn hajmini oshirish"
            >
              A
            </button>
          </div>
        </section>

        {/* 3. Font size / letter & word spacing */}
        <section className="a11y-section" aria-label="Shrift o'lchami">
          <div className="a11y-info-row">
            <div className="a11y-info-icon" aria-hidden="true">
              <svg width="28" height="22" viewBox="0 0 32 24" fill="currentColor">
                <path d="M9.1 3h2.7l6.4 17h-2.9l-1.5-4.2H7L5.5 20H2.7L9.1 3zm-.9 10.4h4.7L10.5 6.3 8.2 13.4z" />
                <path d="M23.2 8.2h2.2l4.7 11.8h-2.3l-1-2.8h-5l-1 2.8h-2.2l4.6-11.8zm-.6 7h3.4l-1.7-4.8-1.7 4.8z" />
              </svg>
            </div>
            <div>
              <h3 className="a11y-info-title">Shrift o&apos;lchami</h3>
              <p className="a11y-info-desc">Shrift hajmini oshiring va kamaytiring</p>
            </div>
          </div>
          <div className="a11y-pill-grid">
            <button
              type="button"
              aria-pressed={settings.wordLength}
              onClick={toggleWordLength}
              className={`a11y-pill-btn ${settings.wordLength ? 'is-active' : ''}`}
            >
              So&apos;z uzunligi
            </button>
            <button
              type="button"
              aria-pressed={settings.wordSpacing}
              onClick={toggleWordSpacing}
              className={`a11y-pill-btn ${settings.wordSpacing ? 'is-active' : ''}`}
            >
              So&apos;z oralig&apos;i
            </button>
          </div>
        </section>

        {/* 4. Hover text magnifier */}
        <section className="a11y-section" aria-label="Matnni kattalashtirish">
          <div className="a11y-info-row">
            <div className="a11y-info-icon" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 11.5V5a1.5 1.5 0 0 1 3 0v5.5" />
                <path d="M12 10.5a1.5 1.5 0 0 1 3 0v1" />
                <path d="M15 11.5a1.5 1.5 0 0 1 3 0v1.5" />
                <path d="M18 13a1.5 1.5 0 0 1 3 0v3.2a5.8 5.8 0 0 1-5.8 5.8h-2.4a5.5 5.5 0 0 1-4.5-2.4l-2.6-3.9a1.5 1.5 0 0 1 2.2-2l1.1 1.1V11.5z" />
              </svg>
            </div>
            <div>
              <h3 className="a11y-info-title">Matnni kattalashtirish</h3>
              <p className="a11y-info-desc">
                Matn hajmini kattalashtirish uchun Shift tugmasini bosib turing va kerakli matnga sichqonchani olib boring
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-pressed={settings.hoverZoom}
            onClick={toggleHoverZoom}
            className={`a11y-pill-btn ${settings.hoverZoom ? 'is-active' : ''}`}
          >
            Matnni kattalashtirish
          </button>
        </section>

        {hasActiveCustomizations && (
          <div className="a11y-reset-wrap">
            <button
              type="button"
              onClick={resetAll}
              className="a11y-reset-btn"
            >
              Standart holatga qaytarish
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AccessibilityModal;
