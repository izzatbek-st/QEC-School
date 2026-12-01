import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../api';
import { IS_ADMIN_PANEL, EXPECTED_ROLE } from '../config/panelMode';
import logoImg from '../assets/logo_qec_school.webp';
import AccessibilityTriggerButton from '../components/AccessibilityTriggerButton';

const Login = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = (e) => {
    e.preventDefault();
    setError('');

    fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })
      .then(async (res) => {
        const text = await res.text();
        let data = null;
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          // Response was not JSON
        }

        if (!res.ok) {
          if (data && (data.detail || data.message)) {
            throw new Error(data.detail || data.message);
          }
          if (res.status === 404 || res.status === 502 || res.status === 503 || (text && text.includes('Not Found'))) {
            throw new Error("Server hozirda yangilanmoqda yoki qayta ishga tushmoqda. 1-2 daqiqada qayta urinib ko'ring.");
          }
          if (text && text.toLowerCase().includes('<html')) {
            throw new Error("Serverdan kutilmagan javob qaytdi. Server ishga tushishini kuting.");
          }
          throw new Error("Login yoki parol noto'g'ri");
        }

        if (!data) {
          throw new Error("Serverdan noto'g'ri javob keldi.");
        }
        return data;
      })
      .then((data) => {
        if (data.role === EXPECTED_ROLE) {
          onLogin(data);
          navigate('/');
        } else if (data.role) {
          if (IS_ADMIN_PANEL) {
            setError("Bu hisob Super Admin emas! O'qituvchi (/teacher) yoki O'quvchi (/student) panelidan kiring.");
          } else if (data.role === 'admin') {
            setError("Bu Super Admin hisobi! /admin panelidan kiring.");
          } else {
            setError("Siz o'qituvchi emassiz! O'quvchi panelidan kiring.");
          }
        }
      })
      .catch((err) => {
        setError(err.message || 'Xatolik yuz berdi');
      });
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center p-4 relative transition-colors duration-200">
      <div className="fixed top-4 right-4 z-30 bg-white dark:bg-gray-800 rounded-xl shadow-md border border-gray-200 dark:border-gray-700 p-0.5">
        <AccessibilityTriggerButton />
      </div>
      <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-xl w-full max-w-md border border-gray-100 dark:border-gray-700">
        <div className="text-center mb-8">
          <div className="w-20 h-20 rounded-2xl mx-auto flex items-center justify-center p-1 bg-white dark:bg-gray-700 shadow-lg shadow-indigo-600/10 border border-gray-100 dark:border-gray-600 mb-4">
            <img src={logoImg} alt="QEC-School" className="w-full h-full object-contain" />
          </div>
          {IS_ADMIN_PANEL && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-900 text-amber-400 uppercase tracking-wider mb-2">
              <i className="fa-solid fa-shield-halved mr-1.5"></i>
              Super Admin
            </span>
          )}
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {IS_ADMIN_PANEL ? 'QEC-School Admin' : 'QEC-School ga kirish'}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
            {IS_ADMIN_PANEL ? 'Platforma boshqaruv markazi' : "O'qituvchi paneli"}
          </p>
        </div>

        {error && (
          <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 p-3 rounded-lg text-sm mb-6 text-center border border-red-100 dark:border-red-900">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              {IS_ADMIN_PANEL ? 'Admin login' : 'Login yoki Email'}
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
              placeholder={IS_ADMIN_PANEL ? 'izzatbek' : 'admin'}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Parol</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
              placeholder="••••••••"
              required
            />
          </div>
          <button
            type="submit"
            className={`w-full py-3 font-semibold rounded-xl shadow-lg transition-all active:scale-[0.98] text-white ${
              IS_ADMIN_PANEL
                ? 'bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700 shadow-slate-900/20'
                : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/30'
            }`}
          >
            Tizimga kirish
          </button>
        </form>

        <div className="mt-6 text-center pt-5 border-t border-gray-100 dark:border-gray-700 space-y-2.5">
          {IS_ADMIN_PANEL ? (
            <div className="flex items-center justify-center gap-4 flex-wrap">
              <a
                href="/teacher"
                className="inline-flex items-center text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 transition-colors"
              >
                <i className="fa-solid fa-chalkboard-user mr-1.5"></i>
                O&apos;qituvchi paneli
              </a>
              <span className="text-gray-300 dark:text-gray-600">|</span>
              <a
                href="/student"
                className="inline-flex items-center text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 transition-colors"
              >
                <i className="fa-solid fa-graduation-cap mr-1.5"></i>
                O&apos;quvchi paneli
              </a>
            </div>
          ) : (
            <>
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">Siz o&apos;quvchimisiz?</p>
                <a
                  href="/student"
                  className="inline-flex items-center text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 transition-colors"
                >
                  <i className="fa-solid fa-graduation-cap mr-2"></i>
                  O&apos;quvchi paneliga o&apos;tish &rarr;
                </a>
              </div>
              <div className="pt-1">
                <a
                  href="/admin"
                  className="inline-flex items-center text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                >
                  <i className="fa-solid fa-shield-halved mr-1.5"></i>
                  Super Admin paneli &rarr;
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Login;
