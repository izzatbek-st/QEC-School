import React, { useState, useEffect } from 'react';
import { ADMIN_API_URL, apiFetch } from '../api';
import { AUTH_STORAGE_KEY } from '../config/panelMode';

const SOURCE_LABELS = {
  all: 'Barchasi',
  lesson: 'Dars',
  quiz: 'Test',
  purchase: 'Xarid',
  refund: 'Qaytarish',
  bonus: 'Bonus / Admin',
  migration: 'Sinxron',
};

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
  const [transactions, setTransactions] = useState([]);
  const [txFilter, setTxFilter] = useState('all');
  const [txSearch, setTxSearch] = useState('');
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
      apiFetch(`${ADMIN_API_URL}/coin-transactions?limit=150`).then(async (r) => ({ ok: r.ok, data: await r.json() })),
    ])
      .then(([teacherRes, overviewRes, txRes]) => {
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
        if (txRes.ok && Array.isArray(txRes.data)) {
          setTransactions(txRes.data);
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

      const txRes = await apiFetch(`${ADMIN_API_URL}/coin-transactions?limit=150`);
      if (txRes.ok) {
        const txData = await txRes.json();
        if (Array.isArray(txData)) setTransactions(txData);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Xatolik yuz berdi');
    } finally {
      setIsRecalculating(false);
    }
  };

  const filteredTx = transactions.filter((tx) => {
    const matchesType = txFilter === 'all' || tx.source_type === txFilter;
    const q = txSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      (tx.student_name || '').toLowerCase().includes(q) ||
      (tx.student_username || '').toLowerCase().includes(q) ||
      (tx.reason || '').toLowerCase().includes(q);
    return matchesType && matchesQuery;
  });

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
            O&apos;qituvchi, Xavfsizlik va Tizim Jurnali
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            O&apos;qituvchi hisobini tahrirlash, parollarni tiklash, tizimni sinxronlash va barcha coin harakatlarini kuzatish.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRecalculate}
          disabled={isRecalculating}
          className="bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition flex items-center space-x-2 shrink-0"
        >
          <i className={`fa-solid ${isRecalculating ? 'fa-spinner fa-spin' : 'fa-rotate'}`}></i>
          <span>{isRecalculating ? 'Sinxronlanmoqda...' : 'Ball & Coin sinxronlash'}</span>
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

      {/* Coin Transactions Ledger */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <i className="fa-solid fa-coins text-amber-500"></i>
              <span>Barcha Coin tranzaksiyalari ({filteredTx.length})</span>
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Platformadagi oxirgi 150 ta coin kirim-chiqim harakati
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              placeholder="O'quvchi yoki sabab bo'yicha qidirish..."
              className="px-3.5 py-2 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <select
              value={txFilter}
              onChange={(e) => setTxFilter(e.target.value)}
              className="px-3.5 py-2 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {Object.entries(SOURCE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredTx.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">
            Tanlangan filtr bo&apos;yicha coin tranzaksiyalari topilmadi.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 uppercase">
                  <th className="py-2.5 px-3">O&apos;quvchi</th>
                  <th className="py-2.5 px-3">Guruh</th>
                  <th className="py-2.5 px-3">Sabab</th>
                  <th className="py-2.5 px-3">Tur</th>
                  <th className="py-2.5 px-3 text-right">Miqdor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/70">
                {filteredTx.map((tx) => (
                  <tr key={tx.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-900/40">
                    <td className="py-2.5 px-3 font-medium text-gray-900 dark:text-white">
                      {tx.student_name}
                    </td>
                    <td className="py-2.5 px-3 text-gray-500 dark:text-gray-400">{tx.group_name}</td>
                    <td className="py-2.5 px-3 text-gray-700 dark:text-gray-300">{tx.reason}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                        {SOURCE_LABELS[tx.source_type] || tx.source_type}
                      </span>
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold ${
                        tx.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} Coin
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminSystem;
