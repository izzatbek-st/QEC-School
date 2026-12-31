import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ADMIN_API_URL, apiFetch } from '../api';
import SnowCap from '../components/SnowCap';

const AdminOverview = () => {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recalcMessage, setRecalcMessage] = useState('');
  const [isRecalculating, setIsRecalculating] = useState(false);

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/overview`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Ma'lumotlarni yuklab bo'lmadi");
      setOverview(data);
    } catch (err) {
      setError(err.message || 'Xatolik yuz berdi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    apiFetch(`${ADMIN_API_URL}/overview`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Ma'lumotlarni yuklab bo'lmadi");
        if (!cancelled) {
          setOverview(data);
          setError('');
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Xatolik yuz berdi');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRecalculate = async () => {
    if (isRecalculating) return;
    setIsRecalculating(true);
    setRecalcMessage('');
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/recalculate`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Qayta hisoblashda xatolik');
      setRecalcMessage(
        `${data.message} (${data.blocks_updated} blok, ${data.students_updated} o'quvchi)`
      );
      await loadOverview();
    } catch (err) {
      alert(err.message || 'Xatolik yuz berdi');
    } finally {
      setIsRecalculating(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="flex items-center justify-center h-64">
        <i className="fa-solid fa-spinner fa-spin text-3xl text-indigo-500"></i>
      </div>
    );
  }

  const counts = overview?.counts || {};
  const adminInfo = overview?.admin || { username: 'izzatbek', name: 'Izzatbek (Super Admin)' };
  const teacherInfo = overview?.teacher;

  const kpiCards = [
    {
      label: 'Mavzu bloklari',
      value: counts.blocks ?? 0,
      icon: 'fa-layer-group',
      to: '/database',
    },
    {
      label: 'Jami mavzular',
      value: counts.topics ?? 0,
      icon: 'fa-book-open',
      to: '/database',
    },
    {
      label: 'Guruhlar',
      value: counts.groups ?? 0,
      icon: 'fa-user-group',
      to: '/groups',
    },
    {
      label: "O'quvchilar",
      value: counts.students ?? 0,
      icon: 'fa-graduation-cap',
      to: '/students',
    },
    {
      label: "O'qilgan darslar",
      value: counts.completions ?? 0,
      icon: 'fa-circle-check',
      to: '/results',
    },
    {
      label: 'Premium kurslar',
      value: counts.premium_courses ?? 0,
      icon: 'fa-crown',
      to: '/premium',
    },
    {
      label: "O'qituvchilar",
      value: counts.teachers ?? 1,
      icon: 'fa-chalkboard-user',
      to: '/teachers',
    },
    {
      label: 'Filiallar',
      value: counts.branches ?? 1,
      icon: 'fa-building',
      to: '/branches',
    },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadOverview}
            className="px-3 py-1 bg-red-600 text-white rounded-lg text-xs font-semibold hover:bg-red-700 transition"
          >
            Qayta yuklash
          </button>
        </div>
      )}

      <section className="relative mt-4">
        <SnowCap variant="wide" topClass="-top-6 sm:-top-7" />
        <div className="katak hoshiya [--chap:21px] sm:[--chap:43px] rounded-2xl border border-gray-200 dark:border-gray-700 pl-9 pr-5 py-7 sm:pl-[66px] sm:pr-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">Boshqaruv</h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{adminInfo.name}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRecalculate}
              disabled={isRecalculating}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition disabled:opacity-60"
            >
              <i className={`fa-solid ${isRecalculating ? 'fa-spinner fa-spin' : 'fa-rotate'}`}></i>
              <span>{isRecalculating ? 'Hisoblanmoqda...' : 'Tizimni sinxronlash'}</span>
            </button>
            <Link
              to="/system"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-100 font-semibold text-sm border border-gray-300 dark:border-gray-600 transition"
            >
              <span>Tizim va parollar</span>
            </Link>
          </div>
        </div>
      </section>

      {recalcMessage && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 px-4 py-3 rounded-xl text-sm flex items-center justify-between">
          <span>
            <i className="fa-solid fa-circle-check mr-2"></i>
            {recalcMessage}
          </span>
          <button
            type="button"
            onClick={() => setRecalcMessage('')}
            className="text-emerald-600 dark:text-emerald-400 hover:underline text-xs font-semibold"
          >
            Yopish
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-gray-200 dark:bg-gray-700 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {kpiCards.map((card) => (
          <Link
            key={card.label}
            to={card.to}
            className="bg-white dark:bg-gray-800 p-4 sm:p-5 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
          >
            <span className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
              <i className={`fa-solid ${card.icon} text-xs`}></i>
              {card.label}
            </span>
            <span className="raqam block mt-1 text-2xl font-bold text-gray-900 dark:text-white">{card.value}</span>
          </Link>
        ))}
      </div>

      {/* Teacher Account + Recent Quiz Attempts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <i className="fa-solid fa-chalkboard-user text-indigo-500"></i>
                <span>O&apos;qituvchi hisobi</span>
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Platformadagi asosiy o&apos;qituvchi profili va kirish nazorati
              </p>
            </div>
            <Link
              to="/teachers"
              className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 text-xs font-semibold hover:bg-indigo-100 transition shrink-0"
            >
              Barcha o&apos;qituvchilar ({counts.teachers ?? 1})
            </Link>
          </div>

          {teacherInfo ? (
            <div className="flex items-center gap-4 p-4 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700">
              <img
                src={teacherInfo.avatar_url}
                alt={teacherInfo.name}
                className="w-14 h-14 rounded-2xl object-cover border border-indigo-200 dark:border-indigo-800 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="font-bold text-gray-900 dark:text-white truncate">{teacherInfo.name}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{teacherInfo.email}</p>
                <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1">
                  Kirish logini: <code className="bg-indigo-50 dark:bg-indigo-950 px-1.5 py-0.5 rounded">admin</code> yoki email
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-gray-500">O&apos;qituvchi ma&apos;lumotlari topilmadi.</p>
          )}

          <div className="grid grid-cols-3 gap-2 text-center pt-1">
            <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50">
              <p className="text-base font-bold text-gray-900 dark:text-white">{counts.completions ?? 0}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">O&apos;qilgan dars</p>
            </div>
            <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50">
              <p className="text-base font-bold text-gray-900 dark:text-white">{counts.attempts ?? 0}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">Topshirilgan test</p>
            </div>
            <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50">
              <p className="text-base font-bold text-gray-900 dark:text-white">{(counts.total_score ?? 0).toLocaleString()}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">Jami XP ball</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <i className="fa-solid fa-clipboard-check text-emerald-500"></i>
              <span>So&apos;nggi test natijalari</span>
            </h2>
            <Link to="/results" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
              Batafsil &rarr;
            </Link>
          </div>

          {!overview?.recent_attempts?.length ? (
            <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">
              Hali test natijalari mavjud emas.
            </p>
          ) : (
            <div className="space-y-2">
              {overview.recent_attempts.slice(0, 6).map((att) => {
                const pct =
                  att.total_questions > 0 ? Math.round((att.best_score / att.total_questions) * 100) : 0;
                return (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                        {att.topic_title}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                        {att.student_name} &bull; {att.attempt_count} marta urinish
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold shrink-0">
                      {att.best_score}/{att.total_questions} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminOverview;
