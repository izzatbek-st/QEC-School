import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../api';
import { IS_ADMIN_PANEL, EXPECTED_ROLE } from '../config/panelMode';
import logoImg from '../assets/logo_qec_school.webp';
import AccessibilityTriggerButton from '../components/AccessibilityTriggerButton';
import SnowToggleButton from '../components/SnowToggleButton';
import SnowCap from '../components/SnowCap';

const Login = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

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
      })
      .finally(() => setLoading(false));
  };

  return (
    <div className="min-h-screen katak flex items-center justify-center p-4 relative transition-colors duration-200">
      <div className="fixed top-4 right-4 z-40 flex items-center gap-1 bg-white/95 dark:bg-gray-800/95 backdrop-blur-sm rounded-xl shadow-md border border-gray-200 dark:border-gray-700 p-1">
        <SnowToggleButton />
        <AccessibilityTriggerButton />
      </div>
      <div className="relative z-10 w-full max-w-sm pt-6">
        <div className="relative hoshiya [--chap:28px] bg-white dark:bg-gray-800 py-8 pr-6 pl-12 rounded-xl shadow-xl w-full border border-gray-200 dark:border-gray-700">
          <SnowCap variant="card" />
        <div className="mb-7">
          <div className="w-14 h-14 rounded-xl overflow-hidden bg-white border border-gray-200 dark:border-gray-600 mb-5">
            <img src={logoImg} alt="QEC-School" className="w-full h-full object-contain scale-[2.3]" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {IS_ADMIN_PANEL ? 'QEC-School Admin' : 'QEC-School ga kirish'}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {IS_ADMIN_PANEL ? 'Platforma boshqaruv markazi' : "O'qituvchi paneli"}
          </p>
        </div>

        {error && (
          <div role="alert" className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 p-3 rounded-lg text-sm mb-5 border border-red-100 dark:border-red-900">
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
              autoComplete="username"
              autoCapitalize="none"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
              placeholder="Loginingiz"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Parol</label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
              placeholder="••••••••"
              required
            />
          </div>
          <button
            type="submit" disabled={loading}
            className={`w-full py-3 font-semibold rounded-xl transition active:scale-[0.98] disabled:opacity-70 disabled:cursor-wait text-white ${
              IS_ADMIN_PANEL
                ? 'bg-indigo-600 hover:bg-indigo-700'
                : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            {loading ? 'Kirilmoqda...' : 'Kirish'}
          </button>
        </form>
        </div>
      </div>
    </div>
  );
};

export default Login;
