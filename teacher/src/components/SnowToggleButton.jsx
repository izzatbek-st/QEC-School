import React from 'react';
import { useSnow } from '../context/snowStore';

const SnowToggleButton = ({ className = '' }) => {
  const { snowEnabled, toggleSnow } = useSnow();

  return (
    <button
      type="button"
      onClick={toggleSnow}
      aria-label={snowEnabled ? "Qor effektini o'chirish" : 'Qor effektini yoqish'}
      aria-pressed={snowEnabled}
      title={snowEnabled ? "Qor effektini o'chirish" : 'Qor effektini yoqish'}
      className={`group relative p-2 rounded-xl transition flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-sky-400 ${
        snowEnabled
          ? 'text-sky-500 dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15 ring-1 ring-sky-200 dark:ring-sky-400/30 hover:bg-sky-100 dark:hover:bg-sky-500/25'
          : 'text-gray-500 dark:text-gray-300 hover:text-sky-500 dark:hover:text-sky-300 hover:bg-gray-100 dark:hover:bg-gray-700'
      } ${className}`}
    >
      <i
        className={`fa-regular fa-snowflake text-xl transition-transform duration-500 group-hover:rotate-45 ${
          snowEnabled ? 'snow-icon-active' : ''
        }`}
        aria-hidden="true"
      ></i>
      {snowEnabled && (
        <span
          className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-sky-400 ring-2 ring-white dark:ring-gray-800"
          aria-hidden="true"
        />
      )}
    </button>
  );
};

export default SnowToggleButton;
