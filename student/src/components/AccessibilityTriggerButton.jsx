import React from 'react';
import { useAccessibility } from '../context/accessibilityStore';

const AccessibilityTriggerButton = ({ className = '' }) => {
  const { isOpen, togglePanel, hasActiveCustomizations } = useAccessibility();

  return (
    <button
      type="button"
      onClick={togglePanel}
      aria-label="Maxsus imkoniyatlar"
      aria-expanded={isOpen}
      title="Maxsus imkoniyatlar"
      className={`relative p-2 rounded-xl transition flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-500 ${
        isOpen
          ? 'bg-blue-50 dark:bg-blue-950/60 ring-1 ring-blue-300 dark:ring-blue-700'
          : 'hover:bg-blue-50 dark:hover:bg-gray-700'
      } ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="w-6 h-6 text-[#005fe0] dark:text-blue-400"
        fill="currentColor"
        aria-hidden="true"
      >
        <circle cx="12" cy="4.4" r="2.15" />
        <path d="M4.2 8.2a1.35 1.35 0 0 0 0 2.7h4.35v9.45a1.4 1.4 0 0 0 2.8 0v-4.9h1.3v4.9a1.4 1.4 0 0 0 2.8 0V10.9h4.35a1.35 1.35 0 0 0 0-2.7H4.2z" />
      </svg>
      {hasActiveCustomizations && (
        <span
          className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400 ring-2 ring-white dark:ring-gray-800"
          aria-hidden="true"
        />
      )}
    </button>
  );
};

export default AccessibilityTriggerButton;
