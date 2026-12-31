import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { API_URL, ADMIN_API_URL, apiFetch } from '../api';
import { IS_ADMIN_PANEL, AUTH_STORAGE_KEY } from '../config/panelMode';
import defaultLogo from '../assets/logo_qec_school.webp';

const TEACHER_LINKS = [
  { to: '/', end: true, icon: 'fa-house', label: 'Bosh sahifa' },
  { to: '/database', icon: 'fa-database', label: 'Baza' },
  { to: '/premium', icon: 'fa-crown', label: 'Premium kurslar' },
  { to: '/groups', icon: 'fa-user-group', label: 'Guruhlarim' },
  { to: '/students', icon: 'fa-graduation-cap', label: "O'quvchilarim" },
  { to: '/results', icon: 'fa-trophy', label: 'Natijalar' },
  { to: '/settings', icon: 'fa-gear', label: 'Sozlamalar' },
];

const ADMIN_LINKS = [
  { to: '/', end: true, icon: 'fa-shield-halved', label: 'Boshqaruv' },
  { to: '/branches', icon: 'fa-building', label: 'Filiallar' },
  { to: '/teachers', icon: 'fa-chalkboard-user', label: "O'qituvchilar" },
  { to: '/database', icon: 'fa-database', label: 'Mavzu bloklari' },
  { to: '/premium', icon: 'fa-crown', label: 'Premium kurslar' },
  { to: '/groups', icon: 'fa-user-group', label: 'Guruhlar' },
  { to: '/students', icon: 'fa-graduation-cap', label: "O'quvchilar" },
  { to: '/results', icon: 'fa-trophy', label: 'Natijalar' },
  { to: '/system', icon: 'fa-sliders', label: "Tizim & Parollar" },
  { to: '/settings', icon: 'fa-gear', label: 'Platforma sozlamalari' },
];

const Sidebar = ({ isOpen, closeSidebar, onLogout }) => {
  const storedAuth = (() => {
    try {
      return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  })();

  const [profile, setProfile] = useState({
    name: IS_ADMIN_PANEL ? 'Izzatbek' : (storedAuth?.name || "Jasur O'qituvchi"),
    logo_url: defaultLogo,
    avatar_url: storedAuth?.avatar_url || 'https://placehold.co/100x100/6366f1/ffffff?text=Teacher',
    username: IS_ADMIN_PANEL ? 'izzatbek' : (storedAuth?.username || 'admin'),
    branch_name: storedAuth?.branch_name || '',
  });

  useEffect(() => {
    let cancelled = false;
    apiFetch(`${API_URL}/settings`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled || !data) return;
        setProfile((prev) => ({
          ...prev,
          ...data,
          logo_url: data.logo_url && !data.logo_url.includes('text=EM') ? data.logo_url : defaultLogo,
        }));
      })
      .catch(console.error);

    if (IS_ADMIN_PANEL) {
      apiFetch(`${ADMIN_API_URL}/overview`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled || !data?.admin) return;
          setProfile((prev) => ({
            ...prev,
            name: data.admin.name || prev.name,
            username: data.admin.username || prev.username,
          }));
        })
        .catch(() => {
          if (cancelled) return;
          try {
            const saved = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || '{}');
            if (saved?.name) setProfile((prev) => ({ ...prev, name: saved.name }));
          } catch {
            // Ignore malformed storage
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  const currentLogo =
    profile.logo_url && !profile.logo_url.includes('text=EM') ? profile.logo_url : defaultLogo;
  const navLinks = IS_ADMIN_PANEL ? ADMIN_LINKS : TEACHER_LINKS;

  return (
    <aside className={`bg-white dark:bg-gray-800 text-gray-900 dark:text-white w-64 max-w-[82vw] fixed inset-y-0 left-0 transform ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      } md:relative md:translate-x-0 transition duration-200 ease-out z-30 flex flex-col border-r border-gray-200 dark:border-gray-700 px-3 pt-4 pb-3 shadow-2xl md:shadow-none`}>
        <div className="flex items-center justify-between px-2 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 shrink-0 overflow-hidden rounded-lg bg-white border border-gray-200 dark:border-gray-600">
              <img src={currentLogo} alt="" className={`w-full h-full object-contain ${currentLogo.includes('logo_qec_school') ? 'scale-[2.3]' : ''}`} />
            </span>
            <div className="min-w-0 leading-tight">
              <span className="block text-lg font-bold">QEC-School</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{IS_ADMIN_PANEL ? 'Super admin paneli' : "O'qituvchi paneli"}</span>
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
        {navLinks.map((item) => (
          <NavLink key={item.to} to={item.to} end={Boolean(item.end)} onClick={closeSidebar} className="menyu-link">
            <i className={`fa-solid ${item.icon}`}></i>
            <span>{item.label}</span>
          </NavLink>
        ))}

        <div className="pt-2 mt-2 border-t border-gray-200 dark:border-gray-700 space-y-0.5">
          {IS_ADMIN_PANEL && (
            <a href="/teacher" target="_blank" rel="noopener noreferrer" className="menyu-link" title="Yangi oynada ochiladi">
              <i className="fa-solid fa-chalkboard-user"></i>
              <span>O&apos;qituvchi paneli</span>
              <i className="fa-solid fa-arrow-up-right-from-square text-xs ml-auto opacity-60"></i>
            </a>
          )}
          <a href="/student" target="_blank" rel="noopener noreferrer" className="menyu-link" title="Yangi oynada ochiladi">
            <i className="fa-solid fa-graduation-cap"></i>
            <span>O&apos;quvchi paneli</span>
            <i className="fa-solid fa-arrow-up-right-from-square text-xs ml-auto opacity-60"></i>
          </a>
        </div>
      </nav>

      <div className="pt-3 px-2 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          {IS_ADMIN_PANEL ? (
            <div className="w-9 h-9 rounded-full bg-indigo-700 text-white flex items-center justify-center shrink-0">
              <i className="fa-solid fa-shield-halved text-sm"></i>
            </div>
          ) : (
            <img className="w-9 h-9 rounded-full object-cover shrink-0" src={profile.avatar_url} alt="" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{profile.name}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
              {IS_ADMIN_PANEL ? `@${profile.username || 'izzatbek'}` : (profile.branch_name || "O'qituvchi")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            closeSidebar?.();
            onLogout?.();
          }}
          className="p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 transition shrink-0"
          title="Tizimdan chiqish"
          aria-label="Tizimdan chiqish"
        >
          <i className="fa-solid fa-right-from-bracket"></i>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
