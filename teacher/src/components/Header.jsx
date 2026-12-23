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
        <button onClick={toggleSidebar} className="text-gray-500 dark:text-gray-400 hover:text-indigo-600 focus:outline-none md:hidden text-xl">
          <i className="fa-solid fa-bars"></i>
        </button>
        {IS_ADMIN_PANEL && (
          <>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-slate-900 dark:bg-amber-500/20 text-amber-400 dark:text-amber-300 border border-slate-700 dark:border-amber-500/30 shrink-0">
              <i className="fa-solid fa-shield-halved mr-1.5"></i>
              SUPER ADMIN
            </span>
            <div className="flex items-center gap-1.5 bg-gray-100 dark:bg-gray-700 px-2.5 py-1.5 rounded-xl border border-gray-200/80 dark:border-gray-600 max-w-[185px] sm:max-w-xs">
              <i className="fa-solid fa-building text-indigo-500 dark:text-indigo-400 text-xs shrink-0"></i>
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                aria-label="Filialni tanlash"
                className="bg-transparent text-xs font-semibold text-gray-800 dark:text-gray-100 focus:outline-none cursor-pointer truncate pr-1"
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
        <div className="relative hidden sm:block">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3">
            <i className="fa-solid fa-magnifying-glass text-gray-400"></i>
          </span>
          <input type="text" placeholder="Platformadan qidirish..." className="w-64 pl-10 pr-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition" />
        </div>
      </div>

      <div className="flex items-center space-x-2 sm:space-x-3">
        <SnowToggleButton />
        <AccessibilityTriggerButton />
        <button type="button" onClick={toggleTheme} className="p-2 text-gray-500 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition">
          <i className={`fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'} text-xl`}></i>
        </button>
        <button className="relative p-2 text-gray-500 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition">
          <i className="fa-regular fa-bell text-xl"></i>
          <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full ring-2 ring-white dark:ring-gray-800"></span>
        </button>
      </div>
    </header>
  );
};

export default Header;
