import React from 'react';
import { NavLink } from 'react-router-dom';
import logoImg from '../assets/logo_qec_school.webp';

const Sidebar = ({ isOpen, closeSidebar, onLogout }) => {
  const branchName = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem('student_user') || '{}');
      return saved?.branch_name || '';
    } catch {
      return '';
    }
  })();

  return (
    <aside 
      className={`bg-indigo-900 dark:bg-gray-950 text-white w-64 max-w-[82vw] md:max-w-[272px] fixed inset-y-0 left-0 transform ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      } md:relative md:translate-x-0 transition duration-200 ease-in-out z-30 flex flex-col justify-between border-r border-indigo-800 dark:border-gray-800 py-6 px-4 space-y-6 shadow-2xl md:shadow-none`}
    >
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-2 mb-6">
          <div className="flex items-center space-x-3">
            <img 
              src={logoImg} 
              alt="QEC-School" 
              className="w-10 h-10 rounded-xl object-contain bg-white p-0.5 shadow-sm border border-indigo-400/40" 
            />
            <div className="flex flex-col min-w-0">
              <span className="text-xl font-bold tracking-wide">QEC-School</span>
              <span className="text-[10px] text-indigo-300 uppercase tracking-wider truncate">
                {branchName || "O'quvchi Paneli"}
              </span>
            </div>
          </div>
          <button 
            type="button"
            onClick={closeSidebar}
            className="md:hidden text-indigo-300 hover:text-white p-2 rounded-lg transition"
            title="Menyuni yopish"
            aria-label="Menyuni yopish"
          >
            <i className="fa-solid fa-xmark text-xl"></i>
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto">
          <p className="px-2 text-[10px] font-bold text-indigo-400 dark:text-gray-500 uppercase tracking-wider mb-2">Asosiy Menu</p>
          
          <NavLink 
            to="/" 
            end 
            onClick={closeSidebar}
            className={({ isActive }) => isActive ? "w-full flex items-center space-x-3 py-3 px-4 rounded-xl bg-indigo-800 dark:bg-gray-800 text-white font-medium transition duration-150" : "w-full flex items-center space-x-3 py-3 px-4 rounded-xl text-indigo-200 hover:bg-indigo-800/50 hover:text-white font-medium transition duration-150"}
          >
            <i className="fa-solid fa-house w-5 text-center"></i>
            <span>Bosh sahifa</span>
          </NavLink>

          <NavLink 
            to="/database" 
            onClick={closeSidebar}
            className={({ isActive }) => isActive ? "w-full flex items-center space-x-3 py-3 px-4 rounded-xl bg-indigo-800 dark:bg-gray-800 text-white font-medium transition duration-150" : "w-full flex items-center space-x-3 py-3 px-4 rounded-xl text-indigo-200 hover:bg-indigo-800/50 hover:text-white font-medium transition duration-150"}
          >
            <i className="fa-solid fa-database w-5 text-center"></i>
            <span>Mavzular Bazasi</span>
          </NavLink>

          <NavLink 
            to="/premium" 
            onClick={closeSidebar}
            className={({ isActive }) => isActive ? "w-full flex items-center space-x-3 py-3 px-4 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/30 font-semibold transition duration-150" : "w-full flex items-center space-x-3 py-3 px-4 rounded-xl text-amber-200/90 hover:bg-indigo-800/50 hover:text-amber-200 font-medium transition duration-150"}
          >
            <i className="fa-solid fa-crown w-5 text-center text-amber-400"></i>
            <span>Premium Kurslar</span>
          </NavLink>

          <NavLink 
            to="/results" 
            onClick={closeSidebar}
            className={({ isActive }) => isActive ? "w-full flex items-center space-x-3 py-3 px-4 rounded-xl bg-indigo-800 dark:bg-gray-800 text-white font-medium transition duration-150" : "w-full flex items-center space-x-3 py-3 px-4 rounded-xl text-indigo-200 hover:bg-indigo-800/50 hover:text-white font-medium transition duration-150"}
          >
            <i className="fa-solid fa-trophy w-5 text-center"></i>
            <span>Natijalar & Reyting</span>
          </NavLink>

          <div className="pt-4">
            <p className="px-2 text-[10px] font-bold text-indigo-400 dark:text-gray-500 uppercase tracking-wider mb-2">Tizim</p>
            <NavLink 
              to="/settings" 
              onClick={closeSidebar}
              className={({ isActive }) => isActive ? "w-full flex items-center space-x-3 py-3 px-4 rounded-xl bg-indigo-800 dark:bg-gray-800 text-white font-medium transition duration-150" : "w-full flex items-center space-x-3 py-3 px-4 rounded-xl text-indigo-200 hover:bg-indigo-800/50 hover:text-white font-medium transition duration-150"}
            >
              <i className="fa-solid fa-gear w-5 text-center"></i>
              <span>Sozlamalar</span>
            </NavLink>
          </div>
        </nav>
      </div>
      
      <div className="pt-4 border-t border-indigo-800 dark:border-gray-800">
        <button 
          onClick={() => { closeSidebar?.(); onLogout?.(); }} 
          className="w-full flex items-center space-x-3 py-3 px-4 rounded-xl text-red-400 hover:bg-indigo-800/50 hover:text-red-300 font-medium transition duration-150"
        >
          <i className="fa-solid fa-arrow-right-from-bracket w-5 text-center"></i>
          <span>Tizimdan chiqish</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
