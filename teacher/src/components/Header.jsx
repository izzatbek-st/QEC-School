import React, { useContext } from 'react';
import { ThemeContext } from '../context/ThemeContext';
import { IS_ADMIN_PANEL } from '../config/panelMode';
import { useBranch } from '../context/branchStore';
import AccessibilityTriggerButton from './AccessibilityTriggerButton';
import SnowToggleButton from './SnowToggleButton';

const Header = ({ toggleSidebar }) => {
  const { theme, toggleTheme } = useContext(ThemeContext);
  const { branches, selectedBranchId, setSelectedBranchId } = useBranch();

  return (
    <header className="bg-white dark:bg-gray-800 shadow-sm min-h-16 py-2 flex items-center justify-between px-4 sm:px-6 z-10 transition-colors duration-200">
      <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
        <button type="button" onClick={toggleSidebar} aria-label="Menyu" className="text-gray-500 dark:text-gray-400 hover:text-indigo-600 focus:outline-none md:hidden text-xl">
          <i className="fa-solid fa-bars"></i>
        </button>
        {IS_ADMIN_PANEL && (
          <>
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-slate-900 dark:bg-amber-500/20 text-amber-400 dark:text-amber-300 border border-slate-700 dark:border-amber-500/30 shrink-0">
              <i className="fa-solid fa-shield-halved mr-1.5"></i>
              SUPER ADMIN
            </span>
            <div className="flex items-center gap-1.5 bg-gray-100 dark:bg-gray-700 px-2.5 py-1.5 rounded-xl border border-gray-200/80 dark:border-gray-600 min-w-0 max-w-[150px] sm:max-w-xs">
              <i className="fa-solid fa-building text-indigo-500 dark:text-indigo-400 text-xs shrink-0"></i>
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                aria-label="Filialni tanlash"
                className="bg-transparent text-xs font-semibold text-gray-800 dark:text-gray-100 focus:outline-none cursor-pointer truncate pr-1 min-w-0 w-full"
              >
                <option value="" className="bg-white dark:bg-gray-800">Barcha filiallar</option>
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)} className="bg-white dark:bg-gray-800">
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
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
