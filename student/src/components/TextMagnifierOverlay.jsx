import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useAccessibility } from '../context/accessibilityStore';

const INLINE_TAGS = new Set(['STRONG', 'EM', 'B', 'I', 'U', 'SMALL', 'MARK', 'CODE', 'SUB', 'SUP']);
const TEXT_CONTAINER_TAGS = new Set([
  'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'LI', 'A', 'BUTTON', 'LABEL', 'SPAN',
  'TD', 'TH', 'BLOCKQUOTE', 'FIGCAPTION', 'SUMMARY',
]);
const BLOCK_CHILD_SELECTOR = 'p, div, h1, h2, h3, h4, h5, h6, ul, ol, table, section, article';

function hasDirectTextContent(el) {
  for (let i = 0; i < el.childNodes.length; i += 1) {
    const node = el.childNodes[i];
    if (node.nodeType === 3 && node.textContent && node.textContent.trim().length > 0) {
      return true;
    }
  }
  return false;
}

function findReadableTarget(x, y) {
  if (typeof document === 'undefined') return null;
  let el = document.elementFromPoint(x, y);
  if (!el) return null;

  if (
    el.closest('.a11y-magnifier-tooltip') ||
    el.closest('.a11y-status-pill') ||
    el === document.body ||
    el === document.documentElement
  ) {
    return null;
  }

  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    const rawText = el.type === 'password'
      ? (el.value ? '••••••' : el.placeholder || '')
      : (el.value || el.placeholder || '');
    const clean = String(rawText).replace(/\s+/g, ' ').trim();
    return clean ? { element: el, text: clean } : null;
  }

  if (el.tagName === 'SELECT') {
    const selectedText = el.options?.[el.selectedIndex]?.text || '';
    const clean = selectedText.replace(/\s+/g, ' ').trim();
    return clean ? { element: el, text: clean } : null;
  }

  if (el.tagName === 'svg' || el.tagName === 'PATH' || el.closest('svg') || el.tagName === 'I') {
    const parentInteractive = el.closest('button, a, label, p, li, h1, h2, h3, h4, h5, h6, td, th, span');
    if (parentInteractive) el = parentInteractive;
  } else if (INLINE_TAGS.has(el.tagName)) {
    const parentBlock = el.closest('p, li, a, button, label, h1, h2, h3, h4, h5, h6, td, th, blockquote');
    if (parentBlock) el = parentBlock;
  }

  if (!el || el === document.body || el === document.documentElement) return null;

  const isTextTag = TEXT_CONTAINER_TAGS.has(el.tagName);
  const directText = hasDirectTextContent(el);
  const hasBlockChildren = Boolean(el.querySelector(BLOCK_CHILD_SELECTOR));
  const isLeafDiv = el.tagName === 'DIV' && !hasBlockChildren;

  if ((!isTextTag && !directText && !isLeafDiv) || (hasBlockChildren && !directText)) {
    return null;
  }

  const rawText = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  if (!rawText) return null;

  const truncated = rawText.length > 500 ? `${rawText.slice(0, 497)}...` : rawText;
  return { element: el, text: truncated };
}

