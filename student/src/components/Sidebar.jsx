import React from 'react';
import { NavLink } from 'react-router-dom';
import logoImg from '../assets/logo_qec_school.webp';

const LINKS = [
  { to: '/', end: true, icon: 'fa-house', label: 'Bosh sahifa' },
  { to: '/database', icon: 'fa-book-open', label: 'Mavzular' },
  { to: '/results', icon: 'fa-square-poll-vertical', label: 'Natijalar va reyting' },
  { to: '/premium', icon: 'fa-crown', label: 'Premium kurslar' },
  { to: '/settings', icon: 'fa-gear', label: 'Sozlamalar' },
];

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
    <aside className={`bg-white dark:bg-gray-800 text-gray-900 dark:text-white w-64 max-w-[82vw] fixed inset-y-0 left-0 transform ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      } md:relative md:translate-x-0 transition duration-200 ease-out z-30 flex flex-col border-r border-gray-200 dark:border-gray-700 px-3 pt-4 pb-3 shadow-2xl md:shadow-none`}>
        <div className="flex items-center justify-between px-2 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 shrink-0 overflow-hidden rounded-lg bg-white border border-gray-200 dark:border-gray-600">
              <img src={logoImg} alt="" className={`w-full h-full object-contain ${true ? 'scale-[2.3]' : ''}`} />
            </span>
            <div className="min-w-0 leading-tight">
              <span className="block text-lg font-bold">QEC-School</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{branchName || "O'quvchi paneli"}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={closeSidebar}
            className="md:hidden text-gray-500 hover:text-gray-900 dark:hover:text-white p-2 rounded-lg transition"
            aria-label="Menyuni yopish"
          >
            <i className="fa-solid fa-xmark text-xl"></i>
          </button>
        </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto">
        {LINKS.map((item) => (
          <NavLink key={item.to} to={item.to} end={Boolean(item.end)} onClick={closeSidebar} className="menyu-link">
            <i className={`fa-solid ${item.icon}`}></i>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="pt-3 border-t border-gray-200 dark:border-gray-700">
        <button
          type="button"
          onClick={() => { closeSidebar?.(); onLogout?.(); }}
          className="menyu-link w-full"
        >
          <i className="fa-solid fa-arrow-right-from-bracket"></i>
          <span>Tizimdan chiqish</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
