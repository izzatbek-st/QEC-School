import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ADMIN_API_URL, apiFetch } from '../api';

const ORDER_STATUS_BADGES = {
  pending: {
    label: 'Kutilmoqda',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  delivered: {
    label: 'Topshirildi',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  cancelled: {
    label: 'Bekor qilindi',
    cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  },
};

const SOURCE_LABELS = {
  lesson: 'Dars',
  quiz: 'Test',
  purchase: 'Xarid',
  refund: 'Qaytarish',
  bonus: 'Bonus',
  migration: 'Sinxron',
};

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
      color: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400',
      to: '/database',
    },
    {
      label: 'Jami mavzular',
      value: counts.topics ?? 0,
      icon: 'fa-book-open',
      color: 'bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-400',
      to: '/database',
    },
    {
      label: 'Guruhlar',
      value: counts.groups ?? 0,
      icon: 'fa-user-group',
      color: 'bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400',
      to: '/groups',
    },
    {
      label: "O'quvchilar",
      value: counts.students ?? 0,
      icon: 'fa-graduation-cap',
      color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400',
      to: '/students',
    },
    {
      label: 'Jami Coinlar',
      value: (counts.total_coins ?? 0).toLocaleString(),
      icon: 'fa-coins',
      color: 'bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400',
      to: '/system',
    },
    {
      label: 'Kutilayotgan xarid',
      value: counts.pending_orders ?? 0,
      icon: 'fa-store',
      color: 'bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400',
      to: '/market',
    },
  ];

  return (
    <div className="space-y-6">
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

      {/* Executive Command Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white p-5 sm:p-6 shadow-xl border border-slate-700/60">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-300 text-xs font-semibold uppercase tracking-wider">
              <i className="fa-solid fa-shield-halved"></i>
              <span>Super Admin Boshqaruv Markazi</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Xush kelibsiz, {adminInfo.name}!
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Bu yerdan o&apos;quvchilar, guruhlar, mavzu bloklari, test natijalari, QEC Market, coin balansi va o&apos;qituvchi hisobini to&apos;liq boshqarasiz.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRecalculate}
              disabled={isRecalculating}
              className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm shadow transition disabled:opacity-60"
            >
              <i className={`fa-solid ${isRecalculating ? 'fa-spinner fa-spin' : 'fa-rotate'}`}></i>
              <span>{isRecalculating ? 'Hisoblanmoqda...' : 'Tizimni sinxronlash'}</span>
            </button>
            <Link
              to="/system"
              className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm border border-white/15 transition"
            >
              <i className="fa-solid fa-sliders"></i>
              <span>O&apos;qituvchi &amp; Tizim</span>
            </Link>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap gap-2">
          <Link to="/database" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition">
            <i className="fa-solid fa-plus mr-1.5 text-indigo-300"></i>Bloklar va mavzular
          </Link>
          <Link to="/groups" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition">
            <i className="fa-solid fa-user-group mr-1.5 text-purple-300"></i>Guruhlar boshqaruvi
          </Link>
          <Link to="/students" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition">
            <i className="fa-solid fa-coins mr-1.5 text-amber-300"></i>O&apos;quvchilar va Coin +/-
          </Link>
          <Link to="/market" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition">
            <i className="fa-solid fa-store mr-1.5 text-emerald-300"></i>QEC Market ({counts.active_market_items ?? 0} ta faol)
          </Link>
          <Link to="/results" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition">
            <i className="fa-solid fa-trophy mr-1.5 text-sky-300"></i>Natijalar ({counts.attempts ?? 0} ta urinish)
          </Link>
        </div>
      </div>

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

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {kpiCards.map((card) => (
          <Link
            key={card.label}
            to={card.to}
            className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md hover:border-indigo-200 dark:hover:border-indigo-800 transition group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-base ${card.color}`}>
                <i className={`fa-solid ${card.icon}`}></i>
              </div>
              <i className="fa-solid fa-arrow-right text-xs text-gray-300 group-hover:text-indigo-500 transition"></i>
            </div>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{card.value}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{card.label}</p>
          </Link>
        ))}
      </div>

      {/* Teacher Account + Market Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Teacher Account Summary */}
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
              to="/system"
              className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 text-xs font-semibold hover:bg-indigo-100 transition shrink-0"
            >
              Tahrirlash / Parol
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
                <p className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-1">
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
              <p className="text-[11px] text-gray-500 dark:text-gray-400">O&apos;qilgan dars</p>
            </div>
            <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50">
              <p className="text-base font-bold text-gray-900 dark:text-white">{counts.attempts ?? 0}</p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">Topshirilgan test</p>
            </div>
            <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50">
              <p className="text-base font-bold text-gray-900 dark:text-white">{(counts.total_score ?? 0).toLocaleString()}</p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">Jami XP ball</p>
            </div>
          </div>
        </div>

        {/* Recent Market Orders */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <i className="fa-solid fa-bag-shopping text-amber-500"></i>
              <span>So&apos;nggi Market buyurtmalari</span>
            </h2>
            <Link to="/market" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
              Barchasi ({counts.total_orders ?? 0}) &rarr;
            </Link>
          </div>

          {!overview?.recent_orders?.length ? (
            <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">
              Hozircha market buyurtmalari mavjud emas.
            </p>
          ) : (
            <div className="space-y-2.5">
              {overview.recent_orders.slice(0, 5).map((order) => {
                const badge = ORDER_STATUS_BADGES[order.status] || ORDER_STATUS_BADGES.pending;
                return (
                  <div
                    key={order.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700/70"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                        {order.item_title}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                        {order.student_name} &bull; {order.group_name}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                        {order.price_coins} Coin
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Coin Ledger & Quiz Attempts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <i className="fa-solid fa-coins text-amber-500"></i>
              <span>So&apos;nggi Coin harakatlari</span>
            </h2>
            <Link to="/system" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
              To&apos;liq jurnal &rarr;
            </Link>
          </div>

          {!overview?.recent_transactions?.length ? (
            <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">
              Coin tranzaksiyalari hali mavjud emas.
            </p>
          ) : (
            <div className="space-y-2">
              {overview.recent_transactions.slice(0, 6).map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700/60"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{tx.reason}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                      {tx.student_name} &bull; {SOURCE_LABELS[tx.source_type] || tx.source_type}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold shrink-0 ${
                      tx.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} Coin
                  </span>
                </div>
              ))}
            </div>
          )}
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
