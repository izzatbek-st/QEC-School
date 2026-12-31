import React, { useContext } from 'react';
import { ThemeContext } from '../context/ThemeContext';
import AccessibilityTriggerButton from './AccessibilityTriggerButton';
import SnowToggleButton from './SnowToggleButton';

const Header = ({ toggleSidebar }) => {
  const { theme, toggleTheme } = useContext(ThemeContext);

  return (
    <header className="bg-white dark:bg-gray-800 shadow-sm min-h-16 py-2 flex items-center justify-between px-4 sm:px-6 z-10 transition-colors duration-200">
      <div className="flex items-center space-x-4">
        <button type="button" onClick={toggleSidebar} aria-label="Menyu" className="text-gray-500 dark:text-gray-400 hover:text-indigo-600 focus:outline-none md:hidden text-xl">
          <i className="fa-solid fa-bars"></i>
        </button>
      </div>

      <div className="flex shrink-0 items-center space-x-1 sm:space-x-3">
        <SnowToggleButton />
        <AccessibilityTriggerButton />
        <button type="button" onClick={toggleTheme} aria-label="Yorug' yoki tungi rejim" className="p-2 text-gray-500 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition">
          <i className={`fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'} text-xl`}></i>
        </button>
      </div>
    </header>
  );
};

export default Header;
