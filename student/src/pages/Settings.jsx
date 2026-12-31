import React, { useContext, useEffect, useState } from 'react';
import { API_URL, apiFetch, getStudentId } from '../api';
import { ThemeContext } from '../context/ThemeContext';
import { useAccessibility } from '../context/accessibilityStore';
import { useSnow } from '../context/snowStore';

const Settings = () => {
  const { theme, toggleTheme } = useContext(ThemeContext);
  const { openPanel } = useAccessibility();
  const { snowEnabled, toggleSnow } = useSnow();

  const [student, setStudent] = useState(null);
  const [form, setForm] = useState({ current: '', next: '', repeat: '' });
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch(`${API_URL}/student/${getStudentId()}/dashboard`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setStudent(data.student))
      .catch(() => {});
  }, []);

  const changePassword = async (e) => {
    e.preventDefault();
    if (form.next !== form.repeat) {
      setStatus({ ok: false, text: "Yangi parollar bir xil emas." });
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      const res = await apiFetch(`${API_URL}/student/password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: form.current, new_password: form.next }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : "Parol kamida 6 ta belgidan iborat bo'lsin.");
      }
      setForm({ current: '', next: '', repeat: '' });
      setStatus({ ok: true, text: 'Parolingiz almashtirildi.' });
    } catch (err) {
      setStatus({ ok: false, text: err.message || "Parolni almashtirib bo'lmadi." });
    } finally {
      setSaving(false);
    }
  };

  const fields = [
    { key: 'current', label: 'Amaldagi parol', auto: 'current-password', min: 1 },
    { key: 'next', label: 'Yangi parol (kamida 6 belgi)', auto: 'new-password', min: 6 },
    { key: 'repeat', label: 'Yangi parolni takrorlang', auto: 'new-password', min: 6 },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Sozlamalar</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Parolingiz va platforma ko'rinishi.</p>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 p-6 space-y-6">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white pb-3 border-b border-gray-100 dark:border-gray-700">Mening ma'lumotlarim</h3>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          {[['Ism va familiya', student?.name], ['Login', student?.username], ['Guruh', student?.group_name]].map(([label, value]) => (
            <div key={label}>
              <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
              <dd className="mt-1 text-base font-semibold text-gray-900 dark:text-white">{value || '...'}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-gray-500 dark:text-gray-400">Ma'lumotlarda xato bo'lsa, o'qituvchingizga ayting.</p>

        <form onSubmit={changePassword} className="space-y-4 pt-4 border-t border-gray-100 dark:border-gray-700">
          <h4 className="text-base font-bold text-gray-900 dark:text-white">Parolni almashtirish</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {fields.map((field) => (
              <div key={field.key}>
                <label htmlFor={`password-${field.key}`} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{field.label}</label>
                <input
                  id={`password-${field.key}`}
                  type="password"
                  required
                  minLength={field.min}
                  maxLength={128}
                  autoComplete={field.auto}
                  value={form[field.key]}
                  onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                  className="w-full px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p role="status" className={`text-sm font-medium ${status?.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{status?.text}</p>
            <button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white px-6 py-2.5 rounded-xl text-sm font-medium shadow-sm transition">
              {saving ? 'Saqlanmoqda...' : 'Parolni almashtirish'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 p-6 space-y-4">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white pb-3 border-b border-gray-100 dark:border-gray-700">Tashqi ko'rinish</h3>
        
        <div className="flex items-center justify-between pt-2">
          <div>
            <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Tungi rejim (Dark Mode)</h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">Ko'zni himoya qilish uchun qorong'u mavzuni yoqish.</p>
          </div>
          <button type="button" onClick={toggleTheme} className="px-4 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-xl text-sm font-semibold transition flex items-center space-x-2">
            <i className={`fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'}`}></i>
            <span>{theme === 'dark' ? 'Kunduzgi rejim' : 'Tungi rejim'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-gray-100 dark:border-gray-700">
          <div>
            <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Qor effekti (Qish rejimi)</h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">Ekranda yog'ayotgan qor va qor uyumlarini yoqish yoki o'chirish.</p>
          </div>
          <button
            type="button"
            onClick={toggleSnow}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition flex items-center space-x-2 ${
              snowEnabled
                ? 'bg-sky-50 dark:bg-sky-900/40 text-sky-600 dark:text-sky-300 border border-sky-200 dark:border-sky-700 hover:bg-sky-100 dark:hover:bg-sky-900/60'
                : 'bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200'
            }`}
          >
            <i className="fa-regular fa-snowflake"></i>
            <span>{snowEnabled ? 'Yoqilgan' : "O'chirilgan"}</span>
          </button>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-gray-100 dark:border-gray-700">
          <div>
            <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Maxsus imkoniyatlar</h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">Mavzu, matn hajmi, so'z oralig'i va matnni kattalashtirish sozlamalari.</p>
          </div>
          <button type="button" onClick={openPanel} className="px-4 py-2 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-xl text-sm font-semibold transition">
            Sozlash
          </button>
        </div>
      </div>
    </div>
  );
};

export default Settings;