const TextMagnifierActive = () => {
  const { isOpen, disableHoverZoom, zoomWithoutShift, setZoomWithoutShift } = useAccessibility();
  const [magnified, setMagnified] = useState(null);
  const [coords, setCoords] = useState({ left: 16, top: 16 });
  const tooltipRef = useRef(null);
  const lastPointerRef = useRef(null);
  const highlightedElRef = useRef(null);

  const clearHighlight = useCallback(() => {
    if (highlightedElRef.current) {
      highlightedElRef.current.classList.remove('a11y-magnify-target');
      highlightedElRef.current = null;
    }
  }, []);

  const updateAtPoint = useCallback((x, y) => {
    const found = findReadableTarget(x, y);
    if (!found) {
      clearHighlight();
      setMagnified((prev) => (prev ? null : prev));
      return;
    }

    if (highlightedElRef.current !== found.element) {
      clearHighlight();
      found.element.classList.add('a11y-magnify-target');
      highlightedElRef.current = found.element;
    }

    setMagnified({ text: found.text, x, y });
  }, [clearHighlight]);

  useEffect(() => {
    const handleMouseMove = (event) => {
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
      if (event.shiftKey || zoomWithoutShift) {
        updateAtPoint(event.clientX, event.clientY);
      } else {
        clearHighlight();
        setMagnified((prev) => (prev ? null : prev));
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Shift' && lastPointerRef.current) {
        updateAtPoint(lastPointerRef.current.x, lastPointerRef.current.y);
      }
    };

    const handleKeyUp = (event) => {
      if (event.key === 'Shift' && !zoomWithoutShift) {
        clearHighlight();
        setMagnified((prev) => (prev ? null : prev));
      }
    };

    const handleBlurOrLeave = () => {
      clearHighlight();
      setMagnified((prev) => (prev ? null : prev));
    };

    const handleTouchStart = (event) => {
      if (!zoomWithoutShift) return;
      const touch = event.touches?.[0];
      if (!touch) return;
      const el = document.elementFromPoint(touch.clientX, touch.clientY);
      if (el?.closest('.a11y-status-pill') || el?.closest('.a11y-panel')) return;
      updateAtPoint(touch.clientX, touch.clientY);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlurOrLeave);
    document.addEventListener('mouseleave', handleBlurOrLeave);
    window.addEventListener('scroll', handleBlurOrLeave, true);
    window.addEventListener('touchstart', handleTouchStart, { passive: true });

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlurOrLeave);
      document.removeEventListener('mouseleave', handleBlurOrLeave);
      window.removeEventListener('scroll', handleBlurOrLeave, true);
      window.removeEventListener('touchstart', handleTouchStart);
      clearHighlight();
    };
  }, [zoomWithoutShift, updateAtPoint, clearHighlight]);

  useLayoutEffect(() => {
    if (!magnified || !tooltipRef.current) return;
    const rect = tooltipRef.current.getBoundingClientRect();
    const margin = 12;
    const offset = 20;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = magnified.x + offset;
    if (left + rect.width > vw - margin) {
      left = Math.max(margin, magnified.x - rect.width - offset);
    }
    if (left + rect.width > vw - margin) {
      left = Math.max(margin, vw - rect.width - margin);
    }

    let top = magnified.y + offset;
    if (top + rect.height > vh - margin) {
      top = Math.max(margin, magnified.y - rect.height - offset);
    }
    if (top + rect.height > vh - margin) {
      top = Math.max(margin, vh - rect.height - margin);
    }

    setCoords({ left, top });
  }, [magnified]);

  return (
    <>
      {magnified && (
        <div
          ref={tooltipRef}
          className="a11y-magnifier-tooltip"
          style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
          role="status"
          aria-live="polite"
        >
          {magnified.text}
        </div>
      )}

      {!isOpen && (
        <div className="a11y-status-pill" role="region" aria-label="Matnni kattalashtirish holati">
          <i className="fa-solid fa-magnifying-glass-plus text-blue-600 dark:text-blue-400" aria-hidden="true"></i>
          <span>{zoomWithoutShift ? 'Sichqonchani matnga olib boring' : 'Shift + sichqoncha'}</span>
          <button
            type="button"
            onClick={() => setZoomWithoutShift((prev) => !prev)}
            className={`a11y-status-chip-btn ${zoomWithoutShift ? 'is-active' : ''}`}
            title="Shift tugmasisiz kattalashtirish"
          >
            Shift-siz
          </button>
          <button
            type="button"
            onClick={disableHoverZoom}
            className="a11y-status-close"
            aria-label="Matnni kattalashtirishni o'chirish"
            title="O'chirish"
          >
            <i className="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
      )}
    </>
  );
};

const TextMagnifierOverlay = () => {
  const { settings } = useAccessibility();
  if (!settings.hoverZoom) return null;
  return <TextMagnifierActive />;
};

export default TextMagnifierOverlay;
