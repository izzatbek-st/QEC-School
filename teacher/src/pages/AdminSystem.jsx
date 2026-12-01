import React, { useState, useEffect } from 'react';
import { ADMIN_API_URL, apiFetch } from '../api';
import { AUTH_STORAGE_KEY } from '../config/panelMode';

const AdminSystem = () => {
  const [teacherForm, setTeacherForm] = useState({
    name: '',
    email: '',
    avatar_url: '',
    logo_url: '',
    theme: 'light',
    new_password: '',
  });
  const [adminForm, setAdminForm] = useState({
    username: 'izzatbek',
    name: 'Izzatbek (Super Admin)',
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [loading, setLoading] = useState(true);
  const [savingTeacher, setSavingTeacher] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiFetch(`${ADMIN_API_URL}/teacher-account`).then(async (r) => ({ ok: r.ok, data: await r.json() })),
      apiFetch(`${ADMIN_API_URL}/overview`).then(async (r) => ({ ok: r.ok, data: await r.json() })),
    ])
      .then(([teacherRes, overviewRes]) => {
        if (cancelled) return;
        if (teacherRes.ok && teacherRes.data) {
          setTeacherForm({
            name: teacherRes.data.name || '',
            email: teacherRes.data.email || '',
            avatar_url: teacherRes.data.avatar_url || '',
            logo_url: teacherRes.data.logo_url || '',
            theme: teacherRes.data.theme || 'light',
            new_password: '',
          });
        }
        if (overviewRes.ok && overviewRes.data?.admin) {
          setAdminForm((prev) => ({
            ...prev,
            username: overviewRes.data.admin.username || 'izzatbek',
            name: overviewRes.data.admin.name || 'Izzatbek (Super Admin)',
          }));
        }
      })
      .catch((err) => {
        if (!cancelled) setErrorMessage(err.message || "Tizim ma'lumotlarini yuklashda xatolik");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleTeacherSave = async (e) => {
    e.preventDefault();
    if (savingTeacher) return;
    setSavingTeacher(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const payload = {
        name: teacherForm.name.trim(),
        email: teacherForm.email.trim(),
        avatar_url: teacherForm.avatar_url.trim() || null,
        logo_url: teacherForm.logo_url.trim() || null,
        theme: teacherForm.theme || 'light',
        new_password: teacherForm.new_password.trim() || null,
      };
      const res = await apiFetch(`${ADMIN_API_URL}/teacher-account`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "O'qituvchi hisobini saqlashda xatolik");

      setTeacherForm((prev) => ({ ...prev, new_password: '' }));
      setStatusMessage(
        data.password_updated
          ? "O'qituvchi profili va yangi paroli muvaffaqiyatli saqlandi!"
          : "O'qituvchi hisob ma'lumotlari muvaffaqiyatli yangilandi!"
      );
    } catch (err) {
      setErrorMessage(err.message || 'Xatolik yuz berdi');
    } finally {
      setSavingTeacher(false);
    }
  };

  const handleAdminPasswordSave = async (e) => {
    e.preventDefault();
    if (savingAdmin) return;
    setStatusMessage('');
    setErrorMessage('');

    if (adminForm.new_password !== adminForm.confirm_password) {
      setErrorMessage("Yangi admin paroli va tasdiqlash paroli mos emas!");
      return;
    }

    setSavingAdmin(true);
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_password: adminForm.current_password,
          new_password: adminForm.new_password,
          name: adminForm.name.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Admin parolini o'zgartirishda xatolik");

      try {
        const stored = localStorage.getItem(AUTH_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          parsed.name = data.name;
          localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(parsed));
        }
      } catch {
        // Ignore storage update issue
      }

      setAdminForm((prev) => ({
        ...prev,
        name: data.name || prev.name,
        current_password: '',
        new_password: '',
        confirm_password: '',
      }));
      setStatusMessage(data.message || "Super Admin ma'lumotlari yangilandi!");
    } catch (err) {
      setErrorMessage(err.message || 'Xatolik yuz berdi');
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleRecalculate = async () => {
    if (isRecalculating) return;
    setIsRecalculating(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/recalculate`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Sinxronlashda xatolik');
      setStatusMessage(`${data.message} (${data.blocks_updated} blok, ${data.students_updated} o'quvchi)`);
    } catch (err) {
      setErrorMessage(err.message || 'Xatolik yuz berdi');
    } finally {
      setIsRecalculating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <i className="fa-solid fa-spinner fa-spin text-3xl text-indigo-500"></i>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            O&apos;qituvchi hisobi va Xavfsizlik
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            O&apos;qituvchi hisobini tahrirlash, parollarni tiklash va tizim ballarini sinxronlash.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRecalculate}
          disabled={isRecalculating}
          className="bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition flex items-center space-x-2 shrink-0"
        >
          <i className={`fa-solid ${isRecalculating ? 'fa-spinner fa-spin' : 'fa-rotate'}`}></i>
          <span>{isRecalculating ? 'Sinxronlanmoqda...' : 'Blok va ballarni sinxronlash'}</span>
        </button>
      </div>

      {statusMessage && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 px-4 py-3 rounded-xl text-sm">
          <i className="fa-solid fa-circle-check mr-2"></i>
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
          <i className="fa-solid fa-circle-exclamation mr-2"></i>
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Manage Teacher Account */}
        <form
          onSubmit={handleTeacherSave}
          className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-6 space-y-4"
        >
          <div className="pb-3 border-b border-gray-100 dark:border-gray-700">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <i className="fa-solid fa-chalkboard-user text-indigo-500"></i>
              <span>O&apos;qituvchi hisobini boshqarish</span>
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              O&apos;qituvchi ismi, emaili va parolini to&apos;g&apos;ridan-to&apos;g&apos;ri yangilash (eski parol talab qilinmaydi).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                O&apos;qituvchi F.I.SH *
              </label>
              <input
                type="text"
                value={teacherForm.name}
                onChange={(e) => setTeacherForm((prev) => ({ ...prev, name: e.target.value }))}
                required
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                O&apos;qituvchi Email *
              </label>
              <input
                type="email"
                value={teacherForm.email}
                onChange={(e) => setTeacherForm((prev) => ({ ...prev, email: e.target.value }))}
                required
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
              O&apos;qituvchi uchun yangi parol <span className="text-gray-400 font-normal">(ixtiyoriy, min 4 belgi)</span>
            </label>
            <input
              type="password"
              value={teacherForm.new_password}
              onChange={(e) => setTeacherForm((prev) => ({ ...prev, new_password: e.target.value }))}
              placeholder="Parolni tiklash uchun yangi parol yozing"
              minLength={4}
              className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingTeacher}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-sm transition disabled:opacity-60"
            >
              {savingTeacher ? 'Saqlanmoqda...' : "O'qituvchi hisobini saqlash"}
            </button>
          </div>
        </form>

        {/* Manage Super Admin Account */}
        <form
          onSubmit={handleAdminPasswordSave}
          className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-6 space-y-4"
        >
          <div className="pb-3 border-b border-gray-100 dark:border-gray-700">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <i className="fa-solid fa-shield-halved text-amber-500"></i>
              <span>Super Admin hisobi (@{adminForm.username})</span>
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Super Admin nomi va kirish parolini yangilash.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
              Admin ko&apos;rsatiladigan nomi
            </label>
            <input
              type="text"
              value={adminForm.name}
              onChange={(e) => setAdminForm((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Amaldagi parol *
              </label>
              <input
                type="password"
                value={adminForm.current_password}
                onChange={(e) => setAdminForm((prev) => ({ ...prev, current_password: e.target.value }))}
                required
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Yangi parol *
              </label>
              <input
                type="password"
                value={adminForm.new_password}
                onChange={(e) => setAdminForm((prev) => ({ ...prev, new_password: e.target.value }))}
                minLength={4}
                required
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Tasdiqlash *
              </label>
              <input
                type="password"
                value={adminForm.confirm_password}
                onChange={(e) => setAdminForm((prev) => ({ ...prev, confirm_password: e.target.value }))}
                minLength={4}
                required
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingAdmin}
              className="px-5 py-2.5 bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-white dark:text-slate-950 rounded-xl text-sm font-semibold shadow-sm transition disabled:opacity-60"
            >
              {savingAdmin ? 'Yangilanmoqda...' : 'Admin parolini yangilash'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AdminSystem;
