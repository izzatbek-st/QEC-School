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

  const asideTheme = IS_ADMIN_PANEL
    ? 'bg-slate-900 dark:bg-gray-950 border-slate-800 dark:border-gray-800'
    : 'bg-indigo-900 dark:bg-gray-950 border-indigo-800 dark:border-gray-800';
  const activeLinkCls = IS_ADMIN_PANEL
    ? 'w-full flex items-center space-x-3 py-2.5 px-4 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/30 font-semibold transition duration-150'
    : 'w-full flex items-center space-x-3 py-3 px-4 rounded-xl bg-indigo-800 dark:bg-gray-800 text-white font-medium transition duration-150';
  const idleLinkCls = IS_ADMIN_PANEL
    ? 'w-full flex items-center space-x-3 py-2.5 px-4 rounded-xl text-slate-300 hover:bg-slate-800/80 hover:text-white font-medium transition duration-150'
    : 'w-full flex items-center space-x-3 py-3 px-4 rounded-xl text-indigo-200 hover:bg-indigo-800/50 hover:text-white font-medium transition duration-150';

  return (
    <aside
      className={`${asideTheme} text-white w-64 max-w-[82vw] md:max-w-[272px] fixed inset-y-0 left-0 transform ${isOpen ? 'translate-x-0' : '-translate-x-full'
        } md:relative md:translate-x-0 transition duration-200 ease-in-out z-30 flex flex-col justify-between border-r py-6 px-4 space-y-6 shadow-2xl md:shadow-none overflow-y-auto`}
    >
      <div>
        <div className="flex items-center justify-between px-2 mb-6">
          <div className="flex items-center space-x-3">
            <img
              className="w-10 h-10 rounded-xl object-contain bg-white p-0.5 shadow-sm border border-indigo-400/40"
              src={currentLogo}
              alt="QEC-School"
            />
            <div className="flex flex-col">
              <span className="text-xl font-bold tracking-wide">QEC-School</span>
              <span
                className={`text-[10px] uppercase tracking-wider font-semibold ${IS_ADMIN_PANEL ? 'text-amber-400' : 'text-indigo-300'
                  }`}
              >
                {IS_ADMIN_PANEL ? 'Super Admin Paneli' : "O'qituvchi Paneli"}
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

        <nav className="space-y-1">
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={Boolean(item.end)}
              onClick={closeSidebar}
              className={({ isActive }) => (isActive ? activeLinkCls : idleLinkCls)}
            >
              <i className={`fa-solid ${item.icon} w-5`}></i>
              <span>{item.label}</span>
            </NavLink>
          ))}

          {IS_ADMIN_PANEL && (
            <a
              href="/teacher"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center space-x-3 py-2.5 px-4 rounded-xl text-slate-300 hover:bg-slate-800/80 hover:text-white font-medium transition duration-150 border-t border-slate-800 mt-2"
              title="O'qituvchi panelini yangi oynada ochish"
            >
              <i className="fa-solid fa-chalkboard-user w-5 text-indigo-300"></i>
              <span>O&apos;qituvchi paneli</span>
              <i className="fa-solid fa-arrow-up-right-from-square text-xs ml-auto opacity-70"></i>
            </a>
          )}

          <a
            href="/student"
            target="_blank"
            rel="noopener noreferrer"
            className={`w-full flex items-center space-x-3 py-2.5 px-4 rounded-xl font-medium transition duration-150 ${IS_ADMIN_PANEL
              ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              : 'text-indigo-200 hover:bg-indigo-800/50 hover:text-white border-t border-indigo-800/50 mt-2 py-3'
              }`}
            title="O'quvchi panelini yangi oynada ochish"
          >
            <i className="fa-solid fa-graduation-cap w-5 text-indigo-300"></i>
            <span>O&apos;quvchi paneli</span>
            <i className="fa-solid fa-arrow-up-right-from-square text-xs ml-auto opacity-70"></i>
          </a>
        </nav>
      </div>

      <div
        className={`pt-4 border-t flex items-center justify-between px-2 ${IS_ADMIN_PANEL ? 'border-slate-800 dark:border-gray-800' : 'border-indigo-800 dark:border-gray-800'
          }`}
      >
        <div className="flex items-center space-x-3 min-w-0">
          {IS_ADMIN_PANEL ? (
            <div className="w-10 h-10 rounded-full bg-amber-500 text-slate-950 font-bold flex items-center justify-center shrink-0 border-2 border-amber-300">
              <i className="fa-solid fa-shield-halved"></i>
            </div>
          ) : (
            <img
              className="w-10 h-10 rounded-full object-cover border-2 border-indigo-400 shrink-0"
              src={profile.avatar_url}
              alt="Teacher"
            />
          )}
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-white truncate">{profile.name}</h4>
            <p className={`text-xs truncate ${IS_ADMIN_PANEL ? 'text-amber-300' : 'text-indigo-300'}`}>
              {IS_ADMIN_PANEL
                ? `@${profile.username || 'izzatbek'}`
                : (profile.branch_name || "O'qituvchi")}
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            closeSidebar?.();
            onLogout?.();
          }}
          className="text-indigo-300 hover:text-white transition shrink-0 ml-2"
          title="Tizimdan chiqish"
        >
          <i className="fa-solid fa-right-from-bracket"></i>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
