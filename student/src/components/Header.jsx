import React, { useContext } from 'react';
import { ThemeContext } from '../context/ThemeContext';
import AccessibilityTriggerButton from './AccessibilityTriggerButton';
import SnowToggleButton from './SnowToggleButton';

const Header = ({ toggleSidebar }) => {
  const { theme, toggleTheme } = useContext(ThemeContext);

  return (
    <header className="bg-gray-50 dark:bg-gray-900 min-h-14 py-2 flex items-center justify-between px-4 md:px-8 z-10 transition-colors duration-200">
      <div className="flex items-center space-x-4">
        <button type="button" onClick={toggleSidebar} aria-label="Menyu" className="text-gray-500 dark:text-gray-400 hover:text-indigo-600 focus:outline-none md:hidden text-xl p-2 -ml-2">
          <i className="fa-solid fa-bars"></i>
        </button>
        <span className="md:hidden font-bold text-gray-900 dark:text-white">QEC-School</span>
      </div>

      <div className="flex shrink-0 items-center space-x-1 sm:space-x-3">
        <SnowToggleButton />
        <AccessibilityTriggerButton />
        <button type="button" onClick={toggleTheme} aria-label="Yorug' yoki tungi rejim" className="p-2 text-gray-500 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition">
          <i className={`fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'} text-lg`}></i>
        </button>
      </div>
    </header>
  );
};

export default Header;
